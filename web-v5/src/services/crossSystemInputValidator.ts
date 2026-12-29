import {
  getPalaceDirectionForMountain,
  getXuankongPeriodForBuildYear,
  mountainFromCompassDegree,
  TWENTY_FOUR_MOUNTAINS,
  XUANKONG_PERIOD_YEAR_RANGES,
} from "../engines/chinese/xuankongEngine";
import {
  parseStrictCalendarDate,
  ZERI_EVENT_TYPES,
  ZERI_MAX_SCAN_DAYS,
} from "../engines/chinese/zeriEngine";
import {
  HUANGJI_SUPPORTED_MAX_YEAR,
  HUANGJI_SUPPORTED_MIN_YEAR,
} from "../engines/chinese/huangjiJingshiEngine";
import {
  isValidTimeZone,
  resolveLocalDateTimeToUtc,
} from "../utils/timezoneUtils";
import {
  createDefaultCastAdvancedState,
  validateCastAdvancedState,
  type CastLocationSeed,
} from "../utils/castAdvancedUtils";
import type { BirthProfile, CastAdvancedState, CrossSystemMode } from "../types";

export type CrossSystemSupportScope =
  | "smart_and_manual"
  | "manual_only"
  | "restricted_standalone_only";

export interface CrossSystemModuleContract {
  id: string;
  supportScope: CrossSystemSupportScope;
  usesBirthDate: boolean;
  usesBirthTime: boolean;
  usesBirthCoords: boolean;
  usesPartner: boolean;
  usesPartnerTimeAndCoords: boolean;
  requiredCalcFields: string[];
  forbidPartnerLeakage: boolean;
  restrictionReason?: string;
}

/**
 * 全部 41 个注册术数在合参工作台中的显式输入/支持/限制契约清单：
 * - 19 项已适配智能+手动合参（smart_and_manual）
 * - 6 项仅手动合参支持（manual_only）
 * - 16 项明确限制仅限独立入口（含暂缓的 mingyu、视觉识图类、生时校准等），绝不以占位数据混入合参
 */
export const CROSS_SYSTEM_MODULE_CONTRACTS: Record<string, CrossSystemModuleContract> = {
  // === 19 Smart + Manual Adapted ===
  bazi: {
    id: "bazi",
    supportScope: "smart_and_manual",
    usesBirthDate: true,
    usesBirthTime: true,
    usesBirthCoords: true,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["本人公历出生日期", "准确出生时刻", "经度/真太阳时", "性别"],
    forbidPartnerLeakage: true,
  },
  ziwei: {
    id: "ziwei",
    supportScope: "smart_and_manual",
    usesBirthDate: true,
    usesBirthTime: true,
    usesBirthCoords: true,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["本人公历出生日期", "准确出生时刻", "经度/真太阳时", "性别"],
    forbidPartnerLeakage: true,
  },
  "western-astro": {
    id: "western-astro",
    supportScope: "smart_and_manual",
    usesBirthDate: true,
    usesBirthTime: true,
    usesBirthCoords: true,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["本人公历出生日期", "准确出生时刻", "经度", "时区"],
    forbidPartnerLeakage: true,
  },
  "vedic-core": {
    id: "vedic-core",
    supportScope: "smart_and_manual",
    usesBirthDate: true,
    usesBirthTime: true,
    usesBirthCoords: true,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["本人公历出生日期", "准确出生时刻", "纬度", "经度", "时区"],
    forbidPartnerLeakage: true,
  },
  "vedic-career": {
    id: "vedic-career",
    supportScope: "smart_and_manual",
    usesBirthDate: true,
    usesBirthTime: true,
    usesBirthCoords: true,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["本人公历出生日期", "准确出生时刻", "纬度", "经度", "时区"],
    forbidPartnerLeakage: true,
  },
  "vedic-love": {
    id: "vedic-love",
    supportScope: "smart_and_manual",
    usesBirthDate: true,
    usesBirthTime: true,
    usesBirthCoords: true,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["本人公历出生日期", "准确出生时刻", "纬度", "经度", "时区"],
    forbidPartnerLeakage: true,
  },
  "vedic-prashna": {
    id: "vedic-prashna",
    supportScope: "smart_and_manual",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["起问方式（古典即时盘 / KP 1–249 报数）", "KP 报数（KP 模式必填 1–249 整数）"],
    forbidPartnerLeakage: true,
  },
  "qimen-forecast": {
    id: "qimen-forecast",
    supportScope: "smart_and_manual",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["起局方式（随机活时 / 正时 / 报数）"],
    forbidPartnerLeakage: true,
  },
  "liuyao-divination": {
    id: "liuyao-divination",
    supportScope: "smart_and_manual",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["起卦方式（三币随机 / 手动六爻 6/7/8/9）"],
    forbidPartnerLeakage: true,
  },
  "meihua-yishu": {
    id: "meihua-yishu",
    supportScope: "smart_and_manual",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["起卦方式（随机 / 时间 / 报数 / 汉字）"],
    forbidPartnerLeakage: true,
  },
  tarot: {
    id: "tarot",
    supportScope: "smart_and_manual",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["牌阵选择（单牌 / 三牌 / 五牌钻石）"],
    forbidPartnerLeakage: true,
  },
  lenormand: {
    id: "lenormand",
    supportScope: "smart_and_manual",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["牌阵选择（三牌 / 五牌 / 九宫）"],
    forbidPartnerLeakage: true,
  },
  numerology: {
    id: "numerology",
    supportScope: "smart_and_manual",
    usesBirthDate: true,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["本人公历出生日期（不依赖出生时刻）"],
    forbidPartnerLeakage: true,
  },
  "mayan-tzolkin": {
    id: "mayan-tzolkin",
    supportScope: "smart_and_manual",
    usesBirthDate: true,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["本人公历出生日期（不依赖出生时刻）"],
    forbidPartnerLeakage: true,
  },
  "human-design": {
    id: "human-design",
    supportScope: "smart_and_manual",
    usesBirthDate: true,
    usesBirthTime: true,
    usesBirthCoords: true,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["本人公历出生日期", "准确出生时刻", "时区"],
    forbidPartnerLeakage: true,
  },
  "xiuyao-hehun": {
    id: "xiuyao-hehun",
    supportScope: "smart_and_manual",
    usesBirthDate: true,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: true,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["甲方公历出生日期", "乙方独立获授权公历出生日期（禁止同人）"],
    forbidPartnerLeakage: false,
  },
  "vedic-synastry": {
    id: "vedic-synastry",
    supportScope: "smart_and_manual",
    usesBirthDate: true,
    usesBirthTime: true,
    usesBirthCoords: true,
    usesPartner: true,
    usesPartnerTimeAndCoords: true,
    requiredCalcFields: [
      "甲方出生日期/时刻/纬度/经度/时区",
      "乙方独立获授权出生日期/时刻/纬度/经度/时区（禁止同人）",
    ],
    forbidPartnerLeakage: false,
  },
  "zeri-huangli": {
    id: "zeri-huangli",
    supportScope: "smart_and_manual",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [
      "真实择吉事项（必填，禁止默认签约）",
      "起始日期（YYYY-MM-DD，必填）",
      "结束日期（YYYY-MM-DD，必填且含首尾 ≤ 60 天，禁止静默截断）",
    ],
    forbidPartnerLeakage: true,
  },
  "xuankong-feixing": {
    id: "xuankong-feixing",
    supportScope: "smart_and_manual",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [
      "建筑落成/大修元运（1–9 运必填，禁止默认九运）",
      "实测二十四山坐向（必填，禁止默认午向）",
      "选填校验：落成年份 / 实测罗盘朝向度数",
    ],
    forbidPartnerLeakage: true,
  },

  // === 6 Manual-Only Supported ===
  "qizheng-siyu": {
    id: "qizheng-siyu",
    supportScope: "manual_only",
    usesBirthDate: true,
    usesBirthTime: true,
    usesBirthCoords: true,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["本人公历出生日期", "准确出生时刻", "经度", "时区"],
    forbidPartnerLeakage: true,
  },
  "heluo-lishu": {
    id: "heluo-lishu",
    supportScope: "manual_only",
    usesBirthDate: true,
    usesBirthTime: true,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["本人公历出生日期", "准确出生时刻", "性别"],
    forbidPartnerLeakage: true,
  },
  jinkoujue: {
    id: "jinkoujue",
    supportScope: "manual_only",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["立课方式（随机活时 / 正时 / 报数）"],
    forbidPartnerLeakage: true,
  },
  xiaochengtu: {
    id: "xiaochengtu",
    supportScope: "manual_only",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["起卦方式（三币随机 / 时辰 / 手动输入）"],
    forbidPartnerLeakage: true,
  },
  "huangji-jingshi": {
    id: "huangji-jingshi",
    supportScope: "manual_only",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["推演年份（1–3000 整数，宏观周期非个人生辰）"],
    forbidPartnerLeakage: true,
  },
  yanqin: {
    id: "yanqin",
    supportScope: "manual_only",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: ["占断日期与时辰（默认当次问事时刻，非出生时间）"],
    forbidPartnerLeakage: true,
  },

  // === 16 Explicitly Restricted Standalone-Only (NEVER silently faked in CrossSystem) ===
  mingyu: {
    id: "mingyu",
    supportScope: "restricted_standalone_only",
    usesBirthDate: true,
    usesBirthTime: true,
    usesBirthCoords: true,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [],
    forbidPartnerLeakage: true,
    restrictionReason: "命宇综合已明确暂缓子项开发，不纳入智能或手动合参。",
  },
  "tenpai-kanxiang": {
    id: "tenpai-kanxiang",
    supportScope: "restricted_standalone_only",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [],
    forbidPartnerLeakage: true,
    restrictionReason: "依赖上传清晰人像/手相照片与外部视觉 API Key，请从探索页单独进入。",
  },
  "vedic-reader": {
    id: "vedic-reader",
    supportScope: "restricted_standalone_only",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [],
    forbidPartnerLeakage: true,
    restrictionReason: "依赖上传星盘截图与外部视觉 API Key，请从探索页单独进入。",
  },
  "vedic-rectifier": {
    id: "vedic-rectifier",
    supportScope: "restricted_standalone_only",
    usesBirthDate: true,
    usesBirthTime: true,
    usesBirthCoords: true,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [],
    forbidPartnerLeakage: true,
    restrictionReason: "生时校准需录入多条过往重大人生事件时间线反推，请从探索页单独使用。",
  },
  "vedic-calculator": {
    id: "vedic-calculator",
    supportScope: "restricted_standalone_only",
    usesBirthDate: true,
    usesBirthTime: true,
    usesBirthCoords: true,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [],
    forbidPartnerLeakage: true,
    restrictionReason: "底层排盘工具已由「印度吠陀（vedic-core）」覆盖，不重复加入合参。",
  },
  "dayan-yijing": {
    id: "dayan-yijing",
    supportScope: "restricted_standalone_only",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [],
    forbidPartnerLeakage: true,
    restrictionReason: "大衍十八变古筮法仅限独立占卜页体验，未纳入多盘合参。",
  },
  "lianshan-yi": {
    id: "lianshan-yi",
    supportScope: "restricted_standalone_only",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [],
    forbidPartnerLeakage: true,
    restrictionReason: "连山易仅限独立占卜页体验，未纳入多盘合参。",
  },
  "xiaoliuren-divination": {
    id: "xiaoliuren-divination",
    supportScope: "restricted_standalone_only",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [],
    forbidPartnerLeakage: true,
    restrictionReason: "小六壬速断仅限独立占卜页体验，未纳入多盘合参。",
  },
  "liuren-skill": {
    id: "liuren-skill",
    supportScope: "restricted_standalone_only",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [],
    forbidPartnerLeakage: true,
    restrictionReason: "大六壬仅限独立占卜页体验，未纳入多盘合参。",
  },
  "taiyi-skill": {
    id: "taiyi-skill",
    supportScope: "restricted_standalone_only",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [],
    forbidPartnerLeakage: true,
    restrictionReason: "太乙神数属年度宏观推演，仅限独立页面体验，未纳入多盘合参。",
  },
  lingqijing: {
    id: "lingqijing",
    supportScope: "restricted_standalone_only",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [],
    forbidPartnerLeakage: true,
    restrictionReason: "灵棋经仅限独立藏经阁入口体验，未纳入多盘合参。",
  },
  runes: {
    id: "runes",
    supportScope: "restricted_standalone_only",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [],
    forbidPartnerLeakage: true,
    restrictionReason: "卢恩符文仅限独立牌阵页体验，未纳入多盘合参。",
  },
  geomancy: {
    id: "geomancy",
    supportScope: "restricted_standalone_only",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [],
    forbidPartnerLeakage: true,
    restrictionReason: "古典地占盾牌盘仅限独立页面体验，未纳入多盘合参。",
  },
  "yapai-shenshu": {
    id: "yapai-shenshu",
    supportScope: "restricted_standalone_only",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [],
    forbidPartnerLeakage: true,
    restrictionReason: "牙牌神数仅限冷门藏经阁独立体验，未纳入多盘合参。",
  },
  "huangji-guice": {
    id: "huangji-guice",
    supportScope: "restricted_standalone_only",
    usesBirthDate: true,
    usesBirthTime: true,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [],
    forbidPartnerLeakage: true,
    restrictionReason: "皇极轨策仅限冷门藏经阁独立体验，未纳入多盘合参。",
  },
  cezi: {
    id: "cezi",
    supportScope: "restricted_standalone_only",
    usesBirthDate: false,
    usesBirthTime: false,
    usesBirthCoords: false,
    usesPartner: false,
    usesPartnerTimeAndCoords: false,
    requiredCalcFields: [],
    forbidPartnerLeakage: true,
    restrictionReason: "测字需实时输入汉字拆解，仅限冷门藏经阁独立体验，未纳入多盘合参。",
  },
};

export interface XuankongFormInput {
  period: number | null;
  facingMountain: string;
  buildYear: string;
  compassDegree: string;
  annualYear: string;
}

export interface ZeriFormInput {
  eventType: string;
  startDate: string;
  endDate: string;
}

export interface CrossSystemCalcInputs {
  xuankong: XuankongFormInput;
  zeri: ZeriFormInput;
  vedicPrashna: { mode: "classical" | "kp249"; kpNumber: string };
  liuyao: { mode: "random" | "manual"; manualInput: string; intent?: string };
  qimen: { mode: "random" | "time" | "number"; manualInput: string; purpose?: string };
  meihua: { mode: "random" | "time" | "number" | "text"; manualInput: string };
  tarot: { spread: "single" | "three" | "diamond" };
  lenormand: { spread: "three" | "five" | "nine" };
  jinkoujue: { mode: "random" | "time" | "number"; manualInput: string };
  xiaochengtu: { mode: "random" | "time" | "manual"; manualInput: string };
  huangjiJingshi: { targetYear: string };
  yanqin: { targetDate: string; timeStr: string };
  /** 统一的高级起课地点 / 日期时间 / 时区 / 夏令时重叠消歧（独立与合参严格等价） */
  castAdvanced: CastAdvancedState;
}

export function createInitialCrossSystemCalcInputs(
  currentYear = new Date().getFullYear(),
  location?: CastLocationSeed
): CrossSystemCalcInputs {
  return {
    // 严格要求：玄空元运与坐向初始为空，绝不默认九运或午向！
    xuankong: {
      period: null,
      facingMountain: "",
      buildYear: "",
      compassDegree: "",
      annualYear: String(currentYear),
    },
    // 严格要求：择日事项与起止日期初始为空，绝不默认「签约」或「今天起 30 天」！
    zeri: {
      eventType: "",
      startDate: "",
      endDate: "",
    },
    vedicPrashna: { mode: "classical", kpNumber: "" },
    liuyao: { mode: "random", manualInput: "" },
    qimen: { mode: "random", manualInput: "" },
    meihua: { mode: "random", manualInput: "" },
    tarot: { spread: "three" },
    lenormand: { spread: "three" },
    jinkoujue: { mode: "random", manualInput: "" },
    xiaochengtu: { mode: "random", manualInput: "" },
    huangjiJingshi: { targetYear: String(currentYear) },
    yanqin: { targetDate: "", timeStr: "" },
    castAdvanced: createDefaultCastAdvancedState(location),
  };
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  normalized?: {
    xuankong?: { period: number; facingMountain: string; annualYear: number; buildYear?: number; compassDegree?: number };
    zeri?: { eventType: string; startDate: string; endDate: string; scanDays: number };
    kpNumber?: number;
    huangjiYear?: number;
  };
}

const CN_PERIOD_MAP: Record<string, number> = {
  一: 1, "1": 1,
  二: 2, "2": 2,
  三: 3, "3": 3,
  四: 4, "4": 4,
  五: 5, "5": 5,
  六: 6, "6": 6,
  七: 7, "7": 7,
  八: 8, "8": 8,
  九: 9, "9": 9,
};

interface DirectionRule {
  phrase: string;
  facingMountains: string[];
  sittingDir: string;
  facingDir: string;
}

const DIRECTION_RULES: ReadonlyArray<DirectionRule> = [
  { phrase: "坐南朝北", facingMountains: ["壬", "子", "癸"], sittingDir: "正南", facingDir: "正北" },
  { phrase: "坐北朝南", facingMountains: ["丙", "午", "丁"], sittingDir: "正北", facingDir: "正南" },
  { phrase: "坐东朝西", facingMountains: ["庚", "酉", "辛"], sittingDir: "正东", facingDir: "正西" },
  { phrase: "坐西朝东", facingMountains: ["甲", "卯", "乙"], sittingDir: "正西", facingDir: "正东" },
  { phrase: "坐东南朝西北", facingMountains: ["戌", "乾", "亥"], sittingDir: "东南", facingDir: "西北" },
  { phrase: "坐西北朝东南", facingMountains: ["辰", "巽", "巳"], sittingDir: "西北", facingDir: "东南" },
  { phrase: "坐东北朝西南", facingMountains: ["未", "坤", "申"], sittingDir: "东北", facingDir: "西南" },
  { phrase: "坐西南朝东北", facingMountains: ["丑", "艮", "寅"], sittingDir: "西南", facingDir: "东北" },
];

const MOUNTAIN_CHAR_CLASS = "壬子癸丑艮寅甲卯乙辰巽巳丙午丁未坤申庚酉辛戌乾亥";

/**
 * 校验玄空飞星输入：必填实测二十四山坐向与建筑落成元运，拒绝默认九运/午向，并拦截所有文本/年份/罗盘矛盾。
 */
export function validateXuankongInput(
  input: XuankongFormInput,
  question = ""
): ValidationResult {
  const errors: string[] = [];
  const q = (question || "").trim();

  // 1. 必填校验（绝不静默默认九运或午向）
  if (input.period === null || input.period === undefined) {
    errors.push("玄空飞星必填建筑落成或大修对应的元运（1–9 运），系统绝不默认套用九运。");
  } else if (!Number.isInteger(input.period) || input.period < 1 || input.period > 9) {
    errors.push(`玄空元运必须为 1–9 的整数，当前值无效：${String(input.period)}。`);
  }

  const facingTrim = (input.facingMountain || "").trim();
  const facingMeta = TWENTY_FOUR_MOUNTAINS.find((m) => m.name === facingTrim);
  if (!facingTrim) {
    errors.push("玄空飞星必填实测二十四山坐向，系统绝不默认套用午向（坐子向午）。");
  } else if (!facingMeta) {
    errors.push(`玄空坐向「${facingTrim}」不在二十四山范围内，请重新选择实测向首。`);
  }

  const annualYearNum = Number(input.annualYear.trim());
  if (!input.annualYear.trim() || !Number.isInteger(annualYearNum) || annualYearNum < 1864 || annualYearNum > 2100) {
    errors.push("玄空流年年份需为 1864–2100 的整数。");
  }

  // 2. 选填落成年份与所选元运一致性校验
  let parsedBuildYear: number | undefined;
  if (input.buildYear.trim()) {
    const by = Number(input.buildYear.trim());
    if (!Number.isInteger(by) || by < 1864 || by > 2043) {
      errors.push("建筑落成/大修年份需为 1864–2043 的整数（三元九运范围）。");
    } else {
      parsedBuildYear = by;
      const expectedPeriod = getXuankongPeriodForBuildYear(by);
      if (expectedPeriod !== null && input.period !== null && expectedPeriod !== input.period) {
        const rangeInfo = XUANKONG_PERIOD_YEAR_RANGES[expectedPeriod];
        errors.push(
          `落成年份矛盾：${by} 年落成属于第 ${expectedPeriod} 运（${rangeInfo.label}），与当前所选「${input.period}运」冲突，请核对实测元运。`
        );
      }
    }
  }

  // 3. 选填实测罗盘朝向度数与所选二十四山一致性校验
  let parsedCompass: number | undefined;
  if (input.compassDegree.trim()) {
    const deg = Number(input.compassDegree.trim());
    if (!Number.isFinite(deg) || deg < 0 || deg >= 360) {
      errors.push("实测罗盘向首度数需在 0° 至 359.9° 之间。");
    } else {
      parsedCompass = deg;
      const degMountain = mountainFromCompassDegree(deg);
      if (degMountain && facingMeta && degMountain !== facingMeta.name) {
        const degMeta = TWENTY_FOUR_MOUNTAINS.find((m) => m.name === degMountain);
        errors.push(
          `罗盘度数矛盾：朝向 ${deg}° 对应「${degMeta ? `坐${degMeta.opposite}向${degMeta.name}` : `${degMountain}向`}」，与当前所选「坐${facingMeta.opposite}向${facingMeta.name}」不一致，请核对实测数据。`
        );
      }
    }
  }

  // 4. 问题文本与表单输入交叉矛盾检测（防止「坐南朝北八运落成」被错算成「九运坐子向午」）
  if (q) {
    // 4a. 文本元运提取
    const textPeriods = new Set<number>();
    const periodRe = /([一二三四五六七八九1-9])运/g;
    let pm: RegExpExecArray | null;
    while ((pm = periodRe.exec(q)) !== null) {
      const n = CN_PERIOD_MAP[pm[1]];
      if (n) textPeriods.add(n);
    }
    const buildYrRe = /(18\d{2}|19\d{2}|20\d{2})\s*年.{0,6}(?:落成|建成|完工|竣工|大修|盖好|建造)/g;
    let bm: RegExpExecArray | null;
    while ((bm = buildYrRe.exec(q)) !== null) {
      const yr = Number(bm[1]);
      const pFromYr = getXuankongPeriodForBuildYear(yr);
      if (pFromYr !== null) textPeriods.add(pFromYr);
    }

    if (textPeriods.size > 1) {
      errors.push(
        `提问中同时出现互斥元运（${Array.from(textPeriods)
          .map((p) => `${p}运`)
          .join(" / ")}），请先核实建筑唯一落成或大修元运。`
      );
    } else if (textPeriods.size === 1 && input.period !== null) {
      const qPeriod = Array.from(textPeriods)[0];
      if (qPeriod !== input.period) {
        errors.push(
          `元运矛盾：提问中注明「${qPeriod}运」（${XUANKONG_PERIOD_YEAR_RANGES[qPeriod]?.label || ""}），与当前所选「${input.period}运」矛盾，严禁强行套算，请核对实测元运。`
        );
      }
    }

    // 4b. 文本大方位（坐南朝北 / 坐北朝南 等 8 向）提取
    const matchedDirRules = DIRECTION_RULES.filter((r) => q.includes(r.phrase));
    if (matchedDirRules.length > 1) {
      errors.push(
        `提问中同时出现互斥坐向（${matchedDirRules.map((r) => r.phrase).join(" / ")}），请核实房屋实际坐向。`
      );
    } else if (matchedDirRules.length === 1 && facingMeta) {
      const rule = matchedDirRules[0];
      if (!rule.facingMountains.includes(facingMeta.name)) {
        const sitDir = getPalaceDirectionForMountain(facingMeta.opposite);
        const faceDir = getPalaceDirectionForMountain(facingMeta.name);
        errors.push(
          `坐向矛盾：提问中注明「${rule.phrase}」（向首应为 ${rule.facingMountains.join("/")}），与当前所选「坐${facingMeta.opposite}向${facingMeta.name}（坐${sitDir}朝${faceDir}）」方向矛盾，严禁错算，请重新核对实测坐向。`
        );
      }
    }

    // 4c. 文本显式二十四山（如「坐午向子」「子山午向」）提取与正对校验
    const pairPatterns = [
      new RegExp(`坐([${MOUNTAIN_CHAR_CLASS}])向([${MOUNTAIN_CHAR_CLASS}])`, "g"),
      new RegExp(`([${MOUNTAIN_CHAR_CLASS}])山([${MOUNTAIN_CHAR_CLASS}])向`, "g"),
    ];
    const explicitFacingSet = new Set<string>();
    for (const pat of pairPatterns) {
      let mm: RegExpExecArray | null;
      while ((mm = pat.exec(q)) !== null) {
        const sitName = mm[1];
        const faceName = mm[2];
        const faceObj = TWENTY_FOUR_MOUNTAINS.find((x) => x.name === faceName);
        if (!faceObj || faceObj.opposite !== sitName) {
          errors.push(
            `提问中的二十四山坐向「坐${sitName}向${faceName}」并非 180° 正对山向（${faceName}向正对坐山应为 ${faceObj?.opposite || "?"}），请核对罗盘实测记录。`
          );
        } else {
          explicitFacingSet.add(faceName);
        }
      }
    }
    if (explicitFacingSet.size > 1) {
      errors.push("提问中出现多组互相冲突的二十四山坐向，请先确认唯一实测坐向。");
    } else if (explicitFacingSet.size === 1 && facingMeta) {
      const qFace = Array.from(explicitFacingSet)[0];
      if (qFace !== facingMeta.name) {
        const qObj = TWENTY_FOUR_MOUNTAINS.find((x) => x.name === qFace)!;
        errors.push(
          `二十四山矛盾：提问中注明「坐${qObj.opposite}向${qObj.name}」，与当前所选「坐${facingMeta.opposite}向${facingMeta.name}」不一致，请核对实测坐向。`
        );
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    errors: [],
    normalized: {
      xuankong: {
        period: input.period!,
        facingMountain: facingMeta!.name,
        annualYear: annualYearNum,
        buildYear: parsedBuildYear,
        compassDegree: parsedCompass,
      },
    },
  };
}

/**
 * 校验传统择日输入：必须录入真实择吉事项与明确起止日期，杜绝默认「签约」、默认「今天起 30 天」与静默截断。
 */
export function validateZeriInput(input: ZeriFormInput): ValidationResult {
  const errors: string[] = [];
  const ev = (input.eventType || "").trim();
  const startRaw = (input.startDate || "").trim();
  const endRaw = (input.endDate || "").trim();

  if (!ev) {
    errors.push("传统择日必须明确选择真实择吉事项，系统绝不默认「签约」或「开市」。");
  } else if (!(ZERI_EVENT_TYPES as readonly string[]).includes(ev)) {
    errors.push(`择吉事项「${ev}」不在支持列表中，请从真实事项列表选择（${ZERI_EVENT_TYPES.join(" / ")}）。`);
  }

  const startParsed = startRaw ? parseStrictCalendarDate(startRaw) : null;
  const endParsed = endRaw ? parseStrictCalendarDate(endRaw) : null;

  if (!startRaw) {
    errors.push("传统择日必须明确录入起始日期，系统绝不默认「今天起 30 天」。");
  } else if (!startParsed) {
    errors.push(`传统择日起始日期无效：${startRaw}，请填写合法公历日期（YYYY-MM-DD）。`);
  }

  if (!endRaw) {
    errors.push("传统择日必须明确录入结束日期，系统绝不默认 30 天或静默补全区间。");
  } else if (!endParsed) {
    errors.push(`传统择日结束日期无效：${endRaw}，请填写合法公历日期（YYYY-MM-DD）。`);
  }

  let scanDays = 0;
  if (startParsed && endParsed) {
    scanDays = Math.round((endParsed.utcMs - startParsed.utcMs) / 86400000) + 1;
    if (scanDays < 1) {
      errors.push(`择日结束日期（${endRaw}）早于起始日期（${startRaw}），请重新核对起止区间。`);
    } else if (scanDays > ZERI_MAX_SCAN_DAYS) {
      errors.push(
        `择日起止区间共 ${scanDays} 天，超过单次离线扫描上限（${ZERI_MAX_SCAN_DAYS} 天）；系统严禁静默截断起止区间，请缩小日期范围。`
      );
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    errors: [],
    normalized: {
      zeri: {
        eventType: ev,
        startDate: startRaw,
        endDate: endRaw,
        scanDays,
      },
    },
  };
}

function isValidTimeStr(timeStr?: string): boolean {
  if (typeof timeStr !== "string") return false;
  const m = timeStr.trim().match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return false;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  const ss = m[3] ? Number(m[3]) : 0;
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && ss >= 0 && ss <= 59;
}

function validateProfileFields(
  p: BirthProfile,
  opts: { needTime: boolean; needCoords: boolean; label: string }
): string[] {
  const errs: string[] = [];
  const validDate = Boolean(parseStrictCalendarDate(p.solar_date));
  if (!validDate) {
    errs.push(`${opts.label}公历出生日期无效（${p.solar_date || "空"}），请先在档案中补全合法日期。`);
  }
  const validTime = isValidTimeStr(p.time_str);
  if (opts.needTime && !validTime) {
    errs.push(`${opts.label}出生时刻无效（${p.time_str || "空"}），请先在档案中补全准确时刻（HH:MM）。`);
  }
  if (opts.needCoords) {
    if (!Number.isFinite(p.latitude) || p.latitude < -90 || p.latitude > 90) {
      errs.push(`${opts.label}出生地纬度无效，请在档案中重新选择城市或核对坐标。`);
    }
    if (!Number.isFinite(p.longitude) || p.longitude < -180 || p.longitude > 180) {
      errs.push(`${opts.label}出生地经度无效，请在档案中重新选择城市或核对坐标。`);
    }
    if (!p.timezone || !p.timezone.trim()) {
      errs.push(`${opts.label}出生地时区缺失，请在档案中核对时区。`);
    } else if (!isValidTimeZone(p.timezone)) {
      errs.push(`${opts.label}出生地时区无效（${p.timezone}），请选择合法 IANA 时区，严禁静默猜测。`);
    }
  }
  // Exact historical timezone / DST gap / DST overlap validation whenever exact birth time is needed
  if (opts.needTime && validDate && validTime) {
    const tz = p.timezone !== undefined ? p.timezone.trim() : "Asia/Shanghai";
    if (!isValidTimeZone(tz)) {
      errs.push(`${opts.label}出生地时区无效（${tz || "空"}），请选择合法 IANA 时区，严禁静默猜测。`);
    } else {
      const tzRes = resolveLocalDateTimeToUtc({
        solarDate: p.solar_date,
        timeStr: p.time_str,
        timeZone: tz,
        disambiguation: p.dst_preference ?? "reject",
      });
      if (!tzRes.ok) {
        errs.push(`${opts.label}时间校验未通过：${tzRes.error}`);
      }
    }
  }
  return errs;
}

/**
 * 统一校验选中的全部合参模块输入（支持智能与手动合参），拦截不支持模块、缺项、同人合盘与矛盾参数。
 */
export function validateCrossSystemInputs(params: {
  selectedIds: string[];
  question: string;
  profileA: BirthProfile;
  partnerProfile: BirthProfile | null;
  calcInputs: CrossSystemCalcInputs;
  minSystems?: number;
}): ValidationResult {
  const errors: string[] = [];
  const minSystems = params.minSystems ?? 2;

  if (params.selectedIds.length < minSystems) {
    errors.push(`合参至少需要 ${minSystems} 个体系；如只需单体系分析，请改用单术数入口。`);
  }

  let xuankongNorm: NonNullable<ValidationResult["normalized"]>["xuankong"];
  let zeriNorm: NonNullable<ValidationResult["normalized"]>["zeri"];
  let kpNumNorm: number | undefined;
  let huangjiYearNorm: number | undefined;

  let needATime = false;
  let needACoords = false;
  let needADate = false;
  let needPartner = false;
  let needPartnerTimeCoords = false;

  for (const sid of params.selectedIds) {
    const contract = CROSS_SYSTEM_MODULE_CONTRACTS[sid];
    if (!contract || contract.supportScope === "restricted_standalone_only") {
      errors.push(
        `模块「${sid}」不支持加入多盘合参：${contract?.restrictionReason || "未纳入合参支持清单，请从探索页单独进入。"}`
      );
      continue;
    }

    if (contract.usesBirthDate) needADate = true;
    if (contract.usesBirthTime) needATime = true;
    if (contract.usesBirthCoords) needACoords = true;
    if (contract.usesPartner) needPartner = true;
    if (contract.usesPartnerTimeAndCoords) needPartnerTimeCoords = true;

    if (sid === "xuankong-feixing") {
      const res = validateXuankongInput(params.calcInputs.xuankong, params.question);
      if (!res.ok) errors.push(...res.errors);
      else xuankongNorm = res.normalized?.xuankong;
    } else if (sid === "zeri-huangli") {
      const res = validateZeriInput(params.calcInputs.zeri);
      if (!res.ok) errors.push(...res.errors);
      else zeriNorm = res.normalized?.zeri;
    } else if (sid === "vedic-prashna" && params.calcInputs.vedicPrashna.mode === "kp249") {
      const rawKp = params.calcInputs.vedicPrashna.kpNumber.trim();
      const parsedKp = Number(rawKp);
      if (!rawKp || !/^\d+$/.test(rawKp) || !Number.isInteger(parsedKp) || parsedKp < 1 || parsedKp > 249) {
        errors.push("印度 KP 1–249 报数模式必须输入 1 至 249 之间的整数编号。");
      } else {
        kpNumNorm = parsedKp;
      }
    } else if (sid === "liuyao-divination" && params.calcInputs.liuyao.mode === "manual") {
      const nums = (params.calcInputs.liuyao.manualInput.match(/\d+/g) || []).map(Number);
      if (nums.length !== 6 || !nums.every((n) => n >= 6 && n <= 9)) {
        errors.push("六爻手动输入必须填写 6 个 6/7/8/9 爻数（如 7,8,9,7,8,6）。");
      }
    } else if (sid === "meihua-yishu") {
      if (params.calcInputs.meihua.mode === "number") {
        const nums = (params.calcInputs.meihua.manualInput.match(/\d+/g) || []).map(Number);
        if (nums.length < 2 || nums.some((n) => n < 1)) {
          errors.push("梅花易数报数起卦需输入至少 2 个正整数（如 18, 25）。");
        }
      } else if (params.calcInputs.meihua.mode === "text" && !params.calcInputs.meihua.manualInput.trim()) {
        errors.push("梅花易数汉字起卦请输入至少 1 个汉字。");
      }
    } else if (sid === "qimen-forecast" && params.calcInputs.qimen.mode === "number") {
      const nums = (params.calcInputs.qimen.manualInput.match(/\d+/g) || []).map(Number);
      if (nums.length < 1 || nums[0] < 1) {
        errors.push("奇门遁甲报数活局需输入至少 1 个正整数。");
      }
    } else if (sid === "jinkoujue" && params.calcInputs.jinkoujue.mode === "number") {
      const n = parseInt(params.calcInputs.jinkoujue.manualInput.replace(/\D/g, ""), 10);
      if (!Number.isFinite(n) || n < 1) {
        errors.push("金口诀报数立课需输入有效正整数。");
      }
    } else if (sid === "xiaochengtu" && params.calcInputs.xiaochengtu.mode === "manual") {
      const digits = params.calcInputs.xiaochengtu.manualInput.replace(/[^6789]/g, "");
      const nums = (params.calcInputs.xiaochengtu.manualInput.match(/\d+/g) || []).map(Number);
      if (digits.length < 6 && nums.length < 2) {
        errors.push("小成图手动起卦需输入 6 位 6/7/8/9 爻数或至少 2 个卦数（如 1,8,3）。");
      }
    } else if (sid === "huangji-jingshi") {
      const rawYr = params.calcInputs.huangjiJingshi.targetYear.trim();
      const yr = Number(rawYr);
      if (
        !rawYr ||
        !/^\d+$/.test(rawYr) ||
        !Number.isInteger(yr) ||
        yr < HUANGJI_SUPPORTED_MIN_YEAR ||
        yr > HUANGJI_SUPPORTED_MAX_YEAR
      ) {
        errors.push(
          `皇极经世推演年份需为公元 ${HUANGJI_SUPPORTED_MIN_YEAR}–${HUANGJI_SUPPORTED_MAX_YEAR} 年之间的整数。`
        );
      } else {
        huangjiYearNorm = yr;
      }
    } else if (sid === "yanqin") {
      if (params.calcInputs.yanqin.targetDate.trim() && !parseStrictCalendarDate(params.calcInputs.yanqin.targetDate)) {
        errors.push("演禽占断日期格式无效，请使用 YYYY-MM-DD。");
      }
      if (params.calcInputs.yanqin.timeStr.trim() && !isValidTimeStr(params.calcInputs.yanqin.timeStr)) {
        errors.push("演禽占断时刻格式无效，请使用 HH:MM。");
      }
      if (
        params.calcInputs.yanqin.targetDate.trim() &&
        params.calcInputs.yanqin.timeStr.trim() &&
        parseStrictCalendarDate(params.calcInputs.yanqin.targetDate) &&
        isValidTimeStr(params.calcInputs.yanqin.timeStr) &&
        params.calcInputs.castAdvanced?.castTimezone &&
        isValidTimeZone(params.calcInputs.castAdvanced.castTimezone)
      ) {
        const yqTzRes = resolveLocalDateTimeToUtc({
          solarDate: params.calcInputs.yanqin.targetDate.trim(),
          timeStr: params.calcInputs.yanqin.timeStr.trim(),
          timeZone: params.calcInputs.castAdvanced.castTimezone.trim(),
          disambiguation: params.calcInputs.castAdvanced.dstPreference ?? "reject",
        });
        if (!yqTzRes.ok) {
          errors.push(`演禽起课时区校验未通过：${yqTzRes.error}`);
        }
      }
    }
  }

  const selReqs = getSelectionInputRequirements(params.selectedIds);
  if (selReqs.needsCastMoment && params.calcInputs.castAdvanced) {
    const castCheck = validateCastAdvancedState(params.calcInputs.castAdvanced, {
      requireValidCoords: true,
    });
    if (!castCheck.ok) {
      errors.push(...castCheck.errors);
    }
  }

  if (needADate || needATime || needACoords) {
    errors.push(
      ...validateProfileFields(params.profileA, {
        needTime: needATime,
        needCoords: needACoords,
        label: `甲方档案「${params.profileA.name}」`,
      })
    );
  }

  if (needPartner) {
    if (!params.partnerProfile) {
      errors.push("当前包含双人合盘体系，请先在「档案」中新增并选择另一位获授权档案，严禁以本人档案冒充对方。");
    } else if (params.partnerProfile.id === params.profileA.id) {
      errors.push("双人合盘禁止选择同一档案作为甲乙双方，请切换另一位获授权档案或前往档案页新增对方生辰。");
    } else {
      errors.push(
        ...validateProfileFields(params.partnerProfile, {
          needTime: needPartnerTimeCoords,
          needCoords: needPartnerTimeCoords,
          label: `乙方档案「${params.partnerProfile.name}」`,
        })
      );
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors: Array.from(new Set(errors)) };
  }
  return {
    ok: true,
    errors: [],
    normalized: {
      xuankong: xuankongNorm,
      zeri: zeriNorm,
      kpNumber: kpNumNorm,
      huangjiYear: huangjiYearNorm,
    },
  };
}

function serializeProfileFingerprint(p: BirthProfile | null): string {
  if (!p) return "none";
  return JSON.stringify({
    id: p.id,
    name: p.name,
    gender: p.gender,
    solar_date: p.solar_date,
    time_str: p.time_str,
    city: p.city,
    latitude: p.latitude,
    longitude: p.longitude,
    timezone: p.timezone,
    dst_preference: p.dst_preference ?? null,
    use_true_solar_time: p.use_true_solar_time !== false,
  });
}

/**
 * 完整合参草稿指纹：
 * - 问题、甲方档案内容、乙方档案内容、选中体系顺序、合参模式或任一计算输入变更 -> 指纹必变（禁止复用旧盘！）
 * - 同问题/同档案/同输入下 AI 失败重试 -> 指纹不变（锁定同一原盘与报告 ID，不换盘！）
 */
export function buildCrossSystemDraftFingerprint(params: {
  question: string;
  selectedIds: string[];
  crossMode: CrossSystemMode;
  manualOverrideMode: boolean;
  profileA: BirthProfile;
  partnerProfile: BirthProfile | null;
  calcInputs: CrossSystemCalcInputs;
}): string {
  const usesProfileA = params.selectedIds.some((id) => {
    const c = CROSS_SYSTEM_MODULE_CONTRACTS[id];
    return Boolean(c?.usesBirthDate || c?.usesBirthTime || c?.usesBirthCoords || id === "vedic-prashna");
  });
  const usesPartner = params.selectedIds.some((id) => Boolean(CROSS_SYSTEM_MODULE_CONTRACTS[id]?.usesPartner));

  const calcSlice: Record<string, unknown> = {};
  const reqs = getSelectionInputRequirements(params.selectedIds);
  for (const id of params.selectedIds) {
    if (id === "xuankong-feixing") calcSlice.xuankong = params.calcInputs.xuankong;
    if (id === "zeri-huangli") calcSlice.zeri = params.calcInputs.zeri;
    if (id === "vedic-prashna") calcSlice.vedicPrashna = params.calcInputs.vedicPrashna;
    if (id === "liuyao-divination") calcSlice.liuyao = params.calcInputs.liuyao;
    if (id === "qimen-forecast") calcSlice.qimen = params.calcInputs.qimen;
    if (id === "meihua-yishu") calcSlice.meihua = params.calcInputs.meihua;
    if (id === "tarot") calcSlice.tarot = params.calcInputs.tarot;
    if (id === "lenormand") calcSlice.lenormand = params.calcInputs.lenormand;
    if (id === "jinkoujue") calcSlice.jinkoujue = params.calcInputs.jinkoujue;
    if (id === "xiaochengtu") calcSlice.xiaochengtu = params.calcInputs.xiaochengtu;
    if (id === "huangji-jingshi") calcSlice.huangjiJingshi = params.calcInputs.huangjiJingshi;
    if (id === "yanqin") calcSlice.yanqin = params.calcInputs.yanqin;
  }
  if (reqs.needsCastMoment && params.calcInputs.castAdvanced) {
    calcSlice.castAdvanced = params.calcInputs.castAdvanced;
  }

  return JSON.stringify({
    q: params.question.trim(),
    ids: params.selectedIds,
    mode: params.crossMode,
    manual: params.manualOverrideMode,
    a: usesProfileA ? serializeProfileFingerprint(params.profileA) : "unused",
    b: usesPartner ? serializeProfileFingerprint(params.partnerProfile) : "unused",
    calc: calcSlice,
  });
}

export function getSelectionInputRequirements(selectedIds: string[]) {
  let usesBirthDate = false;
  let usesBirthTime = false;
  let usesBirthCoords = false;
  let usesPartner = false;
  let usesPartnerTimeCoords = false;
  for (const sid of selectedIds) {
    const c = CROSS_SYSTEM_MODULE_CONTRACTS[sid];
    if (!c) continue;
    if (c.usesBirthDate) usesBirthDate = true;
    if (c.usesBirthTime) usesBirthTime = true;
    if (c.usesBirthCoords) usesBirthCoords = true;
    if (c.usesPartner) usesPartner = true;
    if (c.usesPartnerTimeAndCoords) usesPartnerTimeCoords = true;
  }
  const needsPrashna = selectedIds.includes("vedic-prashna");
  const needsLiuyao = selectedIds.includes("liuyao-divination");
  const needsQimen = selectedIds.includes("qimen-forecast");
  const needsMeihua = selectedIds.includes("meihua-yishu");
  const needsTarot = selectedIds.includes("tarot");
  const needsLenormand = selectedIds.includes("lenormand");
  const needsJinkoujue = selectedIds.includes("jinkoujue");
  const needsXiaochengtu = selectedIds.includes("xiaochengtu");
  const needsYanqin = selectedIds.includes("yanqin");
  return {
    usesBirthDate,
    usesBirthTime,
    usesBirthCoords,
    usesPartner,
    usesPartnerTimeCoords,
    needsXuankong: selectedIds.includes("xuankong-feixing"),
    needsZeri: selectedIds.includes("zeri-huangli"),
    needsPrashna,
    needsLiuyao,
    needsQimen,
    needsMeihua,
    needsTarot,
    needsLenormand,
    needsJinkoujue,
    needsXiaochengtu,
    needsHuangjiJingshi: selectedIds.includes("huangji-jingshi"),
    needsYanqin,
    needsCastMoment:
      needsPrashna ||
      needsLiuyao ||
      needsQimen ||
      needsMeihua ||
      needsTarot ||
      needsLenormand ||
      needsJinkoujue ||
      needsXiaochengtu ||
      needsYanqin,
  };
}
