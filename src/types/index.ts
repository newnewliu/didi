export interface FeedbackFilters {
  city?: string;
  route?: string;
  vehicleId?: string;
  rating?: number[];
  sentiment?: string;
  l1Category?: string;
  l2Category?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface DashboardMetrics {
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

export interface AIAnalysisResult {
  L1: string;
  L2: string;
  L3: string[];
  tags: string[];
  sentiment: string;
  confidence: number;
  reasoning: string;
}

export interface AISummaryResult {
  summary: string;
  topIssues: { issue: string; count: number; percentage: number }[];
  suggestions: string[];
  thinking?: string;
  source: 'ai' | 'template' | 'cache';
}
