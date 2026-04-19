import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { glm, GLM_MODEL } from '@/lib/glm';
import { ruleBasedClassify } from '@/lib/ai-fallback';
import { parseClassifyResponse } from '@/lib/parse-classify';
import { AIAnalysisResult } from '@/types';

export const maxDuration = 60;

const SYSTEM_PROMPT = `你是 Robotaxi 乘客反馈分类专家。请对以下乘客反馈进行三级分类。

分类体系：
L1（5类）：行驶体验、车内环境、接驾体验、路线规划、安全感受

行驶体验：加减速(急刹/加速过猛/减速不平稳)、变道转向(变道生硬/转弯不顺/频繁变道)、车速控制(开得太慢/开得太快/速度不稳)、行驶舒适度(晕车感/颠簸/抖动)
车内环境：清洁卫生(异味/座椅脏污/地面不洁)、温度与空气(空调温度不适/空气不流通/太冷/太热)、车内设备(屏幕故障/充电口损坏/音响问题)、噪音(风噪大/路噪大/异响)
接驾体验：等待时长(等待过久/预估不准)、接驾点定位(定位不准/位置偏差)、上车体验(车门问题/停车位置不便)
路线规划：路径选择(绕路/走错路/非最优路线)、实时调整(不会避堵/不会绕行施工)、导航交互(导航信息不清晰)
安全感受：主动安全(险些碰撞/闯红灯/压线行驶)、主观感受(害怕紧张/不信任/想下车)、被动安全(安全带问题/座椅不稳)

辅助Tag：unclear_intent、positive_highlight、device_fault_suspect、safety_perception、incident_followup_needed

严格返回JSON：{"L1":"...","L2":"...","L3":[...],"tags":[...],"sentiment":"positive|negative|neutral","confidence":0.82,"reasoning":"..."}

只返回JSON，不要输出其他内容。`;

async function classifyWithGLM(content: string, rating: number): Promise<{ result: AIAnalysisResult; source: 'ai' | 'rule' }> {
  try {
    const completion = await glm.chat.completions.create({
      model: GLM_MODEL,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `乘客评分：${rating}\n反馈内容：${content}` },
      ],
      temperature: 0.1,
    });
    const parsed = parseClassifyResponse(completion.choices[0]?.message?.content || '');
    if (parsed && parsed.L1) return { result: parsed, source: 'ai' };
  } catch (err) {
    console.error('[refresh] GLM failed:', err);
  }
  return { result: ruleBasedClassify(content || '', rating), source: 'rule' };
}

async function classifyBatch(
  records: { id: string; content: string | null; rating: number }[],
): Promise<{ id: string; source: 'ai' | 'rule' }[]> {
  const results: { id: string; source: 'ai' | 'rule' }[] = [];

  for (const record of records) {
    try {
      const { result, source } = await classifyWithGLM(record.content || '', record.rating);
      await prisma.feedback.update({
        where: { id: record.id },
        data: {
          l1Category: result.L1 || null,
          l2Category: result.L2 || null,
          l3Categories: result.L3 || [],
          tags: result.tags || [],
          sentiment: result.sentiment || null,
          aiConfidence: result.confidence ?? null,
          aiReasoning: `[${source}] ${result.reasoning || ''}`,
          aiAnalyzedAt: new Date(),
          classifyLockedAt: null,
          classifyLockedBy: null,
        },
      });
      results.push({ id: record.id, source });
    } catch (err) {
      console.error(`[refresh] classify failed for ${record.id}:`, err);
    }
  }

  return results;
}

export async function POST() {
  try {
    const now = new Date();

    // Step 1: Activate pending records
    const pendingRecords = await prisma.feedback.findMany({
      where: { isPending: true },
      select: { id: true, content: true, rating: true },
      take: 200,
    });

    let activated = 0;
    const toClassify: { id: string; content: string | null; rating: number }[] = [];

    if (pendingRecords.length > 0) {
      const shuffled = pendingRecords.sort(() => Math.random() - 0.5);
      const batch = shuffled.slice(0, 20);

      for (const record of batch) {
        const hoursAgo = Math.random() * 168;
        const tripTime = new Date(now.getTime() - hoursAgo * 3600000);

        await prisma.feedback.update({
          where: { id: record.id },
          data: {
            isPending: false,
            tripStartAt: tripTime,
            createdAt: new Date(tripTime.getTime() + Math.random() * 1800000),
            aiAnalyzedAt: null,
            l1Category: null,
            l2Category: null,
            l3Categories: [],
            tags: [],
            sentiment: null,
          },
        });

        toClassify.push(record);
        activated++;
      }
    }

    // Step 2: Find records needing (re-)classification: empty L1 or rule-based only
    const needsClassify = await prisma.feedback.findMany({
      where: {
        isPending: false,
        OR: [
          { l1Category: null },
          { l1Category: '' },
          { aiReasoning: { startsWith: '[rule]' } },
        ],
      },
      select: { id: true, content: true, rating: true },
      take: 20,
    });

    for (const record of needsClassify) {
      if (!toClassify.find(r => r.id === record.id)) {
        toClassify.push(record);
      }
    }

    // Step 3: Classify all with GLM (parallel, 3 at a time)
    const classifyResults = await classifyBatch(toClassify);

    const aiCount = classifyResults.filter(r => r.source === 'ai').length;
    const ruleCount = classifyResults.filter(r => r.source === 'rule').length;

    const remainingPending = await prisma.feedback.count({ where: { isPending: true } });
    const remainingEmpty = await prisma.feedback.count({
      where: {
        isPending: false,
        OR: [
          { l1Category: null },
          { l1Category: '' },
          { aiReasoning: { startsWith: '[rule]' } },
        ],
      },
    });

    const parts = [];
    if (activated > 0) parts.push(`激活 ${activated} 条新数据`);
    if (classifyResults.length > 0) {
      const detail = [];
      if (aiCount > 0) detail.push(`${aiCount} 条 AI`);
      if (ruleCount > 0) detail.push(`${ruleCount} 条规则兜底`);
      parts.push(`分类 ${classifyResults.length} 条（${detail.join('、')}）`);
    }
    if (remainingEmpty > 0) parts.push(`仍有 ${remainingEmpty} 条待分类`);
    if (parts.length === 0) parts.push('所有数据已完成分类');

    return NextResponse.json({
      message: parts.join('，'),
      activated,
      classified: classifyResults.length,
      aiCount,
      ruleCount,
      remainingPending,
      remainingEmpty,
    });
  } catch (error) {
    console.error('Refresh error:', error);
    return NextResponse.json({ error: 'Failed to refresh data' }, { status: 500 });
  }
}
