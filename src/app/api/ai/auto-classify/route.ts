import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { glm, GLM_MODEL } from '@/lib/glm';
import { ruleBasedClassify } from '@/lib/ai-fallback';
import { parseClassifyResponse } from '@/lib/parse-classify';
import { AIAnalysisResult } from '@/types';

export const maxDuration = 60;

const LOCK_TIMEOUT_MS = 5 * 60 * 1000;
const MAX_RETRIES = 3;
const CRON_LOCK_ID = 'auto-classify-cron';

const SYSTEM_PROMPT = `你是 Robotaxi 乘客反馈分类专家。严格返回JSON：{"L1":"...","L2":"...","L3":[...],"tags":[...],"sentiment":"positive|negative|neutral","confidence":0.82,"reasoning":"..."}

L1: 行驶体验、车内环境、接驾体验、路线规划、安全感受
Tags: unclear_intent, positive_highlight, device_fault_suspect, safety_perception, incident_followup_needed

只返回JSON，不要输出其他内容。`;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const secret = body.secret || request.headers.get('x-admin-secret') || request.headers.get('authorization');
    const isAuthorized =
      secret === process.env.ADMIN_SECRET ||
      secret === `Bearer ${process.env.CRON_SECRET}`;
    if (!isAuthorized) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const lockExpiry = new Date(Date.now() - LOCK_TIMEOUT_MS);

    const candidates = await prisma.feedback.findMany({
      where: {
        isPending: false,
        aiAnalyzedAt: null,
        classifyRetries: { lt: MAX_RETRIES },
        OR: [
          { classifyLockedAt: null },
          { classifyLockedAt: { lt: lockExpiry } },
        ],
      },
      select: { id: true, content: true, rating: true, classifyRetries: true },
      take: 20,
      orderBy: [{ classifyRetries: 'asc' }, { createdAt: 'asc' }],
    });

    if (candidates.length === 0) {
      const total = await prisma.feedback.count({ where: { isPending: false } });
      const classified = await prisma.feedback.count({ where: { isPending: false, aiAnalyzedAt: { not: null } } });
      const locked = await prisma.feedback.count({ where: { isPending: false, aiAnalyzedAt: null, classifyLockedAt: { gte: lockExpiry } } });
      const maxRetried = await prisma.feedback.count({ where: { isPending: false, aiAnalyzedAt: null, classifyRetries: { gte: MAX_RETRIES } } });

      return NextResponse.json({
        message: '无待分类记录',
        stats: { total, classified, locked, maxRetried },
      });
    }

    let success = 0;
    let failed = 0;
    let skipped = 0;

    for (const c of candidates) {
      const locked = await prisma.feedback.updateMany({
        where: {
          id: c.id,
          aiAnalyzedAt: null,
          OR: [
            { classifyLockedAt: null },
            { classifyLockedAt: { lt: lockExpiry } },
          ],
        },
        data: {
          classifyLockedAt: new Date(),
          classifyLockedBy: CRON_LOCK_ID,
        },
      });

      if (locked.count === 0) { skipped++; continue; }

      let result: AIAnalysisResult | null = null;

      try {
        const completion = await glm.chat.completions.create({
          model: GLM_MODEL,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: `评分${c.rating}：${c.content}` },
          ],
          temperature: 0.1,
        });
        result = parseClassifyResponse(completion.choices[0]?.message?.content || '');
      } catch (err) {
        console.error(`[AutoClassify] GLM failed for ${c.id}, retry ${c.classifyRetries + 1}:`, err);
        await prisma.feedback.update({
          where: { id: c.id },
          data: {
            classifyRetries: c.classifyRetries + 1,
            classifyLockedAt: null,
            classifyLockedBy: null,
          },
        });
        failed++;
        continue;
      }

      if (!result) {
        result = ruleBasedClassify(c.content || '', c.rating);
      }

      const check = await prisma.feedback.findUnique({
        where: { id: c.id },
        select: { classifyLockedBy: true, aiAnalyzedAt: true },
      });
      if (!check || check.classifyLockedBy !== CRON_LOCK_ID || check.aiAnalyzedAt) {
        skipped++;
        continue;
      }

      await prisma.feedback.update({
        where: { id: c.id },
        data: {
          l1Category: result.L1 || null,
          l2Category: result.L2 || null,
          l3Categories: result.L3,
          tags: result.tags,
          sentiment: result.sentiment,
          aiConfidence: result.confidence,
          aiReasoning: result.reasoning,
          aiAnalyzedAt: new Date(),
        },
      });
      success++;
    }

    const remaining = await prisma.feedback.count({
      where: { isPending: false, aiAnalyzedAt: null },
    });

    return NextResponse.json({
      message: `自动分类完成`,
      success,
      failed,
      skipped,
      remaining,
    });
  } catch (error) {
    console.error('[AutoClassify] Error:', error);
    return NextResponse.json({ error: 'Auto-classify failed' }, { status: 500 });
  }
}
