import { NextRequest, NextResponse } from 'next/server';
import { autoClassify } from '@/lib/auto-classify';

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

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
    if (!checkRateLimit(ip)) {
      return NextResponse.json({ error: '请求过于频繁，请稍后再试' }, { status: 429 });
    }

    const body = await request.json();
    const { feedbackId, content, rating } = body;

    if (!feedbackId) {
      return NextResponse.json({ error: 'feedbackId is required' }, { status: 400 });
    }

    const { result, source } = await autoClassify(feedbackId, content, rating || 3);
    return NextResponse.json({ data: result, source });
  } catch (error) {
    console.error('Failed to analyze feedback:', error);
    return NextResponse.json({ error: 'Failed to analyze feedback' }, { status: 500 });
  }
}
