import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { DashboardMetrics } from '@/types';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    const city = searchParams.get('city') || undefined;
    const dateFrom = searchParams.get('dateFrom') || undefined;
    const dateTo = searchParams.get('dateTo') || undefined;

    // Build where clause
    const where: Record<string, unknown> = { isPending: false };
    if (city) {
      where.city = city;
    }
    if (dateFrom || dateTo) {
      where.tripStartAt = {
        ...(dateFrom ? { gte: new Date(dateFrom) } : {}),
        ...(dateTo ? { lte: new Date(dateTo) } : {}),
      };
    }

    // Execute aggregation queries in parallel
    const [
      totalFeedback,
      aggregation,
      positiveCount,
      negativeCount,
      safetyAlertCount,
      incidentCount,
      ratingDistribution,
      categoryDistribution,
      trendData,
      cityDistribution,
    ] = await Promise.all([
      // 1. Total count
      prisma.feedback.count({ where }),

      // 2. Average rating
      prisma.feedback.aggregate({
        where,
        _avg: { rating: true },
      }),

      // 3. Positive rate (rating >= 4)
      prisma.feedback.count({
        where: { ...where, rating: { gte: 4 } },
      }),

      // 4. Negative rate (rating <= 2)
      prisma.feedback.count({
        where: { ...where, rating: { lte: 2 } },
      }),

      // 5. Safety feedback count
      prisma.feedback.count({
        where: {
          ...where,
          OR: [
            { l1Category: '安全感受' },
            { tags: { has: 'safety_perception' } },
            { hasIncidentKeyword: true },
          ],
        },
      }),

      // 6. Incident follow-up count
      prisma.feedback.count({
        where: {
          ...where,
          OR: [
            { tags: { has: 'incident_followup_needed' } },
            { hasIncidentKeyword: true },
          ],
        },
      }),

      // 7. Rating distribution
      prisma.feedback.groupBy({
        by: ['rating'],
        where,
        _count: { rating: true },
        orderBy: { rating: 'asc' },
      }),

      // 8. Category distribution (non-null l1Category)
      prisma.feedback.groupBy({
        by: ['l1Category'],
        where: { ...where, l1Category: { not: null } },
        _count: { l1Category: true },
        orderBy: { _count: { l1Category: 'desc' } },
      }),

      // 9. Trend data - group by date using raw SQL
      (() => {
        const conditions: string[] = [];
        const params: unknown[] = [];

        if (city) {
          params.push(city);
          conditions.push(`city = $${params.length}`);
        }
        if (dateFrom) {
          params.push(new Date(dateFrom));
          conditions.push(`"tripStartAt" >= $${params.length}`);
        }
        if (dateTo) {
          params.push(new Date(dateTo));
          conditions.push(`"tripStartAt" <= $${params.length}`);
        }

        const whereClause = conditions.length > 0
          ? `WHERE ${conditions.join(' AND ')}`
          : '';

        return prisma.$queryRawUnsafe<
          { date: string; avg_rating: number; count: bigint }[]
        >(
          `SELECT
            TO_CHAR("tripStartAt"::date, 'YYYY-MM-DD') as date,
            AVG(rating)::float as avg_rating,
            COUNT(*)::bigint as count
          FROM "Feedback"
          ${whereClause}
          GROUP BY "tripStartAt"::date
          ORDER BY "tripStartAt"::date ASC`,
          ...params
        );
      })(),

      // 10. City distribution
      prisma.feedback.groupBy({
        by: ['city'],
        where,
        _count: { city: true },
        _avg: { rating: true },
        orderBy: { _count: { city: 'desc' } },
      }),
    ]);

    const metrics: DashboardMetrics = {
      totalFeedback,
      avgRating: aggregation._avg.rating ?? 0,
      positiveRate: totalFeedback > 0 ? positiveCount / totalFeedback : 0,
      negativeRate: totalFeedback > 0 ? negativeCount / totalFeedback : 0,
      safetyAlertCount,
      incidentCount,
      ratingDistribution: ratingDistribution.map((r: { rating: number; _count: { rating: number } }) => ({
        rating: r.rating,
        count: r._count.rating,
      })),
      categoryDistribution: categoryDistribution.map((c: { l1Category: string | null; _count: { l1Category: number } }) => ({
        category: c.l1Category!,
        count: c._count.l1Category,
      })),
      trendData: (trendData as { date: string; avg_rating: number; count: bigint }[]).map((t) => ({
        date: t.date,
        avgRating: Number(t.avg_rating),
        count: Number(t.count),
      })),
      cityDistribution: cityDistribution.map((c: { city: string; _count: { city: number }; _avg: { rating: number | null } }) => ({
        city: c.city,
        count: c._count.city,
        avgRating: c._avg.rating ?? 0,
      })),
    };

    return NextResponse.json({ data: metrics });
  } catch (error) {
    console.error('Failed to fetch dashboard metrics:', error);
    return NextResponse.json(
      { error: 'Failed to fetch dashboard metrics' },
      { status: 500 }
    );
  }
}
