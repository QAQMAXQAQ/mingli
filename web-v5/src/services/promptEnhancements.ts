import type { LifeDomainKey } from "../types";
import { classifyHexagramMovingState } from "./promptDirectionRanker";

export type { LifeDomainKey };

export interface DomainSpec {
  key: LifeDomainKey;
  label: string;
  keywords: RegExp;
  detailRule: string;
  fiveYearRule: string;
}

export const LIFE_DOMAIN_SPECS: ReadonlyArray<DomainSpec> = [
  {
    key: "career",
    label: "事业",
    keywords: /事业|工作|职业|职场|创业|跳槽|升职|岗位|考公|考编|学业|合伙|生意|公司|转行|offer|面试|仕途/,
    detailRule: "事业：职业倾向（如技术、策划、管理类）、工作层次（稳定或波动）、创业 / 打工适配性、合伙 / 单干建议。",
    fiveYearRule: "事业：是否有岗位调动、换工作、创业尝试等倾向；合伙风险期 / 跳槽良机的具体年份或窗口。",
  },
  {
    key: "wealth",
    label: "财运",
    keywords: /财|钱|收入|投资|理财|发财|暴富|负债|债务|买房|房产|股票|基金|副业|盈利|破财|资金|生意/,
    detailRule: "财运：财富级别（平民 / 小富 / 中富 / 高阶）、主要来源（正财 / 偏财 / 专业溢价 / 其他）、聚财与耗财特征。",
    fiveYearRule: "财运：收入增长期、破财风险期、财富来源（工资 / 投资 / 其他）变化节点。",
  },
  {
    key: "love",
    label: "婚恋",
    keywords: /感情|婚|恋|桃花|对象|伴侣|分手|复合|脱单|老公|老婆|男友|女友|夫妻|正缘|合婚|情感|姻缘/,
    detailRule: "婚恋：感情性格（敏感 / 理性 / 主导性）、适配对象（年龄、性格、经济条件）、早婚 / 晚婚倾向、潜在婚姻风险提示。",
    fiveYearRule: "婚恋：恋爱萌芽期、分手 / 矛盾高发期、结婚可能年份、潜在婚姻风险提示。",
  },
  {
    key: "children",
    label: "子女",
    keywords: /子女|孩子|怀孕|备孕|生育|二胎|头胎|育儿|宝宝|儿子|女儿|添丁/,
    detailRule: "子女：子女性别倾向参考（头胎男 / 女，仅依传统象意）、生育时间节点、子女数量与缘分深浅。",
    fiveYearRule: "子女：怀孕 / 生产可能年份、头胎性别倾向参考、育儿需注意的时间节点。",
  },
  {
    key: "family",
    label: "六亲",
    keywords: /六亲|父母|爸妈|父亲|母亲|长辈|家人|兄弟|姐妹|家庭|亲戚|婆媳|家宅/,
    detailRule: "六亲：与父母 / 兄弟姐妹的关系亲疏、帮扶力度及潜在矛盾。",
    fiveYearRule: "六亲：与父母 / 兄弟姐妹关系波动期、需关注长辈健康的年份。",
  },
  {
    key: "health",
    label: "健康",
    keywords: /健康|身体|病|体检|手术|外伤|睡眠|抑郁|焦虑|体质|脾胃|肝胆|心脏|养生|疾厄/,
    detailRule: "健康：先天薄弱器官（如肝胆 / 脾胃等）、易患疾病类型（慢性 / 急性）、需重点关注的体质问题（传统参考，不替代医疗诊断）。",
    fiveYearRule: "健康：身体状态平稳期、疾病易发期、外伤 / 手术风险提示。",
  },
];

export const ALL_LIFE_DOMAIN_KEYS: ReadonlyArray<LifeDomainKey> = LIFE_DOMAIN_SPECS.map((d) => d.key);

export type SkillPurpose =
  | "natal_birth"
  | "specialized"
  | "synastry"
  | "rectification"
  | "electional"
  | "fengshui"
  | "divination"
  | "card_oracle"
  | "physiognomy"
  | "image_reading"
  | "macro_cycle"
  | "natal_blueprint"
  | "cross_system";

export interface YearInterval {
  start: number;
  end: number;
}

const MIN_VALID_YEAR = 1800;
const MAX_VALID_YEAR = 2200;
const MAX_STANDARD_STEP_SPAN = 12;
const MAX_VEDIC_DASHA_SPAN = 21;

/**
 * 严格解析公历整数年份：拒绝 null / undefined / boolean / 空串 / 非法字符串 / 浮点数（如 2026.5）/ NaN / 超出合理年份范围
 */
export function parseStrictYear(raw: unknown): number | null {
  if (raw === null || raw === undefined || typeof raw === "boolean") return null;
  if (typeof raw === "number") {
    if (!Number.isInteger(raw) || raw < MIN_VALID_YEAR || raw > MAX_VALID_YEAR) return null;
    return raw;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || !/^\d{4}$/.test(trimmed)) return null;
    const n = Number(trimmed);
    if (!Number.isInteger(n) || n < MIN_VALID_YEAR || n > MAX_VALID_YEAR) return null;
    return n;
  }
  return null;
}

/**
 * 解析合法 ISO 日期字符串（YYYY-MM-DD），用于保留具备真实日期精度的运限起止字段（拒绝 2026-02-30 等非法日期）
 */
function parseStrictIsoDate(raw: unknown): { year: number; month: number; day: number } | null {
  if (typeof raw !== "string") return null;
  const m = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < MIN_VALID_YEAR || year > MAX_VALID_YEAR || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    return null;
  }
  return { year, month, day };
}

/**
 * 将合法 ISO 日期起止区间转为保守完整覆盖的整数年份区间（不夸大首尾残年）
 */
function makeValidatedDateInterval(
  rawStartDate: unknown,
  rawEndDate: unknown,
  maxSpan = MAX_VEDIC_DASHA_SPAN
): YearInterval | null {
  const s = parseStrictIsoDate(rawStartDate);
  const e = parseStrictIsoDate(rawEndDate);
  if (!s || !e) return null;
  const sMs = Date.UTC(s.year, s.month - 1, s.day);
  const eMs = Date.UTC(e.year, e.month - 1, e.day);
  if (eMs < sMs) return null;
  if ((eMs - sMs) / (365.25 * 86400000) > maxSpan + 0.5) return null;
  const coveredStart = s.month === 1 && s.day === 1 ? s.year : s.year + 1;
  const coveredEnd = e.month === 12 && e.day === 31 ? e.year : e.year - 1;
  if (coveredEnd < coveredStart) return null;
  return { start: coveredStart, end: coveredEnd };
}

function parseStrictAge(raw: unknown): number | null {
  if (raw === null || raw === undefined || typeof raw === "boolean") return null;
  if (typeof raw === "number") {
    if (!Number.isInteger(raw) || raw < 1 || raw > 130) return null;
    return raw;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!/^\d{1,3}$/.test(trimmed)) return null;
    const n = Number(trimmed);
    if (!Number.isInteger(n) || n < 1 || n > 130) return null;
    return n;
  }
  return null;
}

function makeValidatedInterval(
  rawStart: unknown,
  rawEnd: unknown,
  maxSpan = MAX_STANDARD_STEP_SPAN
): YearInterval | null {
  const start = parseStrictYear(rawStart);
  const end = parseStrictYear(rawEnd);
  if (start === null || end === null) return null;
  if (end < start) return null;
  if (end - start > maxSpan) return null;
  return { start, end };
}

/**
 * 校验给定运限/周期时间区间是否合法、连续、无断档地完整覆盖 [targetStart, targetEnd] 每一年
 */
export function coversFullYearWindow(
  intervals: YearInterval[],
  targetStart: number,
  targetEnd: number,
  maxSpan = MAX_VEDIC_DASHA_SPAN
): boolean {
  if (
    !Number.isInteger(targetStart) ||
    !Number.isInteger(targetEnd) ||
    targetStart > targetEnd ||
    targetStart < MIN_VALID_YEAR ||
    targetEnd > MAX_VALID_YEAR
  ) {
    return false;
  }
  const valid: Array<{ start: number; end: number }> = [];
  for (const iv of intervals) {
    const checked = makeValidatedInterval((iv as any)?.start, (iv as any)?.end, maxSpan);
    if (!checked) continue;
    valid.push({ start: checked.start, end: checked.end });
  }

  if (valid.length === 0) return false;

  for (let yr = targetStart; yr <= targetEnd; yr += 1) {
    if (!valid.some((iv) => yr >= iv.start && yr <= iv.end)) {
      return false;
    }
  }
  return true;
}

const SHORT_TERM_QUESTION_RE =
  /今天|今日|明天|明日|后天|本周|这周|下周|本月|这个月|下个月|近期|最近几天|未来\s*\d+\s*[天日周]|这[次笔单场回个]|当下|眼下|短期|面试|考试结果|签约/;
const LONG_TERM_EXPLICIT_RE =
  /前后\s*5\s*年|未来\s*5\s*年|五年|5年|十年|10年|大运|大限|一生|长期|全盘|全面|综合|整体|总论/;

/**
 * 判断用户是否仅问单一短期事件，避免默认发散到前后 10 年走势
 */
export function isShortTermSingleQuestion(question?: string): boolean {
  const q = (question || "").trim();
  if (!q) return false;
  if (LONG_TERM_EXPLICIT_RE.test(q)) return false;
  return SHORT_TERM_QUESTION_RE.test(q);
}

export interface SkillCapabilityRule {
  purpose: SkillPurpose;
  /** 仅本人出生本命综合分析为 true；禁止仅凭日期/提问开启 */
  eligibleForNatalEnhancements: boolean;
  /** 模块理论上是否具备多年运限推演体系 */
  supportsTimingTrend: boolean;
  /** 本体系专属运限术语（仅本命体系填写） */
  timingTerm?: string;
  /** 建议中是否适用「五行」表述 */
  usesFiveElements?: boolean;
  /** 校验实际盘面是否包含本命结构数据 */
  hasNatalChartData?: (ctx: Record<string, unknown>) => boolean;
  /** 提取实际盘面中有效的公历年份运限区间，用于校验是否完整覆盖 [anchorYear-5, anchorYear+5] */
  extractTimingIntervals?: (ctx: Record<string, unknown>) => YearInterval[];
  /** 单步运限允许的最大跨度（年），超限视为异常区间予以拒绝 */
  maxIntervalSpan?: number;
  /** 组合盘等需要多子盘各自校验覆盖时使用，避免子盘间互相填补断档 */
  hasValidTimingCoverage?: (ctx: Record<string, unknown>, targetStart: number, targetEnd: number) => boolean;
  /** 缺少运限数据或未覆盖前后 5 年时的 UI 提示（仅用于前端展示，不注入提示词） */
  timingUnavailableReason?: string;
}

export interface PromptCapabilityResolution {
  skillId: string;
  purpose: SkillPurpose;
  allowLifeDomains: boolean;
  allowCoreAdvice: boolean;
  supportsTimingTrend: boolean;
  hasTimingData: boolean;
  allowFiveYearTrend: boolean;
  /** 单一短期问题默认不发散 10 年，仅在非短期问题且盘面覆盖前后 5 年时为 true */
  defaultFiveYearTrend: boolean;
  shortTermQuestionDetected: boolean;
  timingTerm?: string;
  usesFiveElements: boolean;
  timingUnavailableReason?: string;
}

const NON_NATAL_MINGYU_SUBSYSTEMS = new Set([
  "奇门择日",
  "居家风水",
  "老黄历择吉",
  "卢恩符文",
  "宿曜星占",
  "人类图",
  "玛雅历",
  "姓名学分析",
]);

function getSummaryText(ctx: Record<string, unknown>): string {
  return typeof (ctx as any)?.summary_zh === "string" ? String((ctx as any).summary_zh) : "";
}

function extractBirthYear(ctx: Record<string, unknown>): number | null {
  const c = ctx as any;
  const candidates = [
    c?.true_solar_time_info?.true_solar_date,
    c?.true_solar_time_info?.clock_datetime,
    c?.bazi?.solar_date_tst,
    c?.birth?.solar_date,
    c?.solar_date,
  ];
  for (const raw of candidates) {
    if (typeof raw === "string") {
      const m = raw.match(/\b(19\d{2}|20\d{2})\b/);
      if (m) return Number(m[1]);
    }
  }
  const s = getSummaryText(ctx);
  const sm = s.match(/(?:真太阳时|钟表时间|出生时间)[：:]\s*(19\d{2}|20\d{2})-/);
  if (sm) return Number(sm[1]);
  return null;
}

function hasBaziChart(ctx: Record<string, unknown>): boolean {
  const c = ctx as any;
  if (c?.bazi && typeof c.bazi === "object") return true;
  const s = getSummaryText(ctx);
  return /八字四柱|日元|日主/.test(s);
}

function extractBaziTimingIntervals(ctx: Record<string, unknown>): YearInterval[] {
  const c = ctx as any;
  const out: YearInterval[] = [];
  if (Array.isArray(c?.bazi?.da_yun)) {
    const arr = c.bazi.da_yun;
    for (let i = 0; i < arr.length; i += 1) {
      const d = arr[i];
      // 严禁使用下一步 start_year 或默认 +9 填平缺失的 end_year；必须同时具备合法 start_year 与 end_year 且无倒序/异常跨度
      const iv = makeValidatedInterval(d?.start_year, d?.end_year, MAX_STANDARD_STEP_SPAN);
      if (iv) out.push(iv);
    }
    return out;
  }

  const s = getSummaryText(ctx);
  const dyLine = s.match(/大运排布[：:]([^\n]+)/);
  if (dyLine) {
    // 摘要路径同样严禁由单点起始年份向下一运反推填平断档，仅采信显式起止年份区间（如 2015-2024年）
    const rangeRe = /(\d{4})\s*[-–~至]\s*(\d{4})年/g;
    let m: RegExpExecArray | null;
    while ((m = rangeRe.exec(dyLine[1])) !== null) {
      const iv = makeValidatedInterval(m[1], m[2], MAX_STANDARD_STEP_SPAN);
      if (iv) out.push(iv);
    }
  }
  return out;
}

function hasZiweiChart(ctx: Record<string, unknown>): boolean {
  const c = ctx as any;
  if (c?.ziwei && typeof c.ziwei === "object") return true;
  const s = getSummaryText(ctx);
  return /紫微命盘|紫微局数|命宫/.test(s);
}

function extractZiweiTimingIntervals(ctx: Record<string, unknown>): YearInterval[] {
  const birthYear = extractBirthYear(ctx);
  if (!birthYear) return [];
  const c = ctx as any;
  const out: YearInterval[] = [];

  if (Array.isArray(c?.ziwei?.palaces)) {
    for (const p of c.ziwei.palaces) {
      const r = p?.decadal?.range;
      if (Array.isArray(r) && r.length === 2) {
        const a1 = parseStrictAge(r[0]);
        const a2 = parseStrictAge(r[1]);
        if (a1 !== null && a2 !== null && a2 >= a1 && a2 - a1 <= MAX_STANDARD_STEP_SPAN) {
          const iv = makeValidatedInterval(birthYear + a1 - 1, birthYear + a2 - 1, MAX_STANDARD_STEP_SPAN);
          if (iv) out.push(iv);
        }
      }
    }
    return out;
  }

  const s = getSummaryText(ctx);
  const re = /大限[：:]\s*(\d+)~(\d+)虚岁/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    const a1 = parseStrictAge(m[1]);
    const a2 = parseStrictAge(m[2]);
    if (a1 !== null && a2 !== null && a2 >= a1 && a2 - a1 <= MAX_STANDARD_STEP_SPAN) {
      const iv = makeValidatedInterval(birthYear + a1 - 1, birthYear + a2 - 1, MAX_STANDARD_STEP_SPAN);
      if (iv) out.push(iv);
    }
  }
  return out;
}

function hasVedicNatalChart(ctx: Record<string, unknown>): boolean {
  const c = ctx as any;
  if (c?.chart_a && typeof c.chart_a === "object" && !c?.chart_b && !c?.tajika_contact && !c?.life_events) {
    return true;
  }
  return /印度吠陀恒星黄道星盘/.test(getSummaryText(ctx));
}

function extractVedicTimingIntervals(ctx: Record<string, unknown>): YearInterval[] {
  const c = ctx as any;
  const out: YearInterval[] = [];
  if (Array.isArray(c?.chart_a?.vimshottari_dasha)) {
    for (const d of c.chart_a.vimshottari_dasha) {
      const iv =
        d?.start_year !== undefined || d?.end_year !== undefined
          ? makeValidatedInterval(d?.start_year, d?.end_year, MAX_VEDIC_DASHA_SPAN)
          : makeValidatedDateInterval(d?.start_date, d?.end_date, MAX_VEDIC_DASHA_SPAN);
      if (iv) out.push(iv);
    }
    return out;
  }

  const s = getSummaryText(ctx);
  const dashaLine = s.match(/大运周期[：:]([^\n]+)/);
  if (dashaLine) {
    const re = /\((\d{4})-(\d{4})\)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(dashaLine[1])) !== null) {
      const iv = makeValidatedInterval(m[1], m[2], MAX_VEDIC_DASHA_SPAN);
      if (iv) out.push(iv);
    }
  }
  return out;
}

function extractGenericYearIntervals(items: unknown): YearInterval[] {
  if (!Array.isArray(items)) return [];
  const out: YearInterval[] = [];
  for (const item of items) {
    if (typeof item === "number") {
      const iv = makeValidatedInterval(item, item, MAX_STANDARD_STEP_SPAN);
      if (iv) out.push(iv);
    } else if (item && typeof item === "object") {
      const obj = item as any;
      const rawStart = obj.start_year !== undefined ? obj.start_year : obj.year;
      const rawEnd = obj.end_year !== undefined ? obj.end_year : obj.start_year !== undefined ? undefined : obj.year;
      const iv = makeValidatedInterval(rawStart, rawEnd, MAX_STANDARD_STEP_SPAN);
      if (iv) out.push(iv);
    }
  }
  return out;
}

function hasCombinedBaziZiweiTimingCoverage(
  ctx: Record<string, unknown>,
  targetStart: number,
  targetEnd: number
): boolean {
  const hasB = hasBaziChart(ctx);
  const hasZ = hasZiweiChart(ctx);
  if (!hasB && !hasZ) return false;
  // 组合盘若双盘皆存在，禁止用一盘区间填平另一盘断档；必须各自连续覆盖目标窗口
  if (hasB && hasZ) {
    return (
      coversFullYearWindow(extractBaziTimingIntervals(ctx), targetStart, targetEnd, MAX_STANDARD_STEP_SPAN) &&
      coversFullYearWindow(extractZiweiTimingIntervals(ctx), targetStart, targetEnd, MAX_STANDARD_STEP_SPAN)
    );
  }
  if (hasB) {
    return coversFullYearWindow(extractBaziTimingIntervals(ctx), targetStart, targetEnd, MAX_STANDARD_STEP_SPAN);
  }
  return coversFullYearWindow(extractZiweiTimingIntervals(ctx), targetStart, targetEnd, MAX_STANDARD_STEP_SPAN);
}

function hasQizhengChart(ctx: Record<string, unknown>): boolean {
  const c = ctx as any;
  if (Array.isArray(c?.eleven_bodies) && c.eleven_bodies.length > 0) return true;
  return /七政四余星盘/.test(getSummaryText(ctx));
}

function extractQizhengTimingIntervals(ctx: Record<string, unknown>): YearInterval[] {
  const c = ctx as any;
  return [
    ...extractGenericYearIntervals(c?.dongwei_daxian),
    ...extractGenericYearIntervals(c?.daxian),
    ...extractGenericYearIntervals(c?.timing_years),
  ];
}

function hasWesternAstroChart(ctx: Record<string, unknown>): boolean {
  const c = ctx as any;
  if (Array.isArray(c?.natal_planets) && c.natal_planets.length > 0) return true;
  return /西洋占星本命/.test(getSummaryText(ctx));
}

function extractWesternAstroTimingIntervals(ctx: Record<string, unknown>): YearInterval[] {
  const c = ctx as any;
  return [
    ...extractGenericYearIntervals(c?.progressions),
    ...extractGenericYearIntervals(c?.solar_returns),
    ...extractGenericYearIntervals(c?.yearly_transits),
  ];
}

function hasHeluoChart(ctx: Record<string, unknown>): boolean {
  const c = ctx as any;
  if (c?.pre_hex && typeof c.pre_hex === "object") return true;
  return /河洛理数命卦/.test(getSummaryText(ctx));
}

function extractHeluoTimingIntervals(ctx: Record<string, unknown>): YearInterval[] {
  const c = ctx as any;
  return [
    ...extractGenericYearIntervals(c?.annual_hexes),
    ...extractGenericYearIntervals(c?.timing_years),
  ];
}

function hasMingyuNatalChart(ctx: Record<string, unknown>): boolean {
  const c = ctx as any;
  const sub = typeof c?.subsystem === "string" ? c.subsystem.trim() : "";
  if (sub && NON_NATAL_MINGYU_SUBSYSTEMS.has(sub)) return false;
  return hasBaziChart(ctx) || hasZiweiChart(ctx);
}

/**
 * V5-S7: 提取指定术数实际盘面中经严格校验的有效运限/时间区间（供外部回答年份核查复用，与五年前后能力判定完全同源）
 */
export function extractSkillTimingIntervals(
  skillId: string,
  ctx?: Record<string, unknown>
): YearInterval[] {
  if (!ctx || typeof ctx !== "object") return [];
  if (skillId === "bazi") return extractBaziTimingIntervals(ctx);
  if (skillId === "ziwei") return extractZiweiTimingIntervals(ctx);
  if (skillId === "bazi-ziwei") {
    return [...extractBaziTimingIntervals(ctx), ...extractZiweiTimingIntervals(ctx)];
  }
  if (skillId === "qizheng-siyu") return extractQizhengTimingIntervals(ctx);
  if (skillId === "western-astro") return extractWesternAstroTimingIntervals(ctx);
  if (skillId === "heluo-lishu") return extractHeluoTimingIntervals(ctx);
  if (skillId === "vedic-calculator" || skillId === "vedic-dasha" || skillId === "vedic-tajika") {
    return extractVedicTimingIntervals(ctx);
  }
  return [];
}

const EXCLUDED_RULE = (purpose: SkillPurpose): SkillCapabilityRule => ({
  purpose,
  eligibleForNatalEnhancements: false,
  supportsTimingTrend: false,
});

/**
 * 全部 35 个注册术数 + bazi-ziwei + cross-system 显式能力白名单（按模块用途 + 实际盘面与运限区间覆盖判定）
 */
export const SKILL_CAPABILITY_WHITELIST: Record<string, SkillCapabilityRule> = {
  bazi: {
    purpose: "natal_birth",
    eligibleForNatalEnhancements: true,
    supportsTimingTrend: true,
    timingTerm: "大运与流年",
    usesFiveElements: true,
    hasNatalChartData: hasBaziChart,
    extractTimingIntervals: extractBaziTimingIntervals,
    maxIntervalSpan: MAX_STANDARD_STEP_SPAN,
    timingUnavailableReason: "当前盘面大运区间未完整覆盖基准年前后 5 年，暂不启用五年走势",
  },
  ziwei: {
    purpose: "natal_birth",
    eligibleForNatalEnhancements: true,
    supportsTimingTrend: true,
    timingTerm: "大限与流年叠宫",
    usesFiveElements: false,
    hasNatalChartData: hasZiweiChart,
    extractTimingIntervals: extractZiweiTimingIntervals,
    maxIntervalSpan: MAX_STANDARD_STEP_SPAN,
    timingUnavailableReason: "当前盘面缺少出生年份或大限公历区间未覆盖基准年前后 5 年，暂不启用五年走势",
  },
  "bazi-ziwei": {
    purpose: "natal_birth",
    eligibleForNatalEnhancements: true,
    supportsTimingTrend: true,
    timingTerm: "大运、大限与流年",
    usesFiveElements: true,
    hasNatalChartData: (ctx) => hasBaziChart(ctx) || hasZiweiChart(ctx),
    hasValidTimingCoverage: hasCombinedBaziZiweiTimingCoverage,
    timingUnavailableReason: "当前双盘大运/大限区间未完整覆盖基准年前后 5 年，暂不启用五年走势",
  },
  "qizheng-siyu": {
    purpose: "natal_birth",
    eligibleForNatalEnhancements: true,
    supportsTimingTrend: true,
    timingTerm: "洞微大限与行限",
    usesFiveElements: true,
    hasNatalChartData: hasQizhengChart,
    extractTimingIntervals: extractQizhengTimingIntervals,
    timingUnavailableReason: "当前星盘仅含本命十一曜入宿，未排覆盖前后 5 年的洞微大限数据，暂不启用五年走势",
  },
  "western-astro": {
    purpose: "natal_birth",
    eligibleForNatalEnhancements: true,
    supportsTimingTrend: true,
    timingTerm: "推运与行运周期",
    usesFiveElements: false,
    hasNatalChartData: hasWesternAstroChart,
    extractTimingIntervals: extractWesternAstroTimingIntervals,
    timingUnavailableReason: "当前星盘仅含本命与单日流日行运，未排覆盖前后 5 年的推运数据，暂不启用五年走势",
  },
  mingyu: {
    purpose: "natal_birth",
    eligibleForNatalEnhancements: true,
    supportsTimingTrend: true,
    timingTerm: "大运、大限与流年",
    usesFiveElements: true,
    hasNatalChartData: hasMingyuNatalChart,
    hasValidTimingCoverage: hasCombinedBaziZiweiTimingCoverage,
    timingUnavailableReason: "当前盘面大运/大限区间未完整覆盖基准年前后 5 年，暂不启用五年走势",
  },
  "vedic-core": {
    purpose: "natal_birth",
    eligibleForNatalEnhancements: true,
    supportsTimingTrend: true,
    timingTerm: "Vimshottari 大运周期",
    usesFiveElements: false,
    hasNatalChartData: hasVedicNatalChart,
    extractTimingIntervals: extractVedicTimingIntervals,
    maxIntervalSpan: MAX_VEDIC_DASHA_SPAN,
    timingUnavailableReason: "当前星盘 Vimshottari 大运区间未完整覆盖基准年前后 5 年，暂不启用五年走势",
  },
  "vedic-calculator": {
    purpose: "natal_birth",
    eligibleForNatalEnhancements: true,
    supportsTimingTrend: true,
    timingTerm: "Vimshottari 大运周期",
    usesFiveElements: false,
    hasNatalChartData: hasVedicNatalChart,
    extractTimingIntervals: extractVedicTimingIntervals,
    maxIntervalSpan: MAX_VEDIC_DASHA_SPAN,
    timingUnavailableReason: "当前星盘 Vimshottari 大运区间未完整覆盖基准年前后 5 年，暂不启用五年走势",
  },
  "heluo-lishu": {
    purpose: "natal_birth",
    eligibleForNatalEnhancements: true,
    supportsTimingTrend: true,
    timingTerm: "前后天命卦与流年卦",
    usesFiveElements: true,
    hasNatalChartData: hasHeluoChart,
    extractTimingIntervals: extractHeluoTimingIntervals,
    timingUnavailableReason: "当前命卦仅含单年流年卦，未覆盖基准年前后 5 年，暂不启用五年走势",
  },

  // === 非本人综合本命模块（显式排除，不注入通用三项）===
  "vedic-career": EXCLUDED_RULE("specialized"),
  "vedic-love": EXCLUDED_RULE("specialized"),
  "vedic-reader": EXCLUDED_RULE("image_reading"),
  "vedic-rectifier": EXCLUDED_RULE("rectification"),
  "vedic-synastry": EXCLUDED_RULE("synastry"),
  "xiuyao-hehun": EXCLUDED_RULE("synastry"),
  "vedic-prashna": EXCLUDED_RULE("divination"),
  "liuyao-divination": EXCLUDED_RULE("divination"),
  "dayan-yijing": EXCLUDED_RULE("divination"),
  "lianshan-yi": EXCLUDED_RULE("divination"),
  "meihua-yishu": EXCLUDED_RULE("divination"),
  "xiaoliuren-divination": EXCLUDED_RULE("divination"),
  "qimen-forecast": EXCLUDED_RULE("divination"),
  "liuren-skill": EXCLUDED_RULE("divination"),
  jinkoujue: EXCLUDED_RULE("divination"),
  lingqijing: EXCLUDED_RULE("divination"),
  geomancy: EXCLUDED_RULE("divination"),
  "taiyi-skill": EXCLUDED_RULE("macro_cycle"),
  "xuankong-feixing": EXCLUDED_RULE("fengshui"),
  "zeri-huangli": EXCLUDED_RULE("electional"),
  tarot: EXCLUDED_RULE("card_oracle"),
  lenormand: EXCLUDED_RULE("card_oracle"),
  runes: EXCLUDED_RULE("card_oracle"),
  "tenpai-kanxiang": EXCLUDED_RULE("physiognomy"),
  numerology: EXCLUDED_RULE("natal_blueprint"),
  "mayan-tzolkin": EXCLUDED_RULE("natal_blueprint"),
  "human-design": EXCLUDED_RULE("natal_blueprint"),
  xiaochengtu: EXCLUDED_RULE("divination"),
  "yapai-shenshu": EXCLUDED_RULE("divination"),
  "huangji-jingshi": EXCLUDED_RULE("macro_cycle"),
  "huangji-guice": EXCLUDED_RULE("natal_blueprint"),
  yanqin: EXCLUDED_RULE("divination"),
  cezi: EXCLUDED_RULE("divination"),
  "cross-system": EXCLUDED_RULE("cross_system"),
};

export function resolvePromptCapabilities(
  skillId: string,
  contextJson?: Record<string, unknown>,
  options?: { anchorYear?: number; question?: string }
): PromptCapabilityResolution {
  const rule = SKILL_CAPABILITY_WHITELIST[skillId];
  if (!rule || !rule.eligibleForNatalEnhancements) {
    return {
      skillId,
      purpose: rule?.purpose ?? "divination",
      allowLifeDomains: false,
      allowCoreAdvice: false,
      supportsTimingTrend: false,
      hasTimingData: false,
      allowFiveYearTrend: false,
      defaultFiveYearTrend: false,
      shortTermQuestionDetected: isShortTermSingleQuestion(options?.question),
      usesFiveElements: false,
    };
  }

  const ctx = contextJson && typeof contextJson === "object" ? contextJson : {};
  const hasNatal = rule.hasNatalChartData ? rule.hasNatalChartData(ctx) : false;
  const anchorYear = options?.anchorYear ?? new Date().getFullYear();
  const targetStart = anchorYear - 5;
  const targetEnd = anchorYear + 5;
  const hasTiming =
    hasNatal &&
    rule.supportsTimingTrend &&
    (rule.hasValidTimingCoverage
      ? rule.hasValidTimingCoverage(ctx, targetStart, targetEnd)
      : coversFullYearWindow(
          rule.extractTimingIntervals ? rule.extractTimingIntervals(ctx) : [],
          targetStart,
          targetEnd,
          rule.maxIntervalSpan ?? MAX_STANDARD_STEP_SPAN
        ));
  const shortTerm = isShortTermSingleQuestion(options?.question);

  return {
    skillId,
    purpose: rule.purpose,
    allowLifeDomains: hasNatal,
    allowCoreAdvice: hasNatal,
    supportsTimingTrend: rule.supportsTimingTrend,
    hasTimingData: hasTiming,
    allowFiveYearTrend: hasTiming,
    defaultFiveYearTrend: hasTiming && !shortTerm,
    shortTermQuestionDetected: shortTerm,
    timingTerm: rule.timingTerm,
    usesFiveElements: Boolean(rule.usesFiveElements),
    timingUnavailableReason:
      hasNatal && rule.supportsTimingTrend && !hasTiming ? rule.timingUnavailableReason : undefined,
  };
}

export interface SchoolRuleMeta {
  school: string;
  purpose: SkillPurpose;
}

/**
 * 35 个注册术数 + bazi-ziwei + cross-system 流派与定盘规则标注表
 */
export const SKILL_SCHOOL_RULES: Record<string, SchoolRuleMeta> = {
  bazi: { school: "子平正统格局派 + 《穷通宝鉴》调候派（真太阳时定四柱、23:00 换日干支）", purpose: "natal_birth" },
  ziwei: { school: "紫微斗数三合派兼采飞星四化（安星依 iztro 规范，生年四化与三方四正并参）", purpose: "natal_birth" },
  "bazi-ziwei": { school: "子平八字 + 紫微斗数双盘互参（先分体系独立推演，再横向印证）", purpose: "natal_birth" },
  "qizheng-siyu": { school: "《果老星宗》古典七政四余（二十八宿躔度 + 十一曜恩用仇难）", purpose: "natal_birth" },
  "western-astro": { school: "西洋回归黄道占星（本命行星落座落宫 + 托勒密主相位 + 当日行运）", purpose: "natal_birth" },
  mingyu: { school: "命宇多体系综合（以选定子体系原典为准，严禁混用流派术语）", purpose: "natal_birth" },
  "liuyao-divination": { school: "京房纳甲 + 《增删卜易》野鹤实战派（三币真随机、日月旺衰与动变用神）", purpose: "divination" },
  "dayan-yijing": { school: "《周易·系辞》大衍四营十八变古筮法（6/7/8/9 非对称概率 + 卦爻辞义理）", purpose: "divination" },
  "lianshan-yi": { school: "古易连山易象数体系（以艮山止静蓄势为纲，重滞点与转折窗口）", purpose: "divination" },
  "meihua-yishu": { school: "邵雍《梅花易数》体用派（本/互/变三卦象意 + 体用五行生克速断）", purpose: "divination" },
  "xiaoliuren-divination": { school: "《玉匣记》传统小六壬六宫掌诀（大安/留连/速喜/赤口/小吉/空亡三传）", purpose: "divination" },
  "qimen-forecast": { school: "时家转盘奇门遁甲（拆补/置润节气阴阳遁 + 值符值使八门九星八神）", purpose: "divination" },
  "liuren-skill": { school: "大六壬《毕法赋》《指南》实战派（月将加时天地盘 + 四课三传十二天将）", purpose: "divination" },
  "taiyi-skill": { school: "《太乙金镜式经》九宫主客算宏观推演派", purpose: "macro_cycle" },
  tarot: { school: "莱德·韦特 1909 / 马赛 / 维斯康蒂牌组象征学（正逆位 + 牌阵位置联动）", purpose: "card_oracle" },
  "tenpai-kanxiang": { school: "《麻衣神相》《冰鉴》传统相学观察法（三停五岳 + 视觉标注综合参考）", purpose: "physiognomy" },
  jinkoujue: { school: "大六壬金口诀四位速断派（人元/贵神/将神/地分上下生克与用爻）", purpose: "divination" },
  "xuankong-feixing": { school: "《沈氏玄空学》下元九运二十四山三盘飞星派（运盘/山盘/向盘 + 流年飞星）", purpose: "fengshui" },
  lingqijing: { school: "汉·东方朔《灵棋经》十二灵棋上中下三才古占派", purpose: "divination" },
  "heluo-lishu": { school: "陈抟/邵雍《河洛理数》天地数起先天/后天命卦与元堂动爻派", purpose: "natal_birth" },
  "xiuyao-hehun": { school: "唐·不空译《宿曜经》二十七宿本命宿与荣亲/安坏/危成合婚派", purpose: "synastry" },
  "zeri-huangli": { school: "《协纪辨方书》建除十二神 + 黄黑道值神传统择吉派", purpose: "electional" },
  lenormand: { school: "36 张古典雷诺曼相邻串联成句派（中心牌定调 + 牌组连读）", purpose: "card_oracle" },
  runes: { school: "北欧 24 古弗萨克符文（Elder Futhark，含 9 枚对称无逆位符文规范）", purpose: "card_oracle" },
  geomancy: { school: "欧洲中世纪 16 符古典地占盾牌盘（四母异或推导四女/四侄/两证人/法官）", purpose: "divination" },
  numerology: { school: "毕达哥拉斯生命灵数体系（主命数/大师数 11·22·33 + 九宫连线 + 九年流年数）", purpose: "natal_blueprint" },
  "mayan-tzolkin": { school: "玛雅 13 月亮历卓尔金 260 Kin 体系（20 图腾 × 13 调性 + 五大神谕）", purpose: "natal_blueprint" },
  "human-design": { school: "人类图 88° 设计太阳弧体系（五大类型 + 内在权威 + 64 闸门九大中心）", purpose: "natal_blueprint" },
  "vedic-calculator": { school: "印度吠陀占星 Lahiri 岁差恒星黄道 + 27 星宿 Nakshatra 排盘规范", purpose: "natal_birth" },
  "vedic-reader": { school: "印度吠陀星盘识图解析（依图像可见宫位/行星/大运文字为准）", purpose: "image_reading" },
  "vedic-core": { school: "印度吠陀占星 Parashara 古典体系（Lahiri 恒星盘 + Vimshottari 大运）", purpose: "natal_birth" },
  "vedic-career": { school: "印度吠陀事业十宫（D1/D10 概念 + 官禄主星与大运周期）", purpose: "specialized" },
  "vedic-love": { school: "印度吠陀婚恋七宫（金星/木星/七宫主星与大运婚期推演）", purpose: "specialized" },
  "vedic-prashna": { school: "印度古典 Prashna（《五十六颂》Tajika 相位与即时提问上升）", purpose: "divination" },
  "vedic-rectifier": { school: "印度吠陀生时校准（以过往重大人生事件时间线反推上升与大运）", purpose: "rectification" },
  "vedic-synastry": { school: "印度吠陀双人合盘（Ashtakoota 月亮星宿配对 + 双盘七宫火星对照）", purpose: "synastry" },
  xiaochengtu: { school: "霍斐然《周易小成图》洛书九宫地盘 + 本互变天盘 + 阖辟往来四象", purpose: "divination" },
  "yapai-shenshu": { school: "传统 32 扇天九骨牌三副成副法（明示 125 签诗全本标缺，不编造古诗）", purpose: "divination" },
  "huangji-jingshi": { school: "邵雍《皇极经世书》元会运世 + 先天六十卦值年派（1984甲子入鼎基准）", purpose: "macro_cycle" },
  "huangji-guice": { school: "扬雄太玄干支数 + 《系辞》大衍轨策数（古音唱和表标缺不编造）", purpose: "natal_blueprint" },
  yanqin: { school: "《禽星易见》二十八宿七曜值日宿 + 时禽主客翻禽倒将法", purpose: "divination" },
  cezi: { school: "程省《测字秘牒》十法 + 高频康熙笔画五行梅花字占（生僻字不猜笔画）", purpose: "divination" },
  "cross-system": { school: "多术数分体系独立推演 + 各自原典溯源 + 横向对照印证规范", purpose: "cross_system" },
};

export function detectDomainsFromQuestion(
  skillId: string,
  question: string,
  _selectedDirections?: string[],
  explicitDomains?: LifeDomainKey[],
  contextJson?: Record<string, unknown>
): DomainSpec[] {
  const cap = resolvePromptCapabilities(skillId, contextJson, { question });
  if (!cap.allowLifeDomains) {
    return [];
  }

  if (explicitDomains !== undefined) {
    const picked = new Set(explicitDomains);
    return LIFE_DOMAIN_SPECS.filter((d) => picked.has(d.key));
  }

  const q = (question || "").trim();
  const qMatched = LIFE_DOMAIN_SPECS.filter((d) => d.keywords.test(q));
  if (qMatched.length > 0) return qMatched;

  return [...LIFE_DOMAIN_SPECS];
}

export interface StructuredEnhancementOptions {
  skillId: string;
  question: string;
  contextJson?: Record<string, unknown>;
  selectedDirections?: string[];
  selectedDomains?: LifeDomainKey[];
  includeFiveYearTrend?: boolean;
  includeCoreAdvice?: boolean;
  anchorYear: number;
}

/**
 * 公共目录不再重复输出与正文「本命盘面细化要求」重叠的任务项，保持目录精简无重复
 */
export function buildStructuredOutputFormatExtras(_opts: StructuredEnhancementOptions): string[] {
  return [];
}

export function buildStructuredEnhancementBlock(opts: StructuredEnhancementOptions): string {
  const baseRule = SKILL_SCHOOL_RULES[opts.skillId] || {
    school: "本体系传统原典规范",
    purpose: "divination" as const,
  };
  let effectiveSchool = baseRule.school;
  if (opts.skillId === "dayan-yijing" || opts.skillId === "liuyao-divination") {
    const hexState = classifyHexagramMovingState(opts.skillId, opts.contextJson);
    if (opts.skillId === "dayan-yijing") {
      if (hexState?.state === "static") {
        effectiveSchool =
          "《周易·系辞》大衍四营十八变古筮法（6/7/8/9 非对称概率 · 静卦专依本卦卦辞与《彖》《象》义理）";
      } else if (hexState?.state === "missing_or_invalid") {
        effectiveSchool =
          "《周易·系辞》大衍四营十八变古筮法（严守真实成卦记录，缺项标缺，不臆断静卦或动变）";
      }
    } else if (opts.skillId === "liuyao-divination") {
      if (hexState?.state === "static") {
        effectiveSchool =
          "京房纳甲 + 《增删卜易》野鹤实战派（三币真随机 · 静卦专论日月旺衰、世应用神与静态生克）";
      } else if (hexState?.state === "missing_or_invalid") {
        effectiveSchool =
          "京房纳甲 + 《增删卜易》野鹤实战派（严守真实起卦记录，缺项标缺，不臆断静卦或动变）";
      }
    }
  }
  if (opts.skillId === "vedic-prashna") {
    const cAny = (opts.contextJson && typeof opts.contextJson === "object" ? opts.contextJson : {}) as any;
    const isKp249 =
      Boolean(cAny?.kp_mapping) ||
      (Number.isInteger(cAny?.kp_number) && cAny.kp_number >= 1 && cAny.kp_number <= 249) ||
      /kp\s*1[-–]?249|报数编号[：:]\s*第\s*\d+\s*号/i.test(String(cAny?.prashna_mode || cAny?.summary_zh || ""));
    if (isKp249) {
      effectiveSchool =
        "印度 KP 1–249 报数卜卦（27 星宿与 Vimshottari 不等比例子分区 · 报数上升与子主星裁决）";
    } else if (
      cAny?.mode === "classical" ||
      cAny?.tajika_contact ||
      /古典|tajika|shatpanchasika|五十六颂/i.test(String(cAny?.prashna_mode || cAny?.method || cAny?.summary_zh || ""))
    ) {
      effectiveSchool = "印度古典 Prashna（《五十六颂》Tajika 相位与即时提问上升）";
    } else {
      effectiveSchool = "印度即时提问占星（严格依当前选定盘面口径推演，不混用其他卜卦分支）";
    }
  }
  const cap = resolvePromptCapabilities(opts.skillId, opts.contextJson, {
    anchorYear: opts.anchorYear,
    question: opts.question,
  });
  const lines: string[] = [
    "## 体系流派与定盘规则",
    `- 本次采用流派规范：${effectiveSchool}。请严格按本流派口径定盘取象，不要混用其他流派规则。`,
  ];

  if (!cap.allowLifeDomains && !cap.allowFiveYearTrend && !cap.allowCoreAdvice) {
    return lines.join("\n");
  }

  const domains = cap.allowLifeDomains
    ? detectDomainsFromQuestion(
        opts.skillId,
        opts.question,
        opts.selectedDirections,
        opts.selectedDomains,
        opts.contextJson
      )
    : [];
  const startYr = opts.anchorYear - 5;
  const endYr = opts.anchorYear + 5;
  const wantFiveYear =
    cap.allowFiveYearTrend &&
    (opts.includeFiveYearTrend === undefined ? cap.defaultFiveYearTrend : opts.includeFiveYearTrend);
  const wantAdvice = cap.allowCoreAdvice && opts.includeCoreAdvice !== false;

  const subBlocks: string[] = [];

  if (domains.length > 0) {
    const modeTag = opts.selectedDomains !== undefined ? "已勾选领域" : "根据所问自动匹配";
    subBlocks.push(
      [
        `### 领域深度解析（${modeTag}：${domains.map((d) => d.label).join(" / ")}）`,
        ...domains.map((d) => `- ${d.detailRule}`),
      ].join("\n")
    );
  }

  if (wantFiveYear) {
    const activeDomains = domains.length > 0 ? domains : [...LIFE_DOMAIN_SPECS.slice(0, 3)];
    const term = cap.timingTerm || "运限";
    subBlocks.push(
      [
        `### 距今前后 5 年${term}走势解读（${startYr}年–${opts.anchorYear}年复盘校验 · ${opts.anchorYear}年–${endYr}年趋势推演）`,
        `- 请严格依据盘面已给出的${term}数据，结合基准年（${opts.anchorYear}年），先简要点出近 5 年（${startYr}–${opts.anchorYear}年）关键转折供核实校验，再分领域推演未来 5 年（${opts.anchorYear}–${endYr}年）关键节点（须给出时间范围、喜忌属性与影响程度；超出已给运限范围的细节须明确标缺，严禁补造）：`,
        ...activeDomains.map((d) => `- ${d.fiveYearRule}`),
      ].join("\n")
    );
  }

  if (wantAdvice) {
    const relationLine = cap.usesFiveElements
      ? "- 人际建议：适配的朋友 / 合伙人类型，以及需规避的性格 / 五行消耗型关系。"
      : "- 人际建议：适配的朋友 / 合伙人类型，以及需规避的性格或能量消耗型关系。";
    subBlocks.push(
      [
        "### 核心建议与风险规避",
        "- 发展方向：适合的城市 / 方位属性、行业选择与行动路径。",
        relationLine,
        "- 风险提示：需重点防范的关键时间窗口、事件类型及可执行化解思路。",
      ].join("\n")
    );
  }

  if (subBlocks.length > 0) {
    lines.push("", "## 本命盘面细化要求", ...subBlocks.flatMap((b, i) => (i === 0 ? [b] : ["", b])));
  }

  return lines.join("\n");
}
