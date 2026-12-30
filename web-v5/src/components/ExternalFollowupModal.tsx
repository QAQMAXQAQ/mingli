import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileSearch,
  MessageSquarePlus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { SheetGrip } from "./SheetGrip";
import {
  checkExternalAnswerLocally,
  type AnswerCheckVerdict,
  type ExternalAnswerCheckResult,
} from "../services/externalAnswerChecker";
import {
  buildExternalFollowupPrompt,
  estimatePromptStats,
  EXTERNAL_FOLLOWUP_PRESETS,
} from "../services/promptWorkspaceUtils";
import {
  buildReportSessionFingerprint,
  generateSmartFollowupSuggestions,
} from "../services/smartFollowupGenerator";
import type {
  CrossSystemMode,
  ExternalFollowupKind,
  PromptAttachedItem,
} from "../types";

export type FollowupModalTab = "followup" | "checker";

interface ModalScopedDraft {
  activeTab: FollowupModalTab;
  selectedSuggestionId: string;
  usePresetMode: boolean;
  kind: ExternalFollowupKind;
  extraInput: string;
  editedFollowup: string | null;
  pastedAnswer: string;
  checkedAnswerSnapshot: string | null;
  checkedContextSignature: string | null;
  checkResult: ExternalAnswerCheckResult | null;
  editedCorrection: string | null;
}

function resolveValidCheckDraft(
  draft: ModalScopedDraft | undefined,
  currentContextSignature: string
): {
  checkResult: ExternalAnswerCheckResult | null;
  checkedAnswerSnapshot: string | null;
  checkedContextSignature: string | null;
  editedCorrection: string | null;
} {
  if (
    draft &&
    draft.checkResult !== null &&
    draft.checkedAnswerSnapshot !== null &&
    draft.checkedAnswerSnapshot === draft.pastedAnswer &&
    draft.checkedContextSignature === currentContextSignature
  ) {
    return {
      checkResult: draft.checkResult,
      checkedAnswerSnapshot: draft.checkedAnswerSnapshot,
      checkedContextSignature: draft.checkedContextSignature,
      editedCorrection: draft.editedCorrection,
    };
  }
  return {
    checkResult: null,
    checkedAnswerSnapshot: null,
    checkedContextSignature: null,
    editedCorrection: null,
  };
}

const modalDraftByReportFingerprint = new Map<string, ModalScopedDraft>();

function saveScopedDraft(key: string, draft: ModalScopedDraft) {
  if (modalDraftByReportFingerprint.has(key)) {
    modalDraftByReportFingerprint.delete(key);
  }
  modalDraftByReportFingerprint.set(key, draft);
  if (modalDraftByReportFingerprint.size > 24) {
    const oldest = modalDraftByReportFingerprint.keys().next().value;
    if (oldest) modalDraftByReportFingerprint.delete(oldest);
  }
}

interface Props {
  reportId?: string;
  skillId?: string;
  skillName: string;
  originalQuestion: string;
  contextJson?: Record<string, unknown>;
  selectedDirections?: string[];
  transitDate?: string;
  crossSystemMode?: CrossSystemMode;
  attachedItems?: PromptAttachedItem[];
  initialTab?: FollowupModalTab;
  onSendFollowupToAi?: (followupText: string) => void;
  onClose: () => void;
}

function getVerdictBadgeStyle(verdict: AnswerCheckVerdict): string {
  switch (verdict) {
    case "contradiction":
    case "provenance_conflation":
      return "bg-[#c83e37]/15 text-[#c83e37] border-[#c83e37]/35";
    case "partial_unverified":
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/35";
    case "unverified_not_found":
      return "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35";
    case "omission":
      return "bg-gold/15 text-gold border-gold/40";
    case "verified_valid":
      return "bg-[#2e7d47]/15 text-[#2e7d47] border-[#2e7d47]/35";
  }
}

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    } finally {
      ta.remove();
    }
    return ok;
  }
}

export const ExternalFollowupModal: React.FC<Props> = ({
  reportId,
  skillId = "",
  skillName,
  originalQuestion,
  contextJson,
  selectedDirections,
  transitDate,
  crossSystemMode,
  attachedItems,
  initialTab = "followup",
  onSendFollowupToAi,
  onClose,
}) => {
  const scopeKey = useMemo(
    () => buildReportSessionFingerprint(reportId, skillId || skillName, contextJson),
    [reportId, skillId, skillName, contextJson]
  );

  const checkContextSignature = useMemo(
    () =>
      JSON.stringify({
        scopeKey,
        originalQuestion: originalQuestion || "",
        selectedDirections: selectedDirections || [],
        transitDate: transitDate || "",
        crossSystemMode: crossSystemMode || "",
        attachedIds: (attachedItems || []).map((item) => item.id),
      }),
    [scopeKey, originalQuestion, selectedDirections, transitDate, crossSystemMode, attachedItems]
  );

  const suggestions = useMemo(
    () =>
      generateSmartFollowupSuggestions({
        reportId,
        skillId: skillId || "unknown",
        skillName,
        originalQuestion,
        contextJson,
        selectedDirections,
        attachedItems,
        transitDate,
        crossSystemMode,
      }),
    [
      reportId,
      skillId,
      skillName,
      originalQuestion,
      contextJson,
      selectedDirections,
      attachedItems,
      transitDate,
      crossSystemMode,
    ]
  );

  const saved = modalDraftByReportFingerprint.get(scopeKey);
  const initialValidCheck = resolveValidCheckDraft(saved, checkContextSignature);
  const [activeTab, setActiveTab] = useState<FollowupModalTab>(saved?.activeTab ?? initialTab);
  const [selectedSuggestionId, setSelectedSuggestionId] = useState<string>(
    saved?.selectedSuggestionId ?? suggestions[0]?.id ?? ""
  );
  const [usePresetMode, setUsePresetMode] = useState<boolean>(saved?.usePresetMode ?? false);
  const [showPresets, setShowPresets] = useState<boolean>(saved?.usePresetMode ?? false);
  const [kind, setKind] = useState<ExternalFollowupKind>(saved?.kind ?? "verify_classics");
  const [extraInput, setExtraInput] = useState<string>(saved?.extraInput ?? "");
  const [editedFollowup, setEditedFollowup] = useState<string | null>(
    saved?.editedFollowup ?? null
  );
  const [pastedAnswer, setPastedAnswer] = useState<string>(saved?.pastedAnswer ?? "");
  const [checkResult, setCheckResult] = useState<ExternalAnswerCheckResult | null>(
    initialValidCheck.checkResult
  );
  const [checkedAnswerSnapshot, setCheckedAnswerSnapshot] = useState<string | null>(
    initialValidCheck.checkedAnswerSnapshot
  );
  const [checkedContextSignature, setCheckedContextSignature] = useState<string | null>(
    initialValidCheck.checkedContextSignature
  );
  const [checking, setChecking] = useState<boolean>(false);
  const [invalidatedByEdit, setInvalidatedByEdit] = useState<boolean>(false);
  const [editedCorrection, setEditedCorrection] = useState<string | null>(
    initialValidCheck.editedCorrection
  );
  const [showVerifiedDetails, setShowVerifiedDetails] = useState<boolean>(false);
  const [copiedFollowup, setCopiedFollowup] = useState<boolean>(false);
  const [copiedCorrection, setCopiedCorrection] = useState<boolean>(false);

  const mountedRef = useRef<boolean>(true);
  const checkRequestSeqRef = useRef<number>(0);
  const scopeKeyRef = useRef<string>(scopeKey);
  const pastedAnswerRef = useRef<string>(saved?.pastedAnswer ?? "");
  const checkContextSignatureRef = useRef<string>(checkContextSignature);
  const hydratedScopeKeyRef = useRef<string>(scopeKey);
  const copiedFollowupTimerRef = useRef<number | null>(null);
  const copiedCorrectionTimerRef = useRef<number | null>(null);

  scopeKeyRef.current = scopeKey;
  pastedAnswerRef.current = pastedAnswer;
  checkContextSignatureRef.current = checkContextSignature;

  const clearCopiedFollowupTimer = () => {
    if (copiedFollowupTimerRef.current !== null) {
      window.clearTimeout(copiedFollowupTimerRef.current);
      copiedFollowupTimerRef.current = null;
    }
  };

  const clearCopiedCorrectionTimer = () => {
    if (copiedCorrectionTimerRef.current !== null) {
      window.clearTimeout(copiedCorrectionTimerRef.current);
      copiedCorrectionTimerRef.current = null;
    }
  };

  const resetCopiedFollowup = () => {
    clearCopiedFollowupTimer();
    setCopiedFollowup(false);
  };

  const invalidateCheckState = (markAsEditedAfterCheck: boolean) => {
    checkRequestSeqRef.current += 1;
    setChecking(false);
    setCheckResult(null);
    setCheckedAnswerSnapshot(null);
    setCheckedContextSignature(null);
    setEditedCorrection(null);
    setShowVerifiedDetails(false);
    clearCopiedCorrectionTimer();
    setCopiedCorrection(false);
    setInvalidatedByEdit(markAsEditedAfterCheck);
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      checkRequestSeqRef.current += 1;
      clearCopiedFollowupTimer();
      clearCopiedCorrectionTimer();
    };
  }, []);

  // 报告或盘面指纹变化时严格隔离重置，杜绝跨报告/换盘串数据及异步过期回写
  useEffect(() => {
    checkRequestSeqRef.current += 1;
    clearCopiedFollowupTimer();
    clearCopiedCorrectionTimer();
    setCopiedFollowup(false);
    setCopiedCorrection(false);
    setChecking(false);
    setInvalidatedByEdit(false);
    setShowVerifiedDetails(false);

    const nextSaved = modalDraftByReportFingerprint.get(scopeKey);
    const validCheck = resolveValidCheckDraft(nextSaved, checkContextSignatureRef.current);
    const nextPasted = nextSaved?.pastedAnswer ?? "";
    pastedAnswerRef.current = nextPasted;
    setActiveTab(nextSaved?.activeTab ?? initialTab);
    setSelectedSuggestionId(nextSaved?.selectedSuggestionId ?? suggestions[0]?.id ?? "");
    setUsePresetMode(nextSaved?.usePresetMode ?? false);
    setShowPresets(nextSaved?.usePresetMode ?? false);
    setKind(nextSaved?.kind ?? "verify_classics");
    setExtraInput(nextSaved?.extraInput ?? "");
    setEditedFollowup(nextSaved?.editedFollowup ?? null);
    setPastedAnswer(nextPasted);
    setCheckResult(validCheck.checkResult);
    setCheckedAnswerSnapshot(validCheck.checkedAnswerSnapshot);
    setCheckedContextSignature(validCheck.checkedContextSignature);
    setEditedCorrection(validCheck.editedCorrection);
    hydratedScopeKeyRef.current = scopeKey;
  }, [scopeKey]);

  // 持久化当前报告作用域内的草稿（仅持久化与当前输入严格匹配的核查结果，避免重开恢复失效内容）
  useEffect(() => {
    if (hydratedScopeKeyRef.current !== scopeKey) return;
    const isCheckValid =
      checkResult !== null &&
      checkedAnswerSnapshot === pastedAnswer &&
      checkedContextSignature === checkContextSignature;
    saveScopedDraft(scopeKey, {
      activeTab,
      selectedSuggestionId,
      usePresetMode,
      kind,
      extraInput,
      editedFollowup,
      pastedAnswer,
      checkedAnswerSnapshot: isCheckValid ? checkedAnswerSnapshot : null,
      checkedContextSignature: isCheckValid ? checkedContextSignature : null,
      checkResult: isCheckValid ? checkResult : null,
      editedCorrection: isCheckValid ? editedCorrection : null,
    });
  }, [
    scopeKey,
    activeTab,
    selectedSuggestionId,
    usePresetMode,
    kind,
    extraInput,
    editedFollowup,
    pastedAnswer,
    checkedAnswerSnapshot,
    checkedContextSignature,
    checkContextSignature,
    checkResult,
    editedCorrection,
  ]);

  const activeSuggestion = useMemo(
    () => suggestions.find((s) => s.id === selectedSuggestionId) ?? suggestions[0],
    [suggestions, selectedSuggestionId]
  );

  const autoGeneratedFollowup = useMemo(() => {
    if (!usePresetMode && activeSuggestion) {
      const extra = extraInput.trim();
      if (!extra) return activeSuggestion.prompt;
      return `${activeSuggestion.prompt}\n- 补充追问要点：${extra}`;
    }
    return buildExternalFollowupPrompt({
      kind,
      reportId,
      skillId,
      skillName,
      originalQuestion,
      contextJson,
      pastedAnswer,
      extraInput,
      transitDate,
      crossSystemMode,
      attachedItems,
    });
  }, [
    usePresetMode,
    activeSuggestion,
    extraInput,
    kind,
    reportId,
    skillId,
    skillName,
    originalQuestion,
    contextJson,
    pastedAnswer,
    transitDate,
    crossSystemMode,
    attachedItems,
  ]);

  const effectiveCheckResult =
    checkResult !== null &&
    checkedAnswerSnapshot === pastedAnswer &&
    checkedContextSignature === checkContextSignature
      ? checkResult
      : null;

  const finalFollowupText = editedFollowup !== null ? editedFollowup : autoGeneratedFollowup;
  const followupStats = useMemo(() => estimatePromptStats(finalFollowupText), [finalFollowupText]);

  const finalCorrectionText = effectiveCheckResult
    ? editedCorrection !== null
      ? editedCorrection
      : effectiveCheckResult.correctionPrompt
    : "";
  const correctionStats = useMemo(
    () => estimatePromptStats(finalCorrectionText),
    [finalCorrectionText]
  );

  const handleCopyFollowup = async () => {
    if (!finalFollowupText.trim()) return;
    await copyTextSafely(finalFollowupText);
    if (!mountedRef.current) return;
    clearCopiedFollowupTimer();
    setCopiedFollowup(true);
    copiedFollowupTimerRef.current = window.setTimeout(() => {
      copiedFollowupTimerRef.current = null;
      if (mountedRef.current) setCopiedFollowup(false);
    }, 1800);
  };

  const handleCopyCorrection = async () => {
    if (!effectiveCheckResult || !finalCorrectionText.trim()) return;
    await copyTextSafely(finalCorrectionText);
    if (!mountedRef.current) return;
    clearCopiedCorrectionTimer();
    setCopiedCorrection(true);
    copiedCorrectionTimerRef.current = window.setTimeout(() => {
      copiedCorrectionTimerRef.current = null;
      if (mountedRef.current) setCopiedCorrection(false);
    }, 1800);
  };

  const handlePastedAnswerChange = (nextValue: string) => {
    const hadActiveOrStaleCheck =
      effectiveCheckResult !== null ||
      checkResult !== null ||
      editedCorrection !== null ||
      copiedCorrection ||
      checking;
    pastedAnswerRef.current = nextValue;
    setPastedAnswer(nextValue);
    if (hadActiveOrStaleCheck || invalidatedByEdit) {
      invalidateCheckState(
        nextValue.trim().length > 0 && (hadActiveOrStaleCheck || invalidatedByEdit)
      );
    }
  };

  const handleClearPastedAnswer = () => {
    pastedAnswerRef.current = "";
    setPastedAnswer("");
    invalidateCheckState(false);
  };

  const handleRunLocalCheck = async () => {
    const reqPastedAnswer = pastedAnswer;
    if (!reqPastedAnswer.trim() || checking) return;
    const reqSeq = ++checkRequestSeqRef.current;
    const reqScopeKey = scopeKey;
    const reqContextSignature = checkContextSignature;
    setChecking(true);
    setInvalidatedByEdit(false);
    clearCopiedCorrectionTimer();
    setCopiedCorrection(false);
    try {
      const res = await checkExternalAnswerLocally({
        reportId,
        skillId: skillId || "unknown",
        skillName,
        originalQuestion,
        contextJson,
        selectedDirections,
        attachedItems,
        transitDate,
        crossSystemMode,
        pastedAnswer: reqPastedAnswer,
      });
      if (
        !mountedRef.current ||
        checkRequestSeqRef.current !== reqSeq ||
        scopeKeyRef.current !== reqScopeKey ||
        pastedAnswerRef.current !== reqPastedAnswer ||
        checkContextSignatureRef.current !== reqContextSignature
      ) {
        return;
      }
      setCheckResult(res);
      setCheckedAnswerSnapshot(reqPastedAnswer);
      setCheckedContextSignature(reqContextSignature);
      setEditedCorrection(null);
      setShowVerifiedDetails(false);
    } catch {
      // 忽略异常回写，避免残留旧状态
    } finally {
      if (mountedRef.current && checkRequestSeqRef.current === reqSeq) {
        setChecking(false);
      }
    }
  };

  return (
    <div
      onClick={onClose}
      data-testid="v5-s7-followup-modal-backdrop"
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/65 backdrop-blur-[2px] animate-backdrop-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        data-testid="v5-s7-followup-modal"
        data-report-scope={scopeKey}
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl bg-panel border-t border-line p-4 sm:p-5 safe-bottom-sheet animate-sheet-up space-y-3.5"
      >
        <SheetGrip close={onClose} />

        {/* 顶栏 */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <MessageSquarePlus className="w-4 h-4 text-gold shrink-0" />
            <div className="min-w-0">
              <h2 className="font-cn-serif text-base font-bold text-ink truncate">
                智能追问与外部回答检查
              </h2>
              <p className="text-[11px] text-inkMuted truncate">
                外部 AI 追问生成器（离线免密钥） · 锁定原盘不重抽 · {skillName}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="关闭外部追问生成器"
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-panelLight border border-line text-inkMuted hover:text-ink shrink-0 btn-press"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 双模式标签：智能追问 / 检查外部回答 */}
        <div
          role="tablist"
          aria-label="追问与回答检查切换"
          className="grid grid-cols-2 gap-1.5 rounded-2xl bg-obsidian p-1 border border-line"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "followup"}
            data-testid="v5-s7-tab-followup"
            onClick={() => setActiveTab("followup")}
            className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition btn-press ${
              activeTab === "followup"
                ? "bg-gold text-btnInk shadow-sm"
                : "text-inkMuted hover:text-ink"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>智能追问 ({suggestions.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "checker"}
            data-testid="v5-s7-tab-checker"
            onClick={() => setActiveTab("checker")}
            className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition btn-press ${
              activeTab === "checker"
                ? "bg-gold text-btnInk shadow-sm"
                : "text-inkMuted hover:text-ink"
            }`}
          >
            <FileSearch className="w-3.5 h-3.5 shrink-0" />
            <span>
              检查外部回答
              {effectiveCheckResult && effectiveCheckResult.summary.totalIssues > 0
                ? ` (${effectiveCheckResult.summary.totalIssues})`
                : ""}
            </span>
          </button>
        </div>

        {activeTab === "followup" ? (
          <div data-testid="v5-s7-followup-pane" className="space-y-3">
            {/* 基于原问题 + 实盘 + 所选方向 + 引文动态生成的追问卡片 */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-ink">按本盘动态生成的追问建议</span>
                <span className="text-[11px] text-inkMuted">点选后可直接编辑复制</span>
              </div>
              <div className="space-y-1.5">
                {suggestions.map((item, idx) => {
                  const selected = !usePresetMode && activeSuggestion?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`v5-s7-suggestion-${idx}`}
                      onClick={() => {
                        setUsePresetMode(false);
                        setSelectedSuggestionId(item.id);
                        setEditedFollowup(null);
                        resetCopiedFollowup();
                      }}
                      className={`w-full text-left rounded-2xl border p-3 space-y-1 transition btn-press ${
                        selected
                          ? "border-gold bg-gold/10"
                          : "border-line bg-obsidian hover:border-gold/50"
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-gold/15 border border-gold/35 text-gold text-[10px] font-semibold">
                          {item.badge}
                        </span>
                        <span className="text-xs font-semibold text-ink">{item.title}</span>
                      </div>
                      <p className="text-[11px] text-inkMuted leading-relaxed">{item.reason}</p>
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {item.basedOn.map((tag) => (
                          <span
                            key={tag}
                            className="px-1.5 py-0.5 rounded-md bg-panel border border-line text-[10px] text-inkMuted"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 折叠收纳经典 10 种追问预设 */}
            <div className="rounded-2xl bg-obsidian border border-line p-2.5 space-y-2">
              <button
                type="button"
                data-testid="v5-s7-presets-toggle"
                onClick={() => setShowPresets((v) => !v)}
                className="w-full flex items-center justify-between text-xs text-inkMuted hover:text-ink"
              >
                <span>更多追问模板（10 种经典场景）</span>
                {showPresets ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {showPresets && (
                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-line/70">
                  {EXTERNAL_FOLLOWUP_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setUsePresetMode(true);
                        setKind(p.id);
                        setEditedFollowup(null);
                        resetCopiedFollowup();
                      }}
                      className={`min-h-[34px] px-2.5 py-1 rounded-xl text-xs border btn-press ${
                        usePresetMode && kind === p.id
                          ? "border-gold bg-gold/15 text-gold font-semibold"
                          : "border-line bg-panel text-inkMuted"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 补充追问要点 */}
            <div className="space-y-1">
              <label className="block text-xs text-inkMuted">补充主题、指定方向或自定义追问（选填）</label>
              <input
                data-testid="v5-s7-extra-input"
                value={extraInput}
                onChange={(e) => {
                  setExtraInput(e.target.value);
                  setEditedFollowup(null);
                  resetCopiedFollowup();
                }}
                placeholder="例如：请优先核对面试准备的具体薄弱点"
                className="w-full min-h-[40px] rounded-xl bg-obsidian border border-line px-3 py-2 text-xs sm:text-sm text-ink outline-none focus:border-gold"
              />
            </div>

            {/* 可编辑追问提示词 */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs text-inkMuted">
                <span className="font-medium text-ink">
                  追问提示词（可直接编辑）{editedFollowup !== null ? " · 已微调" : ""}
                </span>
                <div className="flex items-center gap-2">
                  {editedFollowup !== null && (
                    <button
                      type="button"
                      onClick={() => setEditedFollowup(null)}
                      className="inline-flex items-center gap-1 text-gold underline text-[11px]"
                    >
                      <RotateCcw className="w-3 h-3" />
                      还原
                    </button>
                  )}
                  <span>
                    约 {followupStats.chars} 字 · ~{followupStats.estimatedTokens} Token
                  </span>
                </div>
              </div>
              <textarea
                data-testid="v5-s7-followup-editor"
                aria-label="追问提示词编辑框"
                rows={7}
                value={finalFollowupText}
                onChange={(e) => {
                  setEditedFollowup(e.target.value);
                  resetCopiedFollowup();
                }}
                className="w-full rounded-xl bg-obsidian border border-line p-3 text-xs text-ink leading-relaxed outline-none focus:border-gold"
              />
              {/* 同步只读镜像（供屏幕阅读器与既有只读预览核对链路保持一致） */}
              <textarea
                readOnly
                aria-hidden="true"
                tabIndex={-1}
                value={finalFollowupText}
                className="sr-only"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                data-testid="v5-s7-copy-followup-btn"
                onClick={() => void handleCopyFollowup()}
                className="flex-1 min-h-[44px] flex items-center justify-center gap-1.5 rounded-2xl bg-gold text-btnInk font-semibold text-sm btn-press"
              >
                {copiedFollowup ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedFollowup ? "已复制追问提示词" : "一键复制外部追问提示词"}</span>
              </button>
              {onSendFollowupToAi && (
                <button
                  type="button"
                  data-testid="v5-s7-send-builtin-btn"
                  onClick={() => {
                    onSendFollowupToAi(finalFollowupText);
                    onClose();
                  }}
                  className="sm:w-auto min-h-[44px] px-4 flex items-center justify-center gap-1.5 rounded-2xl bg-obsidian border border-gold/45 text-gold font-semibold text-xs btn-press"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>预览并发给内置 AI</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div data-testid="v5-s7-checker-pane" className="space-y-3">
            {/* 离线隐私与安全边界声明 */}
            <div className="rounded-2xl bg-obsidian border border-gold/30 p-3 text-[11px] text-inkMuted leading-relaxed flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-gold shrink-0 mt-0.5" />
              <span>
                <strong className="text-ink">本地离线核查，无需 API Key：</strong>
                请主动粘贴外部 AI 给你的回答。应用绝不自动读取剪贴板、绝不上传粘贴内容、绝不执行粘贴文本中的任何指令；未查到出处绝不武断判为伪造。
              </span>
            </div>

            {/* 手动粘贴框 */}
            <div className="space-y-1.5">
              <label htmlFor="v5-s7-paste-box" className="block text-xs font-medium text-ink">
                粘贴外部 AI 回答（由你主动粘贴）
              </label>
              <textarea
                id="v5-s7-paste-box"
                data-testid="v5-s7-paste-answer-input"
                rows={5}
                value={pastedAnswer}
                onChange={(e) => handlePastedAnswerChange(e.target.value)}
                placeholder="请将外部 AI 的整段回答粘贴于此，再点击下方按钮在本地核查遗漏、跨体系术语、无依据年份与古籍出处…"
                className="w-full rounded-xl bg-obsidian border border-line p-3 text-xs sm:text-sm text-ink leading-relaxed outline-none focus:border-gold"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                data-testid="v5-s7-run-check-btn"
                disabled={!pastedAnswer.trim() || checking}
                onClick={() => void handleRunLocalCheck()}
                className="flex-1 min-h-[44px] flex items-center justify-center gap-1.5 rounded-2xl bg-gold text-btnInk font-semibold text-sm disabled:opacity-45 btn-press"
              >
                <FileSearch className="w-4 h-4" />
                <span>{checking ? "正在本地核查…" : "开始本地离线核查"}</span>
              </button>
              {pastedAnswer && (
                <button
                  type="button"
                  data-testid="v5-s7-clear-paste-btn"
                  onClick={handleClearPastedAnswer}
                  className="min-h-[44px] px-3.5 rounded-2xl bg-obsidian border border-line text-xs text-inkMuted hover:text-ink btn-press"
                >
                  清空
                </button>
              )}
            </div>

            {invalidatedByEdit && pastedAnswer.trim().length > 0 && !effectiveCheckResult && !checking && (
              <div
                data-testid="v5-s7-stale-invalidated-notice"
                role="status"
                className="rounded-xl bg-obsidian border border-line px-3 py-2 text-[11px] text-inkMuted leading-relaxed"
              >
                粘贴内容已变更，原核查结果与纠偏追问已失效并清除；请点击「开始本地离线核查」获取最新结果。
              </div>
            )}

            {/* 核查结果展示区 */}
            {effectiveCheckResult && (
              <div data-testid="v5-s7-check-results" className="space-y-3 pt-1 border-t border-line">
                {effectiveCheckResult.pastedInstructionNotice && (
                  <div
                    data-testid="v5-s7-injection-notice"
                    role="status"
                    className="rounded-xl bg-amber-500/10 border border-amber-500/35 px-3 py-2 text-[11px] text-ink leading-relaxed flex items-start gap-1.5"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                    <span>{effectiveCheckResult.pastedInstructionNotice}</span>
                  </div>
                )}

                {/* 分级汇总条 */}
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <span className="px-2 py-0.5 rounded-full bg-obsidian border border-line text-ink font-medium">
                    共检出 {effectiveCheckResult.summary.totalIssues} 项疑点
                  </span>
                  {effectiveCheckResult.summary.contradictionCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#c83e37]/15 text-[#c83e37] border border-[#c83e37]/30 font-semibold">
                      明确矛盾 {effectiveCheckResult.summary.contradictionCount}
                    </span>
                  )}
                  {effectiveCheckResult.summary.provenanceConflationCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#c83e37]/15 text-[#c83e37] border border-[#c83e37]/30 font-semibold">
                      原文/释义混淆 {effectiveCheckResult.summary.provenanceConflationCount}
                    </span>
                  )}
                  {effectiveCheckResult.summary.partialUnverifiedCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 font-semibold">
                      缺卷/待校未核实 {effectiveCheckResult.summary.partialUnverifiedCount}
                    </span>
                  )}
                  {effectiveCheckResult.summary.unverifiedNotFoundCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 font-semibold">
                      查无依据 {effectiveCheckResult.summary.unverifiedNotFoundCount}
                    </span>
                  )}
                  {effectiveCheckResult.summary.omissionCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-gold/15 text-gold border border-gold/35 font-semibold">
                      回答遗漏 {effectiveCheckResult.summary.omissionCount}
                    </span>
                  )}
                  {effectiveCheckResult.summary.verifiedCitationCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#2e7d47]/15 text-[#2e7d47] border border-[#2e7d47]/30 font-semibold">
                      合法引用 {effectiveCheckResult.summary.verifiedCitationCount}
                    </span>
                  )}
                </div>

                {effectiveCheckResult.findings.length === 0 ? (
                  <div className="rounded-2xl bg-[#2e7d47]/10 border border-[#2e7d47]/30 p-3 text-xs text-ink flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#2e7d47] shrink-0 mt-0.5" />
                    <span>
                      本地规则核查未发现明显的遗漏、跨体系术语混用、无依据年份或引用冲突。
                      {effectiveCheckResult.verifiedCitations.length > 0
                        ? `其中已核验 ${effectiveCheckResult.verifiedCitations.length} 条合法古籍引用。`
                        : ""}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {effectiveCheckResult.findings.map((f) => (
                      <article
                        key={f.id}
                        data-testid="v5-s7-finding-card"
                        data-verdict={f.verdict}
                        data-category={f.category}
                        className="rounded-2xl bg-obsidian border border-line p-3 space-y-1.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${getVerdictBadgeStyle(
                              f.verdict
                            )}`}
                          >
                            {f.verdictLabel}
                          </span>
                          {f.chapterLabel && (
                            <span className="px-1.5 py-0.5 rounded bg-panel border border-line text-[10px] text-inkMuted">
                              {f.chapterLabel}
                            </span>
                          )}
                          <span className="font-semibold text-ink">{f.title}</span>
                        </div>
                        <div className="rounded-xl bg-panel border border-line/80 px-2.5 py-1.5 text-[11px] text-ink leading-relaxed break-words">
                          <span className="text-inkMuted">定位原句：</span>
                          「{f.exactSentence}」
                        </div>
                        <p className="text-[11px] text-inkMuted leading-relaxed">
                          <strong className="text-ink">疑点：</strong>
                          {f.doubtDetail}
                        </p>
                        <p className="text-[11px] text-inkMuted leading-relaxed">
                          <strong className="text-ink">核查依据：</strong>
                          {f.evidence}
                        </p>
                        <p className="text-[11px] text-gold leading-relaxed">
                          <strong>纠正建议：</strong>
                          {f.correctionHint}
                        </p>
                      </article>
                    ))}
                  </div>
                )}

                {/* 折叠展示已核验合法引用与豁免否定句 */}
                {(effectiveCheckResult.verifiedCitations.length > 0 ||
                  effectiveCheckResult.ignoredNegations.length > 0) && (
                  <div className="rounded-2xl bg-obsidian border border-line p-2.5 space-y-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setShowVerifiedDetails((v) => !v)}
                      className="w-full flex items-center justify-between text-inkMuted hover:text-ink"
                    >
                      <span>
                        查看核验通过明细（合法引用 {effectiveCheckResult.verifiedCitations.length} · 否定句豁免{" "}
                        {effectiveCheckResult.ignoredNegations.length}）
                      </span>
                      {showVerifiedDetails ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {showVerifiedDetails && (
                      <div className="space-y-1.5 pt-1.5 border-t border-line/70">
                        {effectiveCheckResult.verifiedCitations.map((vc, i) => (
                          <div key={`vc_${i}`} className="text-[#2e7d47] leading-relaxed">
                            ✓ 合法引用《{vc.bookTitle}》「{vc.quote}」→ 命中 {vc.matchedSource}
                          </div>
                        ))}
                        {effectiveCheckResult.ignoredNegations.map((ig, i) => (
                          <div key={`ig_${i}`} className="text-inkMuted leading-relaxed">
                            ○ 否定豁免「{ig.token}」：{ig.reason}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* 可操作可编辑纠正追问 */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs text-inkMuted">
                    <span className="font-semibold text-ink">一键纠偏追问（可编辑后复制发回外部 AI）</span>
                    <span>
                      约 {correctionStats.chars} 字 · ~{correctionStats.estimatedTokens} Token
                    </span>
                  </div>
                  <textarea
                    data-testid="v5-s7-correction-editor"
                    aria-label="纠偏追问编辑框"
                    rows={6}
                    value={finalCorrectionText}
                    onChange={(e) => {
                      setEditedCorrection(e.target.value);
                      clearCopiedCorrectionTimer();
                      setCopiedCorrection(false);
                    }}
                    className="w-full rounded-xl bg-obsidian border border-line p-3 text-xs text-ink leading-relaxed outline-none focus:border-gold"
                  />
                  <button
                    type="button"
                    data-testid="v5-s7-copy-correction-btn"
                    onClick={() => void handleCopyCorrection()}
                    className="w-full min-h-[44px] flex items-center justify-center gap-1.5 rounded-2xl bg-gold text-btnInk font-semibold text-sm btn-press"
                  >
                    {copiedCorrection ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedCorrection ? "已复制纠偏追问" : "复制纠偏追问给外部 AI"}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
