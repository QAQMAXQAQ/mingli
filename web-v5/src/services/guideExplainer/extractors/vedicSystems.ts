import { lookupKp249 } from "../../../engines/vedic/kp249Engine";
import type {
  GuidedPilotFocus,
  GuidedExplainerSkillId,
  PilotActualBasisField,
  PilotQuestionIntent,
} from "../types";
import {
  buildGlossaryTerms,
  hasConflictingSystemTag,
  INTENT_LABELS,
  isPlainObject,
  isValidVedicSign,
  makeFocus,
  nonEmptyString,
  parseFiniteNumber,
  parseStrictIntInRange,
  parseStrictIsoDateString,
  VALID_NAKSHATRAS,
} from "../shared";

interface ValidSiderealPoint {
  sign: string;
  degreeInSign: number | null;
  nakshatra: string;
  pada: number | null;
  d9Navamsa: string;
}

interface ValidDashaStep {
  origIdx: number;
  lord: string;
  startYear: number;
  endYear: number;
}

interface ParsedVedicChart {
  lagna: ValidSiderealPoint | null;
  planets: Record<string, ValidSiderealPoint>;
  dashas: ValidDashaStep[];
}

function parseSiderealPoint(raw: unknown): ValidSiderealPoint | null {
  if (!isPlainObject(raw)) return null;
  const sign = nonEmptyString(raw.sign);
  if (!isValidVedicSign(sign)) return null;
  const rawDeg = parseFiniteNumber(raw.degree_in_sign);
  const degreeInSign = rawDeg !== null && rawDeg >= 0 && rawDeg < 30 ? rawDeg : null;
  const rawNak = nonEmptyString(raw.nakshatra);
  const nakshatra = VALID_NAKSHATRAS.has(rawNak) ? rawNak : "";
  const pada = parseStrictIntInRange(raw.pada, 1, 4);
  const rawD9 = nonEmptyString(raw.d9_navamsa);
  const d9Navamsa = isValidVedicSign(rawD9) ? rawD9 : "";
  return { sign, degreeInSign, nakshatra, pada, d9Navamsa };
}

function parseVedicChart(raw: unknown): ParsedVedicChart | null {
  if (!isPlainObject(raw)) return null;
  const lagna = parseSiderealPoint(raw.lagna_ascendant);
  const planets: Record<string, ValidSiderealPoint> = {};
  if (isPlainObject(raw.planets)) {
    for (const key of ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"]) {
      const pt = parseSiderealPoint(raw.planets[key]);
      if (pt) planets[key] = pt;
    }
  }
  const dashas: ValidDashaStep[] = [];
  if (Array.isArray(raw.vimshottari_dasha)) {
    for (let origIdx = 0; origIdx < raw.vimshottari_dasha.length; origIdx++) {
      const d = raw.vimshottari_dasha[origIdx];
      if (!isPlainObject(d)) continue;
      const lord = nonEmptyString(d.lord);
      const startYear = parseStrictIntInRange(d.start_year, 1800, 2200);
      const endYear = parseStrictIntInRange(d.end_year, 1800, 2200);
      if (!lord || startYear === null || endYear === null) continue;
      if (endYear < startYear || endYear - startYear > 21) continue;
      dashas.push({ origIdx, lord, startYear, endYear });
    }
  }
  if (!lagna && Object.keys(planets).length === 0 && dashas.length === 0) return null;
  return { lagna, planets, dashas };
}

function fmtPt(pt: ValidSiderealPoint): string {
  const deg = pt.degreeInSign !== null ? ` ${pt.degreeInSign.toFixed(1)}°` : "";
  const nak = pt.nakshatra ? `（${pt.nakshatra}${pt.pada !== null ? ` Pada ${pt.pada}` : ""}）` : "";
  return `${pt.sign}${deg}${nak}`;
}

const VEDIC_PLANET_ZH: Record<string, string> = {
  sun: "太阳 (Surya)",
  moon: "月亮 (Chandra)",
  mars: "火星 (Mangala)",
  mercury: "水星 (Budha)",
  jupiter: "木星 (Guru)",
  venus: "金星 (Shukra)",
  saturn: "土星 (Shani)",
  rahu: "罗睺 (Rahu)",
  ketu: "计都 (Ketu)",
};

function hasAnyPrashnaMarker(ctx: Record<string, unknown>): boolean {
  const rawLagna =
    isPlainObject(ctx.chart_a) && isPlainObject(ctx.chart_a.lagna_ascendant)
      ? ctx.chart_a.lagna_ascendant
      : null;
  const lagnaIsKp = Boolean(
    rawLagna &&
      (nonEmptyString(rawLagna.source) === "kp249_number" ||
        (rawLagna.kp_number !== undefined && rawLagna.kp_number !== null))
  );
  return (
    ctx.kp_number !== undefined ||
    ctx.kp_mapping !== undefined ||
    ctx.tajika_contact !== undefined ||
    ctx.prashna_mode !== undefined ||
    ctx.timing_7_days !== undefined ||
    ctx.instant_ascendant !== undefined ||
    lagnaIsKp
  );
}

function hasSynastryMarker(ctx: Record<string, unknown>): boolean {
  return ctx.chart_b !== undefined && ctx.chart_b !== null;
}

function hasRectifierMarker(ctx: Record<string, unknown>): boolean {
  return ctx.life_events !== undefined && ctx.life_events !== null;
}

function isUploadedReaderContext(ctx: Record<string, unknown>): boolean {
  return nonEmptyString(ctx.source) === "uploaded_chart_image";
}

function buildVedicNatalFocuses(
  skillId: Extract<GuidedExplainerSkillId, "vedic-calculator" | "vedic-core" | "vedic-career" | "vedic-love">,
  ctx: Record<string, unknown>,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, [skillId, "vedic-calculator", "vedic-core", "vedic-career", "vedic-love", "吠陀"])) {
    return [];
  }
  // 严禁把印度即时卜卦、双人合盘、生时校准或外部识图串入单人本命/专题
  if (
    hasAnyPrashnaMarker(ctx) ||
    hasSynastryMarker(ctx) ||
    hasRectifierMarker(ctx) ||
    isUploadedReaderContext(ctx)
  ) {
    return [];
  }
  const chart = parseVedicChart(ctx.chart_a);
  if (!chart) return [];

  const out: GuidedPilotFocus[] = [];
  const provNote = "吠陀占星本地仅收录整理词条与经典译介释义（无中文公版古籍逐字原文），严禁冒充古籍原典引文。";

  // 1. Lagna 上升点
  if (chart.lagna) {
    const basis: PilotActualBasisField[] = [
      { fieldPath: "chart_a.lagna_ascendant.sign", label: "恒星上升 (Lagna)", value: fmtPt(chart.lagna) },
      ...(chart.lagna.d9Navamsa
        ? [{ fieldPath: "chart_a.lagna_ascendant.d9_navamsa", label: "九分盘 D9 上升", value: chart.lagna.d9Navamsa }]
        : []),
    ];
    out.push(
      makeFocus({
        id: `${skillId}_lagna_${chart.lagna.sign}`,
        skillId,
        category: "恒星上升",
        label: `Lagna · ${chart.lagna.sign}`,
        vernacularTitle: "恒星黄道上升点与十二宫坐标框架",
        vernacularSummary: `本盘恒星上升实算落「${fmtPt(chart.lagna)}」${chart.lagna.d9Navamsa ? `（D9 九分盘上升：${chart.lagna.d9Navamsa}）` : ""}。吠陀占星以恒星上升定第一宫，统筹全盘整宫强弱。`,
        priority: 98,
        questionIntent: intent,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["恒星黄道", "上升点Lagna", ...(chart.lagna.d9Navamsa ? ["九分盘D9"] : [])]),
        searchTerms: [chart.lagna.nakshatra, chart.lagna.sign.split(" ")[0], "Lagna"].filter(Boolean),
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  // 2. 按模块职责与所问意图聚焦行星（严格区分全盘 vs 事业专题 vs 感情专题）
  if (skillId === "vedic-career") {
    for (const [key, roleDesc, prio] of [
      ["saturn", "土星在吠陀事业专题中主长期职责、专业沉淀与耐力考验。", 108],
      ["jupiter", "木星主事业扩张机缘、贵人提拔与财富增长空间。", 104],
      ["sun", "太阳主职业格局、主导权与社会声望。", 94],
    ] as const) {
      const pt = chart.planets[key];
      if (!pt) continue;
      out.push(
        makeFocus({
          id: `vedic_career_${key}_${pt.sign}`,
          skillId,
          category: "事业财富主星",
          label: `${VEDIC_PLANET_ZH[key]} · ${pt.sign}`,
          vernacularTitle: `事业专题聚焦：${VEDIC_PLANET_ZH[key]}`,
          vernacularSummary: `本盘「${VEDIC_PLANET_ZH[key]}」落「${fmtPt(pt)}」。${roleDesc}本专题专注职业与财富路径，不扩写无关感情/子女领域。`,
          priority: prio,
          questionIntent: intent,
          questionRelevanceNote:
            intent === "career" || intent === "wealth"
              ? `围绕你所问「${INTENT_LABELS[intent]}」，已聚焦本盘事业财富核心星曜。`
              : undefined,
          actualBasis: [
            { fieldPath: `chart_a.planets.${key}`, label: VEDIC_PLANET_ZH[key], value: fmtPt(pt) },
            ...(pt.d9Navamsa ? [{ fieldPath: `chart_a.planets.${key}.d9_navamsa`, label: "D9 落座", value: pt.d9Navamsa }] : []),
          ],
          glossaryTerms: buildGlossaryTerms(["恒星黄道", ...(pt.d9Navamsa ? ["九分盘D9"] : [])]),
          searchTerms: [pt.nakshatra, key === "saturn" ? "土星" : key === "jupiter" ? "木星" : "太阳"].filter(Boolean),
          hasLocalVerbatimBooks: false,
          provenanceBoundaryNote: provNote,
        })
      );
    }
  } else if (skillId === "vedic-love") {
    for (const [key, roleDesc, prio] of [
      ["venus", "金星在吠陀感情专题中直指亲密吸引、审美偏好与伴侣互动质感。", 108],
      ["jupiter", "木星主关系中的信任承托、承诺稳定性与长期契合。", 104],
      ["moon", "月亮与月亮星宿反映亲密关系中的情绪安全感与日常共鸣。", 98],
    ] as const) {
      const pt = chart.planets[key];
      if (!pt) continue;
      out.push(
        makeFocus({
          id: `vedic_love_${key}_${pt.sign}`,
          skillId,
          category: "情感婚姻主星",
          label: `${VEDIC_PLANET_ZH[key]} · ${pt.sign}`,
          vernacularTitle: `感情专题聚焦：${VEDIC_PLANET_ZH[key]}`,
          vernacularSummary: `本盘「${VEDIC_PLANET_ZH[key]}」落「${fmtPt(pt)}」${pt.d9Navamsa ? `（D9 婚姻盘落 ${pt.d9Navamsa}）` : ""}。${roleDesc}本专题聚焦情感互动，不强行输出无关领域。`,
          priority: prio,
          questionIntent: intent,
          questionRelevanceNote:
            intent === "relationship" ? "你聚焦感情与伴侣议题，已置顶金星/木星/月亮与 D9 婚姻盘字段。" : undefined,
          actualBasis: [
            { fieldPath: `chart_a.planets.${key}`, label: VEDIC_PLANET_ZH[key], value: fmtPt(pt) },
            ...(pt.d9Navamsa ? [{ fieldPath: `chart_a.planets.${key}.d9_navamsa`, label: "D9 婚姻盘", value: pt.d9Navamsa }] : []),
          ],
          glossaryTerms: buildGlossaryTerms(["月亮星宿Nakshatra", "九分盘D9", "恒星黄道"]),
          searchTerms: [pt.nakshatra, "D9", "九分盘"].filter(Boolean),
          hasLocalVerbatimBooks: false,
          provenanceBoundaryNote: provNote,
        })
      );
    }
  } else {
    // vedic-calculator & vedic-core：月亮星宿 + 所问意图主星 + 太阳
    const moon = chart.planets.moon;
    if (moon) {
      out.push(
        makeFocus({
          id: `${skillId}_moon_${moon.sign}_${moon.nakshatra || "none"}`,
          skillId,
          category: "月亮星宿",
          label: `月亮 · ${moon.sign}${moon.nakshatra ? ` · ${moon.nakshatra}` : ""}`,
          vernacularTitle: "吠陀核心坐标：月亮落座与 27 星宿",
          vernacularSummary: `本盘月亮实算落「${fmtPt(moon)}」。吠陀占星以月亮星宿（Nakshatra）为核心，不仅刻画内在情绪底色，也决定 Vimshottari 大运起点。`,
          priority: 105,
          questionIntent: intent,
          actualBasis: [
            { fieldPath: "chart_a.planets.moon", label: "月亮位置", value: fmtPt(moon) },
            ...(moon.d9Navamsa ? [{ fieldPath: "chart_a.planets.moon.d9_navamsa", label: "D9 九分盘", value: moon.d9Navamsa }] : []),
          ],
          glossaryTerms: buildGlossaryTerms(["月亮星宿Nakshatra", "恒星黄道", ...(moon.d9Navamsa ? ["九分盘D9"] : [])]),
          searchTerms: [moon.nakshatra, "Nakshatra", "月亮"].filter(Boolean),
          hasLocalVerbatimBooks: false,
          provenanceBoundaryNote: provNote,
        })
      );
    }

    const intentKeyMap: Partial<Record<PilotQuestionIntent, { key: string; title: string; why: string }>> = {
      career: { key: "saturn", title: "事业职责与长期沉淀（土星）", why: "你问事业/职场，吠陀重点参看土星与第十宫承托力。" },
      wealth: { key: "jupiter", title: "资源扩张与财富机会（木星）", why: "你问财运/资源，吠陀重点参看木星落座与 D9 承载。" },
      relationship: { key: "venus", title: "感情互动与伴侣偏好（金星）", why: "你问感情/婚姻，吠陀重点参看金星落座与 D9 九分盘。" },
      health: { key: "sun", title: "生命活力与精力节律（太阳）", why: "你问身心状态，可参看太阳与上升落座（不可替代医疗诊断）。" },
    };
    const iSpec = intentKeyMap[intent];
    if (iSpec && chart.planets[iSpec.key]) {
      const pt = chart.planets[iSpec.key];
      out.push(
        makeFocus({
          id: `${skillId}_intent_${iSpec.key}_${pt.sign}`,
          skillId,
          category: "所问主星",
          label: `${VEDIC_PLANET_ZH[iSpec.key]} · ${pt.sign}`,
          vernacularTitle: iSpec.title,
          vernacularSummary: `${iSpec.why} 本盘「${VEDIC_PLANET_ZH[iSpec.key]}」实算落「${fmtPt(pt)}」。`,
          priority: 108,
          questionIntent: intent,
          questionRelevanceNote: `因你提问聚焦「${INTENT_LABELS[intent]}」，自动置顶本盘实算「${VEDIC_PLANET_ZH[iSpec.key]}」。`,
          actualBasis: [
            { fieldPath: `chart_a.planets.${iSpec.key}`, label: VEDIC_PLANET_ZH[iSpec.key], value: fmtPt(pt) },
          ],
          glossaryTerms: buildGlossaryTerms(["恒星黄道", "九分盘D9"]),
          searchTerms: [pt.nakshatra, VEDIC_PLANET_ZH[iSpec.key].split(" ")[0]].filter(Boolean),
          hasLocalVerbatimBooks: false,
          provenanceBoundaryNote: provNote,
        })
      );
    }
  }

  // 3. Vimshottari 大运（严格校验合法起止整数年份，无有效区间绝不编造）
  if (chart.dashas.length > 0) {
    const sample = chart.dashas.slice(0, 3);
    out.push(
      makeFocus({
        id: `${skillId}_dasha_${sample[0].origIdx}_${sample[0].startYear}_${sample[0].endYear}`,
        skillId,
        category: "大运周期",
        label: `Vimshottari · ${sample[0].lord.split(" ")[0]} (${sample[0].startYear}–${sample[0].endYear})`,
        vernacularTitle: "已核验的 Vimshottari 主运区间",
        vernacularSummary: `本盘实含有效大运序列：${sample.map((d) => `${d.lord}(${d.startYear}–${d.endYear})`).join(" → ")}。仅依实有合法年份区间对照阶段节奏，绝不凭空外推缺档年份。`,
        priority: 91,
        questionIntent: intent,
        actualBasis: sample.map((d) => ({
          fieldPath: `chart_a.vimshottari_dasha[${d.origIdx}]`,
          label: d.lord,
          value: `${d.startYear}–${d.endYear}`,
        })),
        glossaryTerms: buildGlossaryTerms(["Vimshottari大运", "月亮星宿Nakshatra"]),
        searchTerms: ["大运", "Vimshottari", sample[0].lord.split(" ")[0]].filter(Boolean),
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  return out;
}

export function extractVedicCalculatorFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  return buildVedicNatalFocuses("vedic-calculator", ctx, intent);
}

export function extractVedicCoreFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  return buildVedicNatalFocuses("vedic-core", ctx, intent);
}

export function extractVedicCareerFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  return buildVedicNatalFocuses("vedic-career", ctx, intent);
}

export function extractVedicLoveFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  return buildVedicNatalFocuses("vedic-love", ctx, intent);
}

export function extractVedicPrashnaFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["vedic-prashna", "印度卜卦", "Prashna"])) return [];
  // 严格拒绝双人合盘、生时校准、外部识图上下文误入即时卜卦
  if (hasSynastryMarker(ctx) || hasRectifierMarker(ctx) || isUploadedReaderContext(ctx)) {
    return [];
  }

  const school = nonEmptyString(ctx.school);
  const prashnaMode = nonEmptyString(ctx.prashna_mode);
  const hasPrashnaSchool =
    school === "vedic-prashna" || school.includes("Prashna") || school.includes("印度卜卦");
  const modeSignalsKp = /\bkp\b|249|报数/i.test(prashnaMode);
  const modeSignalsClassical = /古典|tajika|shatpanchasika|五十六颂|即时提问/i.test(prashnaMode);

  const rawLagna =
    isPlainObject(ctx.chart_a) && isPlainObject(ctx.chart_a.lagna_ascendant)
      ? ctx.chart_a.lagna_ascendant
      : null;
  const lagnaSignalsKp = Boolean(
    rawLagna &&
      (nonEmptyString(rawLagna.source) === "kp249_number" ||
        (rawLagna.kp_number !== undefined && rawLagna.kp_number !== null))
  );
  const hasKpNumberField = ctx.kp_number !== undefined && ctx.kp_number !== null;
  const hasKpMappingField = ctx.kp_mapping !== undefined && ctx.kp_mapping !== null;
  const hasInstantAscField = ctx.instant_ascendant !== undefined && ctx.instant_ascendant !== null;

  const tajika = nonEmptyString(ctx.tajika_contact);
  const chart = parseVedicChart(ctx.chart_a);
  const instantAsc = parseSiderealPoint(ctx.instant_ascendant);

  const rawTiming = Array.isArray(ctx.timing_7_days) ? (ctx.timing_7_days as unknown[]) : [];
  const validTiming = rawTiming
    .map((t, origIdx) => {
      if (!isPlainObject(t)) return null;
      const date = parseStrictIsoDateString(t.date);
      const moonSign = nonEmptyString(t.moon_sign);
      if (!date || !moonSign) return null;
      return { origIdx, date, moonSign, hint: nonEmptyString(t.hint) };
    })
    .filter((x): x is { origIdx: number; date: string; moonSign: string; hint: string } => x !== null);

  const isKpIntent =
    modeSignalsKp || hasKpNumberField || hasKpMappingField || hasInstantAscField || lagnaSignalsKp;

  // 严禁 KP 与古典模式信号互相冲突
  if (isKpIntent && (modeSignalsClassical || Boolean(tajika))) {
    return [];
  }

  let isKpValid = false;
  let kpNum: number | null = null;
  let kpSignZh = "";
  let kpSignLord = "";
  let kpStarLord = "";
  let kpSubLord = "";
  let kpStartDms = "";
  let kpEndDms = "";
  let kpNak = "";

  if (isKpIntent) {
    // 只要上下文处于 KP 意图，非法/缺失/错配 KP 必须直接返回空重点，严禁回落古典或单出未来 7 日
    kpNum = parseStrictIntInRange(ctx.kp_number, 1, 249);
    const kpMap = isPlainObject(ctx.kp_mapping) ? ctx.kp_mapping : null;
    if (kpNum === null || !kpMap) return [];

    kpSignZh = nonEmptyString(kpMap.sign_zh);
    kpSignLord = nonEmptyString(kpMap.sign_lord);
    kpStarLord = nonEmptyString(kpMap.star_lord);
    kpSubLord = nonEmptyString(kpMap.sub_lord);
    kpStartDms = nonEmptyString(kpMap.start_dms);
    kpEndDms = nonEmptyString(kpMap.end_dms);
    kpNak = nonEmptyString(kpMap.nakshatra);
    if (!kpSignZh || !kpSubLord) return [];

    // 编号一致性校验：kp_mapping.number / chart_a.lagna_ascendant.kp_number / prashna_mode 均不得与 kp_number 错配
    if (kpMap.number !== undefined && kpMap.number !== kpNum) return [];
    if (rawLagna && rawLagna.kp_number !== undefined && rawLagna.kp_number !== null && rawLagna.kp_number !== kpNum) {
      return [];
    }
    const modeNumMatch = /第\s*(\d+)\s*号/.exec(prashnaMode);
    if (modeNumMatch && Number(modeNumMatch[1]) !== kpNum) return [];

    // 对照离线 KP 1–249 标准表校验核心字段，杜绝改号未改映射或篡改子主星
    const expected = lookupKp249(kpNum);
    const signMatches = kpSignZh === expected.sign_zh || kpSignZh === expected.sign;
    const subMatches =
      kpSubLord === expected.sub_lord ||
      kpSubLord === expected.sub_lord_zh ||
      kpSubLord.includes(expected.sub_lord_zh);
    const starMatches =
      !kpStarLord ||
      kpStarLord === expected.star_lord ||
      kpStarLord === expected.star_lord_zh ||
      kpStarLord.includes(expected.star_lord_zh);
    const signLordMatches =
      !kpSignLord ||
      kpSignLord === expected.sign_lord ||
      kpSignLord === expected.sign_lord_zh ||
      kpSignLord.includes(expected.sign_lord_zh);
    if (!signMatches || !subMatches || !starMatches || !signLordMatches) {
      return [];
    }

    isKpValid = true;
  } else {
    // 非 KP 模式：必须具备明确的古典即时问卜来源或模式证据，严禁无问卜证据的本命盘误入
    const hasClassicalEvidence =
      Boolean(tajika) ||
      modeSignalsClassical ||
      (hasPrashnaSchool &&
        (validTiming.length > 0 ||
          Boolean(nonEmptyString(ctx.cast_time)) ||
          Boolean(nonEmptyString(ctx.cast_utc_iso))));
    if (!hasClassicalEvidence) return [];
    if (!tajika && !chart?.lagna && validTiming.length === 0) return [];
  }

  const out: GuidedPilotFocus[] = [];

  if (isKpValid && kpNum !== null) {
    // 严格 KP 1-249 模式：绝不混入古典 Tajika 或本命大运许可
    const basis: PilotActualBasisField[] = [
      { fieldPath: "kp_number", label: "KP 报数号", value: `第 ${kpNum} 号` },
      { fieldPath: "kp_mapping.sign_zh", label: "报数上升区间", value: `${kpSignZh}${kpStartDms ? ` ${kpStartDms}` : ""}${kpEndDms ? `–${kpEndDms}` : ""}` },
      ...(kpSignLord ? [{ fieldPath: "kp_mapping.sign_lord", label: "星座主", value: kpSignLord }] : []),
      ...(kpStarLord ? [{ fieldPath: "kp_mapping.star_lord", label: "宿主", value: `${kpStarLord}${kpNak ? `（${kpNak}）` : ""}` }] : []),
      { fieldPath: "kp_mapping.sub_lord", label: "子主星 (Sub-Lord)", value: kpSubLord },
    ];
    out.push(
      makeFocus({
        id: `vedic_kp249_${kpNum}_${kpSubLord}`,
        skillId: "vedic-prashna",
        category: "KP 报数上升",
        label: `#${kpNum} · ${kpSignZh} · 子主${kpSubLord}`,
        vernacularTitle: `KP 第 ${kpNum} 号报数定宫与子主星`,
        vernacularSummary: `依 KP 1–249 整数角秒精确查表，第 ${kpNum} 号落「${kpSignZh}${kpStartDms ? ` ${kpStartDms}` : ""}」，星座主 ${kpSignLord || "见盘"}、宿主 ${kpStarLord || "见盘"}、子主星为「${kpSubLord}」。起盘时刻即时上升已与报数上升严格分离，仅限当次即时问事范围。`,
        priority: 108,
        questionIntent: intent,
        questionRelevanceNote: `围绕当次即时问事（${INTENT_LABELS[intent]}），KP 体系以子主星「${kpSubLord}」为最终成败判据。`,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["KP报数上升", "KP子主星"]),
        searchTerms: ["KP", "子主星", kpSubLord],
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: "KP 1–249 本地仅提供项目整理规则（非古籍原典，0 条古籍引文），严格聚焦当次即时问事，不引入无关本命运限条目。",
      })
    );
    if (instantAsc) {
      out.push(
        makeFocus({
          id: `vedic_kp_instant_${instantAsc.sign}`,
          skillId: "vedic-prashna",
          category: "起盘时刻参考",
          label: `即时上升 · ${instantAsc.sign}（非KP上升）`,
          vernacularTitle: "起盘时刻即时上升（仅作时刻参考）",
          vernacularSummary: `起盘时刻本地即时上升为「${fmtPt(instantAsc)}」，已严格标注为时刻背景参考，不替代 KP 第 ${kpNum} 号报数上升。`,
          priority: 84,
          questionIntent: intent,
          actualBasis: [{ fieldPath: "instant_ascendant", label: "起盘即时上升", value: fmtPt(instantAsc) }],
          glossaryTerms: buildGlossaryTerms(["KP报数上升", "上升点Lagna"]),
          searchTerms: ["KP", "报数上升"],
          hasLocalVerbatimBooks: false,
          provenanceBoundaryNote: "项目整理规则（非古籍原典）。",
        })
      );
    }
  } else {
    // 古典 Prashna 模式（严禁混入 KP 249 或本命大运许可）
    if (tajika) {
      out.push(
        makeFocus({
          id: `vedic_prashna_tajika_${tajika.slice(0, 12)}`,
          skillId: "vedic-prashna",
          category: "Tajika 接触相位",
          label: tajika.split("（")[0],
          vernacularTitle: "古典即时卜卦核心成事信号（Tajika）",
          vernacularSummary: `本盘月亮与木星实测接触状态为「${tajika}」，古典印度即时问卜优先依入相/出相观察当次事情能否成局。`,
          priority: 108,
          questionIntent: intent,
          questionRelevanceNote: `针对你所问「${INTENT_LABELS[intent]}」，优先核对古典 Prashna 的 Tajika 接触相位。`,
          actualBasis: [{ fieldPath: "tajika_contact", label: "Tajika 相位", value: tajika }],
          glossaryTerms: buildGlossaryTerms(["Tajika入相", "上升点Lagna"]),
          searchTerms: ["Tajika", "五十六颂", "Ithasala"],
          hasLocalVerbatimBooks: false,
          provenanceBoundaryNote: "古典 Prashna 模式仅匹配《五十六颂》整理词条（严格聚焦当次即时问事，不引入无关本命运限词条）。",
        })
      );
    }
    if (chart?.lagna) {
      out.push(
        makeFocus({
          id: `vedic_prashna_lagna_${chart.lagna.sign}`,
          skillId: "vedic-prashna",
          category: "提问上升",
          label: `Prashna Lagna · ${chart.lagna.sign}`,
          vernacularTitle: "起问当下上升点与即时盘面",
          vernacularSummary: `起问当下上升点实算落「${fmtPt(chart.lagna)}」${chart.planets.moon ? `，月亮落「${fmtPt(chart.planets.moon)}」` : ""}，用于衡量当次事件的发起状态与即时走向。`,
          priority: 98,
          questionIntent: intent,
          actualBasis: [
            { fieldPath: "chart_a.lagna_ascendant", label: "提问上升", value: fmtPt(chart.lagna) },
            ...(chart.planets.moon ? [{ fieldPath: "chart_a.planets.moon", label: "起问月亮", value: fmtPt(chart.planets.moon) }] : []),
          ],
          glossaryTerms: buildGlossaryTerms(["上升点Lagna", "月亮星宿Nakshatra"]),
          searchTerms: ["五十六颂", "Prashna", chart.lagna.sign.split(" ")[0]],
          hasLocalVerbatimBooks: false,
          provenanceBoundaryNote: "古典 Prashna 仅匹配本模式整理词条，聚焦当次起问盘面。",
        })
      );
    }
  }

  if (validTiming.length > 0) {
    const keyWin = validTiming.find((t) => t.hint.includes("关键")) || validTiming[0];
    out.push(
      makeFocus({
        id: `vedic_prashna_7d_${keyWin.origIdx}_${keyWin.date}`,
        skillId: "vedic-prashna",
        category: "七日应期窗",
        label: `未来7日 · 重点窗 ${keyWin.date.slice(5)} (${keyWin.moonSign})`,
        vernacularTitle: "短期月亮过境应期节点",
        vernacularSummary: `短期 7 日月亮过境起自 ${validTiming[0].date}（${validTiming[0].moonSign}），重点推进参考窗见 ${keyWin.date}（${keyWin.moonSign}${keyWin.hint ? `·${keyWin.hint}` : ""}），仅限近期应期参考。`,
        priority: intent === "timing_event" ? 105 : 88,
        questionIntent: intent,
        actualBasis: validTiming.slice(0, 3).map((t) => ({
          fieldPath: `timing_7_days[${t.origIdx}]`,
          label: t.date,
          value: `${t.moonSign}${t.hint ? ` · ${t.hint}` : ""}`,
        })),
        glossaryTerms: buildGlossaryTerms([isKpValid ? "KP子主星" : "Tajika入相"]),
        searchTerms: isKpValid ? ["KP", "过境"] : ["五十六颂", "过境"],
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: isKpValid
          ? "KP 249 仅提供项目整理规则（非古籍原典）。"
          : "古典 Prashna 仅匹配本模式整理词条，聚焦当次七日短期应期。",
      })
    );
  }

  return out;
}

export function extractVedicSynastryFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["vedic-synastry", "吠陀合盘", "Synastry"])) return [];
  if (hasAnyPrashnaMarker(ctx) || hasRectifierMarker(ctx) || isUploadedReaderContext(ctx)) return [];

  const chartA = parseVedicChart(ctx.chart_a);
  const chartB = parseVedicChart(ctx.chart_b);
  // 双人合盘必须同时具备有效 chart_a 与 chart_b，缺任何一方不得编造或退化为单人盘
  if (!chartA || !chartB) return [];

  const out: GuidedPilotFocus[] = [];
  const provNote = "吠陀双人合盘本地提供星宿合盘整理词条（非古籍逐字原文），专论双方互动契合与差异。";

  if (chartA.planets.moon && chartB.planets.moon) {
    out.push(
      makeFocus({
        id: `vedic_syn_moon_${chartA.planets.moon.nakshatra || chartA.planets.moon.sign}_${chartB.planets.moon.nakshatra || chartB.planets.moon.sign}`,
        skillId: "vedic-synastry",
        category: "双人月亮星宿",
        label: `甲 ${chartA.planets.moon.nakshatra || chartA.planets.moon.sign} × 乙 ${chartB.planets.moon.nakshatra || chartB.planets.moon.sign}`,
        vernacularTitle: "双方情绪共鸣与星宿匹配核心",
        vernacularSummary: `甲方月亮落「${fmtPt(chartA.planets.moon)}」，乙方月亮落「${fmtPt(chartB.planets.moon)}」。吠陀合盘优先对照双方月亮星座与 27 星宿，用来评估情绪理解、日常沟通与长期包容度。`,
        priority: 108,
        questionIntent: intent,
        questionRelevanceNote:
          intent === "relationship" || intent === "career"
            ? `围绕你所问「${INTENT_LABELS[intent]}」，已置顶双方真实月亮星宿互动对照。`
            : undefined,
        actualBasis: [
          { fieldPath: "chart_a.planets.moon", label: "甲方月亮", value: fmtPt(chartA.planets.moon) },
          { fieldPath: "chart_b.planets.moon", label: "乙方月亮", value: fmtPt(chartB.planets.moon) },
        ],
        glossaryTerms: buildGlossaryTerms(["月亮星宿Nakshatra", "恒星黄道"]),
        searchTerms: [chartA.planets.moon.nakshatra, chartB.planets.moon.nakshatra, "D9"].filter(Boolean),
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  if (chartA.lagna && chartB.lagna) {
    out.push(
      makeFocus({
        id: `vedic_syn_lagna_${chartA.lagna.sign}_${chartB.lagna.sign}`,
        skillId: "vedic-synastry",
        category: "双人上升对照",
        label: `甲 ${chartA.lagna.sign.split(" ")[0]} × 乙 ${chartB.lagna.sign.split(" ")[0]}`,
        vernacularTitle: "双方外在处事节奏与生活重心对照",
        vernacularSummary: `甲方上升「${fmtPt(chartA.lagna)}」，乙方上升「${fmtPt(chartB.lagna)}」，用来对照两人在面对现实分工与外界互动时的步调差异。`,
        priority: 96,
        questionIntent: intent,
        actualBasis: [
          { fieldPath: "chart_a.lagna_ascendant", label: "甲方上升", value: fmtPt(chartA.lagna) },
          { fieldPath: "chart_b.lagna_ascendant", label: "乙方上升", value: fmtPt(chartB.lagna) },
        ],
        glossaryTerms: buildGlossaryTerms(["上升点Lagna", "恒星黄道"]),
        searchTerms: ["Lagna", "九分盘"],
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  if (chartA.planets.venus && chartB.planets.venus) {
    out.push(
      makeFocus({
        id: `vedic_syn_venus_${chartA.planets.venus.sign}_${chartB.planets.venus.sign}`,
        skillId: "vedic-synastry",
        category: "金星互动",
        label: `金星 · 甲${chartA.planets.venus.sign.split(" ")[0]} × 乙${chartB.planets.venus.sign.split(" ")[0]}`,
        vernacularTitle: "双方审美偏好与亲密表达方式",
        vernacularSummary: `甲方金星落「${fmtPt(chartA.planets.venus)}」，乙方金星落「${fmtPt(chartB.planets.venus)}」，反映彼此表达好感与处理亲密距离的习惯。`,
        priority: 92,
        questionIntent: intent,
        actualBasis: [
          { fieldPath: "chart_a.planets.venus", label: "甲方金星", value: fmtPt(chartA.planets.venus) },
          { fieldPath: "chart_b.planets.venus", label: "乙方金星", value: fmtPt(chartB.planets.venus) },
        ],
        glossaryTerms: buildGlossaryTerms(["恒星黄道", "九分盘D9"]),
        searchTerms: ["D9", "九分盘"],
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  return out;
}

export function extractVedicRectifierFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["vedic-rectifier", "生时校准", "BTR"])) return [];
  if (hasAnyPrashnaMarker(ctx) || hasSynastryMarker(ctx) || isUploadedReaderContext(ctx)) return [];

  const chart = parseVedicChart(ctx.chart_a);
  const lifeEvents = nonEmptyString(ctx.life_events);
  if (!chart && !lifeEvents) return [];

  const out: GuidedPilotFocus[] = [];
  const provNote = "吠陀生时校准（BTR）侧重以过往真实事件反推候补上升与大运节点，本地仅提供整理词条，不做盲目未来预测。";

  if (lifeEvents) {
    out.push(
      makeFocus({
        id: `vedic_btr_events_${lifeEvents.length}`,
        skillId: "vedic-rectifier",
        category: "校时事件线",
        label: `已录入过往事件锚点（${lifeEvents.slice(0, 18)}${lifeEvents.length > 18 ? "…" : ""}）`,
        vernacularTitle: "用于反推生时的真实过往事件时间线",
        vernacularSummary: `你提供了过往真实事件时间线：「${lifeEvents.slice(0, 90)}${lifeEvents.length > 90 ? "…" : ""}」。生时校准核心是用这些已发生节点倒核当时大运与分盘是否吻合。`,
        priority: 108,
        questionIntent: intent,
        questionRelevanceNote: "生时校准以已录入过往事件为首要校验锚点，绝不擅自虚构未提供事件。",
        actualBasis: [{ fieldPath: "life_events", label: "过往事件锚点", value: lifeEvents.slice(0, 120) }],
        glossaryTerms: buildGlossaryTerms(["生时校准BTR", "Vimshottari大运"]),
        searchTerms: ["大运", "Vimshottari", "D9"],
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  if (chart?.lagna) {
    out.push(
      makeFocus({
        id: `vedic_btr_lagna_${chart.lagna.sign}`,
        skillId: "vedic-rectifier",
        category: "候补上升与D9",
        label: `当前候补上升 · ${chart.lagna.sign}${chart.lagna.degreeInSign !== null ? ` ${chart.lagna.degreeInSign.toFixed(1)}°` : ""}`,
        vernacularTitle: "对出生分钟最敏感的上升度数与 D9 分盘",
        vernacularSummary: `当前输入时刻算出上升落「${fmtPt(chart.lagna)}」${chart.lagna.d9Navamsa ? `（D9：${chart.lagna.d9Navamsa}）` : ""}。上升每约两小时换座、D9 每约十几分钟换座，是排查生时误差的关键敏感点。`,
        priority: 98,
        questionIntent: intent,
        actualBasis: [
          { fieldPath: "chart_a.lagna_ascendant", label: "候补上升点", value: fmtPt(chart.lagna) },
          ...(chart.lagna.d9Navamsa
            ? [{ fieldPath: "chart_a.lagna_ascendant.d9_navamsa", label: "敏感 D9 上升", value: chart.lagna.d9Navamsa }]
            : []),
        ],
        glossaryTerms: buildGlossaryTerms(["生时校准BTR", "上升点Lagna", "九分盘D9"]),
        searchTerms: ["D9", "九分盘", "Lagna"],
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  if (chart && chart.dashas.length > 0) {
    const sample = chart.dashas.slice(0, 3);
    out.push(
      makeFocus({
        id: `vedic_btr_dasha_${sample[0].origIdx}_${sample[0].startYear}`,
        skillId: "vedic-rectifier",
        category: "大运校验轴",
        label: `大运对照 · ${sample.map((d) => `${d.lord.split(" ")[0]}(${d.startYear}-${d.endYear})`).join(" → ")}`,
        vernacularTitle: "核对过往事件年份的大运切换轴",
        vernacularSummary: `当前候补时刻对应 Vimshottari 大运为：${sample.map((d) => `${d.lord}(${d.startYear}–${d.endYear})`).join(" → ")}，可与你的过往重大事件年份逐一交叉验算。`,
        priority: 90,
        questionIntent: intent,
        actualBasis: sample.map((d) => ({
          fieldPath: `chart_a.vimshottari_dasha[${d.origIdx}]`,
          label: d.lord,
          value: `${d.startYear}–${d.endYear}`,
        })),
        glossaryTerms: buildGlossaryTerms(["生时校准BTR", "Vimshottari大运"]),
        searchTerms: ["大运", "Vimshottari"],
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  return out;
}

export function extractVedicReaderFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["vedic-reader", "吠陀识图"])) return [];
  if (hasAnyPrashnaMarker(ctx) || hasSynastryMarker(ctx) || hasRectifierMarker(ctx)) return [];

  const isUploadedImg = isUploadedReaderContext(ctx);
  if (!isUploadedImg) return [];
  const chart = parseVedicChart(ctx.chart_a);

  const out: GuidedPilotFocus[] = [];
  const provNote = "吠陀星盘识图由外部视觉模型识别上传截图，本地不含离线经度实算，也无中文公版古籍逐字原文。";

  if (isUploadedImg) {
    out.push(
      makeFocus({
        id: "vedic_reader_uploaded_boundary",
        skillId: "vedic-reader",
        category: "识图核验边界",
        label: "外部星盘截图 · 人工核对清单",
        vernacularTitle: "视觉识图模式：务必核对截图中的上升、月亮与大运",
        vernacularSummary:
          "当前报告来自外部星盘截图识别（不含本地天文经度计算）。请先对照原软件截图核实上升星座（Lagna）、月亮星宿（Nakshatra）、D9 九分盘及 Vimshottari 大运年份是否识别无误，严禁凭空补写截图中未出现的数据。",
        priority: 104,
        questionIntent: intent,
        questionRelevanceNote:
          intent !== "general"
            ? `你当前聚焦「${INTENT_LABELS[intent]}」，请在核对截图对应宫位主星无误后再采信解读。`
            : undefined,
        actualBasis: [{ fieldPath: "source", label: "数据来源", value: "uploaded_chart_image（外部截图识图）" }],
        glossaryTerms: buildGlossaryTerms(["视觉识图边界", "上升点Lagna", "月亮星宿Nakshatra", "九分盘D9"]),
        searchTerms: ["D9", "Nakshatra", "大运"],
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  if (chart?.lagna) {
    out.push(
      makeFocus({
        id: `vedic_reader_lagna_${chart.lagna.sign}`,
        skillId: "vedic-reader",
        category: "已提取上升",
        label: `Lagna · ${chart.lagna.sign}`,
        vernacularTitle: "结构化字段记录的恒星上升",
        vernacularSummary: `当前附带结构化上升字段为「${fmtPt(chart.lagna)}」，仍建议与原星盘截图逐字复核。`,
        priority: 95,
        questionIntent: intent,
        actualBasis: [{ fieldPath: "chart_a.lagna_ascendant", label: "上升点", value: fmtPt(chart.lagna) }],
        glossaryTerms: buildGlossaryTerms(["上升点Lagna", "视觉识图边界"]),
        searchTerms: ["Lagna", chart.lagna.nakshatra].filter(Boolean),
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  return out;
}
