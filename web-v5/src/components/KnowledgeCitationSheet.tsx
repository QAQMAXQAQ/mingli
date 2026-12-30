import { SheetGrip } from "./SheetGrip";
import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { BookMarked, BookOpen, Check, ChevronDown, ChevronUp, Copy, ExternalLink, Plus, ScrollText, X } from "lucide-react";
import type { ClassicJumpTarget } from "../services/chartClassicLinker";
import {
  getFullBookProvenanceInfo,
  type ClassicEntry,
  type FullBookExcerpt,
  type KnowledgeEntry,
  type ProjectRuleNote,
} from "../services/knowledgeIndex";
import type {
  PilotActualBasisField,
  PilotGlossaryTerm,
} from "../services/guideExplainerPilot";
import type { PromptAttachedItem } from "../types";

interface Props {
  title: string;
  classics: ClassicEntry[];
  skillQuotes: KnowledgeEntry[];
  fullBookExcerpts?: FullBookExcerpt[];
  projectRules?: ProjectRuleNote[];
  initialTab?: "fulltext" | "classics" | "quotes";
  matchReason?: string;
  structuralInterpretation?: string;
  vernacularSummary?: string;
  actualBasis?: PilotActualBasisField[];
  glossaryTerms?: PilotGlossaryTerm[];
  noMatchNotice?: string;
  jumpTarget?: ClassicJumpTarget;
  onJumpToReader?: (target: ClassicJumpTarget) => void;
  onClose: () => void;
  onAttachToPrompt?: (item: PromptAttachedItem) => void;
  onRemoveAttachedItem?: (id: string) => void;
  attachedIds?: Set<string>;
  /** V5-S6-C.3: 将原始条目 ID 映射到当前报告/子盘作用域 ID，确保多体系同名或共享引文互不串用 */
  resolveAttachId?: (rawId: string) => string;
}

export const KnowledgeCitationSheet: React.FC<Props> = ({
  title,
  classics,
  skillQuotes,
  fullBookExcerpts = [],
  projectRules = [],
  initialTab,
  matchReason,
  structuralInterpretation,
  vernacularSummary,
  actualBasis = [],
  glossaryTerms = [],
  noMatchNotice,
  jumpTarget,
  onJumpToReader,
  onClose,
  onAttachToPrompt,
  onRemoveAttachedItem,
  attachedIds,
  resolveAttachId,
}) => {
  const resolveId = (rawId: string) => (resolveAttachId ? resolveAttachId(rawId) : rawId);
  const [tab, setTab] = useState<"fulltext" | "classics" | "quotes">(
    initialTab || (fullBookExcerpts.length > 0 ? "fulltext" : classics.length > 0 ? "classics" : "quotes")
  );
  const [expandedId, setExpandedId] = useState<string>(skillQuotes[0]?.id || "");
  const [copiedId, setCopiedId] = useState<string>("");

  const copyRaw = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(""), 1500);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4 animate-backdrop-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[86vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-panel border border-line p-5 safe-bottom-sheet shadow-2xl animate-sheet-up"
      >
            <SheetGrip close={onClose} />
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-gold shrink-0" />
            <h2 className="font-cn-serif text-sm font-bold text-ink truncate">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭出处弹窗"
            className="w-10 h-10 flex items-center justify-center rounded-xl text-inkMuted hover:text-ink hover:bg-panelLight shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* V4 双层出处顶部：命中依据 + 结构定位（与原典原句严格分层） */}
        {(matchReason || structuralInterpretation) && (
          <div className="mb-3 rounded-2xl bg-obsidian border border-gold/30 p-3.5 space-y-2">
            {matchReason && (
              <div className="text-xs leading-relaxed">
                <span className="inline-block px-1.5 py-0.5 rounded bg-gold/15 text-gold font-semibold mr-1.5">
                  命中依据
                </span>
                <span className="text-ink">{matchReason}</span>
              </div>
            )}
            {structuralInterpretation && (
              <div className="text-xs leading-relaxed pt-1 border-t border-line/70">
                <span className="inline-block px-1.5 py-0.5 rounded bg-panelLight text-ink font-semibold mr-1.5">
                  第二层 · 知识库释义
                </span>
                <span className="text-inkMuted">{structuralInterpretation}</span>
              </div>
            )}
            {vernacularSummary && (
              <div
                data-testid="citation-sheet-pilot-basis"
                className="text-xs leading-relaxed pt-1.5 border-t border-line/70 space-y-1.5"
              >
                <div>
                  <span className="inline-block px-1.5 py-0.5 rounded bg-gold/12 text-gold font-semibold mr-1.5">
                    离线白话讲解
                  </span>
                  <span className="text-ink">{vernacularSummary}</span>
                </div>
                {actualBasis.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {actualBasis.map((b) => (
                      <span
                        key={`${b.fieldPath}_${b.value}`}
                        className="px-2 py-0.5 rounded bg-panel border border-line text-[11px] text-ink"
                      >
                        {b.label}：{b.value}
                      </span>
                    ))}
                  </div>
                )}
                {glossaryTerms.length > 0 && (
                  <ul className="space-y-0.5 text-[11px] text-inkMuted">
                    {glossaryTerms.map((g) => (
                      <li key={g.term}>
                        <strong className="text-ink">{g.term}：</strong>
                        {g.plainMeaning}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {jumpTarget && onJumpToReader && (
              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => onJumpToReader(jumpTarget)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gold/15 border border-gold/40 text-gold text-xs font-semibold btn-press"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>跳转阅读《{jumpTarget.bookTitle}》</span>
                </button>
              </div>
            )}
          </div>
        )}

        {noMatchNotice && fullBookExcerpts.length === 0 && classics.length === 0 && (
          <div
            role="status"
            className="mb-3 rounded-xl bg-obsidian border border-line p-3 text-xs text-inkMuted leading-relaxed"
          >
            {noMatchNotice}
          </div>
        )}

        {/* 项目整理规则（非古籍原典，严格与古籍原典分层；附加入提示词时仅作为盘面分析重点而非古籍引文） */}
        {projectRules.length > 0 && (
          <div
            data-testid="project-compiled-rules-box"
            className="mb-3 rounded-2xl bg-obsidian border border-line p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-1.5 py-0.5 rounded bg-panelLight text-ink text-[10px] font-semibold">
                项目整理规则 · 非古籍原典
              </span>
              <span className="text-[10px] text-inkMuted">仅供推演口径参考，不作为古籍引文</span>
            </div>
            {projectRules.map((rule) => {
              const attachId = `project_rule_${rule.id}`;
              const scopedId = resolveId(attachId);
              const isAttached = attachedIds?.has(scopedId) || attachedIds?.has(attachId);
              return (
                <div key={rule.id} className="rounded-xl bg-panel/60 border border-line/70 p-2.5 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-ink">
                      {rule.dimension ? `[${rule.dimension}] ` : ""}
                      {rule.title}
                    </div>
                    {onAttachToPrompt && (
                      <button
                        type="button"
                        data-testid={`citation-attach-rule-${rule.id}`}
                        onClick={() => {
                          if (isAttached && onRemoveAttachedItem) {
                            onRemoveAttachedItem(attachedIds?.has(scopedId) ? scopedId : attachId);
                            return;
                          }
                          onAttachToPrompt({
                            id: attachId,
                            kind: "chart_factor",
                            label: `[项目规则] ${rule.title}`,
                            detail: `${rule.matched_reason ? `命中依据：${rule.matched_reason}；` : ""}${rule.summary}（${rule.disclaimer}）`,
                            moduleId: rule.skill_id,
                            provenanceTier: "project_rule",
                          });
                        }}
                        className="shrink-0 flex items-center gap-0.5 text-[11px] text-gold font-medium"
                      >
                        {isAttached ? <Check className="w-3 h-3 text-[#2e7d47]" /> : <Plus className="w-3 h-3" />}
                        {isAttached ? (onRemoveAttachedItem ? "已加分析重点 · 取消" : "已加分析重点") : "加分析重点"}
                      </button>
                    )}
                  </div>
                  {rule.matched_reason && (
                    <div className="text-[11px] text-gold/95 leading-relaxed">
                      命中依据：{rule.matched_reason}
                    </div>
                  )}
                  <p className="text-inkMuted leading-relaxed">{rule.summary}</p>
                  <ul className="list-disc pl-4 space-y-1 text-[11px] text-inkMuted leading-relaxed">
                    {rule.rule_points.map((pt, idx) => (
                      <li key={idx}>{pt}</li>
                    ))}
                  </ul>
                  <div className="text-[10px] text-inkMuted/90 pt-0.5">{rule.disclaimer}</div>
                </div>
              );
            })}
          </div>
        )}

        {/* Triple Tabs: 全本古籍原文 / 古典原典精解 / 知识库原话 */}
        <div className="grid grid-cols-3 gap-1.5 mb-3">
          <button
            type="button"
            onClick={() => setTab("fulltext")}
            className={`py-2 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1 border ${
              tab === "fulltext" ? "bg-gold text-btnInk border-gold" : "bg-obsidian border-line text-inkMuted"
            }`}
          >
            <ScrollText className="w-3.5 h-3.5 shrink-0" />
            全本原文 ({fullBookExcerpts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("classics")}
            className={`py-2 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1 border ${
              tab === "classics" ? "bg-gold text-btnInk border-gold" : "bg-obsidian border-line text-inkMuted"
            }`}
          >
            <BookMarked className="w-3.5 h-3.5 shrink-0" />
            原典精解 ({classics.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("quotes")}
            className={`py-2 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1 border ${
              tab === "quotes" ? "bg-gold text-btnInk border-gold" : "bg-obsidian border-line text-inkMuted"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            知识库 ({skillQuotes.length})
          </button>
        </div>

        {tab === "fulltext" ? (
          fullBookExcerpts.length === 0 ? (
            <div className="py-10 text-center text-xs text-inkMuted">当前词条在本地全本古籍库中暂无直接命中段落。</div>
          ) : (
            <div className="space-y-3">
              {fullBookExcerpts.map((ex) => {
                const prov = getFullBookProvenanceInfo(ex);
                return (
                <div key={ex.id} className="rounded-xl bg-obsidian border border-line p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            prov.tierKey === "verified_complete"
                              ? "bg-gold/15 text-gold"
                              : prov.tierKey === "unverified_edition"
                              ? "bg-[#b85a3a]/15 text-[#b85a3a]"
                              : "bg-[#c9921a]/15 text-[#c9921a]"
                          }`}
                        >
                          {prov.excerptTag}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-gold truncate">
                        《{ex.bookTitle}》· {ex.chapterTitle}
                      </div>
                      <div className="text-[10px] text-inkMuted">
                        {ex.edition || ex.author} · 命中词：<span className="text-gold font-medium">#{ex.matchedTerm}</span>
                      </div>
                      {ex.matchReason && (
                        <div className="text-[10px] text-gold/90">匹配说明：{ex.matchReason}</div>
                      )}
                      {ex.sourceUrl && (
                        <a
                          href={ex.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 text-[10px] text-inkMuted hover:text-gold underline"
                        >
                          <span>底本出处{ex.sourceRevid ? ` (rev ${ex.sourceRevid})` : ""}</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {onJumpToReader && (
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToReader({
                              bookId: ex.bookId,
                              bookTitle: ex.bookTitle,
                              chapterTitle: ex.chapterTitle,
                              query: ex.matchedTerm,
                            })
                          }
                          className="flex items-center gap-0.5 text-[11px] text-gold font-medium"
                        >
                          <ExternalLink className="w-3 h-3" />
                          精读
                        </button>
                      )}
                      {onAttachToPrompt && (() => {
                        const attachId = `classic_full_${ex.id}`;
                        const scopedId = resolveId(attachId);
                        const isAttached = attachedIds?.has(scopedId) || attachedIds?.has(attachId);
                        return (
                        <button
                          type="button"
                          data-testid={`citation-attach-full-${ex.id}`}
                          onClick={() => {
                            if (isAttached && onRemoveAttachedItem) {
                              onRemoveAttachedItem(attachedIds?.has(scopedId) ? scopedId : attachId);
                              return;
                            }
                            onAttachToPrompt({
                              id: attachId,
                              kind: "classic_quote",
                              label: `[${prov.shortBadge}] 《${ex.bookTitle}》·${ex.chapterTitle}`,
                              detail: ex.excerpt,
                              source: `${ex.bookTitle}·${ex.chapterTitle}（${prov.excerptTag} / ${ex.edition || ex.author}）`,
                              provenanceTier: "verbatim_original",
                            });
                          }}
                          className="flex items-center gap-0.5 text-[11px] text-gold font-medium"
                        >
                          {isAttached ? (
                            <Check className="w-3 h-3 text-[#2e7d47]" />
                          ) : (
                            <Plus className="w-3 h-3" />
                          )}
                          {isAttached
                            ? onRemoveAttachedItem
                              ? "已加入 · 取消"
                              : "已加入"
                            : "加提示词"}
                        </button>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() =>
                          copyRaw(
                            `[${prov.excerptTag}: 《${ex.bookTitle}》· ${ex.chapterTitle}${ex.edition ? `（${ex.edition}）` : ""}]\n「${ex.excerpt}」`,
                            ex.id
                          )
                        }
                        className="shrink-0 flex items-center gap-1 text-[11px] text-inkMuted hover:text-gold"
                      >
                        {copiedId === ex.id ? <Check className="w-3 h-3 text-[#2e7d47]" /> : <Copy className="w-3 h-3" />}
                        {copiedId === ex.id ? "已复制" : "复制"}
                      </button>
                    </div>
                  </div>
                  <blockquote className="border-l-2 border-gold pl-2.5 text-sm text-ink classic-prose">
                    「{ex.excerpt}」
                  </blockquote>
                </div>
                );
              })}
            </div>
          )
        ) : tab === "classics" ? (
          classics.length === 0 ? (
            <div className="py-10 text-center text-xs text-inkMuted">当前词条暂无匹配的古籍原典精解。</div>
          ) : (
            <div className="space-y-3">
              {classics.map((c) => {
                const isCompiled = c.provenance_tier === "compiled_reference_digest";
                return (
                  <div key={c.id} className="rounded-xl bg-obsidian border border-line p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              isCompiled ? "bg-panelLight text-ink" : "bg-gold/15 text-gold"
                            }`}
                          >
                            {isCompiled ? "体系整理词条 · 非原书逐字原文" : "第一层 · 原典原句"}
                          </span>
                          <span className="text-xs font-semibold text-gold">
                            {isCompiled ? `${c.book} · ${c.chapter}` : `《${c.book}》· ${c.chapter}`}
                          </span>
                        </div>
                        <div className="text-[10px] text-inkMuted mt-0.5">
                          {isCompiled
                            ? `来源：${c.provenance_label || "项目整理词条库（非逐字原典，不可冒充古籍原文引用）"}`
                            : `版本：${c.edition || "本体系通行古籍校本"}`}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {onAttachToPrompt && (() => {
                          const attachId = `classic_digest_${c.id}`;
                          const scopedId = resolveId(attachId);
                          const isAttached = attachedIds?.has(scopedId) || attachedIds?.has(attachId);
                          return (
                          <button
                            type="button"
                            data-testid={`citation-attach-digest-${c.id}`}
                            onClick={() => {
                              if (isAttached && onRemoveAttachedItem) {
                                onRemoveAttachedItem(attachedIds?.has(scopedId) ? scopedId : attachId);
                                return;
                              }
                              onAttachToPrompt(
                                isCompiled
                                  ? {
                                      id: attachId,
                                      kind: "chart_factor",
                                      label: `[体系整理释义] ${c.book}·${c.chapter}`,
                                      detail: `${c.original_text}（非原书逐字原文，不可冒充古籍引文）`,
                                      moduleId: c.category,
                                      provenanceTier: "compiled_digest",
                                    }
                                  : {
                                      id: attachId,
                                      kind: "classic_quote",
                                      label: `《${c.book}》·${c.chapter}`,
                                      detail: c.original_text,
                                      source: `${c.book}·${c.chapter}${c.edition ? `（${c.edition}）` : ""}`,
                                      provenanceTier: "verbatim_original",
                                    }
                              );
                            }}
                            className="flex items-center gap-0.5 text-[11px] text-gold font-medium"
                          >
                            {isAttached ? (
                              <Check className="w-3 h-3 text-[#2e7d47]" />
                            ) : (
                              <Plus className="w-3 h-3" />
                            )}
                            {isAttached
                              ? isCompiled
                                ? onRemoveAttachedItem
                                  ? "已加分析重点 · 取消"
                                  : "已加分析重点"
                                : onRemoveAttachedItem
                                ? "已带出处加入 · 取消"
                                : "已带出处加入"
                              : isCompiled
                              ? "加整理释义"
                              : "带出处加提示词"}
                          </button>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() =>
                            copyRaw(
                              isCompiled
                                ? `[体系整理释义（非原书逐字原文）: ${c.book}·${c.chapter}]\n要点：${c.original_text}\n释义：${c.explanation}`
                                : `[古籍原典: 《${c.book}》·${c.chapter}${c.edition ? ` / ${c.edition}` : ""}]\n原句：「${c.original_text}」\n[知识库释义${c.school ? ` · ${c.school}` : ""}]：${c.explanation}`,
                              c.id
                            )
                          }
                          className="flex items-center gap-1 text-[11px] text-inkMuted hover:text-gold"
                        >
                          {copiedId === c.id ? <Check className="w-3 h-3 text-[#2e7d47]" /> : <Copy className="w-3 h-3" />}
                          {copiedId === c.id ? "已复制" : "复制"}
                        </button>
                      </div>
                    </div>
                    <blockquote
                      className={`border-l-2 pl-2.5 text-xs text-ink leading-relaxed font-medium ${
                        isCompiled ? "border-line" : "border-gold"
                      }`}
                    >
                      {isCompiled ? c.original_text : `「${c.original_text}」`}
                    </blockquote>
                    <div className="rounded-lg bg-panel/70 border border-line/70 px-2.5 py-2 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="px-1.5 py-0.5 rounded bg-panelLight text-ink font-semibold">
                          第二层 · 知识库释义与流派
                        </span>
                        <span className="text-inkMuted">流派：{c.school || `${c.category} 本体系传统释义`}</span>
                      </div>
                      <p className="text-xs text-inkMuted leading-relaxed">{c.explanation}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : skillQuotes.length === 0 ? (
          <div className="py-10 text-center text-xs text-inkMuted">未在本地知识库中检索到完全匹配的条目。</div>
        ) : (
          <div className="space-y-2.5">
            {skillQuotes.map((entry) => {
              const isOpen = expandedId === entry.id;
              return (
                <div key={entry.id} className="rounded-xl bg-obsidian border border-line overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? "" : entry.id)}
                    className="w-full text-left p-3 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-ink">{entry.section_title}</div>
                      <div className="text-[10px] text-gold mt-0.5 font-mono truncate">
                        出处：{entry.skill_id} / {entry.source_file} §{entry.section_title}
                      </div>
                      {!isOpen && (
                        <div className="text-[11px] text-inkMuted mt-1 line-clamp-2">{entry.summary}</div>
                      )}
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-inkMuted shrink-0 mt-0.5" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-inkMuted shrink-0 mt-0.5" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-3 pb-3 pt-1 border-t border-line markdown-body text-xs">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{entry.content}</ReactMarkdown>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
