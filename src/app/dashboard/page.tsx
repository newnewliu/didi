'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  ComposedChart,
  Line,
  Bar,
  BarChart,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';

// Types
interface DashboardData {
  totalFeedback: number;
  avgRating: number;
  positiveRate: number;
  negativeRate: number;
  safetyAlertCount: number;
  incidentCount: number;
  ratingDistribution: { rating: number; count: number }[];
  categoryDistribution: { category: string; count: number }[];
  trendData: { date: string; avgRating: number; count: number }[];
  cityDistribution: { city: string; count: number; avgRating: number }[];
}

interface AISummaryData {
  summary: string;
  topIssues: { issue: string; count: number; percentage: number }[];
  suggestions: string[];
  source: 'ai' | 'template' | 'cache';
}

// Colors
const PIE_COLORS = ['#6366f1', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6'];
const RATING_COLORS: Record<number, string> = {
  1: '#ef4444',
  2: '#f97316',
  3: '#9ca3af',
  4: '#86efac',
  5: '#22c55e',
};

const CITIES = ['全部', '北京', '上海', '广州', '深圳', '成都'];
const TIME_RANGES = [
  { value: '7d', label: '最近7天' },
  { value: '30d', label: '最近30天' },
  { value: 'all', label: '全部' },
];

function getDateRange(range: string): { dateFrom?: string; dateTo?: string } {
  const now = new Date();
  const dateTo = now.toISOString().split('T')[0];
  if (range === '7d') {
    const from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return { dateFrom: from.toISOString().split('T')[0], dateTo };
  }
  if (range === '30d') {
    const from = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return { dateFrom: from.toISOString().split('T')[0], dateTo };
  }
  return {};
}

function getRatingColor(rating: number): string {
  if (rating >= 4) return 'text-green-600';
  if (rating >= 3) return 'text-gray-600';
  return 'text-red-600';
}

function SourceBadge({ source }: { source: string }) {
  const map: Record<string, { icon: string; label: string }> = {
    ai: { icon: '\u{1F916}', label: 'AI 生成' },
    template: { icon: '\u{1F4CB}', label: '模板生成' },
    cache: { icon: '\u{1F4BE}', label: '缓存' },
  };
  const info = map[source] || map.ai;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
      {info.icon} {info.label}
    </span>
  );
}

function SkeletonCard() {
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="h-4 w-20 animate-pulse rounded bg-muted" />
      </CardHeader>
      <CardContent>
        <div className="h-8 w-16 animate-pulse rounded bg-muted" />
      </CardContent>
    </Card>
  );
}

function SkeletonChart() {
  return (
    <Card>
      <CardHeader>
        <div className="h-5 w-28 animate-pulse rounded bg-muted" />
      </CardHeader>
      <CardContent>
        <div className="h-64 w-full animate-pulse rounded bg-muted" />
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const [city, setCity] = useState('全部');
  const [timeRange, setTimeRange] = useState('7d');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [aiSummary, setAiSummary] = useState<AISummaryData | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (city !== '全部') params.set('city', city);
      const { dateFrom, dateTo } = getDateRange(timeRange);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);

      const res = await fetch(`/api/dashboard?${params.toString()}`);
      const json = await res.json();
      setData(json.data);
    } catch (err) {
      console.error('Failed to fetch dashboard data:', err);
    } finally {
      setLoading(false);
    }
  }, [city, timeRange]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const handleGenerateSummary = async () => {
    setAiLoading(true);
    setAiSummary(null);
    try {
      const { dateFrom, dateTo } = getDateRange(timeRange);
      const res = await fetch('/api/ai/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filters: {
            city: city !== '全部' ? city : undefined,
            dateFrom,
            dateTo,
          },
        }),
      });
      const json = await res.json();
      setAiSummary(json.data);
    } catch (err) {
      console.error('Failed to generate AI summary:', err);
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-3xl font-bold tracking-tight">仪表盘</h1>
        <div className="flex items-center gap-3">
          {/* City filter */}
          <Select value={city} onValueChange={(v) => { if (v) setCity(v); }}>
            <SelectTrigger className="w-[120px]">
              <SelectValue placeholder="选择城市" />
            </SelectTrigger>
            <SelectContent>
              {CITIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Time range filter */}
          <Select value={timeRange} onValueChange={(v) => { if (v) setTimeRange(v); }}>
            <SelectTrigger className="w-[120px]">
              <SelectValue placeholder="时间范围" />
            </SelectTrigger>
            <SelectContent>
              {TIME_RANGES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Metric Cards */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : data ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {/* Total Feedback */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                总反馈数
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold">{data.totalFeedback}</span>
                <span className="text-sm text-green-600">&#x2191; 日环比</span>
              </div>
            </CardContent>
          </Card>

          {/* Average Rating */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                平均评分
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-baseline gap-2">
                <span className={`text-3xl font-bold ${getRatingColor(data.avgRating)}`}>
                  {data.avgRating.toFixed(1)}
                </span>
                <span className="text-lg text-yellow-500">&#9733;</span>
              </div>
            </CardContent>
          </Card>

          {/* Positive Rate */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                好评率
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-baseline gap-2">
                <span
                  className={`text-3xl font-bold ${
                    data.positiveRate >= 0.5 ? 'text-green-600' : 'text-red-600'
                  }`}
                >
                  {(data.positiveRate * 100).toFixed(1)}%
                </span>
                {data.positiveRate >= 0.5 ? (
                  <span className="text-sm text-green-600">&#x2191;</span>
                ) : (
                  <span className="text-sm text-red-600">&#x2193;</span>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Safety Alerts */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                安全反馈数
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col">
                <span className="text-3xl font-bold text-red-600">
                  {data.safetyAlertCount}
                </span>
                <span className="text-xs text-muted-foreground">
                  待回访: {data.incidentCount}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Charts Row 1 */}
      {loading ? (
        <div className="grid gap-6 md:grid-cols-2">
          <SkeletonChart />
          <SkeletonChart />
        </div>
      ) : data ? (
        <div className="grid gap-6 md:grid-cols-2">
          {/* Rating Trend - ComposedChart */}
          <Card>
            <CardHeader>
              <CardTitle>评分趋势</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={data.trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 12 }}
                      tickFormatter={(v) => v.slice(5)}
                    />
                    <YAxis
                      yAxisId="left"
                      domain={[0, 5]}
                      tick={{ fontSize: 12 }}
                      label={{ value: '评分', angle: -90, position: 'insideLeft', fontSize: 12 }}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 12 }}
                      label={{ value: '数量', angle: 90, position: 'insideRight', fontSize: 12 }}
                    />
                    <Tooltip />
                    <Legend />
                    <Bar
                      yAxisId="right"
                      dataKey="count"
                      name="反馈数量"
                      fill="#d1d5db"
                      radius={[2, 2, 0, 0]}
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="avgRating"
                      name="平均评分"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* Category Distribution - PieChart */}
          <Card>
            <CardHeader>
              <CardTitle>分类分布</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.categoryDistribution}
                      dataKey="count"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      outerRadius={100}
                      label={({ name, percent }: { name?: string; percent?: number }) =>
                        `${name || ''} ${((percent || 0) * 100).toFixed(0)}%`
                      }
                      labelLine
                    >
                      {data.categoryDistribution.map((_, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={PIE_COLORS[index % PIE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Charts Row 2 */}
      {loading ? (
        <div className="grid gap-6 md:grid-cols-2">
          <SkeletonChart />
          <SkeletonChart />
        </div>
      ) : data ? (
        <div className="grid gap-6 md:grid-cols-2">
          {/* Rating Distribution - BarChart */}
          <Card>
            <CardHeader>
              <CardTitle>评分分布</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.ratingDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis
                      dataKey="rating"
                      tick={{ fontSize: 12 }}
                      tickFormatter={(v) => `${v} 星`}
                    />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="数量" radius={[4, 4, 0, 0]}>
                      {data.ratingDistribution.map((entry) => (
                        <Cell
                          key={`rating-${entry.rating}`}
                          fill={RATING_COLORS[entry.rating] || '#9ca3af'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* City Comparison - Grouped BarChart */}
          <Card>
            <CardHeader>
              <CardTitle>城市对比</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.cityDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="city" tick={{ fontSize: 12 }} />
                    <YAxis
                      yAxisId="left"
                      tick={{ fontSize: 12 }}
                      label={{ value: '评分', angle: -90, position: 'insideLeft', fontSize: 12 }}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 12 }}
                      label={{ value: '数量', angle: 90, position: 'insideRight', fontSize: 12 }}
                    />
                    <Tooltip />
                    <Legend />
                    <Bar
                      yAxisId="left"
                      dataKey="avgRating"
                      name="平均评分"
                      fill="#6366f1"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      yAxisId="right"
                      dataKey="count"
                      name="反馈数"
                      fill="#f59e0b"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* AI Summary */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>AI 摘要</CardTitle>
            <Button
              onClick={handleGenerateSummary}
              disabled={aiLoading}
              variant="default"
              size="default"
            >
              {aiLoading ? '生成中...' : '生成 AI 摘要'}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {aiLoading ? (
            <div className="space-y-3">
              <div className="h-4 w-full animate-pulse rounded bg-muted" />
              <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
              <div className="mt-4 h-20 w-full animate-pulse rounded bg-muted" />
            </div>
          ) : aiSummary ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <SourceBadge source={aiSummary.source} />
              </div>

              <div>
                <h4 className="mb-1 font-medium text-sm text-muted-foreground">摘要</h4>
                <p className="text-sm leading-relaxed">{aiSummary.summary}</p>
              </div>

              {aiSummary.topIssues.length > 0 && (
                <div>
                  <h4 className="mb-2 font-medium text-sm text-muted-foreground">
                    Top 问题
                  </h4>
                  <ul className="space-y-1">
                    {aiSummary.topIssues.map((item, i) => (
                      <li
                        key={i}
                        className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-1.5 text-sm"
                      >
                        <span>{item.issue}</span>
                        <span className="text-muted-foreground">
                          {item.count} 次 ({item.percentage}%)
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {aiSummary.suggestions.length > 0 && (
                <div>
                  <h4 className="mb-2 font-medium text-sm text-muted-foreground">
                    建议
                  </h4>
                  <ul className="list-inside list-disc space-y-1 text-sm">
                    {aiSummary.suggestions.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              点击&ldquo;生成 AI 摘要&rdquo;按钮，基于当前筛选条件生成智能分析报告。
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
