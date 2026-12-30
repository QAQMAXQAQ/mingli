import {
  getFullBookProvenanceInfo,
  resolveChartGender,
  searchDualCitations,
  type ClassicEntry,
  type FullBookExcerpt,
  type KnowledgeEntry,
  type ProjectRuleNote,
} from "./knowledgeIndex";
import type { ClassicJumpTarget } from "./chartClassicLinker";
import type { PromptAttachedItem } from "../types";

export const S6_C1_PILOT_SKILL_IDS = [
  "bazi",
  "ziwei",
  "liuyao-divination",
  "qimen-forecast",
  "western-astro",
  "tarot",
] as const;

export type S6C1PilotSkillId = (typeof S6_C1_PILOT_SKILL_IDS)[number];

const PILOT_SET = new Set<string>(S6_C1_PILOT_SKILL_IDS);

export function isS6C1PilotSkill(skillId: string): skillId is S6C1PilotSkillId {
  return PILOT_SET.has(skillId);
}

export type PilotQuestionIntent =
  | "career"
  | "wealth"
  | "relationship"
  | "health"
  | "timing_event"
  | "general";

export interface PilotActualBasisField {
  fieldPath: string;
  label: string;
  value: string;
}

export interface PilotGlossaryTerm {
  term: string;
  plainMeaning: string;
}

export interface GuidedPilotFocus {
  id: string;
  skillId: S6C1PilotSkillId;
  category: string;
  label: string;
  vernacularTitle: string;
  vernacularSummary: string;
  priority: number;
  questionIntent: PilotQuestionIntent;
  questionRelevanceNote?: string;
  actualBasis: PilotActualBasisField[];
  glossaryTerms: PilotGlossaryTerm[];
  searchTerms: string[];
  hasLocalVerbatimBooks: boolean;
  provenanceBoundaryNote: string;
  attachPayload: PromptAttachedItem;
}

export interface GuidedPilotFocusDetail {
  focus: GuidedPilotFocus;
  matched: boolean;
  hasVerbatimOriginal: boolean;
  hasCompiledDigest: boolean;
  fullBookExcerpts: FullBookExcerpt[];
  verifiedOriginals: ClassicEntry[];
  compiledDigests: ClassicEntry[];
  skillQuotes: KnowledgeEntry[];
  projectRules: ProjectRuleNote[];
  noMatchNotice?: string;
  jumpTarget?: ClassicJumpTarget;
}

export interface GuidedPilotOverview {
  skillId: S6C1PilotSkillId;
  questionIntent: PilotQuestionIntent;
  questionIntentLabel: string;
  focuses: GuidedPilotFocus[];
  emptyChartNotice?: string;
  provenanceScopeNote: string;
}

/**
 * 离线白话术语词典（覆盖六试点核心术语，面向零基础用户，不依赖网络或外部 AI）
 */
export const PILOT_VERNACULAR_GLOSSARY: Record<string, string> = {
  // 八字
  日主: "出生日的天干，代表你本人的核心底色与承受力，其余七字都围绕它看生克关系。",
  月令: "出生月份的地支，代表你出生时的季节气候与外部大环境，决定五行冷暖旺衰。",
  正官: "代表规则、秩序、职务与责任感，通常关联稳定职场发展、管理规范与口碑。",
  七杀: "代表压力、挑战、果断行动力与竞争危机，化解得当可化为魄力与突破力。",
  正财: "代表可预期的劳动所得、稳健资产与务实经营；传统男命盘中也常用来观察配偶星。",
  偏财: "代表机会财、流动性收入、资源整合与人脉周转，波动幅度往往高于正财。",
  正印: "代表保护、学习吸收、贵人扶持、资质与思考沉淀，偏向温和滋养。",
  偏印: "代表独立思考、非传统洞察、冷门专长，但也容易思虑过多或行事疏离。",
  食神: "代表温和表达、专业手艺、持续输出与生活享受，偏向细水长流。",
  伤官: "代表锋芒、创意突破、口才表达与不喜束缚，容易挑战旧规则。",
  比肩: "代表同类助力、自我主见与同行竞争，既是伙伴也可能分摊资源。",
  劫财: "代表快速行动力、社交破局，但也伴随支出放大或资源争夺风险。",
  地支六冲: "两个相冲的地支同时出现在盘中，代表相关宫位气机容易变动、拉扯或触发转折。",
  地支六合: "两个地支相合，代表资源牵绊、合作凝聚或情绪粘连，需看合化后是否利于全局。",
  天干五合: "两个天干相合，代表外在人际合作、意向牵引或角色绑定。",
  大运: "每十年左右切换一次的阶段环境周期，需具备完整年份区间才可对照趋势。",
  // 紫微斗数
  命宫: "紫微十二宫的核心坐标，反映先天性格底色、行事习惯与面对外界的基本姿态。",
  命无正曜: "命宫里没有十四主星，传统上须借对面迁移宫主星参看，通常适应力较强但更受环境影响。",
  官禄宫: "专门观察工作模式、职业定位、事业舞台与做事风格的核心宫位。",
  财帛宫: "专门观察赚钱方式、资金流转习惯与风险偏好的核心宫位。",
  夫妻宫: "专门观察亲密关系相处模式、择偶偏好与互动张力的核心宫位。",
  疾厄宫: "观察身心负荷、压力出口与体质倾向的宫位，不能替代医学诊断。",
  生年四化: "出生年干引动的化禄、化权、化科、化忌四股能量，标出全盘最容易起起伏伏的焦点星曜。",
  化禄: "代表顺畅、资源、机缘与自我满足，往往是较容易打开局面的入口。",
  化权: "代表主导权、执行力、掌控欲与专业权威，但也容易显得强势。",
  化科: "代表名声、条理、学习力、贵人协调与缓冲保护。",
  化忌: "代表执着、卡点、反复操心或必须补课的短板，往往是最需要务实面对之处。",
  三方四正: "以某一宫位为中心，联动对面迁移/对宫及左右三合宫位，用来看整体配合而非孤立断事。",
  五行局: "决定紫微星落宫与起大限岁数的基础盘面参数。",
  // 六爻
  本卦: "本次起卦得到的初始卦象，反映事情当下所处的基本局面与现状。",
  变卦: "由动爻阴阳变化后形成的新卦，提示事情后续演变的趋势落点。",
  动爻: "起卦中发生阴阳转化的关键爻位，是整个卦里最活跃的触发点与变数所在。",
  静卦: "本次六爻均无动爻，说明当前局势相对稳定，重点看世应旺衰与月日生克。",
  世爻: "代表问卦人自己、己方立场或当下最直接的处境。",
  应爻: "代表对方、目标对象、合作方或外部环境条件。",
  用神: "根据你所问的具体事情选定的核心观察对象（如问工作看官鬼/父母，问求财看妻财）。",
  官鬼: "六爻中常用于观察工作、职位、面试考核、规则约束或压力源。",
  妻财: "六爻中常用于观察收入、报酬、预算、交易成败或传统男问感情对象。",
  父母: "六爻中常用于观察合同、文书、录用通知、考试成绩、长辈或房产载体。",
  子孙: "六爻中常用于观察创意、客户源、解忧缓冲，但会克制官鬼（求职时需辨清利弊）。",
  兄弟: "六爻中常用于观察同行竞争、同事协作或资金分流阻力。",
  旬空: "当日起卦干支对应的空亡地支，主对应事项暂时落空、延迟或待出空填实后再显象。",
  月建日辰: "起卦当月与当日的干支，是六爻衡量全卦旺相休囚、冲合与应期远近的总纲。",
  青龙: "六神之一，主吉庆、顺遂、喜悦、新机遇或正向推动。",
  朱雀: "六神之一，主口舌、消息、文书沟通、面试表达或情绪言辞。",
  勾陈: "六神之一，主牵绊、缓慢、旧事延续、不动产或团队固守。",
  螣蛇: "六神之一，主反复、顾虑、虚惊、信息模糊或心理纠结。",
  白虎: "六神之一，主果断、压力、紧急推进、竞争冲突或刚性约束。",
  玄武: "六神之一，主隐情、不确定、私下沟通、信息不透明或防失误。",
  // 奇门遁甲
  阴阳遁: "根据冬至/夏至精确交节确定的排局大方向，决定三奇六仪顺布还是逆布。",
  值符: "奇门八神之首，代表主事核心、大局势头、主导资源或权威方。",
  开门: "奇门八门之一，主开启、求职、开业、公开推进与事业机会。",
  休门: "主休养、调和、人际沟通与贵人缓冲，适合稳中求进。",
  生门: "主生发、利润、资金增长与项目落地，是求财与经营的核心参考门。",
  伤门: "主行动冲击、竞争博弈或磨损耗费，推进时需防范冲突与硬碰硬。",
  杜门: "主闭塞、保密、技术深耕或暂时受阻，不利高调扩张。",
  景门: "主信息、文案、展示、面试表现与外在名声，也提示情绪偏急。",
  死门: "主停滞、收束或需要彻底换思路，不宜勉强硬推旧方案。",
  惊门: "主口舌、顾虑、突发变数或心理焦虑，需先核实信息再做决定。",
  六合: "奇门八神之一，主合作、谈判、契约与感情联络。",
  天芮: "奇门九星之一，常用来观察问题病灶、短板隐患或需要检修的环节。",
  // 西方占星
  太阳: "代表核心自我认同、长期目标感与主要精力投放方向（回归黄道实算）。",
  月亮: "代表内在情绪需求、安全感来源与日常直觉反应。",
  上升: "出生时刻东方地平线所落星座，代表外在第一印象与面对陌生环境时的启动方式。",
  水星: "代表思考方式、信息处理、口头书面沟通与面试谈判风格。",
  金星: "代表审美偏好、亲密关系互动方式、人际吸引与价值感。",
  火星: "代表行动力、推进节奏、竞争斗志与冲突处理方式。",
  木星: "代表扩张机会、学习视野、信心来源与容易放大之处。",
  土星: "代表现实责任、长期积累、压力考验与必须稳扎稳打的课题。",
  合相: "两颗行星黄经接近（约 0°），能量高度融合放大，是盘中最集中的驱动力之一。",
  冲相: "两颗行星相对（约 180°），代表内外或人我之间的拉扯，需要寻找平衡点。",
  刑相: "两颗行星呈约 90° 夹角，代表张力与摩擦，常推动你在压力中做出调整。",
  拱相: "两颗行星呈约 120° 夹角，代表能量顺畅流动、较容易自然发挥的天赋通道。",
  六合相: "两颗行星呈约 60° 夹角，代表潜在协作机会，主动行动后容易见效。",
  // 塔罗
  大阿卡纳: "22 张主牌，通常指向阶段性的重要主题、核心心态或关键转折点。",
  小阿卡纳: "56 张副牌，分为权杖、圣杯、宝剑、星币四组，聚焦日常具体事件与行动细节。",
  正位: "牌面正向呈现，通常表示该牌主题能量以较直接、顺畅的方式展现。",
  逆位: "牌面倒置呈现，并非绝对凶兆，常提示能量内收、延迟、过度或存在卡点待疏通。",
  权杖: "对应火元素，关联行动力、热情、项目推进与自我表达。",
  圣杯: "对应水元素，关联情感体验、人际共鸣、直觉与关系氛围。",
  宝剑: "对应风元素，关联理性判断、沟通分歧、思虑焦虑与决断取舍。",
  星币: "对应土元素，关联现实回报、财务预算、工作落地与长期积累。",
};

const INTENT_LABELS: Record<PilotQuestionIntent, string> = {
  career: "事业 / 职场 / 面试",
  wealth: "财运 / 收入 / 资金",
  relationship: "感情 / 婚姻 / 人际关系",
  health: "身心状态 / 健康节律",
  timing_event: "近期具体事件 / 节点推进",
  general: "综合盘面重点",
};

export function detectPilotQuestionIntent(question?: string): PilotQuestionIntent {
  const q = (question || "").trim();
  if (!q) return "general";
  if (/婚|感情|恋爱|伴侣|桃花|配偶|夫妻|分手|复合|对象|暧昧|关系/.test(q)) return "relationship";
  if (/财|收入|投资|赚钱|理财|副业|薪资|报价|回款|资金|发财|求财/.test(q)) return "wealth";
  if (/工作|面试|跳槽|事业|职场|升职|求职|创业|仕途|晋升|项目|岗位|offer|竞标|合作|谈判/i.test(q)) {
    return "career";
  }
  if (/健康|身体|睡眠|精力|焦虑|疲劳|疾病/.test(q)) return "health";
  if (/下周|明天|近期|这次|能否|会不会|签约|出行|结果|进展/.test(q)) return "timing_event";
  return "general";
}

function buildGlossaryTerms(keys: string[]): PilotGlossaryTerm[] {
  const seen = new Set<string>();
  const out: PilotGlossaryTerm[] = [];
  for (const k of keys) {
    const clean = k.trim();
    if (!clean || seen.has(clean)) continue;
    const meaning = PILOT_VERNACULAR_GLOSSARY[clean];
    if (meaning) {
      seen.add(clean);
      out.push({ term: clean, plainMeaning: meaning });
    }
  }
  return out;
}

const STEM_WX: Record<string, string> = {
  甲: "木", 乙: "木", 丙: "火", 丁: "火", 戊: "土",
  己: "土", 庚: "金", 辛: "金", 壬: "水", 癸: "水",
};

const VALID_STEMS = new Set(["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"]);
const VALID_BRANCHES = new Set(["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"]);
const VALID_TEN_GODS = new Set([
  "正官", "七杀", "正财", "偏财", "正印", "偏印", "食神", "伤官", "比肩", "劫财",
]);
const VALID_ZIWEI_MUTAGENS = new Set(["化禄", "化权", "化科", "化忌"]);
const VALID_ZIWEI_WUXING_JU = new Set(["水二局", "木三局", "金四局", "土五局", "火六局"]);
const VALID_ZIWEI_MAJOR_STARS = new Set([
  "紫微", "天机", "太阳", "武曲", "天同", "廉贞", "天府",
  "太阴", "贪狼", "巨门", "天相", "天梁", "七杀", "破军",
]);
const VALID_LIUSHEN = new Set(["青龙", "朱雀", "勾陈", "螣蛇", "白虎", "玄武"]);
const VALID_LIUQIN = new Set(["官鬼", "妻财", "父母", "子孙", "兄弟"]);
const VALID_LIUYAO_POS_NAMES = new Set(["初爻", "二爻", "三爻", "四爻", "五爻", "上爻"]);
const VALID_QIMEN_MEN = new Set(["开门", "休门", "生门", "伤门", "杜门", "景门", "死门", "惊门"]);
const VALID_QIMEN_XING_PREFIXES = ["天蓬", "天任", "天冲", "天辅", "天英", "天芮", "天柱", "天心", "天禽"];
const VALID_QIMEN_SHEN = new Set(["值符", "螣蛇", "腾蛇", "太阴", "六合", "白虎", "玄武", "九地", "九天"]);
const VALID_JIEQI = new Set([
  "立春", "雨水", "惊蛰", "春分", "清明", "谷雨",
  "立夏", "小满", "芒种", "夏至", "小暑", "大暑",
  "立秋", "处暑", "白露", "秋分", "寒露", "霜降",
  "立冬", "小雪", "大雪", "冬至", "小寒", "大寒",
]);
const VALID_ZODIAC_SIGNS = new Set([
  "白羊座", "金牛座", "双子座", "巨蟹座", "狮子座", "处女座",
  "天秤座", "天蝎座", "射手座", "摩羯座", "水瓶座", "双鱼座",
  "白羊", "金牛", "双子", "巨蟹", "狮子", "处女",
  "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼",
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
]);
const VALID_ASTRO_ASPECTS = [
  "合相", "冲相", "刑相", "拱相", "六合", "半刑", "梅花",
  "Conjunction", "Opposition", "Square", "Trine", "Sextile",
];
const VALID_TAROT_SUITS = ["权杖", "圣杯", "宝剑", "星币"] as const;
const VALID_TAROT_ORIENTATIONS = new Set(["正位", "逆位"]);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function nonEmptyString(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function nonEmptyScalar(v: unknown): string {
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}

function isValidGanZhi(s: string): boolean {
  return s.length === 2 && VALID_STEMS.has(s[0]) && VALID_BRANCHES.has(s[1]);
}

function isValidBaziRelation(s: string): boolean {
  return /[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥]/.test(s) && /[冲合刑害破穿]/.test(s);
}

function isValidQimenDun(s: string): boolean {
  return /^[阴阳]遁[一二三四五六七八九1-9]局?$/.test(s);
}

function isValidQimenXing(s: string): boolean {
  return VALID_QIMEN_XING_PREFIXES.some((p) => s === p || s === `${p}星`);
}

function isValidAstroAspect(s: string): boolean {
  return VALID_ASTRO_ASPECTS.some((a) => s === a || s.startsWith(`${a}（`) || s.startsWith(`${a}(`));
}

function parseValidHouse(v: unknown): number | null {
  if (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 12) return v;
  return null;
}

function parseFiniteDegree(pl: Record<string, unknown>): number | null {
  const rawDeg =
    typeof pl.degree_in_sign === "number"
      ? pl.degree_in_sign
      : typeof pl.degree === "number"
      ? pl.degree
      : null;
  if (rawDeg !== null && Number.isFinite(rawDeg) && rawDeg >= 0 && rawDeg < 30) {
    return rawDeg;
  }
  const rawLon =
    typeof pl.longitude === "number"
      ? pl.longitude
      : typeof pl.lon === "number"
      ? pl.lon
      : null;
  if (rawLon !== null && Number.isFinite(rawLon) && rawLon >= 0 && rawLon <= 360) {
    return ((rawLon % 30) + 30) % 30;
  }
  return null;
}

function parseValidLiuyaoMoving(item: unknown): { num: number | null; label: string } | null {
  if (typeof item === "number" && Number.isInteger(item) && item >= 1 && item <= 6) {
    return { num: item, label: `第${item}爻` };
  }
  if (typeof item === "string") {
    const s = item.trim();
    if (!s) return null;
    if (/^[1-6]$/.test(s)) {
      const n = Number(s);
      return { num: n, label: `第${n}爻` };
    }
    if (VALID_LIUYAO_POS_NAMES.has(s)) {
      const idx = ["初爻", "二爻", "三爻", "四爻", "五爻", "上爻"].indexOf(s) + 1;
      return { num: idx, label: s };
    }
    const m = /^第([1-6])爻$/.exec(s);
    if (m) {
      return { num: Number(m[1]), label: s };
    }
  }
  return null;
}

function parseValidXunkong(v: unknown): string {
  const s = nonEmptyString(v);
  if (!s) return "";
  const branches = Array.from(s).filter((ch) => VALID_BRANCHES.has(ch));
  if (branches.length >= 2 && s.replace(/[子丑寅卯辰巳午未申酉戌亥、，,\s]/g, "") === "") {
    return s;
  }
  return "";
}

function makeFocus(
  params: Omit<GuidedPilotFocus, "attachPayload">
): GuidedPilotFocus {
  const basisBrief = params.actualBasis.map((b) => `${b.label}=${b.value}`).join("；");
  return {
    ...params,
    attachPayload: {
      id: `pilot_focus_${params.id}`,
      kind: "chart_factor",
      label: `[${params.category}] ${params.label}`,
      detail: `${params.vernacularSummary}${basisBrief ? `（盘面依据：${basisBrief}）` : ""}`,
      moduleId: params.skillId,
    },
  };
}

function extractBaziPilotFocuses(ctx: any, question: string, intent: PilotQuestionIntent): GuidedPilotFocus[] {
  const bazi = ctx?.bazi;
  if (!isPlainObject(bazi)) return [];
  const pillars: Record<string, any> = isPlainObject(bazi.pillars) ? bazi.pillars : {};
  const dayPillar = isPlainObject(pillars.day) ? pillars.day : null;
  const monthPillarObj = isPlainObject(pillars.month) ? pillars.month : null;

  const rawDm = nonEmptyString(bazi.day_master) || (dayPillar ? nonEmptyString(dayPillar.gan) : "");
  const dm = VALID_STEMS.has(rawDm) ? rawDm : "";
  const dmWx = STEM_WX[dm] || "";
  const dmFull = dm && dmWx ? `${dm}${dmWx}` : dm;

  const rawMonthZhi = monthPillarObj ? nonEmptyString(monthPillarObj.zhi) : "";
  const monthZhi = VALID_BRANCHES.has(rawMonthZhi) ? rawMonthZhi : "";
  const rawMonthGz = monthPillarObj ? nonEmptyString(monthPillarObj.gan_zhi) : "";
  const monthGz = isValidGanZhi(rawMonthGz) ? rawMonthGz : "";
  const rawDayGz = dayPillar ? nonEmptyString(dayPillar.gan_zhi) : "";
  const dayGz = isValidGanZhi(rawDayGz) ? rawDayGz : "";
  const gender = resolveChartGender(ctx);

  const out: GuidedPilotFocus[] = [];

  // 1. 核心：日主与月令
  if (dm && monthZhi) {
    out.push(
      makeFocus({
        id: `bazi_dm_month_${dm}_${monthZhi}`,
        skillId: "bazi",
        category: "核心底色",
        label: `日主${dmFull} · 生于${monthZhi}月`,
        vernacularTitle: "你的核心属性与出生季节环境",
        vernacularSummary: `你的日主是${dmFull}，出生在${monthZhi}月${monthGz ? `（月柱 ${monthGz}）` : ""}。八字先看“你本人的属性（日主）”在“当时季节气候（月令）”里是偏旺、偏弱还是需要冷暖调和。`,
        priority: 95,
        questionIntent: intent,
        questionRelevanceNote:
          intent === "health" ? "你关注身心状态，日主与月令寒暖平衡是首要观察点。" : undefined,
        actualBasis: [
          { fieldPath: "bazi.day_master", label: "日主", value: dmFull },
          {
            fieldPath: monthGz ? "bazi.pillars.month.gan_zhi" : "bazi.pillars.month.zhi",
            label: monthGz ? "月柱" : "月令地支",
            value: monthGz || monthZhi,
          },
          ...(gender !== "unknown"
            ? [{ fieldPath: "bazi.pillars.day.shi_shen_gan", label: "命造性别", value: gender === "male" ? "男命（元男）" : "女命（元女）" }]
            : []),
        ],
        glossaryTerms: buildGlossaryTerms(["日主", "月令"]),
        searchTerms: [dmFull, `${monthZhi}月`, monthGz, dm].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "本体系可对照本地《三命通会》《滴天髓辑要》《穷通宝鉴》《神峰通考》及《渊海子平》（待校整理本）。",
      })
    );
  } else if (dm) {
    out.push(
      makeFocus({
        id: `bazi_dm_${dm}`,
        skillId: "bazi",
        category: "核心底色",
        label: `日主${dmFull}`,
        vernacularTitle: "你的核心属性（日主）",
        vernacularSummary: `本盘日主为${dmFull}，代表你的核心行为底色，需配合四柱十神与根气共同衡量强弱。`,
        priority: 92,
        questionIntent: intent,
        actualBasis: [{ fieldPath: "bazi.day_master", label: "日主", value: dmFull }],
        glossaryTerms: buildGlossaryTerms(["日主"]),
        searchTerms: [dmFull, dm],
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "本体系可对照本地八字公版古籍原文与待校整理本。",
      })
    );
  }

  // 2. 透干十神（按用户所问意图动态提权；仅接收合法十神）
  const pillarDefs = [
    { key: "month", pos: "月干", weight: 2 },
    { key: "year", pos: "年干", weight: 1 },
    { key: "hour", pos: "时干", weight: 1 },
  ] as const;

  const careerGods = new Set(["正官", "七杀", "正印", "偏印", "伤官", "食神"]);
  const wealthGods = new Set(["正财", "偏财", "食神", "伤官", "劫财"]);
  const maleLoveGods = new Set(["正财", "偏财", "劫财"]);
  const femaleLoveGods = new Set(["正官", "七杀", "伤官"]);

  const seenGod = new Set<string>();
  for (const pd of pillarDefs) {
    const p = isPlainObject(pillars[pd.key]) ? pillars[pd.key] : null;
    if (!p) continue;
    const ss = nonEmptyString(p.shi_shen_gan);
    const rawGz = nonEmptyString(p.gan_zhi);
    const gz = isValidGanZhi(rawGz) ? rawGz : "";
    if (!ss || !VALID_TEN_GODS.has(ss) || seenGod.has(ss)) continue;
    seenGod.add(ss);

    let prio = 84 + pd.weight;
    let relNote: string | undefined;
    if (intent === "career" && careerGods.has(ss)) {
      prio = 104 + pd.weight;
      relNote = `你正在问事业/职场，${pd.pos}明透「${ss}」直接体现你在工作中的处事方式与职责重心。`;
    } else if (intent === "wealth" && wealthGods.has(ss)) {
      prio = 104 + pd.weight;
      relNote = `你正在问财运/收入，${pd.pos}明透「${ss}」直接关联财富获取路径与支出节奏。`;
    } else if (
      intent === "relationship" &&
      ((gender === "male" && maleLoveGods.has(ss)) ||
        (gender === "female" && femaleLoveGods.has(ss)) ||
        (gender === "unknown" && (ss === "正财" || ss === "正官")))
    ) {
      prio = 103 + pd.weight;
      relNote = `你正在问感情/婚姻，${pd.pos}明透「${ss}」在${gender === "male" ? "男命" : gender === "female" ? "女命" : "本盘"}互动结构中具有较高参考权重。`;
    }

    out.push(
      makeFocus({
        id: `bazi_shishen_${pd.key}_${ss}`,
        skillId: "bazi",
        category: "十神透干",
        label: `${pd.pos}透${ss}${gz ? `（${gz}）` : ""}`,
        vernacularTitle: `外显性格与能量倾向：${ss}`,
        vernacularSummary: `${pd.pos}透出「${ss}」（${gz || pd.pos}）。${PILOT_VERNACULAR_GLOSSARY[ss] || "十神用于描述该柱五行与日主之间的互动角色。"}`,
        priority: prio,
        questionIntent: intent,
        questionRelevanceNote: relNote,
        actualBasis: [
          { fieldPath: `bazi.pillars.${pd.key}.shi_shen_gan`, label: `${pd.pos}十神`, value: ss },
          ...(gz ? [{ fieldPath: `bazi.pillars.${pd.key}.gan_zhi`, label: `${pd.pos.slice(0, 1)}柱干支`, value: gz }] : []),
        ],
        glossaryTerms: buildGlossaryTerms([ss, "日主"]),
        searchTerms: [ss, gz, dmFull].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "按当前真实十神与所问主题同段核验本地八字典籍，严格隔离男女命。",
      })
    );
  }

  // 3. 问感情时动态补充「日柱 / 夫妻宫」真实字段
  if (intent === "relationship" && dayGz) {
    const validDayHide = Array.isArray(dayPillar?.shi_shen_zhi)
      ? dayPillar.shi_shen_zhi.map((v: unknown) => nonEmptyString(v)).filter((s: string) => VALID_TEN_GODS.has(s))
      : [];
    const dayHide = validDayHide.join("、");
    out.push(
      makeFocus({
        id: `bazi_day_palace_${dayGz}`,
        skillId: "bazi",
        category: "夫妻宫位",
        label: `日柱${dayGz}（夫妻宫）`,
        vernacularTitle: "亲密关系互动宫位（日支）",
        vernacularSummary: `日柱为「${dayGz}」，日支即传统所称“夫妻宫”，用来观察你与伴侣日常相处的底层节奏${dayHide ? `（坐下藏干十神：${dayHide}）` : ""}。`,
        priority: 106,
        questionIntent: intent,
        questionRelevanceNote: "你当前提问聚焦感情/婚姻，故将日柱夫妻宫置顶展示。",
        actualBasis: [
          { fieldPath: "bazi.pillars.day.gan_zhi", label: "日柱", value: dayGz },
          ...(dayHide ? [{ fieldPath: "bazi.pillars.day.shi_shen_zhi", label: "日支藏干十神", value: dayHide }] : []),
        ],
        glossaryTerms: buildGlossaryTerms(["日主", ...validDayHide.slice(0, 2)]),
        searchTerms: [dayGz, dmFull, ...validDayHide.slice(0, 2)].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "严格按当前命造性别检索同段婚恋典籍，不混入异性专论。",
      })
    );
  }

  // 4. 刑冲合害关系（仅在盘面存在合法干支冲合词时提取，过滤 null/空串/坏项）
  const rels: string[] = Array.isArray(bazi.relations)
    ? bazi.relations.map((r: unknown) => nonEmptyString(r)).filter((s: string) => Boolean(s) && isValidBaziRelation(s))
    : [];
  if (rels.length > 0) {
    const topRel = rels[0];
    const isClash = /冲/.test(topRel);
    const isHe = /合/.test(topRel);
    out.push(
      makeFocus({
        id: `bazi_rel_${topRel}`,
        skillId: "bazi",
        category: "宫位牵动",
        label: `盘面关系 · ${topRel}`,
        vernacularTitle: isClash ? "盘内变动与拉扯信号" : isHe ? "盘内联结与牵绊信号" : "盘内五行互动关系",
        vernacularSummary: `四柱中实际存在「${rels.slice(0, 2).join("、")}」组合，说明对应宫位与十神能量并非孤立静止，在流年大运触及时更容易产生明显变化。`,
        priority: 89,
        questionIntent: intent,
        actualBasis: [{ fieldPath: "bazi.relations", label: "刑冲合害", value: rels.slice(0, 3).join("、") }],
        glossaryTerms: buildGlossaryTerms([isClash ? "地支六冲" : isHe ? "地支六合" : "天干五合"]),
        searchTerms: [topRel, topRel.slice(0, 2), dmFull].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "仅引用与本盘实际冲合词同段匹配的古籍原文。",
      })
    );
  }

  void question;
  return out;
}

function extractZiweiPilotFocuses(ctx: any, _question: string, intent: PilotQuestionIntent): GuidedPilotFocus[] {
  const ziwei = ctx?.ziwei;
  if (!isPlainObject(ziwei)) return [];
  const rawPalaces: unknown[] = Array.isArray(ziwei.palaces) ? ziwei.palaces : [];
  const out: GuidedPilotFocus[] = [];

  /**
   * 仅当 palace.major_stars 为真实数组时才判定星曜状态：
   * - 非数组（缺失/null/坏类型）返回 null，严禁误判为“命无正曜”
   * - 显式空数组 [] 返回 { stars: [], explicitEmpty: true }
   * - 非空数组但所有项均为非法/坏项（0 个有效主星）返回 null，防止脏数据伪造空宫
   */
  const parsePalaceMajorStars = (
    pal: Record<string, unknown>
  ): { stars: string[]; explicitEmpty: boolean } | null => {
    if (!Array.isArray(pal.major_stars)) return null;
    if (pal.major_stars.length === 0) return { stars: [], explicitEmpty: true };
    const stars = pal.major_stars
      .map((s: unknown) => {
        const raw = typeof s === "string" ? s.trim() : isPlainObject(s) ? nonEmptyString(s.name) : "";
        return VALID_ZIWEI_MAJOR_STARS.has(raw) ? raw : "";
      })
      .filter(Boolean);
    if (stars.length === 0) return null;
    return { stars: Array.from(new Set(stars)), explicitEmpty: false };
  };

  // 1. 按用户提问动态定位专项宫位（官禄 / 财帛 / 夫妻 / 疾厄）
  const intentPalaceMap: Partial<Record<PilotQuestionIntent, { name: string; title: string; gloss: string }>> = {
    career: { name: "官禄宫", title: "事业与职场舞台（官禄宫）", gloss: "官禄宫" },
    wealth: { name: "财帛宫", title: "求财方式与资金习惯（财帛宫）", gloss: "财帛宫" },
    relationship: { name: "夫妻宫", title: "亲密关系互动模式（夫妻宫）", gloss: "夫妻宫" },
    health: { name: "疾厄宫", title: "身心负荷与压力节律（疾厄宫）", gloss: "疾厄宫" },
  };
  const targetSpec = intentPalaceMap[intent];
  if (targetSpec && rawPalaces.length > 0) {
    const targetEntry = rawPalaces
      .map((p, idx) => ({ p, idx }))
      .find(({ p }) => isPlainObject(p) && nonEmptyString(p.name).includes(targetSpec.name.slice(0, 2)));
    if (targetEntry && isPlainObject(targetEntry.p)) {
      const parsed = parsePalaceMajorStars(targetEntry.p);
      if (parsed) {
        const stars = parsed.stars;
        const starStr = parsed.explicitEmpty ? "无主星（借对宫参看）" : stars.join("·");
        const rawBranch = nonEmptyString(targetEntry.p.earthly_branch) || nonEmptyString(targetEntry.p.branch);
        const branch = VALID_BRANCHES.has(rawBranch) ? rawBranch : "";
        out.push(
          makeFocus({
            id: `ziwei_intent_${targetSpec.name}_${stars.join("_") || "empty"}`,
            skillId: "ziwei",
            category: "所问主宫",
            label: `${targetSpec.name} · ${starStr}`,
            vernacularTitle: targetSpec.title,
            vernacularSummary: `你当前聚焦「${INTENT_LABELS[intent]}」，本盘${targetSpec.name}${branch ? `（${branch}宫）` : ""}实坐「${starStr}」，需配合三方四正会照星曜综合判断。`,
            priority: 108,
            questionIntent: intent,
            questionRelevanceNote: `因你所问主题为「${INTENT_LABELS[intent]}」，自动置顶本盘实际${targetSpec.name}。`,
            actualBasis: [
              { fieldPath: `ziwei.palaces[${targetEntry.idx}].major_stars`, label: `${targetSpec.name}主星`, value: starStr },
              ...(branch ? [{ fieldPath: `ziwei.palaces[${targetEntry.idx}].earthly_branch`, label: "落宫地支", value: branch }] : []),
            ],
            glossaryTerms: buildGlossaryTerms([targetSpec.gloss, "三方四正", ...(parsed.explicitEmpty ? ["命无正曜"] : [])]),
            searchTerms: [...stars.slice(0, 2), targetSpec.name].filter(Boolean),
            hasLocalVerbatimBooks: true,
            provenanceBoundaryNote: "本体系可对照本地《紫微斗数全书》（部分卷目原文·缺卷四，已标缺）。",
          })
        );
      }
    }
  }

  // 2. 命宫主星（缺失 major_stars 或全脏项时不伪造“命无正曜”）
  const mingEntry = rawPalaces
    .map((p, idx) => ({ p, idx }))
    .find(({ p }) => isPlainObject(p) && (nonEmptyString(p.name) === "命宫" || p.is_ming === true));
  if (mingEntry && isPlainObject(mingEntry.p)) {
    const parsedMing = parsePalaceMajorStars(mingEntry.p);
    if (parsedMing) {
      const mingStars = parsedMing.stars;
      const starLabel = parsedMing.explicitEmpty ? "命无正曜（借迁移宫）" : mingStars.join("·");
      const mingPalaceTxt = nonEmptyString(ziwei.ming_palace);
      out.push(
        makeFocus({
          id: `ziwei_ming_${mingStars.join("_") || "empty"}`,
          skillId: "ziwei",
          category: "命宫核心",
          label: `命宫 · ${starLabel}`,
          vernacularTitle: "先天性格底色与行事风格",
          vernacularSummary: !parsedMing.explicitEmpty
            ? `你的命宫主星是「${starLabel}」，代表面对选择和压力时的第一反应与核心特质，需要联动三方四正一起看。`
            : "你的命宫没有十四主星（传统称“命无正曜”），并非不好，而是表示性格可塑性较强，需借对面迁移宫主星参看。",
          priority: 98,
          questionIntent: intent,
          actualBasis: [
            { fieldPath: `ziwei.palaces[${mingEntry.idx}].major_stars`, label: "命宫主星", value: starLabel },
            ...(mingPalaceTxt ? [{ fieldPath: "ziwei.ming_palace", label: "命宫宫位", value: mingPalaceTxt }] : []),
          ],
          glossaryTerms: buildGlossaryTerms(["命宫", "三方四正", ...(parsedMing.explicitEmpty ? ["命无正曜"] : [])]),
          searchTerms: !parsedMing.explicitEmpty ? [...mingStars.slice(0, 2), "命宫"] : ["命无正曜", "迁移宫", "命宫"],
          hasLocalVerbatimBooks: true,
          provenanceBoundaryNote: "《紫微斗数全书》本地收录卷一至卷三（缺卷四已标缺）。",
        })
      );
    }
  }

  // 3. 生年四化（保留混合有效项的原始数组索引，严禁非法四化或空星名）
  const mutagens: unknown[] = Array.isArray(ziwei.birth_mutagens) ? ziwei.birth_mutagens : [];
  let validMutagenCount = 0;
  for (let origIdx = 0; origIdx < mutagens.length && validMutagenCount < 2; origIdx++) {
    const m = mutagens[origIdx];
    if (!isPlainObject(m)) continue;
    const star = nonEmptyString(m.star);
    const mut = nonEmptyString(m.mutagen);
    if (!star || !mut || !VALID_ZIWEI_MUTAGENS.has(mut)) continue;
    // 星名需为中文星曜名（覆盖十四主星与文昌/文曲/左辅/右弼等四化星）
    if (!/^[\u4e00-\u9fff]{2,4}$/.test(star)) continue;
    out.push(
      makeFocus({
        id: `ziwei_sihua_${origIdx}_${star}_${mut}`,
        skillId: "ziwei",
        category: "生年四化",
        label: `${star}${mut}`,
        vernacularTitle: `全盘能量牵引点：${star}${mut}`,
        vernacularSummary: `本盘生年四化落在「${star}${mut}」。${PILOT_VERNACULAR_GLOSSARY[mut] || "四化标出全盘最容易产生资源或课题的星曜。"}`,
        priority: 92 - validMutagenCount * 3,
        questionIntent: intent,
        actualBasis: [{ fieldPath: `ziwei.birth_mutagens[${origIdx}]`, label: "生年四化", value: `${star}${mut}` }],
        glossaryTerms: buildGlossaryTerms(["生年四化", mut]),
        searchTerms: [`${star}${mut}`, star, mut],
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "《紫微斗数全书》本地收录卷一至卷三（缺卷四已标缺）。",
      })
    );
    validMutagenCount++;
  }

  // 4. 五行局（仅接受合法五行局：水二局/木三局/金四局/土五局/火六局）
  const wxj = nonEmptyString(ziwei.five_elements_class);
  if (wxj && VALID_ZIWEI_WUXING_JU.has(wxj)) {
    out.push(
      makeFocus({
        id: `ziwei_wxj_${wxj}`,
        skillId: "ziwei",
        category: "盘面根基",
        label: `五行局 · ${wxj}`,
        vernacularTitle: "紫微安星与起大限基准",
        vernacularSummary: `本盘五行局为「${wxj}」，决定大限起运岁数与紫微星落宫基准。`,
        priority: 78,
        questionIntent: intent,
        actualBasis: [{ fieldPath: "ziwei.five_elements_class", label: "五行局", value: wxj }],
        glossaryTerms: buildGlossaryTerms(["五行局"]),
        searchTerms: [wxj, "五行局"],
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "《紫微斗数全书》本地收录卷一至卷三（缺卷四已标缺）。",
      })
    );
  }

  return out;
}

function extractLiuyaoPilotFocuses(ctx: any, _question: string, intent: PilotQuestionIntent): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  const school = nonEmptyString(ctx.school);
  if (school && school !== "liuyao-divination") return [];

  const orig = nonEmptyString(ctx.original_hexagram);
  const changed = nonEmptyString(ctx.changed_hexagram);
  const hasMovingArray = Array.isArray(ctx.moving_lines);
  const rawMoving: unknown[] = hasMovingArray ? (ctx.moving_lines as unknown[]) : [];
  const validMoving = rawMoving
    .map((m) => parseValidLiuyaoMoving(m))
    .filter((x): x is { num: number | null; label: string } => x !== null);
  const explicitStatic = hasMovingArray && rawMoving.length === 0;

  const rawRows: unknown[] = Array.isArray(ctx.yao_rows)
    ? (ctx.yao_rows as unknown[])
    : Array.isArray(ctx.lines)
    ? (ctx.lines as unknown[])
    : [];
  const indexedRows = rawRows
    .map((r, origIdx) => ({ r, origIdx }))
    .filter((x): x is { r: Record<string, unknown>; origIdx: number } => isPlainObject(x.r));

  if (!orig && indexedRows.length === 0) return [];

  const out: GuidedPilotFocus[] = [];
  const rawSizhu = nonEmptyString(ctx.sizhu) || nonEmptyString(ctx.gan_zhi);
  const sizhuTokens = rawSizhu.split(/\s+/).filter(Boolean);
  const validSizhuTokens = sizhuTokens.filter((t) => isValidGanZhi(t));
  const sizhuStr = validSizhuTokens.length >= 2 ? validSizhuTokens.join(" ") : "";
  const monthPillar = validSizhuTokens.length >= 2 ? validSizhuTokens[1] : "";
  const dayPillar = validSizhuTokens.length >= 3 ? validSizhuTokens[2] : "";
  const xunkong = parseValidXunkong(ctx.xunkong);

  // 1. 按所问事项动态提取用神聚焦（仅依据真实装卦字段，无纳甲六亲时诚实基于本卦/月日/旬空，绝不编造爻支）
  const intentYongShenMap: Partial<Record<PilotQuestionIntent, { primary: string; secondary: string; explain: string }>> = {
    career: { primary: "官鬼", secondary: "父母", explain: "问工作、面试或职位推进，传统以官鬼看岗位/考核，父母看录用文书与消息。" },
    wealth: { primary: "妻财", secondary: "子孙", explain: "问财运、收入或交易，传统以妻财看实际收益，子孙看财源与客户渠道。" },
    relationship: { primary: "妻财", secondary: "官鬼", explain: "问感情相处，传统须结合世应互动与妻财/官鬼旺衰观察双方态度与阻力。" },
    health: { primary: "子孙", secondary: "官鬼", explain: "问健康与恢复，传统以官鬼看困扰源、子孙看调理缓解（不能替代医疗诊断）。" },
  };
  const ysRule = intentYongShenMap[intent];
  if (ysRule) {
    const matchedEntries = indexedRows.filter(({ r }) => {
      const lq = nonEmptyString(r.liu_qin) || nonEmptyString(r.rel);
      return Boolean(lq) && VALID_LIUQIN.has(lq) && (lq === ysRule.primary || lq === ysRule.secondary);
    });
    if (matchedEntries.length > 0) {
      const topEntry =
        matchedEntries.find(({ r }) => (nonEmptyString(r.liu_qin) || nonEmptyString(r.rel)) === ysRule.primary) ||
        matchedEntries[0];
      const topRow = topEntry.r;
      const lq = nonEmptyString(topRow.liu_qin) || nonEmptyString(topRow.rel);
      const parsedPos = parseValidLiuyaoMoving(topRow.pos ?? topRow.position ?? topRow.line);
      const posName = parsedPos ? parsedPos.label : "";
      const rawZhi = nonEmptyString(topRow.zhi) || nonEmptyString(topRow.branch);
      const zhi = VALID_BRANCHES.has(rawZhi) ? rawZhi : "";
      const isMoving = topRow.is_moving === true;
      const movingMark = isMoving ? "（动爻）" : "";
      const yaoDesc = `${posName ? `${posName} ` : ""}${lq}${zhi}${movingMark}`.trim();
      out.push(
        makeFocus({
          id: `liuyao_yongshen_${topEntry.origIdx}_${lq}_${zhi || posName || "row"}`,
          skillId: "liuyao-divination",
          category: "所问用神",
          label: `用神 · ${yaoDesc}`,
          vernacularTitle: `对应你所问事项的核心观察爻（${lq}）`,
          vernacularSummary: `${ysRule.explain} 本卦实际记录「${yaoDesc}」，可重点看其是否得月日帮扶或受动爻冲克。`,
          priority: 108,
          questionIntent: intent,
          questionRelevanceNote: `你当前问「${INTENT_LABELS[intent]}」，已按六爻取用规则自动定位卦中真实的「${lq}」爻。`,
          actualBasis: [
            { fieldPath: `yao_rows[${topEntry.origIdx}]`, label: "用神爻位", value: yaoDesc },
            ...(sizhuStr ? [{ fieldPath: "sizhu", label: "起卦干支", value: sizhuStr }] : []),
          ],
          glossaryTerms: buildGlossaryTerms(["用神", lq, ...(isMoving ? ["动爻"] : [])]),
          searchTerms: [lq, "用神", orig.replace(/卦$/, "")].filter(Boolean),
          hasLocalVerbatimBooks: true,
          provenanceBoundaryNote: "本体系可对照本地《周易》及《增删卜易》（卷一至卷四公版全本原文）。",
        })
      );
    } else if (orig && (indexedRows.length > 0 || sizhuStr || xunkong)) {
      out.push(
        makeFocus({
          id: `liuyao_intent_${intent}_${orig}`,
          skillId: "liuyao-divination",
          category: "取用方向",
          label: `${INTENT_LABELS[intent]} · 取${ysRule.primary}/${ysRule.secondary}为用`,
          vernacularTitle: `围绕「${INTENT_LABELS[intent]}」的六爻观察重点`,
          vernacularSummary: `${ysRule.explain} 当前本地盘已锁定本卦「${orig}」${monthPillar && dayPillar ? `及月建${monthPillar}、日辰${dayPillar}` : ""}${xunkong ? `（日空：${xunkong}）` : ""}，解读时须先按本卦装纳甲六亲再查用神旺衰。`,
          priority: 106,
          questionIntent: intent,
          questionRelevanceNote: `你当前聚焦「${INTENT_LABELS[intent]}」，已自动切换至「${ysRule.primary} / ${ysRule.secondary}」取用口径。`,
          actualBasis: [
            { fieldPath: "original_hexagram", label: "本卦", value: orig },
            ...(monthPillar && dayPillar
              ? [{ fieldPath: "sizhu", label: "月建 / 日辰", value: `${monthPillar}月 ${dayPillar}日` }]
              : []),
            ...(xunkong ? [{ fieldPath: "xunkong", label: "旬空", value: xunkong }] : []),
          ],
          glossaryTerms: buildGlossaryTerms(["用神", ysRule.primary, ysRule.secondary, ...(xunkong ? ["旬空"] : [])]),
          searchTerms: [ysRule.primary, "用神", orig.replace(/卦$/, "")].filter(Boolean),
          hasLocalVerbatimBooks: true,
          provenanceBoundaryNote: "本体系可对照本地《周易》及《增删卜易》（卷一至卷四公版全本原文）。",
        })
      );
    }
  }

  // 2. 本卦与动爻/静卦（缺失或全非法 moving_lines 时绝不伪造“静卦”）
  if (orig) {
    const hasValidChange = Boolean(changed && !changed.includes("无动爻") && !changed.includes("静卦"));
    const hasMove = validMoving.length > 0;
    const mvDesc = validMoving.map((m) => m.label).join("、");
    const firstMoveNum = validMoving[0]?.num ?? null;
    const firstMoveEntry =
      firstMoveNum !== null
        ? indexedRows.find(({ r }) => typeof r.pos === "number" && r.pos === firstMoveNum)
        : undefined;
    const rawMoveShen = firstMoveEntry ? nonEmptyString(firstMoveEntry.r.liushen) : "";
    const firstMoveShen = VALID_LIUSHEN.has(rawMoveShen) ? rawMoveShen : "";

    const category = hasMove ? "动爻变卦" : explicitStatic ? "静卦主象" : "本卦主象";
    const label = hasMove
      ? hasValidChange
        ? `${orig} → ${changed}（${mvDesc}动）`
        : `${orig}（${mvDesc}动）`
      : explicitStatic
      ? `${orig}（静卦）`
      : orig;
    const vernacularTitle = hasMove
      ? "当下局面与变化触发点"
      : explicitStatic
      ? "当下局势（静卦无动变）"
      : "当前实录本卦";
    const vernacularSummary = hasMove
      ? `本卦为「${orig}」，${mvDesc}发动${firstMoveShen ? `（临${firstMoveShen}）` : ""}${hasValidChange ? `变出「${changed}」` : ""}。用白话说：本卦看现在，动爻看关键转折动作${hasValidChange ? "，变卦看事情演变方向" : ""}。`
      : explicitStatic
      ? `本卦为「${orig}」，六爻均未发动（静卦），代表眼下外部变数较少，重点看世应双方力量与时间节点生克。`
      : `本盘实录本卦为「${orig}」（当前数据仅含本卦名称，未含变象明细，仅按实有本卦说明）。`;

    out.push(
      makeFocus({
        id: `liuyao_hex_${orig}_${hasMove ? (hasValidChange ? changed : mvDesc) : explicitStatic ? "static" : "orig"}`,
        skillId: "liuyao-divination",
        category,
        label,
        vernacularTitle,
        vernacularSummary,
        priority: 98,
        questionIntent: intent,
        actualBasis: [
          { fieldPath: "original_hexagram", label: "本卦", value: orig },
          ...(hasMove && hasValidChange ? [{ fieldPath: "changed_hexagram", label: "变卦", value: changed }] : []),
          ...(hasMove
            ? [{ fieldPath: "moving_lines", label: "动爻", value: mvDesc }]
            : explicitStatic
            ? [{ fieldPath: "moving_lines", label: "动爻", value: "无（静卦）" }]
            : []),
          ...(firstMoveShen && firstMoveEntry
            ? [{ fieldPath: `yao_rows[${firstMoveEntry.origIdx}].liushen`, label: "动爻六神", value: firstMoveShen }]
            : []),
        ],
        glossaryTerms: buildGlossaryTerms([
          "本卦",
          ...(hasMove ? ["动爻", ...(hasValidChange ? ["变卦"] : [])] : explicitStatic ? ["静卦"] : []),
          ...(firstMoveShen ? [firstMoveShen] : []),
        ]),
        searchTerms: [
          orig.replace(/卦$/, ""),
          orig,
          ...(hasMove ? [hasValidChange ? changed.replace(/卦$/, "") : "", "动爻"] : explicitStatic ? ["静卦"] : []),
        ].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "本体系可对照本地《周易》及《增删卜易》公版原文。",
      })
    );
  }

  // 3. 世应关系 或 月建日辰与旬空（仅展示实际存在的世爻/应爻，绝不伪造缺失的一方）
  const shiEntry = indexedRows.find(({ r }) => r.is_shi === true || nonEmptyString(r.shi_ying).includes("世"));
  const yingEntry = indexedRows.find(({ r }) => r.is_ying === true || nonEmptyString(r.shi_ying).includes("应"));
  const formatShiYingText = (r: Record<string, unknown>): string => {
    const lqRaw = nonEmptyString(r.liu_qin);
    const lq = VALID_LIUQIN.has(lqRaw) ? lqRaw : "";
    const zhiRaw = nonEmptyString(r.zhi);
    const zhi = VALID_BRANCHES.has(zhiRaw) ? zhiRaw : "";
    return `${lq}${zhi}`;
  };
  const shiTxt = shiEntry ? formatShiYingText(shiEntry.r) : "";
  const yingTxt = yingEntry ? formatShiYingText(yingEntry.r) : "";

  if ((shiEntry && shiTxt) || (yingEntry && yingTxt)) {
    const labelParts = [
      ...(shiEntry && shiTxt ? [`世爻${shiTxt}`] : []),
      ...(yingEntry && yingTxt ? [`应爻${yingTxt}`] : []),
    ];
    const basis: PilotActualBasisField[] = [];
    if (shiEntry && shiTxt) {
      basis.push({ fieldPath: `yao_rows[${shiEntry.origIdx}]`, label: "世爻（己方）", value: shiTxt });
    }
    if (yingEntry && yingTxt) {
      basis.push({ fieldPath: `yao_rows[${yingEntry.origIdx}]`, label: "应爻（对方/环境）", value: yingTxt });
    }
    const shiLq = shiEntry ? nonEmptyString(shiEntry.r.liu_qin) : "";
    const yingLq = yingEntry ? nonEmptyString(yingEntry.r.liu_qin) : "";
    out.push(
      makeFocus({
        id: `liuyao_shiying_${shiTxt || "none"}_${yingTxt || "none"}`,
        skillId: "liuyao-divination",
        category: "世应主客",
        label: labelParts.join(" / "),
        vernacularTitle: "你自己与对方/环境的立场对照",
        vernacularSummary:
          shiEntry && shiTxt && yingEntry && yingTxt
            ? `本卦世爻落「${shiTxt}」（代表你方），应爻落「${yingTxt}」（代表对方或外部环境），重点看二者相生相合还是相冲相克。`
            : `本卦实录${labelParts[0]}，可结合月建日辰观察其旺衰承载力。`,
        priority: 90,
        questionIntent: intent,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms([
          ...(shiEntry && shiTxt ? ["世爻"] : []),
          ...(yingEntry && yingTxt ? ["应爻"] : []),
          ...(VALID_LIUQIN.has(shiLq) ? [shiLq] : []),
          ...(VALID_LIUQIN.has(yingLq) ? [yingLq] : []),
        ]),
        searchTerms: ["世应", ...(VALID_LIUQIN.has(shiLq) ? [shiLq] : []), ...(VALID_LIUQIN.has(yingLq) ? [yingLq] : [])],
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "本体系可对照本地《增删卜易》与《周易》公版原文。",
      })
    );
  } else if (sizhuStr || xunkong) {
    const labelStr = `${monthPillar ? `${monthPillar}月` : ""}${dayPillar ? ` ${dayPillar}日` : ""}${xunkong ? ` · 空${xunkong}` : ""}`.trim() || sizhuStr;
    out.push(
      makeFocus({
        id: `liuyao_timing_${monthPillar}_${dayPillar}_${xunkong}`,
        skillId: "liuyao-divination",
        category: "月日旬空",
        label: labelStr,
        vernacularTitle: "起卦时刻的旺衰标尺与空亡提示",
        vernacularSummary: `${sizhuStr ? `本次起卦四柱为「${sizhuStr}」` : "本卦记录日空信息"}${xunkong ? `，日空在「${xunkong}」` : ""}。六爻断事以月建、日辰为全局旺衰标尺，逢旬空则多主信息未实或节奏延后。`,
        priority: 88,
        questionIntent: intent,
        actualBasis: [
          ...(sizhuStr ? [{ fieldPath: "sizhu", label: "起卦四柱", value: sizhuStr }] : []),
          ...(xunkong ? [{ fieldPath: "xunkong", label: "日空（旬空）", value: xunkong }] : []),
        ],
        glossaryTerms: buildGlossaryTerms([...(sizhuStr ? ["月建日辰"] : []), ...(xunkong ? ["旬空"] : [])]),
        searchTerms: [...(xunkong ? ["旬空"] : []), ...(sizhuStr ? ["月建", "日辰"] : []), orig.replace(/卦$/, "")].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "本体系可对照本地《增删卜易》月建日辰与旬空章公版原文。",
      })
    );
  }

  return out;
}

function extractQimenPilotFocuses(ctx: any, _question: string, intent: PilotQuestionIntent): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  const school = nonEmptyString(ctx.school);
  if (school && school !== "qimen-forecast") return [];

  const rawDun = nonEmptyString(ctx.dun);
  const dunStr = isValidQimenDun(rawDun) ? rawDun : "";
  const rawJieqi = nonEmptyString(ctx.jieqi);
  const jieqiStr = VALID_JIEQI.has(rawJieqi) ? rawJieqi : "";

  const rawPalaces: unknown[] = Array.isArray(ctx.palaces) ? (ctx.palaces as unknown[]) : [];
  const indexedPalaces = rawPalaces
    .map((p, origIdx) => {
      if (!isPlainObject(p)) return null;
      const rawMen = nonEmptyString(p.men);
      const men = VALID_QIMEN_MEN.has(rawMen) ? rawMen : "";
      const rawXing = nonEmptyString(p.xing);
      const xing = isValidQimenXing(rawXing) ? rawXing : "";
      const rawShen = nonEmptyString(p.shen);
      const shen = VALID_QIMEN_SHEN.has(rawShen) ? rawShen : "";
      const palaceName = nonEmptyString(p.palace) || nonEmptyString(p.name);
      if (!men && !xing && !shen) return null;
      return { origIdx, palaceName, men, xing, shen };
    })
    .filter((x): x is { origIdx: number; palaceName: string; men: string; xing: string; shen: string } => x !== null);

  if (!dunStr && indexedPalaces.length === 0) return [];
  const out: GuidedPilotFocus[] = [];

  // 1. 按所问事项动态定位核心用神宫位（仅输出实有字段，严禁伪造宫名或“-”占位）
  const intentTarget: Partial<
    Record<
      PilotQuestionIntent,
      { match: (p: { men: string; xing: string; shen: string }) => boolean; keyTerm: string; title: string; reason: string }
    >
  > = {
    career: {
      match: (p) => p.men === "开门",
      keyTerm: "开门",
      title: "职场与推进窗口（开门落宫）",
      reason: "你问工作/事业/面试，奇门优先看「开门」所在宫位的星神组合与生克。",
    },
    wealth: {
      match: (p) => p.men === "生门",
      keyTerm: "生门",
      title: "收益与经营空间（生门落宫）",
      reason: "你问财运/投资/收益，奇门优先看「生门」所在宫位是否得位顺畅。",
    },
    relationship: {
      match: (p) => p.shen === "六合",
      keyTerm: "六合",
      title: "合作与感情联络（六合落宫）",
      reason: "你问感情或人际合作，奇门优先看「六合」所在宫位的门星态势。",
    },
    health: {
      match: (p) => p.xing.startsWith("天芮"),
      keyTerm: "天芮",
      title: "短板与隐患定位（天芮落宫）",
      reason: "你问健康/隐患，奇门以「天芮」察看阻力或薄弱环节（不能替代医疗诊断）。",
    },
  };

  const tRule = intentTarget[intent];
  if (tRule && indexedPalaces.length > 0) {
    const hitPal = indexedPalaces.find(tRule.match);
    if (hitPal) {
      const comboList = [hitPal.men, hitPal.xing, hitPal.shen].filter(Boolean);
      const comboSlash = comboList.join("/");
      const comboDot = [hitPal.shen, hitPal.xing, hitPal.men].filter(Boolean).join(" · ");
      const basis: PilotActualBasisField[] = [];
      if (hitPal.palaceName) {
        basis.push({ fieldPath: `palaces[${hitPal.origIdx}].palace`, label: "落宫", value: hitPal.palaceName });
      }
      if (hitPal.men) {
        basis.push({ fieldPath: `palaces[${hitPal.origIdx}].men`, label: "八门", value: hitPal.men });
      }
      if (hitPal.xing) {
        basis.push({ fieldPath: `palaces[${hitPal.origIdx}].xing`, label: "九星", value: hitPal.xing });
      }
      if (hitPal.shen) {
        basis.push({ fieldPath: `palaces[${hitPal.origIdx}].shen`, label: "八神", value: hitPal.shen });
      }
      out.push(
        makeFocus({
          id: `qimen_intent_${hitPal.origIdx}_${tRule.keyTerm}_${hitPal.palaceName || "pal"}`,
          skillId: "qimen-forecast",
          category: "所问用神宫",
          label: hitPal.palaceName ? `${hitPal.palaceName} · ${comboSlash}` : comboSlash,
          vernacularTitle: hitPal.palaceName ? tRule.title : tRule.title.replace(/落宫/g, "实盘"),
          vernacularSummary: `${tRule.reason} 当前局中「${tRule.keyTerm}」实见于${hitPal.palaceName ? `「${hitPal.palaceName}」` : "本宫"}（${comboDot}）。`,
          priority: 108,
          questionIntent: intent,
          questionRelevanceNote: `因你提问聚焦「${INTENT_LABELS[intent]}」，自动定位本局真实的「${tRule.keyTerm}」实盘落位。`,
          actualBasis: basis,
          glossaryTerms: buildGlossaryTerms([tRule.keyTerm, hitPal.men, hitPal.shen, hitPal.xing.replace(/星$/, "")]),
          searchTerms: [tRule.keyTerm, hitPal.men, hitPal.xing, hitPal.shen].filter(Boolean),
          hasLocalVerbatimBooks: true,
          provenanceBoundaryNote: "可对照本地《烟波钓叟歌》（全本）与《奇门遁甲统宗》（部分卷目原文·缺卷四–九已标缺）；白话条目已与原文分层。",
        })
      );
    }
  }

  // 2. 阴阳遁局总纲
  if (dunStr) {
    out.push(
      makeFocus({
        id: `qimen_dun_${dunStr}`,
        skillId: "qimen-forecast",
        category: "排局总纲",
        label: `局数 · ${dunStr}${jieqiStr ? `（${jieqiStr}）` : ""}`,
        vernacularTitle: "当前时辰的奇门排局方向",
        vernacularSummary: `本局依精确交节排定为「${dunStr}」${jieqiStr ? `（节气：${jieqiStr}）` : ""}，决定全盘三奇六仪排布基调。`,
        priority: 95,
        questionIntent: intent,
        actualBasis: [
          { fieldPath: "dun", label: "阴阳遁局", value: dunStr },
          ...(jieqiStr ? [{ fieldPath: "jieqi", label: "当令节气", value: jieqiStr }] : []),
        ],
        glossaryTerms: buildGlossaryTerms(["阴阳遁"]),
        searchTerms: [dunStr.slice(0, 2), "阴阳遁", "奇门"],
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《烟波钓叟歌》与《奇门遁甲统宗》（部分卷目已标缺）。",
      })
    );
  }

  // 3. 值符落宫（严禁伪造“值符宫”或“-”）
  const zfPal = indexedPalaces.find((p) => p.shen === "值符");
  if (zfPal) {
    const combo = [zfPal.men, zfPal.xing, zfPal.shen].filter(Boolean).join("/");
    const basis: PilotActualBasisField[] = [
      { fieldPath: `palaces[${zfPal.origIdx}].shen`, label: "八神", value: zfPal.shen },
    ];
    if (zfPal.palaceName) {
      basis.unshift({ fieldPath: `palaces[${zfPal.origIdx}].palace`, label: "值符宫位", value: zfPal.palaceName });
    }
    if (zfPal.men) {
      basis.push({ fieldPath: `palaces[${zfPal.origIdx}].men`, label: "同宫八门", value: zfPal.men });
    }
    if (zfPal.xing) {
      basis.push({ fieldPath: `palaces[${zfPal.origIdx}].xing`, label: "同宫九星", value: zfPal.xing });
    }
    out.push(
      makeFocus({
        id: `qimen_zhifu_${zfPal.origIdx}_${zfPal.palaceName || "pal"}`,
        skillId: "qimen-forecast",
        category: "值符主事",
        label: zfPal.palaceName ? `值符落${zfPal.palaceName}（${combo}）` : `值符（${combo}）`,
        vernacularTitle: "整件事的大局主导力量（值符）",
        vernacularSummary: `${zfPal.palaceName ? `本局值符落在「${zfPal.palaceName}」` : "本局实见值符"}，同宫实录「${combo}」。值符代表整件事的核心势头与主导资源，可用来对比你的行动窗口。`,
        priority: 92,
        questionIntent: intent,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["值符", zfPal.men]),
        searchTerms: ["值符", zfPal.men, zfPal.xing].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《烟波钓叟歌》与《奇门遁甲统宗》（部分卷目已标缺）。",
      })
    );
  }

  return out;
}

function extractWesternAstroPilotFocuses(ctx: any, _question: string, intent: PilotQuestionIntent): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  const school = nonEmptyString(ctx.school);
  if (school && school !== "western-astro") return [];

  const rawPlanets: unknown[] = Array.isArray(ctx.natal_planets) ? (ctx.natal_planets as unknown[]) : [];
  const rawAspects: unknown[] = Array.isArray(ctx.natal_aspects) ? (ctx.natal_aspects as unknown[]) : [];

  interface ValidPlanet {
    origIdx: number;
    name: string;
    sign: string;
    deg: number | null;
    house: number | null;
  }

  const validPlanets: ValidPlanet[] = [];
  for (let origIdx = 0; origIdx < rawPlanets.length; origIdx++) {
    const p = rawPlanets[origIdx];
    if (!isPlainObject(p)) continue;
    const name = nonEmptyString(p.name);
    const sign = nonEmptyString(p.sign);
    if (!name || !sign || !VALID_ZODIAC_SIGNS.has(sign)) continue;
    validPlanets.push({
      origIdx,
      name,
      sign,
      deg: parseFiniteDegree(p),
      house: parseValidHouse(p.house),
    });
  }

  interface ValidAspect {
    origIdx: number;
    p1: string;
    p2: string;
    aspType: string;
    orb: number | null;
  }

  const validAspects: ValidAspect[] = [];
  for (let origIdx = 0; origIdx < rawAspects.length; origIdx++) {
    const a = rawAspects[origIdx];
    if (!isPlainObject(a)) continue;
    const p1 = nonEmptyString(a.p1) || nonEmptyString(a.a);
    const p2 = nonEmptyString(a.p2) || nonEmptyString(a.b);
    const aspType = nonEmptyString(a.aspect) || nonEmptyString(a.type);
    if (!p1 || !p2 || !aspType || !isValidAstroAspect(aspType)) continue;
    const rawOrb = a.orb;
    const orb =
      typeof rawOrb === "number" && Number.isFinite(rawOrb) && rawOrb >= 0 && rawOrb <= 15 ? rawOrb : null;
    validAspects.push({ origIdx, p1, p2, aspType, orb });
  }

  if (validPlanets.length === 0 && validAspects.length === 0) return [];

  const out: GuidedPilotFocus[] = [];
  const findPlanet = (kw: string) => validPlanets.find((p) => p.name.includes(kw));

  const formatDeg = (deg: number | null): string => (deg !== null ? `${deg.toFixed(1)}°` : "");

  // 1. 按用户所问意图动态提取对应行星（保留合法 0.0°）
  const intentPlanetMap: Partial<Record<PilotQuestionIntent, { kw: string; title: string; why: string }>> = {
    relationship: { kw: "金星", title: "感情互动与关系偏好（金星）", why: "你当前问感情/关系，西方占星优先观察金星落座与相位。" },
    career: { kw: "土星", title: "长期事业课题与责任积累（土星）", why: "你当前问事业/长期职场，土星落座直观反映现实压力与稳步成长的领域。" },
    wealth: { kw: "木星", title: "资源扩张与机会入口（木星）", why: "你当前问财运/机会，木星落座反映较易打开增量与视野的方向。" },
    timing_event: { kw: "水星", title: "沟通谈判与信息节奏（水星）", why: "你当前问近期事件/沟通推进，水星落座反映表达与信息判断风格。" },
  };
  const iRule = intentPlanetMap[intent];
  if (iRule) {
    const pl = findPlanet(iRule.kw);
    if (pl) {
      const degStr = formatDeg(pl.deg);
      const houseStr = pl.house !== null ? `第${pl.house}宫` : "";
      out.push(
        makeFocus({
          id: `western_intent_${pl.origIdx}_${iRule.kw}_${pl.sign}`,
          skillId: "western-astro",
          category: "所问主星",
          label: `${pl.name}落${pl.sign}${houseStr ? `·${houseStr}` : ""}`,
          vernacularTitle: iRule.title,
          vernacularSummary: `${iRule.why} 本盘「${pl.name}」实算落在「${pl.sign}${degStr ? ` ${degStr}` : ""}」${houseStr ? `（${houseStr}）` : ""}。`,
          priority: 108,
          questionIntent: intent,
          questionRelevanceNote: `因你提问聚焦「${INTENT_LABELS[intent]}」，自动置顶本盘实算的「${pl.name}」位置。`,
          actualBasis: [
            { fieldPath: `natal_planets[${pl.origIdx}].sign`, label: `${pl.name}落座`, value: `${pl.sign}${degStr ? ` ${degStr}` : ""}` },
            ...(houseStr ? [{ fieldPath: `natal_planets[${pl.origIdx}].house`, label: "落宫", value: houseStr }] : []),
          ],
          glossaryTerms: buildGlossaryTerms([iRule.kw]),
          searchTerms: [pl.name, pl.sign].filter(Boolean),
          hasLocalVerbatimBooks: false,
          provenanceBoundaryNote: "西方占星本地仅收录现代体系整理词条与译介释义（无中文公版古籍逐字原文），严禁冒充古籍引文。",
        })
      );
    }
  }

  // 2. 太阳与月亮（保留合法 0.0°，原始数组索引不偏移）
  for (const [kw, title, prio] of [
    ["太阳", "核心自我与人生主轴（太阳）", 96],
    ["月亮", "内在情绪与安全感需求（月亮）", 92],
  ] as const) {
    const pl = findPlanet(kw);
    if (!pl) continue;
    const degStr = formatDeg(pl.deg);
    const houseStr = pl.house !== null ? `第${pl.house}宫` : "";
    const id = `western_pl_${pl.origIdx}_${kw}_${pl.sign}`;
    if (out.some((x) => x.id === id)) continue;
    out.push(
      makeFocus({
        id,
        skillId: "western-astro",
        category: kw === "太阳" ? "太阳主轴" : "月亮情绪",
        label: `${pl.name}落${pl.sign}${houseStr ? `·${houseStr}` : ""}`,
        vernacularTitle: title,
        vernacularSummary: `本盘「${pl.name}」实算落于「${pl.sign}${degStr ? ` ${degStr}` : ""}」${houseStr ? `（${houseStr}）` : ""}。${PILOT_VERNACULAR_GLOSSARY[kw] || ""}`,
        priority: prio,
        questionIntent: intent,
        actualBasis: [
          { fieldPath: `natal_planets[${pl.origIdx}].sign`, label: `${pl.name}落座`, value: `${pl.sign}${degStr ? ` ${degStr}` : ""}` },
          ...(houseStr ? [{ fieldPath: `natal_planets[${pl.origIdx}].house`, label: "落宫", value: houseStr }] : []),
        ],
        glossaryTerms: buildGlossaryTerms([kw]),
        searchTerms: [pl.name, pl.sign].filter(Boolean),
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: "西方占星本地提供体系整理词条与译介释义（非古籍逐字原文）。",
      })
    );
  }

  // 3. 最紧相位（过滤空壳/null/NaN 坏项，保留合法 orb = 0 与原始数组索引）
  if (validAspects.length > 0) {
    const sortedAsp = [...validAspects].sort((a, b) => (a.orb ?? 999) - (b.orb ?? 999));
    const top = sortedAsp[0];
    const orbStr = top.orb !== null ? `容许度 ${top.orb.toFixed(1)}°` : "";
    out.push(
      makeFocus({
        id: `western_asp_${top.origIdx}_${top.p1}_${top.aspType}_${top.p2}`,
        skillId: "western-astro",
        category: "核心紧相位",
        label: `${top.p1} ${top.aspType} ${top.p2}`,
        vernacularTitle: "盘中最紧密的行星能量联动",
        vernacularSummary: `本盘最紧相位为「${top.p1} 与 ${top.p2} 呈${top.aspType}」${orbStr ? `（${orbStr}）` : ""}，代表这两股心理与现实动力会长期同步触发。`,
        priority: 90,
        questionIntent: intent,
        actualBasis: [
          { fieldPath: `natal_aspects[${top.origIdx}]`, label: "最紧相位", value: `${top.p1} ${top.aspType} ${top.p2}${orbStr ? ` (${orbStr})` : ""}` },
        ],
        glossaryTerms: buildGlossaryTerms([
          top.aspType.replace(/（.*）/, "") === "六合" ? "六合相" : top.aspType.replace(/（.*）/, ""),
          top.p1.slice(0, 2),
          top.p2.slice(0, 2),
        ]),
        searchTerms: [top.aspType.split("（")[0], top.p1, top.p2].filter(Boolean),
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: "西方占星本地提供体系整理词条与译介释义（非古籍逐字原文）。",
      })
    );
  }

  return out;
}

function extractTarotPilotFocuses(ctx: any, _question: string, intent: PilotQuestionIntent): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  const school = nonEmptyString(ctx.school);
  if (school && school !== "tarot") return [];
  const cards: unknown[] = Array.isArray(ctx.cards) ? (ctx.cards as unknown[]) : [];
  if (cards.length === 0) return [];

  // 保留合法 seed=0；缺失/非法时绝不编造“已锁定牌阵”
  const seedStr = nonEmptyScalar(ctx.seed);
  const out: GuidedPilotFocus[] = [];

  for (let origIdx = 0; origIdx < cards.length && out.length < 4; origIdx++) {
    const c = cards[origIdx];
    if (!isPlainObject(c)) continue;
    const name = nonEmptyString(c.name_zh) || nonEmptyString(c.name);
    if (!name) continue; // 无效空牌/空白牌名直接跳过，不生成重点，且不改变后续有效牌的 origIdx

    // 严禁虚构正逆位：仅当 orientation 显式为“正位”或“逆位”时才展示
    const rawOri = nonEmptyString(c.orientation);
    const ori = VALID_TAROT_ORIENTATIONS.has(rawOri) ? rawOri : "";

    // 严禁虚构牌位：缺失或空白时不补“第N位”/“指引位”
    const pos = nonEmptyString(c.position);

    // 严禁虚构大/小阿卡纳与花色：仅依据显式布尔 is_major 或牌名中真实出现的花色前缀
    const explicitIsMajor = typeof c.is_major === "boolean" ? c.is_major : null;
    const rawSuit = nonEmptyString(c.suit);
    const suit =
      explicitIsMajor === true
        ? undefined
        : VALID_TAROT_SUITS.find((s) => rawSuit === s || name.startsWith(s));

    // 根据所问意图对不同牌位/实有花色给予动态权重提示（绝不重抽、绝不改动原牌）
    let prio = 96 - origIdx * 3;
    let relNote: string | undefined;
    if (intent === "timing_event" && origIdx === cards.length - 1 && pos) {
      prio = 104;
      relNote = `你关注近期结果/进展，已将「${pos}」牌位提至优先参考。`;
    } else if ((intent === "career" || intent === "wealth") && (suit === "星币" || suit === "权杖")) {
      prio = 103 - origIdx;
      relNote = `你当前问「${INTENT_LABELS[intent]}」，「${suit}」元素牌直接映照现实行动与资源落地。`;
    } else if (intent === "relationship" && suit === "圣杯") {
      prio = 103 - origIdx;
      relNote = "你当前问感情/关系，「圣杯」牌直接反映情感流动与双方内心感受。";
    } else if (ori === "逆位" && origIdx === 0) {
      prio = 100;
    }

    const terms: string[] = [name];
    if (explicitIsMajor === true) terms.push("大阿卡纳");
    else if (suit) terms.push(suit);
    if (ori === "逆位") terms.push("逆位");

    const cardKindDesc =
      explicitIsMajor === true
        ? "大阿卡纳主牌"
        : explicitIsMajor === false && suit
        ? `${suit}组小阿卡纳`
        : explicitIsMajor === false
        ? "小阿卡纳牌"
        : suit
        ? `${suit}组塔罗牌`
        : "塔罗牌";

    const oriSentence =
      ori === "逆位"
        ? "逆位提示先看卡点、延迟或内在保留，而非简单断吉凶。"
        : ori === "正位"
        ? "正位提示该牌主题正以较直接的方式在当下展开。"
        : "当前数据未提供牌面方向信息，仅按实有牌面字段说明，不自行补全方向。";

    const actualBasis: PilotActualBasisField[] = [
      { fieldPath: `cards[${origIdx}].name_zh`, label: "实抽牌名", value: name },
      ...(ori ? [{ fieldPath: `cards[${origIdx}].orientation`, label: "正逆位", value: ori }] : []),
      ...(pos ? [{ fieldPath: `cards[${origIdx}].position`, label: "牌阵位置", value: pos }] : []),
      ...(explicitIsMajor !== null
        ? [{ fieldPath: `cards[${origIdx}].is_major`, label: "牌组属性", value: explicitIsMajor ? "大阿卡纳" : "小阿卡纳" }]
        : []),
      ...(seedStr ? [{ fieldPath: "seed", label: "锁定牌阵种子", value: seedStr }] : []),
    ];

    const glossaryKeys: string[] = [
      ...(explicitIsMajor === true ? ["大阿卡纳"] : explicitIsMajor === false ? ["小阿卡纳"] : []),
      ...(ori ? [ori] : []),
      ...(suit ? [suit] : []),
    ];

    out.push(
      makeFocus({
        id: `tarot_card_${origIdx}_${name}${ori ? `_${ori}` : ""}`,
        skillId: "tarot",
        category: pos || "实抽牌面",
        label: ori ? `${name}（${ori}）` : name,
        vernacularTitle: `${pos ? `${pos}抽到` : "抽到"}「${name}」${ori ? ` · ${ori}` : ""}`,
        vernacularSummary: `${pos ? `在「${pos}」抽到` : "本盘记录抽到"}${cardKindDesc}「${name}${ori ? `（${ori}）` : ""}」。${oriSentence}`,
        priority: prio,
        questionIntent: intent,
        questionRelevanceNote: relNote,
        actualBasis,
        glossaryTerms: buildGlossaryTerms(glossaryKeys),
        searchTerms: terms.filter(Boolean),
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: "塔罗本地仅收录《伟特塔罗》体系整理词条与译介释义（非原书逐字原文），严禁冒充古籍原典引文。",
      })
    );
  }

  return out;
}

/**
 * V5-S6-C.1 六试点动态重点提取：严格基于真实盘面字段 + 用户所问问题，无数据返回空数组
 */
export function extractGuidedPilotOverview(
  skillId: string,
  contextJson: Record<string, unknown> | undefined | null,
  question?: string
): GuidedPilotOverview | null {
  if (!isS6C1PilotSkill(skillId)) return null;
  const intent = detectPilotQuestionIntent(question);
  const ctx = (contextJson && typeof contextJson === "object" ? contextJson : {}) as any;

  let focuses: GuidedPilotFocus[] = [];
  if (skillId === "bazi") focuses = extractBaziPilotFocuses(ctx, question || "", intent);
  else if (skillId === "ziwei") focuses = extractZiweiPilotFocuses(ctx, question || "", intent);
  else if (skillId === "liuyao-divination") focuses = extractLiuyaoPilotFocuses(ctx, question || "", intent);
  else if (skillId === "qimen-forecast") focuses = extractQimenPilotFocuses(ctx, question || "", intent);
  else if (skillId === "western-astro") focuses = extractWesternAstroPilotFocuses(ctx, question || "", intent);
  else if (skillId === "tarot") focuses = extractTarotPilotFocuses(ctx, question || "", intent);

  focuses.sort((a, b) => b.priority - a.priority);
  const topFocuses = focuses.slice(0, 6);

  const hasLocalChineseBooks =
    skillId === "bazi" || skillId === "ziwei" || skillId === "liuyao-divination" || skillId === "qimen-forecast";

  return {
    skillId,
    questionIntent: intent,
    questionIntentLabel: INTENT_LABELS[intent],
    focuses: topFocuses,
    emptyChartNotice:
      topFocuses.length === 0
        ? "当前盘面缺少可识别的结构化字段，已按「无据不编」原则不生成虚拟重点，也不强行拼凑古籍引文。"
        : undefined,
    provenanceScopeNote: hasLocalChineseBooks
      ? "本试点优先定位本体系公版原文（完整度与待校边界逐条标注），并与整理释义严格分层；无可靠出处时诚实标缺。"
      : "本试点本地仅提供本体系整理词条与译介释义（非原书逐字古籍原文），已与古籍原文严格分层，绝不冒充古文引文。",
  };
}

/**
 * 为选定的试点重点解析关联古籍与整理释义（复用 S6-B.1 同段逐字核验与动态版本分级，无匹配绝不凑数）
 */
export async function resolveGuidedPilotFocusDetail(
  focus: GuidedPilotFocus,
  contextJson: Record<string, unknown> | undefined | null,
  question?: string
): Promise<GuidedPilotFocusDetail> {
  const dual = await searchDualCitations(focus.skillId, focus.searchTerms, {
    strict: true,
    contextJson: contextJson || {},
    question,
  });

  const verifiedOriginals = dual.classics.filter((c) => c.provenance_tier !== "compiled_reference_digest");
  const compiledDigests = dual.classics.filter((c) => c.provenance_tier === "compiled_reference_digest");
  const hasVerbatimOriginal = dual.fullBookExcerpts.length > 0 || verifiedOriginals.length > 0;
  const hasCompiledDigest = compiledDigests.length > 0;
  const matched = hasVerbatimOriginal || hasCompiledDigest;
  const firstFull = dual.fullBookExcerpts[0];

  let noMatchNotice: string | undefined;
  if (!matched) {
    noMatchNotice =
      "本地本体系书库暂未检索到与该重点直接同段对应的可靠原文或整理词条；已按「无依据宁缺勿滥」原则不硬配其他体系或无关段落。";
  } else if (!hasVerbatimOriginal && hasCompiledDigest) {
    noMatchNotice =
      "本重点本地暂无原书逐字公版原文，仅展示本体系整理词条与译介释义（非逐字古籍原文），严禁将其冒充为古籍原典引文。";
  }

  return {
    focus,
    matched,
    hasVerbatimOriginal,
    hasCompiledDigest,
    fullBookExcerpts: dual.fullBookExcerpts,
    verifiedOriginals,
    compiledDigests,
    skillQuotes: dual.skillQuotes,
    projectRules: dual.projectRules,
    noMatchNotice,
    jumpTarget: firstFull
      ? {
          bookId: firstFull.bookId,
          bookTitle: firstFull.bookTitle,
          chapterTitle: firstFull.chapterTitle,
          query: firstFull.matchedTerm || focus.searchTerms[0] || focus.label,
        }
      : undefined,
  };
}

export function formatPilotExcerptAttachItem(ex: FullBookExcerpt): PromptAttachedItem {
  const prov = getFullBookProvenanceInfo(ex);
  return {
    id: `classic_full_${ex.id}`,
    kind: "classic_quote",
    label: `[${prov.shortBadge}] 《${ex.bookTitle}》·${ex.chapterTitle}`,
    detail: ex.excerpt,
    source: `${ex.bookTitle}·${ex.chapterTitle}（${prov.excerptTag} / ${ex.edition || ex.author}）`,
  };
}
