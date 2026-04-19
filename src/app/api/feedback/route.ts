import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { FeedbackFilters } from '@/types';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    const filters: FeedbackFilters = {
      city: searchParams.get('city') || undefined,
      route: searchParams.get('route') || undefined,
      vehicleId: searchParams.get('vehicleId') || undefined,
      rating: searchParams.get('rating')
        ? searchParams.get('rating')!.split(',').map(Number)
        : undefined,
      sentiment: searchParams.get('sentiment') || undefined,
      l1Category: searchParams.get('l1Category') || undefined,
      l2Category: searchParams.get('l2Category') || undefined,
      dateFrom: searchParams.get('dateFrom') || undefined,
      dateTo: searchParams.get('dateTo') || undefined,
      search: searchParams.get('search') || undefined,
      page: Number(searchParams.get('page')) || 1,
      pageSize: Math.min(Number(searchParams.get('pageSize')) || 20, 100),
      sortBy: searchParams.get('sortBy') || 'tripStartAt',
      sortOrder: (searchParams.get('sortOrder') as 'asc' | 'desc') || 'desc',
    };

    const where: Record<string, unknown> = { isPending: false };

    if (filters.city) where.city = filters.city;
    if (filters.route) where.route = filters.route;
    if (filters.vehicleId) where.vehicleId = filters.vehicleId;
    if (filters.rating && filters.rating.length > 0) where.rating = { in: filters.rating };
    if (filters.sentiment) where.sentiment = filters.sentiment;
    if (filters.l1Category) where.l1Category = filters.l1Category;
    if (filters.l2Category) where.l2Category = filters.l2Category;
    if (filters.dateFrom || filters.dateTo) {
      where.tripStartAt = {
        ...(filters.dateFrom ? { gte: new Date(filters.dateFrom) } : {}),
        ...(filters.dateTo ? { lte: new Date(filters.dateTo) } : {}),
      };
    }
    if (filters.search) {
      where.content = { contains: filters.search, mode: 'insensitive' };
    }

    const classifySource = searchParams.get('classifySource') || '';
    if (classifySource === 'ai') {
      where.aiReasoning = { startsWith: '[ai]' };
    } else if (classifySource === 'rule') {
      where.aiReasoning = { startsWith: '[rule]' };
    } else if (classifySource === 'unclassified') {
      where.OR = [
        { aiAnalyzedAt: null },
        { l1Category: null },
        { l1Category: '' },
      ];
    }

    const page = filters.page!;
    const pageSize = filters.pageSize!;
    const skip = (page - 1) * pageSize;

    const notPending = { isPending: false };

    const [data, total, cities, routes, l1Categories, l2Categories, sentiments, pendingCount] = await Promise.all([
      prisma.feedback.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { [filters.sortBy!]: filters.sortOrder },
      }),
      prisma.feedback.count({ where }),
      prisma.feedback.findMany({
        where: notPending,
        select: { city: true },
        distinct: ['city'],
      }),
      prisma.feedback.findMany({
        where: notPending,
        select: { route: true },
        distinct: ['route'],
      }),
      prisma.feedback.findMany({
        where: { ...notPending, l1Category: { not: null } },
        select: { l1Category: true },
        distinct: ['l1Category'],
      }),
      prisma.feedback.findMany({
        where: { ...notPending, l2Category: { not: null } },
        select: { l2Category: true },
        distinct: ['l2Category'],
      }),
      prisma.feedback.findMany({
        where: { ...notPending, sentiment: { not: null } },
        select: { sentiment: true },
        distinct: ['sentiment'],
      }),
      prisma.feedback.count({ where: { isPending: true } }),
    ]);

    return NextResponse.json({
      data,
      total,
      page,
      pageSize,
      pendingCount,
      filterOptions: {
        cities: cities.map((c: { city: string }) => c.city),
        routes: routes.map((r: { route: string }) => r.route),
        l1Categories: l1Categories.map((l: { l1Category: string | null }) => l.l1Category),
        l2Categories: l2Categories.map((l: { l2Category: string | null }) => l.l2Category),
        sentiments: sentiments.map((s: { sentiment: string | null }) => s.sentiment),
      },
    });
  } catch (error) {
    console.error('Failed to fetch feedback:', error);
    return NextResponse.json({ error: 'Failed to fetch feedback' }, { status: 500 });
  }
}
