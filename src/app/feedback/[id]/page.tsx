"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";

interface FeedbackDetail {
  id: string;
  passengerId: string;
  tripId: string;
  vehicleId: string;
  city: string;
  route: string;
  pickupLocation: string;
  dropoffLocation: string;
  tripStartAt: string;
  tripDuration: number | null;
  tripDistance: number | null;
  waitingTime: number | null;
  rating: number;
  content: string | null;
  weather: string | null;
  l1Category: string | null;
  l2Category: string | null;
  l3Categories: string[];
  tags: string[];
  sentiment: string | null;
  aiConfidence: number | null;
  aiReasoning: string | null;
  aiAnalyzedAt: string | null;
  hasIncidentKeyword: boolean;
  createdAt: string;
}

function renderStars(rating: number): string {
  return "★".repeat(rating) + "☆".repeat(5 - rating);
}

function getRatingColor(rating: number): string {
  switch (rating) {
    case 5:
      return "text-green-500";
    case 4:
      return "text-green-400";
    case 3:
      return "text-gray-500";
    case 2:
      return "text-orange-400";
    case 1:
      return "text-red-500";
    default:
      return "text-gray-400";
  }
}

function getTagColor(tag: string): string {
  switch (tag) {
    case "safety_perception":
      return "bg-yellow-100 text-yellow-800 border-yellow-300";
    case "incident_followup_needed":
      return "bg-red-100 text-red-800 border-red-300";
    case "positive_highlight":
      return "bg-green-100 text-green-800 border-green-300";
    case "device_fault_suspect":
      return "bg-orange-100 text-orange-800 border-orange-300";
    case "unclear_intent":
      return "bg-gray-100 text-gray-800 border-gray-300";
    default:
      return "bg-gray-100 text-gray-700 border-gray-300";
  }
}

export default function FeedbackDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [feedback, setFeedback] = useState<FeedbackDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchDetail() {
      try {
        const res = await fetch(`/api/feedback/${id}`);
        if (!res.ok) {
          setError("未找到该反馈");
          return;
        }
        const json = await res.json();
        setFeedback(json.data);
      } catch (err) {
        setError("加载失败");
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    fetchDetail();
  }, [id]);

  const handleAnalyze = async () => {
    if (!feedback || !feedback.content) return;
    setAnalyzing(true);
    try {
      const res = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          feedbackId: feedback.id,
          content: feedback.content,
        }),
      });
      const json = await res.json();
      if (json.data) {
        setFeedback((prev) =>
          prev
            ? {
                ...prev,
                l1Category: json.data.L1,
                l2Category: json.data.L2,
                l3Categories: json.data.L3,
                tags: json.data.tags,
                sentiment: json.data.sentiment,
                aiConfidence: json.data.confidence,
                aiReasoning: json.data.reasoning,
                aiAnalyzedAt: new Date().toISOString(),
              }
            : prev
        );
      }
    } catch (err) {
      console.error("Analysis failed:", err);
    } finally {
      setAnalyzing(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
        <Skeleton className="h-48" />
      </div>
    );
  }

  if (error || !feedback) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" onClick={() => router.back()}>
          ← 返回列表
        </Button>
        <p className="text-red-500">{error || "未找到该反馈"}</p>
      </div>
    );
  }

  const hasAIAnalysis = feedback.aiAnalyzedAt || feedback.l1Category;

  return (
    <div className="space-y-6">
      {/* Back Button */}
      <Link href="/feedback">
        <Button variant="ghost" className="gap-2">
          ← 返回列表
        </Button>
      </Link>

      {/* Two Column Layout */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Left: Trip Info */}
        <Card>
          <CardHeader>
            <CardTitle>行程信息</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="text-muted-foreground">行程 ID</div>
              <div className="font-mono">{feedback.tripId}</div>

              <div className="text-muted-foreground">乘客 ID</div>
              <div className="font-mono">{feedback.passengerId}</div>

              <div className="text-muted-foreground">车辆 ID</div>
              <div className="font-mono">{feedback.vehicleId}</div>
            </div>

            <Separator />

            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="text-muted-foreground">城市</div>
              <div>{feedback.city}</div>

              <div className="text-muted-foreground">路线</div>
              <div>{feedback.route}</div>

              <div className="text-muted-foreground">接驾点</div>
              <div>{feedback.pickupLocation}</div>

              <div className="text-muted-foreground">下车点</div>
              <div>{feedback.dropoffLocation}</div>
            </div>

            <Separator />

            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="text-muted-foreground">行程时间</div>
              <div>
                {new Date(feedback.tripStartAt).toLocaleString("zh-CN")}
              </div>

              <div className="text-muted-foreground">时长</div>
              <div>{feedback.tripDuration ? `${feedback.tripDuration} 分钟` : "-"}</div>

              <div className="text-muted-foreground">距离</div>
              <div>{feedback.tripDistance ? `${feedback.tripDistance} 公里` : "-"}</div>

              <div className="text-muted-foreground">等待时间</div>
              <div>{feedback.waitingTime ? `${feedback.waitingTime} 分钟` : "-"}</div>

              <div className="text-muted-foreground">天气</div>
              <div>{feedback.weather || "-"}</div>
            </div>
          </CardContent>
        </Card>

        {/* Right: Feedback Content */}
        <Card>
          <CardHeader>
            <CardTitle>反馈内容</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Rating */}
            <div>
              <p className="text-sm text-muted-foreground mb-1">评分</p>
              <p className={`text-3xl ${getRatingColor(feedback.rating)}`}>
                {renderStars(feedback.rating)}
              </p>
              <p className="text-sm text-muted-foreground mt-1">{feedback.rating} / 5 分</p>
            </div>

            <Separator />

            {/* Content */}
            <div>
              <p className="text-sm text-muted-foreground mb-2">反馈原文</p>
              {feedback.content ? (
                <p className="text-lg leading-relaxed">{feedback.content}</p>
              ) : (
                <p className="text-muted-foreground italic">（仅评分，无文字反馈）</p>
              )}
            </div>

            <Separator />

            {/* Created At */}
            <div>
              <p className="text-sm text-muted-foreground mb-1">创建时间</p>
              <p className="text-sm">
                {new Date(feedback.createdAt).toLocaleString("zh-CN")}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* AI Analysis Section */}
      <Card>
        <CardHeader>
          <CardTitle>AI 分析</CardTitle>
        </CardHeader>
        <CardContent>
          {hasAIAnalysis ? (
            <div className="space-y-4">
              {/* Categories */}
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">分类</p>
                <div className="flex flex-wrap gap-2">
                  {feedback.l1Category && (
                    <Badge variant="secondary">L1: {feedback.l1Category}</Badge>
                  )}
                  {feedback.l2Category && (
                    <Badge variant="secondary">L2: {feedback.l2Category}</Badge>
                  )}
                  {feedback.l3Categories &&
                    feedback.l3Categories.length > 0 &&
                    feedback.l3Categories.map((cat, i) => (
                      <Badge key={i} variant="outline">
                        L3: {cat}
                      </Badge>
                    ))}
                </div>
              </div>

              <Separator />

              {/* Tags */}
              {feedback.tags && feedback.tags.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-muted-foreground">标签</p>
                  <div className="flex flex-wrap gap-2">
                    {feedback.tags.map((tag, i) => (
                      <Badge
                        key={i}
                        variant="outline"
                        className={getTagColor(tag)}
                      >
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {/* Sentiment & Confidence */}
              <div className="grid grid-cols-2 gap-4 text-sm">
                {feedback.sentiment && (
                  <div>
                    <p className="text-muted-foreground mb-1">情感</p>
                    <Badge
                      variant="outline"
                      className={
                        feedback.sentiment === "positive"
                          ? "bg-green-50 text-green-700"
                          : feedback.sentiment === "negative"
                          ? "bg-red-50 text-red-700"
                          : "bg-gray-50 text-gray-700"
                      }
                    >
                      {feedback.sentiment === "positive"
                        ? "正面"
                        : feedback.sentiment === "negative"
                        ? "负面"
                        : "中性"}
                    </Badge>
                  </div>
                )}
                {feedback.aiConfidence !== null && (
                  <div>
                    <p className="text-muted-foreground mb-1">置信度</p>
                    <p className="font-medium">
                      {(feedback.aiConfidence * 100).toFixed(1)}%
                    </p>
                  </div>
                )}
              </div>

              {/* AI Reasoning */}
              {feedback.aiReasoning && (
                <>
                  <Separator />
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-muted-foreground">AI 推理过程</p>
                    <p className="text-sm bg-muted/50 p-3 rounded-md whitespace-pre-wrap">
                      {feedback.aiReasoning}
                    </p>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-8 gap-4">
              <p className="text-muted-foreground">暂无 AI 分析结果</p>
              {feedback.content ? (
                <Button onClick={handleAnalyze} disabled={analyzing}>
                  {analyzing ? (
                    <span className="flex items-center gap-2">
                      <svg
                        className="animate-spin h-4 w-4"
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        ></circle>
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        ></path>
                      </svg>
                      分析中...
                    </span>
                  ) : (
                    "开始 AI 分析"
                  )}
                </Button>
              ) : (
                <p className="text-sm text-muted-foreground">（无文字内容，无法进行分析）</p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
