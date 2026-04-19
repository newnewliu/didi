import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { glm, GLM_MODEL } from '@/lib/glm';
import { templateSummary } from '@/lib/ai-fallback';

const rateLimitMap = new Map<string, number[]>();
function checkRateLimit(ip: string, limit = 10, windowMs = 3600000): boolean {
  const now = Date.now();
  const timestamps = rateLimitMap.get(ip) || [];
  const valid = timestamps.filter(t => now - t < windowMs);
  if (valid.length >= limit) return false;
  valid.push(now);
  rateLimitMap.set(ip, valid);
  return true;
}

const ANALYSIS_PROMPT = `你是 Robotaxi 运营分析师。请基于以下乘客反馈数据进行深度分析。

分析要求：
1. 核心问题概述（2-3句话）
2. 问题排行（按出现频次排序，最多5个）
3. 关键洞察（数据中反映出的趋势或模式）
4. 改进建议（具体可执行的3-5条建议）
5. 风险预警（如有涉及安全/投诉的内容需特别标注）

输出 JSON：
{
  "summary": "概述文字",
  "topIssues": [{"issue":"问题描述","count":5,"percentage":25}],
  "insights": ["洞察1","洞察2"],
  "suggestions": ["建议1","建议2"],
  "riskAlerts": ["风险1"]
}`;

function parseGLMResponse(text: string) {
  try { return JSON.parse(text); } catch { /* continue */ }
  const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (jsonMatch) { try { return JSON.parse(jsonMatch[1].trim()); } catch { /* continue */ } }
  const braceMatch = text.match(/\{[\s\S]*\}/);
  if (braceMatch) { try { return JSON.parse(braceMatch[0]); } catch { /* continue */ } }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
    if (!checkRateLimit(ip)) {
      return NextResponse.json({ error: '请求过于频繁，请稍后再试' }, { status: 429 });
    }

    const body = await request.json();
    const { l1Categories, ratings, cities, sentiment, dateFrom, dateTo, feedbackIds, search, minContentLength, tags } = body;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: any = { isPending: false };

    if (feedbackIds && feedbackIds.length > 0) {
      where.id = { in: feedbackIds.slice(0, 1000) };
    }

    if (l1Categories && l1Categories.length > 0) where.l1Category = { in: l1Categories };
    if (ratings && ratings.length > 0) where.rating = { in: ratings };
    if (cities && cities.length > 0) where.city = { in: cities };
    if (sentiment) where.sentiment = sentiment;
    if (dateFrom || dateTo) {
      where.tripStartAt = {};
      if (dateFrom) where.tripStartAt.gte = new Date(dateFrom);
      if (dateTo) where.tripStartAt.lte = new Date(dateTo);
    }
    if (search) where.content = { contains: search, mode: 'insensitive' };
    if (tags && tags.length > 0) where.tags = { hasSome: tags };

    const [rawFeedbacks, stats] = await Promise.all([
      prisma.feedback.findMany({
        where,
        select: {
          id: true,
          content: true,
          rating: true,
          city: true,
          l1Category: true,
          l2Category: true,
          l3Categories: true,
          sentiment: true,
          tags: true,
          tripStartAt: true,
        },
        take: minContentLength > 0 ? 1000 : 300,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.feedback.aggregate({
        where,
        _count: { id: true },
        _avg: { rating: true },
      }),
    ]);

    const feedbacks = minContentLength > 0
      ? rawFeedbacks.filter(fb => (fb.content?.length || 0) >= minContentLength).slice(0, 300)
      : rawFeedbacks;

    const totalMatched = minContentLength > 0 ? feedbacks.length : stats._count.id;
    const avgRating = minContentLength > 0
      ? (feedbacks.reduce((s, fb) => s + fb.rating, 0) / (feedbacks.length || 1))
      : (stats._avg.rating ?? 0);

    if (feedbacks.length === 0) {
      return NextResponse.json({
        data: {
          summary: '当前筛选条件下没有匹配的反馈数据。',
          topIssues: [],
          insights: [],
          suggestions: [],
          riskAlerts: [],
          stats: { totalMatched, avgRating, sampleSize: 0 },
          samples: [],
          source: 'template',
        },
      });
    }

    // Build statistics
    const l1Dist: Record<string, number> = {};
    const l2Dist: Record<string, number> = {};
    const ratingDist: Record<number, number> = {};
    for (const fb of feedbacks) {
      if (fb.l1Category) l1Dist[fb.l1Category] = (l1Dist[fb.l1Category] || 0) + 1;
      if (fb.l2Category) l2Dist[fb.l2Category] = (l2Dist[fb.l2Category] || 0) + 1;
      ratingDist[fb.rating] = (ratingDist[fb.rating] || 0) + 1;
    }

    // Build context for GLM
    const feedbackTexts = feedbacks
      .filter(fb => fb.content)
      .slice(0, 100)
      .map((fb, i) => `${i + 1}. [${fb.city}|${fb.l1Category || '未分类'}|评分${fb.rating}] ${fb.content}`)
      .join('\n');

    const statsText = `匹配 ${totalMatched} 条反馈（取样 ${feedbacks.length} 条），平均评分 ${avgRating.toFixed(1)}。` +
      `\nL1分布：${Object.entries(l1Dist).map(([k, v]) => `${k}(${v})`).join('、')}` +
      `\n评分分布：${Object.entries(ratingDist).sort((a, b) => Number(a[0]) - Number(b[0])).map(([k, v]) => `${k}星(${v})`).join('、')}`;

    // Try GLM
    let analysisResult = null;
    let source: 'ai' | 'template' = 'ai';

    try {
      const completion = await glm.chat.completions.create({
        model: GLM_MODEL,
        messages: [
          { role: 'system', content: ANALYSIS_PROMPT },
          { role: 'user', content: `数据统计：\n${statsText}\n\n反馈原文：\n${feedbackTexts}` },
        ],
        temperature: 0.3,
      });
      const responseText = completion.choices[0]?.message?.content || '';
      analysisResult = parseGLMResponse(responseText);
    } catch (error) {
      console.error('GLM analysis call failed:', error);
    }

    // Fallback to template
    if (!analysisResult) {
      const fallback = templateSummary(feedbacks.map(fb => ({
        id: fb.id,
        content: fb.content || '',
        rating: fb.rating,
        l1Category: fb.l1Category,
        l2Category: fb.l2Category,
        l3Categories: fb.l3Categories,
      })));
      analysisResult = {
        summary: fallback.summary,
        topIssues: fallback.topIssues,
        insights: [`L2 细分中最突出的问题：${Object.entries(l2Dist).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k}(${v}次)`).join('、') || '暂无数据'}`],
        suggestions: fallback.suggestions,
        riskAlerts: feedbacks.filter(fb => fb.tags.includes('incident_followup_needed')).length > 0
          ? [`有 ${feedbacks.filter(fb => fb.tags.includes('incident_followup_needed')).length} 条反馈涉及事故/投诉，需要优先回访`]
          : [],
      };
      source = 'template';
    }

    // Sample feedbacks for display
    const samples = feedbacks.slice(0, 20).map(fb => ({
      id: fb.id,
      content: fb.content,
      rating: fb.rating,
      city: fb.city,
      l1Category: fb.l1Category,
      l2Category: fb.l2Category,
      sentiment: fb.sentiment,
      tripStartAt: fb.tripStartAt,
    }));

    const responseData = {
      ...analysisResult,
      stats: {
        totalMatched,
        avgRating: Number(avgRating.toFixed(2)),
        sampleSize: feedbacks.length,
        l1Distribution: l1Dist,
        l2Distribution: l2Dist,
        ratingDistribution: ratingDist,
      },
      samples,
      source,
    };

    const filterParts: string[] = [];
    if (feedbackIds?.length) filterParts.push(`批量选择: ${feedbackIds.length} 条`);
    if (l1Categories?.length) filterParts.push(`分类: ${l1Categories.join(', ')}`);
    if (ratings?.length) filterParts.push(`评分: ${ratings.join(', ')}星`);
    if (cities?.length) filterParts.push(`城市: ${cities.join(', ')}`);
    if (sentiment) filterParts.push(`情感: ${sentiment}`);
    if (dateFrom || dateTo) filterParts.push(`日期: ${dateFrom || '...'} ~ ${dateTo || '...'}`);
    if (search) filterParts.push(`搜索: ${search}`);
    if (minContentLength > 0) filterParts.push(`字数≥${minContentLength}`);
    if (tags?.length) filterParts.push(`标签: ${tags.join(', ')}`);
    const filterDesc = filterParts.length > 0 ? filterParts.join(' | ') : '全部数据';

    let historyId: string | null = null;
    try {
      const saved = await prisma.analysisHistory.create({
        data: {
          filterParams: JSON.stringify(body),
          filterDesc,
          resultJson: JSON.stringify(responseData),
          totalMatched,
          avgRating: Number(avgRating.toFixed(2)),
          source,
        },
      });
      historyId = saved.id;
    } catch (e) {
      console.error('Failed to save analysis history:', e);
    }

    return NextResponse.json({ data: { ...responseData, historyId } });
  } catch (error) {
    console.error('Analysis failed:', error);
    return NextResponse.json({ error: 'Failed to perform analysis' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = Math.min(Number(searchParams.get('limit')) || 20, 50);

    const history = await prisma.analysisHistory.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        filterDesc: true,
        totalMatched: true,
        avgRating: true,
        source: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ data: history });
  } catch (error) {
    console.error('Failed to fetch analysis history:', error);
    return NextResponse.json({ error: 'Failed to fetch history' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { id } = await request.json();
    if (id) {
      await prisma.analysisHistory.delete({ where: { id } });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete analysis history:', error);
    return NextResponse.json({ error: 'Failed to delete' }, { status: 500 });
  }
}
