import type { PromptCapabilityResolution } from "./promptEnhancements";
import { extractCrossSystemGuidedOverview } from "./guideExplainer/crossSystemGuided";
import { extractGuidedPilotOverview, isGuidedExplainerSkill } from "./guideExplainer/registry";
import { GUIDED_EXPLAINER_DEFERRED_SKILL_IDS } from "./guideExplainer/types";

const DEFERRED_SET = new Set<string>(GUIDED_EXPLAINER_DEFERRED_SKILL_IDS);

export type HexagramMovingState = "moving" | "static" | "missing_or_invalid";

export interface HexagramMovingClassification {
  state: HexagramMovingState;
  validMovingLines: number[];
  hasValidHexagramBase: boolean;
  reason: string;
}

export interface ChartDirectionEvidence {
  hasValidChartEvidence: boolean;
  validMovingLines: number[];
  hasValidMovingLines: boolean;
  hasValidChangedHexagram: boolean;
  hasValidTimingData: boolean;
  hasValidPartnerData: boolean;
  hasValidAspectsData: boolean;
  hasValidOrientationsData: boolean;
  hasValidD9Data: boolean;
  hasValidCeziStrokesData: boolean;
}

export interface RankedDirectionsResult {
  ordered: string[];
  recommendedSet: Set<string>;
  ineligibleReasons: Record<string, string>;
  hasValidChartEvidence: boolean;
  evidence: ChartDirectionEvidence;
}

const DIRECTION_INTENT_KEYWORDS: ReadonlyArray<{
  qPattern: RegExp;
  dirPattern: RegExp;
  weight: number;
}> = [
  { qPattern: /事业|工作|职业|跳槽|面试|升职|创业|岗位|公司/, dirPattern: /事业|工作|职业|官杀|官禄|十宫|第\s*10\s*宫|功名|面试|应期|求职|决策/, weight: 10 },
  { qPattern: /财|钱|收入|投资|副业|理财|买卖|利润|工资/, dirPattern: /财|禄|二宫|2\/11|八宫|收支|盈利|求财|财务/, weight: 10 },
  { qPattern: /感情|婚|恋爱|桃花|伴侣|分手|复合|相处|对象|夫妻/, dirPattern: /婚|恋|感情|情感|夫妻|伴侣|七宫|第\s*7\s*宫|桃花|合盘|宿曜|相处|磨合|关系/, weight: 10 },
  { qPattern: /健康|身体|病|睡眠|精力|养生|心理/, dirPattern: /健康|疾厄|六宫|体质|精力|情绪|五行|养护/, weight: 9 },
  { qPattern: /学习|考试|考研|考公|升学|论文/, dirPattern: /学业|印|文昌|九宫|考试|思考/, weight: 9 },
  { qPattern: /今年|明年|流年|大运|未来|几年|长期|趋势/, dirPattern: /大运|大限|流年|运限|行限|行运|走势|周期|趋势|阶段/, weight: 8 },
  { qPattern: /近期|下周|明天|今天|眼下|很快|能不能|机会|结果/, dirPattern: /应期|成败|动爻|用神|体用|近况|行动|关键|当下|建议|直断|吉凶/, weight: 8 },
  { qPattern: /房屋|搬家|风水|户型|办公|方位/, dirPattern: /坐向|飞星|宫位|布局|方位|化煞|元运|山星|向星/, weight: 9 },
  { qPattern: /择日|吉日|开业|领证|动土|出行/, dirPattern: /宜忌|吉日|建除|冲煞|吉时|日期|时辰/, weight: 9 },
];

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

function hasAnyRealValue(v: unknown, depth = 0): boolean {
  if (depth > 5 || v === null || v === undefined) return false;
  if (typeof v === "string") return v.trim().length > 0;
  if (typeof v === "number") return Number.isFinite(v);
  if (typeof v === "boolean") return true;
  if (Array.isArray(v)) return v.some((item) => hasAnyRealValue(item, depth + 1));
  if (isPlainObject(v)) {
    return Object.values(v).some((val) => hasAnyRealValue(val, depth + 1));
  }
  return false;
}

function isValidLineNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 6;
}

function isValidHexagramLineValue(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 6 && v <= 9;
}

/**
 * 精准区分大衍筮法 / 六爻纳甲的三种动爻状态：
 * - "moving": 存在真实合法动爻（1–6 整数）
 * - "static": 存在真实本卦依据，且显式/完整六爻确认为无动爻（静卦）
 * - "missing_or_invalid": 盘面为空、缺本卦、缺动爻字段或含越界/非法动爻（绝不臆断为静卦，亦不强行要求动变）
 */
export function classifyHexagramMovingState(
  skillId: string | undefined,
  contextJson?: Record<string, unknown> | null
): HexagramMovingClassification | null {
  if (skillId !== "dayan-yijing" && skillId !== "liuyao-divination") {
    return null;
  }
  if (!isPlainObject(contextJson) || Object.keys(contextJson).length === 0) {
    return {
      state: "missing_or_invalid",
      validMovingLines: [],
      hasValidHexagramBase: false,
      reason: "盘面数据为空，缺少本卦与动爻记录",
    };
  }

  const ctx = contextJson;
  const hasOrigName =
    isNonEmptyString(ctx.original_hexagram) ||
    isNonEmptyString(ctx.ben_gua) ||
    (isPlainObject(ctx.ben_gua) && isNonEmptyString(ctx.ben_gua.name));

  const validSixLines =
    Array.isArray(ctx.lines) &&
    ctx.lines.length === 6 &&
    ctx.lines.every((v) => isValidHexagramLineValue(v));

  const validSixYaoRows =
    Array.isArray(ctx.yao_rows) &&
    ctx.yao_rows.length === 6 &&
    ctx.yao_rows.every((r) => isPlainObject(r) && isValidHexagramLineValue(r.value));

  const hasStructuredHexField =
    hasOrigName ||
    "lines" in ctx ||
    "yao_rows" in ctx ||
    "moving_lines" in ctx ||
    "changed_hexagram" in ctx;

  // 兼容合参仅传 summary_zh 文本的旧卡（仅当无结构化卦象字段时启用）
  if (!hasStructuredHexField && isNonEmptyString(ctx.summary_zh)) {
    const s = ctx.summary_zh;
    const hasStaticText = /无动爻|静卦/.test(s);
    const hasMovingText = /老阳动|老阴动|动爻[：:]\s*(?:第?\s*)?[1-6]/.test(s);
    if (hasMovingText) {
      return {
        state: "moving",
        validMovingLines: [],
        hasValidHexagramBase: true,
        reason: "合参摘要包含明确动爻记录",
      };
    }
    if (hasStaticText) {
      return {
        state: "static",
        validMovingLines: [],
        hasValidHexagramBase: true,
        reason: "合参摘要明确标注为静卦（无动爻）",
      };
    }
    return {
      state: "missing_or_invalid",
      validMovingLines: [],
      hasValidHexagramBase: false,
      reason: "合参摘要未提供可核实的动爻或静卦依据",
    };
  }

  const hasValidHexagramBase = hasOrigName || validSixLines || validSixYaoRows;
  if (!hasValidHexagramBase) {
    return {
      state: "missing_or_invalid",
      validMovingLines: [],
      hasValidHexagramBase: false,
      reason: "缺少有效本卦或完整六爻记录，不可臆断静卦",
    };
  }

  const hasMovingLinesKey = "moving_lines" in ctx;
  if (hasMovingLinesKey) {
    const rawMoving = ctx.moving_lines;
    if (!Array.isArray(rawMoving)) {
      return {
        state: "missing_or_invalid",
        validMovingLines: [],
        hasValidHexagramBase: true,
        reason: "动爻字段格式无效（非数组），不臆断静卦亦不强制动变",
      };
    }
    const validSet = new Set<number>();
    let invalidCount = 0;
    for (const item of rawMoving) {
      if (isValidLineNumber(item)) {
        validSet.add(item);
      } else {
        invalidCount += 1;
      }
    }
    if (validSet.size > 0 && invalidCount === 0) {
      return {
        state: "moving",
        validMovingLines: Array.from(validSet).sort((a, b) => a - b),
        hasValidHexagramBase: true,
        reason: "存在真实合法动爻",
      };
    }
    if (invalidCount > 0) {
      return {
        state: "missing_or_invalid",
        validMovingLines: Array.from(validSet).sort((a, b) => a - b),
        hasValidHexagramBase: true,
        reason: "动爻数组含越界或非法爻位，按无效动爻标缺处理",
      };
    }
    // rawMoving 为显式空数组 [] 且有有效本卦基础 -> 确认为静卦
    return {
      state: "static",
      validMovingLines: [],
      hasValidHexagramBase: true,
      reason: "已核实本卦且无动爻（静卦）",
    };
  }

  // 未显式提供 moving_lines 字段时，仅当存在完整 6 爻（6/7/8/9）记录才可核实动静；否则严格判为缺失，绝不臆断静卦
  if (validSixLines) {
    const derived = (ctx.lines as number[])
      .map((v, idx) => (v === 6 || v === 9 ? idx + 1 : 0))
      .filter(Boolean);
    return derived.length > 0
      ? {
          state: "moving",
          validMovingLines: derived,
          hasValidHexagramBase: true,
          reason: "由完整六爻数值核实存在老阴/老阳动爻",
        }
      : {
          state: "static",
          validMovingLines: [],
          hasValidHexagramBase: true,
          reason: "完整六爻均为少阳/少阴（静卦）",
        };
  }

  if (validSixYaoRows) {
    const derived = (ctx.yao_rows as Array<{ pos?: unknown; value: number }>)
      .map((r, idx) =>
        r.value === 6 || r.value === 9
          ? isValidLineNumber(r.pos)
            ? r.pos
            : idx + 1
          : 0
      )
      .filter(Boolean);
    return derived.length > 0
      ? {
          state: "moving",
          validMovingLines: derived,
          hasValidHexagramBase: true,
          reason: "由完整六爻排盘行核实存在老阴/老阳动爻",
        }
      : {
          state: "static",
          validMovingLines: [],
          hasValidHexagramBase: true,
          reason: "完整六爻排盘行均为静爻（静卦）",
        };
  }

  return {
    state: "missing_or_invalid",
    validMovingLines: [],
    hasValidHexagramBase: true,
    reason: "缺少动爻字段与完整六爻数值，不臆断静卦亦不强制动变",
  };
}

function extractValidMovingLines(ctx: Record<string, unknown>): {
  explicitFieldPresent: boolean;
  validLines: number[];
} {
  const validSet = new Set<number>();
  let explicitFieldPresent = false;

  const arrayKeys = ["moving_lines", "dong_yao", "changing_lines", "moving_line_numbers"];
  for (const k of arrayKeys) {
    if (k in ctx) {
      explicitFieldPresent = true;
      const val = ctx[k];
      if (Array.isArray(val)) {
        for (const item of val) {
          if (isValidLineNumber(item)) validSet.add(item);
        }
      }
    }
  }

  const singleKeys = ["moving_yao", "moving_line", "dong_yao_index", "yuantang_yao", "dong_line"];
  for (const k of singleKeys) {
    if (k in ctx) {
      explicitFieldPresent = true;
      const val = ctx[k];
      if (isValidLineNumber(val)) validSet.add(val);
    }
  }

  const lineListKeys = ["lines", "yaos", "six_lines", "yao_list"];
  for (const k of lineListKeys) {
    const val = ctx[k];
    if (Array.isArray(val) && val.length > 0) {
      let hasLineObjs = false;
      val.forEach((item, idx) => {
        if (!isPlainObject(item)) return;
        hasLineObjs = true;
        const movingFlag =
          item.is_moving === true ||
          item.moving === true ||
          item.is_dong === true ||
          item.dong === true;
        if (movingFlag) {
          const pos = isValidLineNumber(item.position)
            ? item.position
            : isValidLineNumber(item.line)
            ? item.line
            : isValidLineNumber(item.index)
            ? item.index
            : idx + 1;
          if (isValidLineNumber(pos)) validSet.add(pos);
        }
      });
      if (hasLineObjs) explicitFieldPresent = true;
    }
  }

  return {
    explicitFieldPresent,
    validLines: Array.from(validSet).sort((a, b) => a - b),
  };
}

function detectChangedHexagram(
  ctx: Record<string, unknown>,
  movingInfo: { explicitFieldPresent: boolean; validLines: number[] }
): boolean {
  if (movingInfo.validLines.length > 0) return true;
  // 若显式存在动爻字段且无任何合法动爻（如 moving_lines: [] / [0] / [7]），静卦绝不允许声称存在有效变卦
  if (movingInfo.explicitFieldPresent && movingInfo.validLines.length === 0) {
    return false;
  }
  const origName =
    (isNonEmptyString(ctx.ben_gua) && ctx.ben_gua.trim()) ||
    (isNonEmptyString(ctx.original_gua) && ctx.original_gua.trim()) ||
    (isPlainObject(ctx.ben_gua) && isNonEmptyString(ctx.ben_gua.name) && ctx.ben_gua.name.trim()) ||
    (isPlainObject(ctx.main_hexagram) && isNonEmptyString(ctx.main_hexagram.name) && ctx.main_hexagram.name.trim()) ||
    "";

  const changedKeys = ["changed_gua", "bian_gua", "zhi_gua", "changed_hexagram", "bian_hexagram"];
  for (const k of changedKeys) {
    const val = ctx[k];
    if (isNonEmptyString(val)) {
      const s = val.trim();
      if (/^(无|無|静卦|靜卦|无变卦|无动爻|none|null|-)$/i.test(s)) continue;
      if (origName && s === origName) continue;
      return true;
    }
    if (isPlainObject(val) && hasAnyRealValue(val)) {
      const cname = isNonEmptyString(val.name) ? val.name.trim() : "";
      if (cname && /^(无|無|静卦|靜卦|无变卦|none)$/i.test(cname)) continue;
      if (origName && cname && cname === origName) continue;
      return true;
    }
  }
  return false;
}

function detectTimingData(
  ctx: Record<string, unknown>,
  capabilities: PromptCapabilityResolution
): boolean {
  if (capabilities.allowFiveYearTrend) return true;
  const arrayKeys = [
    "da_yun",
    "dayun",
    "da_xian",
    "daxian",
    "dasha",
    "mahadasha",
    "vimshottari",
    "vimshottari_dasha",
    "transits",
    "transit_planets",
    "progressions",
    "annual_stars",
    "xing_xian",
  ];
  for (const k of arrayKeys) {
    const val = ctx[k];
    if (Array.isArray(val) && val.some((item) => hasAnyRealValue(item))) return true;
    if (isPlainObject(val) && hasAnyRealValue(val)) return true;
  }
  const scalarKeys = ["personal_year", "liunian_gua", "annual_gua", "current_dasha", "current_mahadasha"];
  for (const k of scalarKeys) {
    const val = ctx[k];
    if (typeof val === "number" && Number.isFinite(val)) return true;
    if (isNonEmptyString(val)) return true;
    if (isPlainObject(val) && hasAnyRealValue(val)) return true;
  }
  return false;
}

function detectPartnerData(skillId: string | undefined, ctx: Record<string, unknown>): boolean {
  const hasB =
    (isPlainObject(ctx.person_b) && hasAnyRealValue(ctx.person_b)) ||
    (isPlainObject(ctx.chart_b) && hasAnyRealValue(ctx.chart_b)) ||
    (isPlainObject(ctx.partner) && hasAnyRealValue(ctx.partner)) ||
    (isPlainObject(ctx.person2) && hasAnyRealValue(ctx.person2)) ||
    (isPlainObject(ctx.b) && hasAnyRealValue(ctx.b)) ||
    (isPlainObject(ctx.female) && hasAnyRealValue(ctx.female)) ||
    isNonEmptyString(ctx.person_b_mansion) ||
    isNonEmptyString(ctx.partner_nakshatra);

  if (skillId === "vedic-synastry" || skillId === "xiuyao-hehun") {
    const hasA =
      (isPlainObject(ctx.person_a) && hasAnyRealValue(ctx.person_a)) ||
      (isPlainObject(ctx.chart_a) && hasAnyRealValue(ctx.chart_a)) ||
      (isPlainObject(ctx.person1) && hasAnyRealValue(ctx.person1)) ||
      (isPlainObject(ctx.a) && hasAnyRealValue(ctx.a)) ||
      (isPlainObject(ctx.male) && hasAnyRealValue(ctx.male)) ||
      isNonEmptyString(ctx.person_a_mansion) ||
      isNonEmptyString(ctx.host_nakshatra);
    return hasA && hasB;
  }
  return hasB;
}

function detectAspectsData(ctx: Record<string, unknown>): boolean {
  const keys = ["aspects", "natal_aspects", "major_aspects", "transit_aspects", "synastry_aspects"];
  for (const k of keys) {
    const val = ctx[k];
    if (Array.isArray(val) && val.some((item) => hasAnyRealValue(item))) return true;
  }
  return false;
}

function detectOrientationsData(ctx: Record<string, unknown>): boolean {
  const listKeys = ["cards", "drawn_cards", "runes", "drawn_runes", "spread_cards"];
  const validOrientRegex = /^(upright|reversed|正位|逆位)$/i;
  for (const k of listKeys) {
    const val = ctx[k];
    if (!Array.isArray(val)) continue;
    for (const item of val) {
      if (!isPlainObject(item)) continue;
      if (typeof item.reversed === "boolean" || typeof item.is_reversed === "boolean") {
        return true;
      }
      if (isNonEmptyString(item.orientation) && validOrientRegex.test(item.orientation.trim())) {
        return true;
      }
      if (isNonEmptyString(item.position_type) && validOrientRegex.test(item.position_type.trim())) {
        return true;
      }
    }
  }
  return false;
}

function detectD9Data(ctx: Record<string, unknown>): boolean {
  const keys = ["d9", "navamsa", "d9_chart", "varga_d9", "d9_planets", "navamsa_chart"];
  for (const k of keys) {
    if (hasAnyRealValue(ctx[k])) return true;
  }
  if (isPlainObject(ctx.vargas) && hasAnyRealValue(ctx.vargas.D9 ?? ctx.vargas.d9)) {
    return true;
  }
  return false;
}

function detectCeziStrokesData(ctx: Record<string, unknown>): boolean {
  if (typeof ctx.strokes === "number" && Number.isFinite(ctx.strokes) && ctx.strokes > 0) return true;
  if (typeof ctx.stroke_count === "number" && Number.isFinite(ctx.stroke_count) && ctx.stroke_count > 0) return true;
  if (typeof ctx.total_strokes === "number" && Number.isFinite(ctx.total_strokes) && ctx.total_strokes > 0) return true;
  if (Array.isArray(ctx.chars) && ctx.chars.some((c) => isPlainObject(c) && typeof c.strokes === "number" && c.strokes > 0)) {
    return true;
  }
  if (isPlainObject(ctx.meihua_gua) && hasAnyRealValue(ctx.meihua_gua)) return true;
  return false;
}

/**
 * 核实当前盘面的真实结构化字段值（绝不仅看键名），供 40 术数方向门禁与排序使用。
 */
export function inspectChartDirectionEvidence(
  skillId: string | undefined,
  contextJson: Record<string, unknown> | undefined | null,
  capabilities: PromptCapabilityResolution,
  question?: string
): ChartDirectionEvidence {
  const emptyEvidence: ChartDirectionEvidence = {
    hasValidChartEvidence: false,
    validMovingLines: [],
    hasValidMovingLines: false,
    hasValidChangedHexagram: false,
    hasValidTimingData: false,
    hasValidPartnerData: false,
    hasValidAspectsData: false,
    hasValidOrientationsData: false,
    hasValidD9Data: false,
    hasValidCeziStrokesData: false,
  };

  if (!isPlainObject(contextJson) || Object.keys(contextJson).length === 0) {
    return emptyEvidence;
  }
  if (skillId && DEFERRED_SET.has(skillId)) {
    return emptyEvidence;
  }

  let hasValidChartEvidence = false;
  if (skillId === "cross-system") {
    const cs = extractCrossSystemGuidedOverview(contextJson, question);
    hasValidChartEvidence = Boolean(cs && cs.totalFocusCount > 0);
  } else if (skillId && isGuidedExplainerSkill(skillId)) {
    const overview = extractGuidedPilotOverview(skillId, contextJson, question);
    hasValidChartEvidence = Boolean(overview && overview.focuses.length > 0);
  } else {
    hasValidChartEvidence = hasAnyRealValue(contextJson);
  }

  if (!hasValidChartEvidence) {
    return emptyEvidence;
  }

  const hexState = classifyHexagramMovingState(skillId, contextJson);
  const movingInfo = extractValidMovingLines(contextJson);
  const hasValidMovingLines = hexState
    ? hexState.state === "moving"
    : movingInfo.validLines.length > 0;
  const hasValidChangedHexagram = hexState
    ? hexState.state === "moving"
    : detectChangedHexagram(contextJson, movingInfo);
  const hasValidTimingData = detectTimingData(contextJson, capabilities);
  const hasValidPartnerData = detectPartnerData(skillId, contextJson);
  const hasValidAspectsData = detectAspectsData(contextJson);
  const hasValidOrientationsData = detectOrientationsData(contextJson);
  const hasValidD9Data = detectD9Data(contextJson);
  const hasValidCeziStrokesData = detectCeziStrokesData(contextJson);

  return {
    hasValidChartEvidence: true,
    validMovingLines: hexState ? hexState.validMovingLines : movingInfo.validLines,
    hasValidMovingLines,
    hasValidChangedHexagram,
    hasValidTimingData,
    hasValidPartnerData,
    hasValidAspectsData,
    hasValidOrientationsData,
    hasValidD9Data,
    hasValidCeziStrokesData,
  };
}

function getDirectionIneligibleReason(
  dir: string,
  skillId: string | undefined,
  evidence: ChartDirectionEvidence,
  capabilities: PromptCapabilityResolution
): string | null {
  if (!evidence.hasValidChartEvidence) {
    return "当前盘面缺少有效结构化依据，暂不自动推荐";
  }

  // 1. 动爻 / 变爻 / 变象 / 变卦方向：必须有真实合法动爻（1-6 整数）或真实变卦
  if (/动爻|变爻|变象|动变/.test(dir) && !evidence.hasValidMovingLines) {
    return "当前为静卦或无合法动爻（1–6），不推荐动爻/变象方向";
  }
  if (/变卦|之卦/.test(dir) && !evidence.hasValidChangedHexagram) {
    return "当前无有效变卦依据，不推荐依赖变卦的方向";
  }

  // 2. 运限 / 大运 / 大限 / 流年 / 行运方向：无真实运限数据时禁止推荐
  if (
    /大运|大限|行限|流年|行运/.test(dir) &&
    skillId !== "huangji-jingshi" &&
    !capabilities.allowFiveYearTrend &&
    !evidence.hasValidTimingData
  ) {
    return "当前盘面缺少有效运限/流年数据，不推荐运限方向";
  }

  // 3. 双人 / 双方 / 伴侣合盘方向：无完整双方数据时禁止推荐
  if (
    (skillId === "vedic-synastry" || skillId === "xiuyao-hehun") &&
    /双方|宿曜关系|星宿契合|互动|互补|磨合/.test(dir) &&
    !evidence.hasValidPartnerData
  ) {
    return "缺少完整甲乙双方盘面数据，不推荐双人合盘方向";
  }

  // 4. 相位方向：无真实相位数组时禁止推荐
  if (/相位/.test(dir) && !evidence.hasValidAspectsData) {
    return "当前盘面无有效相位数据，不推荐相位方向";
  }

  // 5. 正逆位方向：无真实正逆位字段时禁止推荐
  if (/正逆位|逆位/.test(dir) && !evidence.hasValidOrientationsData) {
    return "当前牌面/符文缺少正逆位字段，不推荐正逆位方向";
  }

  // 6. D9 九分盘方向：无 D9 数据时禁止推荐
  if (/D9|九分盘/.test(dir) && !evidence.hasValidD9Data) {
    return "当前盘面缺少 D9 九分盘数据，不推荐 D9 方向";
  }

  // 7. 测字梅花字卦（需核定笔画）：无有效笔画数据时禁止推荐
  if (skillId === "cezi" && /梅花字卦|核定笔画/.test(dir) && !evidence.hasValidCeziStrokesData) {
    return "尚未核定有效笔画数，不推荐梅花字卦方向";
  }

  return null;
}

/**
 * 按实际盘面值、术数用途、用户问题与适用范围动态排序与标出推荐方向：
 * - 空盘/无证据/暂缓模块：recommendedSet 为空（0 推荐），绝不硬凑推荐数
 * - 静卦/缺失/越界/非法动爻、无运限、无乙方、无相位、无正逆位等：严格禁推，不因提问关键词或默认前两项重获推荐
 * - 仅对通过实值校验的合格方向排序，至多标出 2 项推荐
 */
export function rankDirectionsDynamically(
  availableDirections: string[],
  question: string | undefined,
  contextJson: Record<string, unknown> | undefined | null,
  capabilities: PromptCapabilityResolution,
  skillId?: string
): RankedDirectionsResult {
  const evidence = inspectChartDirectionEvidence(skillId, contextJson, capabilities, question);
  if (availableDirections.length === 0) {
    return {
      ordered: [],
      recommendedSet: new Set(),
      ineligibleReasons: {},
      hasValidChartEvidence: evidence.hasValidChartEvidence,
      evidence,
    };
  }

  const q = (question || "").trim();
  const ineligibleReasons: Record<string, string> = {};

  const scored = availableDirections.map((dir, origIdx) => {
    const reason = getDirectionIneligibleReason(dir, skillId, evidence, capabilities);
    if (reason) {
      ineligibleReasons[dir] = reason;
      return { dir, origIdx, eligible: false, score: -1000 - origIdx };
    }

    let score = 0;
    for (const rule of DIRECTION_INTENT_KEYWORDS) {
      if (q && rule.qPattern.test(q) && rule.dirPattern.test(dir)) {
        score += rule.weight;
      }
    }
    if (evidence.hasValidMovingLines && /动爻|变爻|变象|变卦/.test(dir)) {
      score += 6;
    }
    if (capabilities.allowFiveYearTrend && /大运|大限|流年|运限|走势/.test(dir)) {
      score += 3;
    }
    if (evidence.hasValidAspectsData && /相位/.test(dir)) {
      score += 2;
    }
    if (evidence.hasValidOrientationsData && /正逆位/.test(dir)) {
      score += 2;
    }
    // 对已通过实值校验的模块核心方向保留轻量基础优先级（绝不作用于不合格项或空盘）
    if (origIdx < 2) {
      score += 2 - origIdx * 0.5;
    } else {
      score += 0.5;
    }
    return { dir, origIdx, eligible: true, score };
  });

  scored.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    return b.score - a.score || a.origIdx - b.origIdx;
  });

  const eligibleItems = scored.filter((s) => s.eligible);
  // 绝不强行凑推荐数：只从真正合格且有正向得分的项中至多选 2 项
  const recommendedSet = new Set<string>();
  if (evidence.hasValidChartEvidence && eligibleItems.length > 0) {
    for (const item of eligibleItems) {
      if (recommendedSet.size >= 2) break;
      if (item.score > 0) {
        recommendedSet.add(item.dir);
      }
    }
  }

  return {
    ordered: scored.map((s) => s.dir),
    recommendedSet,
    ineligibleReasons,
    hasValidChartEvidence: evidence.hasValidChartEvidence,
    evidence,
  };
}

const MOVING_CHANGE_DIR_REGEX = /动爻|变爻|变象|动变|变卦|之卦/;

/**
 * 防止旧偏好、旧草稿或外部调用把静卦/缺失动爻下不合法的动变方向继续注入提示词。
 * - 对于大衍/六爻：仅当 state === "moving" 允许动爻/变卦相关方向；static 与 missing_or_invalid 一律拦截。
 * - 对于合参 cross-system：若没有任何子盘拥有有效动爻，则拦截合参顶层选中方向里的动变项。
 */
export function filterEligibleDirectionsForChart(
  skillId: string | undefined,
  directions: string[] | undefined,
  contextJson: Record<string, unknown> | undefined | null
): string[] | undefined {
  if (!directions || directions.length === 0) return directions;

  const hexState = classifyHexagramMovingState(skillId, contextJson);
  if (hexState && hexState.state !== "moving") {
    return directions.filter((d) => !MOVING_CHANGE_DIR_REGEX.test(d));
  }

  if (skillId === "cross-system" && isPlainObject(contextJson) && Array.isArray(contextJson.evidence_cards)) {
    const cards = contextJson.evidence_cards as Array<Record<string, unknown>>;
    const hexCards = cards.filter(
      (c) => c.system_id === "dayan-yijing" || c.system_id === "liuyao-divination"
    );
    if (hexCards.length > 0) {
      const anyHexMoving = hexCards.some((c) => {
        const subCtx = isPlainObject(c.sub_context) && Object.keys(c.sub_context).length > 0
          ? c.sub_context
          : { summary_zh: typeof c.summary_zh === "string" ? c.summary_zh : "" };
        return classifyHexagramMovingState(String(c.system_id), subCtx)?.state === "moving";
      });
      if (!anyHexMoving) {
        return directions.filter((d) => !MOVING_CHANGE_DIR_REGEX.test(d));
      }
    }
  }

  return directions;
}
