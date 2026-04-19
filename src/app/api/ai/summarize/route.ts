import { NextRequest, NextResponse } from 'next/server';
import { AISummaryResult, FeedbackFilters } from '@/types';
import { glm, GLM_MODEL } from '@/lib/glm';
import { templateSummary } from '@/lib/ai-fallback';
import { prisma } from '@/lib/prisma';

// 内存限流
const rateLimitMap = new Map<string, number[]>();
function checkRateLimit(ip: string, limit = 20, windowMs = 3600000): boolean {
  const now = Date.now();
  const timestamps = rateLimitMap.get(ip) || [];
  const valid = timestamps.filter(t => now - t < windowMs);
  if (valid.length >= limit) return false;
  valid.push(now);
  rateLimitMap.set(ip, valid);
  return true;
}

const SYSTEM_PROMPT = `你是 Robotaxi 运营分析师。请基于以下乘客反馈生成运营摘要报告。

输出 JSON：
{
  "summary": "一段 2-3 句话的摘要",
  "topIssues": [{"issue":"急刹问题","count":5,"percentage":25},...],
  "suggestions": ["建议1","建议2","建议3"]
}`;

function parseGLMResponse(text: string): { summary: string; topIssues: { issue: string; count: number; percentage: number }[]; suggestions: string[] } | null {
  try {
    return JSON.parse(text);
  } catch {
    // 尝试去掉 markdown 包裹
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      try {
        return JSON.parse(jsonMatch[1].trim());
      } catch {
        return null;
      }
    }
    // 尝试提取 JSON 对象
    const braceMatch = text.match(/\{[\s\S]*\}/);
    if (braceMatch) {
      try {
        return JSON.parse(braceMatch[0]);
      } catch {
        return null;
      }
    }
    return null;
  }
}

function buildWhereClause(filters: FeedbackFilters) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const where: any = {};

  if (filters.city) where.city = filters.city;
  if (filters.route) where.route = filters.route;
  if (filters.vehicleId) where.vehicleId = filters.vehicleId;
  if (filters.rating && filters.rating.length > 0) where.rating = { in: filters.rating };
  if (filters.sentiment) where.sentiment = filters.sentiment;
  if (filters.l1Category) where.l1Category = filters.l1Category;
  if (filters.search) {
    where.content = { contains: filters.search, mode: 'insensitive' };
  }
  if (filters.dateFrom || filters.dateTo) {
    where.createdAt = {};
    if (filters.dateFrom) where.createdAt.gte = new Date(filters.dateFrom);
    if (filters.dateTo) where.createdAt.lte = new Date(filters.dateTo);
  }

  return where;
}

export async function POST(request: NextRequest) {
  try {
    // 限流检查
    const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
    if (!checkRateLimit(ip)) {
      return NextResponse.json(
        { error: '请求过于频繁，请稍后再试' },
        { status: 429 }
      );
    }

    const body = await request.json();
    const { filters, feedbackIds } = body;

    if (!filters && !feedbackIds) {
      return NextResponse.json(
        { error: 'filters or feedbackIds are required' },
        { status: 400 }
      );
    }

    // 查出反馈列表
    let feedbacks: { id: string; content: string; rating: number; l1Category: string | null; l2Category: string | null; l3Categories: string[] }[];
    if (feedbackIds && feedbackIds.length > 0) {
      feedbacks = await prisma.feedback.findMany({
        where: { id: { in: feedbackIds } },
        select: {
          id: true,
          content: true,
          rating: true,
          l1Category: true,
          l2Category: true,
          l3Categories: true,
        },
      });
    } else if (filters) {
      const where = buildWhereClause(filters);
      feedbacks = await prisma.feedback.findMany({
        where,
        select: {
          id: true,
          content: true,
          rating: true,
          l1Category: true,
          l2Category: true,
          l3Categories: true,
        },
        take: 200, // 限制数量避免 token 过多
        orderBy: { createdAt: 'desc' },
      });
    } else {
      feedbacks = [];
    }

    // 如果查出 0 条，返回空数据提示（兜底 L3）
    if (!feedbacks || feedbacks.length === 0) {
      const emptyResult: AISummaryResult = {
        summary: '当前筛选条件下没有反馈数据。',
        topIssues: [],
        suggestions: [],
        source: 'template',
      };
      return NextResponse.json({ data: emptyResult, source: 'template' });
    }

    // 拼接反馈文本
    const feedbackTexts = feedbacks
      .map((fb, i) => `${i + 1}. [评分${fb.rating}] ${fb.content}`)
      .join('\n');

    // L1: 尝试调用 GLM 生成摘要
    let result: AISummaryResult | null = null;

    try {
      const completion = await glm.chat.completions.create({
        model: GLM_MODEL,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: `共 ${feedbacks.length} 条乘客反馈：\n\n${feedbackTexts}` },
        ],
        temperature: 0.3,
      });

      const responseText = completion.choices[0]?.message?.content || '';
      const parsed = parseGLMResponse(responseText);

      if (parsed) {
        result = {
          summary: parsed.summary,
          topIssues: parsed.topIssues || [],
          suggestions: parsed.suggestions || [],
          source: 'ai',
        };
      }
    } catch (error) {
      console.error('GLM API call failed for summarize, falling back to template:', error);
    }

    // L2: GLM 失败时用 templateSummary 降级
    if (!result) {
      result = templateSummary(feedbacks);
    }

    return NextResponse.json({ data: result, source: result.source });
  } catch (error) {
    console.error('Failed to summarize feedback:', error);
    return NextResponse.json(
      { error: 'Failed to summarize feedback' },
      { status: 500 }
    );
  }
}
