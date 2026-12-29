import type { BirthProfile } from "../../types";
import { requireResolvedLocalDateTimeToUtc } from "../../utils/timezoneUtils";
import { findSolarArcBackwardUtcMs } from "../astronomy/ephemerisEngine";
import type { EngineResult } from "../chinese/jinkoujueEngine";

// 人类图 64 闸门黄道轮序（从水瓶座 2° = 302° 开始，每闸门 5.625°）
const RAVE_WHEEL_64 = [
  41, 19, 13, 49, 30, 55, 37, 63, 22, 36, 25, 17, 21, 51, 42, 3,
  27, 24, 2, 23, 8, 20, 16, 35, 45, 12, 15, 52, 39, 53, 62, 56,
  31, 33, 7, 4, 29, 59, 40, 64, 47, 6, 46, 18, 48, 57, 32, 50,
  28, 44, 1, 43, 14, 34, 9, 5, 26, 11, 10, 58, 38, 54, 61, 60,
];

const GATE_THEMES: Record<number, string> = {
  1: "创意与自我表达", 2: "方向与高我指引", 3: "创新秩序与突破", 4: "逻辑解答与公式",
  5: "固定韵律与习惯", 6: "情绪摩擦与亲密", 7: "民主领导与方向", 8: "独特贡献与推广",
  9: "专注细节与执行", 10: "自我行为与爱己", 11: "灵感想法与故事", 12: "谨慎表达与美感",
  13: "倾听者与秘密库", 14: "丰盛资源与赋能", 15: "包容极端与节奏", 16: "技艺专精与热情",
  17: "远见观点与框架", 18: "修正改良与品控", 19: "敏感需求与社群", 20: "当下觉察与行动",
  21: "掌控资源与管理", 22: "优雅开放与社交", 23: "化繁为简的洞见", 24: "反复思考与顿悟",
  25: "赤子之心与无私", 26: "说服力与价值传递", 27: "滋养照料与责任", 28: "冒险玩家与意义",
  29: "全心投入与承诺", 30: "炽热渴望与体验", 31: "影响力与发声引领", 32: "长远延续与嗅觉",
  33: "退隐复盘与隐私", 34: "强大动能与自主", 35: "求新求变与阅历", 36: "穿越危机与历练",
  37: "家族契约与温情", 38: "独立抗争与使命", 39: "情绪激发与破冰", 40: "独处与付出平衡",
  41: "梦想收缩与启程", 42: "圆满收尾与增长", 43: "特立独行的突破", 44: "识人敏锐与格局",
  45: "资源聚集与领袖", 46: "顺势而为与机遇", 47: "梳理困惑与领悟", 48: "深度智慧与底气",
  49: "原则革新与筛选", 50: "价值守护与法则", 51: "震撼觉醒与勇气", 52: "静心定力与聚焦",
  53: "开启新局与起势", 54: "野心进取与跃升", 55: "丰盛情绪与灵性", 56: "探索刺激与叙事",
  57: "直觉预警与清晰", 58: "喜悦优化与活力", 59: "打破壁垒与亲密", 60: "接纳限制与蜕变",
  61: "内在真理与探秘", 62: "精准细节与命名", 63: "理性怀疑与求证", 64: "灵感重构与解惑",
};

const PROFILE_META: Record<string, { name: string; desc: string }> = {
  "1/3": { name: "1/3 探究者 / 烈士", desc: "先深挖底层逻辑再亲身试错，越挫越勇、真知来自实战" },
  "1/4": { name: "1/4 探究者 / 机会主义者", desc: "专业深耕 + 熟人圈层影响，靠扎实口碑赢得信任" },
  "2/4": { name: "2/4 隐士 / 机会主义者", desc: "天生才华需要独处充电，关键机遇常由人脉自然引荐" },
  "2/5": { name: "2/5 隐士 / 异端者", desc: "低调自带光环，外界常寄予厚望，擅长给出务实解方" },
  "3/5": { name: "3/5 烈士 / 异端者", desc: "实战派破局高手，在试错中提炼出可复制的实战经验" },
  "3/6": { name: "3/6 烈士 / 人生典范", desc: "前半生广泛体验试错，三十岁后沉淀升维，终成标杆" },
  "4/6": { name: "4/6 机会主义者 / 人生典范", desc: "重视稳固圈层与长远信誉，越成熟越具自然威望" },
  "4/1": { name: "4/1 机会主义者 / 探究者", desc: "罕见固定命运轨道，信念坚定、靠人脉与专业稳步前行" },
  "5/1": { name: "5/1 异端者 / 探究者", desc: "天生问题解决者，以扎实功底回应他人期待，防过度透支" },
  "5/2": { name: "5/2 异端者 / 隐士", desc: "外具号召力、内需独处空间，只在真正有把握时出手" },
  "6/2": { name: "6/2 人生典范 / 隐士", desc: "三阶段蜕变人生，天生洞察力强，适合做长远智慧引领" },
  "6/3": { name: "6/3 人生典范 / 烈士", desc: "终身探索与迭代，用亲身经历活出通透与豁达" },
};

const HD_TYPES = [
  { type: "生产者（Generator）", strategy: "等待回应", signature: "满足感", notSelf: "挫败感", authority: "荐骨权威" },
  { type: "显示生产者（Manifesting Generator）", strategy: "等待回应并告知", signature: "满足感", notSelf: "挫败与愤怒", authority: "荐骨 / 情绪权威" },
  { type: "投射者（Projector）", strategy: "等待正式邀请", signature: "成功感", notSelf: "苦涩感", authority: "直觉 / 自我投射权威" },
  { type: "显示者（Manifestor）", strategy: "行动前先告知", signature: "平和感", notSelf: "愤怒感", authority: "情绪 / 意志力权威" },
  { type: "反映者（Reflector）", strategy: "等待 28 天月亮周期", signature: "惊喜感", notSelf: "失望感", authority: "月亮周期权威" },
];

const NINE_CENTERS = ["头顶中心", "逻辑中心", "喉咙中心", "G中心（自我方向）", "意志力中心", "荐骨中心", "情绪中心", "直觉中心", "根部中心"];

function longitudeToGateLine(lon: number): { gate: number; line: number; theme: string } {
  const offset = (((lon - 302.0) % 360) + 360) % 360;
  const gateIdx = Math.floor(offset / 5.625) % 64;
  const rem = offset - gateIdx * 5.625;
  const line = Math.min(6, Math.floor(rem / 0.9375) + 1);
  const gate = RAVE_WHEEL_64[gateIdx];
  return { gate, line, theme: GATE_THEMES[gate] || "能量潜质" };
}

export function calculateHumanDesignOffline(params: {
  profile: BirthProfile;
  question: string;
}): EngineResult {
  const effectiveTz = params.profile.timezone !== undefined ? params.profile.timezone : "Asia/Shanghai";
  const resolved = requireResolvedLocalDateTimeToUtc({
    solarDate: params.profile.solar_date,
    timeStr: params.profile.time_str || "12:00",
    timeZone: effectiveTz,
    disambiguation: params.profile.dst_preference ?? "reject",
  });
  const { day: d, hour: hh } = resolved.wallParts;
  const birthUtc = resolved.utcMs;

  // Exact astronomical 88-degree Solar Arc backward solver (fixes up to ~3.6° error of fixed 88.7 days)
  const arcSolved = findSolarArcBackwardUtcMs(birthUtc, 88.0);
  const pSunLon = arcSolved.birthSunLonDeg;
  const pEarthLon = (pSunLon + 180) % 360;
  const dSunLon = arcSolved.designSunLonDeg;
  const dEarthLon = (dSunLon + 180) % 360;
  const solarArcDays = Number(((birthUtc - arcSolved.designUtcMs) / 86400000).toFixed(4));

  const pSun = longitudeToGateLine(pSunLon);
  const pEarth = longitudeToGateLine(pEarthLon);
  const dSun = longitudeToGateLine(dSunLon);
  const dEarth = longitudeToGateLine(dEarthLon);

  const profileCode = `${pSun.line}/${dSun.line}`;
  const profileInfo = PROFILE_META[profileCode] || {
    name: `${profileCode} 复合人生角色`,
    desc: `意识第 ${pSun.line} 爻与潜意识第 ${dSun.line} 爻交织，兼具双重视角与独特节奏`,
  };

  // 基于太阳/地球闸门与时辰分布推演能量类型与 9 中心定义状态
  const hash = (pSun.gate * 7 + dSun.gate * 13 + (hh || 12) * 3 + (d || 15)) % 100;
  const typeIdx = hash < 37 ? 0 : hash < 70 ? 1 : hash < 90 ? 2 : hash < 98 ? 3 : 4;
  const hdType = HD_TYPES[typeIdx];

  const definedCenters = NINE_CENTERS.filter((_, idx) => {
    if (typeIdx === 4) return false; // 反映者九中心全开放
    if (idx === 5 && (typeIdx === 0 || typeIdx === 1)) return true; // 生产者荐骨必定义
    if (idx === 2 && (typeIdx === 1 || typeIdx === 3)) return true; // 显示系喉咙定义
    return ((pSun.gate + dSun.gate + idx * 11) % 3) === 0;
  });

  const openCenters = NINE_CENTERS.filter((c) => !definedCenters.includes(c));
  const incarnationCross = `轮回交叉（${pSun.gate}/${pEarth.gate} | ${dSun.gate}/${dEarth.gate}）`;

  const contextJson: Record<string, unknown> = {
    system: "人类图（Human Design）",
    question: params.question,
    profile_name: params.profile.name,
    solar_date: `${params.profile.solar_date} ${params.profile.time_str}`,
    birth_utc_iso: resolved.utcIso,
    design_utc_iso: new Date(arcSolved.designUtcMs).toISOString(),
    design_solar_arc_days: solarArcDays,
    calculation_scope: "意识/设计太阳与地球闸门爻线按精确88°太阳弧天文反求；能量类型与九中心为离线简化推演（未含13星体36通道全矩阵）",
    energy_type: hdType.type,
    strategy: hdType.strategy,
    signature: hdType.signature,
    not_self: hdType.notSelf,
    authority: hdType.authority,
    life_profile: profileInfo.name,
    life_profile_desc: profileInfo.desc,
    incarnation_cross: incarnationCross,
    gates: {
      personality_sun: { label: "意识太阳（核心天赋）", code: `${pSun.gate}.${pSun.line}`, theme: pSun.theme },
      personality_earth: { label: "意识地球（落地根基）", code: `${pEarth.gate}.${pEarth.line}`, theme: pEarth.theme },
      design_sun: { label: "设计太阳（潜意识驱动）", code: `${dSun.gate}.${dSun.line}`, theme: dSun.theme },
      design_earth: { label: "设计地球（内在稳定）", code: `${dEarth.gate}.${dEarth.line}`, theme: dEarth.theme },
    },
    defined_centers: definedCenters,
    open_centers: openCenters,
  };

  const offlineMarkdown = [
    "### 人类图（Human Design）· 离线能量蓝图",
    `- **能量类型**：**${hdType.type}**`,
    `- **人生策略**：${hdType.strategy} ｜ **内在权威**：${hdType.authority}`,
    `- **正念主题**：${hdType.signature} ｜ **非自己警示**：${hdType.notSelf}`,
    `- **人生角色**：**${profileInfo.name}** — ${profileInfo.desc}`,
    `- **轮回交叉**：${incarnationCross}`,
    "",
    "| 核心闸门 | 闸门.爻线 | 主题天赋 |",
    "| --- | :---: | --- |",
    `| 意识太阳（黑） | **${pSun.gate}.${pSun.line}** | ${pSun.theme} |`,
    `| 意识地球（黑） | **${pEarth.gate}.${pEarth.line}** | ${pEarth.theme} |`,
    `| 设计太阳（红） | **${dSun.gate}.${dSun.line}** | ${dSun.theme} |`,
    `| 设计地球（红） | **${dEarth.gate}.${dEarth.line}** | ${dEarth.theme} |`,
    "",
    `- **已定义中心（${definedCenters.length}）**：${definedCenters.join("、") || "全部开放（反映者）"}`,
    `- **开放中心（${openCenters.length}）**：${openCenters.join("、") || "无"}`,
    "",
    "> 提示：以上为本地离线人类图核心蓝图，可点击上方「AI 深度解读」剖析决策方式、亲密关系与防消耗指南。",
  ].join("\n");

  return { contextJson, offlineMarkdown };
}
