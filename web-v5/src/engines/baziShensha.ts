// 完整八字神煞与干支辅助计算（子平经典 22+ 项核心神煞 + 十神 + 藏干 + 纳音）

export const ZHI_HIDE_GAN: Record<string, string[]> = {
  子: ["癸"], 丑: ["己", "癸", "辛"], 寅: ["甲", "丙", "戊"], 卯: ["乙"],
  辰: ["戊", "乙", "癸"], 巳: ["丙", "庚", "戊"], 午: ["丁", "己"],未: ["己", "丁", "乙"],
  申: ["庚", "壬", "戊"], 酉: ["辛"], 戌: ["戊", "辛", "丁"], 亥: ["壬", "甲"],
};

const GAN_INFO: Record<string, { wx: number; yy: number }> = {
  甲: { wx: 0, yy: 1 }, 乙: { wx: 0, yy: 0 },
  丙: { wx: 1, yy: 1 }, 丁: { wx: 1, yy: 0 },
  戊: { wx: 2, yy: 1 }, 己: { wx: 2, yy: 0 },
  庚: { wx: 3, yy: 1 }, 辛: { wx: 3, yy: 0 },
  壬: { wx: 4, yy: 1 }, 癸: { wx: 4, yy: 0 },
};

export function getShiShen(dayGan: string, targetGan: string): string {
  const d = GAN_INFO[dayGan];
  const t = GAN_INFO[targetGan];
  if (!d || !t) return "-";
  const sameYY = d.yy === t.yy;
  const diff = (t.wx - d.wx + 5) % 5;
  if (diff === 0) return sameYY ? "比肩" : "劫财";
  if (diff === 1) return sameYY ? "食神" : "伤官";
  if (diff === 2) return sameYY ? "偏财" : "正财";
  if (diff === 3) return sameYY ? "七杀" : "正官";
  return sameYY ? "偏印" : "正印";
}

const TIAN_YI: Record<string, string[]> = {
  甲: ["丑", "未"], 戊: ["丑", "未"], 庚: ["丑", "未"],
  乙: ["子", "申"], 己: ["子", "申"],
  丙: ["亥", "酉"], 丁: ["亥", "酉"],
  壬: ["卯", "巳"], 癸: ["卯", "巳"],
  辛: ["午", "寅"],
};

const TAI_JI: Record<string, string[]> = {
  甲: ["子", "午"], 乙: ["子", "午"],
  丙: ["卯", "酉"], 丁: ["卯", "酉"],
  戊: ["辰", "戌", "丑", "未"], 己: ["辰", "戌", "丑", "未"],
  庚: ["寅", "亥"], 辛: ["寅", "亥"],
  壬: ["巳", "申"], 癸: ["巳", "申"],
};

const WEN_CHANG: Record<string, string> = {
  甲: "巳", 乙: "午", 丙: "申", 丁: "酉", 戊: "申",
  己: "酉", 庚: "亥", 辛: "子", 壬: "寅", 癸: "卯",
};

const LU_SHEN: Record<string, string> = {
  甲: "寅", 乙: "卯", 丙: "巳", 丁: "午", 戊: "巳",
  己: "午", 庚: "申", 辛: "酉", 壬: "亥", 癸: "子",
};

const YANG_REN: Record<string, string> = {
  甲: "卯", 乙: "寅", 丙: "午", 丁: "巳", 戊: "午",
  己: "巳", 庚: "酉", 辛: "申", 壬: "子", 癸: "亥",
};

const JIN_YU: Record<string, string> = {
  甲: "辰", 乙: "巳", 丙: "未", 丁: "申", 戊: "未",
  己: "申", 庚: "戌", 辛: "亥", 壬: "丑", 癸: "寅",
};

const GUO_YIN: Record<string, string> = {
  甲: "戌", 乙: "亥", 丙: "丑", 丁: "寅", 戊: "丑",
  己: "寅", 庚: "辰", 辛: "巳", 壬: "未", 癸: "申",
};

const TIAN_DE: Record<string, string> = {
  寅: "丁", 卯: "申", 辰: "壬", 巳: "辛", 午: "亥", 未: "甲",
  申: "癸", 酉: "寅", 戌: "丙", 亥: "乙", 子: "巳", 丑: "庚",
};

const YUE_DE: Record<string, string> = {
  寅: "丙", 午: "丙", 戌: "丙",
  申: "壬", 子: "壬", 辰: "壬",
  亥: "甲", 卯: "甲", 未: "甲",
  巳: "庚", 酉: "庚", 丑: "庚",
};

const YI_MA: Record<string, string> = {
  申: "寅", 子: "寅", 辰: "寅", 寅: "申", 午: "申", 戌: "申",
  亥: "巳", 卯: "巳", 未: "巳", 巳: "亥", 酉: "亥", 丑: "亥",
};

const TAO_HUA: Record<string, string> = {
  申: "酉", 子: "酉", 辰: "酉", 寅: "卯", 午: "卯", 戌: "卯",
  亥: "子", 卯: "子", 未: "子", 巳: "午", 酉: "午", 丑: "午",
};

const HUA_GAI: Record<string, string> = {
  申: "辰", 子: "辰", 辰: "辰", 寅: "戌", 午: "戌", 戌: "戌",
  亥: "未", 卯: "未", 未: "未", 巳: "丑", 酉: "丑", 丑: "丑",
};

const JIANG_XING: Record<string, string> = {
  申: "子", 子: "子", 辰: "子", 寅: "午", 午: "午", 戌: "午",
  亥: "卯", 卯: "卯", 未: "卯", 巳: "酉", 酉: "酉", 丑: "酉",
};

const JIE_SHA: Record<string, string> = {
  申: "巳", 子: "巳", 辰: "巳", 寅: "亥", 午: "亥", 戌: "亥",
  亥: "申", 卯: "申", 未: "申", 巳: "寅", 酉: "寅", 丑: "寅",
};

const WANG_SHEN: Record<string, string> = {
  申: "亥", 子: "亥", 辰: "亥", 寅: "巳", 午: "巳", 戌: "巳",
  亥: "寅", 卯: "寅", 未: "寅", 巳: "申", 酉: "申", 丑: "申",
};

const HONG_LUAN: Record<string, string> = {
  子: "卯", 丑: "寅", 寅: "丑", 卯: "子", 辰: "亥", 巳: "戌",
  午: "酉", 未: "申", 申: "未", 酉: "午", 戌: "巳", 亥: "辰",
};

const TIAN_XI: Record<string, string> = {
  子: "酉", 丑: "申", 寅: "未", 卯: "午", 辰: "巳", 巳: "辰",
  午: "卯", 未: "寅", 申: "丑", 酉: "子", 戌: "亥", 亥: "戌",
};

const GU_CHEN: Record<string, string> = {
  亥: "寅", 子: "寅", 丑: "寅", 寅: "巳", 卯: "巳", 辰: "巳",
  巳: "申", 午: "申", 未: "申", 申: "亥", 酉: "亥", 戌: "亥",
};

const GUA_SU: Record<string, string> = {
  亥: "戌", 子: "戌", 丑: "戌", 寅: "丑", 卯: "丑", 辰: "丑",
  巳: "辰", 午: "辰", 未: "辰", 申: "未", 酉: "未", 戌: "未",
};

const KUI_GANG = new Set(["庚辰", "庚戌", "壬辰", "戊戌"]);
const YIN_CHA_YANG_CUO = new Set([
  "丙子", "丁丑", "戊寅", "辛卯", "壬辰", "癸巳",
  "丙午", "丁未", "戊申", "辛酉", "壬戌", "癸亥",
]);
const SHI_E_DA_BAI = new Set([
  "甲辰", "乙巳", "丙申", "丁亥", "戊戌", "己丑", "庚辰", "辛巳", "壬申", "癸亥",
]);

export interface ShenShaContext {
  yearGan: string;
  yearZhi: string;
  monthZhi: string;
  dayGan: string;
  dayZhi: string;
  dayXunKong?: string;
}

export function computeFullShenSha(
  ctx: ShenShaContext,
  targetGan: string,
  targetZhi: string,
  isDayPillar = false
): string[] {
  const tags = new Set<string>();
  const gz = `${targetGan}${targetZhi}`;

  // 1. 贵人吉星（年干/日干查）
  if (TIAN_YI[ctx.dayGan]?.includes(targetZhi) || TIAN_YI[ctx.yearGan]?.includes(targetZhi)) {
    tags.add("天乙贵人");
  }
  if (TAI_JI[ctx.dayGan]?.includes(targetZhi) || TAI_JI[ctx.yearGan]?.includes(targetZhi)) {
    tags.add("太极贵人");
  }
  if (WEN_CHANG[ctx.dayGan] === targetZhi || WEN_CHANG[ctx.yearGan] === targetZhi) {
    tags.add("文昌贵人");
  }
  if (TIAN_DE[ctx.monthZhi] === targetGan || TIAN_DE[ctx.monthZhi] === targetZhi) {
    tags.add("天德贵人");
  }
  if (YUE_DE[ctx.monthZhi] === targetGan) {
    tags.add("月德贵人");
  }
  if (LU_SHEN[ctx.dayGan] === targetZhi) tags.add("禄神");
  if (YANG_REN[ctx.dayGan] === targetZhi) tags.add("羊刃");
  if (JIN_YU[ctx.dayGan] === targetZhi) tags.add("金舆");
  if (GUO_YIN[ctx.dayGan] === targetZhi) tags.add("国印贵人");

  // 2. 地支神煞（年支/日支查）
  if (YI_MA[ctx.dayZhi] === targetZhi || YI_MA[ctx.yearZhi] === targetZhi) tags.add("驿马");
  if (TAO_HUA[ctx.dayZhi] === targetZhi || TAO_HUA[ctx.yearZhi] === targetZhi) tags.add("桃花");
  if (HUA_GAI[ctx.dayZhi] === targetZhi || HUA_GAI[ctx.yearZhi] === targetZhi) tags.add("华盖");
  if (JIANG_XING[ctx.dayZhi] === targetZhi || JIANG_XING[ctx.yearZhi] === targetZhi) tags.add("将星");
  if (JIE_SHA[ctx.dayZhi] === targetZhi || JIE_SHA[ctx.yearZhi] === targetZhi) tags.add("劫煞");
  if (WANG_SHEN[ctx.dayZhi] === targetZhi || WANG_SHEN[ctx.yearZhi] === targetZhi) tags.add("亡神");
  if (HONG_LUAN[ctx.yearZhi] === targetZhi) tags.add("红鸾");
  if (TIAN_XI[ctx.yearZhi] === targetZhi) tags.add("天喜");
  if (GU_CHEN[ctx.yearZhi] === targetZhi) tags.add("孤辰");
  if (GUA_SU[ctx.yearZhi] === targetZhi) tags.add("寡宿");

  // 3. 日柱特煞与空亡
  if (isDayPillar) {
    if (KUI_GANG.has(gz)) tags.add("魁罡");
    if (YIN_CHA_YANG_CUO.has(gz)) tags.add("阴差阳错");
    if (SHI_E_DA_BAI.has(gz)) tags.add("十恶大败");
  } else if (ctx.dayXunKong && ctx.dayXunKong.includes(targetZhi)) {
    tags.add("空亡");
  }

  return Array.from(tags);
}
