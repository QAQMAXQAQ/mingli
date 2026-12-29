import type { BirthProfile } from "../../types";
import { parseStrictWallClock } from "../../utils/timezoneUtils";
import type { EngineResult } from "../chinese/jinkoujueEngine";

const LIFE_PATH_META: Record<number, { title: string; trait: string; challenge: string }> = {
  1: { title: "1号 · 开创领袖", trait: "独立果敢、目标导向、擅长从 0 到 1 开疆拓土", challenge: "防固执孤行与过度掌控" },
  2: { title: "2号 · 协调外交", trait: "细腻共情、善于合作倾听、具天然审美与调和力", challenge: "防优柔寡断与过度迎合" },
  3: { title: "3号 · 创意表达", trait: "灵感充沛、表达力强、乐观感染力与艺术天赋佳", challenge: "防精力分散与三分钟热度" },
  4: { title: "4号 · 稳健基石", trait: "条理严谨、脚踏实地、擅长搭建长期系统与秩序", challenge: "防墨守成规与过度焦虑" },
  5: { title: "5号 · 自由探索", trait: "机敏善变、热爱自由体验、适应力与跨界能力极强", challenge: "防缺乏定力与逃避承诺" },
  6: { title: "6号 · 守护疗愈", trait: "重情重义、责任感强、擅长照料团队与美学营造", challenge: "防过度付出与完美主义" },
  7: { title: "7号 · 智者探真", trait: "思维深邃、洞察本质、擅长研究分析与独立思考", challenge: "防过度怀疑与社交疏离" },
  8: { title: "8号 · 丰盛掌局", trait: "格局宏大、商业嗅觉敏锐、具资源整合与执行魄力", challenge: "防功利焦躁与权力博弈" },
  9: { title: "9号 · 博爱大成", trait: "视野开阔、悲悯包容、擅长整合大局与精神引领", challenge: "防理想过高与难断旧缘" },
  11: { title: "11号大师数 · 灵感先知", trait: "兼具 1 的开创与 2 的直觉，具极强洞察力与精神感召力", challenge: "防情绪敏感过载与自我怀疑" },
  22: { title: "22号大师数 · 宏图建筑师", trait: "兼具 2 的协作与 4 的落地，能将宏大愿景化为现实工程", challenge: "防背负过重压力而紧绷" },
  33: { title: "33号大师数 · 大爱导师", trait: "兼具 3 的表达与 6 的守护，以智慧与善意影响群体", challenge: "防忽略自我边界与过度消耗" },
};

const GRID_LINES: Array<{ nums: [number, number, number]; name: string; desc: string }> = [
  { nums: [1, 2, 3], name: "艺术表达线（1-2-3）", desc: "审美直觉强、才华外露、重感觉与表达" },
  { nums: [4, 5, 6], name: "组织执行线（4-5-6）", desc: "稳健务实、条理分明、追求完美与秩序" },
  { nums: [7, 8, 9], name: "权力贵人线（7-8-9）", desc: "格局大、人脉广、易得贵人赏识与晋升" },
  { nums: [1, 4, 7], name: "物质务实线（1-4-7）", desc: "重视现实根基、理财与落地成果" },
  { nums: [2, 5, 8], name: "情感人际线（2-5-8）", desc: "重情重义、表达真挚、人缘亲和力强" },
  { nums: [3, 6, 9], name: "智慧灵感线（3-6-9）", desc: "头脑聪敏、举一反三、学习与企划力出众" },
  { nums: [1, 5, 9], name: "事业成功线（1-5-9）", desc: "目标清晰、行动力强、具备长期冲刺魄力" },
  { nums: [3, 5, 7], name: "人缘桃花线（3-5-7）", desc: "沟通魅力佳、社交活跃、易获外界关注" },
];

const PERSONAL_YEAR_THEMES: Record<number, string> = {
  1: "流年 1（播种开创年）：适合启动新项目、转型突破、确立新方向",
  2: "流年 2（合作沉淀年）：宜放慢节奏、深化人脉合作、耐心打磨细节",
  3: "流年 3（表达绽放年）：利社交曝光、创意输出、学习与人缘拓展",
  4: "流年 4（夯实筑基年）：重心在制度建立、财务风控与稳扎稳打",
  5: "流年 5（变动突破年）：多出行、跨界或岗位调整，宜拥抱弹性变化",
  6: "流年 6（责任丰收年）：聚焦家庭感情、核心团队与品质口碑升级",
  7: "流年 7（复盘深造年）：适合沉淀进修、战略复盘、避开盲目扩张",
  8: "流年 8（收获掌权年）：财帛与事业成果兑现期，宜果断放大战果",
  9: "流年 9（收尾断舍离年）：清理旧局与冗余消耗，为下一轮九年周期腾空间",
};

function sumDigits(n: number): number {
  return String(Math.abs(n))
    .split("")
    .reduce((acc, ch) => acc + (parseInt(ch, 10) || 0), 0);
}

function reduceLifePath(total: number): { lifePath: number; masterNumber: number | null; talentPair: [number, number] } {
  let curr = total;
  let masterNumber: number | null = null;
  // 若初始两位数本身即为大师数
  if (curr === 11 || curr === 22 || curr === 33) masterNumber = curr;
  const talentPair: [number, number] = [Math.floor(curr / 10), curr % 10];
  while (curr > 9) {
    if (curr === 11 || curr === 22 || curr === 33) {
      masterNumber = curr;
      break;
    }
    curr = sumDigits(curr);
  }
  const baseSingle = curr > 9 ? sumDigits(curr) : curr;
  return { lifePath: baseSingle, masterNumber, talentPair };
}

export function calculateNumerologyOffline(params: {
  profile: BirthProfile;
  question: string;
  target_year?: number;
}): EngineResult {
  const wall = parseStrictWallClock(params.profile.solar_date, "12:00");
  if (!wall) {
    throw new Error(`生命灵数出生公历日期无效（${params.profile.solar_date}），严禁静默归一化或回退默认日期。`);
  }
  const { year, month, day } = wall;
  const targetYear = params.target_year || new Date().getFullYear();

  const rawDigits = `${year}${String(month).padStart(2, "0")}${String(day).padStart(2, "0")}`
    .split("")
    .map((ch) => parseInt(ch, 10));
  const rawTotal = rawDigits.reduce((a, b) => a + b, 0);
  const { lifePath, masterNumber, talentPair } = reduceLifePath(rawTotal);

  // 毕达哥拉斯 3x3 九宫格统计（先天生日数字 + 天赋数 + 主命数）
  const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 };
  for (const digit of rawDigits) {
    if (digit >= 1 && digit <= 9) counts[digit] += 1;
  }
  if (talentPair[0] >= 1) counts[talentPair[0]] += 1;
  if (talentPair[1] >= 1) counts[talentPair[1]] += 1;
  if (lifePath >= 1 && lifePath <= 9) counts[lifePath] += 1;

  const activeLines = GRID_LINES.filter(
    (line) => counts[line.nums[0]] > 0 && counts[line.nums[1]] > 0 && counts[line.nums[2]] > 0
  );
  const missingNums = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => counts[n] === 0);

  // 流年个人数（目标年 + 出生月 + 出生日逐位相加至 1..9）
  let py = sumDigits(targetYear) + sumDigits(month) + sumDigits(day);
  while (py > 9) py = sumDigits(py);

  const primaryMeta = LIFE_PATH_META[masterNumber || lifePath] || LIFE_PATH_META[1];

  const contextJson: Record<string, unknown> = {
    system: "生命灵数（毕达哥拉斯九宫格）",
    question: params.question,
    profile_name: params.profile.name,
    solar_date: params.profile.solar_date,
    raw_total: rawTotal,
    talent_numbers: `${talentPair[0]}、${talentPair[1]}`,
    life_path: lifePath,
    master_number: masterNumber,
    primary_title: primaryMeta.title,
    primary_trait: primaryMeta.trait,
    primary_challenge: primaryMeta.challenge,
    grid_counts: counts,
    active_lines: activeLines.map((l) => ({ name: l.name, desc: l.desc })),
    missing_numbers: missingNums,
    target_year: targetYear,
    personal_year: py,
    personal_year_theme: PERSONAL_YEAR_THEMES[py],
  };

  const offlineMarkdown = [
    "### 生命灵数 · 毕达哥拉斯九宫格",
    `- **出生日期**：${params.profile.solar_date}（合计 ${rawTotal} → 天赋数 **${talentPair[0]}、${talentPair[1]}**）`,
    `- **核心主命数**：**${primaryMeta.title}**${masterNumber ? `（基础数 ${lifePath}）` : ""}`,
    `- **天赋特质**：${primaryMeta.trait}`,
    `- **核心课题**：${primaryMeta.challenge}`,
    `- **${targetYear} 年流年数**：**${PERSONAL_YEAR_THEMES[py]}**`,
    `- **九宫格连线**：${activeLines.length > 0 ? activeLines.map((l) => l.name).join("、") : "无完整三连线（能量分布灵活）"}`,
    `- **空缺数字**：${missingNums.length > 0 ? missingNums.join("、") : "1–9 全数齐备"}`,
    "",
    "> 提示：以上为本地离线生命灵数计算，可点击上方「AI 深度解读」结合空缺数字补能与流年节奏展开细解。",
  ].join("\n");

  return { contextJson, offlineMarkdown };
}
