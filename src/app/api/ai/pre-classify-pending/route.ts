import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ruleBasedClassify } from '@/lib/ai-fallback';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const secret = body.secret || request.headers.get('x-admin-secret');
    if (!secret || secret !== process.env.ADMIN_SECRET) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const unclassified = await prisma.feedback.findMany({
      where: { aiAnalyzedAt: null, isPending: true },
      select: { id: true, content: true, rating: true },
      take: 500,
    });

    let count = 0;
    for (const fb of unclassified) {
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
      count++;
    }

    return NextResponse.json({ message: `预分类完成`, classified: count });
  } catch (error) {
    console.error('Pre-classify error:', error);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
