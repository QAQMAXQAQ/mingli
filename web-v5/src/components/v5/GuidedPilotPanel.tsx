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
  Sparkles,
  X,
} from "lucide-react";
import type {
  GuidedPilotFocus,
  GuidedPilotOverview,
} from "../../services/guideExplainerPilot";
import type { PromptAttachedItem } from "../../types";

interface Props {
  overview: GuidedPilotOverview;
  question: string;
  aiInterpreted: boolean;
  attachedItems: PromptAttachedItem[];
  attachedIdSet: Set<string>;
  onToggleFocusAttach: (focus: GuidedPilotFocus) => void;
  onRemoveAttachedItem: (id: string) => void;
  onInspectFocus: (focus: GuidedPilotFocus) => void;
  onSwitchToPro: () => void;
  onGoPromptTab: () => void;
  onGoAiTab: () => void;
}

export const GuidedPilotPanel: React.FC<Props> = ({
  overview,
  question,
  aiInterpreted,
  attachedItems,
  attachedIdSet,
  onToggleFocusAttach,
  onRemoveAttachedItem,
  onInspectFocus,
  onSwitchToPro,
  onGoPromptTab,
  onGoAiTab,
}) => {
  const [expandedId, setExpandedId] = useState<string>(overview.focuses[0]?.id || "");

  return (
    <section
      data-testid="v5-s6c1-guided-panel"
      aria-label="导游模式盘面重点与白话讲解"
      className="space-y-3"
    >
      {/* 导游模式状态栏与无损切专业模式入口 */}
      <div
        data-testid="v5-s6c1-mode-banner"
        className="rounded-2xl bg-panel border border-gold/40 p-3.5 space-y-2 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gold/15 border border-gold/35 text-gold text-[11px] font-semibold">
              <Compass className="w-3 h-3 shrink-0" />
              导游讲解模式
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
            切至专业四栏
          </button>
        </div>

        <div className="text-xs text-ink leading-relaxed">
          <span className="text-inkMuted">当前聚焦：</span>
          <span className="font-semibold text-gold">{overview.questionIntentLabel}</span>
          {question ? <span className="text-inkMuted">（原问题：「{question}」）</span> : null}
        </div>
        <p className="text-[11px] text-inkMuted leading-relaxed">{overview.provenanceScopeNote}</p>
      </div>

      {/* 已选重点与引文同步管理条（与提示词复制与内置 AI 实时联动） */}
      {attachedItems.length > 0 && (
        <div
          data-testid="v5-s6c1-selected-bar"
          className="rounded-2xl bg-panel border border-gold/35 p-3 space-y-2 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-gold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              已选入提示词与 AI 上下文（{attachedItems.length} 项）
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
            {attachedItems.map((item) => (
              <span
                key={item.id}
                data-testid={`v5-s6c1-attached-chip-${item.id}`}
                className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-xl bg-obsidian border border-gold/35 text-[11px] text-ink max-w-full"
              >
                <span className="text-[10px] text-gold font-semibold shrink-0">
                  {item.kind === "classic_quote" ? "引文" : "重点"}
                </span>
                <span className="truncate max-w-[180px] sm:max-w-[240px]">{item.label}</span>
                <button
                  type="button"
                  aria-label={`取消已选项 ${item.label}`}
                  onClick={() => onRemoveAttachedItem(item.id)}
                  className="p-0.5 rounded-md text-inkMuted hover:text-[#c83e37] shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 六试点动态盘面重点卡片（离线白话解释 + 实际字段依据 + 术语词典 + 古籍原文定位） */}
      <div data-testid="v5-s6c1-guided-focuses" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h2 className="font-cn-serif text-sm font-bold text-ink">
            本盘动态重点与白话讲解（{overview.focuses.length} 项）
          </h2>
          <span className="text-[11px] text-inkMuted">可自由选入或取消重点</span>
        </div>

        {overview.focuses.length === 0 ? (
          <div
            data-testid="v5-s6c1-empty-focus-notice"
            role="status"
            className="rounded-2xl bg-panel border border-line p-4 text-xs text-inkMuted leading-relaxed"
          >
            {overview.emptyChartNotice ||
              "当前盘面暂无足够结构字段可供自动提炼重点，已按无据不编原则保持空白。"}
          </div>
        ) : (
          overview.focuses.map((focus, idx) => {
            const isSelected = attachedIdSet.has(focus.attachPayload.id);
            const isOpen = expandedId === focus.id;
            return (
              <article
                key={focus.id}
                data-testid={`pilot-focus-card-${idx}`}
                data-focus-id={focus.id}
                className={`rounded-2xl bg-panel border p-3.5 space-y-2.5 shadow-sm transition ${
                  isSelected ? "border-gold/70" : "border-line"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-gold/15 text-gold text-[10px] font-semibold">
                        {focus.category}
                      </span>
                      <span className="text-xs font-bold text-ink">{focus.label}</span>
                    </div>
                    <div className="text-xs font-medium text-gold/95">{focus.vernacularTitle}</div>
                  </div>
                  <button
                    type="button"
                    data-testid={`pilot-focus-toggle-${focus.id}`}
                    aria-pressed={isSelected}
                    onClick={() => onToggleFocusAttach(focus)}
                    className={`shrink-0 min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] font-semibold btn-press ${
                      isSelected
                        ? "bg-gold text-btnInk border-gold"
                        : "bg-obsidian border-gold/40 text-gold hover:bg-gold/10"
                    }`}
                  >
                    {isSelected ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>{isSelected ? "已选 · 取消" : "加入重点"}</span>
                  </button>
                </div>

                {focus.questionRelevanceNote && (
                  <div className="rounded-xl bg-gold/10 border border-gold/25 px-2.5 py-1.5 text-[11px] text-ink leading-relaxed">
                    <strong className="text-gold">为何与你所问相关：</strong>
                    {focus.questionRelevanceNote}
                  </div>
                )}

                <p className="text-xs text-ink/95 leading-relaxed">{focus.vernacularSummary}</p>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    data-testid={`pilot-focus-basis-btn-${focus.id}`}
                    onClick={() => setExpandedId(isOpen ? "" : focus.id)}
                    className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-obsidian border border-line text-[11px] text-inkMuted hover:text-ink btn-press"
                  >
                    <Info className="w-3.5 h-3.5 text-gold shrink-0" />
                    <span>{isOpen ? "收起依据与术语" : "看盘面依据与白话术语"}</span>
                    {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    data-testid={`pilot-focus-cite-btn-${focus.id}`}
                    onClick={() => onInspectFocus(focus)}
                    className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-obsidian border border-gold/40 text-[11px] text-gold font-medium btn-press"
                  >
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span>{focus.hasLocalVerbatimBooks ? "核对古籍原文与出处" : "查整理释义与出处"}</span>
                  </button>
                </div>

                {isOpen && (
                  <div
                    data-testid={`pilot-focus-basis-panel-${focus.id}`}
                    className="rounded-xl bg-obsidian border border-line p-3 space-y-2.5 text-[11px]"
                  >
                    <div className="space-y-1">
                      <div className="font-semibold text-gold">实际盘面字段依据（非模型臆造）</div>
                      <div className="flex flex-wrap gap-1.5">
                        {focus.actualBasis.map((b) => (
                          <span
                            key={`${b.fieldPath}_${b.value}`}
                            className="px-2 py-0.5 rounded-lg bg-panel border border-line text-ink"
                          >
                            <span className="text-inkMuted">{b.label}：</span>
                            <strong>{b.value}</strong>
                          </span>
                        ))}
                      </div>
                    </div>

                    {focus.glossaryTerms.length > 0 && (
                      <div className="space-y-1.5 pt-1.5 border-t border-line/70">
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
          })
        )}
      </div>

      {/* 导游快捷动作：去 AI 解读或提示词 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-panel border border-line px-3.5 py-2.5 text-xs">
        <span className="text-inkMuted">下方保留完整交互盘面，也可直接前往编辑提示词或调用 AI。</span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onGoPromptTab}
            className="text-gold font-semibold underline"
          >
            编辑提示词
          </button>
          <button
            type="button"
            onClick={onGoAiTab}
            className="text-ink font-medium underline"
          >
            {aiInterpreted ? "看 AI 解读" : "AI 解读"}
          </button>
        </div>
      </div>
    </section>
  );
};
