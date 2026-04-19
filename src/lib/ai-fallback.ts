import { AIAnalysisResult, AISummaryResult } from '@/types';

const KEYWORD_RULES: Record<string, { l1: string; l2: string; l3: string[] }[]> = {
  // 行驶体验
  '急刹': [{ l1: '行驶体验', l2: '加减速', l3: ['急刹'] }],
  '刹车': [{ l1: '行驶体验', l2: '加减速', l3: ['急刹'] }],
  '变道': [{ l1: '行驶体验', l2: '变道转向', l3: ['变道生硬'] }],
  '太慢': [{ l1: '行驶体验', l2: '车速控制', l3: ['开得太慢'] }],
  '太快': [{ l1: '行驶体验', l2: '车速控制', l3: ['开得太快'] }],
  '晕车': [{ l1: '行驶体验', l2: '行驶舒适度', l3: ['晕车感'] }],
  // 车内环境
  '味': [{ l1: '车内环境', l2: '清洁卫生', l3: ['异味'] }],
  '臭': [{ l1: '车内环境', l2: '清洁卫生', l3: ['异味'] }],
  '空调': [{ l1: '车内环境', l2: '温度与空气', l3: ['空调温度不适'] }],
  '屏幕': [{ l1: '车内环境', l2: '车内设备', l3: ['屏幕故障'] }],
  '脏': [{ l1: '车内环境', l2: '清洁卫生', l3: ['座椅脏污'] }],
  // 接驾体验
  '等': [{ l1: '接驾体验', l2: '等待时长', l3: ['等待过久'] }],
  '接驾': [{ l1: '接驾体验', l2: '等待时长', l3: ['等待过久'] }],
  '找不到': [{ l1: '接驾体验', l2: '接驾点定位', l3: ['定位不准'] }],
  '车门': [{ l1: '接驾体验', l2: '上车体验', l3: ['车门问题'] }],
  // 路线规划
  '绕路': [{ l1: '路线规划', l2: '路径选择', l3: ['绕路'] }],
  '走错': [{ l1: '路线规划', l2: '路径选择', l3: ['走错路'] }],
  '堵': [{ l1: '路线规划', l2: '实时调整', l3: ['不会避堵'] }],
  // 安全感受
  '撞': [{ l1: '安全感受', l2: '主动安全', l3: ['险些碰撞'] }],
  '红灯': [{ l1: '安全感受', l2: '主动安全', l3: ['闯红灯'] }],
  '害怕': [{ l1: '安全感受', l2: '主观感受', l3: ['害怕紧张'] }],
};

export function ruleBasedClassify(content: string, rating: number): AIAnalysisResult {
  // 如果 content 为空，根据 rating 推断 sentiment
  if (!content || content.trim() === '') {
    const sentiment = rating >= 4 ? 'positive' : rating <= 2 ? 'negative' : 'neutral';
    return {
      L1: '',
      L2: '',
      L3: [],
      tags: ['unclear_intent'],
      sentiment,
      confidence: 0.3,
      reasoning: '反馈内容为空，仅根据评分推断情感倾向',
    };
  }

  // 遍历关键词，找到匹配的分类
  const matchedCategories: { l1: string; l2: string; l3: string[] }[] = [];
  const allTags: string[] = [];

  for (const [keyword, rules] of Object.entries(KEYWORD_RULES)) {
    if (content.includes(keyword)) {
      matchedCategories.push(...rules);
    }
  }

  // 检查辅助 Tag
  if (content.includes('撞') || content.includes('红灯') || content.includes('害怕')) {
    allTags.push('safety_perception');
  }
  if (content.includes('屏幕') || content.includes('故障')) {
    allTags.push('device_fault_suspect');
  }
  if (content.includes('投诉') || content.includes('赔') || content.includes('事故')) {
    allTags.push('incident_followup_needed');
  }

  // 如果没有匹配到任何关键词，返回 unclear_intent
  if (matchedCategories.length === 0) {
    const sentiment = rating >= 4 ? 'positive' : rating <= 2 ? 'negative' : 'neutral';
    if (rating >= 4 && content.length > 0) {
      allTags.push('positive_highlight');
    }
    return {
      L1: '',
      L2: '',
      L3: [],
      tags: ['unclear_intent', ...allTags],
      sentiment,
      confidence: 0.2,
      reasoning: '规则分类器未匹配到已知关键词',
    };
  }

  // 取第一个匹配结果作为主分类
  const primary = matchedCategories[0];
  // 合并所有匹配的 L3 标签
  const l3Set = new Set(matchedCategories.flatMap(m => m.l3));
  const allL3: string[] = [];
  l3Set.forEach(v => allL3.push(v));
  const sentiment = rating >= 4 ? 'positive' : rating <= 2 ? 'negative' : 'neutral';

  if (rating >= 4 && content.length > 0) {
    allTags.push('positive_highlight');
  }

  return {
    L1: primary.l1,
    L2: primary.l2,
    L3: allL3,
    tags: allTags,
    sentiment,
    confidence: 0.6,
    reasoning: `规则分类器匹配关键词，主分类：${primary.l1}/${primary.l2}`,
  };
}

interface FeedbackItem {
  id: string;
  content: string;
  rating: number;
  l1Category?: string | null;
  l2Category?: string | null;
  l3Categories?: string[];
}

export function templateSummary(feedbacks: FeedbackItem[]): AISummaryResult {
  if (!feedbacks || feedbacks.length === 0) {
    return {
      summary: '当前筛选条件下没有反馈数据。',
      topIssues: [],
      suggestions: [],
      source: 'template',
    };
  }

  // 统计 L1 类别分布
  const categoryCount: Record<string, number> = {};
  for (const fb of feedbacks) {
    const cat = fb.l1Category || '未分类';
    categoryCount[cat] = (categoryCount[cat] || 0) + 1;
  }

  // 排序获取 Top issues
  const sortedCategories = Object.entries(categoryCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const topIssues = sortedCategories.map(([issue, count]) => ({
    issue,
    count,
    percentage: Math.round((count / feedbacks.length) * 100),
  }));

  // 获取评分最低的 3 条作为代表原话
  const worstFeedbacks = [...feedbacks]
    .filter(fb => fb.content && fb.content.trim() !== '')
    .sort((a, b) => a.rating - b.rating)
    .slice(0, 3);

  const avgRating = feedbacks.reduce((sum, fb) => sum + fb.rating, 0) / feedbacks.length;

  // 生成摘要
  const topCategory = sortedCategories[0] ? sortedCategories[0][0] : '未知';
  const summary = `共分析 ${feedbacks.length} 条反馈，平均评分 ${avgRating.toFixed(1)} 分。` +
    `最主要问题集中在「${topCategory}」类别（占 ${topIssues[0]?.percentage || 0}%）。` +
    (worstFeedbacks.length > 0
      ? `代表性差评："${worstFeedbacks[0].content.slice(0, 50)}"。`
      : '');

  // 基于统计生成建议
  const suggestions: string[] = [];
  if (categoryCount['行驶体验']) {
    suggestions.push('优化自动驾驶算法中的加减速平滑度，减少急刹和晕车感');
  }
  if (categoryCount['车内环境']) {
    suggestions.push('加强车辆清洁频次，定期检查空调和车内设备');
  }
  if (categoryCount['接驾体验']) {
    suggestions.push('优化接驾点推荐算法，缩短乘客等待时间');
  }
  if (categoryCount['路线规划']) {
    suggestions.push('接入实时路况数据，优化路径规划避免绕路');
  }
  if (categoryCount['安全感受']) {
    suggestions.push('加强安全相关场景的模型训练，提升乘客安全感知');
  }
  if (suggestions.length === 0) {
    suggestions.push('持续关注乘客反馈，定期分析趋势变化');
  }

  return {
    summary,
    topIssues,
    suggestions: suggestions.slice(0, 3),
    source: 'template',
  };
}
