import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const KEYWORD_RULES: Record<string, { l1: string; l2: string; l3: string[] }[]> = {
  '急刹': [{ l1: '行驶体验', l2: '加减速', l3: ['急刹'] }],
  '刹车': [{ l1: '行驶体验', l2: '加减速', l3: ['急刹'] }],
  '变道': [{ l1: '行驶体验', l2: '变道转向', l3: ['变道生硬'] }],
  '太慢': [{ l1: '行驶体验', l2: '车速控制', l3: ['开得太慢'] }],
  '太快': [{ l1: '行驶体验', l2: '车速控制', l3: ['开得太快'] }],
  '晕车': [{ l1: '行驶体验', l2: '行驶舒适度', l3: ['晕车感'] }],
  '颠簸': [{ l1: '行驶体验', l2: '行驶舒适度', l3: ['颠簸'] }],
  '抖动': [{ l1: '行驶体验', l2: '行驶舒适度', l3: ['抖动'] }],
  '加速': [{ l1: '行驶体验', l2: '加减速', l3: ['加速过猛'] }],
  '减速': [{ l1: '行驶体验', l2: '加减速', l3: ['减速不平稳'] }],
  '转弯': [{ l1: '行驶体验', l2: '变道转向', l3: ['转弯不顺'] }],
  '拐弯': [{ l1: '行驶体验', l2: '变道转向', l3: ['转弯不顺'] }],
  '味': [{ l1: '车内环境', l2: '清洁卫生', l3: ['异味'] }],
  '臭': [{ l1: '车内环境', l2: '清洁卫生', l3: ['异味'] }],
  '霉': [{ l1: '车内环境', l2: '清洁卫生', l3: ['异味'] }],
  '空调': [{ l1: '车内环境', l2: '温度与空气', l3: ['空调温度不适'] }],
  '温度': [{ l1: '车内环境', l2: '温度与空气', l3: ['空调温度不适'] }],
  '冷': [{ l1: '车内环境', l2: '温度与空气', l3: ['太冷'] }],
  '热': [{ l1: '车内环境', l2: '温度与空气', l3: ['太热'] }],
  '屏幕': [{ l1: '车内环境', l2: '车内设备', l3: ['屏幕故障'] }],
  '充电': [{ l1: '车内环境', l2: '车内设备', l3: ['充电口损坏'] }],
  '音响': [{ l1: '车内环境', l2: '车内设备', l3: ['音响问题'] }],
  '脏': [{ l1: '车内环境', l2: '清洁卫生', l3: ['座椅脏污'] }],
  '污': [{ l1: '车内环境', l2: '清洁卫生', l3: ['座椅脏污'] }],
  '噪音': [{ l1: '车内环境', l2: '噪音', l3: ['异响'] }],
  '风噪': [{ l1: '车内环境', l2: '噪音', l3: ['风噪大'] }],
  '异响': [{ l1: '车内环境', l2: '噪音', l3: ['异响'] }],
  '闷': [{ l1: '车内环境', l2: '温度与空气', l3: ['空气不流通'] }],
  '垃圾': [{ l1: '车内环境', l2: '清洁卫生', l3: ['地面不洁'] }],
  '等': [{ l1: '接驾体验', l2: '等待时长', l3: ['等待过久'] }],
  '接驾': [{ l1: '接驾体验', l2: '等待时长', l3: ['等待过久'] }],
  '找不到': [{ l1: '接驾体验', l2: '接驾点定位', l3: ['定位不准'] }],
  '定位': [{ l1: '接驾体验', l2: '接驾点定位', l3: ['定位不准'] }],
  '车门': [{ l1: '接驾体验', l2: '上车体验', l3: ['车门问题'] }],
  '停车位置': [{ l1: '接驾体验', l2: '上车体验', l3: ['停车位置不便'] }],
  '预估': [{ l1: '接驾体验', l2: '等待时长', l3: ['预估不准'] }],
  '绕路': [{ l1: '路线规划', l2: '路径选择', l3: ['绕路'] }],
  '绕': [{ l1: '路线规划', l2: '路径选择', l3: ['绕路'] }],
  '走错': [{ l1: '路线规划', l2: '路径选择', l3: ['走错路'] }],
  '堵': [{ l1: '路线规划', l2: '实时调整', l3: ['不会避堵'] }],
  '导航': [{ l1: '路线规划', l2: '导航交互', l3: ['导航信息不清晰'] }],
  '撞': [{ l1: '安全感受', l2: '主动安全', l3: ['险些碰撞'] }],
  '碰撞': [{ l1: '安全感受', l2: '主动安全', l3: ['险些碰撞'] }],
  '红灯': [{ l1: '安全感受', l2: '主动安全', l3: ['闯红灯'] }],
  '压线': [{ l1: '安全感受', l2: '主动安全', l3: ['压线行驶'] }],
  '害怕': [{ l1: '安全感受', l2: '主观感受', l3: ['害怕紧张'] }],
  '吓': [{ l1: '安全感受', l2: '主观感受', l3: ['害怕紧张'] }],
  '危险': [{ l1: '安全感受', l2: '主观感受', l3: ['害怕紧张'] }],
  '安全带': [{ l1: '安全感受', l2: '被动安全', l3: ['安全带问题'] }],
  '投诉': [{ l1: '安全感受', l2: '主观感受', l3: ['不信任'] }],
};

function classify(content: string, rating: number) {
  if (!content || content.trim() === '') {
    const sentiment = rating >= 4 ? 'positive' : rating <= 2 ? 'negative' : 'neutral';
    return { L1: '', L2: '', L3: [] as string[], tags: ['unclear_intent'], sentiment, confidence: 0.3, reasoning: '无文字内容' };
  }

  const matched: { l1: string; l2: string; l3: string[] }[] = [];
  const tags: string[] = [];

  for (const [kw, rules] of Object.entries(KEYWORD_RULES)) {
    if (content.includes(kw)) matched.push(...rules);
  }

  if (content.includes('撞') || content.includes('红灯') || content.includes('害怕') || content.includes('危险') || content.includes('吓')) tags.push('safety_perception');
  if (content.includes('屏幕') || content.includes('故障') || content.includes('充电') || content.includes('坏')) tags.push('device_fault_suspect');
  if (content.includes('投诉') || content.includes('赔') || content.includes('事故') || content.includes('媒体')) tags.push('incident_followup_needed');

  const sentiment = rating >= 4 ? 'positive' : rating <= 2 ? 'negative' : 'neutral';
  if (rating >= 4 && content.length > 0) tags.push('positive_highlight');

  if (matched.length === 0) {
    return { L1: '', L2: '', L3: [] as string[], tags: ['unclear_intent', ...tags], sentiment, confidence: 0.2, reasoning: '规则未匹配' };
  }

  const primary = matched[0];
  const l3Set = new Set<string>();
  matched.forEach(m => m.l3.forEach(v => l3Set.add(v)));
  const l3: string[] = [];
  l3Set.forEach(v => l3.push(v));

  return { L1: primary.l1, L2: primary.l2, L3: l3, tags, sentiment, confidence: 0.65, reasoning: `规则匹配: ${primary.l1}/${primary.l2}` };
}

async function main() {
  const adapter = new PrismaPg(process.env.DATABASE_URL!);
  const prisma = new PrismaClient({ adapter });

  try {
    const unclassified = await prisma.feedback.findMany({
      where: { aiAnalyzedAt: null },
      select: { id: true, content: true, rating: true, isPending: true },
    });

    console.log(`Found ${unclassified.length} unclassified records`);

    let count = 0;
    for (const fb of unclassified) {
      const result = classify(fb.content || '', fb.rating);
      await prisma.feedback.update({
        where: { id: fb.id },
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
      count++;
      if (count % 50 === 0) console.log(`Classified ${count}/${unclassified.length}`);
    }

    console.log(`Done. Classified ${count} records.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(console.error);
