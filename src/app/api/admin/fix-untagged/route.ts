import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ruleBasedClassify } from '@/lib/ai-fallback';

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const secret = body.secret || request.headers.get('x-admin-secret');
    if (!secret || secret !== process.env.ADMIN_SECRET) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const untagged = await prisma.feedback.findMany({
      where: { isPending: false, aiAnalyzedAt: null },
      select: { id: true, content: true, rating: true },
    });

    let fixed = 0;
    for (const fb of untagged) {
      const result = ruleBasedClassify(fb.content || '', fb.rating);
      await prisma.feedback.update({
        where: { id: fb.id },
        data: {
          l1Category: result.L1 || null,
          l2Category: result.L2 || null,
          l3Categories: result.L3 || [],
          tags: result.tags || [],
          sentiment: result.sentiment || null,
          aiConfidence: result.confidence ?? null,
          aiReasoning: `[rule] ${result.reasoning || ''}`,
          aiAnalyzedAt: new Date(),
          classifyLockedAt: null,
          classifyLockedBy: null,
        },
      });
      fixed++;
    }

    const total = await prisma.feedback.count({ where: { isPending: false } });
    const stillUntagged = await prisma.feedback.count({ where: { isPending: false, aiAnalyzedAt: null } });

    return NextResponse.json({
      message: `修复完成`,
      fixed,
      total,
      stillUntagged,
    });
  } catch (error) {
    console.error('Fix untagged error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
