import type { BirthProfile } from "../../types";
import { resolveExactSolarAndPillars } from "../baziZiweiEngine";
import type { EngineResult } from "./jinkoujueEngine";

// 河洛理数天干配数（戊一乙癸二，庚三辛四同，壬甲从六数，丁七丙八宫，己九无差别）
const GAN_NUM: Record<string, number> = {
  戊: 1, 乙: 2, 癸: 2, 庚: 3, 辛: 4, 壬: 6, 甲: 6, 丁: 7, 丙: 8, 己: 9,
};
// 地支配数（亥子一六水，寅卯三八木，巳午二七火，申酉四九金，辰戌丑未五十土）
const ZHI_NUMS: Record<string, [number, number]> = {
  子: [1, 6], 亥: [1, 6],
  午: [2, 7], 巳: [2, 7],
  寅: [3, 8], 卯: [3, 8],
  申: [4, 9], 酉: [4, 9],
  辰: [5, 10], 戌: [5, 10], 丑: [5, 10], 未: [5, 10],
};

// 洛书数配后天八卦：1坎 2坤 3震 4巽 6乾 7兑 8艮 9离
const TRIGRAMS: Record<number, { name: string; symbol: string; nature: string; lines: [number, number, number] }> = {
  1: { name: "坎", symbol: "☵", nature: "水", lines: [0, 1, 0] },
  2: { name: "坤", symbol: "☷", nature: "地", lines: [0, 0, 0] },
  3: { name: "震", symbol: "☳", nature: "雷", lines: [1, 0, 0] },
  4: { name: "巽", symbol: "☴", nature: "风", lines: [0, 1, 1] },
  6: { name: "乾", symbol: "☰", nature: "天", lines: [1, 1, 1] },
  7: { name: "兑", symbol: "☱", nature: "泽", lines: [1, 1, 0] },
  8: { name: "艮", symbol: "☶", nature: "山", lines: [0, 0, 1] },
  9: { name: "离", symbol: "☲", nature: "火", lines: [1, 0, 1] },
};

// 64 卦名称表（键为 `${upper}-${lower}`，按洛书数 1,2,3,4,6,7,8,9）
const HEX_NAMES: Record<string, string> = {
  "6-6": "乾为天", "6-7": "天泽履", "6-9": "天火同人", "6-3": "天雷无妄", "6-4": "天风姤", "6-1": "天水讼", "6-8": "天山遁", "6-2": "天地否",
  "7-6": "泽天夬", "7-7": "兑为泽", "7-9": "泽火革", "7-3": "泽雷随", "7-4": "泽风大过", "7-1": "泽水困", "7-8": "泽山咸", "7-2": "泽地萃",
  "9-6": "火天大有", "9-7": "火泽睽", "9-9": "离为火", "9-3": "火雷噬嗑", "9-4": "火风鼎", "9-1": "火水未济", "9-8": "火山旅", "9-2": "火地晋",
  "3-6": "雷天大壮", "3-7": "雷泽归妹", "3-9": "雷火丰", "3-3": "震为雷", "3-4": "雷风恒", "3-1": "雷水解", "3-8": "雷山小过", "3-2": "雷地豫",
  "4-6": "风天小畜", "4-7": "风泽中孚", "4-9": "风火家人", "4-3": "风雷益", "4-4": "巽为风", "4-1": "风水涣", "4-8": "风山渐", "4-2": "风地观",
  "1-6": "水天需", "1-7": "水泽节", "1-9": "水火既济", "1-3": "水雷屯", "1-4": "水风井", "1-1": "坎为水", "1-8": "水山蹇", "1-2": "水地比",
  "8-6": "山天大畜", "8-7": "山泽损", "8-9": "山火贲", "8-3": "山雷颐", "8-4": "山风蛊", "8-1": "山水蒙", "8-8": "艮为山", "8-2": "山地剥",
  "2-6": "地天泰", "2-7": "地泽临", "2-9": "地火明夷", "2-3": "地雷复", "2-4": "地风升", "2-1": "地水师", "2-8": "地山谦", "2-2": "坤为地",
};

const YAO_LABELS = ["初爻", "二爻", "三爻", "四爻", "五爻", "上爻"];

function linesToTrigramNum(lines: [number, number, number]): number {
  for (const [k, v] of Object.entries(TRIGRAMS)) {
    if (v.lines[0] === lines[0] && v.lines[1] === lines[1] && v.lines[2] === lines[2]) {
      return Number(k);
    }
  }
  return 6;
}

function reduceToBagua(sum: number, isYangYear: boolean, isMale: boolean): number {
  let rem = sum % 25;
  if (rem === 0) rem = 25;
  while (rem > 9) {
    rem = rem % 10 === 0 ? Math.floor(rem / 10) : rem % 10;
  }
  if (rem === 5) {
    // 河洛五寄宫法：阳男阴女寄艮(8)，阴男阳女寄坤(2)
    return (isYangYear && isMale) || (!isYangYear && !isMale) ? 8 : 2;
  }
  return rem;
}

export function calculateHeluoOffline(params: {
  profile: BirthProfile;
  question: string;
  target_year?: number;
}): EngineResult {
  const exact = resolveExactSolarAndPillars({
    solar_date: params.profile.solar_date,
    time_str: params.profile.time_str || "12:00",
    longitude: params.profile.longitude,
    timezone: params.profile.timezone,
    dst_preference: params.profile.dst_preference,
    use_true_solar_time: params.profile.use_true_solar_time !== false,
  });
  const y = exact.tstYear;
  const targetYear = params.target_year || new Date().getFullYear();

  const pillars = [
    exact.ecAstro.getYear(),
    exact.ecAstro.getMonth(),
    exact.ecTst.getDay(),
    exact.ecTst.getTime(),
  ];
  const gans = pillars.map((p) => p[0]);
  const zhis = pillars.map((p) => p[1]);

  let tianSum = 0; // 天数（奇数和）
  let diSum = 0;   // 地数（偶数和）
  for (const g of gans) {
    const n = GAN_NUM[g] || 1;
    if (n % 2 === 1) tianSum += n;
    else diSum += n;
  }
  for (const z of zhis) {
    const [a, b] = ZHI_NUMS[z] || [1, 6];
    if (a % 2 === 1) tianSum += a; else diSum += a;
    if (b % 2 === 1) tianSum += b; else diSum += b;
  }

  const isYangYear = ["甲", "丙", "戊", "庚", "壬"].includes(gans[0]);
  const isMale = params.profile.gender === "male";

  const tianGua = reduceToBagua(tianSum, isYangYear, isMale);
  const diGua = reduceToBagua(diSum, isYangYear, isMale);

  // 阳男阴女：天数在上、地数在下；阴男阳女：地数在上、天数在下
  const yangOrder = (isYangYear && isMale) || (!isYangYear && !isMale);
  const preUpper = yangOrder ? tianGua : diGua;
  const preLower = yangOrder ? diGua : tianGua;
  const preHexName = HEX_NAMES[`${preUpper}-${preLower}`] || "乾为天";

  // 推元堂爻（由时支序号与阴阳爻推演 1..6）
  const hourBranchIdx = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"].indexOf(zhis[3]);
  const yuanTangYao = ((Math.max(0, hourBranchIdx) + (tianSum + diSum)) % 6) + 1; // 1..6

  // 变元堂爻并上下易位得后天命卦
  const preLines = [...TRIGRAMS[preLower].lines, ...TRIGRAMS[preUpper].lines];
  const postLines = [...preLines];
  postLines[yuanTangYao - 1] = postLines[yuanTangYao - 1] === 1 ? 0 : 1;
  // 上下互易
  const postUpper = linesToTrigramNum([postLines[0], postLines[1], postLines[2]]);
  const postLower = linesToTrigramNum([postLines[3], postLines[4], postLines[5]]);
  const postHexName = HEX_NAMES[`${postUpper}-${postLower}`] || "地天泰";

  // 计算先天大运总岁数（阳爻 9 岁、阴爻 6 岁）
  const preTotalYears = preLines.reduce((acc, l) => acc + (l === 1 ? 9 : 6), 0);
  const nominalAge = Math.max(1, targetYear - (y || 1995) + 1);
  const inPostStage = nominalAge > preTotalYears;
  const activeStage = inPostStage ? "后天命卦大运期" : "先天命卦大运期";

  // 流年卦（按虚岁落入当前活跃命卦的某爻变化）
  const annualLines = inPostStage ? [...postLines] : [...preLines];
  const annualYaoIdx = (nominalAge - 1) % 6;
  annualLines[annualYaoIdx] = annualLines[annualYaoIdx] === 1 ? 0 : 1;
  const annLower = linesToTrigramNum([annualLines[0], annualLines[1], annualLines[2]]);
  const annUpper = linesToTrigramNum([annualLines[3], annualLines[4], annualLines[5]]);
  const annualHexName = HEX_NAMES[`${annUpper}-${annLower}`] || preHexName;

  const contextJson: Record<string, unknown> = {
    system: "河洛理数",
    question: params.question,
    profile_name: params.profile.name,
    gender: isMale ? "男" : "女",
    sizhu: pillars.join(" "),
    tian_sum: tianSum,
    di_sum: diSum,
    pre_hex: {
      name: preHexName,
      upper: `${TRIGRAMS[preUpper].name}${TRIGRAMS[preUpper].symbol}`,
      lower: `${TRIGRAMS[preLower].name}${TRIGRAMS[preLower].symbol}`,
      total_years: preTotalYears,
    },
    yuan_tang_yao: `${YAO_LABELS[yuanTangYao - 1]}（第 ${yuanTangYao} 爻）`,
    post_hex: {
      name: postHexName,
      upper: `${TRIGRAMS[postUpper].name}${TRIGRAMS[postUpper].symbol}`,
      lower: `${TRIGRAMS[postLower].name}${TRIGRAMS[postLower].symbol}`,
    },
    target_year: targetYear,
    nominal_age: nominalAge,
    active_stage: activeStage,
    annual_hex: {
      name: annualHexName,
      active_yao: YAO_LABELS[annualYaoIdx],
    },
  };

  const offlineMarkdown = [
    "### 河洛理数 · 离线先天/后天命卦",
    `- **命主信息**：${params.profile.name}（${isMale ? "乾造" : "坤造"} · 四柱：${pillars.join(" ")}）`,
    `- **河洛天地数**：天数 **${tianSum}**（${TRIGRAMS[tianGua].name}） ｜ 地数 **${diSum}**（${TRIGRAMS[diGua].name}）`,
    `- **先天命卦**：**${preHexName}**（上${TRIGRAMS[preUpper].name}${TRIGRAMS[preUpper].symbol}下${TRIGRAMS[preLower].name}${TRIGRAMS[preLower].symbol} · 管运 ${preTotalYears} 岁）`,
    `- **元堂动爻**：**${YAO_LABELS[yuanTangYao - 1]}**（元堂变爻易位成后天）`,
    `- **后天命卦**：**${postHexName}**（上${TRIGRAMS[postUpper].name}${TRIGRAMS[postUpper].symbol}下${TRIGRAMS[postLower].name}${TRIGRAMS[postLower].symbol}）`,
    `- **${targetYear} 年（虚岁 ${nominalAge}）**：当前行 **${activeStage}** · 流年卦 **${annualHexName}**（值${YAO_LABELS[annualYaoIdx]}）`,
    "",
    "> 提示：以上为本地离线河洛命卦排盘，可点击上方「AI 深度解读」结合《周易》卦爻辞与河洛理数细断一生格局与流年运势。",
  ].join("\n");

  return { contextJson, offlineMarkdown };
}
