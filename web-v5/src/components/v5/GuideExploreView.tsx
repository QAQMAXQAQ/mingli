import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Info,
  Search,
  Sparkles,
  Star,
  Trash2,
  Zap,
} from "lucide-react";
import { SKILL_CATALOG } from "../../registry/skillRegistry";
import {
  EVIDENCE_TIER_LABELS,
  getModuleV5Meta,
  GUIDE_QUESTION_CATEGORIES,
  PURPOSE_GROUPS,
} from "../../registry/moduleMetadataV5";
import { CLARIFY_SLOT_LABELS, CLARIFY_TRACK_LABELS } from "../../services/questionClarifier";
import type { ClarifySlotKey, QuestionDraft, SkillMeta } from "../../types";
import {
  getExploreViewState,
  saveExploreViewState,
  type ExplorePurposeFilter,
} from "../../utils/viewStateCache";

interface Props {
  draft: QuestionDraft;
  favoriteSkills: string[];
  onToggleFavorite: (skillId: string) => void;
  onSelectSkill: (skill: SkillMeta) => void;
  onOpenClassics: () => void;
  onOpenCrossSystem: () => void;
  onEditDraftOnHome: () => void;
  onStartClarify: () => void;
  onViewRecommendation: () => void;
  onClearDraft: () => void;
}

export const GuideExploreView: React.FC<Props> = ({
  draft,
  favoriteSkills,
  onToggleFavorite,
  onSelectSkill,
  onOpenClassics,
  onOpenCrossSystem,
  onEditDraftOnHome,
  onStartClarify,
  onViewRecommendation,
  onClearDraft,
}) => {
  const initialView = getExploreViewState();
  const [search, setSearch] = useState(initialView.search);
  const [purposeFilter, setPurposeFilter] = useState<ExplorePurposeFilter>(initialView.purposeFilter);
  const [expandedId, setExpandedId] = useState<string | null>(initialView.expandedId);

  useEffect(() => {
    saveExploreViewState({ search, purposeFilter, expandedId });
  }, [search, purposeFilter, expandedId]);

  const favoriteSet = useMemo(() => new Set(favoriteSkills), [favoriteSkills]);
  const activeCategory = draft.categoryId
    ? GUIDE_QUESTION_CATEGORIES.find((c) => c.id === draft.categoryId) || null
    : null;
  const clarified = draft.clarified ?? null;
  const displayQuestion = clarified?.confirmedQuestion?.trim() || draft.text.trim();
  const hasDraft = Boolean(displayQuestion || draft.categoryId || clarified);

  const filteredSkills = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SKILL_CATALOG.filter((skill) => {
      const meta = getModuleV5Meta(skill.id);
      if (purposeFilter === "favorites" && !favoriteSet.has(skill.id)) return false;
      if (
        purposeFilter === "rare_treasury" &&
        skill.category !== "rare_treasury" &&
        skill.id !== "lingqijing" &&
        skill.id !== "heluo-lishu"
      ) {
        return false;
      }
      if (
        purposeFilter !== "all" &&
        purposeFilter !== "favorites" &&
        purposeFilter !== "rare_treasury" &&
        meta.purposeGroup !== purposeFilter
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        skill.name,
        skill.id,
        skill.category_label,
        skill.description,
        meta.purpose,
        meta.requiredInputs.join(" "),
        meta.scopeAndLimits,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [search, purposeFilter, favoriteSet]);

  return (
    <div className="space-y-5 animate-fade-up" data-testid="v5-guide-explore">
      {/* Draft Carry-Over Banner (Explicit Manual Selection Notice) */}
      {hasDraft && (
        <section
          data-testid="v5-explore-draft-banner"
          className="rounded-2xl bg-panel border border-gold/45 p-3.5 sm:p-4 shadow-sm space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="text-xs font-bold text-gold font-cn-serif">
                {clarified ? "已确认结构化问题" : "已带入问题草稿"}
              </span>
              {activeCategory && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-gold/15 text-gold border border-gold/30">
                  {activeCategory.label}
                </span>
              )}
              {clarified && (
                <span
                  data-testid="v5-explore-clarified-track"
                  data-track={clarified.track}
                  className="text-[11px] px-2 py-0.5 rounded-full bg-obsidian text-ink border border-gold/35"
                >
                  {CLARIFY_TRACK_LABELS[clarified.track]}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {clarified && (
                <button
                  type="button"
                  data-testid="v5-explore-view-recommend-btn"
                  onClick={onViewRecommendation}
                  className="text-xs text-gold font-semibold hover:underline"
                >
                  查看离线推荐
                </button>
              )}
              <button
                type="button"
                data-testid="v5-explore-reclarify-btn"
                onClick={onStartClarify}
                className="text-xs text-gold hover:underline font-medium"
              >
                {clarified ? "重新梳理" : "去理清并推荐"}
              </button>
              <button
                type="button"
                onClick={onEditDraftOnHome}
                className="text-xs text-inkMuted hover:text-ink font-medium"
              >
                回首页改写
              </button>
              <button
                type="button"
                onClick={onClearDraft}
                className="inline-flex items-center gap-1 text-xs text-inkMuted hover:text-ink"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>清空</span>
              </button>
            </div>
          </div>
          {displayQuestion && (
            <div className="bg-obsidian rounded-xl px-3 py-2 border border-line/70 space-y-1">
              <p
                data-testid="v5-explore-confirmed-question"
                className="text-xs sm:text-sm text-ink break-words leading-relaxed"
              >
                「{displayQuestion}」
              </p>
              {clarified &&
                clarified.originalQuestion.trim() &&
                clarified.originalQuestion.trim() !== displayQuestion && (
                  <p className="text-[11px] text-inkMuted break-words">
                    保留原话：{clarified.originalQuestion.trim()}
                  </p>
                )}
            </div>
          )}
          {clarified && (
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {(["goal", "subject", "timeRange", "background"] as ClarifySlotKey[]).map((k) => {
                const slot = clarified[k];
                if (!slot || slot.source === "skipped") return null;
                return (
                  <span
                    key={k}
                    className="px-2 py-0.5 rounded-lg bg-obsidian border border-line text-inkMuted"
                  >
                    {CLARIFY_SLOT_LABELS[k]}：<strong className="text-ink font-medium">{slot.value}</strong>
                  </span>
                );
              })}
            </div>
          )}
          {clarified && clarified.materialNotes.length > 0 && (
            <p className="text-[11px] text-gold/95 leading-relaxed">
              资料提示：{clarified.materialNotes[0]}
            </p>
          )}
          <p className="text-[11px] text-inkMuted leading-relaxed">
            当前为探索页手动选择术数模式：全部 41 项模块均标明用途、必要资料、适用限制与推荐适配状态，点开任意术数后会自动带入上方问题。
          </p>
        </section>
      )}

      {/* Classics Library, Rare Treasury & Cross-System Quick Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" aria-label="典籍与专题专区">
        <button
          type="button"
          data-testid="v5-explore-classics-btn"
          onClick={onOpenClassics}
          className="rounded-2xl bg-panel border border-line hover:border-gold/60 p-3.5 text-left flex items-center justify-between gap-2 btn-press"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-cn-serif text-sm font-bold text-ink">
              <BookOpen className="w-4 h-4 text-gold shrink-0" />
              <span className="truncate">古籍藏书阁</span>
            </div>
            <div className="text-[11px] text-inkMuted mt-0.5 truncate">21 部公版全本 · 原典精解</div>
          </div>
          <ChevronRight className="w-4 h-4 text-gold shrink-0" />
        </button>

        <button
          type="button"
          data-testid="v5-explore-rare-btn"
          onClick={() =>
            setPurposeFilter((cur) => (cur === "rare_treasury" ? "all" : "rare_treasury"))
          }
          className={`rounded-2xl border p-3.5 text-left flex items-center justify-between gap-2 btn-press ${
            purposeFilter === "rare_treasury"
              ? "bg-gold/12 border-gold"
              : "bg-panel border-line hover:border-gold/60"
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-cn-serif text-sm font-bold text-ink">
              <Sparkles className="w-4 h-4 text-gold shrink-0" />
              <span className="truncate">冷门术数专区</span>
            </div>
            <div className="text-[11px] text-inkMuted mt-0.5 truncate">小成图 / 牙牌 / 皇极 / 演禽 / 测字</div>
          </div>
          <ChevronRight className="w-4 h-4 text-gold shrink-0" />
        </button>

        <button
          type="button"
          data-testid="v5-explore-cross-btn"
          onClick={onOpenCrossSystem}
          className="rounded-2xl bg-panel border border-line hover:border-gold/60 p-3.5 text-left flex items-center justify-between gap-2 btn-press"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-cn-serif text-sm font-bold text-ink">
              <Zap className="w-4 h-4 text-gold shrink-0" />
              <span className="truncate">多盘联动合参</span>
            </div>
            <div className="text-[11px] text-inkMuted mt-0.5 truncate">分体系独立分析后对照</div>
          </div>
          <ChevronRight className="w-4 h-4 text-gold shrink-0" />
        </button>
      </section>

      {/* Search & Purpose Filter Bar */}
      <section className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-inkMuted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            data-testid="v5-explore-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索 41 项术数名称、用途或所需资料（如：八字、六爻、KP、择日、测字）"
            className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-2xl bg-panel border border-line focus:border-gold text-sm text-ink placeholder:text-inkMuted/75"
          />
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="按用途筛选术数">
          {PURPOSE_GROUPS.map((g) => {
            const active = purposeFilter === g.id;
            return (
              <button
                key={g.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPurposeFilter(g.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium border btn-press ${
                  active
                    ? "bg-gold text-btnInk border-gold shadow-sm"
                    : "bg-panel text-inkMuted border-line hover:text-ink hover:border-gold/50"
                }`}
              >
                {g.label}
              </button>
            );
          })}
          <button
            type="button"
            role="tab"
            aria-selected={purposeFilter === "favorites"}
            onClick={() => setPurposeFilter("favorites")}
            className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium border btn-press inline-flex items-center gap-1 ${
              purposeFilter === "favorites"
                ? "bg-gold text-btnInk border-gold shadow-sm"
                : "bg-panel text-inkMuted border-line hover:text-ink hover:border-gold/50"
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            <span>已收藏 ({favoriteSkills.length})</span>
          </button>
        </div>

        <div className="flex items-center justify-between text-xs text-inkMuted px-0.5">
          <span>
            当前显示 <strong className="text-ink">{filteredSkills.length}</strong> / {SKILL_CATALOG.length} 项术数
          </span>
          <span>点击卡片右侧「使用」进入排盘或起卦</span>
        </div>
      </section>

      {/* 41 Module Cards with Purpose, Required Inputs, Scope & Limits */}
      {filteredSkills.length === 0 ? (
        <div className="rounded-2xl bg-panel border border-dashed border-line p-6 text-center text-xs text-inkMuted space-y-2">
          <div>没有找到匹配的术数模块。</div>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setPurposeFilter("all");
            }}
            className="text-gold font-medium hover:underline"
          >
            重置筛选条件
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3" data-testid="v5-explore-skill-list">
          {filteredSkills.map((skill) => {
            const meta = getModuleV5Meta(skill.id);
            const isFav = favoriteSet.has(skill.id);
            const isExpanded = expandedId === skill.id;
            return (
              <article
                key={skill.id}
                data-testid={`v5-skill-card-${skill.id}`}
                className="rounded-2xl bg-panel border border-line hover:border-gold/55 p-4 shadow-sm flex flex-col justify-between gap-3 min-w-0"
              >
                <div className="space-y-2.5 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-cn-serif text-sm sm:text-base font-bold text-ink break-words">
                          {skill.name}
                        </h3>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-obsidian border border-line text-inkMuted shrink-0">
                          {skill.category_label}
                        </span>
                        <span
                          data-testid={`v5-rec-status-${skill.id}`}
                          className={`text-[10px] px-1.5 py-0.5 rounded-md border shrink-0 ${
                            meta.recommendationStatus === "adapted"
                              ? "bg-[#2e7d47]/12 text-[#2e7d47] border-[#2e7d47]/25"
                              : "bg-obsidian text-inkMuted border-line"
                          }`}
                        >
                          {meta.recommendationStatus === "adapted" ? "已适配推荐" : "仅手动选用"}
                        </span>
                      </div>
                      <p className="text-xs text-ink mt-1 leading-relaxed">
                        <span className="text-gold font-medium">用途：</span>
                        {meta.purpose}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid={`v5-fav-${skill.id}`}
                      aria-label={isFav ? `取消收藏 ${skill.name}` : `收藏 ${skill.name}`}
                      aria-pressed={isFav}
                      onClick={() => onToggleFavorite(skill.id)}
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 btn-press ${
                        isFav
                          ? "bg-gold/15 border-gold text-gold"
                          : "bg-obsidian border-line text-inkMuted hover:text-gold"
                      }`}
                    >
                      <Star className={`w-4 h-4 ${isFav ? "fill-current" : ""}`} />
                    </button>
                  </div>

                  {/* Required Materials */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-inkMuted">必要资料：</span>
                    {meta.requiredInputs.map((req) => (
                      <span
                        key={req}
                        className="text-[11px] px-2 py-0.5 rounded-lg bg-obsidian border border-line/80 text-ink"
                      >
                        {req}
                      </span>
                    ))}
                  </div>

                  {/* Scope & Limits summary */}
                  <p className="text-[11px] text-inkMuted leading-relaxed">
                    <span className="font-medium text-ink">适用与限制：</span>
                    {meta.scopeAndLimits}
                  </p>

                  {/* Expandable Evidence & Gaps */}
                  {isExpanded && (
                    <div className="rounded-xl bg-obsidian border border-line/80 p-3 space-y-1.5 text-[11px] text-inkMuted leading-relaxed">
                      <div>
                        <strong className="text-ink">时间范围：</strong>
                        {meta.supportedTimeRange}
                      </div>
                      <div>
                        <strong className="text-ink">知识来源：</strong>
                        {meta.knowledgeSource}
                      </div>
                      <div>
                        <strong className="text-ink">验证层级：</strong>
                        {EVIDENCE_TIER_LABELS[meta.evidenceTier]}（{meta.evidenceNote}）
                      </div>
                      <div>
                        <strong className="text-ink">自动推荐适配：</strong>
                        {meta.recommendationStatus === "adapted"
                          ? "已适配 V5 离线规则推荐（满足场景与资料条件时可自动推荐）"
                          : `暂未适配自动推荐（${meta.unadaptedReason || "仅支持探索页手动选用"}）`}
                      </div>
                      <div>
                        <strong className="text-ink">已知限制：</strong>
                        {meta.knownGaps}
                      </div>
                    </div>
                  )}
                </div>

                {/* Card Footer Actions */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-line/60">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : skill.id)}
                    className="inline-flex items-center gap-1 text-[11px] text-inkMuted hover:text-ink py-1"
                  >
                    <Info className="w-3.5 h-3.5 text-gold" />
                    <span>{isExpanded ? "收起依据与限制" : "查看依据与限制"}</span>
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>

                  <button
                    type="button"
                    data-testid={`v5-open-skill-${skill.id}`}
                    onClick={() => onSelectSkill(skill)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-gold text-btnInk text-xs font-semibold inline-flex items-center gap-1 btn-press shrink-0"
                  >
                    <span>使用此术数</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
