'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

const L1_CATEGORIES = ['行驶体验', '车内环境', '接驾体验', '路线规划', '安全感受'];
const CITIES = ['北京', '上海', '广州', '深圳', '成都'];

interface AnalysisResult {
  summary: string;
  topIssues: { issue: string; count: number; percentage: number }[];
  insights: string[];
  suggestions: string[];
  riskAlerts: string[];
  stats: {
    totalMatched: number;
    avgRating: number;
    sampleSize: number;
    l1Distribution: Record<string, number>;
    l2Distribution: Record<string, number>;
    ratingDistribution: Record<string, number>;
  };
  samples: {
    id: string;
    content: string;
    rating: number;
    city: string;
    l1Category: string | null;
    l2Category: string | null;
    sentiment: string | null;
    tripStartAt: string;
  }[];
  source: 'ai' | 'template';
}

interface HistoryItem {
  id: string;
  filterDesc: string;
  totalMatched: number;
  avgRating: number;
  source: string;
  createdAt: string;
}

const SENTIMENT_MAP: Record<string, string> = {
  positive: '正面',
  negative: '负面',
  neutral: '中性',
};

export default function AnalysisPage() {
  return (
    <Suspense fallback={<div className="p-6">加载中...</div>}>
      <AnalysisContent />
    </Suspense>
  );
}

function AnalysisContent() {
  const searchParams = useSearchParams();
  const isBatchMode = searchParams.get('mode') === 'batch';

  const [selectedL1, setSelectedL1] = useState<string[]>([]);
  const [selectedRatings, setSelectedRatings] = useState<number[]>([]);
  const [selectedCities, setSelectedCities] = useState<string[]>([]);
  const [sentiment, setSentiment] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [showSamples, setShowSamples] = useState(false);

  const [nlQuery, setNlQuery] = useState('');
  const [nlParsing, setNlParsing] = useState(false);
  const [nlMsg, setNlMsg] = useState('');
  const [atomicCriteria, setAtomicCriteria] = useState<{ criterion: string; type: string; mappedTo: string; value: string }[]>([]);
  const [nlReasoning, setNlReasoning] = useState('');
  const [extraFilters, setExtraFilters] = useState<{ search?: string; minContentLength?: number; tags?: string[] }>({});

  const [batchIds, setBatchIds] = useState<string[]>([]);

  const fetchHistory = async () => {
    setHistoryLoading(true);
    try {
      const res = await fetch('/api/ai/analysis?limit=20');
      const json = await res.json();
      if (json.data) setHistory(json.data);
    } catch { /* ignore */ }
    finally { setHistoryLoading(false); }
  };

  useEffect(() => { fetchHistory(); }, []);

  useEffect(() => {
    if (isBatchMode) {
      try {
        const stored = sessionStorage.getItem('batchAnalysisIds');
        if (stored) {
          const ids = JSON.parse(stored);
          setBatchIds(ids);
          sessionStorage.removeItem('batchAnalysisIds');
        }
      } catch { /* ignore */ }
    }
  }, [isBatchMode]);

  const toggleItem = <T,>(arr: T[], item: T, setter: (v: T[]) => void) => {
    setter(arr.includes(item) ? arr.filter(x => x !== item) : [...arr, item]);
  };

  const getParamsSummary = () => {
    if (batchIds.length > 0) return `批量选择: ${batchIds.length} 条反馈`;
    const parts: string[] = [];
    if (selectedL1.length) parts.push(`分类: ${selectedL1.join(', ')}`);
    if (selectedRatings.length) parts.push(`评分: ${selectedRatings.join(', ')}星`);
    if (selectedCities.length) parts.push(`城市: ${selectedCities.join(', ')}`);
    if (sentiment) parts.push(`情感: ${SENTIMENT_MAP[sentiment] || sentiment}`);
    if (dateFrom || dateTo) parts.push(`日期: ${dateFrom || '...'} ~ ${dateTo || '...'}`);
    if (extraFilters.search) parts.push(`搜索: "${extraFilters.search}"`);
    if (extraFilters.tags?.length) parts.push(`标签: ${extraFilters.tags.join(', ')}`);
    if (extraFilters.minContentLength && extraFilters.minContentLength > 0) parts.push(`字数 ≥ ${extraFilters.minContentLength}`);
    return parts.length > 0 ? parts.join(' | ') : '全部数据';
  };

  const handleNlParse = async () => {
    if (!nlQuery.trim()) return;
    setNlParsing(true);
    setNlMsg('');
    setAtomicCriteria([]);
    setNlReasoning('');
    try {
      const res = await fetch('/api/ai/parse-query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: nlQuery }),
      });
      const json = await res.json();
      if (json.filters) {
        const f = json.filters;
        if (f.l1Categories) setSelectedL1(f.l1Categories);
        if (f.ratings) setSelectedRatings(f.ratings);
        if (f.cities) setSelectedCities(f.cities);
        if (f.sentiment) setSentiment(f.sentiment);
        if (f.dateFrom) setDateFrom(f.dateFrom);
        if (f.dateTo) setDateTo(f.dateTo);
        setExtraFilters({
          search: f.search || '',
          minContentLength: f.minContentLength || 0,
          tags: f.tags || [],
        });
        if (json.atomicCriteria?.length > 0) setAtomicCriteria(json.atomicCriteria);
        if (json.reasoning) setNlReasoning(json.reasoning);
        setNlMsg('已解析筛选条件，请确认后点击"开始分析"');
        setBatchIds([]);
      } else {
        setNlMsg(json.error || '无法解析查询');
      }
    } catch {
      setNlMsg('解析失败，请重试');
    } finally {
      setNlParsing(false);
      setTimeout(() => setNlMsg(''), 6000);
    }
  };

  const handleAnalyze = async () => {
    setLoading(true);
    setResult(null);
    try {
      const body: Record<string, unknown> = {};

      if (batchIds.length > 0) {
        body.feedbackIds = batchIds;
      } else {
        if (selectedL1.length > 0) body.l1Categories = selectedL1;
        if (selectedRatings.length > 0) body.ratings = selectedRatings;
        if (selectedCities.length > 0) body.cities = selectedCities;
        if (sentiment) body.sentiment = sentiment;
        if (dateFrom) body.dateFrom = dateFrom;
        if (dateTo) body.dateTo = dateTo;
        if (extraFilters.search) body.search = extraFilters.search;
        if (extraFilters.minContentLength && extraFilters.minContentLength > 0) body.minContentLength = extraFilters.minContentLength;
        if (extraFilters.tags && extraFilters.tags.length > 0) body.tags = extraFilters.tags;
      }

      const res = await fetch('/api/ai/analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (json.data) {
        setResult(json.data);
        fetchHistory();
      }
    } catch (err) {
      console.error('Analysis failed:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadHistory = async (item: HistoryItem) => {
    try {
      const res = await fetch(`/api/ai/analysis/${item.id}`);
      const json = await res.json();
      if (json.data?.result) {
        setResult(json.data.result);
        setShowSamples(false);
      }
    } catch {
      console.error('Failed to load history');
    }
  };

  const handleClearBatch = () => {
    setBatchIds([]);
  };

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-3xl font-bold tracking-tight">AI 分析</h1>

      {/* Batch Mode Indicator */}
      {batchIds.length > 0 && (
        <div className="flex items-center gap-3 rounded-lg bg-blue-50 border border-blue-200 px-4 py-3">
          <svg className="h-5 w-5 text-blue-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
          <span className="text-sm text-blue-700">批量分析模式：已选择 <strong>{batchIds.length}</strong> 条反馈</span>
          <Button variant="ghost" size="sm" className="text-xs text-blue-600" onClick={handleClearBatch}>
            切换为条件筛选
          </Button>
        </div>
      )}

      {/* Natural Language Input */}
      <Card>
        <CardHeader>
          <CardTitle>智能查询</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-3">
            <Input
              placeholder="用自然语言描述你想分析的数据，例如：&quot;北京地区1-2星关于急刹车的负面反馈&quot;"
              value={nlQuery}
              onChange={e => setNlQuery(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleNlParse()}
              className="flex-1"
            />
            <Button onClick={handleNlParse} disabled={nlParsing || !nlQuery.trim()} variant="outline">
              {nlParsing ? '解析中...' : 'AI 解析'}
            </Button>
          </div>
          {nlMsg && <p className="text-sm mt-2 text-blue-600">{nlMsg}</p>}
        </CardContent>
      </Card>

      {/* Atomic Criteria Display */}
      {atomicCriteria.length > 0 && (
        <Card className="border-purple-200 bg-purple-50/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <svg className="h-5 w-5 text-purple-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
              </svg>
              筛选逻辑拆解
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {nlReasoning && (
              <p className="text-sm text-muted-foreground bg-white/60 rounded-md px-3 py-2 border border-purple-100">
                {nlReasoning}
              </p>
            )}
            <div className="space-y-2">
              {atomicCriteria.map((ac, i) => (
                <div key={i} className="flex items-start gap-3 bg-white/60 rounded-md px-3 py-2 border border-purple-100">
                  <Badge variant="outline" className="shrink-0 mt-0.5 text-xs bg-purple-100 text-purple-700 border-purple-200">
                    {ac.type}
                  </Badge>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{ac.criterion}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      映射字段: <code className="bg-gray-100 px-1 rounded">{ac.mappedTo}</code>
                      {ac.value && <span className="ml-2">值: <code className="bg-gray-100 px-1 rounded">{String(ac.value)}</code></span>}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            {extraFilters.minContentLength && extraFilters.minContentLength > 0 ? (
              <p className="text-xs text-purple-600">* 将额外过滤内容字数 ≥ {extraFilters.minContentLength} 字的反馈</p>
            ) : null}
            {extraFilters.tags && extraFilters.tags.length > 0 ? (
              <p className="text-xs text-purple-600">* 将匹配标签: {extraFilters.tags.join(', ')}</p>
            ) : null}
          </CardContent>
        </Card>
      )}

      {/* Dimension Selectors */}
      {batchIds.length === 0 && (
        <Card>
          <CardHeader>
            <CardTitle>分析维度</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* L1 Categories */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground">L1 分类（可多选）</label>
              <div className="flex flex-wrap gap-2">
                {L1_CATEGORIES.map(cat => (
                  <Badge
                    key={cat}
                    variant={selectedL1.includes(cat) ? 'default' : 'outline'}
                    className="cursor-pointer"
                    onClick={() => toggleItem(selectedL1, cat, setSelectedL1)}
                  >
                    {cat}
                  </Badge>
                ))}
              </div>
            </div>

            {/* Rating */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground">星级（可多选）</label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map(r => (
                  <Badge
                    key={r}
                    variant={selectedRatings.includes(r) ? 'default' : 'outline'}
                    className="cursor-pointer"
                    onClick={() => toggleItem(selectedRatings, r, setSelectedRatings)}
                  >
                    {r} 星
                  </Badge>
                ))}
              </div>
            </div>

            {/* Cities */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground">城市（可多选）</label>
              <div className="flex flex-wrap gap-2">
                {CITIES.map(c => (
                  <Badge
                    key={c}
                    variant={selectedCities.includes(c) ? 'default' : 'outline'}
                    className="cursor-pointer"
                    onClick={() => toggleItem(selectedCities, c, setSelectedCities)}
                  >
                    {c}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-4 items-end">
              {/* Sentiment */}
              <div className="space-y-1">
                <label className="text-sm font-medium text-muted-foreground">情感</label>
                <select
                  value={sentiment}
                  onChange={e => setSentiment(e.target.value)}
                  className="flex h-9 w-[120px] rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="">全部</option>
                  <option value="positive">正面</option>
                  <option value="neutral">中性</option>
                  <option value="negative">负面</option>
                </select>
              </div>

              {/* Date Range */}
              <div className="space-y-1">
                <label className="text-sm font-medium text-muted-foreground">日期范围</label>
                <div className="flex items-center gap-2">
                  <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="w-[140px] h-9" />
                  <span className="text-muted-foreground">至</span>
                  <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="w-[140px] h-9" />
                </div>
              </div>
            </div>

            {/* AI-parsed extra filters */}
            <div className="flex flex-wrap gap-4 items-end">
              <div className="space-y-1">
                <label className="text-sm font-medium text-muted-foreground">内容搜索</label>
                <Input
                  placeholder="关键词搜索反馈内容"
                  value={extraFilters.search || ''}
                  onChange={e => setExtraFilters(prev => ({ ...prev, search: e.target.value }))}
                  className="w-[200px] h-9"
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium text-muted-foreground">最少字数</label>
                <Input
                  type="number"
                  placeholder="0"
                  value={extraFilters.minContentLength || ''}
                  onChange={e => setExtraFilters(prev => ({ ...prev, minContentLength: Number(e.target.value) || 0 }))}
                  className="w-[100px] h-9"
                />
              </div>
            </div>

            {/* Tags */}
            {extraFilters.tags && extraFilters.tags.length > 0 && (
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">匹配标签</label>
                <div className="flex flex-wrap gap-2">
                  {extraFilters.tags.map(tag => (
                    <Badge
                      key={tag}
                      variant="secondary"
                      className="cursor-pointer gap-1 bg-purple-100 text-purple-700 hover:bg-purple-200"
                      onClick={() => setExtraFilters(prev => ({ ...prev, tags: prev.tags?.filter(t => t !== tag) || [] }))}
                    >
                      {tag}
                      <span className="text-purple-400 ml-0.5">x</span>
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Analyze Button */}
      <div className="flex items-center gap-3">
        <Button onClick={handleAnalyze} disabled={loading} size="lg">
          {loading ? '分析中...' : '开始分析'}
        </Button>
        <span className="text-sm text-muted-foreground">{getParamsSummary()}</span>
      </div>

      {/* Analysis History */}
      {(history.length > 0 || historyLoading) && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>分析历史</CardTitle>
              <Button variant="ghost" size="sm" onClick={fetchHistory} className="text-xs">
                {historyLoading ? '加载中...' : '刷新'}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {history.map(item => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-md border p-3 cursor-pointer hover:bg-muted/50 transition-colors"
                  onClick={() => loadHistory(item)}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{item.filterDesc}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(item.createdAt).toLocaleString('zh-CN')}
                      <Badge variant="outline" className="ml-2 text-xs">
                        {item.source === 'ai' ? 'GLM-5.1' : '统计模板'}
                      </Badge>
                    </p>
                  </div>
                  <div className="text-right text-sm text-muted-foreground shrink-0 ml-4">
                    {item.totalMatched} 条 | 均分 {item.avgRating.toFixed(1)}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Loading State */}
      {loading && (
        <Card>
          <CardContent className="py-12">
            <div className="flex flex-col items-center gap-3">
              <svg className="animate-spin h-8 w-8 text-muted-foreground" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              <p className="text-muted-foreground">正在调用 AI 进行深度分析...</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Analysis Result */}
      {result && !loading && (
        <>
          {/* Stats Cards */}
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">匹配反馈数</CardTitle>
              </CardHeader>
              <CardContent>
                <span className="text-3xl font-bold">{result.stats.totalMatched}</span>
                <span className="text-sm text-muted-foreground ml-2">（取样 {result.stats.sampleSize}）</span>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">平均评分</CardTitle>
              </CardHeader>
              <CardContent>
                <span className={`text-3xl font-bold ${result.stats.avgRating >= 4 ? 'text-green-600' : result.stats.avgRating >= 3 ? 'text-gray-600' : 'text-red-600'}`}>
                  {result.stats.avgRating.toFixed(1)}
                </span>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">分析来源</CardTitle>
              </CardHeader>
              <CardContent>
                <Badge variant={result.source === 'ai' ? 'default' : 'secondary'}>
                  {result.source === 'ai' ? 'GLM-5.1 AI' : '统计模板'}
                </Badge>
              </CardContent>
            </Card>
          </div>

          {/* Distribution Charts */}
          {result.stats.l1Distribution && Object.keys(result.stats.l1Distribution).length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>分类分布</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {Object.entries(result.stats.l1Distribution)
                    .sort((a, b) => b[1] - a[1])
                    .map(([cat, count]) => {
                      const pct = result.stats.sampleSize > 0 ? (count / result.stats.sampleSize * 100) : 0;
                      return (
                        <div key={cat} className="space-y-1">
                          <div className="flex justify-between text-sm">
                            <span>{cat}</span>
                            <span className="text-muted-foreground">{count} 条 ({pct.toFixed(0)}%)</span>
                          </div>
                          <div className="h-2 rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full bg-blue-500 transition-all" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Summary */}
          <Card>
            <CardHeader>
              <CardTitle>分析概要</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed">{result.summary}</p>
            </CardContent>
          </Card>

          <div className="grid gap-6 md:grid-cols-2">
            {/* Top Issues */}
            {result.topIssues.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>问题排行</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {result.topIssues.map((issue, i) => (
                      <div key={i} className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-2">
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-bold text-muted-foreground">#{i + 1}</span>
                          <span className="text-sm">{issue.issue}</span>
                        </div>
                        <span className="text-sm text-muted-foreground">{issue.count} 次 ({issue.percentage}%)</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Suggestions */}
            {result.suggestions.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>改进建议</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {result.suggestions.map((s, i) => (
                      <li key={i} className="flex gap-2 text-sm">
                        <span className="text-blue-500 font-bold shrink-0">{i + 1}.</span>
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Insights */}
          {result.insights && result.insights.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>关键洞察</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {result.insights.map((insight, i) => (
                    <li key={i} className="text-sm flex gap-2">
                      <span className="text-purple-500 shrink-0">-</span>
                      <span>{insight}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {/* Risk Alerts */}
          {result.riskAlerts && result.riskAlerts.length > 0 && (
            <Card className="border-red-200">
              <CardHeader>
                <CardTitle className="text-red-600">风险预警</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {result.riskAlerts.map((alert, i) => (
                    <li key={i} className="text-sm text-red-700 flex gap-2">
                      <span className="shrink-0">!</span>
                      <span>{alert}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {/* Sample Feedbacks */}
          {result.samples.length > 0 && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>抽样反馈</CardTitle>
                  <Button variant="outline" size="sm" onClick={() => setShowSamples(!showSamples)}>
                    {showSamples ? '收起' : `展开 ${result.samples.length} 条`}
                  </Button>
                </div>
              </CardHeader>
              {showSamples && (
                <CardContent>
                  <div className="space-y-3">
                    {result.samples.map(sample => (
                      <div key={sample.id} className="rounded-md border p-3 space-y-1">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span>{sample.city}</span>
                          <span>{'★'.repeat(sample.rating)}{'☆'.repeat(5 - sample.rating)}</span>
                          {sample.l1Category && <Badge variant="outline" className="text-xs">{sample.l1Category}</Badge>}
                          {sample.l2Category && <Badge variant="outline" className="text-xs">{sample.l2Category}</Badge>}
                          {sample.sentiment && <span>{SENTIMENT_MAP[sample.sentiment] || sample.sentiment}</span>}
                        </div>
                        <p className="text-sm">{sample.content || '（仅评分）'}</p>
                        <Link href={`/feedback/${sample.id}`} className="text-xs text-blue-600 hover:underline">查看详情</Link>
                      </div>
                    ))}
                  </div>
                </CardContent>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
