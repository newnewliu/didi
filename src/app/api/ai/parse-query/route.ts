import { NextRequest, NextResponse } from 'next/server';
import { glm, GLM_MODEL } from '@/lib/glm';

const PARSE_PROMPT = `你是一个 Robotaxi 乘客反馈数据查询解析器。用户会用自然语言描述想分析的数据，你需要：

1. **拆解原子筛选条件**：将用户意图拆解为若干个独立的、可执行的原子匹配规则
2. **生成结构化筛选参数**：将原子条件映射为系统可识别的筛选字段

原子条件类型：
- 分类匹配：匹配 L1 分类（行驶体验、车内环境、接驾体验、路线规划、安全感受）
- 评分范围：如 1-2 星差评、4-5 星好评
- 城市筛选：北京、上海、广州、深圳、成都
- 情感极性：正面(positive)、负面(negative)、中性(neutral)
- 时间范围：具体日期区间
- 内容特征：关键词匹配、文本长度要求、信息密度等语义特征
- 标签匹配：如 safety_perception、device_fault_suspect、incident_followup_needed 等

可用结构化筛选字段：
- l1Categories: 数组，可选值：行驶体验、车内环境、接驾体验、路线规划、安全感受
- ratings: 数字数组，1-5
- cities: 数组，可选值：北京、上海、广州、深圳、成都
- sentiment: 字符串，positive/negative/neutral
- dateFrom: 日期字符串 YYYY-MM-DD
- dateTo: 日期字符串 YYYY-MM-DD
- search: 关键词搜索文本（用于匹配反馈内容）
- minContentLength: 最小内容字数（如用户要"长文本"可设 100）
- tags: 标签数组

严格返回 JSON：
{
  "atomicCriteria": [
    {"criterion": "原子条件描述", "type": "条件类型", "mappedTo": "映射到哪个筛选字段", "value": "具体值"}
  ],
  "reasoning": "整体筛选逻辑的简要说明，解释为什么这样拆解",
  "filters": {
    "l1Categories": [],
    "ratings": [],
    "cities": [],
    "sentiment": "",
    "dateFrom": "",
    "dateTo": "",
    "search": "",
    "minContentLength": 0,
    "tags": []
  }
}

只填写用户明确提到或可合理推断的字段，其余留空数组、空字符串或 0。`;

function parseResponse(text: string) {
  try { return JSON.parse(text); } catch { /* continue */ }
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/) || text.match(/(\{[\s\S]*\})/);
  if (m) { try { return JSON.parse(m[1].trim()); } catch { /* continue */ } }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const { query } = await request.json();
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      return NextResponse.json({ error: '请输入查询内容' }, { status: 400 });
    }

    const today = new Date().toISOString().split('T')[0];
    const userContent = `今天日期：${today}\n用户查询：${query}`;

    const completion = await glm.chat.completions.create({
      model: GLM_MODEL,
      messages: [
        { role: 'system', content: PARSE_PROMPT },
        { role: 'user', content: userContent },
      ],
      temperature: 0.1,
    });

    const parsed = parseResponse(completion.choices[0]?.message?.content || '');
    if (!parsed) {
      return NextResponse.json({ error: '无法理解查询意图，请尝试更具体的描述' }, { status: 422 });
    }

    const filters: Record<string, unknown> = {};
    const f = parsed.filters || parsed;
    if (f.l1Categories?.length > 0) filters.l1Categories = f.l1Categories;
    if (f.ratings?.length > 0) filters.ratings = f.ratings;
    if (f.cities?.length > 0) filters.cities = f.cities;
    if (f.sentiment) filters.sentiment = f.sentiment;
    if (f.dateFrom) filters.dateFrom = f.dateFrom;
    if (f.dateTo) filters.dateTo = f.dateTo;
    if (f.search) filters.search = f.search;
    if (f.minContentLength > 0) filters.minContentLength = f.minContentLength;
    if (f.tags?.length > 0) filters.tags = f.tags;

    return NextResponse.json({
      filters,
      atomicCriteria: parsed.atomicCriteria || [],
      reasoning: parsed.reasoning || '',
      rawQuery: query,
    });
  } catch (error) {
    console.error('Parse query error:', error);
    return NextResponse.json({ error: '查询解析失败' }, { status: 500 });
  }
}
