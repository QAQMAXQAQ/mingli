import {
  buildCrossSystemPersonScope,
  filterAttachedItemsForSession,
} from "./guideExplainer/crossSystemGuided";
import { resolvePromptCapabilities } from "./promptEnhancements";
import type {
  ClassicCitationMode,
  CrossSystemEvidenceCard,
  CrossSystemMode,
  ExternalFollowupKind,
  PromptAttachedItem,
  PromptDepth,
  PromptExpression,
  PromptStance,
  ToneMode,
} from "../types";

export interface PromptTextStats {
  chars: number;
  estimatedTokens: number;
}

/** U06: 估算中英混排提示词的实际字符数与大致 Token 数 */
export function estimatePromptStats(text: string): PromptTextStats {
  const chars = text.length;
  if (chars === 0) return { chars: 0, estimatedTokens: 0 };
  const zhCount = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const otherCount = chars - zhCount;
  // 经验估算：汉字约 1.5–1.6 字符/token，英文/符号约 4 字符/token
  const estimatedTokens = Math.max(1, Math.round(zhCount * 0.68 + otherCount * 0.28));
  return { chars, estimatedTokens };
}

/** U04: 检测「古籍溯源」表达与「不引用」古籍选项的冲突，只提示不静默覆盖 */
export function detectPromptOptionConflict(
  expression: PromptExpression,
  citationMode: ClassicCitationMode
): string | null {
  if (expression === "classic_cited" && citationMode === "none") {
    return "提示：当前同时选择了「古籍溯源」与「不引用古籍」，两者存在冲突。请改选「适当引用 / 逐条引用」，或调整表达方式；系统不会静默覆盖你的选择。";
  }
  return null;
}

/** 向后兼容旧 ToneMode 偏好映射 */
export function mapToneToDefaults(tone: ToneMode): {
  stance: PromptStance;
  expression: PromptExpression;
} {
  if (tone === "brutal_honest") {
    return { stance: "critique_only", expression: "direct_conclusion" };
  }
  if (tone === "academic_cited") {
    return { stance: "objective", expression: "classic_cited" };
  }
  return { stance: "objective", expression: "plain" };
}

export const STANCE_OPTIONS: ReadonlyArray<{ id: PromptStance; label: string }> = [
  { id: "positive", label: "理想积极" },
  { id: "objective", label: "客观全面" },
  { id: "critique_only", label: "只讲缺点" },
];

export const EXPRESSION_OPTIONS: ReadonlyArray<{ id: PromptExpression; label: string }> = [
  { id: "academic", label: "专业学术" },
  { id: "plain", label: "通俗白话" },
  { id: "classic_cited", label: "古籍溯源" },
  { id: "direct_conclusion", label: "直接结论" },
  { id: "deep_research", label: "深度研究" },
];

export const DEPTH_OPTIONS: ReadonlyArray<{ id: PromptDepth; label: string; desc: string }> = [
  { id: "brief", label: "精简", desc: "核心结论与要点" },
  { id: "standard", label: "标准", desc: "结构清晰、适度展开" },
  { id: "pro", label: "专业", desc: "逐层技法与条件推演" },
  { id: "deep_research", label: "深度研究", desc: "多维细拆与边界核验" },
];

export const CITATION_MODE_OPTIONS: ReadonlyArray<{ id: ClassicCitationMode; label: string }> = [
  { id: "none", label: "不引用" },
  { id: "moderate", label: "适当引用" },
  { id: "strict_cited", label: "逐条引用原文" },
];

export const EXTERNAL_FOLLOWUP_PRESETS: ReadonlyArray<{
  id: ExternalFollowupKind;
  label: string;
  instruction: string;
}> = [
  { id: "deep_explain", label: "深入解释", instruction: "请就上述结论中最关键的 2–3 条判断展开底层推演逻辑，讲清盘面依据与现实表现。" },
  { id: "verify_classics", label: "古籍核查", instruction: "请逐条核查上述论断对应的本体系古籍依据；若缺少可核验原文请明确标缺，严禁编造古文。" },
  { id: "check_errors", label: "错误检查", instruction: "请对照下方锁定的固定原盘，检查上一段回答是否存在关键要素看错、跨体系混用或无依据臆断，并逐条纠偏。" },
  { id: "counter_argument", label: "反向论证", instruction: "请从反面视角提出质疑：在什么现实条件或盘面解读口径下，原结论可能不成立或力度被高估？" },
  { id: "cross_verify", label: "跨体系验证", instruction: "请分别核对已提供各体系的独立依据，区分哪些属于同向共振、哪些属于时间尺度不同，不要强行合并。" },
  { id: "topic_focus", label: "专项深入", instruction: "请仅聚焦下方我指定的单一专项展开拆解，未选领域不要展开，给出可核实的现实观察指标。" },
  { id: "target_year", label: "指定时间", instruction: "请围绕下方指定时间节点拆解触发条件与节奏；若原盘未提供该时间范围的对应数据，必须明确标缺，严禁补造。" },
  { id: "divergence_check", label: "分歧拆解", instruction: "请重点列出上述判断中相互冲突或摇摆之处，说明各自来源、适用条件与当下可优先验证的现实信号。" },
  { id: "objective_review", label: "客观复核", instruction: "请剥离情绪化与绝对化措辞，用客观、克制的语言重新梳理确定性高、中、低的结论分层。" },
  { id: "custom", label: "自定义追问", instruction: "请严格基于锁定的固定原盘回答下方自定义追问，严禁重排或补造未提供数据。" },
];

export interface ExternalFollowupParams {
  kind: ExternalFollowupKind;
  skillId?: string;
  skillName: string;
  originalQuestion: string;
  contextJson?: Record<string, unknown>;
  pastedAnswer?: string;
  extraInput?: string;
  transitDate?: string;
  /** V5-S6-C.3: 透传当前报告 ID、合参模式与已选重点/引文，保持与主提示词分章、作用域与出处一致 */
  reportId?: string;
  crossSystemMode?: CrossSystemMode;
  attachedItems?: PromptAttachedItem[];
}

/** U09 & V5-S6-C.3: 100% 离线生成外部 AI 下一轮追问提示词（支持合参分章与已选重点/引文，无需 API Key） */
export function buildExternalFollowupPrompt(params: ExternalFollowupParams): string {
  const preset =
    EXTERNAL_FOLLOWUP_PRESETS.find((p) => p.id === params.kind) || EXTERNAL_FOLLOWUP_PRESETS[0];
  const pasted = (params.pastedAnswer || "").trim().slice(0, 3500);
  const extra = (params.extraInput || "").trim();
  const anchorYear = Number((params.transitDate || "").slice(0, 4)) || new Date().getFullYear();
  const isCross = params.skillId === "cross-system";
  const cap = params.skillId
    ? resolvePromptCapabilities(params.skillId, params.contextJson, {
        anchorYear,
        question: extra || params.originalQuestion,
      })
    : null;
  const boundaryLine = isCross
    ? "- 严格按照已锁定的各分章体系独立核查，严禁跨体系补数据、严禁把双人合盘对象混入单人或事件分章、严禁把整理释义或项目规则冒充古籍原文。"
    : cap && !cap.allowFiveYearTrend
    ? cap.purpose === "natal_birth"
      ? "- 当前盘面运限区间未完整覆盖基准年前后 5 年，严禁补造或硬推前后 5 年走势。"
      : "- 本轮追问仅围绕当前所问事项与本门盘面既有信息展开，紧扣本体系口径、关键条件与针对性建议，严禁擅自扩写无关领域、超出盘面依据的长周期推演或混入其他体系术语。"
    : cap && cap.shortTermQuestionDetected
    ? "- 本轮提问偏向单一短期事件，请聚焦当下事件与应期，勿默认发散至长周期。"
    : "";

  const crossChapterLines: string[] = [];
  if (isCross && Array.isArray((params.contextJson as { evidence_cards?: unknown } | undefined)?.evidence_cards)) {
    const cards = (params.contextJson as { evidence_cards: CrossSystemEvidenceCard[] }).evidence_cards;
    const modeNote =
      params.crossSystemMode === "independent_only"
        ? "仅分章独立核查，不做综合汇总"
        : params.crossSystemMode === "divergence_focus"
        ? "先分章核查，再重点拆解分歧来源与适用条件"
        : params.crossSystemMode === "focused_cross"
        ? "围绕所问专题先分章核查再交叉对照"
        : "先分体系独立核查，再对照共识与分歧";
    crossChapterLines.push("", `## 合参分章作用域与边界（${modeNote}）`);
    cards.forEach((card, idx) => {
      const pScope = buildCrossSystemPersonScope(card);
      const chapterLabel = card.chapter_title
        ? `分章 ${idx + 1}：${card.chapter_title}（${card.system_name}）`
        : `分盘 ${idx + 1}：${card.system_name}`;
      const limit = card.forbid_natal_life_domains
        ? "仅限当次事项/本分章口径，不得套用通用六领域或多年大运"
        : card.timing_unavailable_reason || "按本分章实际盘面数据作答，缺项标缺";
      crossChapterLines.push(
        `- ${chapterLabel}｜作用域：${pScope.label}${card.time_scale_label ? `｜时间尺度：${card.time_scale_label}` : ""}｜边界：${limit}`
      );
    });
  }

  const sanitizedAttached = params.skillId
    ? filterAttachedItemsForSession(params.attachedItems, params.reportId, params.skillId, params.contextJson)
    : [];
  const attachedLines: string[] = [];
  if (sanitizedAttached.length > 0) {
    const focusOrRules = sanitizedAttached.filter(
      (i) => i.kind === "chart_factor" || i.provenanceTier === "project_rule" || i.provenanceTier === "compiled_digest"
    );
    const verbatimQuotes = sanitizedAttached.filter(
      (i) =>
        i.kind === "classic_quote" &&
        i.provenanceTier !== "project_rule" &&
        i.provenanceTier !== "compiled_digest"
    );
    if (focusOrRules.length > 0) {
      attachedLines.push("", "## 已选盘面重点与整理释义（非古籍原文，请优先核查）");
      focusOrRules.forEach((i, idx) => {
        attachedLines.push(`${idx + 1}. ${i.label}：${i.detail}`);
      });
    }
    if (verbatimQuotes.length > 0) {
      attachedLines.push("", "## 已附带本体系古籍原文（带真实出处，请逐条核验）");
      verbatimQuotes.forEach((i, idx) => {
        attachedLines.push(`${idx + 1}. ${i.source ? `[${i.source}] ` : ""}${i.label}：「${i.detail}」`);
      });
    }
  }

  const lines: string[] = [
    `# 外部 AI 追问任务（${params.skillName} · ${preset.label}）`,
    "",
    "## 强制约束",
    "- 严格以此前提供的固定原盘数据为准，严禁重排、不得篡改盘面、严禁编造未给出的古籍原文。",
    "- 缺少对应数据或细节资料时必须明确标缺；全程仅用规范中文回答，使用短段落与分级标题。",
    boundaryLine,
    "",
    "## 追问指令",
    preset.instruction,
    params.originalQuestion ? `- 原始所问事项：${params.originalQuestion}` : "",
    params.transitDate ? `- 原分析日期基准：${params.transitDate}` : "",
    extra ? `- 本轮补充要求 / 指定主题或年份：${extra}` : "",
    ...crossChapterLines,
    ...attachedLines,
  ];

  if (pasted) {
    lines.push("", "## 上一轮外部 AI 原回答（供核查与续问）", pasted);
  }

  return lines.filter((l) => l !== "").join("\n");
}
