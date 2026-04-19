import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;

    const feedback = await prisma.feedback.findUnique({
      where: { id },
    });

    if (!feedback) {
      return NextResponse.json(
        { error: 'Feedback not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({ data: feedback });
  } catch (error) {
    console.error('Failed to fetch feedback detail:', error);
    return NextResponse.json(
      { error: 'Failed to fetch feedback detail' },
      { status: 500 }
    );
  }
}
