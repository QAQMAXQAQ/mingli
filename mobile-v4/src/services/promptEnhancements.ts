import type { LifeDomainKey } from "../types";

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

/**
 * 校验给定运限/周期时间区间是否连续、无断档地完整覆盖 [targetStart, targetEnd] 每一年
 */
export function coversFullYearWindow(
  intervals: YearInterval[],
  targetStart: number,
  targetEnd: number
): boolean {
  if (!Number.isFinite(targetStart) || !Number.isFinite(targetEnd) || targetStart > targetEnd) {
    return false;
  }
  const valid = intervals
    .filter((iv) => Number.isFinite(iv.start) && Number.isFinite(iv.end) && iv.start <= iv.end)
    .map((iv) => ({ start: Math.floor(iv.start), end: Math.ceil(iv.end) }));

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
      const sy = Number(d?.start_year);
      if (!Number.isFinite(sy)) continue;
      let ey = Number(d?.end_year);
      if (!Number.isFinite(ey)) {
        const nextSy = Number(arr[i + 1]?.start_year);
        ey = Number.isFinite(nextSy) && nextSy > sy ? nextSy - 1 : sy + 9;
      }
      if (ey >= sy) out.push({ start: sy, end: ey });
    }
    if (out.length > 0) return out;
  }

  const s = getSummaryText(ctx);
  const dyLine = s.match(/大运排布[：:]([^\n]+)/);
  if (dyLine) {
    const starts: number[] = [];
    const re = /(\d{4})年\d+岁/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(dyLine[1])) !== null) {
      starts.push(Number(m[1]));
    }
    for (let i = 0; i < starts.length; i += 1) {
      const sy = starts[i];
      const ey = i + 1 < starts.length && starts[i + 1] > sy ? starts[i + 1] - 1 : sy + 9;
      out.push({ start: sy, end: ey });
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
        const a1 = Number(r[0]);
        const a2 = Number(r[1]);
        if (Number.isFinite(a1) && Number.isFinite(a2) && a2 >= a1 && a1 >= 1) {
          out.push({ start: birthYear + a1 - 1, end: birthYear + a2 - 1 });
        }
      }
    }
    if (out.length > 0) return out;
  }

  const s = getSummaryText(ctx);
  const re = /大限[：:]\s*(\d+)~(\d+)虚岁/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    const a1 = Number(m[1]);
    const a2 = Number(m[2]);
    if (Number.isFinite(a1) && Number.isFinite(a2) && a2 >= a1 && a1 >= 1) {
      out.push({ start: birthYear + a1 - 1, end: birthYear + a2 - 1 });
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
      const sy = Number(d?.start_year);
      const ey = Number(d?.end_year);
      if (Number.isFinite(sy) && Number.isFinite(ey) && ey >= sy) {
        out.push({ start: sy, end: ey });
      }
    }
    if (out.length > 0) return out;
  }

  const s = getSummaryText(ctx);
  const dashaLine = s.match(/大运周期[：:]([^\n]+)/);
  if (dashaLine) {
    const re = /\((\d{4}(?:\.\d+)?)-(\d{4}(?:\.\d+)?)\)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(dashaLine[1])) !== null) {
      const sy = Number(m[1]);
      const ey = Number(m[2]);
      if (Number.isFinite(sy) && Number.isFinite(ey) && ey >= sy) {
        out.push({ start: sy, end: ey });
      }
    }
  }
  return out;
}

function extractGenericYearIntervals(items: unknown): YearInterval[] {
  if (!Array.isArray(items)) return [];
  const out: YearInterval[] = [];
  for (const item of items) {
    if (typeof item === "number" && Number.isFinite(item)) {
      out.push({ start: item, end: item });
    } else if (item && typeof item === "object") {
      const obj = item as any;
      const sy = Number(obj.start_year ?? obj.year);
      const ey = Number(obj.end_year ?? obj.year);
      if (Number.isFinite(sy) && Number.isFinite(ey) && ey >= sy) {
        out.push({ start: sy, end: ey });
      }
    }
  }
  return out;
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
    timingUnavailableReason: "当前盘面缺少出生年份或大限公历区间未覆盖基准年前后 5 年，暂不启用五年走势",
  },
  "bazi-ziwei": {
    purpose: "natal_birth",
    eligibleForNatalEnhancements: true,
    supportsTimingTrend: true,
    timingTerm: "大运、大限与流年",
    usesFiveElements: true,
    hasNatalChartData: (ctx) => hasBaziChart(ctx) || hasZiweiChart(ctx),
    extractTimingIntervals: (ctx) => [...extractBaziTimingIntervals(ctx), ...extractZiweiTimingIntervals(ctx)],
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
    extractTimingIntervals: (ctx) => [...extractBaziTimingIntervals(ctx), ...extractZiweiTimingIntervals(ctx)],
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
  const intervals = hasNatal && rule.extractTimingIntervals ? rule.extractTimingIntervals(ctx) : [];
  const hasTiming =
    hasNatal &&
    rule.supportsTimingTrend &&
    coversFullYearWindow(intervals, anchorYear - 5, anchorYear + 5);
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
  "vedic-prashna": { school: "印度古典 Prashna（《五十六颂》Tajika 相位 + KP 1–249 子主星卜卦）", purpose: "divination" },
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
  const rule = SKILL_SCHOOL_RULES[opts.skillId] || {
    school: "本体系传统原典规范",
    purpose: "divination" as const,
  };
  const cap = resolvePromptCapabilities(opts.skillId, opts.contextJson, {
    anchorYear: opts.anchorYear,
    question: opts.question,
  });
  const lines: string[] = [
    "## 体系流派与定盘规则",
    `- 本次采用流派规范：${rule.school}。请严格按本流派口径定盘取象，不要混用其他流派规则。`,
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
