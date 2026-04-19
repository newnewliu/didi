"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface FeedbackItem {
  id: string;
  rating: number;
  city: string;
  route: string;
  content: string | null;
  tripStartAt: string;
  l1Category: string | null;
  l2Category: string | null;
  l3Categories: string[];
  tags: string[];
  sentiment: string | null;
  aiAnalyzedAt: string | null;
  aiReasoning: string | null;
}

interface FilterOptions {
  cities: string[];
  routes: string[];
  l1Categories: string[];
  l2Categories: string[];
  sentiments: string[];
}

interface FeedbackResponse {
  data: FeedbackItem[];
  total: number;
  page: number;
  pageSize: number;
  pendingCount: number;
  filterOptions: FilterOptions;
}

const CITIES = ["北京", "上海", "广州", "深圳", "成都"];

const SENTIMENT_MAP: Record<string, { label: string; cls: string }> = {
  positive: { label: "正面", cls: "bg-green-100 text-green-800" },
  negative: { label: "负面", cls: "bg-red-100 text-red-800" },
  neutral: { label: "中性", cls: "bg-gray-100 text-gray-700" },
};

function getRatingBadgeClass(rating: number): string {
  switch (rating) {
    case 5: return "bg-green-500 text-white hover:bg-green-500";
    case 4: return "bg-green-300 text-green-900 hover:bg-green-300";
    case 3: return "bg-gray-400 text-white hover:bg-gray-400";
    case 2: return "bg-orange-400 text-white hover:bg-orange-400";
    case 1: return "bg-red-500 text-white hover:bg-red-500";
    default: return "bg-gray-300 text-gray-700 hover:bg-gray-300";
  }
}

function renderStars(rating: number): string {
  return "\u2605".repeat(rating) + "\u2606".repeat(5 - rating);
}

export default function FeedbackListPage() {
  const router = useRouter();
  const [data, setData] = useState<FeedbackItem[]>([]);
  const [total, setTotal] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState("");
  const [filterOptions, setFilterOptions] = useState<FilterOptions>({
    cities: [], routes: [], l1Categories: [], l2Categories: [], sentiments: [],
  });

  const [city, setCity] = useState("");
  const [route, setRoute] = useState("");
  const [ratings, setRatings] = useState<number[]>([]);
  const [l1Category, setL1Category] = useState("");
  const [l2Category, setL2Category] = useState("");
  const [sentiment, setSentiment] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");
  const [classifySource, setClassifySource] = useState("");
  const [sortBy, setSortBy] = useState("tripStartAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [classifying, setClassifying] = useState(false);
  const [classifyMsg, setClassifyMsg] = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (city) params.set("city", city);
      if (route) params.set("route", route);
      if (ratings.length > 0) params.set("rating", ratings.join(","));
      if (l1Category) params.set("l1Category", l1Category);
      if (l2Category) params.set("l2Category", l2Category);
      if (sentiment) params.set("sentiment", sentiment);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);
      if (search) params.set("search", search);
      if (classifySource) params.set("classifySource", classifySource);
      params.set("page", String(page));
      params.set("pageSize", String(pageSize));
      params.set("sortBy", sortBy);
      params.set("sortOrder", sortOrder);

      const res = await fetch(`/api/feedback?${params.toString()}`);
      const json: FeedbackResponse = await res.json();
      setData(json.data);
      setTotal(json.total);
      setPendingCount(json.pendingCount);
      setFilterOptions(json.filterOptions);
    } catch (error) {
      console.error("Failed to fetch feedback:", error);
    } finally {
      setLoading(false);
    }
  }, [city, route, ratings, l1Category, l2Category, sentiment, dateFrom, dateTo, search, classifySource, page, pageSize, sortBy, sortOrder]);

  useEffect(() => { fetchData(); }, [fetchData]);
  useEffect(() => { setPage(1); }, [city, route, ratings, l1Category, l2Category, sentiment, dateFrom, dateTo, search, classifySource]);

  const handleSort = (column: string) => {
    if (sortBy === column) setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    else { setSortBy(column); setSortOrder("desc"); }
  };

  const handleRatingToggle = (r: number) => {
    setRatings(prev => prev.includes(r) ? prev.filter(x => x !== r) : [...prev, r]);
  };

  const handleReset = () => {
    setCity(""); setRoute(""); setRatings([]); setL1Category(""); setL2Category("");
    setSentiment(""); setClassifySource(""); setDateFrom(""); setDateTo(""); setSearch("");
    setSortBy("tripStartAt"); setSortOrder("desc"); setPage(1);
    setSelectedIds(new Set());
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    setRefreshMsg("正在刷新并调用 AI 分类…");
    try {
      const res = await fetch("/api/feedback/refresh", { method: "POST" });
      if (!res.ok) {
        setRefreshMsg(`刷新失败 (${res.status})`);
        return;
      }
      const json = await res.json();
      const parts = [];
      if (json.activated > 0) parts.push(`激活 ${json.activated} 条`);
      if (json.classified > 0) {
        const detail = [];
        if (json.aiCount > 0) detail.push(`${json.aiCount} 条 AI`);
        if (json.ruleCount > 0) detail.push(`${json.ruleCount} 条规则兜底`);
        parts.push(`分类 ${json.classified} 条（${detail.join('、')}）`);
      }
      if (json.remainingPending > 0) parts.push(`剩余待激活 ${json.remainingPending}`);
      if (json.remainingEmpty > 0) parts.push(`仍有 ${json.remainingEmpty} 条待分类`);
      setRefreshMsg(parts.length > 0 ? parts.join('，') : json.message || '所有数据已完成分类');
      await fetchData();
    } catch {
      setRefreshMsg("刷新失败");
    } finally {
      setRefreshing(false);
      setTimeout(() => setRefreshMsg(""), 15000);
    }
  };

  const handleSelectAll = () => {
    if (selectedIds.size === data.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(data.map(d => d.id)));
    }
  };

  const handleSelectOne = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleClassifyOne = async () => {
    setClassifying(true);
    const hasSelection = selectedIds.size > 0;
    setClassifyMsg(hasSelection ? `正在对 ${selectedIds.size} 条记录重新 AI 分类...` : "正在对未分类/规则兜底记录调用 AI 分类...");
    try {
      const reqBody = hasSelection
        ? { feedbackIds: Array.from(selectedIds).slice(0, 8) }
        : { batchSize: 8 };
      const res = await fetch("/api/ai/classify-one", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reqBody),
      });
      if (!res.ok) {
        const text = await res.text();
        setClassifyMsg(`分类失败 (${res.status}): ${text.slice(0, 100)}`);
        return;
      }
      const json = await res.json();
      if (json.error) {
        setClassifyMsg(`分类失败: ${json.error}`);
      } else if (json.classified > 0) {
        const aiCount = json.results?.filter((r: { source: string }) => r.source === 'ai').length || 0;
        const ruleCount = json.results?.filter((r: { source: string }) => r.source === 'rule').length || 0;
        const parts = [];
        if (aiCount > 0) parts.push(`${aiCount} 条 AI`);
        if (ruleCount > 0) parts.push(`${ruleCount} 条规则兜底`);
        setClassifyMsg(`已分类 ${json.classified} 条（${parts.join('、')}）${json.remaining > 0 ? `，剩余 ${json.remaining} 条` : ''}`);
        if (hasSelection) setSelectedIds(new Set());
      } else {
        setClassifyMsg(json.message || '所有反馈已完成 AI 分类');
      }
      fetchData();
    } catch (err) {
      setClassifyMsg(`分类请求失败: ${err}`);
    } finally {
      setClassifying(false);
      setTimeout(() => setClassifyMsg(""), 10000);
    }
  };

  const handleBatchAnalyze = () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (ids.length > 1000) {
      alert("最多选择 1000 条进行批量分析");
      return;
    }
    sessionStorage.setItem("batchAnalysisIds", JSON.stringify(ids));
    router.push("/analysis?mode=batch");
  };

  const totalPages = Math.ceil(total / pageSize);
  const getSortIndicator = (column: string) => {
    if (sortBy !== column) return "";
    return sortOrder === "asc" ? " \u2191" : " \u2193";
  };

  const unclassifiedCount = data.filter(d => !d.aiAnalyzedAt).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight">反馈列表</h1>
        <div className="flex items-center gap-3 flex-wrap justify-end">
          {classifyMsg && (
            <span className="text-sm text-blue-600 animate-in fade-in">{classifyMsg}</span>
          )}
          {refreshMsg && (
            <span className="text-sm text-green-600 animate-in fade-in">{refreshMsg}</span>
          )}
          <Button onClick={handleClassifyOne} disabled={classifying} variant="outline" className="gap-2" size="sm">
            {classifying ? (
              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            ) : (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
              </svg>
            )}
            {selectedIds.size > 0 ? `重新分类 (${selectedIds.size})` : '重新分类'}
          </Button>
          {selectedIds.size > 0 && (
            <Button onClick={handleBatchAnalyze} variant="default" size="sm" className="gap-2">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              批量分析 ({selectedIds.size})
            </Button>
          )}
          <Button onClick={handleRefresh} disabled={refreshing} variant="default" className="gap-2" size="sm">
            {refreshing ? (
              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            ) : (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            )}
            刷新数据
            {pendingCount > 0 && (
              <Badge variant="secondary" className="ml-1 text-xs">{pendingCount} 待激活</Badge>
            )}
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-lg border p-4 space-y-3">
        <div className="flex flex-wrap gap-3 items-end">
          <FilterSelect label="城市" value={city} onChange={v => { setCity(v); setRoute(""); }} width="w-[110px]"
            options={CITIES.map(c => ({ value: c, label: c }))} />

          <FilterSelect label="路线" value={route} onChange={setRoute} width="w-[140px]"
            options={filterOptions.routes.map(r => ({ value: r, label: r }))} />

          <FilterSelect label="L1 分类" value={l1Category} onChange={v => { setL1Category(v); setL2Category(""); }} width="w-[120px]"
            options={filterOptions.l1Categories.map(c => ({ value: c || '', label: c || '' }))} />

          <FilterSelect label="L2 分类" value={l2Category} onChange={setL2Category} width="w-[130px]"
            options={filterOptions.l2Categories.map(c => ({ value: c || '', label: c || '' }))} />

          <FilterSelect label="情感" value={sentiment} onChange={setSentiment} width="w-[95px]"
            options={[{ value: 'positive', label: '正面' }, { value: 'neutral', label: '中性' }, { value: 'negative', label: '负面' }]} />

          <FilterSelect label="分类来源" value={classifySource} onChange={setClassifySource} width="w-[110px]"
            options={[{ value: 'ai', label: 'AI 分类' }, { value: 'rule', label: '规则兜底' }, { value: 'unclassified', label: '未分类' }]} />

          {/* Ratings */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">评分</label>
            <div className="flex items-center gap-1.5 h-9">
              {[1,2,3,4,5].map(r => (
                <label key={r} className="flex items-center gap-0.5 cursor-pointer text-xs">
                  <input type="checkbox" checked={ratings.includes(r)} onChange={() => handleRatingToggle(r)} className="rounded h-3.5 w-3.5" />
                  {r}星
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 items-end">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">日期</label>
            <div className="flex items-center gap-1.5">
              <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="w-[130px] h-8 text-xs" />
              <span className="text-muted-foreground text-xs">至</span>
              <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="w-[130px] h-8 text-xs" />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">搜索</label>
            <Input type="text" placeholder="搜索内容..." value={search} onChange={e => setSearch(e.target.value)} className="w-[160px] h-8 text-xs" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground invisible">-</label>
            <Button variant="outline" onClick={handleReset} className="h-8 text-xs">重置</Button>
          </div>
        </div>
      </div>

      {/* Selection Info */}
      {selectedIds.size > 0 && (
        <div className="flex items-center gap-3 rounded-lg bg-blue-50 border border-blue-200 px-4 py-2">
          <span className="text-sm text-blue-700">已选择 {selectedIds.size} 条反馈</span>
          <Button variant="ghost" size="sm" className="text-xs text-blue-600" onClick={() => setSelectedIds(new Set())}>清除选择</Button>
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
        </div>
      ) : (
        <div className="rounded-lg border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[40px]">
                  <input
                    type="checkbox"
                    checked={data.length > 0 && selectedIds.size === data.length}
                    onChange={handleSelectAll}
                    className="rounded h-4 w-4"
                  />
                </TableHead>
                <TableHead className="cursor-pointer hover:bg-muted/50 select-none w-[90px]" onClick={() => handleSort("rating")}>
                  评分{getSortIndicator("rating")}
                </TableHead>
                <TableHead className="cursor-pointer hover:bg-muted/50 select-none w-[60px]" onClick={() => handleSort("city")}>
                  城市{getSortIndicator("city")}
                </TableHead>
                <TableHead className="max-w-[200px]">反馈内容</TableHead>
                <TableHead className="cursor-pointer hover:bg-muted/50 select-none w-[90px]" onClick={() => handleSort("tripStartAt")}>
                  时间{getSortIndicator("tripStartAt")}
                </TableHead>
                <TableHead className="w-[80px]">L1 分类</TableHead>
                <TableHead className="w-[90px]">L2 分类</TableHead>
                <TableHead className="w-[120px]">L3 标签</TableHead>
                <TableHead className="w-[50px]">情感</TableHead>
                <TableHead className="w-[50px]">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center text-muted-foreground py-8">暂无数据</TableCell>
                </TableRow>
              ) : (
                data.map(item => (
                  <TableRow key={item.id} className={selectedIds.has(item.id) ? "bg-blue-50/50" : ""}>
                    <TableCell>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(item.id)}
                        onChange={() => handleSelectOne(item.id)}
                        className="rounded h-4 w-4"
                      />
                    </TableCell>
                    <TableCell>
                      <Badge className={`text-xs ${getRatingBadgeClass(item.rating)}`}>{renderStars(item.rating)}</Badge>
                    </TableCell>
                    <TableCell className="text-xs">{item.city}</TableCell>
                    <TableCell className="max-w-[200px]">
                      {item.content ? (
                        <span className="truncate block text-xs">{item.content.length > 35 ? item.content.slice(0, 35) + "..." : item.content}</span>
                      ) : (
                        <span className="text-muted-foreground italic text-xs">（仅评分）</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {new Date(item.tripStartAt).toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}
                    </TableCell>
                    <TableCell>
                      {item.l1Category ? (
                        <div className="flex items-center gap-1">
                          <Badge variant="secondary" className="text-xs">{item.l1Category}</Badge>
                          {item.aiReasoning?.startsWith('[ai]') && (
                            <span className="text-[10px] font-medium text-green-600 bg-green-50 px-1 rounded">AI</span>
                          )}
                          {item.aiReasoning?.startsWith('[rule]') && (
                            <span className="text-[10px] font-medium text-orange-600 bg-orange-50 px-1 rounded cursor-help" title="规则兜底，建议重新分类">规则</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-xs">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {item.l2Category ? (
                        <Badge variant="outline" className="text-xs">{item.l2Category}</Badge>
                      ) : (
                        <span className="text-muted-foreground text-xs">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {item.l3Categories && item.l3Categories.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {item.l3Categories.map((cat, i) => (
                            <Badge key={i} variant="outline" className="text-xs bg-blue-50 text-blue-700">{cat}</Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-xs">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {item.sentiment && SENTIMENT_MAP[item.sentiment] ? (
                        <Badge variant="outline" className={`text-xs ${SENTIMENT_MAP[item.sentiment].cls}`}>
                          {SENTIMENT_MAP[item.sentiment].label}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground text-xs">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Link href={`/feedback/${item.id}`} className="text-blue-600 hover:underline text-xs">详情</Link>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Pagination */}
      {!loading && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            共 {total} 条
            {unclassifiedCount > 0 && <span className="ml-2 text-orange-500">（当前页 {unclassifiedCount} 条未分类）</span>}
          </p>
          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground">{page} / {totalPages || 1}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}>上一页</Button>
              <Button variant="outline" size="sm" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>下一页</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FilterSelect({ label, value, onChange, options, width }: {
  label: string; value: string; onChange: (v: string) => void;
  options: { value: string; label: string }[]; width: string;
}) {
  return (
    <div className="space-y-1">
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className={`flex h-8 ${width} rounded-md border border-input bg-background px-2 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring`}
      >
        <option value="">全部</option>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}
