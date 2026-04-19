import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as fs from 'fs';
import * as path from 'path';
import 'dotenv/config';

const adapter = new PrismaPg(process.env.DATABASE_URL!);
const prisma = new PrismaClient({ adapter });

const DATA_DIR = '/Users/zuquan/test/data/raw';

const INCIDENT_KEYWORDS = ['撞', '碰撞', '受伤', '伤', '投诉', '媒体', '冒烟', '起火', '报警', '医院'];

function hasIncidentKeyword(content: string): boolean {
  return INCIDENT_KEYWORDS.some(kw => content.includes(kw));
}

/**
 * Replace $D-N placeholders with absolute dates based on NOW as anchor.
 * Pattern: $D-N or $D+N where N is days offset
 * Example: "$D-3T14:32:00+08:00" → "2026-04-15T14:32:00+08:00" (if today is 2026-04-18)
 */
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

interface RawFeedback {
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
  l1Category?: string;
  l2Category?: string;
  l3Categories?: string[];
  tags?: string[];
  sentiment?: string;
  aiConfidence?: number;
  aiReasoning?: string;
  aiAnalyzedAt?: string;
}

export async function seedDatabase() {
  const now = new Date();
  console.log(`[Seed] Starting at ${now.toISOString()}`);
  console.log(`[Seed] Reading data from: ${DATA_DIR}`);

  // 1. Read all JSON files
  const files = fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.json'));
  console.log(`[Seed] Found ${files.length} JSON files: ${files.join(', ')}`);

  let allRecords: RawFeedback[] = [];
  for (const file of files) {
    const filePath = path.join(DATA_DIR, file);
    const raw = fs.readFileSync(filePath, 'utf-8');
    // Replace date placeholders in the raw JSON string
    const processed = replaceDatePlaceholders(raw, now);
    const records: RawFeedback[] = JSON.parse(processed);
    console.log(`[Seed]   ${file}: ${records.length} records`);
    allRecords = allRecords.concat(records);
  }
  console.log(`[Seed] Total records: ${allRecords.length}`);

  // 2. Upsert each record
  let upsertCount = 0;
  const ratingDist: Record<number, number> = {};
  const cityDist: Record<string, number> = {};
  let incidentCount = 0;

  for (const record of allRecords) {
    const incidentFlag = hasIncidentKeyword(record.content || '');
    if (incidentFlag) incidentCount++;

    // Track distributions
    ratingDist[record.rating] = (ratingDist[record.rating] || 0) + 1;
    cityDist[record.city] = (cityDist[record.city] || 0) + 1;

    await prisma.feedback.upsert({
      where: { tripId: record.tripId },
      update: {
        passengerId: record.passengerId,
        vehicleId: record.vehicleId,
        city: record.city,
        route: record.route,
        pickupLocation: record.pickupLocation,
        dropoffLocation: record.dropoffLocation,
        tripStartAt: new Date(record.tripStartAt),
        tripDuration: record.tripDuration,
        tripDistance: record.tripDistance,
        waitingTime: record.waitingTime,
        rating: record.rating,
        content: record.content,
        weather: record.weather || null,
        l1Category: record.l1Category || null,
        l2Category: record.l2Category || null,
        l3Categories: record.l3Categories || [],
        tags: record.tags || [],
        sentiment: record.sentiment || null,
        aiConfidence: record.aiConfidence || null,
        aiReasoning: record.aiReasoning || null,
        aiAnalyzedAt: record.aiAnalyzedAt ? new Date(record.aiAnalyzedAt) : null,
        hasIncidentKeyword: incidentFlag,
      },
      create: {
        passengerId: record.passengerId,
        tripId: record.tripId,
        vehicleId: record.vehicleId,
        city: record.city,
        route: record.route,
        pickupLocation: record.pickupLocation,
        dropoffLocation: record.dropoffLocation,
        tripStartAt: new Date(record.tripStartAt),
        tripDuration: record.tripDuration,
        tripDistance: record.tripDistance,
        waitingTime: record.waitingTime,
        rating: record.rating,
        content: record.content,
        weather: record.weather || null,
        l1Category: record.l1Category || null,
        l2Category: record.l2Category || null,
        l3Categories: record.l3Categories || [],
        tags: record.tags || [],
        sentiment: record.sentiment || null,
        aiConfidence: record.aiConfidence || null,
        aiReasoning: record.aiReasoning || null,
        aiAnalyzedAt: record.aiAnalyzedAt ? new Date(record.aiAnalyzedAt) : null,
        hasIncidentKeyword: incidentFlag,
      },
    });
    upsertCount++;
  }

  // 3. Print statistics
  console.log(`\n[Seed] === Statistics ===`);
  console.log(`[Seed] Total upserted: ${upsertCount}`);
  console.log(`[Seed] Incident keyword flagged: ${incidentCount}`);
  console.log(`[Seed] Rating distribution:`);
  for (const rating of Object.keys(ratingDist).sort()) {
    console.log(`[Seed]   ${rating} star: ${ratingDist[Number(rating)]}`);
  }
  console.log(`[Seed] City distribution:`);
  for (const [city, count] of Object.entries(cityDist).sort((a, b) => b[1] - a[1])) {
    console.log(`[Seed]   ${city}: ${count}`);
  }
  console.log(`[Seed] Done!`);
}

async function main() {
  try {
    await seedDatabase();
  } catch (e) {
    console.error('[Seed] Error:', e);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
