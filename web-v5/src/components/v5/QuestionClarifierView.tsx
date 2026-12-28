import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Edit3,
  HelpCircle,
  Info,
  RotateCcw,
  SkipForward,
  Sparkles,
} from "lucide-react";
import { GUIDE_QUESTION_CATEGORIES } from "../../registry/moduleMetadataV5";
import { getSkillDisplayName } from "../../registry/moduleAliasesV5";
import {
  buildClarifiedQuestion,
  CLARIFY_MAX_ROUNDS,
  CLARIFY_SLOT_LABELS,
  CLARIFY_TRACK_LABELS,
  computeClarificationRounds,
  type ClarifyQuestionOption,
} from "../../services/questionClarifier";
import type {
  ClarifiedQuestionResult,
  ClarifierDraftProgress,
  ClarifySlotKey,
  ClarifySlotValue,
  GuideQuestionCategoryId,
} from "../../types";

interface Props {
  originalQuestion: string;
  initialCategoryId: GuideQuestionCategoryId | null;
  stepIndex: number;
  savedProgress?: ClarifierDraftProgress | null;
  previousClarified?: ClarifiedQuestionResult | null;
  onChangeStep: (nextStep: number, options?: { replace?: boolean }) => void;
  onStepBack: (prevStep: number) => void;
  onSaveProgress: (progress: ClarifierDraftProgress | null) => void;
  onConfirmAndRecommend: (result: ClarifiedQuestionResult) => void;
  onConfirmAndExplore: (result: ClarifiedQuestionResult) => void;
  onBackToHome: () => void;
}

export const QuestionClarifierView: React.FC<Props> = ({
  originalQuestion,
  initialCategoryId,
  stepIndex,
  savedProgress,
  previousClarified,
  onChangeStep,
  onStepBack,
  onSaveProgress,
  onConfirmAndRecommend,
  onConfirmAndExplore,
  onBackToHome,
}) => {
  const canResume =
    savedProgress &&
    savedProgress.originalQuestion.trim() === originalQuestion.trim();

  const [categoryId, setCategoryId] = useState<GuideQuestionCategoryId>(() => {
    if (canResume && savedProgress?.categoryId) return savedProgress.categoryId;
    if (initialCategoryId) return initialCategoryId;
    if (previousClarified && previousClarified.originalQuestion.trim() === originalQuestion.trim()) {
      return previousClarified.categoryId;
    }
    return computeClarificationRounds(originalQuestion, initialCategoryId).extraction.categoryId;
  });

  const [answers, setAnswers] = useState<Partial<Record<ClarifySlotKey, ClarifySlotValue>>>(() => {
    if (canResume && savedProgress?.answers) return { ...savedProgress.answers };
    return {};
  });

  const [customNotes, setCustomNotes] = useState<Partial<Record<ClarifySlotKey, string>>>(() => {
    if (canResume && savedProgress?.customNotes) return { ...savedProgress.customNotes };
    return {};
  });

  const plan = useMemo(
    () => computeClarificationRounds(originalQuestion, categoryId, answers),
    [originalQuestion, categoryId, answers]
  );

  const [editedText, setEditedText] = useState<string>(() => {
    if (canResume && savedProgress?.editedConfirmedQuestion) {
      return savedProgress.editedConfirmedQuestion;
    }
    return "";
  });
  const [userHasEdited, setUserHasEdited] = useState<boolean>(
    Boolean(canResume && savedProgress?.editedConfirmedQuestion)
  );

  const clampedStep = Math.min(Math.max(0, stepIndex), plan.rounds.length);
  const isConfirmStep = clampedStep >= plan.rounds.length;
  const currentRound = !isConfirmStep ? plan.rounds[clampedStep] : null;

  const autoPreview = useMemo(
    () =>
      buildClarifiedQuestion({
        originalQuestion,
        explicitCategory: categoryId,
        answers,
        askedRounds: plan.rounds.length,
      }),
    [originalQuestion, categoryId, answers, plan.rounds.length]
  );

  // P1-1: 当用户在确认框内手动改写问题时，实时基于编辑稿重判分流、否定、多意图与资料边界
  const effectivePreview = useMemo(
    () =>
      userHasEdited && editedText.trim()
        ? buildClarifiedQuestion({
            originalQuestion,
            explicitCategory: categoryId,
            answers,
            askedRounds: plan.rounds.length,
            editedConfirmedQuestion: editedText,
          })
        : autoPreview,
    [originalQuestion, categoryId, answers, plan.rounds.length, userHasEdited, editedText, autoPreview]
  );

  const displayedConfirmedQuestion = userHasEdited ? editedText : autoPreview.confirmedQuestion;

  // Persist progress so Browser Back / Forward / reload restores current round and selections
  useEffect(() => {
    onSaveProgress({
      originalQuestion: originalQuestion.trim(),
      categoryId,
      roundIndex: Math.min(2, clampedStep) as 0 | 1 | 2,
      answers,
      customNotes,
      editedConfirmedQuestion: userHasEdited ? editedText : undefined,
      updatedAt: new Date().toISOString(),
    });
  }, [originalQuestion, categoryId, clampedStep, answers, customNotes, userHasEdited, editedText]);

  const activeCategoryMeta =
    GUIDE_QUESTION_CATEGORIES.find((c) => c.id === categoryId) || GUIDE_QUESTION_CATEGORIES[0];

  const advanceStep = (nextAnswers: Partial<Record<ClarifySlotKey, ClarifySlotValue>>) => {
    const nextPlan = computeClarificationRounds(originalQuestion, categoryId, nextAnswers);
    onChangeStep(Math.min(clampedStep + 1, nextPlan.rounds.length));
  };

  const handleSelectOption = (slot: ClarifySlotKey, opt: ClarifyQuestionOption) => {
    const nextAnswers: Partial<Record<ClarifySlotKey, ClarifySlotValue>> = {
      ...answers,
      [slot]: {
        value: opt.label,
        code: opt.code,
        source: "selected",
      },
    };
    // If changing Round 1 goal, reset downstream round-2 answer so branches never cross-contaminate
    if (clampedStep === 0 && slot === "goal") {
      delete nextAnswers.timeRange;
      delete nextAnswers.background;
      delete nextAnswers.subject;
    }
    setAnswers(nextAnswers);
    setUserHasEdited(false);
    advanceStep(nextAnswers);
  };

  const handleSubmitCustom = (slot: ClarifySlotKey) => {
    const raw = (customNotes[slot] || "").trim();
    if (!raw) return;
    const nextAnswers: Partial<Record<ClarifySlotKey, ClarifySlotValue>> = {
      ...answers,
      [slot]: {
        value: raw,
        code: `custom_${slot}`,
        source: "custom",
      },
    };
    if (clampedStep === 0 && slot === "goal") {
      delete nextAnswers.timeRange;
      delete nextAnswers.background;
      delete nextAnswers.subject;
    }
    setAnswers(nextAnswers);
    setUserHasEdited(false);
    advanceStep(nextAnswers);
  };

  const handleUnsureOrSkip = (slot: ClarifySlotKey, mode: "unsure" | "skipped") => {
    const nextAnswers: Partial<Record<ClarifySlotKey, ClarifySlotValue>> = {
      ...answers,
      [slot]: {
        value: mode === "unsure" ? "不确定" : "已跳过",
        code: mode,
        source: mode,
      },
    };
    setAnswers(nextAnswers);
    setUserHasEdited(false);
    advanceStep(nextAnswers);
  };

  const handleSkipAllToConfirm = () => {
    onChangeStep(plan.rounds.length);
  };

  const handleStepBack = () => {
    if (clampedStep > 0) {
      onStepBack(clampedStep - 1);
    } else {
      onBackToHome();
    }
  };

  const buildFinalResult = () =>
    buildClarifiedQuestion({
      originalQuestion,
      explicitCategory: categoryId,
      answers,
      askedRounds: plan.rounds.length,
      editedConfirmedQuestion: displayedConfirmedQuestion,
    });

  const handleConfirmRecommend = () => {
    onConfirmAndRecommend(buildFinalResult());
  };

  const handleConfirmExplore = () => {
    onConfirmAndExplore(buildFinalResult());
  };

  const handleResetClarifier = () => {
    setAnswers({});
    setCustomNotes({});
    setUserHasEdited(false);
    setEditedText("");
    onChangeStep(0, { replace: true });
  };

  return (
    <div
      data-testid="v5-s2-clarifier"
      className="min-h-screen bg-obsidian text-ink pb-24 animate-page-enter"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-obsidian/95 backdrop-blur-md border-b border-line px-3.5 sm:px-5 pb-3 safe-top">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              aria-label="返回"
              data-testid="v5-s2-back-btn"
              onClick={handleStepBack}
              className="w-10 h-10 flex items-center justify-center rounded-xl bg-panel border border-line text-ink hover:border-gold/60 btn-press shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-cn-serif text-base font-bold text-ink truncate">
                问题梳理与确认
              </h1>
              <p className="text-[11px] text-inkMuted truncate">
                纯离线规则 · 最多 {CLARIFY_MAX_ROUNDS} 轮 · 保留原话不捏造
              </p>
            </div>
          </div>

          <span className="text-[11px] px-2.5 py-1 rounded-full bg-gold/15 border border-gold/30 text-gold font-semibold shrink-0">
            {isConfirmStep
              ? "编辑确认"
              : `第 ${clampedStep + 1} / ${plan.rounds.length} 轮`}
          </span>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-3.5 sm:px-5 pt-4 space-y-4">
        {/* Preserved Original Question & Category Switcher */}
        <section className="rounded-2xl bg-panel border border-line p-4 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-gold font-cn-serif">你的原始问题（完整保留）</span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-obsidian border border-line text-inkMuted">
              场景：{activeCategoryMeta.label}
            </span>
          </div>
          <p
            data-testid="v5-s2-original-question"
            className="text-sm text-ink bg-obsidian rounded-xl px-3.5 py-2.5 border border-line/70 leading-relaxed break-words"
          >
            {originalQuestion.trim() ? `「${originalQuestion.trim()}」` : "（尚未输入原话，可先选场景或下方补充）"}
          </p>

          {/* Allow switching among the 6 categories anytime */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="切换六类问题场景">
            {GUIDE_QUESTION_CATEGORIES.map((cat) => {
              const active = cat.id === categoryId;
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`v5-s2-cat-${cat.id}`}
                  aria-pressed={active}
                  onClick={() => {
                    if (cat.id === categoryId) return;
                    setCategoryId(cat.id);
                    setAnswers({});
                    setUserHasEdited(false);
                    onChangeStep(0, { replace: true });
                  }}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-medium border btn-press ${
                    active
                      ? "bg-gold text-btnInk border-gold"
                      : "bg-obsidian text-inkMuted border-line hover:text-ink"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Transparently show already-explicit slots skipped from re-asking */}
          {plan.extraction.skippedExplicitSlots.length > 0 && (
            <div
              data-testid="v5-s2-explicit-skipped"
              className="rounded-xl bg-obsidian/80 border border-gold/25 px-3 py-2 text-[11px] text-inkMuted flex flex-wrap items-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-gold shrink-0" />
              <span className="text-ink font-medium">已从原话识别（不再重复追问）：</span>
              {plan.extraction.skippedExplicitSlots.map((slotKey) => (
                <span
                  key={slotKey}
                  className="px-2 py-0.5 rounded-md bg-gold/12 text-gold border border-gold/25"
                >
                  {CLARIFY_SLOT_LABELS[slotKey]}：{plan.extraction.extracted[slotKey]?.value}
                </span>
              ))}
            </div>
          )}
        </section>

        {/* Clarification Round Card (max 2 rounds) OR Final Edit & Confirm Card */}
        {currentRound ? (
          <section
            data-testid={`v5-s2-round-${currentRound.roundIndex}`}
            className="rounded-3xl bg-panel border border-gold/40 p-4 sm:p-5 shadow-sm space-y-4 animate-fade-up"
          >
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-gold">
                第 {clampedStep + 1} 轮澄清（共最多 {plan.rounds.length} 轮）· {CLARIFY_SLOT_LABELS[currentRound.slot]}
              </div>
              <h2 className="font-cn-serif text-lg font-bold text-ink leading-snug">
                {currentRound.title}
              </h2>
              <p className="text-xs text-inkMuted leading-relaxed">{currentRound.helperText}</p>
            </div>

            {/* Choice options */}
            <div className="space-y-2.5">
              {currentRound.options.map((opt) => {
                const picked = answers[currentRound.slot]?.code === opt.code;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`v5-s2-opt-${opt.id}`}
                    onClick={() => handleSelectOption(currentRound.slot, opt)}
                    className={`w-full text-left rounded-2xl border p-3.5 transition-colors btn-press flex items-center justify-between gap-3 ${
                      picked
                        ? "bg-gold/14 border-gold shadow-sm"
                        : "bg-obsidian border-line hover:border-gold/60"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-cn-serif text-sm font-bold text-ink">{opt.label}</div>
                      {opt.desc && (
                        <div className="text-xs text-inkMuted mt-0.5 leading-relaxed">{opt.desc}</div>
                      )}
                    </div>
                    <ArrowRight className="w-4 h-4 text-gold shrink-0" />
                  </button>
                );
              })}
            </div>

            {/* Optional Custom Supplement */}
            {currentRound.allowCustom && (
              <div className="pt-1 space-y-2">
                <label className="block text-xs text-inkMuted">或者自行补充（不会覆盖原话）</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    data-testid={`v5-s2-custom-input-${currentRound.slot}`}
                    value={customNotes[currentRound.slot] || ""}
                    onChange={(e) =>
                      setCustomNotes((prev) => ({ ...prev, [currentRound.slot]: e.target.value }))
                    }
                    placeholder={currentRound.customPlaceholder}
                    className="flex-1 min-w-0 min-h-[42px] rounded-xl bg-obsidian border border-line focus:border-gold px-3 py-2 text-xs sm:text-sm text-ink outline-none"
                  />
                  <button
                    type="button"
                    data-testid={`v5-s2-custom-submit-${currentRound.slot}`}
                    disabled={!(customNotes[currentRound.slot] || "").trim()}
                    onClick={() => handleSubmitCustom(currentRound.slot)}
                    className="min-h-[42px] px-3.5 rounded-xl bg-gold text-btnInk text-xs font-semibold disabled:opacity-45 btn-press shrink-0"
                  >
                    确认补充
                  </button>
                </div>
              </div>
            )}

            {/* Unsure / Skip / Jump straight to Confirm */}
            <div className="pt-2 border-t border-line/70 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid={`v5-s2-unsure-${currentRound.slot}`}
                  onClick={() => handleUnsureOrSkip(currentRound.slot, "unsure")}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-obsidian border border-line hover:border-gold/50 text-xs text-ink inline-flex items-center gap-1.5 btn-press"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-gold" />
                  <span>不确定</span>
                </button>
                <button
                  type="button"
                  data-testid={`v5-s2-skip-${currentRound.slot}`}
                  onClick={() => handleUnsureOrSkip(currentRound.slot, "skipped")}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-obsidian border border-line hover:border-gold/50 text-xs text-inkMuted hover:text-ink inline-flex items-center gap-1.5 btn-press"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>跳过此题</span>
                </button>
              </div>

              <button
                type="button"
                data-testid="v5-s2-skip-all"
                onClick={handleSkipAllToConfirm}
                className="text-xs text-gold hover:underline font-medium py-1"
              >
                跳过整理，直接确认原话 →
              </button>
            </div>
          </section>
        ) : (
          /* Final Edit & Confirm Step */
          <section
            data-testid="v5-s2-confirm-card"
            className="rounded-3xl bg-panel border border-gold/45 p-4 sm:p-5 shadow-sm space-y-4 animate-fade-up"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1 min-w-0">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {plan.rounds.length === 0
                      ? "你的问题已经很明确，已跳过重复追问"
                      : "问题整理完成，请核对或微调后确认"}
                  </span>
                </div>
                <h2 className="font-cn-serif text-lg font-bold text-ink">
                  确认即将带入探索页与提示词的问题
                </h2>
              </div>

              {plan.rounds.length > 0 && (
                <button
                  type="button"
                  data-testid="v5-s2-restart-btn"
                  onClick={handleResetClarifier}
                  className="inline-flex items-center gap-1 text-xs text-inkMuted hover:text-ink px-2.5 py-1.5 rounded-xl bg-obsidian border border-line btn-press shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>重新选择</span>
                </button>
              )}
            </div>

            {/* Structured Summary Chips (live re-evaluated when user edits text) */}
            <div
              data-testid="v5-s2-structured-summary"
              className="rounded-2xl bg-obsidian border border-line p-3.5 space-y-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-inkMuted">问题类型分流：</span>
                <span
                  data-testid="v5-s2-track-badge"
                  data-track={effectivePreview.track}
                  className="px-2.5 py-0.5 rounded-full bg-gold/15 border border-gold/35 text-gold font-semibold"
                >
                  {CLARIFY_TRACK_LABELS[effectivePreview.track]}
                </span>
                {effectivePreview.reEvaluatedFromEdit && (
                  <span
                    data-testid="v5-s2-reeval-badge"
                    className="px-2 py-0.5 rounded-full bg-panel border border-gold/30 text-[11px] text-gold"
                  >
                    已按编辑内容重判
                  </span>
                )}
              </div>

              {effectivePreview.negatedTopics && effectivePreview.negatedTopics.length > 0 && (
                <div
                  data-testid="v5-s2-negated-chips"
                  className="flex flex-wrap items-center gap-1.5 text-[11px] text-inkMuted"
                >
                  <span>已识别排除方向：</span>
                  {effectivePreview.negatedTopics.map((topic) => (
                    <span
                      key={topic}
                      className="px-2 py-0.5 rounded-md bg-panel border border-line text-ink"
                    >
                      不看 {topic}
                    </span>
                  ))}
                </div>
              )}

              {effectivePreview.moduleConstraints &&
                effectivePreview.moduleConstraints.excludedSkillIds.length > 0 && (
                  <div
                    data-testid="v5-s2-excluded-skills"
                    className="flex flex-wrap items-center gap-1.5 text-[11px] text-inkMuted"
                  >
                    <span>已识别排除术数：</span>
                    {effectivePreview.moduleConstraints.excludedSkillIds.map((id) => (
                      <span
                        key={id}
                        data-excluded-skill-id={id}
                        className="px-2 py-0.5 rounded-md bg-panel border border-[var(--danger-border)] text-ink"
                      >
                        不推 {getSkillDisplayName(id)}
                      </span>
                    ))}
                  </div>
                )}

              {effectivePreview.moduleConstraints &&
                (effectivePreview.moduleConstraints.onlySkillIds.length > 0 ||
                  effectivePreview.moduleConstraints.preferredSkillIds.length > 0) && (() => {
                  const mc = effectivePreview.moduleConstraints!;
                  const isExclusive = mc.onlySkillIds.length > 0;
                  const ids = isExclusive ? mc.onlySkillIds : mc.preferredSkillIds;
                  return (
                    <div
                      data-testid="v5-s2-preferred-skills"
                      data-exclusive={isExclusive ? "true" : "false"}
                      className="flex flex-wrap items-center gap-1.5 text-[11px] text-inkMuted"
                    >
                      <span>{isExclusive ? "已识别仅限指定：" : "已识别优先偏好："}</span>
                      {ids.map((id) => (
                        <span
                          key={id}
                          data-preferred-skill-id={id}
                          className="px-2 py-0.5 rounded-md bg-gold/15 border border-gold/40 text-gold font-medium"
                        >
                          {isExclusive ? "仅看 " : "优先 "}
                          {getSkillDisplayName(id)}
                        </span>
                      ))}
                    </div>
                  );
                })()}

              {effectivePreview.moduleConstraints &&
                effectivePreview.moduleConstraints.conflicts.length > 0 && (
                  <div
                    data-testid="v5-s2-conflict-notice"
                    className="rounded-xl alert-danger border border-[var(--danger-border)] px-3 py-2 text-[11px] space-y-1"
                  >
                    <div className="font-semibold">检测到互斥条件（按排除优先处理）</div>
                    {effectivePreview.moduleConstraints.conflicts.map((c) => (
                      <p key={c.skillId}>{c.reason}</p>
                    ))}
                  </div>
                )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {(["goal", "subject", "timeRange", "background"] as ClarifySlotKey[]).map((k) => {
                  const slot = effectivePreview[k];
                  const sourceLabel =
                    slot?.source === "extracted"
                      ? "原话已明确"
                      : slot?.source === "selected"
                      ? "已选择"
                      : slot?.source === "custom"
                      ? "自行补充"
                      : slot?.source === "unsure"
                      ? "不确定"
                      : slot?.source === "skipped"
                      ? "已跳过"
                      : "未填（不捏造）";
                  return (
                    <div
                      key={k}
                      className="rounded-xl bg-panel border border-line/70 px-3 py-2 space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-1 text-[11px] text-inkMuted">
                        <span>{CLARIFY_SLOT_LABELS[k]}</span>
                        <span className="text-gold">{sourceLabel}</span>
                      </div>
                      <div className="text-xs text-ink font-medium break-words">
                        {slot ? slot.value : "—"}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Editable Confirmed Question Textarea */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="v5-s2-confirmed-textarea"
                  className="text-xs font-semibold text-ink inline-flex items-center gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5 text-gold" />
                  <span>可编辑确认问题（改写后会即时重判推荐，并带入所选术数提示词）</span>
                </label>
                {userHasEdited && (
                  <button
                    type="button"
                    onClick={() => {
                      setUserHasEdited(false);
                      setEditedText("");
                    }}
                    className="text-[11px] text-gold hover:underline"
                  >
                    还原整理稿
                  </button>
                )}
              </div>
              <textarea
                id="v5-s2-confirmed-textarea"
                data-testid="v5-s2-confirmed-input"
                rows={3}
                value={displayedConfirmedQuestion}
                onChange={(e) => {
                  setUserHasEdited(true);
                  setEditedText(e.target.value);
                }}
                placeholder="可在此微调最终想问的问题…"
                className="w-full rounded-2xl bg-obsidian border border-line focus:border-gold px-3.5 py-3 text-sm text-ink leading-relaxed outline-none"
              />
            </div>

            {/* Material & Scope Notes */}
            {effectivePreview.materialNotes.length > 0 && (
              <div
                data-testid="v5-s2-material-notes"
                className="rounded-2xl bg-obsidian/80 border border-line p-3.5 space-y-1.5 text-xs text-inkMuted leading-relaxed"
              >
                <div className="flex items-center gap-1.5 text-ink font-semibold">
                  <Info className="w-3.5 h-3.5 text-gold shrink-0" />
                  <span>资料与使用边界提示（下一步将基于本地规则给出 1 个首选 + 最多 2 个备选，也可随时手动改选）</span>
                </div>
                {effectivePreview.materialNotes.map((note, idx) => (
                  <p key={idx}>{note}</p>
                ))}
              </div>
            )}

            {/* Confirm CTAs: Primary -> S3 Offline Recommendation; Secondary -> Manual Explore */}
            <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                data-testid="v5-s2-confirm-go-recommend"
                onClick={handleConfirmRecommend}
                className="flex-1 min-h-[48px] px-4 py-3 rounded-2xl bg-gold text-btnInk font-semibold text-sm shadow-sm flex items-center justify-center gap-2 btn-press hover:shadow-md"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>确认问题，查看离线术数推荐</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
              <button
                type="button"
                data-testid="v5-s2-confirm-go-explore"
                onClick={handleConfirmExplore}
                className="sm:w-auto min-h-[48px] px-4 py-3 rounded-2xl bg-obsidian border border-gold/45 text-gold text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 btn-press"
              >
                <Compass className="w-4 h-4 shrink-0" />
                <span>直接去探索页手动选</span>
              </button>
              <button
                type="button"
                onClick={onBackToHome}
                className="sm:w-auto min-h-[48px] px-4 py-3 rounded-2xl bg-obsidian border border-line text-xs sm:text-sm text-ink font-medium btn-press"
              >
                返回首页
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
