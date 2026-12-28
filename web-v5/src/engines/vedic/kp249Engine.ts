/**
 * KP (Krishnamurti Paddhati) 1–249 报数子主星表独立离线引擎
 *
 * 严格数理规范（纯整数角秒计算，零浮点误差）：
 * 1. 全黄道 360° = 1,296,000″，分为 12 星座（每座 30° = 108,000″）与 27 星宿（每宿 13°20′00″ = 48,000″）。
 * 2. 每宿按 Vimshottari 120 年周期比例划分为 9 个不等长子分区（总计 27 × 9 = 243 段）：
 *    - Ketu (计都)   7y  →  2,800″ (0°46′40″)
 *    - Venus (金星) 20y  →  8,000″ (2°13′20″)
 *    - Sun (太阳)    6y  →  2,400″ (0°40′00″)
 *    - Moon (月亮)  10y  →  4,000″ (1°06′40″)
 *    - Mars (火星)   7y  →  2,800″ (0°46′40″)
 *    - Rahu (罗睺)  18y  →  7,200″ (2°00′00″)
 *    - Jupiter (木星)16y →  6,400″ (1°46′40″)
 *    - Saturn (土星) 19y →  7,600″ (2°06′40″)
 *    - Mercury (水星)17y →  6,800″ (1°53′20″)
 *    九段之和 = 48,000″，每宿首子主星等于该宿宿主星，并按上序循环。
 * 3. 当某子分区跨越星座边界（30° 整数倍：30°、90°、150°、210°、270°、330° 共 6 处）时，
 *    于星座边界精确切分为两号，形成 243 + 6 = 249 个编号（1–249）。
 * 4. 明确取值口径：KP 报数第一宫上升点（Horary Ascendant）取所报编号子分区的起点度分秒
 *    （start_arcsec / start_dms），独立于起盘时刻的即时上升点。
 */

export const ARCSEC_PER_DEGREE = 3600;
export const FULL_CIRCLE_ARCSEC = 360 * ARCSEC_PER_DEGREE; // 1,296,000
export const SIGN_ARCSEC = 30 * ARCSEC_PER_DEGREE; // 108,000
export const NAKSHATRA_ARCSEC = 48000; // 13°20′00″

export interface KpPlanetMeta {
  key: "ketu" | "venus" | "sun" | "moon" | "mars" | "rahu" | "jupiter" | "saturn" | "mercury";
  en: string;
  zh: string;
  label: string;
  vimshottariYears: number;
  subArcsec: number;
}

export const KP_VIMSHOTTARI_LORDS: ReadonlyArray<KpPlanetMeta> = [
  { key: "ketu", en: "Ketu", zh: "计都", label: "Ketu (计都)", vimshottariYears: 7, subArcsec: 2800 },
  { key: "venus", en: "Venus", zh: "金星", label: "Venus (金星)", vimshottariYears: 20, subArcsec: 8000 },
  { key: "sun", en: "Sun", zh: "太阳", label: "Sun (太阳)", vimshottariYears: 6, subArcsec: 2400 },
  { key: "moon", en: "Moon", zh: "月亮", label: "Moon (月亮)", vimshottariYears: 10, subArcsec: 4000 },
  { key: "mars", en: "Mars", zh: "火星", label: "Mars (火星)", vimshottariYears: 7, subArcsec: 2800 },
  { key: "rahu", en: "Rahu", zh: "罗睺", label: "Rahu (罗睺)", vimshottariYears: 18, subArcsec: 7200 },
  { key: "jupiter", en: "Jupiter", zh: "木星", label: "Jupiter (木星)", vimshottariYears: 16, subArcsec: 6400 },
  { key: "saturn", en: "Saturn", zh: "土星", label: "Saturn (土星)", vimshottariYears: 19, subArcsec: 7600 },
  { key: "mercury", en: "Mercury", zh: "水星", label: "Mercury (水星)", vimshottariYears: 17, subArcsec: 6800 },
];

const PLANET_BY_KEY: Record<KpPlanetMeta["key"], KpPlanetMeta> = Object.fromEntries(
  KP_VIMSHOTTARI_LORDS.map((p) => [p.key, p])
) as Record<KpPlanetMeta["key"], KpPlanetMeta>;

export interface KpSignMeta {
  index: number;
  en: string;
  zh: string;
  label: string;
  lordKey: KpPlanetMeta["key"];
}

export const KP_SIGNS: ReadonlyArray<KpSignMeta> = [
  { index: 0, en: "Aries", zh: "白羊座", label: "Aries (白羊)", lordKey: "mars" },
  { index: 1, en: "Taurus", zh: "金牛座", label: "Taurus (金牛)", lordKey: "venus" },
  { index: 2, en: "Gemini", zh: "双子座", label: "Gemini (双子)", lordKey: "mercury" },
  { index: 3, en: "Cancer", zh: "巨蟹座", label: "Cancer (巨蟹)", lordKey: "moon" },
  { index: 4, en: "Leo", zh: "狮子座", label: "Leo (狮子)", lordKey: "sun" },
  { index: 5, en: "Virgo", zh: "处女座", label: "Virgo (处女)", lordKey: "mercury" },
  { index: 6, en: "Libra", zh: "天秤座", label: "Libra (天秤)", lordKey: "venus" },
  { index: 7, en: "Scorpio", zh: "天蝎座", label: "Scorpio (天蝎)", lordKey: "mars" },
  { index: 8, en: "Sagittarius", zh: "射手座", label: "Sagittarius (射手)", lordKey: "jupiter" },
  { index: 9, en: "Capricorn", zh: "摩羯座", label: "Capricorn (摩羯)", lordKey: "saturn" },
  { index: 10, en: "Aquarius", zh: "水瓶座", label: "Aquarius (水瓶)", lordKey: "saturn" },
  { index: 11, en: "Pisces", zh: "双鱼座", label: "Pisces (双鱼)", lordKey: "jupiter" },
];

export const KP_NAKSHATRAS: ReadonlyArray<string> = [
  "Ashwini",
  "Bharani",
  "Krittika",
  "Rohini",
  "Mrigashira",
  "Ardra",
  "Punarvasu",
  "Pushya",
  "Ashlesha",
  "Magha",
  "Purva Phalguni",
  "Uttara Phalguni",
  "Hasta",
  "Chitra",
  "Swati",
  "Vishakha",
  "Anuradha",
  "Jyeshtha",
  "Mula",
  "Purva Ashadha",
  "Uttara Ashadha",
  "Shravana",
  "Dhanishta",
  "Shatabhisha",
  "Purva Bhadrapada",
  "Uttara Bhadrapada",
  "Revati",
];

export const KP_ASCENDANT_CHOSEN_RULE =
  "区间起点（KP 1–249 标准口径：取所报编号子分区起点度分秒作为第一宫报数上升）";

export interface Kp249Entry {
  /** KP 报数编号（1–249） */
  number: number;
  /** 星座索引（0=白羊 .. 11=双鱼） */
  sign_index: number;
  /** 与 vedicEngine 一致的星座标签，如 "Gemini (双子)" */
  sign: string;
  /** 中文星座名，如 "双子座" */
  sign_zh: string;
  /** 星座主（Sign Lord） */
  sign_lord: string;
  sign_lord_zh: string;
  /** 27 星宿索引（0..26）与名称 */
  nakshatra_index: number;
  nakshatra: string;
  /** 宿主（Star / Nakshatra Lord） */
  star_lord: string;
  star_lord_zh: string;
  /** 子主（Sub-Lord） */
  sub_lord: string;
  sub_lord_zh: string;
  /** 绝对黄经起止角秒（整数，0..1,296,000） */
  start_arcsec: number;
  end_arcsec: number;
  span_arcsec: number;
  /** 星座内起止角秒（整数，0..108,000） */
  start_in_sign_arcsec: number;
  end_in_sign_arcsec: number;
  /** 星座内起止度分秒，如 "0°00′00″" 至 "1°53′20″" */
  start_dms: string;
  end_dms: string;
  /** 绝对黄经起止度分秒，如 "60°00′00″" 至 "61°53′20″" */
  abs_start_dms: string;
  abs_end_dms: string;
  /** 明确取值：报数第一宫上升采用区间起点 */
  chosen_ascendant_arcsec: number;
  chosen_ascendant_dms: string;
  chosen_ascendant_deg: number;
  chosen_ascendant_in_sign_deg: number;
  /** 兼容旧字段名：明确指向所选报数上升绝对黄经度数 */
  degree: number;
  chosen_rule: string;
  /** 是否因跨星座边界切分产生的子段 */
  is_sign_boundary_split: boolean;
}

export function formatArcsecToDms(totalArcsec: number): string {
  const safe = Math.max(0, Math.round(totalArcsec));
  const deg = Math.floor(safe / 3600);
  const rem = safe % 3600;
  const min = Math.floor(rem / 60);
  const sec = rem % 60;
  const pad2 = (n: number) => String(n).padStart(2, "0");
  return `${deg}°${pad2(min)}′${pad2(sec)}″`;
}

function buildKp249Table(): ReadonlyArray<Kp249Entry> {
  const rows: Kp249Entry[] = [];
  let number = 1;

  for (let nakIdx = 0; nakIdx < 27; nakIdx++) {
    const nakStart = nakIdx * NAKSHATRA_ARCSEC;
    const starLordIdx = nakIdx % 9;
    const starLord = KP_VIMSHOTTARI_LORDS[starLordIdx];
    const nakName = KP_NAKSHATRAS[nakIdx];
    let cursor = nakStart;

    for (let step = 0; step < 9; step++) {
      const subLord = KP_VIMSHOTTARI_LORDS[(starLordIdx + step) % 9];
      const segStart = cursor;
      const segEnd = cursor + subLord.subArcsec;
      cursor = segEnd;

      const startSignIdx = Math.floor(segStart / SIGN_ARCSEC);
      const endSignIdx = Math.floor((segEnd - 1) / SIGN_ARCSEC);

      const pushSegment = (sArc: number, eArc: number, signIdx: number, isSplit: boolean) => {
        const signMeta = KP_SIGNS[signIdx];
        const signLord = PLANET_BY_KEY[signMeta.lordKey];
        const signBase = signIdx * SIGN_ARCSEC;
        const startInSign = sArc - signBase;
        const endInSign = eArc - signBase;

        rows.push({
          number: number++,
          sign_index: signIdx,
          sign: signMeta.label,
          sign_zh: signMeta.zh,
          sign_lord: signLord.label,
          sign_lord_zh: signLord.zh,
          nakshatra_index: nakIdx,
          nakshatra: nakName,
          star_lord: starLord.label,
          star_lord_zh: starLord.zh,
          sub_lord: subLord.label,
          sub_lord_zh: subLord.zh,
          start_arcsec: sArc,
          end_arcsec: eArc,
          span_arcsec: eArc - sArc,
          start_in_sign_arcsec: startInSign,
          end_in_sign_arcsec: endInSign,
          start_dms: formatArcsecToDms(startInSign),
          end_dms: formatArcsecToDms(endInSign),
          abs_start_dms: formatArcsecToDms(sArc),
          abs_end_dms: formatArcsecToDms(eArc),
          chosen_ascendant_arcsec: sArc,
          chosen_ascendant_dms: formatArcsecToDms(startInSign),
          chosen_ascendant_deg: Number((sArc / ARCSEC_PER_DEGREE).toFixed(4)),
          chosen_ascendant_in_sign_deg: Number((startInSign / ARCSEC_PER_DEGREE).toFixed(4)),
          degree: Number((sArc / ARCSEC_PER_DEGREE).toFixed(4)),
          chosen_rule: KP_ASCENDANT_CHOSEN_RULE,
          is_sign_boundary_split: isSplit,
        });
      };

      if (startSignIdx === endSignIdx) {
        pushSegment(segStart, segEnd, startSignIdx, false);
      } else {
        const boundary = (startSignIdx + 1) * SIGN_ARCSEC;
        pushSegment(segStart, boundary, startSignIdx, true);
        pushSegment(boundary, segEnd, endSignIdx, true);
      }
    }
  }

  return Object.freeze(rows);
}

export const KP_249_TABLE: ReadonlyArray<Kp249Entry> = buildKp249Table();

/**
 * 严格解析 KP 1–249 输入（拒绝空串、小数、非数字字符、越界值）
 */
export function parseKp249Input(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isInteger(raw) && raw >= 1 && raw <= 249 ? raw : null;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isInteger(parsed) && parsed >= 1 && parsed <= 249 ? parsed : null;
  }
  return null;
}

/**
 * 按编号 1–249 精确查询 KP 子主星表条目；非法值严格抛错。
 */
export function lookupKp249(num: unknown): Kp249Entry {
  if (typeof num !== "number" || !Number.isInteger(num) || num < 1 || num > 249) {
    throw new RangeError(`KP 报数须为 1 到 249 之间的整数，收到：${String(num)}`);
  }
  return KP_249_TABLE[num - 1];
}

/**
 * 根据 KP 报数条目构造供吠陀排盘视图与报告使用的报数上升对象（明确标注 source: "kp249_number"）
 */
export function buildKp249Ascendant(entry: Kp249Entry) {
  const navIdx = Math.floor(entry.start_arcsec / 12000) % 12; // 30°/9 = 3°20′ = 12,000″
  const pada = Math.floor((entry.start_arcsec % NAKSHATRA_ARCSEC) / 12000) + 1;
  return {
    longitude: entry.chosen_ascendant_deg,
    sidereal_longitude: entry.chosen_ascendant_deg,
    sign: entry.sign,
    sign_zh: entry.sign_zh,
    degree_in_sign: entry.chosen_ascendant_in_sign_deg,
    dms_in_sign: entry.chosen_ascendant_dms,
    nakshatra: entry.nakshatra,
    pada,
    d9_navamsa: KP_SIGNS[navIdx].label,
    source: "kp249_number" as const,
    kp_number: entry.number,
    chosen_rule: entry.chosen_rule,
  };
}
