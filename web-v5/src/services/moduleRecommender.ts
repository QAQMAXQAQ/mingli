import { SKILL_CATALOG } from "../registry/skillRegistry";
import {
  ADAPTED_RECOMMENDATION_MODULE_IDS,
  EVIDENCE_TIER_LABELS,
  getModuleV5Meta,
  UNADAPTED_RECOMMENDATION_MODULE_IDS,
} from "../registry/moduleMetadataV5";
import { buildClarifiedQuestion } from "./questionClarifier";
import type {
  ClarifiedQuestionResult,
  ClarifySlotKey,
  ClarifySlotValue,
  ClarifyTrackType,
  GuideQuestionCategoryId,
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
    shortEventInterview: ["liuyao-divination", "meihua-yishu", "tarot"],
    shortEventCompareOrStrategy: ["liuyao-divination", "qimen-forecast", "tarot"],
    shortEventEmotionalWave: ["tarot", "liuyao-divination", "meihua-yishu"],
    shortEventGeneral: ["liuyao-divination", "meihua-yishu", "lenormand"],
    longPersonalWithTime: ["bazi", "ziwei", "western-astro"],
    longPersonalWesternPref: ["western-astro", "human-design", "bazi"],
    longPersonalStylePref: ["human-design", "bazi", "western-astro"],
    longPersonalCareerFocus: ["bazi", "ziwei", "vedic-career"],
    longPersonalLoveFocus: ["bazi", "ziwei", "vedic-love"],
    longPersonalNoBirthTimeFallback: ["numerology", "mayan-tzolkin", "tarot"],
    longPersonalNoBirthDateFallback: ["tarot", "liuyao-divination", "meihua-yishu"],
    relationshipPairFullTime: ["vedic-synastry", "xiuyao-hehun", "tarot"],
    relationshipPairDateOnly: ["xiuyao-hehun", "liuyao-divination", "tarot"],
    relationshipPairNoPartnerDataFallback: ["tarot", "liuyao-divination", "meihua-yishu"],
    dateSelection: ["zeri-huangli", "qimen-forecast"],
    environment: ["xuankong-feixing", "zeri-huangli"],
  },
};

function getSkillName(skillId: string): string {
  return SKILL_CATALOG.find((s) => s.id === skillId)?.name || skillId;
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
 * V5-S3 纯本地可配置规则推荐引擎（零 LLM 调用，严格拦截未适配模块）
 * - 输出 1 个首选 + 最多 2 个备选 + 透明理由 + 必要资料清单 + 限制说明
 * - 缺资料、模糊问题、古籍研究、视觉需求、不适用问题均诚实处理，绝不硬凑或擅自补造资料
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

  const effectiveMaterials: UserMaterialChecklist = {
    ...(clarified.materials ?? {}),
    ...(input.materialOverrides ?? {}),
  };

  const honestNotices: string[] = [];
  const missingMaterials: string[] = [];
  const notRecommendedNotes: string[] = [];

  if (clarified.negatedTopics && clarified.negatedTopics.length > 0) {
    honestNotices.push(
      `已按你的表述排除：${clarified.negatedTopics.join("、")}，仅按正向意图匹配术数。`
    );
  }
  if (clarified.isMultiIntent) {
    honestNotices.push(
      "检测到多重关注点，已优先围绕你选定的主问题推荐，避免在同一盘内混用不同时间尺度；其余关注点可在完成后分开另起一盘。"
    );
  }
  if (clarified.reEvaluatedFromEdit) {
    honestNotices.push("已根据你手动编辑后的确认问题重新研判路径与所需资料。");
  }

  const baseReturn = {
    track: clarified.track,
    effectiveMaterials,
    confirmedQuestion: clarified.confirmedQuestion,
    originalQuestion: clarified.originalQuestion,
    clarified,
  };

  // 1. 不适用术数推演（医疗 / 法律 / 必涨股票彩票 / 危机安全）
  if (clarified.track === "out_of_scope") {
    const oos = buildOutOfScopeMessage(clarified.outOfScopeReason ?? null);
    return {
      ...baseReturn,
      decisionMode: "out_of_scope",
      matchedRuleId: `rule_out_of_scope_${clarified.outOfScopeReason || "general"}`,
      headline: oos.headline,
      primary: null,
      alternatives: [],
      missingMaterials: [],
      honestNotices: [...honestNotices, ...oos.notices],
      notRecommendedNotes: ["未自动推荐任何占卜或排盘模块：重大现实与专业问题应优先依据客观事实与专业意见处理。"],
    };
  }

  // 2. 研究一段古籍原文 -> 直接进入古籍检索，绝不强迫提供个人资料或起盘
  if (clarified.track === "classic_study") {
    return {
      ...baseReturn,
      decisionMode: "direct_classics",
      matchedRuleId: "rule_direct_classics_library",
      headline: "建议直接进入「古籍藏书阁」检索原典，无需个人资料或起盘",
      primary: null,
      alternatives: [],
      directToolAction: {
        kind: "classics_library",
        label: "直接打开古籍藏书阁",
        reason: "本地已收录 21 部公版古籍全本与原典精解，可直接按书名、篇目与关键词检索，不强迫填写生辰资料或起卦。",
        queryHint: clarified.confirmedQuestion,
      },
      missingMaterials: [],
      honestNotices: [
        ...honestNotices,
        "研究古籍原文不需要填写个人出生资料或起盘，点击下方按钮即可直接进入本地古籍检索。",
      ],
      notRecommendedNotes: ["未推荐个人排盘或占卜模块：你的目标是典籍研读，而非个人推演或事件占卜。"],
    };
  }

  // 3. 图像看相 / 星盘截图识图 -> 未适配离线自动推荐，诚实说明需自配视觉 Key 并引导探索页
  if (clarified.track === "visual_request") {
    return {
      ...baseReturn,
      decisionMode: "ambiguous_manual",
      matchedRuleId: "rule_unadapted_visual_request",
      headline: "图像看相与星盘识图未纳入离线自动推荐（需用户自配视觉 API Key）",
      primary: null,
      alternatives: [],
      missingMaterials: ["清晰照片或外部星盘截图", "用户自配支持视觉能力的模型 API Key（离线模式不可自动识图）"],
      honestNotices: [
        ...honestNotices,
        "看相（tenpai-kanxiang）与吠陀星盘识图（vedic-reader）依赖外部视觉模型，属于未适配自动推荐模块；如需使用，请在配置个人视觉 Key 后前往探索页手动进入。",
      ],
      notRecommendedNotes: ["已按 S3 边界屏蔽视觉识图类未适配模块的自动推荐，避免在无 Key 离线环境下误导用户。"],
    };
  }

  // 4. 模糊不清 / 全部不确定跳过 -> 诚实展示所缺信息与可选方向，不强推单一命理
  if (isTooVagueToAutoRecommend(clarified)) {
    return {
      ...baseReturn,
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
        "未默认推荐八字/紫微/合盘/择日：这些体系依赖明确出生资料或目标日期，当前缺少前提条件。",
      ],
    };
  }

  const buildCardsFromPool = (
    poolIds: string[],
    reasonFor: (id: string, role: "primary" | "alternative") => string,
    statusFor: (id: string) => RecommendedModuleCard["materialMatchStatus"]
  ): { primary: RecommendedModuleCard | null; alternatives: RecommendedModuleCard[] } => {
    const cards: RecommendedModuleCard[] = [];
    for (const id of poolIds) {
      if (cards.length >= 1 + config.maxAlternatives) break;
      const role = cards.length === 0 ? "primary" : "alternative";
      const card = buildModuleCard(id, role, reasonFor(id, role), statusFor(id), config);
      if (card) cards.push(card);
    }
    return {
      primary: cards[0] ?? null,
      alternatives: cards.slice(1, 1 + config.maxAlternatives),
    };
  };

  // 5. 日期选择（开业/签约/搬家/仪式）
  if (clarified.track === "date_selection") {
    const { primary, alternatives } = buildCardsFromPool(
      config.trackDefaults.dateSelection,
      (id) =>
        id === "zeri-huangli"
          ? "针对开业、签约、搬迁或仪式日期对比，结合建除十二神、黄黑道与冲煞扫描未来 30 天备选日期，严格将目标日期作为择日候选，绝不当作出生时间。"
          : "若在挑好备选日期之外还想结合当日具体时辰与方位谋划，可作为策略型备选参照。",
      () => "ready"
    );
    honestNotices.push("目标备选日期仅用于择日宜忌对照，不会被当作个人出生时间。");
    notRecommendedNotes.push("未推荐八字/紫微/塔罗：日期比选优先使用通书择日规则，不混淆为个人本命或随机抽牌。");
    return {
      ...baseReturn,
      decisionMode: "recommend",
      matchedRuleId: "rule_date_selection",
      headline: "已为你的日期比较需求匹配「择日黄历」路径",
      primary,
      alternatives,
      missingMaterials,
      honestNotices,
      notRecommendedNotes,
    };
  }

  // 6. 居所 / 办公空间环境（玄空飞星）
  if (clarified.track === "environment") {
    const missingEnv = effectiveMaterials.hasHouseFacingAndPeriod === "no";
    if (missingEnv) {
      missingMaterials.push("房屋二十四山坐向（需实地指南针/罗盘测量）", "建筑落成或大修对应的元运（1–9 运）");
      honestNotices.push("当前缺少房屋坐向与落成元运，暂无法准确排定玄空飞星三盘；请先实测坐向与元运后再正式排盘。");
    }
    const { primary, alternatives } = buildCardsFromPool(
      config.trackDefaults.environment,
      (id) =>
        id === "xuankong-feixing"
          ? missingEnv
            ? "玄空飞星专用于居家与办公空间方位分析，但需先补齐房屋二十四山坐向与建筑落成元运方能准确起盘。"
            : "结合你提供的房屋坐向与落成元运，排定运盘/山盘/向盘与流年飞星，专注空间环境布局。"
          : "若准备安排搬迁、动土或调整入驻日期，可先用择日黄历核对当日宜忌。",
      (id) => (id === "xuankong-feixing" && missingEnv ? "needs_input" : "ready")
    );
    notRecommendedNotes.push("未推荐个人本命或合盘模块：空间环境布局以房屋坐向与元运为主体，不套用个人六领域。");
    return {
      ...baseReturn,
      decisionMode: missingEnv ? "missing_materials_fallback" : "recommend",
      matchedRuleId: missingEnv ? "rule_environment_missing_facing" : "rule_environment_ready",
      headline: missingEnv
        ? "空间布局需先补充坐向与元运资料"
        : "已为你的空间方位问题匹配「玄空飞星」",
      primary,
      alternatives,
      missingMaterials,
      honestNotices,
      notRecommendedNotes,
    };
  }

  // 7. 关系比较 / 双人互动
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
      const { primary, alternatives } = buildCardsFromPool(
        config.trackDefaults.relationshipPairNoPartnerDataFallback,
        (id) =>
          id === "tarot"
            ? "无需对方出生资料，通过离线牌阵梳理当下双方互动张力、情绪动因与可行沟通策略。"
            : id === "liuyao-divination"
            ? "聚焦当下这段关系或近期某次沟通事件的进展与阻力，无需对方生日即可起卦。"
            : "通过梅花体用生克快速观察当前沟通态势，作为轻量备选。",
        () => "partial_fallback"
      );
      return {
        ...baseReturn,
        decisionMode: "missing_materials_fallback",
        matchedRuleId: "rule_relationship_missing_partner_birth",
        headline: "缺少对方出生资料，已改荐无需对方生辰的互动梳理方式",
        primary,
        alternatives,
        missingMaterials,
        honestNotices,
        notRecommendedNotes,
      };
    }

    if (fullPartnerTime) {
      honestNotices.push("合盘仅对照双方互动契合与磨合差异，不会为双方各生成一份无关的六领域人生报告。");
      const { primary, alternatives } = buildCardsFromPool(
        config.trackDefaults.relationshipPairFullTime,
        (id) =>
          id === "vedic-synastry"
            ? "你具备双方准确出生日期与时刻，适合用吠陀双人合盘对照月亮星宿与互动相位，深入看双方相处差异。"
            : id === "xiuyao-hehun"
            ? "以《宿曜经》二十七宿速查双方本命宿互动关系（荣亲/友衰/安坏/危成/业胎），直观补充磨合要点。"
            : "若同时关心当下某次沟通节点的心境与做法，可用塔罗作单次情景补充。",
        () => "ready"
      );
      notRecommendedNotes.push("未推荐单人本命全盘或择日模块：双人关系议题以双方互动对照为主。");
      return {
        ...baseReturn,
        decisionMode: "recommend",
        matchedRuleId: "rule_relationship_pair_full_time",
        headline: "已为你的双人关系问题匹配合盘路径",
        primary,
        alternatives,
        missingMaterials,
        honestNotices,
        notRecommendedNotes,
      };
    }

    // 仅有双方生日（无对方精确时刻）或资料尚待确认 -> 首选宿曜合婚（不依赖精确到分钟！）
    if (noPartnerTime) {
      missingMaterials.push("对方准确出生时刻（吠陀双人合盘需要，宿曜合婚无需精确到分钟）");
      honestNotices.push("已知双方生日但缺少对方精确出生时刻，首选无需精确时刻的「宿曜合婚」，未推荐依赖双方精确时刻的吠陀合盘。");
      notRecommendedNotes.push("未推荐吠陀双人合盘：缺少对方精确出生时刻时，宫位与上升点无法可靠定位。");
    } else if (effectiveMaterials.hasPartnerBirthDate !== "yes") {
      missingMaterials.push("双方获授权的出生日期（若暂缺对方资料，可在上方切换「暂缺对方资料」改用即时问事）");
    }
    honestNotices.push("双人合盘聚焦双方相处差异与协作建议，不会输出无关的个人六领域长报告。");

    const pool = noPartnerTime
      ? config.trackDefaults.relationshipPairDateOnly
      : ["xiuyao-hehun", "vedic-synastry", "tarot"];

    const { primary, alternatives } = buildCardsFromPool(
      pool,
      (id) =>
        id === "xiuyao-hehun"
          ? "仅需双方出生日期即可依《宿曜经》定位双方本命宿与互动关系，无需精确到分钟，适合看相处差异与合作磨合。"
          : id === "vedic-synastry"
          ? "若能补充双方准确出生时刻与地点，可进一步对照双人恒星黄道盘与互动相位。"
          : id === "liuyao-divination"
          ? "若更想针对眼前某一次具体协作或沟通事件看进展，可改用六爻单事起卦。"
          : "无需对方生辰，辅助觉察当下沟通卡点与心态节奏。",
      (id) =>
        id === "xiuyao-hehun"
          ? effectiveMaterials.hasPartnerBirthDate === "yes"
            ? "ready"
            : "needs_input"
          : id === "vedic-synastry"
          ? "needs_input"
          : "ready"
    );

    return {
      ...baseReturn,
      decisionMode: "recommend",
      matchedRuleId: noPartnerTime ? "rule_relationship_pair_date_only" : "rule_relationship_pair_default",
      headline: "已为你的双人相处问题匹配关系对照路径",
      primary,
      alternatives,
      missingMaterials,
      honestNotices,
      notRecommendedNotes,
    };
  }

  // 8. 长期个人方向 / 自我梳理
  if (clarified.track === "long_personal") {
    const noBirthDate = effectiveMaterials.hasBirthDate === "no";
    const noBirthTime = effectiveMaterials.hasExactBirthTime === "no";

    if (noBirthDate) {
      missingMaterials.push("本人公历出生日期与准确出生时刻（暂缺时无法排定本命盘或灵数盘）");
      honestNotices.push(
        "当前连出生日期都不确定，未推荐任何依赖生日的本命排盘；已改荐无需出生信息的当下觉察与事件梳理路径，切勿猜测生日或擅自填入正午。"
      );
      notRecommendedNotes.push("已屏蔽八字、紫微、西占、吠陀、人类图、生命灵数与玛雅历：缺少出生日期时不硬推命盘。");
      const { primary, alternatives } = buildCardsFromPool(
        config.trackDefaults.longPersonalNoBirthDateFallback,
        (id) =>
          id === "tarot"
            ? "完全不依赖出生日期，可通过牌阵先梳理当下所处阶段的核心课题、内在阻碍与行动方向。"
            : id === "liuyao-divination"
            ? "可先将宽泛方向拆为一个近期具体决策问题起卦参详，无需生辰资料。"
            : "以当下时间或报数快速起卦，辅助理清眼前抉择。",
        () => "partial_fallback"
      );
      return {
        ...baseReturn,
        decisionMode: "missing_materials_fallback",
        matchedRuleId: "rule_long_personal_no_birth_date",
        headline: "缺少出生日期，已切换为无需生辰资料的探索路径",
        primary,
        alternatives,
        missingMaterials,
        honestNotices,
        notRecommendedNotes,
      };
    }

    if (noBirthTime) {
      missingMaterials.push("本人准确出生时刻（若无准确出生时间，切勿擅自填入正午）");
      honestNotices.push(
        "你已说明缺少准确出生时间：系统严禁擅自填入正午，已跳过依赖精确时辰的八字、紫微、西占、吠陀与人类图，改推荐仅需公历出生日期的离线路径。"
      );
      notRecommendedNotes.push("未推荐八字/紫微/西洋占星/吠陀本命/人类图：缺少准确出生时刻会导致时柱、命宫与上升点失准。");
      const { primary, alternatives } = buildCardsFromPool(
        config.trackDefaults.longPersonalNoBirthTimeFallback,
        (id) =>
          id === "numerology"
            ? "仅需公历出生年月日，无需出生时刻，通过毕达哥拉斯生命灵数与九宫格梳理性格优势、空缺课题与年度主题。"
            : id === "mayan-tzolkin"
            ? "仅需公历出生日期即可换算 260 Kin 星系印记与波符，适合作为不依赖时辰的自我觉察参考。"
            : "无需出生时间，可针对眼下最关心的具体职业或自我议题抽牌梳理现状。",
        () => "partial_fallback"
      );
      return {
        ...baseReturn,
        decisionMode: "missing_materials_fallback",
        matchedRuleId: "rule_long_personal_no_birth_time",
        headline: "缺少准确出生时间，已切换为不依赖时刻的替代路径（不擅自填正午）",
        primary,
        alternatives,
        missingMaterials,
        honestNotices,
        notRecommendedNotes,
      };
    }

    // 具备准确出生时间（或待用户在排盘前确认）
    const qText = clarified.confirmedQuestion;
    const isWesternPref = /心理|星盘|内在能量|西占|星座|原型/.test(qText);
    const isStylePref = clarified.goal?.code === "self_style" || /精力管理|决策风格|人类图|内在权威/.test(qText);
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
      missingMaterials.push("本人公历出生日期、准确出生时刻与出生地点（若无准确时间，请勿擅自填入正午，可在上方切换「无准确时辰」）");
    }
    honestNotices.push(
      "长期走势仅在盘面具备有效连续运限区间时展开，若缺少准确出生时间切勿擅自填入正午。"
    );
    notRecommendedNotes.push(
      "未推荐单次占卜（六爻/梅花）或择日：你的问题偏向个人长期特质或多年方向，优先使用具备长期结构与运限体系的本命盘。"
    );

    const { primary, alternatives } = buildCardsFromPool(
      pool,
      (id) => {
        if (id === "bazi") {
          return isCareerTopic
            ? "以四柱干支、月令格局与有效连续大运流年梳理长期职业赛道与阶段节奏，契合未来几年的事业规划。"
            : "以四柱干支、十神结构与连续大运运限系统分析个人长期特质与阶段变化。";
        }
        if (id === "ziwei") {
          return "以十二宫星曜三方四正、四化与大限结构，从另一套东方本命视角对照性格、事业与阶段重心。";
        }
        if (id === "western-astro") {
          return "以回归黄道行星落座、宫位与相位剖析心理模式、核心动力与长期成长方向。";
        }
        if (id === "human-design") {
          return "通过能量类型、人生策略与内在权威梳理你的决策风格、精力管理与防消耗边界。";
        }
        if (id === "vedic-career") {
          return "聚焦恒星黄道第 10 宫、财帛宫与当前 Vimshottari 大运，专注职业与财富发展专题。";
        }
        if (id === "vedic-love") {
          return "聚焦第 7 宫、金星/木星与 D9 盘，专注单人视角的长期感情节奏与婚恋特质。";
        }
        return "提供恒星黄道本命与 Vimshottari 大运对照，丰富长期个人分析视角。";
      },
      () => (effectiveMaterials.hasExactBirthTime === "yes" ? "ready" : "needs_input")
    );

    return {
      ...baseReturn,
      decisionMode: "recommend",
      matchedRuleId: isStylePref
        ? "rule_long_personal_style"
        : isWesternPref
        ? "rule_long_personal_western"
        : isCareerTopic
        ? "rule_long_personal_career"
        : isLoveTopic
        ? "rule_long_personal_love"
        : "rule_long_personal_default",
      headline: isCareerTopic
        ? "已为你的长期职业方向匹配本命与运限路径"
        : "已为你的长期自我梳理匹配个人本命路径",
      primary,
      alternatives,
      missingMaterials,
      honestNotices,
      notRecommendedNotes,
    };
  }

  // 9. 近期问事 / 单一具体事件（含近期面试、两份 Offer 对比、签约谈判、当下感情波动）
  const qText = clarified.confirmedQuestion;
  const goalCode = clarified.goal?.code;
  const isInterview = goalCode === "career_interview" || /面试|复试|终面|笔试/.test(qText);
  const isCompareOrStrategy =
    goalCode === "career_compare" ||
    goalCode === "immediate_choice" ||
    /二选一|两份工作|两个\s*offer|签约|谈判|博弈|策略/.test(qText);
  const isEmotionalWave =
    goalCode === "love_repair" || (clarified.categoryId === "love" && /吵架|冷战|情绪|复合|挽回|缓和/.test(qText));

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

  const { primary, alternatives } = buildCardsFromPool(
    pool,
    (id) => {
      if (id === "liuyao-divination") {
        return isInterview
          ? "传统问事方式聚焦单一事件（如本次面试反馈与准备），直接使用当次起卦资料，无需生辰且不发散无关长周期。"
          : "传统纳甲六爻专长单一具体事件的成败趋势、阻力来源与近期应期，使用当次起卦资料即可。";
      }
      if (id === "meihua-yishu") {
        return "以时间、报数或文字快速起卦，通过体用生克直观把握眼前事件顺逆与转折点，适合轻量备选。";
      }
      if (id === "tarot") {
        return isEmotionalWave
          ? "78 张离线塔罗牌阵擅长梳理当下情绪动因、沟通卡点与行动提示，适合处理眼前关系波动。"
          : "通过 78 张离线牌阵梳理当下处境、隐藏阻力与可执行的行动准备，直观易读。";
      }
      if (id === "qimen-forecast") {
        return "时家奇门九宫八门擅长研判谈判、合作、博弈与方案取舍中的主客态势与时机策略。";
      }
      if (id === "lenormand") {
        return "36 张古典雷诺曼牌偏重直白现实事件连读，适合看具体方案推进与近期动态。";
      }
      return "印度即时卜卦专用于当次单一提问的成败与短期月亮过境应期。";
    },
    () => "ready"
  );

  return {
    ...baseReturn,
    decisionMode: "recommend",
    matchedRuleId: isInterview
      ? "rule_short_event_interview"
      : isEmotionalWave
      ? "rule_short_event_emotional_wave"
      : isCompareOrStrategy
      ? "rule_short_event_strategy"
      : "rule_short_event_general",
    headline: isInterview
      ? "已为你的近期面试问事匹配即时起卦路径"
      : "已为你的单一近期事件匹配即时问事路径",
    primary,
    alternatives,
    missingMaterials,
    honestNotices,
    notRecommendedNotes,
  };
}
