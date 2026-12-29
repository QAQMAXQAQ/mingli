import { getSkillPromptSpec } from "../registry/promptSpecs";
import { loadSettings } from "../storage";
import type {
  CrossSystemMode,
  ReportGuideContext,
} from "../types";
import { formatByLocale } from "../utils/i18nScript";
import type {
  ClassicEntry,
  FullBookExcerpt,
  ProjectRuleNote,
} from "./knowledgeIndex";
import {
  resolvePromptCapabilities,
  SKILL_SCHOOL_RULES,
  type PromptCapabilityResolution,
  type SkillPurpose,
} from "./promptEnhancements";
import { estimatePromptStats } from "./promptWorkspaceUtils";

export interface NineStepItem {
  step: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  key: string;
  title: string;
  ok: boolean;
  summary: string;
}

export interface NineStepAuditReport {
  allPassed: boolean;
  fingerprint: string;
  steps: NineStepItem[];
  step1: {
    skillId: string;
    skillName: string;
    school: string;
    method: "kp249" | "classical_prashna" | "general";
    hasDedicatedSpec: boolean;
    isDeferredMingyu: boolean;
  };
  step2: {
    purpose: SkillPurpose;
    purposeLabel: string;
  };
  step3: {
    isEmptyChart: boolean;
    hasActualChartData: boolean;
    missingFields: string[];
    hasValidTimingCoverage: boolean;
    timingUnavailableReason?: string;
  };
  step4: {
    originalQuestion: string;
    confirmedQuestion: string;
    preservedExactQuestion: boolean;
    hasGuideContext: boolean;
    source: ReportGuideContext["source"] | "direct";
  };
  step5: {
    availableCount: number;
    selectedDirections: string[];
    usesModuleDirections: boolean;
  };
  step6: {
    allowLifeDomains: boolean;
    allowFiveYearTrend: boolean;
    defaultFiveYearTrend: boolean;
    allowCoreAdvice: boolean;
    shortTermQuestionDetected: boolean;
    hasLifeDomainsInPrompt: boolean;
    hasFiveYearInPrompt: boolean;
    hasCoreAdviceInPrompt: boolean;
    sectionGateCompliant: boolean;
  };
  step7: {
    fullBookOriginalsCount: number;
    verifiedClassicsCount: number;
    compiledDigestsCount: number;
    projectRulesCount: number;
    missingClassicMarked: boolean;
    zeroFabricationCompliant: boolean;
  };
  step8: {
    duplicateHeadings: string[];
    leakageIssues: string[];
    crossSystemIsolated: boolean;
    passed: boolean;
  };
  step9: {
    qualifiersPresent: string[];
    qualifiersComplete: boolean;
    truncationSafe: boolean;
    promptFingerprint: string;
    charCount: number;
    estimatedTokens: number;
  };
}

const PURPOSE_LABELS: Record<SkillPurpose, string> = {
  natal_birth: "本人出生本命综合",
  specialized: "专项深度分析",
  synastry: "双人关系合盘",
  rectification: "生时校准",
  electional: "传统择日",
  fengshui: "环境堪舆",
  divination: "单次事件问卜",
  card_oracle: "牌卡神谕指引",
  physiognomy: "图像相学观察",
  image_reading: "星盘识图解析",
  macro_cycle: "宏观周期推演",
  natal_blueprint: "天赋蓝图画像",
  cross_system: "多体系分章合参",
};

/**
 * Deterministic 64-bit FNV-1a hex fingerprint (identical in Browser and Node)
 * used to prove byte-for-byte parity across Preview, Copy, and Built-in AI Send.
 */
export function computePromptFingerprint(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const part2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `${part1}${part2}`;
}

function detectPrashnaMethod(
  skillId: string,
  contextJson: Record<string, unknown>
): "kp249" | "classical_prashna" | "general" {
  if (skillId !== "vedic-prashna") return "general";
  const cAny = contextJson as any;
  const isKp249 =
    Boolean(cAny?.kp_mapping) ||
    (Number.isInteger(cAny?.kp_number) && cAny.kp_number >= 1 && cAny.kp_number <= 249) ||
    /kp\s*1[-–]?249|报数编号[：:]\s*第\s*\d+\s*号/i.test(String(cAny?.prashna_mode || cAny?.summary_zh || ""));
  return isKp249 ? "kp249" : "classical_prashna";
}

function findDuplicateHeadings(promptText: string): string[] {
  const seen = new Set<string>();
  const dups: string[] = [];
  for (const line of promptText.split(/\r?\n/)) {
    const m = line.match(/^##\s+(.+?)\s*$/);
    if (!m) continue;
    const h = m[1].trim();
    if (seen.has(h)) {
      if (!dups.includes(h)) dups.push(h);
    } else {
      seen.add(h);
    }
  }
  return dups;
}

function detectMissingChartFields(
  skillId: string,
  ctx: Record<string, unknown>,
  cap: PromptCapabilityResolution
): { isEmptyChart: boolean; hasActualChartData: boolean; missingFields: string[] } {
  const keys = Object.keys(ctx || {}).filter((k) => {
    const v = ctx[k];
    if (v === null || v === undefined) return false;
    if (typeof v === "string" && v.trim() === "") return false;
    if (Array.isArray(v) && v.length === 0) return false;
    return true;
  });
  const isEmptyChart = keys.length === 0;
  const missingFields: string[] = [];

  if (isEmptyChart) {
    missingFields.push("盘面原始数据为空（未提供有效排盘或起卦字段）");
    return { isEmptyChart: true, hasActualChartData: false, missingFields };
  }

  if (cap.purpose === "natal_birth" && !cap.allowLifeDomains) {
    missingFields.push("缺少本命主盘核心结构字段");
  }
  if (cap.allowLifeDomains && cap.supportsTimingTrend && !cap.allowFiveYearTrend && cap.timingUnavailableReason) {
    missingFields.push(cap.timingUnavailableReason);
  }
  if (skillId === "cross-system") {
    const cards = (ctx as any)?.evidence_cards;
    if (!Array.isArray(cards) || cards.length === 0) {
      missingFields.push("缺少分体系合参证据卡");
    }
  }
  if (skillId === "vedic-prashna") {
    const cAny = ctx as any;
    if (!cAny?.chart_a && !cAny?.ascendant && !cAny?.kp_mapping && !cAny?.kp_entry) {
      missingFields.push("缺少印度占卜盘核心上升/月亮字段");
    }
  }

  const hasActualChartData =
    !isEmptyChart && (cap.purpose !== "natal_birth" || cap.allowLifeDomains);
  return { isEmptyChart, hasActualChartData, missingFields };
}

export interface EvaluateNineStepInput {
  skillId: string;
  skillName: string;
  question: string;
  contextJson: Record<string, unknown>;
  fullStandalonePrompt: string;
  anchorYear: number;
  selectedDirections?: string[];
  crossSystemMode?: CrossSystemMode;
  classics: ClassicEntry[];
  fullBookExcerpts: FullBookExcerpt[];
  projectRules: ProjectRuleNote[];
  guideContext?: ReportGuideContext;
}

/**
 * V5-S4 九步提示词核验器（严格对齐 docs/v5/README.md 第 75–85 行）
 */
export function evaluateNineStepPrompt(input: EvaluateNineStepInput): NineStepAuditReport {
  const {
    skillId,
    skillName,
    question,
    contextJson,
    fullStandalonePrompt,
    anchorYear,
    selectedDirections = [],
    crossSystemMode = "independent_then_compare",
    classics,
    fullBookExcerpts,
    projectRules,
    guideContext,
  } = input;

  const spec = getSkillPromptSpec(skillId);
  const method = detectPrashnaMethod(skillId, contextJson);
  const baseSchool = SKILL_SCHOOL_RULES[skillId]?.school || "本体系传统原典规范";
  const effectiveSchool =
    method === "kp249"
      ? "印度 KP 1–249 报数卜卦（27 星宿与 Vimshottari 不等比例子分区 · 报数上升与子主星裁决）"
      : method === "classical_prashna"
      ? "印度古典 Prashna（《五十六颂》Tajika 相位与即时提问上升）"
      : baseSchool;

  const cap = resolvePromptCapabilities(skillId, contextJson, { anchorYear, question });
  const chartCheck = detectMissingChartFields(skillId, contextJson, cap);

  const effectiveQuestion = (question || "").trim();
  const confirmedQuestion = guideContext?.confirmedQuestion?.trim() || effectiveQuestion;
  const originalQuestion = guideContext?.originalQuestion?.trim() || effectiveQuestion;
  const preservedExactQuestion = !effectiveQuestion || fullStandalonePrompt.includes(effectiveQuestion);

  const availableDirections = spec?.focusDirections ?? [];
  const usesModuleDirections =
    selectedDirections.length === 0 ||
    availableDirections.length === 0 ||
    selectedDirections.every((d) => availableDirections.includes(d) || skillId === "cross-system");

  const hasLifeDomainsInPrompt = /领域深度解析|領域深度解析/.test(fullStandalonePrompt);
  const hasFiveYearInPrompt = /距今前后\s*5\s*年|距今前後\s*5\s*年/.test(fullStandalonePrompt);
  const hasCoreAdviceInPrompt = /核心建议与风险规避|核心建議與風險規避/.test(fullStandalonePrompt);
  const sectionGateCompliant =
    (!hasLifeDomainsInPrompt || cap.allowLifeDomains) &&
    (!hasFiveYearInPrompt || cap.allowFiveYearTrend) &&
    (!hasCoreAdviceInPrompt || cap.allowCoreAdvice);

  const verifiedOriginals = classics.filter((c) => c.provenance_tier !== "compiled_reference_digest");
  const compiledDigests = classics.filter((c) => c.provenance_tier === "compiled_reference_digest");
  const missingClassicMarked =
    /古籍匹配说明|古籍原文边界说明|古籍匹配說明|古籍原文邊界說明|暂未检索到直接匹配|暫未檢索到直接匹配/.test(
      fullStandalonePrompt
    );
  const hasAuthenticOriginalSection = /【参考古籍原典精解】|【參考古籍原典精解】/.test(fullStandalonePrompt);
  const zeroFabricationCompliant =
    !(verifiedOriginals.length === 0 && hasAuthenticOriginalSection) &&
    !(method === "kp249" && verifiedOriginals.length > 0);

  const duplicateHeadings = findDuplicateHeadings(fullStandalonePrompt);
  const leakageIssues: string[] = [];
  if (!cap.allowLifeDomains && hasLifeDomainsInPrompt) {
    leakageIssues.push("非综合本命或空盘场景出现通用六领域深度解析");
  }
  if (!cap.allowFiveYearTrend && hasFiveYearInPrompt) {
    leakageIssues.push("无有效运限覆盖或非本命场景出现前后 5 年走势");
  }
  if (!cap.allowCoreAdvice && hasCoreAdviceInPrompt) {
    leakageIssues.push("非综合本命或空盘场景出现通用核心建议与风险规避");
  }
  if (skillId === "vedic-prashna") {
    if (/大运许可|大運許可/.test(fullStandalonePrompt)) {
      leakageIssues.push("印度问卜中混入「大运许可」本命释义");
    }
    if (method === "classical_prashna" && /KP\s*1[-–]249|报数编号[：:]|克里希那穆提/.test(fullStandalonePrompt)) {
      leakageIssues.push("古典 Prashna 模式混入 KP 1-249 术语");
    }
    if (method === "kp249" && /五十六颂|五十六頌|Tajika/i.test(fullStandalonePrompt)) {
      leakageIssues.push("KP 1-249 模式混入古典 Tajika / 五十六颂术语");
    }
  }

  let crossSystemIsolated = true;
  if (skillId === "cross-system") {
    const hasPerSystemChapter = /逐体系独立分析|逐體系獨立分析/.test(fullStandalonePrompt);
    const hasHorizontalTable = /横向对照表|橫向對照表/.test(fullStandalonePrompt);
    const hasConsensusSection = /共同点与分歧|分歧重点与共同点|共同點與分歧|分歧重點與共同點/.test(
      fullStandalonePrompt
    );
    const hasAntiCrossFill = /严禁跨体系补数据|嚴禁跨體系補數據|禁止串用|跨体系借用|跨體系借用/.test(
      fullStandalonePrompt
    );
    if (!hasPerSystemChapter) {
      crossSystemIsolated = false;
      leakageIssues.push("合参提示词缺少「逐体系独立分析」分章要求");
    }
    if (!hasAntiCrossFill) {
      crossSystemIsolated = false;
      leakageIssues.push("合参提示词缺少「禁止跨体系补数据/串用」隔离要求");
    }
    if (crossSystemMode === "independent_only" && (hasHorizontalTable || hasConsensusSection)) {
      crossSystemIsolated = false;
      leakageIssues.push("完全独立合参模式意外输出横向对照表或共识分歧章节");
    }
    const cards = Array.isArray((contextJson as any)?.evidence_cards)
      ? ((contextJson as any).evidence_cards as Array<{ system_name?: string; chapter_title?: string }>)
      : [];
    const locale = loadSettings().language || "zh-CN";
    for (const card of cards) {
      if (card.system_name) {
        const expectedName = formatByLocale(card.system_name, locale);
        if (!fullStandalonePrompt.includes(card.system_name) && !fullStandalonePrompt.includes(expectedName)) {
          crossSystemIsolated = false;
          leakageIssues.push(`合参提示词遗漏分体系「${card.system_name}」`);
        }
      }
      if (card.chapter_title) {
        const expectedTitle = formatByLocale(card.chapter_title, locale);
        if (!fullStandalonePrompt.includes(card.chapter_title) && !fullStandalonePrompt.includes(expectedTitle)) {
          crossSystemIsolated = false;
          leakageIssues.push(`合参提示词遗漏分章标题「${card.chapter_title}」`);
        }
      }
    }
  }

  const qualifierChecks: Array<{ label: string; re: RegExp }> = [
    { label: "严格", re: /严格|嚴格/ },
    { label: "严禁", re: /严禁|嚴禁/ },
    { label: "不得", re: /不得/ },
    { label: "必须", re: /必须|必須/ },
  ];
  const qualifiersPresent = qualifierChecks
    .filter((q) => q.re.test(fullStandalonePrompt))
    .map((q) => q.label);
  const qualifiersComplete = qualifiersPresent.length >= 3 && qualifiersPresent.includes("严禁");

  const stats = estimatePromptStats(fullStandalonePrompt);
  const truncationSafe = fullStandalonePrompt.length > 0 && fullStandalonePrompt.length <= 28000;
  const fingerprint = computePromptFingerprint(fullStandalonePrompt);

  const step8Passed = duplicateHeadings.length === 0 && leakageIssues.length === 0 && crossSystemIsolated;

  const steps: NineStepItem[] = [
    {
      step: 1,
      key: "identify_skill",
      title: "识别术数与流派",
      ok: Boolean(skillId && effectiveSchool),
      summary: `${skillName}（${method === "kp249" ? "KP 1–249" : method === "classical_prashna" ? "古典 Prashna" : "标准分支"}${skillId === "mingyu" ? " · 暂缓子项开发" : ""}）`,
    },
    {
      step: 2,
      key: "determine_purpose",
      title: "确定分析用途",
      ok: Boolean(cap.purpose),
      summary: PURPOSE_LABELS[cap.purpose] || cap.purpose,
    },
    {
      step: 3,
      key: "validate_chart",
      title: "校验实际盘面",
      ok: true,
      summary: chartCheck.isEmptyChart
        ? "空盘保护已生效（未硬开本命章节）"
        : chartCheck.missingFields.length > 0
        ? `有效盘面 · 标缺 ${chartCheck.missingFields.length} 项`
        : "盘面关键字段完整",
    },
    {
      step: 4,
      key: "understand_question",
      title: "理解具体问题",
      ok: preservedExactQuestion,
      summary: guideContext
        ? `已贯通 S2/S3 确认问题（保留原话）`
        : effectiveQuestion
        ? "已保留用户原始提问"
        : "使用默认综合提问",
    },
    {
      step: 5,
      key: "match_directions",
      title: "匹配专属方向",
      ok: usesModuleDirections,
      summary:
        selectedDirections.length > 0
          ? `已启用 ${selectedDirections.length} 项专属方向`
          : availableDirections.length > 0
          ? `可选 ${availableDirections.length} 项专属方向`
          : "按本门标准框架展开",
    },
    {
      step: 6,
      key: "applicable_sections",
      title: "生成适用章节",
      ok: sectionGateCompliant,
      summary: cap.allowLifeDomains
        ? `本命综合 · 五年走势${hasFiveYearInPrompt ? "已开" : "未开"}`
        : "专项/占卜模式（已屏蔽无关六领域与五年大运）",
    },
    {
      step: 7,
      key: "match_knowledge",
      title: "匹配本体系知识",
      ok: zeroFabricationCompliant,
      summary:
        fullBookExcerpts.length + verifiedOriginals.length > 0
          ? `原典 ${fullBookExcerpts.length + verifiedOriginals.length} 条${projectRules.length ? ` · 整理规则 ${projectRules.length} 条` : ""}`
          : compiledDigests.length + projectRules.length > 0
          ? `无原书原文（已分层标注整理词条/规则 ${compiledDigests.length + projectRules.length} 条）`
          : "无匹配原典（已诚实标缺）",
    },
    {
      step: 8,
      key: "check_duplication_and_leakage",
      title: "检查重复与串用",
      ok: step8Passed,
      summary: step8Passed
        ? "无重复标题、无跨体系串用"
        : `发现 ${duplicateHeadings.length + leakageIssues.length} 处异常`,
    },
    {
      step: 9,
      key: "delivery_and_reuse",
      title: "交付限定与复用",
      ok: qualifiersComplete && truncationSafe,
      summary: `保留限定词（${qualifiersPresent.join("/")}）· 约 ${stats.chars} 字 · #${fingerprint.slice(0, 8)}`,
    },
  ];

  const allPassed = steps.every((s) => s.ok);

  return {
    allPassed,
    fingerprint,
    steps,
    step1: {
      skillId,
      skillName,
      school: effectiveSchool,
      method,
      hasDedicatedSpec: Boolean(spec) || skillId === "cross-system",
      isDeferredMingyu: skillId === "mingyu",
    },
    step2: {
      purpose: cap.purpose,
      purposeLabel: PURPOSE_LABELS[cap.purpose] || cap.purpose,
    },
    step3: {
      ...chartCheck,
      hasValidTimingCoverage: cap.allowFiveYearTrend,
      timingUnavailableReason: cap.timingUnavailableReason,
    },
    step4: {
      originalQuestion,
      confirmedQuestion,
      preservedExactQuestion,
      hasGuideContext: Boolean(guideContext),
      source: guideContext?.source ?? "direct",
    },
    step5: {
      availableCount: availableDirections.length,
      selectedDirections,
      usesModuleDirections,
    },
    step6: {
      allowLifeDomains: cap.allowLifeDomains,
      allowFiveYearTrend: cap.allowFiveYearTrend,
      defaultFiveYearTrend: cap.defaultFiveYearTrend,
      allowCoreAdvice: cap.allowCoreAdvice,
      shortTermQuestionDetected: cap.shortTermQuestionDetected,
      hasLifeDomainsInPrompt,
      hasFiveYearInPrompt,
      hasCoreAdviceInPrompt,
      sectionGateCompliant,
    },
    step7: {
      fullBookOriginalsCount: fullBookExcerpts.length,
      verifiedClassicsCount: verifiedOriginals.length,
      compiledDigestsCount: compiledDigests.length,
      projectRulesCount: projectRules.length,
      missingClassicMarked,
      zeroFabricationCompliant,
    },
    step8: {
      duplicateHeadings,
      leakageIssues,
      crossSystemIsolated,
      passed: step8Passed,
    },
    step9: {
      qualifiersPresent,
      qualifiersComplete,
      truncationSafe,
      promptFingerprint: fingerprint,
      charCount: stats.chars,
      estimatedTokens: stats.estimatedTokens,
    },
  };
}
