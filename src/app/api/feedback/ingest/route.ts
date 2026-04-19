import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autoClassify } from '@/lib/auto-classify';

const INCIDENT_KEYWORDS = ['撞', '碰撞', '受伤', '伤', '投诉', '媒体', '冒烟', '起火', '报警', '医院'];

function hasIncidentKeyword(content: string): boolean {
  return INCIDENT_KEYWORDS.some(kw => content.includes(kw));
}

interface IngestRecord {
  passengerId: string;
  tripId: string;
  vehicleId: string;
  city: string;
  route: string;
  pickupLocation: string;
  dropoffLocation: string;
  tripStartAt: string;
  tripDuration: number;
  tripDistance: number;
  waitingTime: number;
  rating: number;
  content: string;
  weather?: string;
}

function validateRecord(r: unknown): r is IngestRecord {
  const rec = r as Record<string, unknown>;
  return (
    typeof rec.passengerId === 'string' &&
    typeof rec.tripId === 'string' &&
    typeof rec.vehicleId === 'string' &&
    typeof rec.city === 'string' &&
    typeof rec.route === 'string' &&
    typeof rec.rating === 'number'
  );
}

export async function POST(request: NextRequest) {
  try {
    const secret = request.headers.get('x-admin-secret');
    if (!secret || secret !== process.env.ADMIN_SECRET) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const records: unknown[] = Array.isArray(body) ? body : [body];

    let success = 0;
    let failed = 0;
    const errors: string[] = [];

    for (const record of records) {
      if (!validateRecord(record)) {
        failed++;
        errors.push(`Invalid record: missing required fields`);
        continue;
      }

      try {
        const incidentFlag = hasIncidentKeyword(record.content || '');
        const feedback = await prisma.feedback.create({
          data: {
            passengerId: record.passengerId,
            tripId: record.tripId,
            vehicleId: record.vehicleId,
            city: record.city,
            route: record.route,
            pickupLocation: record.pickupLocation || '',
            dropoffLocation: record.dropoffLocation || '',
            tripStartAt: new Date(record.tripStartAt),
            tripDuration: record.tripDuration || 0,
            tripDistance: record.tripDistance || 0,
            waitingTime: record.waitingTime || 0,
            rating: record.rating,
            content: record.content || '',
            weather: record.weather || null,
            hasIncidentKeyword: incidentFlag,
          },
        });

        autoClassify(feedback.id, record.content, record.rating).catch(err =>
          console.error(`Auto-classify failed for ${feedback.id}:`, err)
        );

        success++;
      } catch (err) {
        failed++;
        const msg = err instanceof Error ? err.message : 'Unknown error';
        errors.push(`tripId=${record.tripId}: ${msg}`);
      }
    }

    return NextResponse.json({
      success: true,
      imported: success,
      failed,
      total: records.length,
      errors: errors.slice(0, 10),
    });
  } catch (error) {
    console.error('Ingest error:', error);
    return NextResponse.json({ error: 'Failed to ingest data' }, { status: 500 });
  }
}
