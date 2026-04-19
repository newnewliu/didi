import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

const CITIES = ['北京', '上海', '广州', '深圳', '成都'];
const CITY_ROUTES: Record<string, string[]> = {
  '北京': ['望京-三里屯', '中关村-国贸', '亦庄-大兴', '西二旗-五道口', '朝阳门-王府井'],
  '上海': ['陆家嘴-人民广场', '张江-世纪大道', '虹桥-静安寺', '浦东机场-外滩', '徐汇-长宁'],
  '广州': ['天河-越秀', '珠江新城-白云', '番禺-海珠', '黄埔-荔湾', '南沙-天河'],
  '深圳': ['南山-福田', '科技园-华强北', '宝安-龙华', '蛇口-罗湖', '前海-坪山'],
  '成都': ['高新-锦江', '天府新区-武侯', '双流-青羊', '金牛-成华', '龙泉驿-温江'],
};
const CITY_LOCATIONS: Record<string, string[]> = {
  '北京': ['望京SOHO', '三里屯太古里', '国贸大厦', '中关村软件园', '五道口地铁站', '西单商场', '王府井大街', '亦庄经济开发区'],
  '上海': ['陆家嘴中心', '人民广场', '张江高科', '虹桥火车站', '静安寺', '外滩', '世纪大道站', '徐家汇'],
  '广州': ['天河城', '珠江新城', '广州塔', '白云机场', '番禺万达', '北京路', '琶洲会展中心', '越秀公园'],
  '深圳': ['科技园', '华强北', '深圳湾', '南山区政府', '福田CBD', '罗湖口岸', '前海自贸区', '蛇口港'],
  '成都': ['春熙路', '天府广场', '高新区软件园', '双流机场', '宽窄巷子', '锦里', '环球中心', '太古里'],
};
const WEATHERS = ['晴', '多云', '阴', '小雨', '大雨', '雾'];
const VEHICLES = Array.from({ length: 30 }, (_, i) => `V${String(i + 101).padStart(3, '0')}`);

const NEGATIVE_CONTENTS = [
  '急刹太频繁了，坐车差点晕倒，体验很差',
  '变道的时候车身晃得很厉害，感觉不安全',
  '加速太猛了，把我吓了一跳',
  '转弯的时候很不顺畅，感觉快翻了',
  '开得太慢了，后面的车都在按喇叭，很尴尬',
  '车速不稳定，一会快一会慢，让人很不适',
  '频繁变道，搞得我头都晕了',
  '减速不平稳，每次停车都会前倾',
  '车内有一股奇怪的味道，不太好闻',
  '空调太冷了根本调不了，冻得发抖',
  '座椅上有污渍，看着就觉得脏',
  '车内屏幕黑屏了，什么都看不到',
  '充电口是坏的，手机没法充电',
  '车里噪音很大，像是有零件松了',
  '空气不流通，感觉很闷',
  '等了将近20分钟车才到，太久了',
  '接驾点定位不准，我走了很远才找到车',
  '车门打不开，折腾了半天',
  '车停在马路中间让我上车，太危险了',
  '等待时间预估完全不准，说5分钟结果等了15分钟',
  '明明可以直走，非要绕一大圈，浪费时间',
  '走错路了，多花了十几分钟',
  '前面堵车也不知道换路，就傻等着',
  '导航信息不清晰，完全看不懂在走哪',
  '差点撞上前面的车，太吓人了',
  '过红灯了！！太危险了吧',
  '压线行驶，旁边的车都在躲',
  '开得好快好害怕，感觉要出事',
  '险些碰撞路边行人，心都提到嗓子眼了',
  '紧急制动太突然，差点撞到前挡风玻璃',
  '拐弯时差点蹭到路牙子，技术太差了',
  '方向盘好像有问题，车身一直往左偏',
  '遇到行人不知道减速，吓得我直叫',
  '下雨天开得太快了，路面很滑的好吧',
  '安全带扣不紧，感觉不安全',
  '座椅松了，坐着晃来晃去',
  '车内温度太热了，快中暑了',
  '音响发出奇怪的声音，很刺耳',
  '地面有水渍，鞋子都湿了',
  '投诉一下，这个体验真的太差了',
  '上次坐也是这样，能不能改进一下',
  '完全没有人工客服，出了问题找谁',
  '这车是不是没有保养过，太旧了',
  '晕车了，开得太颠簸了',
  '空调出风口有霉味，恶心',
  '后排空间太小了，腿都伸不开',
  '车窗关不严，风噪特别大',
  '停车位置离目的地太远了，还要走很久',
  '接驾点和实际停车点差了200米',
  '车里有前一个乘客留下的垃圾',
];

const POSITIVE_CONTENTS = [
  '今天的体验非常好，车内很干净，行驶很平稳',
  '比上次好多了，加减速平顺了很多',
  '等待时间很短，3分钟就到了',
  '路线规划很合理，没有绕路，比我自己导航还快',
  '车内温度刚好，空调很舒服',
  '座椅很干净，车内没有异味',
  '行驶非常平稳，完全没有晕车感',
  '接驾定位很准确，一下就找到了',
  '开得很稳，变道转弯都很顺畅',
  '整体感觉不错，以后还会继续使用',
  '第一次坐无人车，体验超出预期，很惊喜',
  '遇到复杂路口也能处理得很好，技术进步很大',
  '雨天行驶也很平稳，安全感很强',
  '车内设备都能正常使用，屏幕显示很清晰',
  '等待时间和预估基本一致，很准确',
  '避让行人反应很快，比人开的车还安全',
  '夜间行驶也没有问题，灯光很好',
  '路线选择很聪明，自动避开了堵车路段',
  '上下车都很方便，停车位置很好',
  '总体来说是一次愉快的出行，给五星好评',
  '比出租车干净多了，体验很好',
  '价格合理，服务也不错',
  '变道很自然，完全感觉不到是自动驾驶',
  '起步和停车都很平稳，乘坐很舒适',
];

const NEUTRAL_CONTENTS = [
  '还行吧，中规中矩',
  '一般般，没什么特别的感觉',
  '体验还可以，但还有提升空间',
  '总体还行，个别地方可以改进',
  '比预期差一点点，但也能接受',
  '速度还可以，就是偶尔有点颠簸',
  '没什么大问题，就是不太习惯无人驾驶',
  '还好吧，和上次差不多',
  '一般的出行体验，说不上好也说不上差',
  '车况还行，但是路线可以更优化一些',
  '整体可以，但是等待时间稍微有点长',
  '行驶平稳度还可以，空调温度有点低',
  '还算满意吧，希望以后能更好',
  '中等水平，没有惊喜也没有失望',
  '可以接受的范围，继续加油',
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randFloat(min: number, max: number, decimals = 1): number {
  return Number((Math.random() * (max - min) + min).toFixed(decimals));
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const secret = body.secret || request.headers.get('x-admin-secret');
    if (!secret || secret !== process.env.ADMIN_SECRET) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const count = Math.min(body.count || 500, 500);

    const existing = await prisma.feedback.count({ where: { isPending: true } });
    if (existing >= 500) {
      return NextResponse.json({ message: `已有 ${existing} 条待激活数据，无需重复生成`, count: existing });
    }

    const toGenerate = Math.min(count, 500 - existing);
    let created = 0;

    for (let i = 0; i < toGenerate; i++) {
      const rand = Math.random();
      let content: string;
      let rating: number;

      if (rand < 0.50) {
        content = pick(NEGATIVE_CONTENTS);
        rating = pick([1, 1, 2, 2, 2, 3]);
      } else if (rand < 0.80) {
        content = pick(POSITIVE_CONTENTS);
        rating = pick([4, 4, 5, 5, 5]);
      } else {
        content = pick(NEUTRAL_CONTENTS);
        rating = pick([3, 3, 3, 4]);
      }

      const city = pick(CITIES);
      const routes = CITY_ROUTES[city];
      const locs = CITY_LOCATIONS[city];

      const INCIDENT_KEYWORDS = ['撞', '碰撞', '受伤', '投诉', '媒体', '冒烟', '起火', '报警', '医院'];
      const hasIncident = INCIDENT_KEYWORDS.some(kw => content.includes(kw));

      try {
        await prisma.feedback.create({
          data: {
            passengerId: `P${randInt(2000, 9999)}`,
            tripId: `T-PENDING-${Date.now()}-${randInt(10000, 99999)}`,
            vehicleId: pick(VEHICLES),
            city,
            route: pick(routes),
            pickupLocation: pick(locs),
            dropoffLocation: pick(locs),
            tripStartAt: new Date('2000-01-01'),
            tripDuration: randInt(10, 45),
            tripDistance: randFloat(2, 25),
            waitingTime: randInt(1, 15),
            rating,
            content,
            weather: pick(WEATHERS),
            hasIncidentKeyword: hasIncident,
            isPending: true,
          },
        });
        created++;
      } catch {
        // duplicate tripId, skip
      }
    }

    return NextResponse.json({
      message: `生成 ${created} 条待激活数据`,
      created,
      totalPending: existing + created,
    });
  } catch (error) {
    console.error('Generate pending error:', error);
    return NextResponse.json({ error: 'Failed to generate data' }, { status: 500 });
  }
}
