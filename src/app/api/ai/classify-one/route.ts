import { NextRequest, NextResponse } from 'next/server';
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

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const feedbackIds: string[] | undefined = body.feedbackIds;
    const batchSize = Math.min(body.batchSize || 20, 20);

    let records: { id: string; content: string | null; rating: number }[];

    if (feedbackIds && feedbackIds.length > 0) {
      records = await prisma.feedback.findMany({
        where: { id: { in: feedbackIds.slice(0, 20) } },
        select: { id: true, content: true, rating: true },
      });
    } else {
      records = await prisma.feedback.findMany({
        where: {
          isPending: false,
          OR: [
            { aiAnalyzedAt: null },
            { l1Category: null },
            { l1Category: '' },
            { aiReasoning: { startsWith: '[rule]' } },
          ],
        },
        select: { id: true, content: true, rating: true },
        take: batchSize,
        orderBy: { createdAt: 'asc' },
      });
    }

    if (records.length === 0) {
      return NextResponse.json({
        message: '所有反馈已完成 AI 分类',
        classified: 0,
        failed: 0,
        remaining: 0,
        results: [],
      });
    }

    const results: { id: string; l1: string | null; l2: string | null; status: string; source: string }[] = [];

    for (const fb of records) {
      let result: AIAnalysisResult | null = null;
      let source: 'ai' | 'rule' = 'ai';

      try {
        const completion = await glm.chat.completions.create({
          model: GLM_MODEL,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: `乘客评分：${fb.rating}\n反馈内容：${fb.content}` },
          ],
          temperature: 0.1,
        });
        result = parseClassifyResponse(completion.choices[0]?.message?.content || '');
      } catch (err) {
        console.error(`[classify-one] GLM failed for ${fb.id}:`, err);
      }

      if (!result || !result.L1) {
        result = ruleBasedClassify(fb.content || '', fb.rating);
        source = 'rule';
      }

      try {
        await prisma.feedback.update({
          where: { id: fb.id },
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
        results.push({ id: fb.id, l1: result.L1, l2: result.L2, status: 'classified', source });
      } catch (err) {
        console.error(`[classify-one] DB write failed for ${fb.id}:`, err);
        results.push({ id: fb.id, l1: null, l2: null, status: 'error', source });
      }
    }

    const success = results.filter(r => r.status === 'classified').length;
    const failed = results.filter(r => r.status === 'error').length;

    const remaining = await prisma.feedback.count({
      where: {
        isPending: false,
        OR: [
          { aiAnalyzedAt: null },
          { l1Category: null },
          { l1Category: '' },
          { aiReasoning: { startsWith: '[rule]' } },
        ],
      },
    });

    return NextResponse.json({
      message: success > 0 ? '分类完成' : '分类失败',
      classified: success,
      failed,
      remaining,
      results,
    });
  } catch (error) {
    console.error('[classify-one] Error:', error);
    return NextResponse.json({ error: 'Failed to classify', details: String(error) }, { status: 500 });
  }
}
