import React, { useMemo } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Edit3,
  Info,
  Layers,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { SKILL_CATALOG } from "../../registry/skillRegistry";
import { getSkillDisplayName } from "../../registry/moduleAliasesV5";
import { CLARIFY_TRACK_LABELS } from "../../services/questionClarifier";
import {
  recommendModulesOffline,
  type RecommendedModuleCard,
} from "../../services/moduleRecommender";
import type {
  ClarifiedQuestionResult,
  ReportGuideContext,
  SkillMeta,
  UserMaterialChecklist,
} from "../../types";

interface Props {
  clarified: ClarifiedQuestionResult;
  materialOverrides?: UserMaterialChecklist | null;
  onUpdateMaterials: (next: UserMaterialChecklist | null) => void;
  onSelectSkill: (
    skill: SkillMeta,
    confirmedQuestion: string,
    guideContext?: ReportGuideContext
  ) => void;
  onOpenClassics: () => void;
  onManualExplore: () => void;
  onEditQuestion: () => void;
  onSwitchToPro: () => void;
  onBack: () => void;
}

function MaterialStatusBadge({ status }: { status: RecommendedModuleCard["materialMatchStatus"] }) {
  if (status === "ready") {
    return (
      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#2e7d47]/15 text-[#2e7d47] border border-[#2e7d47]/30 font-medium">
        资料已满足
      </span>
    );
  }
  if (status === "partial_fallback") {
    return (
      <span className="text-[10px] px-2 py-0.5 rounded-full bg-gold/15 text-gold border border-gold/35 font-medium">
        缺资料替代路径
      </span>
    );
  }
  return (
    <span className="text-[10px] px-2 py-0.5 rounded-full bg-obsidian text-inkMuted border border-line font-medium">
      排盘前需核对资料
    </span>
  );
}

export const GuideRecommendationView: React.FC<Props> = ({
  clarified,
  materialOverrides,
  onUpdateMaterials,
  onSelectSkill,
  onOpenClassics,
  onManualExplore,
  onEditQuestion,
  onSwitchToPro,
  onBack,
}) => {
  const result = useMemo(
    () =>
      recommendModulesOffline({
        clarified,
        materialOverrides,
      }),
    [clarified, materialOverrides]
  );

  const handleOpenRecommendedSkill = (
    card: RecommendedModuleCard,
    role: "s3_primary" | "s3_alternative"
  ) => {
    const skill = SKILL_CATALOG.find((s) => s.id === card.skillId);
    if (!skill) return;
    const guideContext: ReportGuideContext = {
      source: role,
      originalQuestion: result.originalQuestion,
      confirmedQuestion: result.confirmedQuestion,
      track: result.track,
      timeHorizon: clarified.timeHorizon,
      subjectType: clarified.subjectType,
      recommendationReason: card.reason,
      requiredMaterials: card.requiredMaterials,
      scopeAndLimits: card.scopeAndLimits,
      missingMaterials: result.missingMaterials,
      negatedTopics: clarified.negatedTopics,
      excludedSkillIds: result.excludedSkillIds,
      confirmedAt: clarified.confirmedAt,
    };
    onSelectSkill(skill, result.confirmedQuestion, guideContext);
  };

  const effMat = result.effectiveMaterials;
  const showLongPersonalToggles = result.track === "long_personal";
  const showRelationshipToggles = result.track === "relationship_pair";
  const showEnvToggles = result.track === "environment";

  return (
    <div
      data-testid="v5-s3-recommendation"
      data-decision-mode={result.decisionMode}
      data-rule-id={result.matchedRuleId}
      className="min-h-screen bg-obsidian text-ink pb-24 animate-page-enter"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-obsidian/95 backdrop-blur-md border-b border-line px-3.5 sm:px-5 pb-3 safe-top">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              aria-label="返回"
              data-testid="v5-s3-back-btn"
              onClick={onBack}
              className="w-10 h-10 flex items-center justify-center rounded-xl bg-panel border border-line text-ink hover:border-gold/60 btn-press shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-cn-serif text-base font-bold text-ink truncate">
                离线术数推荐
              </h1>
              <p className="text-[11px] text-inkMuted truncate">
                {result.constraintSummary.exclusiveMode
                  ? "纯离线规则 · 仅限指定模式 · 不附加无关备选"
                  : "本地可配置规则 · 1 首选 + 最多 2 备选 · 可随时手动改选"}
              </p>
            </div>
          </div>

          <span className="text-[11px] px-2.5 py-1 rounded-full bg-gold/15 border border-gold/30 text-gold font-semibold shrink-0">
            纯离线规则
          </span>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-3.5 sm:px-5 pt-4 space-y-4">
        {/* Confirmed Question Recap */}
        <section
          data-testid="v5-s3-question-card"
          className="rounded-2xl bg-panel border border-line p-4 space-y-2.5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="text-xs font-bold text-gold font-cn-serif">已确认问题</span>
              <span
                data-testid="v5-s3-track-badge"
                data-track={result.track}
                className="text-[11px] px-2 py-0.5 rounded-full bg-obsidian border border-gold/35 text-ink"
              >
                {CLARIFY_TRACK_LABELS[result.track]}
              </span>
              {clarified.reEvaluatedFromEdit && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-gold/15 text-gold border border-gold/30">
                  已按改写重判
                </span>
              )}
            </div>
            <button
              type="button"
              data-testid="v5-s3-edit-question-btn"
              onClick={onEditQuestion}
              className="inline-flex items-center gap-1 text-xs text-gold hover:underline font-medium shrink-0"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>修改问题</span>
            </button>
          </div>

          <p
            data-testid="v5-s3-confirmed-question"
            className="text-sm text-ink bg-obsidian rounded-xl px-3.5 py-2.5 border border-line/70 leading-relaxed break-words"
          >
            「{result.confirmedQuestion || "（未输入具体问题）"}」
          </p>

          {result.originalQuestion.trim() &&
            result.originalQuestion.trim() !== result.confirmedQuestion.trim() && (
              <p className="text-[11px] text-inkMuted break-words">
                保留原话：{result.originalQuestion.trim()}
              </p>
            )}

          {clarified.negatedTopics && clarified.negatedTopics.length > 0 && (
            <div
              data-testid="v5-s3-negated-topics"
              className="flex flex-wrap items-center gap-1.5 text-[11px] text-inkMuted"
            >
              <span>已排除方向：</span>
              {clarified.negatedTopics.map((t) => (
                <span
                  key={t}
                  className="px-2 py-0.5 rounded-md bg-obsidian border border-line text-ink"
                >
                  不含 {t}
                </span>
              ))}
            </div>
          )}

          {result.excludedSkillIds.length > 0 && (
            <div
              data-testid="v5-s3-excluded-skills"
              className="flex flex-wrap items-center gap-1.5 text-[11px] text-inkMuted"
            >
              <span>已排除术数（首选与全部备选均不推）：</span>
              {result.excludedSkillIds.map((id) => (
                <span
                  key={id}
                  data-excluded-skill-id={id}
                  className="px-2 py-0.5 rounded-md bg-obsidian border border-[var(--danger-border)] text-ink"
                >
                  不推 {getSkillDisplayName(id)}
                </span>
              ))}
            </div>
          )}

          {(result.onlySkillIds.length > 0 || result.preferredSkillIds.length > 0) && (
            <div
              data-testid="v5-s3-preferred-skills"
              data-exclusive={result.onlySkillIds.length > 0 ? "true" : "false"}
              className="flex flex-wrap items-center gap-1.5 text-[11px] text-inkMuted"
            >
              <span>{result.onlySkillIds.length > 0 ? "仅限指定术数：" : "优先偏好术数："}</span>
              {(result.onlySkillIds.length > 0 ? result.onlySkillIds : result.preferredSkillIds).map((id) => (
                <span
                  key={id}
                  data-preferred-skill-id={id}
                  className="px-2 py-0.5 rounded-md bg-gold/15 border border-gold/35 text-gold font-medium"
                >
                  {result.onlySkillIds.length > 0 ? "仅看 " : "优先 "}
                  {getSkillDisplayName(id)}
                </span>
              ))}
            </div>
          )}

          {result.conflicts.length > 0 && (
            <div
              data-testid="v5-s3-conflict-notice"
              className="rounded-xl alert-danger border border-[var(--danger-border)] px-3 py-2 text-xs space-y-1"
            >
              <div className="font-semibold">检测到互斥的术数条件（按排除优先已拦截）</div>
              {result.conflicts.map((c) => (
                <p key={c.skillId}>{c.reason}</p>
              ))}
            </div>
          )}
        </section>

        {/* Interactive Material Availability Check (live recomputation, zero fabrication) */}
        {(showLongPersonalToggles || showRelationshipToggles || showEnvToggles) && (
          <section
            data-testid="v5-s3-material-toggles"
            className="rounded-2xl bg-panel border border-gold/35 p-4 space-y-2.5 shadow-sm"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <CheckCircle2 className="w-4 h-4 text-gold shrink-0" />
              <span>核对手头可用资料（切换后即时调整推荐，绝不擅自补造资料）</span>
            </div>

            {showLongPersonalToggles && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="v5-s3-mat-birth-full"
                  aria-pressed={effMat.hasBirthDate !== "no" && effMat.hasExactBirthTime === "yes"}
                  onClick={() =>
                    onUpdateMaterials({
                      ...effMat,
                      hasBirthDate: "yes",
                      hasExactBirthTime: "yes",
                    })
                  }
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium border btn-press ${
                    effMat.hasBirthDate !== "no" && effMat.hasExactBirthTime === "yes"
                      ? "bg-gold text-btnInk border-gold"
                      : "bg-obsidian text-inkMuted border-line hover:text-ink"
                  }`}
                >
                  有准确出生日期与时刻
                </button>
                <button
                  type="button"
                  data-testid="v5-s3-mat-birth-notime"
                  aria-pressed={effMat.hasBirthDate !== "no" && effMat.hasExactBirthTime === "no"}
                  onClick={() =>
                    onUpdateMaterials({
                      ...effMat,
                      hasBirthDate: "yes",
                      hasExactBirthTime: "no",
                    })
                  }
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium border btn-press ${
                    effMat.hasBirthDate !== "no" && effMat.hasExactBirthTime === "no"
                      ? "bg-gold text-btnInk border-gold"
                      : "bg-obsidian text-inkMuted border-line hover:text-ink"
                  }`}
                >
                  仅有出生日期（无准确时辰）
                </button>
                <button
                  type="button"
                  data-testid="v5-s3-mat-birth-none"
                  aria-pressed={effMat.hasBirthDate === "no"}
                  onClick={() =>
                    onUpdateMaterials({
                      ...effMat,
                      hasBirthDate: "no",
                      hasExactBirthTime: "no",
                    })
                  }
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium border btn-press ${
                    effMat.hasBirthDate === "no"
                      ? "bg-gold text-btnInk border-gold"
                      : "bg-obsidian text-inkMuted border-line hover:text-ink"
                  }`}
                >
                  连出生日期也不确定
                </button>
              </div>
            )}

            {showRelationshipToggles && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="v5-s3-mat-pair-full"
                  aria-pressed={effMat.hasPartnerBirthDate === "yes" && effMat.hasPartnerBirthTime === "yes"}
                  onClick={() =>
                    onUpdateMaterials({
                      ...effMat,
                      hasPartnerBirthDate: "yes",
                      hasPartnerBirthTime: "yes",
                    })
                  }
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium border btn-press ${
                    effMat.hasPartnerBirthDate === "yes" && effMat.hasPartnerBirthTime === "yes"
                      ? "bg-gold text-btnInk border-gold"
                      : "bg-obsidian text-inkMuted border-line hover:text-ink"
                  }`}
                >
                  有双方准确生日与时刻
                </button>
                <button
                  type="button"
                  data-testid="v5-s3-mat-pair-dateonly"
                  aria-pressed={effMat.hasPartnerBirthDate === "yes" && effMat.hasPartnerBirthTime === "no"}
                  onClick={() =>
                    onUpdateMaterials({
                      ...effMat,
                      hasPartnerBirthDate: "yes",
                      hasPartnerBirthTime: "no",
                    })
                  }
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium border btn-press ${
                    effMat.hasPartnerBirthDate === "yes" && effMat.hasPartnerBirthTime === "no"
                      ? "bg-gold text-btnInk border-gold"
                      : "bg-obsidian text-inkMuted border-line hover:text-ink"
                  }`}
                >
                  仅有双方生日（无对方时辰）
                </button>
                <button
                  type="button"
                  data-testid="v5-s3-mat-pair-none"
                  aria-pressed={effMat.hasPartnerBirthDate === "no"}
                  onClick={() =>
                    onUpdateMaterials({
                      ...effMat,
                      hasPartnerBirthDate: "no",
                      hasPartnerBirthTime: "no",
                    })
                  }
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium border btn-press ${
                    effMat.hasPartnerBirthDate === "no"
                      ? "bg-gold text-btnInk border-gold"
                      : "bg-obsidian text-inkMuted border-line hover:text-ink"
                  }`}
                >
                  暂缺对方出生资料
                </button>
              </div>
            )}

            {showEnvToggles && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="v5-s3-mat-env-yes"
                  aria-pressed={effMat.hasHouseFacingAndPeriod !== "no"}
                  onClick={() =>
                    onUpdateMaterials({ ...effMat, hasHouseFacingAndPeriod: "yes" })
                  }
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium border btn-press ${
                    effMat.hasHouseFacingAndPeriod !== "no"
                      ? "bg-gold text-btnInk border-gold"
                      : "bg-obsidian text-inkMuted border-line hover:text-ink"
                  }`}
                >
                  已实测房屋坐向与落成元运
                </button>
                <button
                  type="button"
                  data-testid="v5-s3-mat-env-no"
                  aria-pressed={effMat.hasHouseFacingAndPeriod === "no"}
                  onClick={() =>
                    onUpdateMaterials({ ...effMat, hasHouseFacingAndPeriod: "no" })
                  }
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium border btn-press ${
                    effMat.hasHouseFacingAndPeriod === "no"
                      ? "bg-gold text-btnInk border-gold"
                      : "bg-obsidian text-inkMuted border-line hover:text-ink"
                  }`}
                >
                  暂缺坐向或元运
                </button>
              </div>
            )}
          </section>
        )}

        {/* Headline Summary */}
        <section className="space-y-3">
          <div className="flex items-start gap-2 px-0.5">
            {result.decisionMode === "out_of_scope" ? (
              <ShieldAlert className="w-5 h-5 text-[var(--danger)] shrink-0 mt-0.5" />
            ) : result.decisionMode === "missing_materials_fallback" ||
              result.decisionMode === "ambiguous_manual" ? (
              <AlertTriangle className="w-5 h-5 text-gold shrink-0 mt-0.5" />
            ) : (
              <Sparkles className="w-5 h-5 text-gold shrink-0 mt-0.5" />
            )}
            <h2
              data-testid="v5-s3-headline"
              className="font-cn-serif text-base sm:text-lg font-bold text-ink leading-snug"
            >
              {result.headline}
            </h2>
          </div>

          {/* Direct Classics Action (no personal birth data / casting forced) */}
          {result.directToolAction && (
            <div
              data-testid="v5-s3-direct-classics-card"
              className="rounded-3xl bg-panel border border-gold/50 p-4 sm:p-5 shadow-sm space-y-3"
            >
              <div className="flex items-center gap-2 text-gold font-cn-serif font-bold text-base">
                <BookOpen className="w-5 h-5 shrink-0" />
                <span>古籍藏书阁直达（免生辰 · 免起盘）</span>
              </div>
              <p className="text-xs sm:text-sm text-ink leading-relaxed">
                {result.directToolAction.reason}
              </p>
              <button
                type="button"
                data-testid="v5-s3-open-classics"
                onClick={onOpenClassics}
                className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-gold text-btnInk font-semibold text-sm flex items-center justify-center gap-2 btn-press shadow-sm"
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>{result.directToolAction.label}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          )}

          {/* Primary Recommendation Card (at most 1) */}
          {result.primary && (
            <article
              data-testid="v5-s3-primary-card"
              data-skill-id={result.primary.skillId}
              className="rounded-3xl bg-panel border-2 border-gold/60 p-4 sm:p-5 shadow-sm space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-gold text-btnInk font-bold shrink-0">
                    {result.constraintSummary.exclusiveMode && result.alternatives.length === 0
                      ? "仅限指定"
                      : "首选推荐"}
                  </span>
                  <h3 className="font-cn-serif text-lg font-bold text-ink break-words">
                    {result.primary.skillName}
                  </h3>
                </div>
                <MaterialStatusBadge status={result.primary.materialMatchStatus} />
              </div>

              {result.constraintSummary.exclusiveMode && result.alternatives.length === 0 && (
                <div
                  data-testid="v5-s3-exclusive-badge"
                  className="text-[11px] px-3 py-1.5 rounded-xl bg-gold/10 border border-gold/30 text-gold"
                >
                  已按你的「仅限指定」要求只展示此项，不附带其他备选术数。
                </div>
              )}

              <div className="space-y-2 text-xs sm:text-sm leading-relaxed">
                <p className="text-ink">
                  <span className="font-semibold text-gold">推荐理由：</span>
                  {result.primary.reason}
                </p>

                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-xs text-inkMuted font-medium">所需资料清单：</span>
                  {result.primary.requiredMaterials.map((m) => (
                    <span
                      key={m}
                      className="text-[11px] px-2 py-0.5 rounded-lg bg-obsidian border border-line text-ink"
                    >
                      {m}
                    </span>
                  ))}
                </div>

                <div className="rounded-2xl bg-obsidian border border-line/80 p-3 space-y-1 text-xs text-inkMuted">
                  <div>
                    <strong className="text-ink">适用范围与限制：</strong>
                    {result.primary.scopeAndLimits}
                  </div>
                  <div>
                    <strong className="text-ink">时间尺度：</strong>
                    {result.primary.supportedTimeRange}
                  </div>
                  <div>
                    <strong className="text-ink">验证依据层级：</strong>
                    {result.primary.evidenceTierLabel}
                  </div>
                </div>
              </div>

              <button
                type="button"
                data-testid="v5-s3-use-primary"
                onClick={() => handleOpenRecommendedSkill(result.primary!, "s3_primary")}
                className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-gold text-btnInk font-semibold text-sm shadow-sm flex items-center justify-center gap-2 btn-press hover:shadow-md"
              >
                <span>带入已确认问题，使用「{result.primary.skillName}」</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </article>
          )}

          {/* Alternative Recommendation Cards (at most 2) */}
          {result.alternatives.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-inkMuted px-0.5">
                备选术数（最多 2 项 · 可按偏好改选）
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {result.alternatives.map((alt) => (
                  <article
                    key={alt.skillId}
                    data-testid={`v5-s3-alt-card-${alt.skillId}`}
                    data-skill-id={alt.skillId}
                    className="rounded-2xl bg-panel border border-line hover:border-gold/55 p-4 shadow-sm flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <h4 className="font-cn-serif text-sm font-bold text-ink">{alt.skillName}</h4>
                        <MaterialStatusBadge status={alt.materialMatchStatus} />
                      </div>
                      <p className="text-xs text-ink leading-relaxed">{alt.reason}</p>
                      <div className="flex flex-wrap gap-1">
                        {alt.requiredMaterials.map((m) => (
                          <span
                            key={m}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-obsidian border border-line/80 text-inkMuted"
                          >
                            {m}
                          </span>
                        ))}
                      </div>
                      <p className="text-[11px] text-inkMuted leading-relaxed">
                        限制：{alt.scopeAndLimits}
                      </p>
                    </div>

                    <button
                      type="button"
                      data-testid={`v5-s3-use-alt-${alt.skillId}`}
                      onClick={() => handleOpenRecommendedSkill(alt, "s3_alternative")}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-obsidian border border-gold/45 hover:border-gold text-gold text-xs font-semibold flex items-center justify-center gap-1.5 btn-press"
                    >
                      <span>改选此术数</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </article>
                ))}
              </div>
            </div>
          )}

          {/* Out-of-scope, Conflict, All-Excluded, or Ambiguous Honest Guidance Card (zero forced recommendation) */}
          {!result.primary && !result.directToolAction && (
            <div
              data-testid="v5-s3-honest-boundary"
              className={`rounded-3xl border p-4 sm:p-5 space-y-2.5 text-xs sm:text-sm leading-relaxed ${
                result.decisionMode === "out_of_scope" ||
                result.matchedRuleId === "rule_module_constraint_conflict"
                  ? "alert-danger border-[var(--danger-border)]"
                  : "bg-panel border-gold/40 text-ink"
              }`}
            >
              <div className="font-cn-serif font-bold">
                {result.decisionMode === "out_of_scope"
                  ? "未自动推荐任何术数模块"
                  : result.matchedRuleId === "rule_module_constraint_conflict"
                  ? "检测到冲突的排除/指定条件，已暂缓自动推荐"
                  : result.matchedRuleId === "rule_all_candidates_excluded_manual"
                  ? "可用候选术数已全部排除，请前往探索页手动挑选"
                  : result.matchedRuleId === "rule_unadapted_only_manual"
                  ? "指定术数暂未适配自动推荐，可前往探索页手动打开"
                  : result.matchedRuleId === "rule_requested_module_missing_materials"
                  ? "指定术数缺少必需前提资料，暂未自动推荐（严禁擅自填正午）"
                  : result.matchedRuleId === "rule_scope_mismatch_only_manual"
                  ? "指定术数与当前问题用途不匹配，请调整问题或手动选择"
                  : "未硬凑单一推荐，请按需补充或手动选择"}
              </div>
              {result.honestNotices.map((n, idx) => (
                <p key={idx}>{n}</p>
              ))}
              {result.decisionMode !== "out_of_scope" && (
                <div className="pt-1 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="v5-s3-boundary-edit-btn"
                    onClick={onEditQuestion}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-obsidian border border-gold/45 text-gold text-xs font-semibold btn-press"
                  >
                    修改问题 / 调整排除条件
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Missing Materials & Transparent Boundary Notices */}
          {(result.missingMaterials.length > 0 ||
            (result.honestNotices.length > 0 && (result.primary || result.directToolAction)) ||
            result.notRecommendedNotes.length > 0) && (
            <section
              data-testid="v5-s3-notices"
              className="rounded-2xl bg-panel/80 border border-line p-4 space-y-2.5 text-xs text-inkMuted leading-relaxed"
            >
              {result.missingMaterials.length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-gold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>需确认或缺少的资料</span>
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-ink">
                    {result.missingMaterials.map((m, idx) => (
                      <li key={idx}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}

              {result.honestNotices.length > 0 && (result.primary || result.directToolAction) && (
                <div className="space-y-1">
                  <div className="font-semibold text-ink flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-gold shrink-0" />
                    <span>使用边界与透明度说明</span>
                  </div>
                  {result.honestNotices.map((n, idx) => (
                    <p key={idx}>{n}</p>
                  ))}
                </div>
              )}

              {result.notRecommendedNotes.length > 0 && (
                <div className="space-y-1 pt-1 border-t border-line/70">
                  <div className="font-semibold text-ink">为什么未推荐其他路径</div>
                  {result.notRecommendedNotes.map((n, idx) => (
                    <p key={idx}>{n}</p>
                  ))}
                </div>
              )}
            </section>
          )}
        </section>

        {/* Manual Override / Explore 41 Modules / Pro Mode */}
        <section className="pt-1 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            data-testid="v5-s3-manual-explore"
            onClick={onManualExplore}
            className="flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-panel border border-gold/45 hover:border-gold text-gold text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 btn-press"
          >
            <Compass className="w-4 h-4 shrink-0" />
            <span>手动改选 · 去探索页浏览全部 41 项</span>
          </button>
          <button
            type="button"
            data-testid="v5-s3-enter-pro"
            onClick={onSwitchToPro}
            className="sm:w-auto min-h-[46px] px-4 py-2.5 rounded-2xl bg-panel border border-line hover:border-gold/60 text-ink text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 btn-press"
          >
            <Layers className="w-4 h-4 text-gold shrink-0" />
            <span>进入专业模式</span>
          </button>
        </section>
      </main>
    </div>
  );
};
