import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autoClassify } from '@/lib/auto-classify';
import { ruleBasedClassify } from '@/lib/ai-fallback';

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const secret = body.secret || request.headers.get('x-admin-secret');
    if (!secret || secret !== process.env.ADMIN_SECRET) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const mode = body.mode || 'fast';
    const batchSize = mode === 'fast' ? 200 : 50;

    const unclassified = await prisma.feedback.findMany({
      where: { aiAnalyzedAt: null, isPending: false },
      select: { id: true, content: true, rating: true },
      take: batchSize,
    });

    if (unclassified.length === 0) {
      return NextResponse.json({ message: '所有反馈已分类完成', classified: 0, remaining: 0 });
    }

    let success = 0;
    let failed = 0;

    for (const fb of unclassified) {
      try {
        if (mode === 'fast') {
          const result = ruleBasedClassify(fb.content || '', fb.rating);
          await prisma.feedback.update({
            where: { id: fb.id },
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
        } else {
          await autoClassify(fb.id, fb.content, fb.rating);
        }
        success++;
      } catch (err) {
        failed++;
        console.error(`Classify failed for ${fb.id}:`, err);
      }
    }

    const remaining = await prisma.feedback.count({
      where: { aiAnalyzedAt: null, isPending: false },
    });

    return NextResponse.json({
      message: `本批次分类完成 (${mode} 模式)`,
      classified: success,
      failed,
      remaining,
    });
  } catch (error) {
    console.error('Batch classify error:', error);
    return NextResponse.json({ error: 'Failed to batch classify' }, { status: 500 });
  }
}
