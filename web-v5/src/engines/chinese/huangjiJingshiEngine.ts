import type { EngineResult } from "./jinkoujueEngine";

// 十二辟卦（配子丑寅卯辰巳午未申酉戌亥十二会）
const TWELVE_HUI: Array<{ branch: string; hui_no: number; gua: string; years_range: string }> = [
  { branch: "子", hui_no: 1, gua: "地雷复", years_range: "开天之会" },
  { branch: "丑", hui_no: 2, gua: "地泽临", years_range: "辟地之会" },
  { branch: "寅", hui_no: 3, gua: "地天泰", years_range: "生人之会" },
  { branch: "卯", hui_no: 4, gua: "雷天大壮", years_range: "盛壮之会" },
  { branch: "辰", hui_no: 5, gua: "泽天夬", years_range: "决盛之会" },
  { branch: "巳", hui_no: 6, gua: "乾为天", years_range: "纯阳之会" },
  { branch: "午", hui_no: 7, gua: "天风姤", years_range: "一阴初生（现今所处午会）" },
  { branch: "未", hui_no: 8, gua: "天山遁", years_range: "退藏之会" },
  { branch: "申", hui_no: 9, gua: "天地否", years_range: "闭塞之会" },
  { branch: "酉", hui_no: 10, gua: "风地观", years_range: "观省之会" },
  { branch: "戌", hui_no: 11, gua: "山地剥", years_range: "闭物之会" },
  { branch: "亥", hui_no: 12, gua: "坤为地", years_range: "混沌复归之会" },
];

// 邵雍《皇极经世书》先天六十卦序列（六十四卦去乾、坤、坎、离四正卦，按圆图左升右降序）
export const HUANGJI_60_HEXAGRAMS: string[] = [
  "地雷复", "山雷颐", "水雷屯", "风雷益", "震为雷", "火雷噬嗑", "泽雷随", "天雷无妄",
  "地火明夷", "山火贲", "水火既济", "风火家人", "雷火丰", "泽火革", "天火同人", "地泽临",
  "山泽损", "水泽节", "风泽中孚", "雷泽归妹", "火泽睽", "兑为泽", "天泽履", "地天泰",
  "山天大畜", "水天需", "风天小畜", "雷天大壮", "火天大有", "泽天夬", "天风姤", "泽风大过",
  "火风鼎", "雷风恒", "巽为风", "水风井", "山风蛊", "地风升", "天水讼", "泽水困",
  "火水未济", "雷水解", "风水涣", "山水蒙", "地水师", "天山遁", "泽山咸", "火山旅",
  "雷山小过", "风山渐", "水山蹇", "艮为山", "地山谦", "天地否", "泽地萃", "火地晋",
  "雷地豫", "风地观", "水地比", "山地剥",
];

// 传统基准：1984 甲子年入午会大过运→鼎卦值世（1984-2043 为「火风鼎」值世/60年甲子周期），1984 值年卦起「火风鼎」（索引 32）
const EPOCH_YEAR_1984 = 1984;
const EPOCH_HEX_INDEX = 32; // 火风鼎
export const HUANGJI_SUPPORTED_MIN_YEAR = 1;
export const HUANGJI_SUPPORTED_MAX_YEAR = 3000;
const WUHUI_START = -5596; // 近似传统推演午会起点（公元前 5597 年，天文年份 -5596），午会区间约 -5596..5203
const HUI_YEARS = 10800;
const YUN_YEARS = 360;
const SHI_YEARS = 30;

const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

function yearGanZhi(year: number): string {
  const offset = ((year - 4) % 60 + 60) % 60;
  return `${STEMS[offset % 10]}${BRANCHES[offset % 12]}`;
}

export function calculateHuangjiJingshiOffline(params: {
  target_year: number;
  question: string;
}): EngineResult {
  const year = Number.isFinite(params.target_year) ? Math.trunc(params.target_year) : new Date().getFullYear();
  const inSupportedRange = year >= HUANGJI_SUPPORTED_MIN_YEAR && year <= HUANGJI_SUPPORTED_MAX_YEAR;

  // 依邵雍《皇极经世书》：尧甲辰年（公元前 2357 年，天文年份 -2356）为午会基准，每会 10800 年、每运 360 年、每世 30 年
  const yearsSinceWuhui = year - WUHUI_START;
  const huiDelta = Math.floor(yearsSinceWuhui / HUI_YEARS);
  const huiIndex = ((6 + huiDelta) % 12 + 12) % 12;
  const huiInfo = TWELVE_HUI[huiIndex];
  const yearsInCurrentHui = ((yearsSinceWuhui % HUI_YEARS) + HUI_YEARS) % HUI_YEARS;

  const yunInHui = Math.floor(yearsInCurrentHui / YUN_YEARS) + 1; // 1..30
  const shiInYun = Math.floor((yearsInCurrentHui % YUN_YEARS) / SHI_YEARS) + 1; // 1..12
  const yearInShi = (yearsInCurrentHui % SHI_YEARS) + 1; // 1..30
  const rangeWarning = inSupportedRange
    ? null
    : `输入年份 ${year} 超出已核验支持范围（公元 ${HUANGJI_SUPPORTED_MIN_YEAR}–${HUANGJI_SUPPORTED_MAX_YEAR} 年·午会区间），仅作周期推演参考，不作为历史历元标准。`;

  // 世卦（60年一大世/两世合卦，1984-2043 为「火风鼎」；1924-1983 为「泽风大过」；2044-2103 为「雷风恒」）
  const cycle60Delta = Math.floor((year - EPOCH_YEAR_1984) / 60);
  const shiGuaIdx = ((EPOCH_HEX_INDEX + cycle60Delta) % 60 + 60) % 60;
  const shiGua = HUANGJI_60_HEXAGRAMS[shiGuaIdx];

  // 十年卦（每 10 年换一卦，60 年内对应 6 爻变卦位次 1..6）
  const offsetIn60 = ((year - EPOCH_YEAR_1984) % 60 + 60) % 60;
  const xunIndex = Math.floor(offsetIn60 / 10); // 0..5
  const xunGua = HUANGJI_60_HEXAGRAMS[(shiGuaIdx + xunIndex) % 60];

  // 值年卦（每年一卦，依先天六十卦顺推，1984 甲子年对应火风鼎）
  const yearGuaIdx = ((EPOCH_HEX_INDEX + (year - EPOCH_YEAR_1984)) % 60 + 60) % 60;
  const yearGua = HUANGJI_60_HEXAGRAMS[yearGuaIdx];
  const prevYearGua = HUANGJI_60_HEXAGRAMS[(yearGuaIdx + 59) % 60];
  const nextYearGua = HUANGJI_60_HEXAGRAMS[(yearGuaIdx + 1) % 60];

  const gz = yearGanZhi(year);

  const summaryZh = [
    `【皇极经世】推演年份：${year}年（${gz}年）｜历元基准：邵雍《皇极经世书》午会·1984甲子入鼎卦派（支持范围：公元${HUANGJI_SUPPORTED_MIN_YEAR}–${HUANGJI_SUPPORTED_MAX_YEAR}年）`,
    `元会运世：第${huiInfo.hui_no}会【${huiInfo.branch}会·${huiInfo.gua}】 → 第${yunInHui}运 → 第${shiInYun}世第${yearInShi}年`,
    `六十甲子世卦（${EPOCH_YEAR_1984 + cycle60Delta * 60}–${EPOCH_YEAR_1984 + cycle60Delta * 60 + 59}）：【${shiGua}】`,
    `十年旬卦（第${xunIndex + 1}旬·顺推口径）：【${xunGua}】｜值年卦：【${yearGua}】（前年：${prevYearGua}，次年：${nextYearGua}）`,
    ...(rangeWarning ? [`【范围提示】${rangeWarning}`] : []),
  ].join("\n");

  const offlineMarkdown = [
    `## 皇极经世 · 元会运世与值年卦`,
    ``,
    `- **推演年份**：${year} 年（干支：\`${gz}\`）`,
    `- **历元与支持范围**：邵雍《皇极经世书》先天六十卦圆图去四正卦（乾坤坎离）法，以 1984 甲子年入「火风鼎」为六十甲子世卦基准；已核验支持范围：**公元 ${HUANGJI_SUPPORTED_MIN_YEAR}–${HUANGJI_SUPPORTED_MAX_YEAR} 年（午会区间）**。`,
    `- **所属元会运世**：${huiInfo.branch}会（第 ${huiInfo.hui_no} 会，会卦：**${huiInfo.gua}**） · 第 ${yunInHui} 运 · 第 ${shiInYun} 世第 ${yearInShi} 年`,
    `- **大世卦（60 年）**：**${shiGua}**（${EPOCH_YEAR_1984 + cycle60Delta * 60}–${EPOCH_YEAR_1984 + cycle60Delta * 60 + 59}）`,
    `- **十年旬卦**：**${xunGua}**（第 ${xunIndex + 1} 旬）`,
    `- **值年卦**：**${yearGua}**（前后衔接：${year - 1} 年 ${prevYearGua} → ${year} 年 **${yearGua}** → ${year + 1} 年 ${nextYearGua}）`,
    ...(rangeWarning ? [``, `> **范围提示**：${rangeWarning}`] : []),
    ``,
    `> 注：皇极经世主论天地大运、时代气候与年度宏观态势，不强行替代个人八字本命细运。`,
  ].join("\n");

  return {
    contextJson: {
      system: "huangji-jingshi",
      system_name: "皇极经世",
      school: "邵雍《皇极经世书》先天六十卦值年派（1984甲子入鼎基准）",
      epoch_meta: {
        anchor_year: EPOCH_YEAR_1984,
        anchor_hexagram: "火风鼎",
        wuhui_start_astronomical: WUHUI_START,
        supported_min_year: HUANGJI_SUPPORTED_MIN_YEAR,
        supported_max_year: HUANGJI_SUPPORTED_MAX_YEAR,
        in_supported_range: inSupportedRange,
        range_warning: rangeWarning,
      },
      target_year: year,
      year_ganzhi: gz,
      hui: { no: huiInfo.hui_no, branch: huiInfo.branch, gua: huiInfo.gua, note: huiInfo.years_range },
      yun_in_hui: yunInHui,
      shi_in_yun: shiInYun,
      year_in_shi: yearInShi,
      shi_gua: shiGua,
      xun_gua: xunGua,
      year_gua: yearGua,
      prev_year_gua: prevYearGua,
      next_year_gua: nextYearGua,
      question: params.question,
      summary_zh: summaryZh,
    },
    offlineMarkdown,
  };
}
