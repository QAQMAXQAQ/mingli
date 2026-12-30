import type {
  CrossSystemEvidenceCard,
  CrossSystemPersonSummary,
  PromptAttachedItem,
  PromptAttachmentProvenanceTier,
} from "../../types";
import {
  extractGuidedPilotOverview,
  getGuidedModuleSpec,
  resolveGuidedPilotFocusDetail,
} from "./registry";
import { detectPilotQuestionIntent, INTENT_LABELS } from "./shared";
import {
  GUIDED_EXPLAINER_DEFERRED_SKILL_IDS,
  type GuidedPilotFocus,
  type GuidedPilotFocusDetail,
  type PilotQuestionIntent,
} from "./types";

const DEFERRED_SET = new Set<string>(GUIDED_EXPLAINER_DEFERRED_SKILL_IDS);
const PAIR_SYSTEM_IDS = new Set<string>(["xiuyao-hehun", "vedic-synastry"]);

function stableStringify(value: unknown, depth = 0): string {
  if (depth > 8) return '"[max-depth]"';
  if (value === null) return "null";
  const t = typeof value;
  if (t === "number") return Number.isFinite(value) ? String(value) : "null";
  if (t === "boolean") return value ? "true" : "false";
  if (t === "string") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableStringify(v, depth + 1)).join(",")}]`;
  }
  if (t === "object") {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k], depth + 1)}`).join(",")}}`;
  }
  return "null";
}

/** 轻量确定性盘面内容指纹（FNV-1a 双 32 位哈希），用于检测同报告同 ID 换数据 */
export function computeStableContextHash(ctx: Record<string, unknown> | null | undefined): string {
  if (!ctx || typeof ctx !== "object" || Array.isArray(ctx)) return "";
  const str = stableStringify(ctx);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

function isValidPersonSummary(p: CrossSystemPersonSummary | undefined | null): boolean {
  if (!p || typeof p !== "object") return false;
  const hasName = typeof p.name === "string" && p.name.trim().length > 0;
  const hasDate = typeof p.solar_date === "string" && p.solar_date.trim().length > 0;
  return hasName && hasDate;
}

export function validateCrossSystemSubCardIdentity(card: CrossSystemEvidenceCard): {
  valid: boolean;
  reason?: string;
} {
  const isPair = card.person_scope === "pair_ab" || PAIR_SYSTEM_IDS.has(card.system_id);
  if (isPair) {
    const hasA = isValidPersonSummary(card.person_a);
    const hasB = isValidPersonSummary(card.person_b);
    if (!hasA || !hasB) {
      const missing = !hasA && !hasB ? "甲乙双方" : !hasA ? "甲方" : "乙方";
      return {
        valid: false,
        reason: `双人合盘缺少完整的${missing}身份资料（姓名或出生日期缺失），已禁用智能讲解与古籍引用，不生成虚拟重点。`,
      };
    }
    if (
      card.person_a?.profileId &&
      card.person_b?.profileId &&
      card.person_a.profileId.trim() === card.person_b.profileId.trim()
    ) {
      return {
        valid: false,
        reason: "双人合盘检测到甲乙双方指向同一档案，已禁用智能讲解与古籍引用。",
      };
    }
    return { valid: true };
  }
  if (card.person_scope === "single_a") {
    if (!isValidPersonSummary(card.person_a)) {
      return {
        valid: false,
        reason: "单人本命分盘缺少有效的甲方身份资料（姓名或出生日期缺失），已禁用智能讲解与古籍引用。",
      };
    }
  }
  return { valid: true };
}

function getValidatedSubCardContext(
  card: CrossSystemEvidenceCard,
  question?: string
): {
  valid: boolean;
  status: "ready" | "empty_chart" | "deferred" | "unsupported";
  reason?: string;
  subCtx: Record<string, unknown> | null;
  subContextHash: string;
  singleOverview: ReturnType<typeof extractGuidedPilotOverview>;
} {
  if (DEFERRED_SET.has(card.system_id)) {
    return {
      valid: false,
      status: "deferred",
      reason: "命宇综合当前处于暂缓冻结状态，不计入智能重点提取。",
      subCtx: null,
      subContextHash: "",
      singleOverview: null,
    };
  }
  const spec = getGuidedModuleSpec(card.system_id);
  if (!spec) {
    return {
      valid: false,
      status: "unsupported",
      reason: "该子体系尚未纳入智能结构化讲解范围，已按无据不编原则保持空白。",
      subCtx: null,
      subContextHash: "",
      singleOverview: null,
    };
  }
  const identityCheck = validateCrossSystemSubCardIdentity(card);
  if (!identityCheck.valid) {
    return {
      valid: false,
      status: "empty_chart",
      reason: identityCheck.reason,
      subCtx: null,
      subContextHash: "",
      singleOverview: null,
    };
  }
  const subCtx =
    card.sub_context && typeof card.sub_context === "object" && !Array.isArray(card.sub_context)
      ? card.sub_context
      : null;
  if (!subCtx || Object.keys(subCtx).length === 0) {
    return {
      valid: false,
      status: "empty_chart",
      reason:
        "该分盘缺少有效结构化子盘字段（空对象、旧版合参记录或资料不足），已按「无据不编」原则禁用智能讲解与古籍引用，不生成虚拟重点。",
      subCtx: null,
      subContextHash: "",
      singleOverview: null,
    };
  }
  const singleOverview = extractGuidedPilotOverview(card.system_id, subCtx, question);
  const rawFocuses = singleOverview?.focuses || [];
  if (rawFocuses.length === 0) {
    return {
      valid: false,
      status: "empty_chart",
      reason:
        singleOverview?.emptyChartNotice ||
        "当前子盘缺少可识别的结构化字段，已禁用智能讲解与古籍引用，不生成虚拟重点。",
      subCtx: null,
      subContextHash: "",
      singleOverview,
    };
  }
  return {
    valid: true,
    status: "ready",
    subCtx,
    subContextHash: computeStableContextHash(subCtx),
    singleOverview,
  };
}

export interface CrossSystemPersonScopeInfo {
  scope: NonNullable<CrossSystemEvidenceCard["person_scope"]> | "unspecified";
  key: string;
  label: string;
  detailLine: string;
  isSameNamePair: boolean;
}

export interface CrossSystemSubChartGuidedOverview {
  subCardId: string;
  chapterIndex: number;
  systemId: string;
  systemName: string;
  chapterTitle?: string;
  responsibility?: string;
  timeScaleLabel?: string;
  forbidNatalLifeDomains: boolean;
  personScope: CrossSystemPersonScopeInfo;
  castMetaLabel?: string;
  status: "ready" | "empty_chart" | "deferred" | "unsupported";
  focuses: GuidedPilotFocus[];
  emptyChartNotice?: string;
  provenanceScopeNote: string;
  subContext: Record<string, unknown> | null;
  card: CrossSystemEvidenceCard;
}

export interface CrossSystemGuidedOverview {
  reportId?: string;
  questionIntent: PilotQuestionIntent;
  questionIntentLabel: string;
  subCharts: CrossSystemSubChartGuidedOverview[];
  totalFocusCount: number;
  provenanceScopeNote: string;
}

function fmtPersonTag(
  rolePrefix: "甲" | "乙",
  p: CrossSystemPersonSummary,
  forceDisambiguate: boolean
): string {
  const idTail = p.profileId ? p.profileId.slice(-6) : "";
  const timePart = [p.solar_date, p.time_str, p.timezone].filter(Boolean).join(" ");
  if (forceDisambiguate) {
    return `${rolePrefix}方：${p.name}（${timePart || idTail || rolePrefix}）`;
  }
  return `${rolePrefix}方：${p.name}${timePart ? `（${timePart}）` : ""}`;
}

function fmtPersonKeyPart(p: CrossSystemPersonSummary | undefined): string {
  if (!p) return "none";
  return [
    p.profileId || "",
    p.name || "",
    p.solar_date || "",
    p.time_str || "",
    p.timezone || "",
    p.dst_preference || "",
  ]
    .join("|")
    .replace(/\s+/g, "_");
}

export function buildCrossSystemPersonScope(
  card: CrossSystemEvidenceCard
): CrossSystemPersonScopeInfo {
  const scope = card.person_scope || "unspecified";
  if (scope === "pair_ab") {
    const a = card.person_a;
    const b = card.person_b;
    const sameName = Boolean(a && b && a.name.trim() && a.name.trim() === b.name.trim());
    const key = `pair_ab::${fmtPersonKeyPart(a)}::${fmtPersonKeyPart(b)}`;
    const labelA = a ? fmtPersonTag("甲", a, sameName) : "甲方：待补资料";
    const labelB = b ? fmtPersonTag("乙", b, sameName) : "乙方：待补资料";
    return {
      scope,
      key,
      label: sameName ? `双人合盘（同名区分）· ${labelA} × ${labelB}` : `双人合盘 · ${labelA} × ${labelB}`,
      detailLine: `${labelA} ｜ ${labelB}`,
      isSameNamePair: sameName,
    };
  }
  if (scope === "single_a") {
    const a = card.person_a;
    const key = `single_a::${fmtPersonKeyPart(a)}`;
    const labelA = a ? fmtPersonTag("甲", a, false) : "单人本盘（甲方）";
    return {
      scope,
      key,
      label: `单人 · ${labelA}`,
      detailLine: labelA,
      isSameNamePair: false,
    };
  }
  if (scope === "environment_only") {
    return {
      scope,
      key: "environment_only",
      label: "空间环境 · 仅依实测坐向与元运（不混入个人生辰）",
      detailLine: "空间环境分析（与个人生辰隔离）",
      isSameNamePair: false,
    };
  }
  if (scope === "date_only") {
    return {
      scope,
      key: "date_only",
      label: "择日区间 · 仅依实填事项与起止日期（不混入个人生辰）",
      detailLine: "择日黄历区间（与个人生辰隔离）",
      isSameNamePair: false,
    };
  }
  if (scope === "macro_year") {
    return {
      scope,
      key: "macro_year",
      label: "宏观流年 · 仅依目标年份（不替代个人本命）",
      detailLine: "宏观年份推演（不替代个人本命）",
      isSameNamePair: false,
    };
  }
  if (scope === "event_only") {
    const castKey = card.cast_meta
      ? `${card.cast_meta.cast_time || ""}|${card.cast_meta.cast_timezone || ""}`
      : "instant";
    return {
      scope,
      key: `event_only::${castKey.replace(/\s+/g, "_")}`,
      label: "单事起课 · 仅依当次起盘证据（不混入个人生辰）",
      detailLine: card.cast_meta?.cast_time
        ? `起课时刻：${card.cast_meta.cast_time}${card.cast_meta.cast_timezone ? `（${card.cast_meta.cast_timezone}）` : ""}`
        : "当次起课事件（不混入个人生辰）",
      isSameNamePair: false,
    };
  }
  return {
    scope: "unspecified",
    key: `legacy::${card.system_id}`,
    label: `分盘 · ${card.system_name}`,
    detailLine: card.system_name,
    isSameNamePair: false,
  };
}

export function getCrossSystemSubCardId(card: CrossSystemEvidenceCard, idx: number): string {
  return card.sub_card_id && card.sub_card_id.trim()
    ? card.sub_card_id.trim()
    : `sub_${idx}_${card.system_id}`;
}

export function extractCrossSystemGuidedOverview(
  contextJson: Record<string, unknown> | undefined | null,
  question?: string,
  reportId?: string
): CrossSystemGuidedOverview | null {
  if (!contextJson || typeof contextJson !== "object" || Array.isArray(contextJson)) {
    return null;
  }
  const rawCards = (contextJson as { evidence_cards?: unknown }).evidence_cards;
  if (!Array.isArray(rawCards)) {
    return null;
  }
  const cards = rawCards.filter(
    (c): c is CrossSystemEvidenceCard =>
      Boolean(c) &&
      typeof c === "object" &&
      !Array.isArray(c) &&
      typeof (c as CrossSystemEvidenceCard).system_id === "string" &&
      (c as CrossSystemEvidenceCard).system_id.trim().length > 0
  );
  if (cards.length === 0) {
    return null;
  }

  const intent = detectPilotQuestionIntent(question);
  const subCharts: CrossSystemSubChartGuidedOverview[] = cards.map((card, idx) => {
    const subCardId = getCrossSystemSubCardId(card, idx);
    const personScope = buildCrossSystemPersonScope(card);
    const castMetaLabel = card.cast_meta
      ? [
          card.cast_meta.cast_time ? `起课：${card.cast_meta.cast_time}` : "",
          card.cast_meta.cast_timezone ? `时区：${card.cast_meta.cast_timezone}` : "",
          card.cast_meta.dst_preference === "earlier"
            ? "夏令时重叠第一次"
            : card.cast_meta.dst_preference === "later"
            ? "夏令时重叠第二次"
            : "",
          card.cast_meta.city ? `地点：${card.cast_meta.city}` : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : undefined;

    const validation = getValidatedSubCardContext(card, question);
    const spec = getGuidedModuleSpec(card.system_id);

    if (!validation.valid || !validation.subCtx || !validation.singleOverview) {
      return {
        subCardId,
        chapterIndex: idx,
        systemId: card.system_id,
        systemName: card.system_name || card.system_id,
        chapterTitle: card.chapter_title,
        responsibility: card.responsibility,
        timeScaleLabel: card.time_scale_label,
        forbidNatalLifeDomains: Boolean(card.forbid_natal_life_domains),
        personScope,
        castMetaLabel,
        status: validation.status,
        focuses: [],
        emptyChartNotice: validation.reason,
        provenanceScopeNote:
          validation.status === "deferred"
            ? "暂缓模块不生成智能重点或古籍引文。"
            : validation.status === "unsupported"
            ? "未适配子体系不编造重点或古籍引文。"
            : spec?.provenanceScopeNote || "无效子盘不编造重点或古籍引文。",
        subContext: null,
        card,
      };
    }

    const subCtx = validation.subCtx;
    const subContextHash = validation.subContextHash;
    const rawFocuses = validation.singleOverview.focuses;
    const chapterTag = card.chapter_title
      ? `分章${idx + 1}·${card.chapter_title}`
      : `分盘${idx + 1}·${card.system_name}`;
    const shortPersonTag =
      personScope.scope === "pair_ab"
        ? personScope.isSameNamePair
          ? `双人(甲:${card.person_a?.name || ""}[${card.person_a?.solar_date || ""}] × 乙:${card.person_b?.name || ""}[${card.person_b?.solar_date || ""}])`
          : `双人(${card.person_a?.name || "甲"}×${card.person_b?.name || "乙"})`
        : personScope.scope === "single_a" && card.person_a
        ? `甲方:${card.person_a.name}`
        : "";

    const scopedFocuses: GuidedPilotFocus[] = rawFocuses.map((f) => {
      const scopedFocusId = `cs_${subCardId}_${f.id}`;
      const attachId = `cs_focus_${reportId ? `${reportId}_` : ""}${subCardId}_${personScope.key}_${f.attachPayload.id}`;
      return {
        ...f,
        id: scopedFocusId,
        attachPayload: {
          ...f.attachPayload,
          id: attachId,
          kind: "chart_factor",
          label: `[${chapterTag}${shortPersonTag ? ` · ${shortPersonTag}` : ""}] ${f.attachPayload.label}`,
          moduleId: card.system_id,
          reportId,
          subCardId,
          systemId: card.system_id,
          systemName: card.system_name,
          chapterTitle: card.chapter_title,
          personScopeKey: personScope.key,
          personScopeLabel: personScope.label,
          subContextHash,
          provenanceTier: "chart_factor",
        },
      };
    });

    return {
      subCardId,
      chapterIndex: idx,
      systemId: card.system_id,
      systemName: card.system_name || card.system_id,
      chapterTitle: card.chapter_title,
      responsibility: card.responsibility,
      timeScaleLabel: card.time_scale_label,
      forbidNatalLifeDomains: Boolean(card.forbid_natal_life_domains),
      personScope,
      castMetaLabel,
      status: "ready",
      focuses: scopedFocuses,
      emptyChartNotice: undefined,
      provenanceScopeNote: spec!.provenanceScopeNote,
      subContext: subCtx,
      card,
    };
  });

  const totalFocusCount = subCharts.reduce((acc, s) => acc + s.focuses.length, 0);

  return {
    reportId,
    questionIntent: intent,
    questionIntentLabel: INTENT_LABELS[intent],
    subCharts,
    totalFocusCount,
    provenanceScopeNote:
      "合参智能讲解严格按各子盘实际字段独立提取重点与核验本体系古籍，单人与双人作用域隔离，原典原文与整理释义/项目规则分层展示，严禁跨体系或跨人物混用。",
  };
}

export async function resolveCrossSystemFocusDetail(
  subChart: CrossSystemSubChartGuidedOverview,
  focus: GuidedPilotFocus,
  question?: string
): Promise<GuidedPilotFocusDetail> {
  if (subChart.status !== "ready" || !subChart.subContext) {
    return {
      focus,
      matched: false,
      hasVerbatimOriginal: false,
      hasCompiledDigest: false,
      hasProjectRules: false,
      fullBookExcerpts: [],
      verifiedOriginals: [],
      compiledDigests: [],
      skillQuotes: [],
      projectRules: [],
      noMatchNotice: "当前子盘无有效结构化盘面或身份资料不完整，已禁用讲解与古籍引用。",
    };
  }
  return resolveGuidedPilotFocusDetail(focus, subChart.subContext, question);
}

/**
 * 绑定重点或引文条目到当前报告、子盘、人物作用域与出处层级，
 * 确保项目整理规则与整理释义绝不伪装成逐字古籍原文。
 */
export function bindAttachedItemToScope(
  item: PromptAttachedItem,
  scope: {
    reportId?: string;
    subCard?: CrossSystemEvidenceCard;
    subCardIndex?: number;
    systemId?: string;
    systemName?: string;
  }
): PromptAttachedItem {
  const isProjectRule =
    item.provenanceTier === "project_rule" || item.id.startsWith("project_rule_");
  const isCompiledDigest =
    item.provenanceTier === "compiled_digest" ||
    item.label.includes("整理释义") ||
    item.label.includes("整理词条");

  const resolvedTier: PromptAttachmentProvenanceTier = isProjectRule
    ? "project_rule"
    : isCompiledDigest
    ? "compiled_digest"
    : item.kind === "classic_quote"
    ? "verbatim_original"
    : "chart_factor";

  // 项目整理规则绝不能以 classic_quote 身份混入古籍原文区块
  const safeKind: PromptAttachedItem["kind"] = isProjectRule ? "chart_factor" : item.kind;

  let safeLabel = item.label;
  if (isProjectRule && !safeLabel.includes("非古籍原文") && !safeLabel.includes("项目规则")) {
    safeLabel = `[项目整理规则·非古籍原文] ${safeLabel}`;
  } else if (isCompiledDigest && !safeLabel.includes("整理释义") && !safeLabel.includes("非逐字原文")) {
    safeLabel = `[整理释义·非逐字原文] ${safeLabel}`;
  }

  if (scope.subCard) {
    const subCardId = getCrossSystemSubCardId(scope.subCard, scope.subCardIndex ?? 0);
    const personScope = buildCrossSystemPersonScope(scope.subCard);
    const chapterTag = scope.subCard.chapter_title
      ? `分章${(scope.subCardIndex ?? 0) + 1}·${scope.subCard.chapter_title}`
      : scope.subCard.system_name;
    const prefix = `[${chapterTag} · ${scope.subCard.system_name}] `;
    const prefixedLabel = safeLabel.includes(scope.subCard.system_name) ? safeLabel : `${prefix}${safeLabel}`;
    const scopedId = item.id.startsWith("cs_")
      ? item.id
      : `cs_item_${scope.reportId ? `${scope.reportId}_` : ""}${subCardId}_${personScope.key}_${item.id}`;
    const subContextHash =
      scope.subCard.sub_context &&
      typeof scope.subCard.sub_context === "object" &&
      !Array.isArray(scope.subCard.sub_context) &&
      Object.keys(scope.subCard.sub_context).length > 0
        ? computeStableContextHash(scope.subCard.sub_context)
        : undefined;
    return {
      ...item,
      id: scopedId,
      kind: safeKind,
      label: prefixedLabel,
      moduleId: scope.subCard.system_id,
      reportId: scope.reportId ?? item.reportId,
      subCardId,
      systemId: scope.subCard.system_id,
      systemName: scope.subCard.system_name,
      chapterTitle: scope.subCard.chapter_title,
      personScopeKey: personScope.key,
      personScopeLabel: personScope.label,
      subContextHash: subContextHash ?? item.subContextHash,
      provenanceTier: resolvedTier,
    };
  }

  return {
    ...item,
    kind: safeKind,
    label: safeLabel,
    reportId: scope.reportId ?? item.reportId,
    systemId: scope.systemId ?? item.systemId ?? item.moduleId,
    systemName: scope.systemName ?? item.systemName,
    provenanceTier: resolvedTier,
  };
}

/**
 * 严格过滤与校验已附带的重点/引文条目：
 * 1) 拦截跨报告污染（reportId 不匹配立即剔除）
 * 2) 合参模式下仅保留绑定到当前有效 subCardId / systemId / personScopeKey 的条目，
 *    取消或替换子体系、切换甲乙人物后绝不遗留旧重点或旧引文
 * 3) 单盘模式下拦截合参条目或其他体系条目混入
 */
export function filterAttachedItemsForSession(
  items: PromptAttachedItem[] | undefined | null,
  sessionId: string | undefined,
  skillId: string,
  contextJson: Record<string, unknown> | undefined | null
): PromptAttachedItem[] {
  if (!Array.isArray(items) || items.length === 0) return [];

  const isCross = skillId === "cross-system";
  const activeCardById = new Map<
    string,
    { card: CrossSystemEvidenceCard; personKey: string; subContextHash: string }
  >();
  const activeSystemIds = new Set<string>();
  const activeSystemHashes = new Map<string, Set<string>>();

  if (isCross) {
    if (!contextJson || typeof contextJson !== "object" || Array.isArray(contextJson)) {
      return [];
    }
    const rawCards = (contextJson as { evidence_cards?: unknown }).evidence_cards;
    if (Array.isArray(rawCards)) {
      rawCards.forEach((raw, idx) => {
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
        const card = raw as CrossSystemEvidenceCard;
        if (typeof card.system_id !== "string" || !card.system_id.trim()) return;
        const sid = card.system_id.trim();
        // 严格校验子盘有效性（非暂缓、已适配、甲乙身份完整、sub_context 非空且可提取有效盘面字段）
        const validation = getValidatedSubCardContext(card);
        if (!validation.valid || !validation.subContextHash) return;
        const subId = getCrossSystemSubCardId(card, idx);
        const personKey = buildCrossSystemPersonScope(card).key;
        activeCardById.set(subId, {
          card,
          personKey,
          subContextHash: validation.subContextHash,
        });
        activeSystemIds.add(sid);
        let hashes = activeSystemHashes.get(sid);
        if (!hashes) {
          hashes = new Set<string>();
          activeSystemHashes.set(sid, hashes);
        }
        hashes.add(validation.subContextHash);
      });
    }
  } else {
    if (
      !contextJson ||
      typeof contextJson !== "object" ||
      Array.isArray(contextJson) ||
      Object.keys(contextJson).length === 0
    ) {
      return [];
    }
  }

  const singleContextHash = !isCross ? computeStableContextHash(contextJson) : "";
  const seen = new Set<string>();
  const result: PromptAttachedItem[] = [];

  for (const rawItem of items) {
    if (!rawItem || typeof rawItem.id !== "string" || !rawItem.id.trim()) continue;
    if (seen.has(rawItem.id)) continue;

    // 1) 跨报告拦截
    if (rawItem.reportId && sessionId && rawItem.reportId !== sessionId) {
      continue;
    }

    if (isCross) {
      // 2) 合参子盘 / 体系 / 人物作用域 / 同ID换数据（subContextHash）严格校验
      if (rawItem.subCardId) {
        const active = activeCardById.get(rawItem.subCardId);
        if (!active) continue;
        if (rawItem.systemId && rawItem.systemId !== active.card.system_id) continue;
        if (rawItem.personScopeKey && rawItem.personScopeKey !== active.personKey) continue;
        if (rawItem.subContextHash && rawItem.subContextHash !== active.subContextHash) continue;
      } else {
        const targetSys = rawItem.systemId || rawItem.moduleId;
        if (targetSys && targetSys !== "cross-system") {
          if (!activeSystemIds.has(targetSys)) continue;
          if (rawItem.subContextHash && !activeSystemHashes.get(targetSys)?.has(rawItem.subContextHash)) {
            continue;
          }
        } else if (activeCardById.size === 0) {
          continue;
        }
      }
    } else {
      // 3) 单盘拦截合参或其他体系条目、同ID换数据条目
      if (rawItem.subCardId) continue;
      const targetSys = rawItem.systemId || rawItem.moduleId;
      if (targetSys && targetSys !== skillId) continue;
      if (rawItem.subContextHash && singleContextHash && rawItem.subContextHash !== singleContextHash) {
        continue;
      }
    }

    // 4) 强制防止项目整理规则以 classic_quote 混入古籍原文层
    const isProjectRule =
      rawItem.provenanceTier === "project_rule" || rawItem.id.startsWith("project_rule_");
    const safeItem: PromptAttachedItem = isProjectRule
      ? {
          ...rawItem,
          kind: "chart_factor",
          provenanceTier: "project_rule",
        }
      : rawItem;

    seen.add(safeItem.id);
    result.push(safeItem);
  }

  return result;
}
