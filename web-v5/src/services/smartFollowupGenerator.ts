import {
  buildCrossSystemPersonScope,
  extractCrossSystemGuidedOverview,
  extractGuidedPilotOverview,
  filterAttachedItemsForSession,
} from "./guideExplainerPilot";
import {
  classifyHexagramMovingState,
  filterEligibleDirectionsForChart,
} from "./promptDirectionRanker";
import { resolvePromptCapabilities } from "./promptEnhancements";
import type {
  CrossSystemEvidenceCard,
  CrossSystemMode,
  PromptAttachedItem,
} from "../types";

export type SmartFollowupCategory =
  | "question_deepen"
  | "direction_focus"
  | "highlight_citation"
  | "chapter_isolated"
  | "cross_compare"
  | "boundary_counter";

export interface SmartFollowupSuggestion {
  id: string;
  category: SmartFollowupCategory;
  badge: string;
  title: string;
  reason: string;
  basedOn: string[];
  targetSystemId?: string;
  targetSystemName?: string;
  targetChapterLabel?: string;
  personScopeLabel?: string;
  prompt: string;
}

export interface SmartFollowupParams {
  reportId?: string;
  skillId: string;
  skillName: string;
  originalQuestion: string;
  contextJson?: Record<string, unknown>;
  selectedDirections?: string[];
  attachedItems?: PromptAttachedItem[];
  transitDate?: string;
  crossSystemMode?: CrossSystemMode;
}

/**
 * 为当前报告 + 盘面生成稳定的轻量指纹，用于隔离不同报告或同报告换盘后的追问与外部回答核查草稿，严防串报告。
 */
export function buildReportSessionFingerprint(
  reportId: string | undefined,
  skillId: string,
  contextJson?: Record<string, unknown>
): string {
  const rid = (reportId || "anon").trim();
  const c = (contextJson || {}) as Record<string, unknown>;
  const summary = typeof c.summary_zh === "string" ? c.summary_zh.slice(0, 120) : "";
  const cards = Array.isArray(c.evidence_cards)
    ? (c.evidence_cards as CrossSystemEvidenceCard[])
        .map((card) => `${card.sub_card_id || card.system_id}:${(card.summary_zh || "").slice(0, 40)}`)
        .join("|")
    : "";
  const raw = `${rid}::${skillId}::${summary}::${cards}::${Object.keys(c).sort().join(",")}`;
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${rid}_${skillId}_${(hash >>> 0).toString(16)}`;
}

function buildHexagramStateConstraint(skillId: string, contextJson?: Record<string, unknown>): string {
  const cls = classifyHexagramMovingState(skillId, contextJson);
  if (!cls) return "";
  if (cls.state === "static") {
    return "- 当前实盘为静卦（无动爻、无变卦），严格仅基于本卦卦象与静态盘面要素作答，严禁推演动爻、变爻或变卦。";
  }
  if (cls.state === "missing_or_invalid") {
    return "- 当前盘面缺少有效动爻数据，严禁自行臆断静卦或补造动爻/变卦，缺项必须明确标缺。";
  }
  return "";
}

function buildSingleSystemBoundaryLines(
  skillId: string,
  contextJson: Record<string, unknown> | undefined,
  anchorYear: number,
  question: string
): string[] {
  const cap = resolvePromptCapabilities(skillId, contextJson, { anchorYear, question });
  const lines: string[] = [
    "- 严格按照已锁定的固定原盘数据作答，严禁重排、严禁重抽、不得篡改盘面要素或补造未给出的古籍原文。",
    "- 缺失字段或盘面未覆盖的时间范围必须明确标缺；全程仅用规范中文回答，结论与依据分开呈现。",
  ];
  const hexLine = buildHexagramStateConstraint(skillId, contextJson);
  if (hexLine) lines.push(hexLine);

  if (cap.purpose === "natal_birth") {
    if (!cap.allowFiveYearTrend) {
      lines.push(
        "- 当前盘面运限区间未完整覆盖基准年前后 5 年，严禁补造或硬推未覆盖年份的走势。"
      );
    } else if (cap.shortTermQuestionDetected) {
      lines.push(
        "- 本轮所问偏向单一短期事项，请聚焦当前具体问题与本体系实盘依据，不得默认发散为多年全盘漫谈。"
      );
    }
  } else {
    lines.push(
      "- 本门属于专项/事件/非综合本命体系，严格紧扣本体系术语与当次所问事项，严禁混入无关体系术语，不得擅自扩展未覆盖年份的长周期推演。"
    );
  }
  return lines;
}

function formatAttachedItemsBlock(items: PromptAttachedItem[]): string[] {
  if (items.length === 0) return [];
  const lines: string[] = [];
  const factorsAndRules = items.filter(
    (i) =>
      i.kind === "chart_factor" ||
      i.provenanceTier === "project_rule" ||
      i.provenanceTier === "compiled_digest"
  );
  const originals = items.filter(
    (i) =>
      i.kind === "classic_quote" &&
      i.provenanceTier !== "project_rule" &&
      i.provenanceTier !== "compiled_digest"
  );
  if (factorsAndRules.length > 0) {
    lines.push("", "## 已选盘面重点与整理释义（非古籍原文，严禁冒充原典）");
    factorsAndRules.forEach((i, idx) => {
      const tag =
        i.provenanceTier === "project_rule"
          ? "[项目规则]"
          : i.provenanceTier === "compiled_digest"
          ? "[整理释义]"
          : "[盘面重点]";
      lines.push(`${idx + 1}. ${tag} ${i.label}：${i.detail}`);
    });
  }
  if (originals.length > 0) {
    lines.push("", "## 已附带本体系古籍原文（带真实出处，请逐条核验）");
    originals.forEach((i, idx) => {
      lines.push(`${idx + 1}. ${i.source ? `[${i.source}] ` : ""}${i.label}：「${i.detail}」`);
    });
  }
  return lines;
}

/**
 * V5-S7: 100% 离线动态生成智能追问建议（结合原问题、实际盘面、所选方向、重点与引文；绝不重抽重排）。
 */
export function generateSmartFollowupSuggestions(
  params: SmartFollowupParams
): SmartFollowupSuggestion[] {
  const {
    reportId,
    skillId,
    skillName,
    originalQuestion,
    contextJson,
    selectedDirections,
    attachedItems,
    transitDate,
    crossSystemMode,
  } = params;

  const trimmedQuestion = (originalQuestion || "").trim();
  const anchorYear = Number((transitDate || "").slice(0, 4)) || new Date().getFullYear();
  const sanitizedAttached = filterAttachedItemsForSession(
    attachedItems,
    reportId,
    skillId,
    contextJson
  );
  const eligibleDirections =
    filterEligibleDirectionsForChart(skillId, selectedDirections, contextJson) ?? [];

  if (skillId === "cross-system") {
    return generateCrossSystemFollowups({
      reportId,
      skillName,
      trimmedQuestion,
      contextJson,
      sanitizedAttached,
      transitDate,
      crossSystemMode,
    });
  }

  const boundaryLines = buildSingleSystemBoundaryLines(
    skillId,
    contextJson,
    anchorYear,
    trimmedQuestion
  );
  const pilotOverview = extractGuidedPilotOverview(skillId, contextJson, trimmedQuestion);
  const topFocuses = pilotOverview?.focuses.slice(0, 2) ?? [];
  const cap = resolvePromptCapabilities(skillId, contextJson, {
    anchorYear,
    question: trimmedQuestion,
  });

  const suggestions: SmartFollowupSuggestion[] = [];

  // 1. 结合原问题与实际盘面核心重点深挖
  const focusSummary =
    topFocuses.length > 0
      ? topFocuses
          .map(
            (f) =>
              `${f.label}（实盘依据：${f.actualBasis
                .slice(0, 2)
                .map((b) => `${b.label}=${b.value}`)
                .join("、")}）`
          )
          .join("；")
      : "";
  const deepenBasedOn: string[] = [];
  if (trimmedQuestion) deepenBasedOn.push("原问题");
  if (topFocuses.length > 0) deepenBasedOn.push(`盘面重点(${topFocuses.length})`);
  if (deepenBasedOn.length === 0) deepenBasedOn.push("固定原盘");

  suggestions.push({
    id: `sf_deepen_${skillId}`,
    category: "question_deepen",
    badge: "原盘深挖",
    title:
      topFocuses.length > 0
        ? `紧扣「${topFocuses[0].label}」深挖原问题关键条件`
        : `围绕原问题逐条拆解「${skillName}」实盘依据`,
    reason:
      topFocuses.length > 0
        ? `直接关联本盘实测重点「${topFocuses.map((f) => f.label).join("、")}」与你的原问题，避免泛泛而谈。`
        : "锁定当前原盘与原问题，要求逐条说明盘面依据与现实可观察条件。",
    basedOn: deepenBasedOn,
    targetSystemId: skillId,
    targetSystemName: skillName,
    prompt: [
      `# 智能追问 · 原盘核心深挖（${skillName}）`,
      "",
      "## 强制约束",
      ...boundaryLines,
      "",
      "## 本轮追问任务",
      trimmedQuestion ? `- 原始所问事项：${trimmedQuestion}` : "- 围绕当前已锁定原盘展开核心核查。",
      transitDate ? `- 原分析日期基准：${transitDate}` : "",
      focusSummary ? `- 请优先围绕以下实际盘面重点展开因果拆解：${focusSummary}` : "",
      "- 请明确区分「盘面直接显示的事实」与「基于事实的推断」，给出 2–3 条当下可核实的现实观察信号与可操作建议。",
      ...formatAttachedItemsBlock(sanitizedAttached.slice(0, 3)),
    ]
      .filter((l) => l !== "")
      .join("\n"),
  });

  // 2. 围绕用户已选分析方向（经盘面合法性过滤）逐项核对
  if (eligibleDirections.length > 0) {
    const dirList = eligibleDirections.slice(0, 4);
    suggestions.push({
      id: `sf_directions_${skillId}`,
      category: "direction_focus",
      badge: "所选方向",
      title: `逐项核对已选方向：${dirList.slice(0, 2).join(" / ")}${dirList.length > 2 ? " 等" : ""}`,
      reason: `针对你在提示词面板中勾选的 ${dirList.length} 个本盘适用方向，要求逐条补齐遗漏与依据。`,
      basedOn: [`已选方向(${dirList.length})`, "原盘过滤校验"],
      targetSystemId: skillId,
      targetSystemName: skillName,
      prompt: [
        `# 智能追问 · 已选分析方向逐项核查（${skillName}）`,
        "",
        "## 强制约束",
        ...boundaryLines,
        "",
        "## 本轮追问任务",
        trimmedQuestion ? `- 原始所问事项：${trimmedQuestion}` : "",
        `- 请严格逐条回应以下已选分析方向，不得漏项，也不得擅自扩写未选领域：${dirList.join("、")}。`,
        "- 每个方向均须先列出本盘对应的实际字段/象意依据，再说明现实表现、边界条件与风险提示。",
      ]
        .filter((l) => l !== "")
        .join("\n"),
    });
  }

  // 3. 围绕已选重点与引文进行出处核验（严格区分原文 vs 整理释义）
  if (sanitizedAttached.length > 0) {
    const quoteCount = sanitizedAttached.filter(
      (i) =>
        i.kind === "classic_quote" &&
        i.provenanceTier !== "project_rule" &&
        i.provenanceTier !== "compiled_digest"
    ).length;
    const focusCount = sanitizedAttached.length - quoteCount;
    suggestions.push({
      id: `sf_attached_${skillId}`,
      category: "highlight_citation",
      badge: "出处核验",
      title: `核验已选 ${sanitizedAttached.length} 项重点与古籍出处`,
      reason: `你已勾选 ${focusCount > 0 ? `${focusCount} 项重点/规则` : ""}${focusCount > 0 && quoteCount > 0 ? "与 " : ""}${quoteCount > 0 ? `${quoteCount} 条原典引文` : ""}，逐条核对避免混淆原文与释义。`,
      basedOn: [`已选重点/引文(${sanitizedAttached.length})`],
      targetSystemId: skillId,
      targetSystemName: skillName,
      prompt: [
        `# 智能追问 · 已选重点与出处逐条核验（${skillName}）`,
        "",
        "## 强制约束",
        ...boundaryLines,
        "- 必须严格区分「可核验古籍原文」「整理释义/项目规则」与「AI 自身推断」，严禁把整理释义或现代白话包装为古籍原句。",
        "",
        "## 本轮追问任务",
        trimmedQuestion ? `- 原始所问事项：${trimmedQuestion}` : "",
        "- 请逐条核对下方已选盘面重点与古籍原文，说明每条依据如何具体落到本盘与原问题上；若某条出处无法直接推导出原回答中的结论，必须明确指出。",
        ...formatAttachedItemsBlock(sanitizedAttached),
      ]
        .filter((l) => l !== "")
        .join("\n"),
    });
  }

  // 4. 反向论证与边界条件复核（所有术数通用且绝不越界）
  suggestions.push({
    id: `sf_boundary_${skillId}`,
    category: "boundary_counter",
    badge: "反证与边界",
    title: "反向论证：哪些条件会让原结论不成立或力度打折？",
    reason: "帮助识别过度武断的推断，核查缺项资料、盘面反证与现实限制。",
    basedOn: ["固定原盘", cap.allowFiveYearTrend ? "有效运限范围" : "单次/本门适用边界"],
    targetSystemId: skillId,
    targetSystemName: skillName,
    prompt: [
      `# 智能追问 · 反向论证与边界复核（${skillName}）`,
      "",
      "## 强制约束",
      ...boundaryLines,
      "",
      "## 本轮追问任务",
      trimmedQuestion ? `- 原始所问事项：${trimmedQuestion}` : "",
      "- 请从审慎与反证视角复核上一轮结论：列出 2–3 条最可能导致判断失准的盘面条件、资料缺口或现实变量。",
      "- 将结论按「盘面直接支持（高确定）」「条件触发（中确定）」「缺少依据/需现场核实（低确定）」三层重新归类。",
    ]
      .filter((l) => l !== "")
      .join("\n"),
  });

  return suggestions;
}

function generateCrossSystemFollowups(params: {
  reportId?: string;
  skillName: string;
  trimmedQuestion: string;
  contextJson?: Record<string, unknown>;
  sanitizedAttached: PromptAttachedItem[];
  transitDate?: string;
  crossSystemMode?: CrossSystemMode;
}): SmartFollowupSuggestion[] {
  const {
    reportId,
    skillName,
    trimmedQuestion,
    contextJson,
    sanitizedAttached,
    transitDate,
    crossSystemMode,
  } = params;

  const overview = extractCrossSystemGuidedOverview(contextJson, trimmedQuestion, reportId);
  const cards = Array.isArray((contextJson as { evidence_cards?: unknown } | undefined)?.evidence_cards)
    ? ((contextJson as { evidence_cards: CrossSystemEvidenceCard[] }).evidence_cards)
    : [];

  const suggestions: SmartFollowupSuggestion[] = [];
  const readySubs = (overview?.subCharts ?? []).filter((s) => s.status === "ready");
  const allScopeLines = readySubs.map(
    (s) =>
      `- 分章 ${s.chapterIndex + 1}（${s.systemName}）：${s.personScope.label}${
        s.timeScaleLabel ? `｜${s.timeScaleLabel}` : ""
      }${s.forbidNatalLifeDomains ? "｜仅限当次事项，禁套多年大运" : ""}`
  );

  // 1. 多分盘共识与分歧对照（非 independent_only 且 >=2 有效分盘时置顶，完整呈现合参分章作用域与全部已选出处）
  if (crossSystemMode !== "independent_only" && readySubs.length >= 2) {
    suggestions.push({
      id: `sf_cross_compare_${readySubs.map((s) => s.systemId).join("_")}`,
      category: "cross_compare",
      badge: "合参分章对照",
      title: "分章核对共识与分歧来源（不强行合段）",
      reason: `对比 ${readySubs.map((s) => s.systemName).join(" / ")} 的独立判断，拆清哪些差异来自时间尺度不同。`,
      basedOn: [`有效分盘(${readySubs.length})`, "分章隔离"],
      prompt: [
        `# 多术数合参追问 · 共识与分歧拆解（${skillName}）`,
        "",
        "## 强制约束",
        "- 严格保持各分章独立盘面、人物与时间尺度隔离，严禁跨体系补数据、严禁把双人关系资料混入单人/事件分章、严禁重排或重抽。",
        "- 必须先按分章逐一核对独立依据，再对照共识与分歧，不得强行合并为无出处的一段总话。",
        "",
        "## 合参分章作用域与边界",
        ...allScopeLines,
        "",
        "## 本轮追问任务",
        trimmedQuestion ? `- 原始所问事项：${trimmedQuestion}` : "",
        transitDate ? `- 原分析日期基准：${transitDate}` : "",
        "- 列出各分章指向一致的「同向共识」（每条注明出自哪几个分章的哪项盘面字段）。",
        "- 列出各分章看似矛盾的「分歧点」，明确区分是「时间尺度不同（如长期趋势 vs 眼前事件）」还是「盘面信号冲突」，并给出当下可优先验证的现实信号。",
        ...formatAttachedItemsBlock(sanitizedAttached),
      ]
        .filter((l) => l !== "")
        .join("\n"),
    });
  }

  // 2. 为每个有效分盘生成严格隔离的单章追问（最多前 3 个子盘）
  readySubs.slice(0, 3).forEach((sub) => {
    const card = cards[sub.chapterIndex];
    const pScope = card ? buildCrossSystemPersonScope(card) : sub.personScope;
    const subAttached = sanitizedAttached.filter(
      (i) => i.subCardId === sub.subCardId || (!i.subCardId && i.systemId === sub.systemId)
    );
    const hexLine = buildHexagramStateConstraint(sub.systemId, card?.sub_context);
    const topFocus = sub.focuses[0];
    const chapterLabel = sub.chapterTitle
      ? `分章 ${sub.chapterIndex + 1}：${sub.chapterTitle}（${sub.systemName}）`
      : `分盘 ${sub.chapterIndex + 1}：${sub.systemName}`;

    const chapterBoundary = sub.forbidNatalLifeDomains
      ? "- 本分章仅限当次事项/本体系口径，严禁套用通用人生六领域、多年大运或其他分章体系术语。"
      : card?.timing_unavailable_reason
      ? `- 本分章时间边界：${card.timing_unavailable_reason}，严禁补造未覆盖年份。`
      : "- 严格仅使用本分章实际盘面数据与本体系术语，严禁借用其他分章的盘面字段或人物信息。";

    suggestions.push({
      id: `sf_cross_sub_${sub.subCardId}`,
      category: "chapter_isolated",
      badge: `分章 ${sub.chapterIndex + 1}`,
      title: `单查「${sub.systemName}」：${topFocus ? topFocus.label : "核心依据与边界"}`,
      reason: `严格隔离于 ${pScope.label}${sub.timeScaleLabel ? ` · ${sub.timeScaleLabel}` : ""}，不与其他分章混用术语或人物。`,
      basedOn: [
        chapterLabel,
        pScope.label,
        ...(topFocus ? [`重点:${topFocus.label}`] : []),
        ...(subAttached.length > 0 ? [`已选出处(${subAttached.length})`] : []),
      ],
      targetSystemId: sub.systemId,
      targetSystemName: sub.systemName,
      targetChapterLabel: chapterLabel,
      personScopeLabel: pScope.label,
      prompt: [
        `# 合参分章追问 · ${chapterLabel}`,
        "",
        "## 强制约束",
        "- 严格按照已锁定的本分章固定原盘数据作答，严禁重排、严禁重抽、不得篡改盘面要素或编造古籍原文。",
        `- 本分章作用域严格限定为：${pScope.label}${sub.timeScaleLabel ? `｜时间尺度：${sub.timeScaleLabel}` : ""}；严禁串用其他分章的人物资料、时间范围或体系术语。`,
        chapterBoundary,
        hexLine,
        "",
        "## 合参分章作用域与边界",
        `- ${chapterLabel}｜作用域：${pScope.label}${sub.timeScaleLabel ? `｜时间尺度：${sub.timeScaleLabel}` : ""}`,
        "",
        "## 本轮追问任务",
        trimmedQuestion ? `- 原始所问事项：${trimmedQuestion}` : "",
        transitDate ? `- 原分析日期基准：${transitDate}` : "",
        topFocus
          ? `- 请重点拆解本分盘实测要素「${topFocus.label}」（${topFocus.actualBasis
              .slice(0, 2)
              .map((b) => `${b.label}=${b.value}`)
              .join("、")}），说明它对原问题的具体指示与局限。`
          : `- 请仅依据「${sub.systemName}」本分盘实际数据，逐条核对结论依据、边界条件与可执行建议。`,
        ...formatAttachedItemsBlock(subAttached),
      ]
        .filter((l) => l !== "")
        .join("\n"),
    });
  });

  // 3. 兜底：当有效分盘为空时仍给出诚实的反证/补缺追问
  if (suggestions.length === 0) {
    suggestions.push({
      id: "sf_cross_boundary_empty",
      category: "boundary_counter",
      badge: "缺项核查",
      title: "核查当前合参报告缺失子盘与边界",
      reason: "当前暂无有效结构化子盘，追问仅用于核查缺项与禁止臆造。",
      basedOn: ["缺项保护"],
      prompt: [
        `# 合参追问 · 缺项与边界核查（${skillName}）`,
        "",
        "## 强制约束",
        "- 当前合参缺少有效子盘结构化数据，严禁自行补造盘面、年份或古籍原文，必须如实标缺。",
        trimmedQuestion ? `- 原始所问事项：${trimmedQuestion}` : "",
      ]
        .filter((l) => l !== "")
        .join("\n"),
    });
  }

  return suggestions;
}
