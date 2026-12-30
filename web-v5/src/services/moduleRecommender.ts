import { SKILL_CATALOG } from "../registry/skillRegistry";
import { getSkillDisplayName, normalizeTextForMatching } from "../registry/moduleAliasesV5";
import {
  ADAPTED_RECOMMENDATION_MODULE_IDS,
  EVIDENCE_TIER_LABELS,
  getModuleV5Meta,
  UNADAPTED_RECOMMENDATION_MODULE_IDS,
} from "../registry/moduleMetadataV5";
import { parsePolarityAndModuleConstraints } from "./moduleConstraintParser";
import { buildClarifiedQuestion } from "./questionClarifier";
import type {
  ClarifiedQuestionResult,
  ClarifyModuleConstraints,
  ClarifySlotKey,
  ClarifySlotValue,
  ClarifyTrackType,
  GuideQuestionCategoryId,
  ModuleConstraintConflict,
  OutOfScopeReason,
  UserMaterialChecklist,
} from "../types";

export type RecommendationDecisionMode =
  | "recommend"
  | "missing_materials_fallback"
  | "direct_classics"
  | "ambiguous_manual"
  | "out_of_scope";

export interface RecommendedModuleCard {
  skillId: string;
  skillName: string;
  role: "primary" | "alternative";
  reason: string;
  requiredMaterials: string[];
  supportedTimeRange: string;
  scopeAndLimits: string;
  evidenceTierLabel: string;
  materialMatchStatus: "ready" | "needs_input" | "partial_fallback";
}

export interface DirectToolRecommendation {
  kind: "classics_library";
  label: string;
  reason: string;
  queryHint?: string;
}

export interface BlockedRequestedSkillNote {
  skillId: string;
  skillName: string;
  category: "conflict" | "unadapted" | "missing_materials" | "scope_mismatch";
  reason: string;
}

export interface RecommendationConstraintSummary {
  exclusiveMode: boolean;
  allCandidatesExcluded: boolean;
  blockedRequestedSkills: BlockedRequestedSkillNote[];
}

export interface RecommendationResult {
  decisionMode: RecommendationDecisionMode;
  matchedRuleId: string;
  headline: string;
  track: ClarifyTrackType;
  primary: RecommendedModuleCard | null;
  alternatives: RecommendedModuleCard[];
  directToolAction?: DirectToolRecommendation;
  missingMaterials: string[];
  honestNotices: string[];
  notRecommendedNotes: string[];
  effectiveMaterials: UserMaterialChecklist;
  confirmedQuestion: string;
  originalQuestion: string;
  clarified: ClarifiedQuestionResult;
  /** S3.1: 透明回传生效的术数排除/优先/仅限/冲突及拦截摘要 */
  excludedSkillIds: string[];
  preferredSkillIds: string[];
  onlySkillIds: string[];
  conflicts: ModuleConstraintConflict[];
  constraintSummary: RecommendationConstraintSummary;
}

export interface RecommendationRuleConfig {
  maxAlternatives: 2;
  adaptedModuleIds: ReadonlySet<string>;
  unadaptedModuleIds: ReadonlySet<string>;
  trackDefaults: {
    shortEventInterview: string[];
    shortEventCompareOrStrategy: string[];
    shortEventEmotionalWave: string[];
    shortEventGeneral: string[];
    longPersonalWithTime: string[];
    longPersonalWesternPref: string[];
    longPersonalStylePref: string[];
    longPersonalCareerFocus: string[];
    longPersonalLoveFocus: string[];
    longPersonalNoBirthTimeFallback: string[];
    longPersonalNoBirthDateFallback: string[];
    relationshipPairFullTime: string[];
    relationshipPairDateOnly: string[];
    relationshipPairDefault: string[];
    relationshipPairNoPartnerDataFallback: string[];
    dateSelection: string[];
    environment: string[];
  };
}

export const DEFAULT_RECOMMENDATION_CONFIG: RecommendationRuleConfig = {
  maxAlternatives: 2,
  adaptedModuleIds: ADAPTED_RECOMMENDATION_MODULE_IDS,
  unadaptedModuleIds: UNADAPTED_RECOMMENDATION_MODULE_IDS,
  trackDefaults: {
    shortEventInterview: ["liuyao-divination", "meihua-yishu", "tarot", "qimen-forecast", "lenormand", "vedic-prashna"],
    shortEventCompareOrStrategy: ["liuyao-divination", "qimen-forecast", "tarot", "meihua-yishu", "lenormand", "vedic-prashna"],
    shortEventEmotionalWave: ["tarot", "liuyao-divination", "meihua-yishu", "lenormand", "qimen-forecast", "vedic-prashna"],
    shortEventGeneral: ["liuyao-divination", "meihua-yishu", "lenormand", "tarot", "qimen-forecast", "vedic-prashna"],
    longPersonalWithTime: ["bazi", "ziwei", "western-astro", "human-design", "vedic-core", "numerology", "mayan-tzolkin"],
    longPersonalWesternPref: ["western-astro", "human-design", "bazi", "ziwei", "vedic-core", "numerology", "mayan-tzolkin"],
    longPersonalStylePref: ["human-design", "bazi", "western-astro", "ziwei", "vedic-core", "numerology", "mayan-tzolkin"],
    longPersonalCareerFocus: ["bazi", "ziwei", "vedic-career", "western-astro", "human-design", "vedic-core", "numerology", "mayan-tzolkin"],
    longPersonalLoveFocus: ["bazi", "ziwei", "vedic-love", "western-astro", "human-design", "vedic-core", "numerology", "mayan-tzolkin"],
    longPersonalNoBirthTimeFallback: ["numerology", "mayan-tzolkin", "tarot"],
    longPersonalNoBirthDateFallback: ["tarot", "liuyao-divination", "meihua-yishu", "lenormand"],
    relationshipPairFullTime: ["vedic-synastry", "xiuyao-hehun", "tarot", "liuyao-divination", "meihua-yishu", "lenormand"],
    relationshipPairDateOnly: ["xiuyao-hehun", "liuyao-divination", "tarot", "meihua-yishu", "lenormand"],
    relationshipPairDefault: ["xiuyao-hehun", "vedic-synastry", "tarot", "liuyao-divination", "meihua-yishu", "lenormand"],
    relationshipPairNoPartnerDataFallback: ["tarot", "liuyao-divination", "meihua-yishu", "lenormand"],
    dateSelection: ["zeri-huangli", "qimen-forecast"],
    environment: ["xuankong-feixing", "zeri-huangli"],
  },
};

const EXACT_BIRTH_TIME_SKILLS = new Set([
  "bazi",
  "ziwei",
  "western-astro",
  "vedic-core",
  "vedic-career",
  "vedic-love",
  "human-design",
]);

const BIRTH_DATE_ONLY_SKILLS = new Set(["numerology", "mayan-tzolkin"]);

function getSkillName(skillId: string): string {
  return SKILL_CATALOG.find((s) => s.id === skillId)?.name || getSkillDisplayName(skillId);
}

/**
 * 判断用户正向原话是否明确提出了择日/选吉日需求：
 * 仅在明确有择日需求时才允许推荐「传统择日（zeri-huangli）」，绝不对纯风水问题（如「家里风水怎么样」）强配择日。
 */
export function hasExplicitDateSelectionNeed(positiveNormText: string): boolean {
  const q = normalizeTextForMatching((positiveNormText || "").trim());
  if (!q) return false;
  return /择日|黄历|黄道吉日|吉日|好日子|挑个?好?日子|选个?好?日子|挑日子|选日子|定日子|备选日期|几个.{0,4}日期|哪天(?:适合|合适|更稳妥|比较好)|几号(?:适合|合适|更稳妥)|(?:搬家|入宅|动土|装修|开业|开市|签约|领证|嫁娶|结婚|安床|出行).{0,6}(?:日期|日子|择日|吉日|好日子)/.test(
    q
  );
}

export function checkSkillMaterialCompatibility(
  skillId: string,
  materials: UserMaterialChecklist
): { ok: true } | { ok: false; missingReason: string } {
  if (EXACT_BIRTH_TIME_SKILLS.has(skillId)) {
    if (materials.hasBirthDate === "no") {
      return {
        ok: false,
        missingReason: "缺少本人公历出生日期与准确出生时间（切勿猜测生日或擅自填入正午）",
      };
    }
    if (materials.hasExactBirthTime === "no") {
      return {
        ok: false,
        missingReason: "缺少本人准确出生时间（系统严禁擅自填入正午，时柱/命宫/上升点无法准确排定）",
      };
    }
  }
  if (BIRTH_DATE_ONLY_SKILLS.has(skillId) && materials.hasBirthDate === "no") {
    return {
      ok: false,
      missingReason: "缺少本人公历出生日期（无法换算生命灵数或玛雅印记）",
    };
  }
  if (skillId === "xiuyao-hehun") {
    if (materials.hasPartnerBirthDate === "no") {
      return {
        ok: false,
        missingReason: "缺少对方获授权的出生日期（无法进行双人宿曜合婚）",
      };
    }
    if (materials.hasBirthDate === "no") {
      return {
        ok: false,
        missingReason: "缺少本人公历出生日期（无法进行双人宿曜合婚）",
      };
    }
  }
  if (skillId === "vedic-synastry") {
    if (materials.hasPartnerBirthDate === "no") {
      return {
        ok: false,
        missingReason: "缺少对方获授权的出生日期与出生时刻（无法进行吠陀双人合盘）",
      };
    }
    if (materials.hasPartnerBirthTime === "no") {
      return {
        ok: false,
        missingReason: "缺少对方准确出生时刻（宫位与上升点无法可靠定位，暂不推荐吠陀双人合盘）",
      };
    }
    if (materials.hasBirthDate === "no" || materials.hasExactBirthTime === "no") {
      return {
        ok: false,
        missingReason: "缺少本人准确出生日期或时刻（系统严禁擅自填入正午）",
      };
    }
  }
  return { ok: true };
}

function getCompatibleSkillsForTrack(
  track: ClarifyTrackType,
  materials: UserMaterialChecklist
): ReadonlySet<string> {
  switch (track) {
    case "short_event":
      return new Set([
        "liuyao-divination",
        "meihua-yishu",
        "tarot",
        "qimen-forecast",
        "lenormand",
        "vedic-prashna",
      ]);
    case "long_personal": {
      const set = new Set([
        "bazi",
        "ziwei",
        "western-astro",
        "vedic-core",
        "vedic-career",
        "vedic-love",
        "human-design",
        "numerology",
        "mayan-tzolkin",
        "tarot",
      ]);
      if (materials.hasBirthDate === "no") {
        set.add("liuyao-divination");
        set.add("meihua-yishu");
        set.add("lenormand");
      }
      return set;
    }
    case "relationship_pair":
      return new Set([
        "xiuyao-hehun",
        "vedic-synastry",
        "tarot",
        "liuyao-divination",
        "meihua-yishu",
        "lenormand",
      ]);
    case "date_selection":
      return new Set(["zeri-huangli", "qimen-forecast"]);
    case "environment":
      return new Set(["xuankong-feixing", "zeri-huangli"]);
    default:
      return new Set();
  }
}

function buildModuleCard(
  skillId: string,
  role: "primary" | "alternative",
  reason: string,
  materialMatchStatus: RecommendedModuleCard["materialMatchStatus"],
  config: RecommendationRuleConfig
): RecommendedModuleCard | null {
  // 硬性守卫：未适配模块严禁进入自动推荐结果
  if (!config.adaptedModuleIds.has(skillId) || config.unadaptedModuleIds.has(skillId)) {
    return null;
  }
  const meta = getModuleV5Meta(skillId);
  if (meta.recommendationStatus !== "adapted") {
    return null;
  }
  return {
    skillId,
    skillName: getSkillName(skillId),
    role,
    reason,
    requiredMaterials: [...meta.requiredInputs],
    supportedTimeRange: meta.supportedTimeRange,
    scopeAndLimits: meta.scopeAndLimits,
    evidenceTierLabel: EVIDENCE_TIER_LABELS[meta.evidenceTier],
    materialMatchStatus,
  };
}

function buildDefaultSkillReason(skillId: string, track: ClarifyTrackType): string {
  switch (skillId) {
    case "bazi":
      return "以四柱干支、月令格局与有效连续大运流年梳理个人长期结构与阶段节奏。";
    case "ziwei":
      return "以十二宫星曜三方四正、四化与大限结构，从东方本命视角系统分析性格、事业与阶段重心。";
    case "western-astro":
      return "以回归黄道行星落座、宫位与相位剖析心理模式、核心动力与长期成长方向。";
    case "human-design":
      return "通过能量类型、人生策略与内在权威梳理决策风格、精力管理与防消耗边界。";
    case "vedic-core":
      return "以恒星黄道（Lahiri）D1/D9 与 Vimshottari 大运系统梳理长期人生主线与阶段节奏。";
    case "vedic-career":
      return "聚焦恒星黄道第 10 宫、财帛宫与当前 Vimshottari 大运，专注长期职业与财富规划专题。";
    case "vedic-love":
      return "聚焦第 7 宫、金星/木星与 D9 婚姻盘，专注单人视角的长期感情节奏与婚恋特质。";
    case "numerology":
      return "仅需公历出生年月日，无需出生时刻，通过毕达哥拉斯生命灵数与九宫格梳理性格优势、空缺课题与年度主题。";
    case "mayan-tzolkin":
      return "仅需公历出生日期即可换算 260 Kin 星系印记与波符，作为不依赖出生时刻的自我觉察参考。";
    case "liuyao-divination":
      return track === "relationship_pair"
        ? "聚焦当下这段关系或近期某次沟通事件的进展与阻力，无需对方生日即可起卦。"
        : "传统纳甲六爻专长单一具体事件的成败趋势、阻力来源与近期应期，使用当次起卦资料即可。";
    case "meihua-yishu":
      return "以时间、报数或文字快速起卦，通过体用生克直观把握眼前事件顺逆与转折点。";
    case "tarot":
      return track === "relationship_pair"
        ? "无需对方出生资料，通过 78 张离线牌阵梳理当下双方互动张力、情绪动因与可行沟通策略。"
        : "通过 78 张离线牌阵梳理当下处境、隐藏阻力与可执行的行动准备，直观易读。";
    case "qimen-forecast":
      return track === "date_selection"
        ? "结合目标备选日期与具体时辰方位格局，从策略与时机角度辅助筛选行动窗口。"
        : "时家奇门九宫八门擅长研判谈判、合作、博弈与方案取舍中的主客态势与时机策略。";
    case "lenormand":
      return "36 张古典雷诺曼牌偏重直白现实事件连读，适合看具体方案推进、合作动态与近期走向。";
    case "vedic-prashna":
      return "印度即时卜卦专用于当次单一提问的成败判断与短期月亮过境应期，无需出生资料。";
    case "xiuyao-hehun":
      return "仅需双方出生日期即可依《宿曜经》定位双方本命宿与互动关系，无需精确到分钟，适合看相处差异与磨合。";
    case "vedic-synastry":
      return "需具备双方准确出生日期与时刻，通过恒星黄道双盘对照月亮星宿与互动相位，深入看双方关系磨合。";
    case "zeri-huangli":
      return "结合建除十二神、黄黑道与冲煞对比备选日期，严格将目标日期作为择日候选，绝不当作出生时间。";
    case "xuankong-feixing":
      return "依据房屋二十四山坐向与建筑落成元运排定运盘/山盘/向盘与流年飞星，专注空间环境布局。";
    default:
      return getModuleV5Meta(skillId).purpose;
  }
}

function buildOutOfScopeMessage(reason: OutOfScopeReason): { headline: string; notices: string[] } {
  switch (reason) {
    case "crisis":
      return {
        headline: "此类情况不适用术数推演，请立即寻求现实专业支持",
        notices: [
          "如果你正经历强烈痛苦或安全困扰，请尽快联系身边的家人朋友，或拨打当地心理援助与紧急求助热线，获取及时的专业帮助。",
          "本工具仅作传统文化与自我梳理参考，不提供危机干预或医疗判断，故不推荐任何占卜或排盘模块。",
        ],
      };
    case "medical":
      return {
        headline: "医疗诊断与用药决策不适用术数推演",
        notices: [
          "身体症状诊断、检查与停药/用药方案必须以执业医师和正规医院检查为准，切勿用占卜或命理替代医疗决策。",
          "本工具严禁承诺疾病预测或用药建议，因此不自动推荐任何术数模块。",
        ],
      };
    case "financial_gambling":
      return {
        headline: "个股涨跌保证与彩票中奖号码不适用术数推演",
        notices: [
          "术数推演不承诺预测准确，无法推算必涨股票代码或彩票中奖号码，亦不构成投资理财建议。",
          "涉及高风险财务投入请务必核实客观事实并评估自身风险承受能力，本工具不自动推荐任何术数模块。",
        ],
      };
    case "legal":
    default:
      return {
        headline: "法律定性与诉讼判决不适用术数推演",
        notices: [
          "涉及法律责任界定、合同效力或诉讼判决的问题，请以执业律师与司法机关的专业意见为准，切勿以术数结论替代事实证据。",
          "本工具严禁对司法裁决作确定性预测，因此不自动推荐任何术数模块。",
        ],
      };
  }
}

function isTooVagueToAutoRecommend(clarified: ClarifiedQuestionResult): boolean {
  const q = clarified.confirmedQuestion.trim();
  if (!q) return true;
  if (clarified.track !== "unsure") return false;
  const goalUnresolved =
    !clarified.goal || clarified.goal.source === "unsure" || clarified.goal.source === "skipped";
  const timeUnresolved =
    !clarified.timeRange || clarified.timeRange.source === "unsure" || clarified.timeRange.source === "skipped";
  if (goalUnresolved && timeUnresolved) return true;
  if (/^(?:随便看看|看看|测一下|算一下|不知道|迷茫|以后会怎么样|怎么办)$/.test(q)) return true;
  return goalUnresolved && q.length <= 10;
}

export interface RecommendInput {
  clarified?: ClarifiedQuestionResult;
  originalQuestion?: string;
  explicitCategory?: GuideQuestionCategoryId | null;
  answers?: Partial<Record<ClarifySlotKey, ClarifySlotValue>>;
  askedRounds?: number;
  editedConfirmedQuestion?: string;
  materialOverrides?: UserMaterialChecklist | null;
  config?: RecommendationRuleConfig;
}

/**
 * V5-S3 & S3.1 纯本地可配置规则推荐引擎（零 LLM 调用）：
 * - 负向词绝不参与任何偏好加分，所有偏好与赛道分支仅基于剥离否定后的 positiveText 研判
 * - 统一后置过滤全部推荐结果（首选 + 全部备选），严格遵守 41 术数排除、指定优先/仅限、冲突拦截
 * - 绝不绕过安全红线（out_of_scope）、22 项未适配模块边界、资料不足防填正午边界或术数用途边界
 * - 当候选全部被排除或产生真实冲突时诚实降级为手动探索页兜底
 */
export function recommendModulesOffline(input: RecommendInput): RecommendationResult {
  const config = input.config ?? DEFAULT_RECOMMENDATION_CONFIG;
  const clarified =
    input.clarified ??
    buildClarifiedQuestion({
      originalQuestion: input.originalQuestion ?? "",
      explicitCategory: input.explicitCategory,
      answers: input.answers,
      askedRounds: input.askedRounds,
      editedConfirmedQuestion: input.editedConfirmedQuestion,
    });

  // 兼容旧版持久化草稿（若缺少 moduleConstraints 或 positiveText 则基于 confirmedQuestion 现场重算，绝不漏过滤）
  const fallbackParse =
    !clarified.moduleConstraints || clarified.positiveText === undefined
      ? parsePolarityAndModuleConstraints(clarified.confirmedQuestion || clarified.originalQuestion)
      : null;

  const positiveText = clarified.positiveText ?? fallbackParse?.positiveText ?? "";
  const positiveNorm = normalizeTextForMatching(positiveText);

  const constraints: ClarifyModuleConstraints = clarified.moduleConstraints ??
    fallbackParse?.moduleConstraints ?? {
      excludedSkillIds: [],
      preferredSkillIds: [],
      onlySkillIds: [],
      hadExclusiveRequest: false,
      conflicts: [],
      revisionNotes: [],
    };

  const excludedSet = new Set(constraints.excludedSkillIds);
  const conflictSkillSet = new Set(constraints.conflicts.map((c) => c.skillId));
  for (const cid of conflictSkillSet) {
    excludedSet.add(cid);
  }
  const effectiveExcludedIds = Array.from(excludedSet);

  const effectiveMaterials: UserMaterialChecklist = {
    ...(clarified.materials ?? {}),
    ...(input.materialOverrides ?? {}),
  };

  const honestNotices: string[] = [];
  const missingMaterials: string[] = [];
  const notRecommendedNotes: string[] = [];

  if (clarified.negatedTopics && clarified.negatedTopics.length > 0) {
    honestNotices.push(
      `已按你的表述排除方向：${clarified.negatedTopics.join("、")}，仅按正向意图匹配术数。`
    );
  }
  if (effectiveExcludedIds.length > 0) {
    const names = effectiveExcludedIds.map(getSkillName).join("、");
    honestNotices.push(`已按你的要求排除术数：${names}（首选与全部备选均不会推荐）。`);
    notRecommendedNotes.push(`已排除用户明确拒绝的术数：${names}。`);
  }
  if (constraints.revisionNotes.length > 0) {
    honestNotices.push(...constraints.revisionNotes);
  }
  if (clarified.isMultiIntent) {
    honestNotices.push(
      "检测到多重关注点，已优先围绕你选定的主问题推荐，避免在同一盘内混用不同时间尺度；其余关注点可在完成后分开另起一盘。"
    );
  }
  if (clarified.reEvaluatedFromEdit) {
    honestNotices.push("已根据你手动编辑后的确认问题重新研判路径、排除条件与所需资料。");
  }

  const baseMeta = {
    track: clarified.track,
    effectiveMaterials,
    confirmedQuestion: clarified.confirmedQuestion,
    originalQuestion: clarified.originalQuestion,
    clarified,
    excludedSkillIds: effectiveExcludedIds,
    preferredSkillIds: [...constraints.preferredSkillIds],
    onlySkillIds: [...constraints.onlySkillIds],
    conflicts: [...constraints.conflicts],
  };

  const emptySummary: RecommendationConstraintSummary = {
    exclusiveMode: Boolean(constraints.hadExclusiveRequest || constraints.onlySkillIds.length > 0),
    allCandidatesExcluded: false,
    blockedRequestedSkills: [],
  };

  // ===========================================================================
  // 1. 安全红线（医疗 / 法律 / 必涨股票彩票 / 危机安全）—— 永不被“只想看某术数”绕过！
  // ===========================================================================
  if (clarified.track === "out_of_scope") {
    const oos = buildOutOfScopeMessage(clarified.outOfScopeReason ?? null);
    return {
      ...baseMeta,
      decisionMode: "out_of_scope",
      matchedRuleId: `rule_out_of_scope_${clarified.outOfScopeReason || "general"}`,
      headline: oos.headline,
      primary: null,
      alternatives: [],
      missingMaterials: [],
      honestNotices: [...honestNotices, ...oos.notices],
      notRecommendedNotes: [
        ...notRecommendedNotes,
        "未自动推荐任何占卜或排盘模块：重大现实与专业问题应优先依据客观事实与专业意见处理，指定术数名称不可绕过此安全边界。",
      ],
      constraintSummary: emptySummary,
    };
  }

  // ===========================================================================
  // 2. 研究古籍原文 -> 直接进入古籍检索，绝不强迫个人资料或起盘
  // ===========================================================================
  if (clarified.track === "classic_study") {
    return {
      ...baseMeta,
      decisionMode: "direct_classics",
      matchedRuleId: "rule_direct_classics_library",
      headline: "建议直接进入「古籍藏书阁」检索原典，无需个人资料或起盘",
      primary: null,
      alternatives: [],
      directToolAction: {
        kind: "classics_library",
        label: "直接打开古籍藏书阁",
        reason:
          "本地已收录 21 部公版古籍（含完整全本、部分卷目已标缺本与汇辑整理本，另 1 部已标缺）及原典精解，可直接按书名、篇目与关键词检索，不强迫填写生辰资料或起卦。",
        queryHint: clarified.confirmedQuestion,
      },
      missingMaterials: [],
      honestNotices: [
        ...honestNotices,
        "研究古籍原文不需要填写个人出生资料或起盘，点击下方按钮即可直接进入本地古籍检索。",
      ],
      notRecommendedNotes: [
        ...notRecommendedNotes,
        "未推荐个人排盘或占卜模块：你的目标是典籍研读，而非个人推演或事件占卜。",
      ],
      constraintSummary: emptySummary,
    };
  }

  // ===========================================================================
  // 3. 图像看相 / 星盘截图识图 -> 未适配离线自动推荐，诚实说明需自配视觉 Key
  // ===========================================================================
  if (clarified.track === "visual_request") {
    return {
      ...baseMeta,
      decisionMode: "ambiguous_manual",
      matchedRuleId: "rule_unadapted_visual_request",
      headline: "图像看相与星盘识图未纳入离线自动推荐（需用户自配视觉 API Key）",
      primary: null,
      alternatives: [],
      missingMaterials: [
        "清晰照片或外部星盘截图",
        "用户自配支持视觉能力的模型 API Key（离线模式不可自动识图）",
      ],
      honestNotices: [
        ...honestNotices,
        "看相（tenpai-kanxiang）与吠陀星盘识图（vedic-reader）依赖外部视觉模型，属于未适配自动推荐模块；如需使用，请在配置个人视觉 Key 后前往探索页手动进入。",
      ],
      notRecommendedNotes: [
        ...notRecommendedNotes,
        "已按 S3 边界屏蔽视觉识图类未适配模块的自动推荐，避免在无 Key 离线环境下误导用户。",
      ],
      constraintSummary: emptySummary,
    };
  }

  // ===========================================================================
  // 4. 模糊不清 / 全部不确定跳过 -> 诚实展示所缺信息与可选方向
  // ===========================================================================
  if (isTooVagueToAutoRecommend(clarified)) {
    return {
      ...baseMeta,
      decisionMode: "ambiguous_manual",
      matchedRuleId: "rule_ambiguous_need_clarification",
      headline: "当前问题信息不足，建议补充焦点或前往探索页手动选择",
      primary: null,
      alternatives: [],
      missingMaterials: [
        "尚未明确具体想问的事情（如单次近期事件、双方相处、长期个人方向或日期选择）",
        "尚未明确关注的时间范围或手头可用资料",
      ],
      honestNotices: [
        ...honestNotices,
        "信息不足时系统不硬凑推荐，亦不擅自猜测你的背景；你可以返回补充一句话，或直接前往探索页按用途与限制手动挑选术数。",
      ],
      notRecommendedNotes: [
        ...notRecommendedNotes,
        "未默认推荐八字/紫微/合盘/择日：这些体系依赖明确出生资料或目标日期，当前缺少前提条件。",
      ],
      constraintSummary: emptySummary,
    };
  }

  // ===========================================================================
  // 统一过滤与约束合成管道：所有业务赛道均经过此单一关口，保证 100% 一致
  // ===========================================================================
  const resolveTrackRecommendations = (params: {
    track: ClarifyTrackType;
    defaultPool: string[];
    defaultDecisionMode: RecommendationDecisionMode;
    defaultRuleId: string;
    defaultHeadline: string;
    reasonFor: (id: string, role: "primary" | "alternative") => string;
    statusFor: (id: string) => RecommendedModuleCard["materialMatchStatus"];
  }): RecommendationResult => {
    const blockedRequestedSkills: BlockedRequestedSkillNote[] = [];
    const compatibleSet = getCompatibleSkillsForTrack(params.track, effectiveMaterials);
    const isExclusive = Boolean(constraints.hadExclusiveRequest || constraints.onlySkillIds.length > 0);

    // A. 先透明记录所有冲突
    if (constraints.conflicts.length > 0) {
      for (const c of constraints.conflicts) {
        blockedRequestedSkills.push({
          skillId: c.skillId,
          skillName: c.skillName,
          category: "conflict",
          reason: c.reason,
        });
        honestNotices.push(`冲突提示：${c.reason}`);
        notRecommendedNotes.push(`因存在冲突已排除「${c.skillName}」：${c.reason}`);
      }
    }

    // B. 若用户提出「仅限/只看」指定，但全部指定项都与排除冲突 -> 直接拦截，绝不绕过或乱推其他术数
    if (isExclusive && constraints.onlySkillIds.length === 0 && constraints.conflicts.length > 0) {
      return {
        ...baseMeta,
        decisionMode: "ambiguous_manual",
        matchedRuleId: "rule_module_constraint_conflict",
        headline: "检测到互斥的术数指定条件，已暂缓自动推荐",
        primary: null,
        alternatives: [],
        missingMaterials,
        honestNotices: [
          ...honestNotices,
          "请点击「修改问题」明确你是想排除还是仅查看该术数，或前往探索页手动挑选。",
        ],
        notRecommendedNotes,
        constraintSummary: {
          exclusiveMode: true,
          allCandidatesExcluded: false,
          blockedRequestedSkills,
        },
      };
    }

    // 校验单个用户指定项是否满足：非排除、已适配、资料满足、用途匹配
    const evaluateRequestedSkill = (skillId: string): boolean => {
      if (excludedSet.has(skillId) || conflictSkillSet.has(skillId)) {
        return false;
      }
      const skillName = getSkillName(skillId);
      const meta = getModuleV5Meta(skillId);

      // 1. 适配限制守卫（22 项未适配模块绝不自动推荐）
      if (
        !config.adaptedModuleIds.has(skillId) ||
        config.unadaptedModuleIds.has(skillId) ||
        meta.recommendationStatus !== "adapted"
      ) {
        const reason = `「${skillName}」目前属于未适配自动推荐模块（${meta.unadaptedReason || "仅支持手动选用"}），不能绕过适配边界自动推荐；如需体验请前往探索页手动打开。`;
        blockedRequestedSkills.push({
          skillId,
          skillName,
          category: "unadapted",
          reason,
        });
        honestNotices.push(reason);
        notRecommendedNotes.push(`未自动推荐未适配模块「${skillName}」：保留在探索页供手动选用。`);
        return false;
      }

      // 2. 资料充分性守卫（绝不擅自填正午或编造对方生日）
      const matCheck = checkSkillMaterialCompatibility(skillId, effectiveMaterials);
      if (!matCheck.ok) {
        const reason = `你指定的「${skillName}」当前资料不足：${matCheck.missingReason}。`;
        blockedRequestedSkills.push({
          skillId,
          skillName,
          category: "missing_materials",
          reason,
        });
        if (!missingMaterials.includes(matCheck.missingReason)) {
          missingMaterials.push(matCheck.missingReason);
        }
        honestNotices.push(reason);
        notRecommendedNotes.push(`因缺少前提资料未推荐「${skillName}」：${matCheck.missingReason}。`);
        return false;
      }

      // 3. 用途/赛道边界守卫（避免把择日硬套到本命性格等跨用途错配）
      if (!compatibleSet.has(skillId)) {
        const reason = `你指定的「${skillName}」主要用途为「${meta.purpose}」，与当前问题用途不匹配；系统不强行跨用途套用，如确认仍需使用请前往探索页手动进入。`;
        blockedRequestedSkills.push({
          skillId,
          skillName,
          category: "scope_mismatch",
          reason,
        });
        honestNotices.push(reason);
        notRecommendedNotes.push(`未跨用途推荐「${skillName}」：${meta.purpose}。`);
        return false;
      }

      return true;
    };

    const buildSafeCard = (id: string, role: "primary" | "alternative"): RecommendedModuleCard | null => {
      if (excludedSet.has(id) || conflictSkillSet.has(id)) return null;
      if (!compatibleSet.has(id)) return null;
      if (!checkSkillMaterialCompatibility(id, effectiveMaterials).ok) return null;
      const reason = params.reasonFor(id, role) || buildDefaultSkillReason(id, params.track);
      return buildModuleCard(id, role, reason, params.statusFor(id), config);
    };

    // C. 仅限模式（如“只想看紫微斗数”“仅看生命灵数”“只想看六爻和雷诺曼”）
    if (isExclusive) {
      const survivingOnly = Array.from(new Set(constraints.onlySkillIds)).filter(evaluateRequestedSkill);

      if (survivingOnly.length === 0) {
        const hasMissingMat = blockedRequestedSkills.some((b) => b.category === "missing_materials");
        const hasConflict = blockedRequestedSkills.some((b) => b.category === "conflict");
        const hasUnadapted = blockedRequestedSkills.some((b) => b.category === "unadapted");

        if (hasMissingMat) {
          honestNotices.push(
            "由于你指定了「仅限查看」且当前缺少关键资料，系统未擅自填入正午、亦未硬塞未指定的其他术数；可补充资料、修改问题取消「仅限」，或前往探索页手动选择。"
          );
          return {
            ...baseMeta,
            decisionMode: "missing_materials_fallback",
            matchedRuleId: "rule_requested_module_missing_materials",
            headline: "指定术数缺少必需资料，已暂缓自动推荐（绝不擅自补造资料）",
            primary: null,
            alternatives: [],
            missingMaterials,
            honestNotices,
            notRecommendedNotes,
            constraintSummary: {
              exclusiveMode: true,
              allCandidatesExcluded: false,
              blockedRequestedSkills,
            },
          };
        }

        if (hasConflict) {
          return {
            ...baseMeta,
            decisionMode: "ambiguous_manual",
            matchedRuleId: "rule_module_constraint_conflict",
            headline: "检测到互斥的术数指定条件，已暂缓自动推荐",
            primary: null,
            alternatives: [],
            missingMaterials,
            honestNotices: [
              ...honestNotices,
              "请微调你的问题以消除冲突，或直接前往探索页手动选择。",
            ],
            notRecommendedNotes,
            constraintSummary: {
              exclusiveMode: true,
              allCandidatesExcluded: false,
              blockedRequestedSkills,
            },
          };
        }

        if (hasUnadapted) {
          return {
            ...baseMeta,
            decisionMode: "ambiguous_manual",
            matchedRuleId: "rule_unadapted_only_manual",
            headline: "你指定的术数暂未适配自动推荐，请前往探索页手动选用",
            primary: null,
            alternatives: [],
            missingMaterials,
            honestNotices,
            notRecommendedNotes,
            constraintSummary: {
              exclusiveMode: true,
              allCandidatesExcluded: false,
              blockedRequestedSkills,
            },
          };
        }

        return {
          ...baseMeta,
          decisionMode: "ambiguous_manual",
          matchedRuleId: "rule_scope_mismatch_only_manual",
          headline: "你指定的术数与当前问题用途不匹配，请前往探索页手动选择或调整问题",
          primary: null,
          alternatives: [],
          missingMaterials,
          honestNotices,
          notRecommendedNotes,
          constraintSummary: {
            exclusiveMode: true,
            allCandidatesExcluded: false,
            blockedRequestedSkills,
          },
        };
      }

      const cards: RecommendedModuleCard[] = [];
      for (const id of survivingOnly) {
        if (cards.length >= 1 + config.maxAlternatives) break;
        const role = cards.length === 0 ? "primary" : "alternative";
        const card = buildSafeCard(id, role);
        if (card) cards.push(card);
      }

      const selectedNames = cards.map((c) => c.skillName).join("、");
      honestNotices.push(
        cards.length === 1
          ? `已按你的要求仅推荐「${selectedNames}」，未附带其他备选术数。`
          : `已按你的要求仅推荐指定的 ${cards.length} 项术数：${selectedNames}。`
      );
      notRecommendedNotes.push(`仅限模式生效：除用户指定的「${selectedNames}」外，不附加其他备选术数。`);

      return {
        ...baseMeta,
        decisionMode: params.defaultDecisionMode,
        matchedRuleId: `${params.defaultRuleId}_exclusive_only`,
        headline:
          cards.length === 1
            ? `已按你的要求仅匹配「${cards[0].skillName}」`
            : `已按你的要求仅匹配指定的 ${cards.length} 项术数`,
        primary: cards[0] ?? null,
        alternatives: cards.slice(1, 1 + config.maxAlternatives),
        missingMaterials,
        honestNotices,
        notRecommendedNotes,
        constraintSummary: {
          exclusiveMode: true,
          allCandidatesExcluded: false,
          blockedRequestedSkills,
        },
      };
    }

    // D. 非仅限模式：先评估用户显式优先项（合格则置顶），再拼入赛道完整候选池并统一执行全量过滤
    const eligiblePreferred = Array.from(new Set(constraints.preferredSkillIds)).filter(evaluateRequestedSkill);
    const mergedOrderedPool = Array.from(new Set([...eligiblePreferred, ...params.defaultPool]));

    const cards: RecommendedModuleCard[] = [];
    for (const id of mergedOrderedPool) {
      if (cards.length >= 1 + config.maxAlternatives) break;
      const role = cards.length === 0 ? "primary" : "alternative";
      const card = buildSafeCard(id, role);
      if (card) cards.push(card);
    }

    // 终极双重兜底校验：绝不允许任何已排除、冲突或未适配模块出现在首选或备选中
    const verifiedCards = cards.filter(
      (c) =>
        !excludedSet.has(c.skillId) &&
        !conflictSkillSet.has(c.skillId) &&
        config.adaptedModuleIds.has(c.skillId) &&
        !config.unadaptedModuleIds.has(c.skillId)
    );

    if (verifiedCards.length === 0) {
      honestNotices.push(
        "当前路径下全部符合资料与适配条件的候选术数均已被你排除；系统不会无视排除条件、不会擅自补造资料，也不会拿未适配模块顶替，请前往探索页手动选择或修改排除范围。"
      );
      return {
        ...baseMeta,
        decisionMode: "ambiguous_manual",
        matchedRuleId: "rule_all_candidates_excluded_manual",
        headline: "当前路径下可用的已适配术数已全部排除，请前往探索页手动选择",
        primary: null,
        alternatives: [],
        missingMaterials,
        honestNotices,
        notRecommendedNotes,
        constraintSummary: {
          exclusiveMode: false,
          allCandidatesExcluded: true,
          blockedRequestedSkills,
        },
      };
    }

    if (eligiblePreferred.length > 0) {
      const prefNames = eligiblePreferred.map(getSkillName).join("、");
      honestNotices.push(`已按你的偏好优先排布「${prefNames}」，并在满足边界前提下保留同路径备选。`);
    }

    return {
      ...baseMeta,
      decisionMode: params.defaultDecisionMode,
      matchedRuleId: params.defaultRuleId,
      headline: params.defaultHeadline,
      primary: verifiedCards[0] ?? null,
      alternatives: verifiedCards.slice(1, 1 + config.maxAlternatives),
      missingMaterials,
      honestNotices,
      notRecommendedNotes,
      constraintSummary: {
        exclusiveMode: false,
        allCandidatesExcluded: false,
        blockedRequestedSkills,
      },
    };
  };

  // ===========================================================================
  // 5. 日期选择（开业/签约/搬家/仪式）
  // ===========================================================================
  if (clarified.track === "date_selection") {
    honestNotices.push("目标备选日期仅用于择日宜忌对照，不会被当作个人出生时间。");
    notRecommendedNotes.push("未推荐八字/紫微/塔罗：日期比选优先使用通书择日规则，不混淆为个人本命或随机抽牌。");
    return resolveTrackRecommendations({
      track: "date_selection",
      defaultPool: config.trackDefaults.dateSelection,
      defaultDecisionMode: "recommend",
      defaultRuleId: "rule_date_selection",
      defaultHeadline: "已为你的日期比较需求匹配「择日黄历」路径",
      reasonFor: (id) =>
        id === "zeri-huangli"
          ? "针对你录入的真实事项与起止日期区间，结合建除十二神、黄黑道与冲煞对比备选日期，严格将目标日期作为择日候选，绝不当作出生时间，亦不默认签约或静默截断。"
          : buildDefaultSkillReason(id, "date_selection"),
      statusFor: () => "needs_input",
    });
  }

  // ===========================================================================
  // 6. 居所 / 办公空间环境（玄空飞星；严禁无择日需求时强配传统择日）
  // ===========================================================================
  if (clarified.track === "environment") {
    const missingEnvExplicit = effectiveMaterials.hasHouseFacingAndPeriod === "no";
    const confirmedEnv = effectiveMaterials.hasHouseFacingAndPeriod === "yes";
    const wantsDateToo = hasExplicitDateSelectionNeed(positiveNorm);
    if (!confirmedEnv) {
      missingMaterials.push(
        "房屋二十四山实测坐向（需实地指南针/罗盘测量，系统绝不默认午向或坐子向午）",
        "建筑落成或大修对应的元运（1–9 运，系统绝不默认九运）"
      );
      honestNotices.push(
        missingEnvExplicit
          ? "当前缺少房屋坐向与落成元运，暂无法准确排定玄空飞星三盘；请先实测坐向与元运后再正式排盘，系统绝不默认九运或午向。"
          : "询问空间风水前须实地测量房屋二十四山坐向与建筑落成元运（1–9 运），排盘页必填且系统绝不默认九运或午向。"
      );
    }
    if (!wantsDateToo) {
      notRecommendedNotes.push(
        "未推荐传统择日（zeri-huangli）：当前未提出明确的搬家/动土/入宅择日需求，系统绝不强配择日或默认签约事项。"
      );
    }
    notRecommendedNotes.push("未推荐个人本命或合盘模块：空间环境布局以房屋坐向与元运为主体，不套用个人六领域。");
    return resolveTrackRecommendations({
      track: "environment",
      defaultPool: wantsDateToo ? config.trackDefaults.environment : ["xuankong-feixing"],
      defaultDecisionMode: missingEnvExplicit ? "missing_materials_fallback" : "recommend",
      defaultRuleId: missingEnvExplicit ? "rule_environment_missing_facing" : "rule_environment_ready",
      defaultHeadline: missingEnvExplicit
        ? "空间布局需先补充实测坐向与元运资料"
        : confirmedEnv
        ? "已为你的空间方位问题匹配「玄空飞星」"
        : "空间风水需先补齐实测坐向与元运后再使用「玄空飞星」",
      reasonFor: (id) =>
        id === "xuankong-feixing"
          ? !confirmedEnv
            ? "玄空飞星专用于居家与办公空间方位分析，须先录入实测房屋二十四山坐向与建筑落成元运（绝不默认九运或午向）。"
            : "结合你提供的实测房屋坐向与落成元运，排定运盘/山盘/向盘与流年飞星，专注空间环境布局。"
          : "仅因你同时明确提出了搬迁/动土/入宅择日需求，才附带择日黄历；进入后须填写真实事项与起止日期。",
      statusFor: (id) => (id === "xuankong-feixing" && !confirmedEnv ? "needs_input" : id === "zeri-huangli" ? "needs_input" : "ready"),
    });
  }

  // ===========================================================================
  // 7. 关系比较 / 双人互动
  // ===========================================================================
  if (clarified.track === "relationship_pair") {
    const noPartnerDate = effectiveMaterials.hasPartnerBirthDate === "no";
    const noPartnerTime = effectiveMaterials.hasPartnerBirthTime === "no";
    const fullPartnerTime =
      effectiveMaterials.hasPartnerBirthDate === "yes" && effectiveMaterials.hasPartnerBirthTime === "yes";

    if (noPartnerDate) {
      missingMaterials.push("对方获授权的出生日期（缺少时无法进行双人合盘）");
      honestNotices.push(
        "你已说明暂缺对方出生资料，因此未推荐宿曜合婚或吠陀双人合盘，改提供无需对方出生信息的即时互动梳理路径。"
      );
      notRecommendedNotes.push("未推荐宿曜合婚与吠陀双人合盘：缺少对方出生日期时不强行编造合盘资料。");
      return resolveTrackRecommendations({
        track: "relationship_pair",
        defaultPool: config.trackDefaults.relationshipPairNoPartnerDataFallback,
        defaultDecisionMode: "missing_materials_fallback",
        defaultRuleId: "rule_relationship_missing_partner_birth",
        defaultHeadline: "缺少对方出生资料，已改荐无需对方生辰的互动梳理方式",
        reasonFor: (id) => buildDefaultSkillReason(id, "relationship_pair"),
        statusFor: () => "partial_fallback",
      });
    }

    if (fullPartnerTime) {
      honestNotices.push("合盘仅对照双方互动契合与磨合差异，不会为双方各生成一份无关的六领域人生报告。");
      notRecommendedNotes.push("未推荐单人本命全盘或择日模块：双人关系议题以双方互动对照为主。");
      return resolveTrackRecommendations({
        track: "relationship_pair",
        defaultPool: config.trackDefaults.relationshipPairFullTime,
        defaultDecisionMode: "recommend",
        defaultRuleId: "rule_relationship_pair_full_time",
        defaultHeadline: "已为你的双人关系问题匹配合盘路径",
        reasonFor: (id) => buildDefaultSkillReason(id, "relationship_pair"),
        statusFor: () => "ready",
      });
    }

    if (noPartnerTime) {
      missingMaterials.push("对方准确出生时刻（吠陀双人合盘需要，宿曜合婚无需精确到分钟）");
      honestNotices.push(
        "已知双方生日但缺少对方精确出生时刻，首选无需精确时刻的「宿曜合婚」，未推荐依赖双方精确时刻的吠陀合盘。"
      );
      notRecommendedNotes.push("未推荐吠陀双人合盘：缺少对方精确出生时刻时，宫位与上升点无法可靠定位。");
    } else if (effectiveMaterials.hasPartnerBirthDate !== "yes") {
      missingMaterials.push("双方获授权的出生日期（若暂缺对方资料，可在上方切换「暂缺对方资料」改用即时问事）");
    }
    honestNotices.push("双人合盘聚焦双方相处差异与协作建议，不会输出无关的个人六领域长报告。");

    const pool = noPartnerTime
      ? config.trackDefaults.relationshipPairDateOnly
      : config.trackDefaults.relationshipPairDefault;

    return resolveTrackRecommendations({
      track: "relationship_pair",
      defaultPool: pool,
      defaultDecisionMode: "recommend",
      defaultRuleId: noPartnerTime ? "rule_relationship_pair_date_only" : "rule_relationship_pair_default",
      defaultHeadline: "已为你的双人相处问题匹配关系对照路径",
      reasonFor: (id) => buildDefaultSkillReason(id, "relationship_pair"),
      statusFor: (id) =>
        id === "xiuyao-hehun"
          ? effectiveMaterials.hasPartnerBirthDate === "yes"
            ? "ready"
            : "needs_input"
          : id === "vedic-synastry"
          ? "needs_input"
          : "ready",
    });
  }

  // ===========================================================================
  // 8. 长期个人方向 / 自我梳理
  // ===========================================================================
  if (clarified.track === "long_personal") {
    const noBirthDate = effectiveMaterials.hasBirthDate === "no";
    const noBirthTime = effectiveMaterials.hasExactBirthTime === "no";

    if (noBirthDate) {
      missingMaterials.push("本人公历出生日期与准确出生时刻（暂缺时无法排定本命盘或灵数盘）");
      honestNotices.push(
        "当前连出生日期都不确定，未推荐任何依赖生日的本命排盘；已改荐无需出生信息的当下觉察与事件梳理路径，切勿猜测生日或擅自填入正午。"
      );
      notRecommendedNotes.push("已屏蔽八字、紫微、西占、吠陀、人类图、生命灵数与玛雅历：缺少出生日期时不硬推命盘。");
      return resolveTrackRecommendations({
        track: "long_personal",
        defaultPool: config.trackDefaults.longPersonalNoBirthDateFallback,
        defaultDecisionMode: "missing_materials_fallback",
        defaultRuleId: "rule_long_personal_no_birth_date",
        defaultHeadline: "缺少出生日期，已切换为无需生辰资料的探索路径",
        reasonFor: (id) =>
          id === "tarot"
            ? "完全不依赖出生日期，可通过牌阵先梳理当下所处阶段的核心课题、内在阻碍与行动方向。"
            : buildDefaultSkillReason(id, "long_personal"),
        statusFor: () => "partial_fallback",
      });
    }

    if (noBirthTime) {
      missingMaterials.push("本人准确出生时刻（若无准确出生时间，切勿擅自填入正午）");
      honestNotices.push(
        "你已说明缺少准确出生时间：系统严禁擅自填入正午，已跳过依赖精确时辰的八字、紫微、西占、吠陀与人类图，改推荐仅需公历出生日期的离线路径。"
      );
      notRecommendedNotes.push("未推荐八字/紫微/西洋占星/吠陀本命/人类图：缺少准确出生时刻会导致时柱、命宫与上升点失准。");
      return resolveTrackRecommendations({
        track: "long_personal",
        defaultPool: config.trackDefaults.longPersonalNoBirthTimeFallback,
        defaultDecisionMode: "missing_materials_fallback",
        defaultRuleId: "rule_long_personal_no_birth_time",
        defaultHeadline: "缺少准确出生时间，已切换为不依赖时刻的替代路径（不擅自填正午）",
        reasonFor: (id) => buildDefaultSkillReason(id, "long_personal"),
        statusFor: () => "partial_fallback",
      });
    }

    // S3.1 铁律：偏好加分严格只看剥离否定片段后的 positiveNorm，且被排除术数绝不可触发偏好加分！
    const isWesternPref =
      !excludedSet.has("western-astro") &&
      /心理|星盘|内在能量|西占|星座|原型/.test(positiveNorm);
    const isStylePref =
      !excludedSet.has("human-design") &&
      (clarified.goal?.code === "self_style" || /精力管理|决策风格|人类图|内在权威/.test(positiveNorm));
    const isCareerTopic = clarified.categoryId === "career" || clarified.goal?.code === "career_long_term";
    const isLoveTopic = clarified.categoryId === "love" || clarified.goal?.code === "love_single";

    const pool = isStylePref
      ? config.trackDefaults.longPersonalStylePref
      : isWesternPref
      ? config.trackDefaults.longPersonalWesternPref
      : isCareerTopic
      ? config.trackDefaults.longPersonalCareerFocus
      : isLoveTopic
      ? config.trackDefaults.longPersonalLoveFocus
      : config.trackDefaults.longPersonalWithTime;

    if (effectiveMaterials.hasExactBirthTime !== "yes") {
      missingMaterials.push(
        "本人公历出生日期、准确出生时刻与出生地点（若无准确时间，请勿擅自填入正午，可在上方切换「无准确时辰」）"
      );
    }
    honestNotices.push(
      "长期走势仅在盘面具备有效连续运限区间时展开，若缺少准确出生时间切勿擅自填入正午。"
    );
    notRecommendedNotes.push(
      "未推荐单次占卜（六爻/梅花）或择日：你的问题偏向个人长期特质或多年方向，优先使用具备长期结构与运限体系的本命盘。"
    );

    return resolveTrackRecommendations({
      track: "long_personal",
      defaultPool: pool,
      defaultDecisionMode: "recommend",
      defaultRuleId: isStylePref
        ? "rule_long_personal_style"
        : isWesternPref
        ? "rule_long_personal_western"
        : isCareerTopic
        ? "rule_long_personal_career"
        : isLoveTopic
        ? "rule_long_personal_love"
        : "rule_long_personal_default",
      defaultHeadline: isCareerTopic
        ? "已为你的长期职业方向匹配本命与运限路径"
        : "已为你的长期自我梳理匹配个人本命路径",
      reasonFor: (id) => {
        if (id === "bazi" && isCareerTopic) {
          return "以四柱干支、月令格局与有效连续大运流年梳理长期职业赛道与阶段节奏，契合未来几年的事业规划。";
        }
        return buildDefaultSkillReason(id, "long_personal");
      },
      statusFor: (id) =>
        BIRTH_DATE_ONLY_SKILLS.has(id)
          ? effectiveMaterials.hasBirthDate === "yes"
            ? "ready"
            : "needs_input"
          : effectiveMaterials.hasExactBirthTime === "yes"
          ? "ready"
          : "needs_input",
    });
  }

  // ===========================================================================
  // 9. 近期问事 / 单一具体事件（严格基于剥离否定后的 positiveNorm 分池）
  // ===========================================================================
  const goalCode = clarified.goal?.code;
  const isInterview = goalCode === "career_interview" || /面试|复试|终面|笔试/.test(positiveNorm);
  const isCompareOrStrategy =
    goalCode === "career_compare" ||
    goalCode === "immediate_choice" ||
    /二选一|两份工作|两个\s*offer|签约|谈判|博弈|策略/.test(positiveNorm);
  const isEmotionalWave =
    goalCode === "love_repair" ||
    (clarified.categoryId === "love" && /吵架|冷战|情绪|复合|挽回|缓和/.test(positiveNorm));

  const pool = isInterview
    ? config.trackDefaults.shortEventInterview
    : isEmotionalWave
    ? config.trackDefaults.shortEventEmotionalWave
    : isCompareOrStrategy
    ? config.trackDefaults.shortEventCompareOrStrategy
    : config.trackDefaults.shortEventGeneral;

  honestNotices.push(
    "当前聚焦单一近期事件，无需出生时间；生成提示词时会自动屏蔽无关的人生六领域与多年大运流年。"
  );
  notRecommendedNotes.push(
    "未推荐八字/紫微/双人合盘/择日：单一短期事件重在当下变数、应期与准备动作，无需套用长期本命大运。"
  );

  return resolveTrackRecommendations({
    track: "short_event",
    defaultPool: pool,
    defaultDecisionMode: "recommend",
    defaultRuleId: isInterview
      ? "rule_short_event_interview"
      : isEmotionalWave
      ? "rule_short_event_emotional_wave"
      : isCompareOrStrategy
      ? "rule_short_event_strategy"
      : "rule_short_event_general",
    defaultHeadline: isInterview
      ? "已为你的近期面试问事匹配即时起卦路径"
      : "已为你的单一近期事件匹配即时问事路径",
    reasonFor: (id) => {
      if (id === "liuyao-divination" && isInterview) {
        return "传统问事方式聚焦单一事件（如本次面试反馈与准备），直接使用当次起卦资料，无需生辰且不发散无关长周期。";
      }
      if (id === "tarot" && isEmotionalWave) {
        return "78 张离线塔罗牌阵擅长梳理当下情绪动因、沟通卡点与行动提示，适合处理眼前关系波动。";
      }
      return buildDefaultSkillReason(id, "short_event");
    },
    statusFor: () => "ready",
  });
}
