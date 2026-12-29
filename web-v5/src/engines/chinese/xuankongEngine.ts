import type { EngineResult } from "./jinkoujueEngine";

export interface MountainInfo {
  name: string;
  opposite: string;
  palace: number; // 洛书宫位 1..9 (不含5)
  yuanLong: "地" | "天" | "人";
  polarity: 1 | -1; // 1=阳(顺飞), -1=阴(逆飞)
}

// 二十四山（按洛书八宫、每宫地/天/人三元龙与玄空阴阳顺逆）
export const TWENTY_FOUR_MOUNTAINS: MountainInfo[] = [
  // 坎1宫（壬子癸）
  { name: "壬", opposite: "丙", palace: 1, yuanLong: "地", polarity: 1 },
  { name: "子", opposite: "午", palace: 1, yuanLong: "天", polarity: -1 },
  { name: "癸", opposite: "丁", palace: 1, yuanLong: "人", polarity: -1 },
  // 艮8宫（丑艮寅）
  { name: "丑", opposite: "未", palace: 8, yuanLong: "地", polarity: -1 },
  { name: "艮", opposite: "坤", palace: 8, yuanLong: "天", polarity: 1 },
  { name: "寅", opposite: "申", palace: 8, yuanLong: "人", polarity: 1 },
  // 震3宫（甲卯乙）
  { name: "甲", opposite: "庚", palace: 3, yuanLong: "地", polarity: 1 },
  { name: "卯", opposite: "酉", palace: 3, yuanLong: "天", polarity: -1 },
  { name: "乙", opposite: "辛", palace: 3, yuanLong: "人", polarity: -1 },
  // 巽4宫（辰巽巳）
  { name: "辰", opposite: "戌", palace: 4, yuanLong: "地", polarity: -1 },
  { name: "巽", opposite: "乾", palace: 4, yuanLong: "天", polarity: 1 },
  { name: "巳", opposite: "亥", palace: 4, yuanLong: "人", polarity: 1 },
  // 离9宫（丙午丁）
  { name: "丙", opposite: "壬", palace: 9, yuanLong: "地", polarity: 1 },
  { name: "午", opposite: "子", palace: 9, yuanLong: "天", polarity: -1 },
  { name: "丁", opposite: "癸", palace: 9, yuanLong: "人", polarity: -1 },
  // 坤2宫（未坤申）
  { name: "未", opposite: "丑", palace: 2, yuanLong: "地", polarity: -1 },
  { name: "坤", opposite: "艮", palace: 2, yuanLong: "天", polarity: 1 },
  { name: "申", opposite: "寅", palace: 2, yuanLong: "人", polarity: 1 },
  // 兑7宫（庚酉辛）
  { name: "庚", opposite: "甲", palace: 7, yuanLong: "地", polarity: 1 },
  { name: "酉", opposite: "卯", palace: 7, yuanLong: "天", polarity: -1 },
  { name: "辛", opposite: "乙", palace: 7, yuanLong: "人", polarity: -1 },
  // 乾6宫（戌乾亥）
  { name: "戌", opposite: "辰", palace: 6, yuanLong: "地", polarity: -1 },
  { name: "乾", opposite: "巽", palace: 6, yuanLong: "天", polarity: 1 },
  { name: "亥", opposite: "巳", palace: 6, yuanLong: "人", polarity: 1 },
];

export const STAR_META: Record<number, { name: string; element: string; nature: string }> = {
  1: { name: "一白贪狼", element: "水", nature: "吉 · 桃花文昌人缘" },
  2: { name: "二黑巨门", element: "土", nature: "凶 · 病符郁滞（九运退气）" },
  3: { name: "三碧禄存", element: "木", nature: "凶 · 口舌是非争讼" },
  4: { name: "四绿文曲", element: "木", nature: "平 · 文昌科名桃花" },
  5: { name: "五黄廉贞", element: "土", nature: "大凶 · 灾煞阻滞宜静" },
  6: { name: "六白武曲", element: "金", nature: "吉 · 权贵驿马偏财" },
  7: { name: "七赤破军", element: "金", nature: "凶 · 破财口舌肃杀" },
  8: { name: "八白左辅", element: "土", nature: "吉 · 退气财星仍主稳财" },
  9: { name: "九紫右弼", element: "火", nature: "大吉 · 九运当旺喜庆主星" },
};

const PALACE_INFO: Record<number, { name: string; direction: string; trigram: string }> = {
  4: { name: "巽四宫", direction: "东南", trigram: "巽" },
  9: { name: "离九宫", direction: "正南", trigram: "离" },
  2: { name: "坤二宫", direction: "西南", trigram: "坤" },
  3: { name: "震三宫", direction: "正东", trigram: "震" },
  5: { name: "中五宫", direction: "中宫", trigram: "中" },
  7: { name: "兑七宫", direction: "正西", trigram: "兑" },
  8: { name: "艮八宫", direction: "东北", trigram: "艮" },
  1: { name: "坎一宫", direction: "正北", trigram: "坎" },
  6: { name: "乾六宫", direction: "西北", trigram: "乾" },
};

// 洛书九宫飞布次序
const LUOSHU_ORDER = [5, 6, 7, 8, 9, 1, 2, 3, 4];

// 显示用 3x3 洛书布局（上南下北、左东右西）
const GRID_DISPLAY_ORDER = [4, 9, 2, 3, 5, 7, 8, 1, 6];

function flyStars(centerStar: number, direction: 1 | -1): Record<number, number> {
  const result: Record<number, number> = {};
  for (let i = 0; i < 9; i += 1) {
    const palace = LUOSHU_ORDER[i];
    const star = (((centerStar - 1 + direction * i) % 9) + 9) % 9 + 1;
    result[palace] = star;
  }
  return result;
}

function getPolarityForStar(star: number, yuanLong: "地" | "天" | "人", fallbackPolarity: 1 | -1): 1 | -1 {
  if (star === 5) return fallbackPolarity;
  const match = TWENTY_FOUR_MOUNTAINS.find((m) => m.palace === star && m.yuanLong === yuanLong);
  return match ? match.polarity : fallbackPolarity;
}

// 三元九运公历起止年份对照（标准 20 年一运）
export const XUANKONG_PERIOD_YEAR_RANGES: Record<number, { start: number; end: number; label: string }> = {
  1: { start: 1864, end: 1883, label: "上元一运（1864–1883）" },
  2: { start: 1884, end: 1903, label: "上元二运（1884–1903）" },
  3: { start: 1904, end: 1923, label: "上元三运（1904–1923）" },
  4: { start: 1924, end: 1943, label: "中元四运（1924–1943）" },
  5: { start: 1944, end: 1963, label: "中元五运（1944–1963）" },
  6: { start: 1964, end: 1983, label: "中元六运（1964–1983）" },
  7: { start: 1984, end: 2003, label: "下元七运（1984–2003）" },
  8: { start: 2004, end: 2023, label: "下元八运（2004–2023）" },
  9: { start: 2024, end: 2043, label: "下元九运（2024–2043）" },
};

export function getXuankongPeriodForBuildYear(buildYear: number): number | null {
  if (!Number.isInteger(buildYear)) return null;
  for (let p = 1; p <= 9; p += 1) {
    const r = XUANKONG_PERIOD_YEAR_RANGES[p];
    if (buildYear >= r.start && buildYear <= r.end) return p;
  }
  return null;
}

// 二十四山标准罗盘方位角中心（0°=正北子，顺时针每山 15°）
export const COMPASS_MOUNTAIN_ORDER: ReadonlyArray<string> = [
  "子", "癸", "丑", "艮", "寅", "甲", "卯", "乙",
  "辰", "巽", "巳", "丙", "午", "丁", "未", "坤",
  "申", "庚", "酉", "辛", "戌", "乾", "亥", "壬",
];

export function mountainFromCompassDegree(deg: number): string | null {
  if (!Number.isFinite(deg) || deg < 0 || deg >= 360) return null;
  const shifted = (deg + 7.5) % 360;
  const idx = Math.floor(shifted / 15) % 24;
  return COMPASS_MOUNTAIN_ORDER[idx] ?? null;
}

export function getPalaceDirectionForMountain(mountainName: string): string {
  const m = TWENTY_FOUR_MOUNTAINS.find((x) => x.name === mountainName);
  return m ? PALACE_INFO[m.palace]?.direction || "" : "";
}

export function calculateXuankongOffline(params: {
  question: string;
  period?: number; // 1..9，严禁静默乱改非法值；strict 模式下必填
  facing_mountain?: string; // 向首二十四山之一；strict 模式下必填
  year?: number;
  strict?: boolean;
}): EngineResult {
  if (params.strict) {
    if (params.period === undefined || params.period === null) {
      throw new Error("玄空飞星必填建筑落成元运（1–9 运），严禁默认套用九运。");
    }
    if (!params.facing_mountain || !params.facing_mountain.trim()) {
      throw new Error("玄空飞星必填实测二十四山坐向，严禁默认套用午向（坐子向午）。");
    }
  }
  if (
    params.period !== undefined &&
    (!Number.isInteger(params.period) || params.period < 1 || params.period > 9)
  ) {
    throw new Error(`玄空元运必须为 1–9 的整数，收到非法值：${String(params.period)}。`);
  }
  if (
    params.facing_mountain !== undefined &&
    !TWENTY_FOUR_MOUNTAINS.some((m) => m.name === params.facing_mountain)
  ) {
    throw new Error(`未知的二十四山向首「${params.facing_mountain}」，请核对实测坐向。`);
  }
  if (
    params.year !== undefined &&
    (!Number.isInteger(params.year) || params.year < 1864 || params.year > 2100)
  ) {
    throw new Error(`流年年份必须为 1864–2100 的整数，收到非法值：${String(params.year)}。`);
  }

  const period = params.period ?? 9;
  const year = params.year ?? new Date().getFullYear();
  const facing =
    TWENTY_FOUR_MOUNTAINS.find((m) => m.name === params.facing_mountain) ||
    TWENTY_FOUR_MOUNTAINS.find((m) => m.name === "午")!;
  const sitting = TWENTY_FOUR_MOUNTAINS.find((m) => m.name === facing.opposite)!;

  // 1. 运盘（元运星入中顺飞）
  const baseChart = flyStars(period, 1);

  // 2. 山盘（坐宫运星入中，按坐山三元龙定顺逆）
  const mountainCenter = baseChart[sitting.palace];
  const mountainDir = getPolarityForStar(mountainCenter, sitting.yuanLong, sitting.polarity);
  const mountainChart = flyStars(mountainCenter, mountainDir);

  // 3. 向盘（向宫运星入中，按向首三元龙定顺逆）
  const facingCenter = baseChart[facing.palace];
  const facingDir = getPolarityForStar(facingCenter, facing.yuanLong, facing.polarity);
  const facingChart = flyStars(facingCenter, facingDir);

  // 4. 流年飞星（2026 丙午年一白入中，逐年逆推）
  const annualOffset = (year - 2026) % 9;
  const annualCenter = (((1 - annualOffset) % 9) + 9) % 9 || 9;
  const annualChart = flyStars(annualCenter, 1);

  // 5. 格局定性
  const mAtSitting = mountainChart[sitting.palace] === period;
  const fAtFacing = facingChart[facing.palace] === period;
  const mAtFacing = mountainChart[facing.palace] === period;
  const fAtSitting = facingChart[sitting.palace] === period;

  let pattern = "平局（宜依宫位组合调理）";
  if (mAtSitting && fAtFacing) {
    pattern = "旺山旺向（丁财两旺上吉格）";
  } else if (mAtFacing && fAtFacing) {
    pattern = "双星会向（利财旺向，坐山宜实）";
  } else if (mAtSitting && fAtSitting) {
    pattern = "双星会坐（利丁旺人，向首宜开阔）";
  } else if (mAtFacing && fAtSitting) {
    pattern = "上山下水（丁财失位，须借水势与开门化解）";
  }

  const palaces = GRID_DISPLAY_ORDER.map((p) => ({
    palace_num: p,
    palace: PALACE_INFO[p].name,
    direction: PALACE_INFO[p].direction,
    base_star: baseChart[p],
    mountain_star: mountainChart[p],
    facing_star: facingChart[p],
    annual_star: annualChart[p],
    annual_name: STAR_META[annualChart[p]].name,
    is_sitting: p === sitting.palace,
    is_facing: p === facing.palace,
  }));

  const contextJson: Record<string, unknown> = {
    system: "玄空飞星风水",
    question: params.question,
    period: `${period}运`,
    year,
    sitting_mountain: `${sitting.name}山（${sitting.yuanLong}元龙）`,
    facing_mountain: `${facing.name}向（${facing.yuanLong}元龙）`,
    chart_title: `${period}运 · 坐${sitting.name}向${facing.name}`,
    pattern,
    mountain_center: `${mountainCenter}（${mountainDir === 1 ? "顺飞" : "逆飞"}）`,
    facing_center: `${facingCenter}（${facingDir === 1 ? "顺飞" : "逆飞"}）`,
    annual_center: `${STAR_META[annualCenter].name}入中`,
    palaces,
  };

  const offlineMarkdown = [
    "### 玄空飞星风水 · 离线九宫排盘",
    `- **宅运坐向**：第 ${period} 运 · **坐${sitting.name}向${facing.name}**（${sitting.yuanLong}元龙）`,
    `- **飞星格局**：**${pattern}**`,
    `- **${year} 流年飞星**：${STAR_META[annualCenter].name}入中`,
    "",
    "| 宫位（方位） | 山星 | 向星 | 运星 | 流年飞星 | 标记 |",
    "| --- | :---: | :---: | :---: | --- | --- |",
    ...palaces.map(
      (p) =>
        `| ${p.palace}（${p.direction}） | **${p.mountain_star}** | **${p.facing_star}** | ${p.base_star} | ${p.annual_name} | ${p.is_sitting ? "坐山" : p.is_facing ? "向首" : "-"} |`
    ),
    "",
    "> 提示：以上为本地离线玄空三盘排布，可点击上方「AI 深度解读」分析门房灶布局与流年五黄/二黑化解方案。",
  ].join("\n");

  return { contextJson, offlineMarkdown };
}
