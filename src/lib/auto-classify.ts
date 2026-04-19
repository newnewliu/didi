import { AIAnalysisResult } from '@/types';
import { glm, GLM_MODEL } from '@/lib/glm';
import { ruleBasedClassify } from '@/lib/ai-fallback';
import { parseClassifyResponse } from '@/lib/parse-classify';
import { prisma } from '@/lib/prisma';

const SYSTEM_PROMPT = `你是 Robotaxi 乘客反馈分类专家。请对以下乘客反馈进行三级分类。

分类体系：
L1（5类）：行驶体验、车内环境、接驾体验、路线规划、安全感受
L2/L3 详见下方。

行驶体验：
- 加减速：急刹、加速过猛、减速不平稳
- 变道转向：变道生硬、转弯不顺、频繁变道
- 车速控制：开得太慢、开得太快、速度不稳
- 行驶舒适度：晕车感、颠簸、抖动

车内环境：
- 清洁卫生：异味、座椅脏污、地面不洁
- 温度与空气：空调温度不适、空气不流通、太冷、太热
- 车内设备：屏幕故障、充电口损坏、音响问题
- 噪音：风噪大、路噪大、异响

接驾体验：
- 等待时长：等待过久、预估不准
- 接驾点定位：定位不准、位置偏差
- 上车体验：车门问题、停车位置不便

路线规划：
- 路径选择：绕路、走错路、非最优路线
- 实时调整：不会避堵、不会绕行施工
- 导航交互：导航信息不清晰

安全感受：
- 主动安全：险些碰撞、闯红灯、压线行驶
- 主观感受：害怕紧张、不信任、想下车
- 被动安全：安全带问题、座椅不稳

辅助 Tag（可多选）：
- unclear_intent: 反馈过于模糊无法归类
- positive_highlight: 明确表达满意+具体原因
- device_fault_suspect: 提到设备故障
- safety_perception: 用户感受到危险但未发生事故
- incident_followup_needed: 疑似已发生事故/涉及人身伤害/需赔付/提到投诉媒体

严格返回JSON：{"L1":"...","L2":"...","L3":[...],"tags":[...],"sentiment":"positive|negative|neutral","confidence":0.82,"reasoning":"..."}

只返回JSON，不要输出其他内容。`;

export async function autoClassify(
  feedbackId: string,
  content: string | null,
  rating: number
): Promise<{ result: AIAnalysisResult; source: 'ai' | 'template' }> {
  if (!content || content.trim() === '') {
    const result = ruleBasedClassify('', rating);
    await prisma.feedback.update({
      where: { id: feedbackId },
      data: {
        l1Category: result.L1 || null,
        l2Category: result.L2 || null,
        l3Categories: result.L3,
        tags: result.tags,
        sentiment: result.sentiment,
        aiConfidence: result.confidence,
        aiReasoning: result.reasoning,
        aiAnalyzedAt: new Date(),
      },
    });
    return { result, source: 'template' };
  }

  let result: AIAnalysisResult | null = null;
  let source: 'ai' | 'template' = 'ai';

  try {
    const completion = await glm.chat.completions.create({
      model: GLM_MODEL,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `乘客评分：${rating}\n反馈内容：${content}` },
      ],
      temperature: 0.1,
    });
    const responseText = completion.choices[0]?.message?.content || '';
    result = parseClassifyResponse(responseText);
  } catch (error) {
    console.error('GLM API call failed, falling back to rule-based:', error);
  }

  if (!result) {
    result = ruleBasedClassify(content, rating);
    source = 'template';
  }

  if (!result.L1 && !result.tags.includes('unclear_intent')) {
    result.tags.push('unclear_intent');
  }

  await prisma.feedback.update({
    where: { id: feedbackId },
    data: {
      l1Category: result.L1 || null,
      l2Category: result.L2 || null,
      l3Categories: result.L3,
      tags: result.tags,
      sentiment: result.sentiment,
      aiConfidence: result.confidence,
      aiReasoning: result.reasoning,
      aiAnalyzedAt: new Date(),
    },
  });

  return { result, source };
}
