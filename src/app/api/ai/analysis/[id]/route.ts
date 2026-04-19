import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const record = await prisma.analysisHistory.findUnique({ where: { id } });
    if (!record) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    return NextResponse.json({
      data: {
        ...record,
        result: JSON.parse(record.resultJson),
      },
    });
  } catch (error) {
    console.error('Failed to fetch analysis detail:', error);
    return NextResponse.json({ error: 'Failed to fetch' }, { status: 500 });
  }
}
