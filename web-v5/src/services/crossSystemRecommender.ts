import { SKILL_CATALOG } from "../registry/skillRegistry";
import { getSkillDisplayName, normalizeTextForMatching } from "../registry/moduleAliasesV5";
import {
  ADAPTED_RECOMMENDATION_MODULE_IDS,
  getModuleV5Meta,
  UNADAPTED_RECOMMENDATION_MODULE_IDS,
} from "../registry/moduleMetadataV5";
import {
  checkSkillMaterialCompatibility,
  hasExplicitDateSelectionNeed,
  recommendModulesOffline,
  type RecommendationResult,
} from "./moduleRecommender";
import { parsePolarityAndModuleConstraints } from "./moduleConstraintParser";
import { SKILL_CAPABILITY_WHITELIST } from "./promptEnhancements";
import type {
  ClarifiedQuestionResult,
  CrossSystemSlotRoleId,
  CrossSystemSlotSpec,
  CrossSystemTimeScale,
  SmartCrossScenarioType,
  SmartCrossSystemPlan,
  UserMaterialChecklist,
} from "../types";

export type CrossSystemBlockedReason =
  | "out_of_scope"
  | "classic_study"
  | "visual_request"
  | "ambiguous"
  | "conflict"
  | "exclusive_single_module"
  | "missing_materials_no_pair"
  | "insufficient_candidates";

export interface SmartCrossSystemRecommendation {
  eligible: boolean;
  optionalNotice: string;
  blockedReason?: CrossSystemBlockedReason;
  blockedMessage?: string;
  plan: SmartCrossSystemPlan | null;
  honestNotices: string[];
  missingMaterials: string[];
  excludedSkillIds: string[];
  effectiveMaterials: UserMaterialChecklist;
}

export interface RecommendCrossSystemInput {
  clarified?: ClarifiedQuestionResult;
  recommendation?: RecommendationResult;
  originalQuestion?: string;
  materialOverrides?: UserMaterialChecklist | null;
}

/** 全部 19 个已适配自动推荐的模块均支持在 V5-S5 智能合参中离线排盘；22 个未适配模块（含 mingyu/视觉识图/冷门）绝不进入自动合参 */
export const SMART_CROSS_ADAPTED_IDS: ReadonlySet<string> = new Set(
  Array.from(ADAPTED_RECOMMENDATION_MODULE_IDS).filter(
    (id) => !UNADAPTED_RECOMMENDATION_MODULE_IDS.has(id)
  )
);

const LONG_TERM_EXACT_TIME_POOL = [
  "bazi",
  "ziwei",
  "western-astro",
  "vedic-core",
  "vedic-career",
  "human-design",
];
const LONG_TERM_CAREER_EXACT_TIME_POOL = [
  "bazi",
  "ziwei",
  "vedic-career",
  "western-astro",
  "vedic-core",
  "human-design",
];
const LONG_TERM_DATE_ONLY_POOL = ["numerology", "mayan-tzolkin"];
const SHORT_EVENT_CAREER_POOL = [
  "liuyao-divination",
  "qimen-forecast",
  "meihua-yishu",
  "tarot",
  "lenormand",
  "vedic-prashna",
];
const SHORT_EVENT_GENERAL_POOL = [
  "liuyao-divination",
  "meihua-yishu",
  "tarot",
  "qimen-forecast",
  "lenormand",
  "vedic-prashna",
];
const RELATIONSHIP_CORE_FULL_POOL = ["vedic-synastry", "xiuyao-hehun"];
const RELATIONSHIP_CORE_DATE_ONLY_POOL = ["xiuyao-hehun"];
const RELATIONSHIP_IMMEDIATE_POOL = ["tarot", "liuyao-divination", "meihua-yishu", "lenormand"];
const DATE_SELECTION_POOL = ["zeri-huangli"];
const TIMING_STRATEGY_POOL = ["qimen-forecast", "liuyao-divination", "meihua-yishu"];
const ENVIRONMENT_POOL = ["xuankong-feixing"];

const EXACT_TIME_BIRTH_SKILLS = new Set([
  "bazi",
  "ziwei",
  "western-astro",
  "vedic-core",
  "vedic-career",
  "vedic-love",
  "human-design",
  "vedic-synastry",
]);
const DATE_ONLY_BIRTH_SKILLS = new Set(["numerology", "mayan-tzolkin", "xiuyao-hehun"]);
const SHORT_EVENT_SKILLS = new Set([
  "liuyao-divination",
  "meihua-yishu",
  "tarot",
  "qimen-forecast",
  "lenormand",
  "vedic-prashna",
]);

function getSkillName(skillId: string): string {
  return SKILL_CATALOG.find((s) => s.id === skillId)?.name || getSkillDisplayName(skillId);
}

function isSkillEligibleForCross(
  skillId: string,
  excludedSet: ReadonlySet<string>,
  materials: UserMaterialChecklist
): boolean {
  if (excludedSet.has(skillId)) return false;
  if (!SMART_CROSS_ADAPTED_IDS.has(skillId) || UNADAPTED_RECOMMENDATION_MODULE_IDS.has(skillId)) {
    return false;
  }
  const meta = getModuleV5Meta(skillId);
  if (meta.recommendationStatus !== "adapted") return false;
  return checkSkillMaterialCompatibility(skillId, materials).ok;
}

function getSlotTimeScaleInfo(
  skillId: string,
  roleId: CrossSystemSlotRoleId
): {
  timeScale: CrossSystemTimeScale;
  timeScaleLabel: string;
  forbidNatalLifeDomains: boolean;
} {
  const capRule = SKILL_CAPABILITY_WHITELIST[skillId];
  const isNatalBirth = Boolean(capRule?.eligibleForNatalEnhancements);

  if (roleId === "immediate_interview_event" || roleId === "immediate_action" || roleId === "relationship_immediate" || SHORT_EVENT_SKILLS.has(skillId)) {
    return {
      timeScale: "short_event",
      timeScaleLabel: "当次短期单事（几天至数周 · 仅看当次事件与应期）",
      forbidNatalLifeDomains: true,
    };
  }
  if (skillId === "xiuyao-hehun" || skillId === "vedic-synastry" || roleId === "relationship_core") {
    return {
      timeScale: "pair_static",
      timeScaleLabel: "双人互动结构对照（静态合盘 · 不展开个人长程报告）",
      forbidNatalLifeDomains: true,
    };
  }
  if (skillId === "zeri-huangli" || roleId === "date_selection") {
    return {
      timeScale: "date_window",
      timeScaleLabel: "备选日期窗口（仅作择日宜忌对照 · 非出生时间）",
      forbidNatalLifeDomains: true,
    };
  }
  if (skillId === "xuankong-feixing" || roleId === "environment_space") {
    return {
      timeScale: "space_annual",
      timeScaleLabel: "宅运元运与当年飞星（环境空间维度 · 非个人本命）",
      forbidNatalLifeDomains: true,
    };
  }
  if (skillId === "numerology" || skillId === "mayan-tzolkin" || skillId === "human-design" || roleId === "long_term_blueprint") {
    return {
      timeScale: "static_blueprint",
      timeScaleLabel:
        skillId === "human-design"
          ? "静态天赋与决策权威（不含长程流年运限）"
          : "仅凭公历生日的性格与当年主题（不含多年运限）",
      forbidNatalLifeDomains: true,
    };
  }
  if (skillId === "western-astro") {
    return {
      timeScale: "long_multi_year",
      timeScaleLabel: "本命结构与当下行运（不含多年大运数组）",
      forbidNatalLifeDomains: !isNatalBirth,
    };
  }
  if (skillId === "vedic-career" || skillId === "vedic-love") {
    return {
      timeScale: "long_multi_year",
      timeScaleLabel: "单一专题长期结构（仅聚焦所选专题，不泛化全盘）",
      forbidNatalLifeDomains: true,
    };
  }
  return {
    timeScale: "long_multi_year",
    timeScaleLabel: "多年长期本命结构（仅在盘面运限区间完整覆盖时展开前后 5 年）",
    forbidNatalLifeDomains: !isNatalBirth,
  };
}

function getSlotResponsibility(skillId: string, roleId: CrossSystemSlotRoleId): {
  chapterTitle: string;
  responsibility: string;
} {
  switch (roleId) {
    case "long_term_career":
      return {
        chapterTitle: "长期职业方向与阶段节奏",
        responsibility:
          skillId === "bazi"
            ? "以本人四柱格局、十神与有效连续大运评估中长期行业定位、岗位承压边界与阶段起伏（仅依本盘真实数据，不替代眼前面试细节）。"
            : skillId === "ziwei"
            ? "以本人官禄宫/命宫三方四正、四化与有效大限评估长期职业路径与角色适配（仅依本盘真实数据）。"
            : skillId === "vedic-career"
            ? "聚焦恒星黄道第 10 宫与财帛宫，评估长期职业赛道与阶段节奏（专题视角，不泛化无关领域）。"
            : skillId === "western-astro"
            ? "以本命十宫/六宫与行星相位评估长期职业驱动力、工作偏好与心理适配（本盘不含多年大运数组）。"
            : "从个人中长期天赋与职业结构维度梳理方向，仅使用本体系真实盘面依据。",
      };
    case "long_term_blueprint":
      return {
        chapterTitle: "个人职业特质与年度主题（缺准确时刻替代章）",
        responsibility:
          "因缺少本人准确出生时刻（严禁擅自填入正午），仅凭公历出生日期梳理性格优势、短板与当年主题，不排八字/紫微，亦不推演多年运限。",
      };
    case "immediate_interview_event":
      return {
        chapterTitle: "眼前面试与近期变动事件",
        responsibility:
          skillId === "liuyao-divination"
            ? "以当次摇卦世应、用神与实盘卦象聚焦眼前面试反馈、岗位取舍阻力与近期应期，严禁扩写无关人生领域。"
            : skillId === "qimen-forecast"
            ? "以当次奇门九宫八门研判本次换工作/面试中的主客博弈、谈判策略与近期窗口，严禁扩写无关人生领域。"
            : skillId === "meihua-yishu"
            ? "以当次起卦本互变与体用生克直观研判眼前求职/变动顺逆与转折点，严禁扩写无关人生领域。"
            : skillId === "tarot"
            ? "以当次离线牌阵梳理眼前换工作/面试中的心态阻碍、隐藏变量与近期准备动作，严禁扩写无关人生领域。"
            : "仅聚焦眼前面试、岗位比较或近期变动这一具体事件与应期，严禁跨体系借数据或扩写无关长周期。",
      };
    case "long_term_personal":
      return {
        chapterTitle:
          skillId === "bazi"
            ? "东方子平四柱格局视角"
            : skillId === "ziwei"
            ? "紫微十二宫星曜四化视角"
            : skillId === "western-astro"
            ? "西洋回归黄道心理动力视角"
            : skillId === "human-design"
            ? "人类图能量类型与决策权威视角"
            : skillId === "vedic-core"
            ? "印度恒星黄道与大运视角"
            : "个人长期特质对照视角",
        responsibility: `独立按「${getSkillName(skillId)}」本门盘面与各自古籍梳理长期特质与边界，不借用其他体系的盘面数据或引文。`,
      };
    case "immediate_action":
      return {
        chapterTitle:
          skillId === "liuyao-divination"
            ? "六爻纳甲成败与应期视角"
            : skillId === "qimen-forecast"
            ? "奇门九宫主客策略视角"
            : skillId === "meihua-yishu"
            ? "梅花易数体用生克视角"
            : skillId === "tarot"
            ? "塔罗处境与行动准备视角"
            : skillId === "lenormand"
            ? "雷诺曼现实事件脉络视角"
            : "单次事件独立研判视角",
        responsibility: `仅针对当次具体事件独立起盘与解读，明确阻力、应期与行动准备，严禁扩写无关领域或长周期推演。`,
      };
    case "relationship_core":
      return {
        chapterTitle: "双方静态互动关系基准",
        responsibility:
          skillId === "xiuyao-hehun"
            ? "仅依据双方公历/农历出生日期定位本命宿与互动关系，梳理磨合规律与相处边界，不生成双方个人全盘报告。"
            : "依据双方准确出生日期与时刻对照恒星合盘互动相位与星宿，评估契合与摩擦点，不生成双方个人全盘报告。",
      };
    case "relationship_immediate":
      return {
        chapterTitle: "当下关系状态与近期沟通节点",
        responsibility: "不依赖对方出生时刻，聚焦当下争执、冷战或沟通卡点与近期可行应对方式。",
      };
    case "date_selection":
      return {
        chapterTitle: "备选日期通书宜忌比选",
        responsibility: "严格将目标日期作为择日备选（绝不当作出生时间），对照建除十二神、黄黑道与冲煞筛选稳妥窗口。",
      };
    case "timing_strategy":
      return {
        chapterTitle: "行动策略与时机态势辅助",
        responsibility: "从当次时空态势补充策略与风险留意点，不替代或改写通书备选日期数据。",
      };
    case "environment_space":
      return {
        chapterTitle: "空间坐向与流年飞星格局",
        responsibility: "依据实测房屋二十四山坐向与建筑落成元运排定三盘飞星，专注空间环境布局。",
      };
    default:
      return {
        chapterTitle: `${getSkillName(skillId)}独立分章`,
        responsibility: `严格依「${getSkillName(skillId)}」真实盘面与本体系出处独立推演，不跨体系补数据。`,
      };
  }
}

function getMaterialStatusForSkill(
  skillId: string,
  materials: UserMaterialChecklist,
  isPartialFallback: boolean
): CrossSystemSlotSpec["materialStatus"] {
  if (isPartialFallback) return "partial_fallback";
  if (SHORT_EVENT_SKILLS.has(skillId)) return "ready";
  if (skillId === "zeri-huangli") {
    return materials.hasCandidateDates === "yes" ? "ready" : "needs_input";
  }
  if (EXACT_TIME_BIRTH_SKILLS.has(skillId)) {
    if (skillId === "vedic-synastry") {
      return materials.hasBirthDate === "yes" &&
        materials.hasExactBirthTime === "yes" &&
        materials.hasPartnerBirthDate === "yes" &&
        materials.hasPartnerBirthTime === "yes"
        ? "ready"
        : "needs_input";
    }
    return materials.hasBirthDate === "yes" && materials.hasExactBirthTime === "yes"
      ? "ready"
      : "needs_input";
  }
  if (DATE_ONLY_BIRTH_SKILLS.has(skillId)) {
    if (skillId === "xiuyao-hehun") {
      return materials.hasBirthDate === "yes" && materials.hasPartnerBirthDate === "yes"
        ? "ready"
        : "needs_input";
    }
    return materials.hasBirthDate === "yes" ? "ready" : "needs_input";
  }
  if (skillId === "xuankong-feixing") {
    return materials.hasHouseFacingAndPeriod === "yes" ? "ready" : "needs_input";
  }
  return "needs_input";
}

function buildSlotSpec(params: {
  slotId: string;
  roleId: CrossSystemSlotRoleId;
  skillId: string;
  candidatePool: string[];
  excludedSet: ReadonlySet<string>;
  materials: UserMaterialChecklist;
  isPartialFallback?: boolean;
  disallowReplacements?: boolean;
  customChapterTitle?: string;
}): CrossSystemSlotSpec {
  const meta = getModuleV5Meta(params.skillId);
  const ts = getSlotTimeScaleInfo(params.skillId, params.roleId);
  const resp = getSlotResponsibility(params.skillId, params.roleId);
  const replacements = params.disallowReplacements
    ? []
    : Array.from(new Set(params.candidatePool)).filter(
        (cid) => cid !== params.skillId && isSkillEligibleForCross(cid, params.excludedSet, params.materials)
      );

  return {
    slotId: params.slotId,
    roleId: params.roleId,
    chapterTitle: params.customChapterTitle || resp.chapterTitle,
    responsibility: resp.responsibility,
    timeScale: ts.timeScale,
    timeScaleLabel: ts.timeScaleLabel,
    skillId: params.skillId,
    skillName: getSkillName(params.skillId),
    requiredInputs: [...meta.requiredInputs],
    scopeAndLimits: meta.scopeAndLimits,
    materialStatus: getMaterialStatusForSkill(
      params.skillId,
      params.materials,
      Boolean(params.isPartialFallback)
    ),
    replacementSkillIds: replacements,
    forbidNatalLifeDomains: ts.forbidNatalLifeDomains,
  };
}

function orderPoolWithPreferences(
  pool: string[],
  preferredSkillIds: string[],
  excludedSet: ReadonlySet<string>,
  materials: UserMaterialChecklist
): string[] {
  const poolSet = new Set(pool);
  const preferredInPool = preferredSkillIds.filter((id) => poolSet.has(id));
  return Array.from(new Set([...preferredInPool, ...pool])).filter((id) =>
    isSkillEligibleForCross(id, excludedSet, materials)
  );
}

function isJobChangeDualHorizonQuestion(
  clarified: ClarifiedQuestionResult,
  positiveNorm: string
): boolean {
  const negatedTopics = clarified.negatedTopics ?? [];
  const negatedLong = negatedTopics.includes("未来多年/长期大运");
  const negatedShort = negatedTopics.includes("短期/单次事件") || negatedTopics.includes("近期面试/求职");
  if (negatedLong || negatedShort) return false;

  const hasJobChangeCore = /换工作|跳槽|转行|辞职|离职|岗位变动|工作变动|工作瓶颈|工作很不顺|工作不顺|留还是走|该不该换/.test(
    positiveNorm
  );
  const hasInterviewOrImmediate = /面试|复试|终面|offer|两份工作|两个岗位|下周|近期|眼下|现在|最近/.test(
    positiveNorm
  );
  const hasLongCareer = /长期|未来几年|未来\s*[3-9三四五六七八九十]?\s*年|职业方向|职业规划|事业发展|行业|赛道|前景/.test(
    positiveNorm
  );
  const detectedCodes = new Set((clarified.detectedIntents ?? []).map((i) => i.code));
  const hasDetectedDualCareer =
    (detectedCodes.has("career_interview") || detectedCodes.has("career_compare")) &&
    detectedCodes.has("career_long_term");

  if (hasDetectedDualCareer) return true;
  if (hasJobChangeCore && (hasInterviewOrImmediate || hasLongCareer || clarified.categoryId === "career")) {
    return true;
  }
  if (clarified.categoryId === "career" && hasInterviewOrImmediate && hasLongCareer) {
    return true;
  }
  return false;
}

function inferRoleForExclusiveSkill(
  skillId: string,
  isJobChange: boolean,
  hasExactBirthTimeNo: boolean
): CrossSystemSlotRoleId {
  if (SHORT_EVENT_SKILLS.has(skillId)) {
    return isJobChange ? "immediate_interview_event" : "immediate_action";
  }
  if (skillId === "xiuyao-hehun" || skillId === "vedic-synastry") {
    return "relationship_core";
  }
  if (skillId === "zeri-huangli") return "date_selection";
  if (skillId === "xuankong-feixing") return "environment_space";
  if (skillId === "numerology" || skillId === "mayan-tzolkin") {
    return hasExactBirthTimeNo ? "long_term_blueprint" : "long_term_personal";
  }
  return isJobChange ? "long_term_career" : "long_term_personal";
}

/**
 * V5-S5 纯本地离线智能合参组合推荐器（零 LLM 调用）：
 * - 基于 S2 确认问题 + S3/S3.1 规则边界生成「可选」多体系合参方案，绝不强迫合参
 * - 严格遵守拒绝/排除（41 术数别名）、指定优先/仅限、冲突安全优先、22 项未适配拦截、资料不足防填正午
 * - 重点支持「换工作」等双时间尺度议题：长期职业与眼前面试分章、各自盘面与古籍隔离、短期禁入大运六领域
 */
export function recommendCrossSystemOffline(
  input: RecommendCrossSystemInput
): SmartCrossSystemRecommendation {
  const rec =
    input.recommendation ??
    recommendModulesOffline({
      clarified: input.clarified,
      originalQuestion: input.originalQuestion,
      materialOverrides: input.materialOverrides,
    });

  const clarified = rec.clarified;
  const effectiveMaterials = rec.effectiveMaterials;
  const excludedSet = new Set<string>([
    ...rec.excludedSkillIds,
    ...rec.conflicts.map((c) => c.skillId),
  ]);
  const excludedSkillIds = Array.from(excludedSet);
  const optionalNotice =
    "合参为可选增强路径，你可以直接使用上方单一术数，也可以按需取消或替换合参中的任一体系，系统绝不强迫合参。";

  const fallbackParse =
    clarified.positiveText === undefined
      ? parsePolarityAndModuleConstraints(clarified.confirmedQuestion || clarified.originalQuestion)
      : null;
  const positiveText = clarified.positiveText ?? fallbackParse?.positiveText ?? "";
  const positiveNorm = normalizeTextForMatching(positiveText);

  const honestNotices: string[] = [];
  const missingMaterials: string[] = [...rec.missingMaterials];

  const makeBlocked = (
    blockedReason: CrossSystemBlockedReason,
    blockedMessage: string,
    extraNotices: string[] = []
  ): SmartCrossSystemRecommendation => ({
    eligible: false,
    optionalNotice,
    blockedReason,
    blockedMessage,
    plan: null,
    honestNotices: [...honestNotices, ...extraNotices],
    missingMaterials: Array.from(new Set(missingMaterials)),
    excludedSkillIds,
    effectiveMaterials,
  });

  // 1. 严格守住安全红线与非排盘场景
  if (rec.decisionMode === "out_of_scope" || clarified.track === "out_of_scope") {
    return makeBlocked(
      "out_of_scope",
      "当前问题涉及现实医疗、法律、高风险金融或人身安全，不适用任何术数推演或合参。"
    );
  }
  if (rec.decisionMode === "direct_classics" || clarified.track === "classic_study") {
    return makeBlocked(
      "classic_study",
      "研读古籍原文无需起盘或合参，请直接前往古籍藏书阁检索。"
    );
  }
  if (clarified.track === "visual_request") {
    return makeBlocked(
      "visual_request",
      "图像看相与星盘识图未纳入离线自动推荐或智能合参，需自配视觉 API Key 后在探索页手动选用。"
    );
  }
  if (rec.conflicts.length > 0 || rec.matchedRuleId === "rule_module_constraint_conflict") {
    return makeBlocked(
      "conflict",
      "检测到互斥的术数排除与指定条件，已按排除优先暂缓合参推荐；请修改问题消除冲突或手动选用。"
    );
  }
  const jobChangeDual = isJobChangeDualHorizonQuestion(clarified, positiveNorm);
  const detectedIntentCodes = new Set((clarified.detectedIntents ?? []).map((d) => d.code));
  const envWithExplicitDateDual =
    (clarified.track === "environment" || detectedIntentCodes.has("environment_fengshui")) &&
    (detectedIntentCodes.has("date_occasion") || hasExplicitDateSelectionNeed(positiveNorm));

  if (!jobChangeDual && !envWithExplicitDateDual && rec.matchedRuleId === "rule_ambiguous_need_clarification") {
    return makeBlocked(
      "ambiguous",
      "当前问题焦点尚不明确，暂不推荐多盘合参；可先补充具体事项或前往探索页手动挑选。"
    );
  }
  if (rec.constraintSummary.allCandidatesExcluded) {
    return makeBlocked(
      "insufficient_candidates",
      "当前路径下可用已适配术数已全部被排除，系统不会无视排除条件或拿未适配模块顶替。"
    );
  }

  // 2. 尊重「仅限/只看」指定约束（绝不强迫追加未指定的体系！）
  if (rec.constraintSummary.exclusiveMode) {
    const validOnly = Array.from(new Set(rec.onlySkillIds)).filter((id) =>
      isSkillEligibleForCross(id, excludedSet, effectiveMaterials)
    );
    if (validOnly.length <= 1) {
      return makeBlocked(
        "exclusive_single_module",
        validOnly.length === 1
          ? `已尊重你「仅限查看 ${getSkillName(validOnly[0])}」的要求，不强迫追加其他术数组成合参；如需多体系对照可修改问题取消「仅限」或进入手动合参工作台。`
          : "你仅限指定的术数当前不满足适配或资料条件，已暂缓自动合参（绝不绕过限制或补造资料）。"
      );
    }

    const slots: CrossSystemSlotSpec[] = validOnly.slice(0, 4).map((sid, idx) => {
      const roleId = inferRoleForExclusiveSkill(
        sid,
        jobChangeDual,
        effectiveMaterials.hasExactBirthTime === "no"
      );
      return buildSlotSpec({
        slotId: `slot_only_${idx + 1}_${sid}`,
        roleId,
        skillId: sid,
        candidatePool: validOnly,
        excludedSet,
        materials: effectiveMaterials,
        disallowReplacements: true,
      });
    });

    honestNotices.push(
      `已按你的「仅限指定」要求仅组合 ${slots.map((s) => s.skillName).join(" + ")}，不附带其他未指定体系。`,
      "各体系分章独立列盘面证据与各自古籍，严禁跨体系补数据；末尾共识与分歧整理为可选，不强造统一结论。"
    );

    return {
      eligible: true,
      optionalNotice,
      plan: {
        id: `s5_plan_only_${validOnly.join("_")}`,
        scenarioType: jobChangeDual ? "job_change_dual_horizon" : "exclusive_multi_skill",
        title: jobChangeDual
          ? "换工作指定合参（长期职业与眼前事项分章）"
          : `仅限指定合参（${slots.map((s) => s.skillName).join(" + ")}）`,
        summary: "严格仅使用你指定的已适配术数分章推演，各自列出真实盘面证据与本体系出处。",
        slots,
        defaultCrossMode: "independent_then_compare",
        honestNotices,
        missingMaterials: Array.from(new Set(missingMaterials)),
        excludedSkillIds,
        effectiveMaterials,
        exclusiveMode: true,
        confirmedQuestion: clarified.confirmedQuestion,
        originalQuestion: clarified.originalQuestion,
      },
      honestNotices,
      missingMaterials: Array.from(new Set(missingMaterials)),
      excludedSkillIds,
      effectiveMaterials,
    };
  }

  // 3. 重点场景：换工作（长期职业与眼前面试/变动双时间尺度分章）
  if (jobChangeDual) {
    const noBirthDate = effectiveMaterials.hasBirthDate === "no";
    const noExactBirthTime = effectiveMaterials.hasExactBirthTime === "no";

    const shortCandidates = orderPoolWithPreferences(
      SHORT_EVENT_CAREER_POOL,
      rec.preferredSkillIds,
      excludedSet,
      effectiveMaterials
    );

    if (noBirthDate) {
      // 缺少本人出生日期：严禁编造生辰或加入任何本命盘！诚实告知并仅在有 2 个以上非生辰短事候选时提供眼前双视角
      missingMaterials.push(
        "本人公历出生日期与准确出生时刻（缺生日无法建立长期本命职业分章，严禁猜测生日或擅自填入正午）"
      );
      honestNotices.push(
        "检测到你缺少本人出生日期，已跳过八字、紫微、西占、吠陀、人类图与灵数等生辰类体系，未强行构建长期本命分章。"
      );
      if (shortCandidates.length < 2) {
        return makeBlocked(
          "missing_materials_no_pair",
          "缺少本人出生日期且可用即时问事候选不足 2 项，暂不推荐合参；建议先用单一即时问事术数查看眼前面试，或补充生日后再合参。"
        );
      }
      const s1 = shortCandidates[0];
      const s2 = shortCandidates[1];
      const slots: CrossSystemSlotSpec[] = [
        buildSlotSpec({
          slotId: "slot_job_short_primary",
          roleId: "immediate_interview_event",
          skillId: s1,
          candidatePool: shortCandidates,
          excludedSet,
          materials: effectiveMaterials,
          customChapterTitle: "眼前面试与岗位取舍（主视角）",
        }),
        buildSlotSpec({
          slotId: "slot_job_short_secondary",
          roleId: "immediate_action",
          skillId: s2,
          candidatePool: shortCandidates,
          excludedSet,
          materials: effectiveMaterials,
          customChapterTitle: "近期行动阻力与策略补充（辅视角）",
        }),
      ];
      honestNotices.push(
        "本组合全部聚焦眼前换工作/面试具体事件，不混入任何本命长期大运或六领域；末尾共识与分歧整理可自由开关。"
      );
      return {
        eligible: true,
        optionalNotice,
        plan: {
          id: `s5_job_nobirth_${s1}_${s2}`,
          scenarioType: "short_event_cross",
          title: "换工作眼前事项双视角合参（缺生日已跳过长期本命盘）",
          summary: "不依赖出生日期，分两章从不同即时问事体系独立梳理眼前面试、阻力与准备动作。",
          slots,
          defaultCrossMode: "independent_then_compare",
          honestNotices,
          missingMaterials: Array.from(new Set(missingMaterials)),
          excludedSkillIds,
          exclusiveMode: false,
          confirmedQuestion: clarified.confirmedQuestion,
          originalQuestion: clarified.originalQuestion,
        },
        honestNotices,
        missingMaterials: Array.from(new Set(missingMaterials)),
        excludedSkillIds,
        effectiveMaterials,
      };
    }

    const longPool = noExactBirthTime
      ? LONG_TERM_DATE_ONLY_POOL
      : LONG_TERM_CAREER_EXACT_TIME_POOL;
    const longCandidates = orderPoolWithPreferences(
      longPool,
      rec.preferredSkillIds,
      excludedSet,
      effectiveMaterials
    );

    if (noExactBirthTime) {
      missingMaterials.push("本人准确出生时刻（严禁擅自填入正午，已避开八字/紫微/西占/吠陀/人类图）");
      honestNotices.push(
        "缺少准确出生时刻：长期职业分章已自动避开依赖时辰的八字、紫微等体系，改用仅需公历出生日期的性格与当年主题替代（不含多年运限）。"
      );
    } else if (effectiveMaterials.hasExactBirthTime !== "yes") {
      missingMaterials.push(
        "本人准确出生日期、出生时刻与地点（仅用于长期职业分章；若无准确时刻，切勿擅自填入正午，可先切换上方「无准确时辰」或取消该分章）"
      );
    }

    if (longCandidates.length === 0 || shortCandidates.length === 0) {
      return makeBlocked(
        "insufficient_candidates",
        longCandidates.length === 0
          ? "长期职业分章下可用已适配术数已被全部排除或资料不足，暂不强凑双时间尺度合参；可直接使用上方单术数或手动勾选。"
          : "眼前面试分章下可用已适配即时术数已被全部排除，暂不强凑双时间尺度合参；可直接使用上方单术数或手动勾选。"
      );
    }

    const longId = longCandidates[0];
    const shortId = shortCandidates[0];
    const slots: CrossSystemSlotSpec[] = [
      buildSlotSpec({
        slotId: "slot_career_long",
        roleId: noExactBirthTime ? "long_term_blueprint" : "long_term_career",
        skillId: longId,
        candidatePool: longCandidates,
        excludedSet,
        materials: effectiveMaterials,
        isPartialFallback: noExactBirthTime,
      }),
      buildSlotSpec({
        slotId: "slot_career_immediate",
        roleId: "immediate_interview_event",
        skillId: shortId,
        candidatePool: shortCandidates,
        excludedSet,
        materials: effectiveMaterials,
      }),
    ];

    honestNotices.push(
      "换工作分章隔离：第 1 章专看长期职业结构与阶段节奏，第 2 章专看眼前面试与近期变动，两章严格隔离盘面与古籍，禁止跨体系补数据，亦禁止在眼前面试分章混入无关长周期。",
      "末尾可选整理共识与分歧：仅呈现各自前提与现实核验条件，绝不强行捏造确定结论；两体系一致亦不代表概率更高。"
    );

    return {
      eligible: true,
      optionalNotice,
      plan: {
        id: `s5_job_dual_${longId}_${shortId}`,
        scenarioType: "job_change_dual_horizon",
        title: "换工作双尺度合参（长期职业 × 眼前面试分章）",
        summary:
          "先把「长期职业赛道与承压边界」和「眼前面试/变动成败与准备」拆成两个独立分章，各列真实盘面证据与各自古籍，再按需对照共识与分歧。",
        slots,
        defaultCrossMode: "independent_then_compare",
        honestNotices,
        missingMaterials: Array.from(new Set(missingMaterials)),
        excludedSkillIds,
        effectiveMaterials,
        exclusiveMode: false,
        confirmedQuestion: clarified.confirmedQuestion,
        originalQuestion: clarified.originalQuestion,
      },
      honestNotices,
      missingMaterials: Array.from(new Set(missingMaterials)),
      excludedSkillIds,
      effectiveMaterials,
    };
  }

  // 4. 关系比较 / 双人互动可选合参
  if (clarified.track === "relationship_pair") {
    const noPartnerDate = effectiveMaterials.hasPartnerBirthDate === "no";
    const noPartnerTime = effectiveMaterials.hasPartnerBirthTime === "no";
    const fullPartnerTime =
      effectiveMaterials.hasPartnerBirthDate === "yes" &&
      effectiveMaterials.hasPartnerBirthTime === "yes" &&
      effectiveMaterials.hasBirthDate !== "no" &&
      effectiveMaterials.hasExactBirthTime !== "no";

    const immCandidates = orderPoolWithPreferences(
      RELATIONSHIP_IMMEDIATE_POOL,
      rec.preferredSkillIds,
      excludedSet,
      effectiveMaterials
    );

    if (noPartnerDate) {
      honestNotices.push(
        "缺少对方出生资料：已屏蔽宿曜合婚与吠陀双人合盘，绝不编造对方生日；仅提供无需对方生辰的当下互动双视角（可选）。"
      );
      if (immCandidates.length < 2) {
        return makeBlocked(
          "missing_materials_no_pair",
          "缺少对方出生资料且可用即时问事候选不足 2 项，建议直接使用上方单术数。"
        );
      }
      const slots = [
        buildSlotSpec({
          slotId: "slot_rel_imm_1",
          roleId: "relationship_immediate",
          skillId: immCandidates[0],
          candidatePool: immCandidates,
          excludedSet,
          materials: effectiveMaterials,
          isPartialFallback: true,
          customChapterTitle: "当下关系互动脉络（主视角）",
        }),
        buildSlotSpec({
          slotId: "slot_rel_imm_2",
          roleId: "immediate_action",
          skillId: immCandidates[1],
          candidatePool: immCandidates,
          excludedSet,
          materials: effectiveMaterials,
          isPartialFallback: true,
          customChapterTitle: "近期沟通节点与阻力（辅视角）",
        }),
      ];
      return {
        eligible: true,
        optionalNotice,
        plan: {
          id: `s5_rel_nopartner_${immCandidates[0]}_${immCandidates[1]}`,
          scenarioType: "relationship_cross",
          title: "当下关系双视角梳理（缺对方生辰已跳过双人合盘）",
          summary: "无需对方出生资料，分两章从心理互动与单次事件两个切面梳理沟通摩擦。",
          slots,
          defaultCrossMode: "independent_then_compare",
          honestNotices,
          missingMaterials: Array.from(new Set(missingMaterials)),
          excludedSkillIds,
          exclusiveMode: false,
          confirmedQuestion: clarified.confirmedQuestion,
          originalQuestion: clarified.originalQuestion,
        },
        honestNotices,
        missingMaterials: Array.from(new Set(missingMaterials)),
        excludedSkillIds,
        effectiveMaterials,
      };
    }

    const corePool = fullPartnerTime
      ? RELATIONSHIP_CORE_FULL_POOL
      : noPartnerTime
      ? RELATIONSHIP_CORE_DATE_ONLY_POOL
      : ["xiuyao-hehun", "vedic-synastry"];
    const coreCandidates = orderPoolWithPreferences(
      corePool,
      rec.preferredSkillIds,
      excludedSet,
      effectiveMaterials
    );

    if (coreCandidates.length === 0 || immCandidates.length === 0) {
      return makeBlocked(
        "insufficient_candidates",
        "当前关系合参可用候选不足 2 项（受排除条件或资料边界限制），可直接使用上方单术数或手动勾选。"
      );
    }

    honestNotices.push(
      "合参前需确认对方获授权的档案资料；严禁以本人档案冒充对方。两章均不生成无关的双方个人六领域长报告。"
    );
    const slots = [
      buildSlotSpec({
        slotId: "slot_rel_core",
        roleId: "relationship_core",
        skillId: coreCandidates[0],
        candidatePool: coreCandidates,
        excludedSet,
        materials: effectiveMaterials,
      }),
      buildSlotSpec({
        slotId: "slot_rel_imm",
        roleId: "relationship_immediate",
        skillId: immCandidates[0],
        candidatePool: immCandidates,
        excludedSet,
        materials: effectiveMaterials,
      }),
    ];

    return {
      eligible: true,
      optionalNotice,
      plan: {
        id: `s5_rel_${coreCandidates[0]}_${immCandidates[0]}`,
        scenarioType: "relationship_cross",
        title: "双人关系合参（静态合盘基准 × 当下沟通状态）",
        summary: "第 1 章看双方长期相处基准，第 2 章看当下沟通分歧与近期节点，不混淆两类时间尺度。",
        slots,
        defaultCrossMode: "independent_then_compare",
        honestNotices,
        missingMaterials: Array.from(new Set(missingMaterials)),
        excludedSkillIds,
        effectiveMaterials,
        exclusiveMode: false,
        confirmedQuestion: clarified.confirmedQuestion,
        originalQuestion: clarified.originalQuestion,
      },
      honestNotices,
      missingMaterials: Array.from(new Set(missingMaterials)),
      excludedSkillIds,
      effectiveMaterials,
    };
  }

  // 5. 居所 / 办公空间环境可选合参（须置于纯择日之前，使同时提「坐向元运 + 明确择日」优先进入 environment_date_cross；严格门禁绝不对纯风水强配择日/签约）
  if (clarified.track === "environment" || envWithExplicitDateDual) {
    if (effectiveMaterials.hasHouseFacingAndPeriod !== "yes") {
      return makeBlocked(
        "missing_materials_no_pair",
        "当前缺少实测房屋坐向（二十四山）与建筑落成元运（1–9 运），无法建立空间方位合参；请先实测坐向与元运后再启用，系统绝不默认九运或午向，亦不在无明确择日需求时强配择日。"
      );
    }
    if (!hasExplicitDateSelectionNeed(positiveNorm)) {
      return makeBlocked(
        "insufficient_candidates",
        "当前仅咨询空间风水格局，未提出明确的搬家/动土/入宅择日需求，系统绝不强行搭配「传统择日」或默认签约事项；请直接使用上方单术数「玄空飞星」，并在排盘前核对实测坐向与元运。"
      );
    }
    const envCands = orderPoolWithPreferences(
      ENVIRONMENT_POOL,
      rec.preferredSkillIds,
      excludedSet,
      effectiveMaterials
    );
    const dateCands = orderPoolWithPreferences(
      DATE_SELECTION_POOL,
      rec.preferredSkillIds,
      excludedSet,
      effectiveMaterials
    );
    if (envCands.length === 0 || dateCands.length === 0) {
      return makeBlocked(
        "insufficient_candidates",
        "空间布局与择日合参候选不足 2 项（已尊重你的排除条件），建议直接使用上方单术数。"
      );
    }
    const slots = [
      buildSlotSpec({
        slotId: "slot_env_space",
        roleId: "environment_space",
        skillId: envCands[0],
        candidatePool: envCands,
        excludedSet,
        materials: effectiveMaterials,
      }),
      buildSlotSpec({
        slotId: "slot_env_date",
        roleId: "date_selection",
        skillId: dateCands[0],
        candidatePool: dateCands,
        excludedSet,
        materials: effectiveMaterials,
      }),
    ];
    honestNotices.push(
      "仅因你同时具备实测房屋坐向元运与明确择日需求，才提供可选空间与择日合参；进入工作台后均须录入真实坐向元运、真实事项与起止日期，绝不默认九运午向或签约 30 天。"
    );
    return {
      eligible: true,
      optionalNotice,
      plan: {
        id: `s5_env_${envCands[0]}_${dateCands[0]}`,
        scenarioType: "environment_date_cross",
        title: "空间布局与明确择日合参（玄空飞星 × 传统择日）",
        summary: "第 1 章依实测房屋坐向与落成元运排布飞星，第 2 章依真实事项与起止日期比选吉日，分章独立不混用。",
        slots,
        defaultCrossMode: "independent_then_compare",
        honestNotices,
        missingMaterials: Array.from(new Set(missingMaterials)),
        excludedSkillIds,
        effectiveMaterials,
        exclusiveMode: false,
        confirmedQuestion: clarified.confirmedQuestion,
        originalQuestion: clarified.originalQuestion,
      },
      honestNotices,
      missingMaterials: Array.from(new Set(missingMaterials)),
      excludedSkillIds,
      effectiveMaterials,
    };
  }

  // 6. 日期选择可选合参（择日黄历 + 时机策略）
  if (clarified.track === "date_selection") {
    const dateCands = orderPoolWithPreferences(
      DATE_SELECTION_POOL,
      rec.preferredSkillIds,
      excludedSet,
      effectiveMaterials
    );
    const stratCands = orderPoolWithPreferences(
      TIMING_STRATEGY_POOL,
      rec.preferredSkillIds,
      excludedSet,
      effectiveMaterials
    );
    if (dateCands.length === 0 || stratCands.length === 0) {
      return makeBlocked(
        "insufficient_candidates",
        "日期选择合参候选不足 2 项（已尊重你的排除条件），建议直接使用上方单术数。"
      );
    }
    honestNotices.push(
      "备选日期仅作通书择日比选，绝不当作个人出生时间；两体系分章独立给依据，不跨体系补数据。"
    );
    const slots = [
      buildSlotSpec({
        slotId: "slot_date_core",
        roleId: "date_selection",
        skillId: dateCands[0],
        candidatePool: dateCands,
        excludedSet,
        materials: effectiveMaterials,
      }),
      buildSlotSpec({
        slotId: "slot_date_strategy",
        roleId: "timing_strategy",
        skillId: stratCands[0],
        candidatePool: stratCands,
        excludedSet,
        materials: effectiveMaterials,
      }),
    ];
    return {
      eligible: true,
      optionalNotice,
      plan: {
        id: `s5_date_${dateCands[0]}_${stratCands[0]}`,
        scenarioType: "date_strategy_cross",
        title: "择日与时机策略合参（备选日期宜忌 × 行动态势）",
        summary: "先由通书择日筛选备选吉日，再由策略盘补充落地细节，互不篡改日期与数据。",
        slots,
        defaultCrossMode: "independent_then_compare",
        honestNotices,
        missingMaterials: Array.from(new Set(missingMaterials)),
        excludedSkillIds,
        effectiveMaterials,
        exclusiveMode: false,
        confirmedQuestion: clarified.confirmedQuestion,
        originalQuestion: clarified.originalQuestion,
      },
      honestNotices,
      missingMaterials: Array.from(new Set(missingMaterials)),
      excludedSkillIds,
      effectiveMaterials,
    };
  }

  // 7. 个人长期方向可选双本命对照
  if (clarified.track === "long_personal") {
    const noBirthDate = effectiveMaterials.hasBirthDate === "no";
    const noExactTime = effectiveMaterials.hasExactBirthTime === "no";

    if (noBirthDate) {
      const nonBirthCands = orderPoolWithPreferences(
        ["tarot", "liuyao-divination", "meihua-yishu", "lenormand"],
        rec.preferredSkillIds,
        excludedSet,
        effectiveMaterials
      );
      if (nonBirthCands.length < 2) {
        return makeBlocked(
          "missing_materials_no_pair",
          "缺少出生日期且非生辰可用候选不足 2 项，建议直接使用上方单术数，切勿猜测生日。"
        );
      }
      honestNotices.push(
        "缺少出生日期：已屏蔽全部生辰本命体系，仅提供无需生日的当下觉察双视角对照（不含多年运限）。"
      );
      const slots = [
        buildSlotSpec({
          slotId: "slot_long_nb_1",
          roleId: "immediate_action",
          skillId: nonBirthCands[0],
          candidatePool: nonBirthCands,
          excludedSet,
          materials: effectiveMaterials,
          isPartialFallback: true,
          customChapterTitle: "当下阶段主题觉察（无生辰视角一）",
        }),
        buildSlotSpec({
          slotId: "slot_long_nb_2",
          roleId: "immediate_action",
          skillId: nonBirthCands[1],
          candidatePool: nonBirthCands,
          excludedSet,
          materials: effectiveMaterials,
          isPartialFallback: true,
          customChapterTitle: "近期行动阻力梳理（无生辰视角二）",
        }),
      ];
      return {
        eligible: true,
        optionalNotice,
        plan: {
          id: `s5_long_nb_${nonBirthCands[0]}_${nonBirthCands[1]}`,
          scenarioType: "short_event_cross",
          title: "当下课题双视角探索（缺生日已跳过本命盘）",
          summary: "不依赖出生日期，分两章从不同非生辰角度梳理当前阶段阻碍与行动方向。",
          slots,
          defaultCrossMode: "independent_then_compare",
          honestNotices,
          missingMaterials: Array.from(new Set(missingMaterials)),
          excludedSkillIds,
          exclusiveMode: false,
          confirmedQuestion: clarified.confirmedQuestion,
          originalQuestion: clarified.originalQuestion,
        },
        honestNotices,
        missingMaterials: Array.from(new Set(missingMaterials)),
        excludedSkillIds,
        effectiveMaterials,
      };
    }

    const basePool = noExactTime
      ? LONG_TERM_DATE_ONLY_POOL
      : clarified.categoryId === "career"
      ? LONG_TERM_CAREER_EXACT_TIME_POOL
      : LONG_TERM_EXACT_TIME_POOL;
    const cands = orderPoolWithPreferences(
      basePool,
      rec.preferredSkillIds,
      excludedSet,
      effectiveMaterials
    );

    if (cands.length < 2) {
      return makeBlocked(
        "insufficient_candidates",
        "当前长期分析路径下可用已适配术数不足 2 项，建议直接使用上方单术数或前往手动工作台。"
      );
    }

    const s1 = cands[0];
    const s2 = cands[1];
    honestNotices.push(
      noExactTime
        ? "缺少准确出生时刻（严禁擅自填入正午），两章均采用仅需公历出生日期的蓝图体系，不推演多年大运。"
        : "双本命体系各自依独立星历/历法排盘并匹配本体系古籍，严禁跨体系补数据或借用大运区间；末尾共识与分歧整理可自由开关。"
    );

    const slots = [
      buildSlotSpec({
        slotId: "slot_long_1",
        roleId: noExactTime ? "long_term_blueprint" : "long_term_personal",
        skillId: s1,
        candidatePool: cands,
        excludedSet,
        materials: effectiveMaterials,
        isPartialFallback: noExactTime,
      }),
      buildSlotSpec({
        slotId: "slot_long_2",
        roleId: noExactTime ? "long_term_blueprint" : "long_term_personal",
        skillId: s2,
        candidatePool: cands,
        excludedSet,
        materials: effectiveMaterials,
        isPartialFallback: noExactTime,
      }),
    ];

    return {
      eligible: true,
      optionalNotice,
      plan: {
        id: `s5_long_${s1}_${s2}`,
        scenarioType: "long_personal_cross",
        title: noExactTime
          ? "仅凭出生日期的双视角自我梳理（不含多年运限）"
          : `个人长期双体系合参（${getSkillName(s1)} × ${getSkillName(s2)}）`,
        summary: "分章独立展示两套体系的真实盘面证据与各自古籍出处，再按需对照共识与分歧。",
        slots,
        defaultCrossMode: "independent_then_compare",
        honestNotices,
        missingMaterials: Array.from(new Set(missingMaterials)),
        excludedSkillIds,
        effectiveMaterials,
        exclusiveMode: false,
        confirmedQuestion: clarified.confirmedQuestion,
        originalQuestion: clarified.originalQuestion,
      },
      honestNotices,
      missingMaterials: Array.from(new Set(missingMaterials)),
      excludedSkillIds,
      effectiveMaterials,
    };
  }

  // 8. 近期单一事件可选双视角合参
  const shortCands = orderPoolWithPreferences(
    SHORT_EVENT_GENERAL_POOL,
    rec.preferredSkillIds,
    excludedSet,
    effectiveMaterials
  );
  if (shortCands.length < 2) {
    return makeBlocked(
      "insufficient_candidates",
      "当前近期事件路径下可用已适配术数不足 2 项（已尊重你的排除条件），建议直接使用上方单术数。"
    );
  }

  const s1 = shortCands[0];
  const s2 = shortCands[1];
  honestNotices.push(
    "本组合聚焦单一近期事件，无需出生资料，两章均严禁扩写无关人生领域或长周期推演；末尾共识与分歧整理可按需关闭。"
  );
  const slots = [
    buildSlotSpec({
      slotId: "slot_short_1",
      roleId: "immediate_action",
      skillId: s1,
      candidatePool: shortCands,
      excludedSet,
      materials: effectiveMaterials,
    }),
    buildSlotSpec({
      slotId: "slot_short_2",
      roleId: "immediate_action",
      skillId: s2,
      candidatePool: shortCands,
      excludedSet,
      materials: effectiveMaterials,
    }),
  ];

  return {
    eligible: true,
    optionalNotice,
    plan: {
      id: `s5_short_${s1}_${s2}`,
      scenarioType: "short_event_cross",
      title: `近期事件双视角合参（${getSkillName(s1)} × ${getSkillName(s2)}）`,
      summary: "分两章从不同即时问事体系独立列出当次盘面依据与应期提示，再按需比较同向与分歧。",
      slots,
      defaultCrossMode: "independent_then_compare",
      honestNotices,
      missingMaterials: Array.from(new Set(missingMaterials)),
      excludedSkillIds,
      exclusiveMode: false,
      confirmedQuestion: clarified.confirmedQuestion,
      originalQuestion: clarified.originalQuestion,
    },
    honestNotices,
    missingMaterials: Array.from(new Set(missingMaterials)),
    excludedSkillIds,
    effectiveMaterials,
  };
}

/**
 * 替换合参方案中某一槽位的术数（严格校验非排除、已适配、资料兼容且不与其他槽位重复）
 */
export function replaceCrossSystemSlot(
  plan: SmartCrossSystemPlan,
  slotId: string,
  nextSkillId: string,
  opts: {
    excludedSkillIds?: string[];
    effectiveMaterials?: UserMaterialChecklist;
  } = {}
): SmartCrossSystemPlan {
  if (plan.exclusiveMode) return plan;
  const target = plan.slots.find((s) => s.slotId === slotId);
  if (!target) return plan;
  if (target.skillId === nextSkillId) return plan;
  if (plan.slots.some((s) => s.slotId !== slotId && s.skillId === nextSkillId)) return plan;

  const excludedSet = new Set([...plan.excludedSkillIds, ...(opts.excludedSkillIds ?? [])]);
  const materials = opts.effectiveMaterials ?? {};
  if (!target.replacementSkillIds.includes(nextSkillId)) return plan;
  if (!isSkillEligibleForCross(nextSkillId, excludedSet, materials)) return plan;

  const pool = [target.skillId, ...target.replacementSkillIds];
  const nextSlots = plan.slots.map((slot) => {
    if (slot.slotId !== slotId) return slot;
    return buildSlotSpec({
      slotId: slot.slotId,
      roleId: slot.roleId,
      skillId: nextSkillId,
      candidatePool: pool,
      excludedSet,
      materials,
      isPartialFallback: slot.materialStatus === "partial_fallback",
      customChapterTitle:
        slot.roleId === "long_term_career" ||
        slot.roleId === "immediate_interview_event" ||
        slot.roleId === "long_term_blueprint"
          ? slot.chapterTitle
          : undefined,
    });
  });

  return {
    ...plan,
    slots: nextSlots,
  };
}

/**
 * 取消/移除合参方案中的某一槽位（允许用户降至 1 项转单术数，不强迫合参）
 */
export function removeCrossSystemSlot(
  plan: SmartCrossSystemPlan,
  slotId: string
): SmartCrossSystemPlan {
  const nextSlots = plan.slots.filter((s) => s.slotId !== slotId);
  if (nextSlots.length === plan.slots.length) return plan;
  return {
    ...plan,
    slots: nextSlots,
  };
}
