import { loadSettings } from "../storage";
import {
  buildCrossSystemPersonScope,
  filterAttachedItemsForSession,
} from "./guideExplainer/crossSystemGuided";
import { buildUnifiedPrompt, formatChartDataChinese, type RuleInjectionMode } from "./promptBuilder";
import { buildStructuredEnhancementBlock, resolvePromptCapabilities } from "./promptEnhancements";
import { computePromptFingerprint, type NineStepAuditReport } from "./promptNineStep";
import { estimatePromptStats, type PromptTextStats } from "./promptWorkspaceUtils";
import { loadSkillSystemPrompt } from "./skillLoader";
import type {
  AppSettings,
  ChatMessage,
  ClassicCitationMode,
  CrossSystemEvidenceCard,
  CrossSystemMode,
  KanxiangFeature,
  LifeDomainKey,
  PreferredAiChannel,
  PromptAttachedItem,
  PromptDepth,
  PromptExpression,
  PromptStance,
  ReportGuideContext,
  ToneMode,
} from "../types";

export function extractUrlHost(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  try {
    return new URL(trimmed).host.toLowerCase();
  } catch {
    return trimmed.replace(/^https?:\/\//i, "").split("/")[0].toLowerCase();
  }
}

/**
 * B01 & S1-RET-01: 切换服务商协议或域名时（含先清空 URL 再输入新域名），
 * 若目标域名与原绑定域名不同，清空旧 API Key 防止跨服务商误发密钥。
 */
export function resolveProviderSwitchKey(
  prev: { provider: string; baseUrl: string; apiKey: string; boundHost?: string },
  next: { provider: string; baseUrl: string }
): { apiKey: string; cleared: boolean } {
  if (!prev.apiKey.trim()) return { apiKey: "", cleared: false };
  const prevHost = extractUrlHost(prev.baseUrl) || (prev.boundHost || "").toLowerCase();
  const nextHost = extractUrlHost(next.baseUrl);
  if (prev.provider !== next.provider || (prevHost && nextHost && prevHost !== nextHost)) {
    return { apiKey: "", cleared: true };
  }
  return { apiKey: prev.apiKey, cleared: false };
}

function extractJsonBlock(text: string): string {
  const stripped = text.trim();
  const match = stripped.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
  if (match) return match[1];
  const s = stripped.indexOf("{");
  const e = stripped.lastIndexOf("}");
  if (s !== -1 && e > s) return stripped.slice(s, e + 1);
  return stripped;
}

async function callOpenAiCompat(
  baseUrl: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  userContent: string | Array<Record<string, unknown>>,
  jsonMode = false,
  externalSignal?: AbortSignal
): Promise<string> {
  if (!apiKey.trim()) {
    throw new Error("未配置个人 API Key：请先复制完整提示词使用外部 AI，或前往「我的 → AI 模型」填入个人 API Key");
  }
  const url = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userContent },
    ],
    temperature: 0.6,
  };
  if (jsonMode) {
    body.response_format = { type: "json_object" };
  }

  const controller = new AbortController();
  let abortedByExternal = false;
  const onExternalAbort = () => {
    abortedByExternal = true;
    controller.abort();
  };
  if (externalSignal) {
    if (externalSignal.aborted) {
      abortedByExternal = true;
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }
  const timer = setTimeout(() => controller.abort(), 120000);
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await resp.text();
    if (!resp.ok) {
      throw new Error(`API 请求失败 (${resp.status})：${text.slice(0, 220)}`);
    }
    const parsed = JSON.parse(text);
    return parsed?.choices?.[0]?.message?.content || "";
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") {
      if (abortedByExternal) {
        throw new Error("请求已取消");
      }
      throw new Error("大模型响应超时（120 秒），请检查网络后重试");
    }
    throw e;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

async function callGeminiDirect(
  baseUrl: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  parts: Array<Record<string, unknown>>,
  jsonMode = false,
  externalSignal?: AbortSignal
): Promise<string> {
  if (!apiKey.trim()) {
    throw new Error("未配置个人 Gemini API Key：请先复制完整提示词使用外部 AI，或前往「我的 → AI 模型」填入个人密钥");
  }
  const root = (baseUrl || "https://generativelanguage.googleapis.com").replace(/\/+$/, "");
  const url = `${root}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const payload: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: "user", parts }],
    generationConfig: jsonMode ? { responseMimeType: "application/json" } : {},
  };

  const controller = new AbortController();
  let abortedByExternal = false;
  const onExternalAbort = () => {
    abortedByExternal = true;
    controller.abort();
  };
  if (externalSignal) {
    if (externalSignal.aborted) {
      abortedByExternal = true;
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }
  const timer = setTimeout(() => controller.abort(), 120000);
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const text = await resp.text();
    if (!resp.ok) {
      throw new Error(`Gemini API 失败 (${resp.status})：${text.slice(0, 220)}`);
    }
    const parsed = JSON.parse(text);
    const outParts = parsed?.candidates?.[0]?.content?.parts || [];
    return outParts.map((p: { text?: string }) => p.text || "").join("");
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") {
      if (abortedByExternal) {
        throw new Error("请求已取消");
      }
      throw new Error("Gemini 响应超时（120 秒），请检查网络后重试");
    }
    throw e;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export interface BuiltinAiChannelStatus {
  configured: boolean;
  isOffline: boolean;
  provider: "openai_compat" | "gemini";
  model: string;
  host: string;
  channelLabel: string;
  preferredChannel: PreferredAiChannel;
  blockedReason?: string;
}

/**
 * V5-S4: 透明标识内置个人 Key 通道状态（绝不静默切换计费方或自动发送）
 */
export function getBuiltinAiChannelStatus(overrideSettings?: Partial<AppSettings>): BuiltinAiChannelStatus {
  const s: AppSettings = { ...loadSettings(), ...overrideSettings };
  const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
  const host =
    extractUrlHost(s.llmBaseUrl) ||
    (s.llmProvider === "gemini" ? "generativelanguage.googleapis.com" : "未设置域名");
  const model = (s.llmModel || "deepseek-chat").trim();
  const configured = Boolean(s.llmApiKey && s.llmApiKey.trim().length > 0);
  const preferredChannel: PreferredAiChannel =
    s.preferredAiChannel === "builtin_key" ? "builtin_key" : "external_copy";

  let blockedReason: string | undefined;
  if (isOffline) {
    blockedReason = "当前浏览器处于离线状态，无法直连内置 AI；可一键复制完整提示词，联网后粘贴到任意外部 AI。";
  } else if (!configured) {
    blockedReason = "尚未配置个人 API Key。你无需密钥即可一键复制提示词给外部 AI，或前往「设置 → AI 模型」填入个人密钥后使用内置解读。";
  }

  return {
    configured,
    isOffline,
    provider: s.llmProvider,
    model,
    host,
    channelLabel: configured
      ? `个人 API Key · ${model}（${host}）`
      : "未配置个人 API Key（推荐先复制给外部 AI）",
    preferredChannel,
    blockedReason,
  };
}

export const BUILTIN_EXACT_PROMPT_SYSTEM =
  "你是资深中文命理与术数分析师。请严格按照用户下方提供的固定盘面数据、适用章节边界与指令要求作答，严禁重排、不得篡改盘面、严禁编造古文，缺失数据必须明确标缺。";

export interface InterpretDirectParams {
  skillId: string;
  skillName?: string;
  question: string;
  contextJson: Record<string, unknown>;
  tone: ToneMode;
  ruleMode?: RuleInjectionMode;
  includeClassics?: boolean;
  includeSkillQuotes?: boolean;
  transitDate?: string;
  transitScope?: "natal_only" | "single_day" | "next_7_days";
  stance?: PromptStance;
  expression?: PromptExpression;
  depth?: PromptDepth;
  citationMode?: ClassicCitationMode;
  selectedDirections?: string[];
  perSystemDirections?: Record<string, string[]>;
  selectedDomains?: LifeDomainKey[];
  includeFiveYearTrend?: boolean;
  includeCoreAdvice?: boolean;
  crossSystemMode?: CrossSystemMode;
  attachedItems?: PromptAttachedItem[];
  reportId?: string;
  guideContext?: ReportGuideContext;
  /** U08 & V5-S4: 预览区/编辑区确认后的完整提示词稿件，保证预览 = 复制 = 内置发送 100% 一致 */
  customEditedPrompt?: string;
  signal?: AbortSignal;
}

export interface PreparedBuiltinSendPayload {
  systemPrompt: string;
  userPrompt: string;
  /** 面向用户展示与校验的完整提示词（与预览、复制逐字一致） */
  previewText: string;
  fingerprint: string;
  stats: PromptTextStats;
  isEdited: boolean;
  channel: BuiltinAiChannelStatus;
  nineStepCheck?: NineStepAuditReport;
}

/**
 * V5-S4: 统一解析内置 AI 发送前载荷，确保预览、复制与内置发送文本逐字一致
 */
export async function resolveBuiltinAiSendPayload(
  params: InterpretDirectParams
): Promise<PreparedBuiltinSendPayload> {
  const channel = getBuiltinAiChannelStatus();
  const edited = params.customEditedPrompt?.trim();
  if (edited) {
    return {
      systemPrompt: BUILTIN_EXACT_PROMPT_SYSTEM,
      userPrompt: edited,
      previewText: edited,
      fingerprint: computePromptFingerprint(edited),
      stats: estimatePromptStats(edited),
      isEdited: true,
      channel,
    };
  }

  const built = await buildUnifiedPrompt({
    skillId: params.skillId,
    skillName: params.skillName || params.skillId,
    question: params.question,
    contextJson: params.contextJson,
    tone: params.tone,
    ruleMode: params.ruleMode ?? "matched",
    includeClassics: params.includeClassics,
    includeSkillQuotes: params.includeSkillQuotes,
    transitDate: params.transitDate,
    transitScope: params.transitScope,
    stance: params.stance,
    expression: params.expression,
    depth: params.depth,
    citationMode: params.citationMode,
    selectedDirections: params.selectedDirections,
    perSystemDirections: params.perSystemDirections,
    selectedDomains: params.selectedDomains,
    includeFiveYearTrend: params.includeFiveYearTrend,
    includeCoreAdvice: params.includeCoreAdvice,
    crossSystemMode: params.crossSystemMode,
    attachedItems: params.attachedItems,
    reportId: params.reportId,
    guideContext: params.guideContext,
  });

  return {
    systemPrompt: BUILTIN_EXACT_PROMPT_SYSTEM,
    userPrompt: built.fullStandalonePrompt,
    previewText: built.fullStandalonePrompt,
    fingerprint: computePromptFingerprint(built.fullStandalonePrompt),
    stats: built.stats,
    isEdited: false,
    channel,
    nineStepCheck: built.nineStepCheck,
  };
}

export async function testLlmConnection(overrideSettings?: Partial<AppSettings>): Promise<string> {
  // B02: 临时测试直接读取传入草稿（不写入 localStorage），避免 401 或测试失败覆盖已保存的有效配置
  const s: AppSettings = { ...loadSettings(), ...overrideSettings };
  if (s.llmProvider === "gemini") {
    const reply = await callGeminiDirect(
      s.llmBaseUrl,
      s.llmApiKey,
      s.llmModel,
      "你是连接测试助手。",
      [{ text: "请只回复：OK" }]
    );
    return `Gemini (${s.llmModel}) 连通成功：${reply.trim().slice(0, 30)}`;
  }
  const reply = await callOpenAiCompat(
    s.llmBaseUrl,
    s.llmApiKey,
    s.llmModel,
    "你是连接测试助手。",
    "请只回复：OK"
  );
  return `${s.llmModel} 连通成功：${reply.trim().slice(0, 30)}`;
}

export async function interpretChartOrCastDirect(params: InterpretDirectParams): Promise<string> {
  const s = loadSettings();
  const payload = await resolveBuiltinAiSendPayload(params);
  if (s.llmProvider === "gemini") {
    return callGeminiDirect(
      s.llmBaseUrl,
      s.llmApiKey,
      s.llmModel,
      payload.systemPrompt,
      [{ text: payload.userPrompt }],
      false,
      params.signal
    );
  }
  return callOpenAiCompat(
    s.llmBaseUrl,
    s.llmApiKey,
    s.llmModel,
    payload.systemPrompt,
    payload.userPrompt,
    false,
    params.signal
  );
}

export interface ResolvedVisionTarget {
  ok: boolean;
  provider: "openai_compat" | "gemini";
  baseUrl: string;
  apiKey: string;
  model: string;
  label: string;
  isDedicatedVision: boolean;
  error?: string;
}

/**
 * B12: 发送图片前明确解析实际目标视觉服务商。
 * 若独立视觉配置填写不全（仅填了部分字段），严禁静默转发给主模型。
 */
export function resolveVisionTarget(s: AppSettings): ResolvedVisionTarget {
  const vUrl = (s.visionBaseUrl || "").trim();
  const vKey = (s.visionApiKey || "").trim();
  const vModel = (s.visionModel || "").trim();
  const filledCount = [vUrl, vKey, vModel].filter(Boolean).length;

  if (filledCount > 0 && filledCount < 3) {
    return {
      ok: false,
      provider: "openai_compat",
      baseUrl: vUrl,
      apiKey: vKey,
      model: vModel,
      label: "独立视觉配置不完整",
      isDedicatedVision: true,
      error: "独立视觉模型配置不完整（需同时填写视觉 Base URL、视觉 API Key 与视觉模型名称），已阻止静默转发到主模型，请补全或清空独立视觉配置后重试。",
    };
  }

  if (filledCount === 3) {
    return {
      ok: true,
      provider: "openai_compat",
      baseUrl: vUrl,
      apiKey: vKey,
      model: vModel,
      label: `独立视觉模型：${vModel}（${extractUrlHost(vUrl) || vUrl}）`,
      isDedicatedVision: true,
    };
  }

  if (s.llmProvider === "gemini") {
    return {
      ok: true,
      provider: "gemini",
      baseUrl: s.llmBaseUrl,
      apiKey: s.llmApiKey,
      model: s.llmModel,
      label: `主模型 Gemini：${s.llmModel}（${extractUrlHost(s.llmBaseUrl) || "generativelanguage.googleapis.com"}）`,
      isDedicatedVision: false,
    };
  }

  if (s.llmBaseUrl.includes("deepseek")) {
    return {
      ok: false,
      provider: "openai_compat",
      baseUrl: s.llmBaseUrl,
      apiKey: s.llmApiKey,
      model: s.llmModel,
      label: `主模型 ${s.llmModel}（不支持识图）`,
      isDedicatedVision: false,
      error: "DeepSeek 官方接口暂不支持识图。请在右上角 ⚙️ 设置的「独立视觉看相模型」中完整填写通义千问（qwen-vl-max）、智谱（glm-4v-plus）或切换 Gemini。",
    };
  }

  return {
    ok: true,
    provider: "openai_compat",
    baseUrl: s.llmBaseUrl,
    apiKey: s.llmApiKey,
    model: s.llmModel,
    label: `主模型：${s.llmModel}（${extractUrlHost(s.llmBaseUrl) || s.llmBaseUrl}）`,
    isDedicatedVision: false,
  };
}

function getFollowupToneConstraint(tone: ToneMode): string {
  if (tone === "academic_cited") {
    return "【追问风格约束：学术溯源】必须逐条给出盘面结构与可核验古籍/理法依据；未提供原文或盘面缺项时必须明确标缺，严禁编造古文或模糊概括。";
  }
  if (tone === "brutal_honest") {
    return "【追问风格约束：纯挑短板】跳过客套，直指与本轮追问相关的盘面短板、阻力与决策风险，不为迎合风格编造无依据风险。";
  }
  return "【追问风格约束：平衡客观】结合原盘依据兼顾优势与风险，给出务实、克制、可核实落地的现实建议。";
}

export interface FollowupDirectParams {
  reportId?: string;
  skillId: string;
  contextJson: Record<string, unknown>;
  history: ChatMessage[];
  message: string;
  tone: ToneMode;
  originalQuestion?: string;
  readingSummary?: string;
  transitDate?: string;
  transitScope?: "natal_only" | "single_day" | "next_7_days";
  crossSystemMode?: CrossSystemMode;
  attachedItems?: PromptAttachedItem[];
  signal?: AbortSignal;
}

export async function resolveBuiltinFollowupPayload(
  params: FollowupDirectParams
): Promise<PreparedBuiltinSendPayload> {
  const s = loadSettings();
  const channel = getBuiltinAiChannelStatus(s);
  const baseSysPrompt = await loadSkillSystemPrompt(params.skillId, params.tone);
  const toneConstraint = getFollowupToneConstraint(params.tone);
  const anchorYear = Number((params.transitDate || "").slice(0, 4)) || new Date().getFullYear();
  const isCross = params.skillId === "cross-system";
  const cap = resolvePromptCapabilities(params.skillId, params.contextJson, {
    anchorYear,
    question: params.message || params.originalQuestion,
  });
  const timingGuard = isCross
    ? "【合参分章与防串用约束】严格按照各分章独立核查，严禁跨体系补数据、不得把双人对象混入单人或事件分章、严禁把整理释义或项目规则冒充古籍原文，缺项必须明确标缺。"
    : !cap.allowFiveYearTrend
    ? cap.purpose === "natal_birth"
      ? "【运限边界约束】当前盘面运限区间未完整覆盖基准年前后 5 年，追问中严禁强行推演或补造前后 5 年走势。"
      : "【适用范围约束】本轮追问仅围绕当前所问事项与本门盘面既有信息展开，紧扣本体系口径、关键条件与针对性建议，严禁擅自扩写无关领域、超出盘面依据的长周期推演或混入其他体系术语。"
    : cap.shortTermQuestionDetected
    ? "【时间尺度约束】本轮追问偏向单一短期事件，请聚焦所问事项与当下节点，不要默认发散至长周期。"
    : "";
  const sysPrompt =
    s.language === "zh-TW"
      ? `${baseSysPrompt}\n\n${toneConstraint}${timingGuard ? `\n${timingGuard}` : ""}\n\n【輸出語言要求】請全程使用規範繁體中文（繁體中文）撰寫回覆。`
      : `${baseSysPrompt}\n\n${toneConstraint}${timingGuard ? `\n${timingGuard}` : ""}`;
  const histText = params.history
    .slice(-10)
    .map((m) => `${m.role === "user" ? "用户" : "命理师"}：${m.content}`)
    .join("\n");

  const scopeLabel =
    params.transitScope === "next_7_days"
      ? "未来 7 日逐日"
      : params.transitScope === "natal_only"
      ? "仅本命/原卦"
      : "当日流日";

  const sanitizedAttached = filterAttachedItemsForSession(
    params.attachedItems,
    params.reportId,
    params.skillId,
    params.contextJson
  );
  const attachedFocuses = sanitizedAttached.filter(
    (i) => i.kind === "chart_factor" || i.provenanceTier === "project_rule" || i.provenanceTier === "compiled_digest"
  );
  const attachedQuotes = sanitizedAttached.filter(
    (i) =>
      i.kind === "classic_quote" &&
      i.provenanceTier !== "project_rule" &&
      i.provenanceTier !== "compiled_digest"
  );
  const attachedContextBlock =
    attachedFocuses.length > 0 || attachedQuotes.length > 0
      ? [
          "【用户选定分析重点与引文依据（本轮追问请延续参考；整理释义/项目规则与古籍原文已分层）】",
          ...attachedFocuses.map((i, idx) => `- [重点/释义 ${idx + 1}] ${i.label}：${i.detail}`),
          ...attachedQuotes.map(
            (i, idx) => `- [古籍原文 ${idx + 1}] ${i.source ? `[${i.source}] ` : ""}${i.label}：「${i.detail}」`
          ),
        ].join("\n")
      : "";

  let lockedChartBlock: string;
  if (isCross && Array.isArray((params.contextJson as { evidence_cards?: unknown })?.evidence_cards)) {
    const cards = (params.contextJson as { evidence_cards: CrossSystemEvidenceCard[] }).evidence_cards;
    const scopeLines = cards.map((card, idx) => {
      const pScope = buildCrossSystemPersonScope(card);
      const chapterLabel = card.chapter_title
        ? `分章 ${idx + 1}：${card.chapter_title}（${card.system_name}）`
        : `分盘 ${idx + 1}：${card.system_name}`;
      return `- ${chapterLabel}｜作用域：${pScope.label}${card.forbid_natal_life_domains ? "｜严禁套用通用六领域与多年大运" : ""}`;
    });
    const compactCtx = {
      ...params.contextJson,
      evidence_cards: cards.map(({ sub_context: _omitSub, ...rest }) => rest),
    };
    lockedChartBlock = [
      "【合参分章作用域与独立证据（严禁跨体系或跨人物混用，严禁重排）】",
      ...scopeLines,
      "",
      formatChartDataChinese("cross-system", params.contextJson),
      "```json",
      JSON.stringify(compactCtx).slice(0, 12000),
      "```",
    ].join("\n");
  } else {
    lockedChartBlock = [
      "【已锁定的原始确定性盘面/卦象数据（严禁重排、严禁改卦）】",
      "```json",
      JSON.stringify(params.contextJson).slice(0, 12000),
      "```",
    ].join("\n");
  }

  const userPrompt = [
    `当前追问模块：${params.skillId}`,
    params.originalQuestion ? `原始提问：${params.originalQuestion}` : "",
    params.transitDate ? `分析基准日期与范围：${params.transitDate}（${scopeLabel}）` : "",
    params.readingSummary ? `【已有报告解读依据摘要】\n${params.readingSummary.slice(0, 1200)}` : "",
    attachedContextBlock,
    lockedChartBlock,
    histText ? `\n【历史对话】\n${histText}\n` : "",
    `【本轮用户追问】\n${params.message}`,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    systemPrompt: sysPrompt,
    userPrompt,
    previewText: userPrompt,
    fingerprint: computePromptFingerprint(userPrompt),
    stats: estimatePromptStats(userPrompt),
    isEdited: false,
    channel,
  };
}

export async function sendFollowupDirect(params: FollowupDirectParams): Promise<string> {
  const s = loadSettings();
  const payload = await resolveBuiltinFollowupPayload(params);
  if (s.llmProvider === "gemini") {
    return callGeminiDirect(
      s.llmBaseUrl,
      s.llmApiKey,
      s.llmModel,
      payload.systemPrompt,
      [{ text: payload.userPrompt }],
      false,
      params.signal
    );
  }
  return callOpenAiCompat(
    s.llmBaseUrl,
    s.llmApiKey,
    s.llmModel,
    payload.systemPrompt,
    payload.userPrompt,
    false,
    params.signal
  );
}

export interface KanxiangApiResult {
  image_valid: boolean;
  retake_advice: string;
  annotations: KanxiangFeature[];
  report_markdown: string;
}

export async function analyzeKanxiangDirect(params: {
  type: string;
  focus: string;
  imagesBase64: string[];
  tone: ToneMode;
}): Promise<KanxiangApiResult> {
  const s = loadSettings();
  const refKey =
    params.type === "face"
      ? "kanxiang-face"
      : params.type === "guxiang"
      ? "kanxiang-guxiang"
      : params.type === "tixiang"
      ? "kanxiang-tixiang"
      : "kanxiang-palm";

  const baseSysPrompt = await loadSkillSystemPrompt("tenpai-kanxiang", params.tone, refKey);
  const kanxiangEnhancement = buildStructuredEnhancementBlock({
    skillId: "tenpai-kanxiang",
    question: params.focus || "综合观察",
    contextJson: { type: params.type },
    anchorYear: new Date().getFullYear(),
  });
  const sysPrompt =
    s.language === "zh-TW"
      ? `${baseSysPrompt}\n\n${kanxiangEnhancement}\n\n【輸出語言要求】JSON 中的 label、detail、retake_advice、report_markdown 全部使用規範繁體中文撰寫。`
      : `${baseSysPrompt}\n\n${kanxiangEnhancement}`;
  const instruction = [
    `分析类型：${params.type}`,
    `图片数量：${params.imagesBase64.length}`,
    `用户关注重点：${params.focus || "综合观察"}`,
    "请严格只返回一个 JSON 对象，包含字段：",
    '{"image_valid": true/false, "retake_advice": "不达标时的重拍建议", "annotations": [{"label": "4-8字中文短标签", "anchor_xy": [x(0-1000), y(0-1000)], "image_index": 0, "detail": "客观形态观察与相术寓意"}], "report_markdown": "先分部位后总评的中文 Markdown 报告（文末注明仅供参考不做医疗诊断）"}',
  ].join("\n");

  const target = resolveVisionTarget(s);
  if (!target.ok) {
    throw new Error(target.error || "视觉模型配置不可用");
  }
  let rawJson = "";

  if (target.provider === "gemini") {
    const parts: Array<Record<string, unknown>> = [{ text: instruction }];
    params.imagesBase64.forEach((b64) => {
      parts.push({ inlineData: { mimeType: "image/jpeg", data: b64 } });
    });
    rawJson = await callGeminiDirect(target.baseUrl, target.apiKey, target.model, sysPrompt, parts, true);
  } else {
    const blocks: Array<Record<string, unknown>> = [{ type: "text", text: instruction }];
    params.imagesBase64.forEach((b64) => {
      blocks.push({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${b64}` } });
    });
    rawJson = await callOpenAiCompat(target.baseUrl, target.apiKey, target.model, sysPrompt, blocks, true);
  }

  const parsed = JSON.parse(extractJsonBlock(rawJson));
  return {
    image_valid: Boolean(parsed.image_valid ?? true),
    retake_advice: String(parsed.retake_advice || ""),
    annotations: Array.isArray(parsed.annotations) ? parsed.annotations : [],
    report_markdown: String(parsed.report_markdown || ""),
  };
}

export async function analyzeVedicImageDirect(params: {
  imageBase64: string;
  question: string;
  tone: ToneMode;
}): Promise<string> {
  const s = loadSettings();
  const baseSysPrompt = await loadSkillSystemPrompt("vedic-reader", params.tone);
  const vedicEnhancement = buildStructuredEnhancementBlock({
    skillId: "vedic-reader",
    question: params.question || "请做全面专业解析",
    contextJson: { source: "uploaded_chart_image" },
    anchorYear: new Date().getFullYear(),
  });
  const sysPrompt =
    s.language === "zh-TW"
      ? `${baseSysPrompt}\n\n${vedicEnhancement}\n\n【輸出語言要求】請全程使用規範繁體中文（繁體中文）撰寫完整解讀。`
      : `${baseSysPrompt}\n\n${vedicEnhancement}`;
  const text = `用户需求：${params.question}\n请提取该吠陀星盘截图中的上升、行星落座、星宿、D1/D9 与大运信息并给出结构化中文解读。`;

  const target = resolveVisionTarget(s);
  if (!target.ok) {
    throw new Error(target.error || "吠陀星盘识图需要可用的视觉模型配置");
  }
  if (target.provider === "gemini") {
    return callGeminiDirect(target.baseUrl, target.apiKey, target.model, sysPrompt, [
      { text },
      { inlineData: { mimeType: "image/jpeg", data: params.imageBase64 } },
    ]);
  }
  return callOpenAiCompat(target.baseUrl, target.apiKey, target.model, sysPrompt, [
    { type: "text", text },
    { type: "image_url", image_url: { url: `data:image/jpeg;base64,${params.imageBase64}` } },
  ]);
}
