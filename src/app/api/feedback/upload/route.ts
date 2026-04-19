import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autoClassify } from '@/lib/auto-classify';

const INCIDENT_KEYWORDS = ['撞', '碰撞', '受伤', '伤', '投诉', '媒体', '冒烟', '起火', '报警', '医院'];

function hasIncidentKeyword(content: string): boolean {
  return INCIDENT_KEYWORDS.some(kw => content.includes(kw));
}

function replaceDatePlaceholders(text: string, now: Date): string {
  return text.replace(/\$D(-?\d+)/g, (_match, offsetStr) => {
    const offset = parseInt(offsetStr, 10);
    const target = new Date(now);
    target.setDate(target.getDate() + offset);
    const year = target.getFullYear();
    const month = String(target.getMonth() + 1).padStart(2, '0');
    const day = String(target.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const secret = formData.get('secret') as string;

    if (!secret || secret !== process.env.ADMIN_SECRET) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const file = formData.get('file') as File;
    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    const text = await file.text();
    const now = new Date();
    const processed = replaceDatePlaceholders(text, now);

    let records: Record<string, unknown>[];
    try {
      records = JSON.parse(processed);
      if (!Array.isArray(records)) {
        records = [records];
      }
    } catch {
      return NextResponse.json({ error: 'Invalid JSON file' }, { status: 400 });
    }

    let success = 0;
    let failed = 0;

    for (const record of records) {
      try {
        const content = (record.content as string) || '';
        const incidentFlag = hasIncidentKeyword(content);
        const feedback = await prisma.feedback.create({
          data: {
            passengerId: (record.passengerId as string) || '',
            tripId: (record.tripId as string) || `trip-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            vehicleId: (record.vehicleId as string) || '',
            city: (record.city as string) || '',
            route: (record.route as string) || '',
            pickupLocation: (record.pickupLocation as string) || '',
            dropoffLocation: (record.dropoffLocation as string) || '',
            tripStartAt: record.tripStartAt ? new Date(record.tripStartAt as string) : new Date(),
            tripDuration: (record.tripDuration as number) || 0,
            tripDistance: (record.tripDistance as number) || 0,
            waitingTime: (record.waitingTime as number) || 0,
            rating: (record.rating as number) || 3,
            content,
            weather: (record.weather as string) || null,
            hasIncidentKeyword: incidentFlag,
          },
        });

        autoClassify(feedback.id, content, (record.rating as number) || 3).catch(err =>
          console.error(`Auto-classify failed for ${feedback.id}:`, err)
        );

        success++;
      } catch (err) {
        failed++;
        console.error('Upload record failed:', err);
      }
    }

    return NextResponse.json({
      success: true,
      imported: success,
      failed,
      total: records.length,
      fileName: file.name,
    });
  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json({ error: 'Failed to process upload' }, { status: 500 });
  }
}
