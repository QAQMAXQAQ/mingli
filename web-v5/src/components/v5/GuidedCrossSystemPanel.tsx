import React, { useState } from "react";
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Info,
  Layers,
  Plus,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import type {
  CrossSystemGuidedOverview,
  CrossSystemSubChartGuidedOverview,
  GuidedPilotFocus,
} from "../../services/guideExplainerPilot";
import type { PromptAttachedItem } from "../../types";

interface Props {
  desktop?: boolean;
  overview: CrossSystemGuidedOverview;
  question: string;
  aiInterpreted: boolean;
  attachedItems: PromptAttachedItem[];
  attachedIdSet: Set<string>;
  onToggleFocusAttach: (focus: GuidedPilotFocus) => void;
  onRemoveAttachedItem: (id: string) => void;
  onInspectFocus: (subChart: CrossSystemSubChartGuidedOverview, focus: GuidedPilotFocus) => void;
  onInspectSubChartClassics: (subChart: CrossSystemSubChartGuidedOverview) => void;
  onSwitchToPro: () => void;
  onGoPromptTab: () => void;
  onGoAiTab: () => void;
  onOpenSmartFollowup?: (tab?: "followup" | "checker") => void;
}

export const GuidedCrossSystemPanel: React.FC<Props> = ({
  overview,
  question,
  aiInterpreted,
  attachedItems,
  attachedIdSet,
  onToggleFocusAttach,
  onRemoveAttachedItem,
  onInspectFocus,
  onInspectSubChartClassics,
  desktop,
  onSwitchToPro,
  onGoPromptTab,
  onGoAiTab,
  onOpenSmartFollowup,
}) => {
  const [activeSubCardId, setActiveSubCardId] = useState<string>("all");
  const [expandedFocusId, setExpandedFocusId] = useState<string>(() => {
    const first = overview.subCharts.find((s) => s.focuses.length > 0)?.focuses[0];
    return first?.id || "";
  });
  const [expandedSubLists, setExpandedSubLists] = useState<Record<string, boolean>>({});

  const visibleSubCharts =
    activeSubCardId === "all"
      ? overview.subCharts
      : overview.subCharts.filter((s) => s.subCardId === activeSubCardId);

  return (
    <section
      data-guide-overview=""
      data-testid="v5-s6c3-cross-guided-panel"
      aria-label="多术数合参分体系智能讲解"
      className="space-y-3"
    >
      {/* 顶部智能模式状态与无损切换专业模式入口 */}
      <div
        data-testid="v5-s6c1-mode-banner"
        className="rounded-2xl bg-panel border border-gold/40 p-3.5 space-y-2 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gold/15 border border-gold/35 text-gold text-[11px] font-semibold">
              <Compass className="w-3 h-3 shrink-0" />
              合参分体系智能模式
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-obsidian text-inkMuted border border-line">
              共 {overview.subCharts.length} 个独立分盘 · {overview.totalFocusCount} 项动态重点
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                aiInterpreted
                  ? "bg-[#2e7d47]/15 text-[#2e7d47] border-[#2e7d47]/30"
                  : "bg-obsidian text-inkMuted border-line"
              }`}
            >
              {aiInterpreted ? "已由内置 AI 解读" : "已生成提示词 · 未调用内置 AI"}
            </span>
          </div>
          <button
            type="button"
            data-testid="v5-s6c1-banner-switch-pro"
            onClick={onSwitchToPro}
            className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-obsidian border border-line hover:border-gold text-[11px] text-gold font-medium btn-press shrink-0"
          >
            <Layers className="w-3 h-3 shrink-0" />
            切至专业{desktop ? "模式" : "四栏"}
          </button>
        </div>

        <div className="text-xs text-ink leading-relaxed">
          <span className="text-inkMuted">当前聚焦：</span>
          <span className="font-semibold text-gold">{overview.questionIntentLabel}</span>
          {question ? <span className="text-inkMuted">（原问题：「{question}」）</span> : null}
        </div>
        <p className="text-[11px] text-inkMuted leading-relaxed">{overview.provenanceScopeNote}</p>

        {/* 分体系快速筛选切换（支持查看全部或聚焦单个子盘） */}
        {overview.subCharts.length > 1 && (
          <div
            data-testid="v5-s6c3-subchart-filter"
            className="flex flex-wrap gap-1.5 pt-1 border-t border-line/70"
          >
            <button
              type="button"
              data-testid="v5-s6c3-filter-all"
              onClick={() => setActiveSubCardId("all")}
              className={`min-h-[30px] px-2.5 py-1 rounded-xl text-[11px] border btn-press ${
                activeSubCardId === "all"
                  ? "bg-gold text-btnInk border-gold font-semibold"
                  : "bg-obsidian text-inkMuted border-line"
              }`}
            >
              全部分盘 ({overview.subCharts.length})
            </button>
            {overview.subCharts.map((sub) => (
              <button
                key={sub.subCardId}
                type="button"
                data-testid={`v5-s6c3-filter-${sub.systemId}`}
                onClick={() => setActiveSubCardId(sub.subCardId)}
                className={`min-h-[30px] px-2.5 py-1 rounded-xl text-[11px] border btn-press ${
                  activeSubCardId === sub.subCardId
                    ? "bg-gold text-btnInk border-gold font-semibold"
                    : "bg-obsidian text-inkMuted border-line"
                }`}
              >
                分章 {sub.chapterIndex + 1} · {sub.systemName} ({sub.focuses.length})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 已选重点与古籍引文同步条（带分盘/人物/出处标签，随时可取消） */}
      {attachedItems.length > 0 && (
        <div
          data-testid="v5-s6c1-selected-bar"
          className="rounded-2xl bg-panel border border-gold/35 p-3 space-y-2 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-gold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              已绑定本合参报告的重点与出处（{attachedItems.length} 项）
            </span>
            <button
              type="button"
              onClick={onGoPromptTab}
              className="text-[11px] text-gold underline font-medium shrink-0"
            >
              查看完整提示词
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {attachedItems.map((item) => {
              const badge =
                item.provenanceTier === "project_rule"
                  ? "项目规则"
                  : item.provenanceTier === "compiled_digest"
                  ? "整理释义"
                  : item.kind === "classic_quote"
                  ? "原典引文"
                  : "子盘重点";
              return (
                <span
                  key={item.id}
                  data-testid={`v5-s6c1-attached-chip-${item.id}`}
                  className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-xl bg-obsidian border border-gold/35 text-[11px] text-ink max-w-full"
                >
                  <span className="text-[10px] text-gold font-semibold shrink-0">{badge}</span>
                  <span className="truncate max-w-[200px] sm:max-w-[280px]">{item.label}</span>
                  <button
                    type="button"
                    aria-label={`取消已选项 ${item.label}`}
                    onClick={() => onRemoveAttachedItem(item.id)}
                    className="p-0.5 rounded-md text-inkMuted hover:text-[#c83e37] shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* 分体系独立智能卡片（严防跨体系、跨人物、同名与跨报告污染） */}
      <div data-testid="v5-s6c3-subchart-list" className="space-y-3">
        {visibleSubCharts.map((sub) => (
          <section
            key={sub.subCardId}
            data-testid={`v5-s6c3-subchart-${sub.systemId}`}
            data-sub-card-id={sub.subCardId}
            className="rounded-2xl bg-panel border border-line p-3.5 space-y-2.5 shadow-sm"
          >
            {/* 分章头部与人物/时间作用域隔离条 */}
            <div className="flex flex-wrap items-start justify-between gap-2 pb-2 border-b border-line/70">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-gold/15 border border-gold/35 text-gold text-[10px] font-semibold">
                    分章 {sub.chapterIndex + 1}
                    {sub.chapterTitle ? ` · ${sub.chapterTitle}` : ""}
                  </span>
                  <h3 className="font-cn-serif text-sm font-bold text-ink">{sub.systemName}</h3>
                </div>
                <div
                  data-testid={`v5-s6c3-person-scope-${sub.systemId}`}
                  className="inline-flex flex-wrap items-center gap-1 text-[11px] text-inkMuted"
                >
                  <Users className="w-3 h-3 text-gold shrink-0" />
                  <span>{sub.personScope.label}</span>
                </div>
                {sub.castMetaLabel && (
                  <div className="text-[10px] text-inkMuted">{sub.castMetaLabel}</div>
                )}
                {sub.timeScaleLabel && (
                  <div className="text-[10px] text-inkMuted">
                    <strong className="text-ink">时间尺度：</strong>
                    {sub.timeScaleLabel}
                    {sub.forbidNatalLifeDomains ? " · 本分章不套用通用六领域与多年大运" : ""}
                  </div>
                )}
              </div>

              {sub.status === "ready" && (
                <button
                  type="button"
                  data-testid={`v5-s6c3-subchart-cite-${sub.systemId}`}
                  onClick={() => onInspectSubChartClassics(sub)}
                  className="min-h-[32px] px-2.5 py-1 rounded-xl bg-obsidian border border-gold/40 text-[11px] text-gold font-medium inline-flex items-center gap-1 btn-press shrink-0"
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>核查本体系古籍</span>
                </button>
              )}
            </div>

            {/* 本子盘动态重点列表 */}
            {sub.focuses.length === 0 ? (
              <div
                data-testid={`v5-s6c3-subchart-empty-${sub.systemId}`}
                role="status"
                className="rounded-xl bg-obsidian border border-line p-3 text-xs text-inkMuted leading-relaxed"
              >
                {sub.emptyChartNotice ||
                  "当前子盘缺少可识别的结构化字段，已按「无据不编」原则不生成虚拟重点。"}
              </div>
            ) : (
              <div className="space-y-2">
                {(expandedSubLists[sub.subCardId] ? sub.focuses : sub.focuses.slice(0, 2)).map((focus, fIdx) => {
                  const isSelected = attachedIdSet.has(focus.attachPayload.id);
                  const isRecommended = fIdx < 2;
                  const isOpen = expandedFocusId === focus.id;
                  return (
                    <article
                      key={focus.id}
                      data-testid={`v5-s6c3-focus-${sub.systemId}-${fIdx}`}
                      data-focus-id={focus.id}
                      data-recommended={isRecommended ? "true" : "false"}
                      className={`rounded-xl bg-obsidian border p-3 space-y-2 transition ${
                        isSelected ? "border-gold bg-gold/5" : isRecommended ? "border-gold/30" : "border-line"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isRecommended && (
                              <span className="px-1.5 py-0.5 rounded bg-gold/20 border border-gold/40 text-gold text-[10px] font-bold">
                                推荐
                              </span>
                            )}
                            <span className="px-1.5 py-0.5 rounded bg-panel border border-line text-inkMuted text-[10px] font-medium">
                              {focus.category}
                            </span>
                            <span className={`text-xs text-ink ${isRecommended ? "font-bold" : "font-semibold"}`}>
                              {focus.label}
                            </span>
                          </div>
                          <div className={`text-xs text-gold/95 ${isRecommended ? "font-bold" : "font-medium"}`}>
                            {focus.vernacularTitle}
                          </div>
                        </div>
                        <button
                          type="button"
                          data-testid={`v5-s6c3-focus-toggle-${sub.systemId}-${fIdx}`}
                          aria-pressed={isSelected}
                          onClick={() => onToggleFocusAttach(focus)}
                          className={`shrink-0 min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] font-semibold btn-press ${
                            isSelected
                              ? "bg-gold text-btnInk border-gold"
                              : "bg-panel border-line text-ink hover:border-gold/60"
                          }`}
                        >
                          {isSelected ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5 text-gold" />}
                          <span>{isSelected ? "已选 · 取消" : "加入重点"}</span>
                        </button>
                      </div>

                      {focus.questionRelevanceNote && (
                        <div className="rounded-lg bg-gold/10 border border-gold/25 px-2.5 py-1.5 text-[11px] text-ink leading-relaxed">
                          <strong className="text-gold">为何与你所问相关：</strong>
                          {focus.questionRelevanceNote}
                        </div>
                      )}

                      <p className="text-xs text-ink/95 leading-relaxed">{focus.vernacularSummary}</p>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          data-testid={`v5-s6c3-focus-basis-btn-${sub.systemId}-${fIdx}`}
                          onClick={() => setExpandedFocusId(isOpen ? "" : focus.id)}
                          className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-panel border border-line text-[11px] text-inkMuted hover:text-ink btn-press"
                        >
                          <Info className="w-3.5 h-3.5 text-gold shrink-0" />
                          <span>{isOpen ? "收起实际字段与术语" : "回查实际字段与白话术语"}</span>
                          {isOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          data-testid={`v5-s6c3-focus-cite-btn-${sub.systemId}-${fIdx}`}
                          onClick={() => onInspectFocus(sub, focus)}
                          className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-panel border border-gold/40 text-[11px] text-gold font-medium btn-press"
                        >
                          <BookOpen className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {focus.hasLocalVerbatimBooks ? "核对本体系古籍原文" : "查本体系整理释义"}
                          </span>
                        </button>
                      </div>

                      {isOpen && (
                        <div
                          data-testid={`v5-s6c3-focus-basis-panel-${sub.systemId}-${fIdx}`}
                          className="rounded-xl bg-panel border border-line p-2.5 space-y-2 text-[11px]"
                        >
                          <div className="space-y-1">
                            <div className="font-semibold text-gold flex items-center gap-1">
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                              本子盘实际字段依据（与当前人物/分盘绑定）
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {focus.actualBasis.map((b) => (
                                <span
                                  key={`${b.fieldPath}_${b.value}`}
                                  className="px-2 py-0.5 rounded-lg bg-obsidian border border-line text-ink"
                                >
                                  <span className="text-inkMuted">{b.label}：</span>
                                  <strong>{b.value}</strong>
                                </span>
                              ))}
                            </div>
                          </div>

                          {focus.glossaryTerms.length > 0 && (
                            <div className="space-y-1 pt-1.5 border-t border-line/70">
                              <div className="font-semibold text-gold">离线白话术语讲解</div>
                              <ul className="space-y-1 text-inkMuted leading-relaxed">
                                {focus.glossaryTerms.map((g) => (
                                  <li key={g.term}>
                                    <strong className="text-ink">{g.term}：</strong>
                                    {g.plainMeaning}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          <div className="text-[10px] text-inkMuted pt-1 border-t border-line/70 leading-relaxed">
                            出处边界：{focus.provenanceBoundaryNote}
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
                {sub.focuses.length > 2 && (
                  <button
                    type="button"
                    data-testid={`v5-s6c3-focus-more-${sub.systemId}`}
                    onClick={() =>
                      setExpandedSubLists((prev) => ({
                        ...prev,
                        [sub.subCardId]: !prev[sub.subCardId],
                      }))
                    }
                    className="w-full min-h-[36px] rounded-xl bg-obsidian border border-line hover:border-gold/50 px-3 py-1.5 text-[11px] text-inkMuted hover:text-ink font-medium inline-flex items-center justify-center gap-1 btn-press"
                  >
                    {expandedSubLists[sub.subCardId] ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5 text-gold" />
                        <span>收起本盘其余 {sub.focuses.length - 2} 项重点</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5 text-gold" />
                        <span>展开更多本盘重点（还有 {sub.focuses.length - 2} 项）</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

            <div className="text-[10px] text-inkMuted leading-relaxed">
              出处层级：{sub.provenanceScopeNote}
            </div>
          </section>
        ))}
      </div>

      {/* 底部快捷引导 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-panel border border-line px-3.5 py-2.5 text-xs">
        <span className="text-inkMuted">下方保留各分章原始盘面证据卡，支持分章追问、核查外部 AI 回答或切至专业{desktop ? "模式" : "四栏"}。</span>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenSmartFollowup && (
            <button
              type="button"
              data-testid="v5-s7-guided-open-followup-btn"
              onClick={() => onOpenSmartFollowup("followup")}
              className="px-2.5 py-1 rounded-xl bg-gold/15 border border-gold/40 text-gold font-semibold btn-press"
            >
              智能追问 / 检查回答
            </button>
          )}
          <button type="button" onClick={onGoPromptTab} className="text-gold font-semibold underline">
            编辑提示词
          </button>
          <button type="button" onClick={onGoAiTab} className="text-ink font-medium underline">
            {aiInterpreted ? "看 AI 解读" : "AI 解读"}
          </button>
        </div>
      </div>
    </section>
  );
};
