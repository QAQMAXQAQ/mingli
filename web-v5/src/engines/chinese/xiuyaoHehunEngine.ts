import { Solar } from "lunar-javascript";
import type { BirthProfile } from "../../types";
import { parseStrictWallClock } from "../../utils/timezoneUtils";
import type { EngineResult } from "./jinkoujueEngine";

// 密教《宿曜经》二十七宿（不含牛宿，为经典宿曜合婚标准序列）
const MANSIONS_27 = [
  "角", "亢", "氐", "房", "心", "尾", "箕",
  "斗", "女", "虚", "危", "室", "壁",
  "奎", "娄", "胃", "昴", "毕", "觜", "参",
  "井", "鬼", "柳", "星", "张", "翼", "轸",
] as const;

// 农历各月初一起宿表（《宿曜经》标准口诀：正月室、二月奎、三月胃、四月毕、五月参、六月鬼、七月张、八月角、九月氐、十月心、十一月斗、十二月虚）
const MONTH_START_MANSION: Record<number, string> = {
  1: "室", 2: "奎", 3: "胃", 4: "毕", 5: "参", 6: "鬼",
  7: "张", 8: "角", 9: "氐", 10: "心", 11: "斗", 12: "虚",
};

const MANSION_TRAITS: Record<string, { group: string; trait: string }> = {
  角: { group: "东方青龙", trait: "正直重义、具审美与开拓力" },
  亢: { group: "东方青龙", trait: "清高果决、重视原则与尊严" },
  氐: { group: "东方青龙", trait: "务实稳健、擅长经营与积累" },
  房: { group: "东方青龙", trait: "贵气沉稳、重视家庭与资源" },
  心: { group: "东方青龙", trait: "敏感聪慧、洞察力强、重情义" },
  尾: { group: "东方青龙", trait: "意志坚韧、厚积薄发、专情" },
  箕: { group: "东方青龙", trait: "洒脱直率、喜爱自由与远行" },
  斗: { group: "北方玄武", trait: "志向远大、遇强则强、具领导力" },
  女: { group: "北方玄武", trait: "细腻坚毅、重秩序与实干" },
  虚: { group: "北方玄武", trait: "思考深邃、具危机感与远见" },
  危: { group: "北方玄武", trait: "灵动善变、富艺术感与直觉" },
  室: { group: "北方玄武", trait: "行动力强、敢闯敢拼、重承诺" },
  壁: { group: "北方玄武", trait: "温润儒雅、擅长幕后谋划与积累" },
  奎: { group: "西方白虎", trait: "文雅守礼、追求精神共鸣" },
  娄: { group: "西方白虎", trait: "圆融周到、擅长组织与协调" },
  胃: { group: "西方白虎", trait: "独立自信、执行力强、重效率" },
  昴: { group: "西方白虎", trait: "品味出众、自尊心强、重口碑" },
  毕: { group: "西方白虎", trait: "脚踏实地、诚恳稳重、后劲足" },
  觜: { group: "西方白虎", trait: "逻辑缜密、言语犀利、重细节" },
  参: { group: "西方白虎", trait: "热情好奇、创新力强、不拘一格" },
  井: { group: "南方朱雀", trait: "条理清晰、理性务实、重公平" },
  鬼: { group: "南方朱雀", trait: "想象丰富、感性多情、善变通" },
  柳: { group: "南方朱雀", trait: "执着专注、外柔内刚、重情感" },
  星: { group: "南方朱雀", trait: "独立自主、重名望与自我实现" },
  张: { group: "南方朱雀", trait: "热情慷慨、人缘佳、擅长社交" },
  翼: { group: "南方朱雀", trait: "理想主义、严谨自律、精益求精" },
  轸: { group: "南方朱雀", trait: "聪敏敏捷、适应力强、善体人意" },
};

interface RelationMeta {
  type: string;
  distance: string;
  score: number;
  summary: string;
  advice: string;
}

function getNatalMansion(profile: BirthProfile): { mansion: string; index: number; lunarLabel: string } {
  const wall = parseStrictWallClock(profile.solar_date, "12:00");
  if (!wall) {
    throw new Error(`宿曜合婚出生公历日期无效（${profile.solar_date}），严禁静默归一化或回退默认日期。`);
  }
  const solar = Solar.fromYmd(wall.year, wall.month, wall.day);
  const lunar = solar.getLunar();
  const lunarMonth = Math.abs(lunar.getMonth());
  const lunarDay = lunar.getDay();
  const startMansion = MONTH_START_MANSION[lunarMonth] || "室";
  const startIdx = MANSIONS_27.indexOf(startMansion as (typeof MANSIONS_27)[number]);
  const idx = (startIdx + lunarDay - 1) % 27;
  return {
    mansion: MANSIONS_27[idx],
    index: idx,
    lunarLabel: `${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
  };
}

function evaluateXiuyaoRelation(idxA: number, idxB: number): RelationMeta {
  const diff = (idxB - idxA + 27) % 27;

  if (diff === 0) {
    return {
      type: "命之星",
      distance: "本命同宿",
      score: 88,
      summary: "双方本命宿相同，三观底色与行事频率高度一致，极易产生宿命感与默契。",
      advice: "优点与盲点同步放大，相处宜留出各自独立空间，避免情绪共振内耗。",
    };
  }
  if (diff === 9 || diff === 18) {
    return {
      type: diff === 9 ? "业胎关系（甲为胎、乙为业）" : "业胎关系（甲为业、乙为胎）",
      distance: "宿世缘分",
      score: 90,
      summary: "前世今生牵绊极深的组合，彼此仿佛天然熟识，合作或婚姻皆具强大凝聚力。",
      advice: "不必过度计较付出比例，保持坦诚沟通即可长久相伴。",
    };
  }

  // 按 27 宿环形最短步距定远近（《宿曜经》三九秘法标准对称规则）：
  // dShort = 1..4 → 近距离；dShort = 5..8 → 中距离；dShort = 10..13 → 远距离（0=命之星，9=业胎）
  const dShort = Math.min(diff, 27 - diff);
  const distLabel = dShort <= 4 ? "近距离" : dShort <= 8 ? "中距离" : "远距离";

  // 按 9 宿一轮映射：1/10/19=荣，2/11/20=衰，3/12/21=安，4/13/22=危，5/14/23=成，6/15/24=坏，7/16/25=友，8/17/26=亲
  const mod9 = diff % 9;
  if (mod9 === 1 || mod9 === 8) {
    return {
      type: mod9 === 1 ? "荣亲关系（甲为亲、乙为荣）" : "荣亲关系（甲为荣、乙为亲）",
      distance: distLabel,
      score: 94,
      summary: "宿曜中最具温情与贵人助力的组合，彼此滋养、相处舒适，利于长久婚姻与事业合伙。",
      advice: "珍惜细水长流的默契，重要决策多听对方直觉往往能避坑。",
    };
  }
  if (mod9 === 2 || mod9 === 7) {
    return {
      type: mod9 === 7 ? "友衰关系（甲为衰、乙为友）" : "友衰关系（甲为友、乙为衰）",
      distance: distLabel,
      score: 82,
      summary: "志趣相投、无话不谈的灵魂玩伴组合，精神契合度高，容易因共同兴趣走近。",
      advice: "重感情轻算计，但涉及财务与现实分工时需提前定好规则，防因琐事生隙。",
    };
  }
  if (mod9 === 3 || mod9 === 6) {
    return {
      type: mod9 === 3 ? "安坏关系（甲为坏、乙为安）" : "安坏关系（甲为安、乙为坏）",
      distance: distLabel,
      score: 74,
      summary: "吸引力极强、张力十足的宿命组合，一方主导牵引，一方包容承接，爱恨分明。",
      advice: "核心课题是边界感与控制欲，少用情绪试探，多用正向肯定化解摩擦。",
    };
  }
  // mod9 === 4 || mod9 === 5
  return {
    type: mod9 === 4 ? "危成关系（甲为成、乙为危）" : "危成关系（甲为危、乙为成）",
    distance: distLabel,
    score: 86,
    summary: "兼具现实助力与财富格局的搭档组合，彼此在事业、资源或眼界上高度互补。",
    advice: "共同目标感越强关系越稳固，适合一起创业、理财或规划长远蓝图。",
  };
}

export function calculateXiuyaoHehunOffline(params: {
  profileA: BirthProfile;
  profileB: BirthProfile;
  question: string;
}): EngineResult {
  const a = getNatalMansion(params.profileA);
  const b = getNatalMansion(params.profileB);
  const rel = evaluateXiuyaoRelation(a.index, b.index);
  const traitA = MANSION_TRAITS[a.mansion] || { group: "二十七宿", trait: "沉稳温和" };
  const traitB = MANSION_TRAITS[b.mansion] || { group: "二十七宿", trait: "沉稳温和" };

  const contextJson: Record<string, unknown> = {
    system: "二十八宿宿曜合婚",
    question: params.question,
    person_a: {
      name: params.profileA.name,
      solar_date: params.profileA.solar_date,
      lunar_date: a.lunarLabel,
      mansion: `${a.mansion}宿`,
      group: traitA.group,
      trait: traitA.trait,
    },
    person_b: {
      name: params.profileB.name,
      solar_date: params.profileB.solar_date,
      lunar_date: b.lunarLabel,
      mansion: `${b.mansion}宿`,
      group: traitB.group,
      trait: traitB.trait,
    },
    relation: {
      type: rel.type,
      distance: rel.distance,
      score: rel.score,
      summary: rel.summary,
      advice: rel.advice,
    },
  };

  const offlineMarkdown = [
    "### 二十八宿 · 宿曜合婚离线推演",
    `- **甲方**：${params.profileA.name}（农历${a.lunarLabel}） → **${a.mansion}宿**（${traitA.group} · ${traitA.trait}）`,
    `- **乙方**：${params.profileB.name}（农历${b.lunarLabel}） → **${b.mansion}宿**（${traitB.group} · ${traitB.trait}）`,
    `- **宿曜关系**：**${rel.type}**（${rel.distance} · 契合指数 **${rel.score} / 100**）`,
    "",
    `> **关系总断**：${rel.summary}`,
    `> **相处锦囊**：${rel.advice}`,
    "",
    "> 提示：以上为本地离线宿曜推演，可点击上方「AI 深度解读」剖析双方在感情、合作与流年互动中的具体磨合点。",
  ].join("\n");

  return { contextJson, offlineMarkdown };
}
