import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Maximize2,
  MessageSquarePlus,
  RotateCcw,
  Share2,
  Sparkles,
  X,
} from "lucide-react";
import type { TransitScope } from "./DailyTransitBar";
import { ExternalFollowupModal } from "./ExternalFollowupModal";
import { PromptFullscreenEditor } from "./PromptFullscreenEditor";
import { PromptOptionsPanel } from "./PromptOptionsPanel";
import { getSkillPromptSpec } from "../registry/promptSpecs";
import {
  buildUnifiedPrompt,
  type CrossSystemPromptSegment,
  type RuleInjectionMode,
} from "../services/promptBuilder";
import {
  detectDomainsFromQuestion,
  resolvePromptCapabilities,
} from "../services/promptEnhancements";
import {
  filterEligibleDirectionsForChart,
  rankDirectionsDynamically,
} from "../services/promptDirectionRanker";
import {
  computePromptFingerprint,
  type NineStepAuditReport,
} from "../services/promptNineStep";
import { estimatePromptStats, mapToneToDefaults } from "../services/promptWorkspaceUtils";
import { useBackHandler } from "../utils/backHandler";
import {
  deleteUserPromptTemplateSafe,
  loadModuleDirections,
  loadSettings,
  loadUserPromptTemplates,
  patchSettings,
  saveModuleDirections,
  saveUserPromptTemplateSafe,
} from "../storage";
import type {
  ClassicCitationMode,
  CrossSystemMode,
  LifeDomainKey,
  PromptAttachedItem,
  PromptDepth,
  PromptExpression,
  PromptStance,
  ReportGuideContext,
  ToneMode,
  UserPromptTemplate,
} from "../types";

export interface PromptDraftState {
  tone: ToneMode;
  ruleMode: RuleInjectionMode;
  tScope: TransitScope;
  includeClassics: boolean;
  includeSkillQuotes: boolean;
  question: string;
  crossSystemMode?: CrossSystemMode;
  stance?: PromptStance;
  expression?: PromptExpression;
  depth?: PromptDepth;
  citationMode?: ClassicCitationMode;
  selectedDirections?: string[];
  selectedDomains?: LifeDomainKey[];
  isAutoDomains?: boolean;
  includeFiveYearTrend?: boolean;
  includeCoreAdvice?: boolean;
  editedPrompt?: string | null;
}

const CROSS_MODES: ReadonlyArray<{ id: CrossSystemMode; label: string }> = [
  { id: "independent_then_compare", label: "独立后综合" },
  { id: "independent_only", label: "完全独立" },
  { id: "focused_cross", label: "专项交叉" },
  { id: "divergence_focus", label: "分歧重点" },
];

interface Props {
  desktop?: boolean;
  editRequest?: number;
  reportId?: string;
  skillId: string;
  skillName: string;
  defaultQuestion: string;
  defaultTone: ToneMode;
  contextJson: Record<string, unknown>;
  transitDate?: string;
  transitScope?: TransitScope;
  initialState?: Partial<PromptDraftState>;
  guideContext?: ReportGuideContext;
  externalEditedSync?: { seq: number; text: string } | null;
  onStateChange?: (state: PromptDraftState) => void;
  onActivePromptChange?: (prompt: string, isEdited: boolean, nineStep?: NineStepAuditReport) => void;
  onSendPromptToAi?: (editedPrompt: string, isEdited: boolean) => void;
  attachedItems?: PromptAttachedItem[];
  onRemoveAttachedItem?: (id: string) => void;
}

const EMPTY_ATTACHED_ITEMS: PromptAttachedItem[] = [];

export const PromptExportSheet: React.FC<Props> = ({
  desktop = false,
  editRequest = 0,
  reportId,
  skillId,
  skillName,
  defaultQuestion,
  defaultTone,
  contextJson,
  transitDate,
  transitScope = "single_day",
  initialState,
  guideContext,
  externalEditedSync,
  onStateChange,
  onActivePromptChange,
  onSendPromptToAi,
  attachedItems = EMPTY_ATTACHED_ITEMS,
  onRemoveAttachedItem,
}) => {
  const [customize, setCustomize] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!editRequest) return;
    setCustomize(false);
    const frame = requestAnimationFrame(() => editor.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [editRequest]);
  // These defaults only initialize the draft. Never re-read settings per keystroke.
  const [savedPrefs] = useState(() => {
    const { defaultPromptStance, defaultPromptExpression, defaultPromptDepth, defaultCitationMode } = loadSettings();
    return { defaultPromptStance, defaultPromptExpression, defaultPromptDepth, defaultCitationMode };
  });
  const promptScroll = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const defaultMapped = mapToneToDefaults(initialState?.tone ?? defaultTone);
  const availableDirections = useMemo(() => {
    const spec = getSkillPromptSpec(skillId);
    if (spec) return spec.focusDirections;
    const cards = (contextJson as any)?.evidence_cards;
    if (skillId === "cross-system" && Array.isArray(cards)) {
      const merged = cards.flatMap((c: any) => getSkillPromptSpec(c.system_id)?.focusDirections.slice(0, 2) || []);
      return Array.from(new Set(merged));
    }
    return [];
  }, [skillId, contextJson]);

  const [tone, setTone] = useState<ToneMode>(initialState?.tone ?? defaultTone);
  const [stance, setStance] = useState<PromptStance>(
    initialState?.stance ?? savedPrefs.defaultPromptStance ?? defaultMapped.stance
  );
  const [expression, setExpression] = useState<PromptExpression>(
    initialState?.expression ?? savedPrefs.defaultPromptExpression ?? defaultMapped.expression
  );
  const [depth, setDepth] = useState<PromptDepth>(
    initialState?.depth ?? savedPrefs.defaultPromptDepth ?? "standard"
  );
  const [citationMode, setCitationMode] = useState<ClassicCitationMode>(
    initialState?.citationMode ??
      savedPrefs.defaultCitationMode ??
      (initialState?.includeClassics === false ? "none" : "moderate")
  );
  const [question, setQuestion] = useState(initialState?.question ?? defaultQuestion);
  const anchorYear = useMemo(
    () => Number((transitDate || "").slice(0, 4)) || new Date().getFullYear(),
    [transitDate]
  );
  const capabilities = useMemo(
    () => resolvePromptCapabilities(skillId, contextJson, { anchorYear, question }),
    [skillId, contextJson, anchorYear, question]
  );
  const [selectedDirections, setSelectedDirections] = useState<string[]>(() => {
    const initCaps = resolvePromptCapabilities(skillId, contextJson, {
      anchorYear: Number((transitDate || "").slice(0, 4)) || new Date().getFullYear(),
      question: initialState?.question ?? defaultQuestion,
    });
    const initRank = rankDirectionsDynamically(
      availableDirections,
      initialState?.question ?? defaultQuestion,
      contextJson,
      initCaps,
      skillId
    );
    if (initialState?.selectedDirections) {
      const cleaned = filterEligibleDirectionsForChart(
        skillId,
        initialState.selectedDirections,
        contextJson
      ) ?? [];
      return cleaned.filter((d) => !initRank.ineligibleReasons[d]);
    }
    const saved = loadModuleDirections(skillId);
    if (saved) {
      const cleaned = filterEligibleDirectionsForChart(skillId, saved, contextJson) ?? [];
      return cleaned.filter((d) => !initRank.ineligibleReasons[d]);
    }
    if (initRank.recommendedSet.size > 0) {
      return Array.from(initRank.recommendedSet);
    }
    return availableDirections.filter((d) => !initRank.ineligibleReasons[d]).slice(0, 2);
  });
  const effectiveSelectedDirections = useMemo(
    () => filterEligibleDirectionsForChart(skillId, selectedDirections, contextJson) ?? [],
    [skillId, selectedDirections, contextJson]
  );
  const [ruleMode, setRuleMode] = useState<RuleInjectionMode>(initialState?.ruleMode ?? "matched");
  const [tScope, setTScope] = useState<TransitScope>(initialState?.tScope ?? transitScope);
  const [includeClassics, setIncludeClassics] = useState(initialState?.includeClassics ?? true);
  const [includeSkillQuotes, setIncludeSkillQuotes] = useState(initialState?.includeSkillQuotes ?? false);
  const [manualDomains, setManualDomains] = useState<LifeDomainKey[] | null>(() => {
    if (capabilities.allowLifeDomains && initialState?.isAutoDomains === false && initialState.selectedDomains) {
      return initialState.selectedDomains;
    }
    return null;
  });
  const autoDomains = useMemo<LifeDomainKey[]>(
    () =>
      capabilities.allowLifeDomains
        ? detectDomainsFromQuestion(skillId, question, selectedDirections, undefined, contextJson).map((d) => d.key)
        : [],
    [capabilities.allowLifeDomains, skillId, question, selectedDirections, contextJson]
  );
  const effectiveDomains = capabilities.allowLifeDomains ? manualDomains ?? autoDomains : [];
  const isAutoDomains = manualDomains === null;
  const [manualFiveYearTrend, setManualFiveYearTrend] = useState<boolean | null>(() => {
    if (capabilities.allowFiveYearTrend && initialState?.includeFiveYearTrend !== undefined) {
      return initialState.includeFiveYearTrend;
    }
    return null;
  });
  const [includeCoreAdvice, setIncludeCoreAdvice] = useState<boolean>(
    capabilities.allowCoreAdvice ? initialState?.includeCoreAdvice ?? true : false
  );
  const effectiveIncludeFiveYear = capabilities.allowFiveYearTrend
    ? manualFiveYearTrend ?? capabilities.defaultFiveYearTrend
    : false;
  const effectiveIncludeCoreAdvice = capabilities.allowCoreAdvice ? includeCoreAdvice : false;
  const [crossMode, setCrossMode] = useState<CrossSystemMode>(
    initialState?.crossSystemMode ?? "independent_then_compare"
  );
  const [templates, setTemplates] = useState<UserPromptTemplate[]>(() => loadUserPromptTemplates());
  const [editedPrompt, setEditedPrompt] = useState<string | null>(initialState?.editedPrompt ?? null);
  const [showFullscreen, setShowFullscreen] = useState(false);
  const [showExternalFollowup, setShowExternalFollowup] = useState(false);
  useBackHandler(showFullscreen, () => setShowFullscreen(false));
  useBackHandler(showExternalFollowup, () => setShowExternalFollowup(false));
  const [draftGuardNotice, setDraftGuardNotice] = useState("");
  const [segments, setSegments] = useState<CrossSystemPromptSegment[]>([]);
  const [copiedSegId, setCopiedSegId] = useState<string>("");
  const [promptText, setPromptText] = useState("");
  const [nineStepReport, setNineStepReport] = useState<NineStepAuditReport | undefined>(undefined);
  const [showNineStepDetail, setShowNineStepDetail] = useState(false);
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState({ classics: 0, quotes: 0 });
  const [copied, setCopied] = useState(false);

  const [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(0);
  const prevTransitScopeRef = useRef(transitScope);
  const copyTimerRef = useRef<number | null>(null);
  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;
  const onActivePromptChangeRef = useRef(onActivePromptChange);
  onActivePromptChangeRef.current = onActivePromptChange;

  useEffect(() => {
    if (prevTransitScopeRef.current !== transitScope) {
      prevTransitScopeRef.current = transitScope;
      setTScope(transitScope);
    }
  }, [transitScope]);

  useEffect(() => {
    onStateChangeRef.current?.({
      tone,
      ruleMode,
      tScope,
      includeClassics,
      includeSkillQuotes,
      question,
      crossSystemMode: crossMode,
      stance,
      expression,
      depth,
      citationMode,
      selectedDirections: effectiveSelectedDirections,
      selectedDomains: capabilities.allowLifeDomains ? effectiveDomains : undefined,
      isAutoDomains: capabilities.allowLifeDomains ? isAutoDomains : true,
      includeFiveYearTrend: effectiveIncludeFiveYear,
      includeCoreAdvice: effectiveIncludeCoreAdvice,
      editedPrompt,
    });
  }, [
    tone, ruleMode, tScope, includeClassics, includeSkillQuotes, question,
    crossMode, stance, expression, depth, citationMode, selectedDirections,
    capabilities.allowLifeDomains, effectiveDomains, isAutoDomains,
    effectiveIncludeFiveYear, effectiveIncludeCoreAdvice, editedPrompt,
  ]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setLoading(true);
    setCopied(false);
    setNotice("");
    let active = true;
    buildUnifiedPrompt({
      skillId,
      skillName,
      question,
      contextJson,
      tone,
      ruleMode,
      includeClassics: citationMode !== "none",
      includeSkillQuotes,
      transitDate,
      transitScope: tScope,
      crossSystemMode: skillId === "cross-system" ? crossMode : undefined,
      stance,
      expression,
      depth,
      citationMode,
      selectedDirections: effectiveSelectedDirections,
      selectedDomains: capabilities.allowLifeDomains ? manualDomains ?? undefined : undefined,
      includeFiveYearTrend: effectiveIncludeFiveYear,
      includeCoreAdvice: effectiveIncludeCoreAdvice,
      attachedItems,
      reportId,
      guideContext,
    })
      .then((res) => {
        if (!active) return;
        setPromptText(res.fullStandalonePrompt);
        setNineStepReport(res.nineStepCheck);
        setSegments(res.crossSystemSegments ?? []);
        setCounts({ classics: res.classics.length, quotes: res.matchedEntries.length });
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setPromptText("");
        setNineStepReport(undefined);
        setSegments([]);
        setLoading(false);
        setNotice("提示词生成失败，点击重试");
      });
    return () => {
      active = false;
    };
  }, [
    retry, skillId, skillName, question, contextJson, tone, ruleMode,
    includeClassics, includeSkillQuotes, transitDate, tScope, crossMode, stance, expression, depth, citationMode,
    selectedDirections, capabilities.allowLifeDomains, manualDomains,
    effectiveIncludeFiveYear, effectiveIncludeCoreAdvice, attachedItems, reportId, guideContext,
  ]);

  const activePrompt = editedPrompt !== null ? editedPrompt : promptText;
  useEffect(() => { setCopied(false); }, [activePrompt]);
  const activeStats = useMemo(() => estimatePromptStats(activePrompt), [activePrompt]);
  const activeFingerprint = useMemo(
    () => (activePrompt ? computePromptFingerprint(activePrompt) : ""),
    [activePrompt]
  );

  useEffect(() => {
    if (externalEditedSync && externalEditedSync.seq > 0) {
      setEditedPrompt(externalEditedSync.text);
    }
  }, [externalEditedSync]);

  useEffect(() => {
    onActivePromptChangeRef.current?.(activePrompt, editedPrompt !== null, nineStepReport);
  }, [activePrompt, editedPrompt, nineStepReport]);

  const guardOptionChange = (fn: () => void) => {
    if (editedPrompt !== null) {
      setDraftGuardNotice("已保留你的手动编辑稿；如需让新选项生效，请点击预览区「还原自动稿」。");
    }
    fn();
  };

  const copyPlainText = async (text: string): Promise<boolean> => {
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
        // ignore
      } finally {
        ta.remove();
      }
      return ok;
    }
  };

  const handleCopySegment = async (seg: CrossSystemPromptSegment) => {
    const ok = await copyPlainText(seg.prompt);
    if (!ok) {
      setNotice("剪贴板受限，请长按上方预览文字手动复制");
      return;
    }
    setNotice("");
    setCopiedSegId(seg.id);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedSegId(""), 2000);
  };

  const handleCopy = async () => {
    if (!activePrompt.trim()) return;
    const ok = await copyPlainText(activePrompt);
    if (!ok) {
      setNotice("剪贴板受限，请长按上方预览文字手动复制");
      return;
    }
    patchSettings({ preferredAiChannel: "external_copy" });
    setNotice("");
    setCopied(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    if (!activePrompt.trim()) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: `${skillName} · AI 解盘提示词`, text: activePrompt });
        return;
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
      }
    }
    await handleCopy();
  };

  return (
    <div className="prompt-layout" data-editor={desktop && !customize ? "" : undefined}>
      {desktop && <div className="desk-toolbar">
        <strong>提示词</strong>
        <div>
          <button type="button" aria-pressed={!customize} onClick={() => setCustomize(false)}>编辑</button>
          <button type="button" aria-pressed={customize} onClick={() => setCustomize(true)}>定制选项</button>
        </div>
      </div>}
      {!desktop && skillId !== "mingyu" && (
        <div className="phone-prompt-tools">
          <button type="button" onClick={() => promptScroll.current?.scrollTo(0, 0)}>
            <ChevronUp size={15} />定制选项
          </button>
          <span>{loading ? "生成中…" : (editedPrompt !== null ? "已编辑 · " : "") + activeStats.chars + " 字"}</span>
          <button type="button" onClick={() => preview.current?.scrollIntoView({ block: "start" })}>
            预览编辑<ChevronDown size={15} />
          </button>
        </div>
      )}
      <div ref={promptScroll} className="report-scroll space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-cn-serif font-bold text-lg text-ink">定制提示词</h2>
          <span className="text-xs font-medium text-gold bg-gold/10 border border-gold/25 px-2.5 py-1 rounded-full shrink-0">
            本地生成 · 无需密钥
          </span>
        </div>

        <p className="text-xs text-inkMuted leading-relaxed">
          按需选择解盘风格、流运范围与典籍出处，预览稿可直接编辑；点击底部主按钮即可复制到任意外部 AI，也可预览后发给内置个人 Key 模型。
        </p>

        {/* V5-S4: 九步核验状态折叠条（对齐 docs/v5/README.md 第 75–85 行） */}
        {nineStepReport && (
          <div
            data-testid="v5-s4-nine-step-bar"
            data-all-passed={nineStepReport.allPassed ? "true" : "false"}
            data-fingerprint={activeFingerprint}
            className="rounded-2xl bg-panel border border-gold/30 p-3 space-y-2"
          >
            <button
              type="button"
              onClick={() => setShowNineStepDetail((v) => !v)}
              className="w-full flex items-center justify-between gap-2 text-left text-xs"
            >
              <span className="flex items-center gap-1.5 font-semibold text-ink min-w-0">
                <CheckCircle2 className="w-4 h-4 text-[#2e7d47] shrink-0" />
                <span className="truncate">
                  九步提示词核验：{nineStepReport.steps.filter((s) => s.ok).length}/9 通过
                  {editedPrompt !== null ? " · 已手动微调" : ""}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-gold shrink-0">
                <span>#{activeFingerprint.slice(0, 8)}</span>
                {showNineStepDetail ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </span>
            </button>
            {showNineStepDetail && (
              <ol className="space-y-1 pt-1.5 border-t border-line/70 text-[11px] text-inkMuted">
                {nineStepReport.steps.map((item) => (
                  <li key={item.key} className="flex items-start justify-between gap-2">
                    <span className="text-ink font-medium shrink-0">
                      {item.step}. {item.title}
                    </span>
                    <span className="text-right break-words">{item.summary}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        {skillId === "cross-system" && (
          <div className="space-y-2 rounded-2xl bg-panel border border-line p-3">
            <div className="text-xs font-medium text-gold">合参模式（先独立分析，再按模式对照）</div>
            <div className="grid grid-cols-2 gap-1.5">
              {CROSS_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCrossMode(m.id)}
                  className={`min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs font-medium border btn-press ${
                    crossMode === m.id
                      ? "border-gold bg-gold/15 text-gold font-semibold"
                      : "border-line bg-obsidian text-inkMuted"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {segments.length > 0 && (
              <div className="pt-1 space-y-1.5">
                <div className="text-[11px] text-inkMuted">分体系 / 综合任务单独复制：</div>
                <div className="flex flex-wrap gap-1.5">
                  {segments.map((seg) => (
                    <button
                      key={seg.id}
                      type="button"
                      onClick={() => void handleCopySegment(seg)}
                      className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-obsidian border border-line text-xs text-ink hover:border-gold btn-press"
                    >
                      {copiedSegId === seg.id ? (
                        <Check className="w-3.5 h-3.5 text-[#2e7d47] shrink-0" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-gold shrink-0" />
                      )}
                      <span>{copiedSegId === seg.id ? "已复制" : seg.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* U04 / U05 / U06 / U08 个性化选项与个人模板 */}
        <PromptOptionsPanel
          stance={stance}
          expression={expression}
          depth={depth}
          citationMode={citationMode}
          availableDirections={availableDirections}
          selectedDirections={effectiveSelectedDirections}
          capabilities={capabilities}
          selectedDomains={effectiveDomains}
          isAutoDomains={isAutoDomains}
          includeFiveYearTrend={effectiveIncludeFiveYear}
          includeCoreAdvice={effectiveIncludeCoreAdvice}
          templates={templates}
          question={question}
          skillId={skillId}
          contextJson={contextJson}
          onChangeStance={(v) =>
            guardOptionChange(() => {
              setStance(v);
              setTone(v === "critique_only" ? "brutal_honest" : expression === "classic_cited" ? "academic_cited" : "balanced");
            })
          }
          onChangeExpression={(v) =>
            guardOptionChange(() => {
              setExpression(v);
              if (v === "classic_cited") setTone("academic_cited");
            })
          }
          onChangeDepth={(v) => guardOptionChange(() => setDepth(v))}
          onChangeCitationMode={(v) =>
            guardOptionChange(() => {
              setCitationMode(v);
              setIncludeClassics(v !== "none");
            })
          }
          onChangeDirections={(dirs) =>
            guardOptionChange(() => {
              setSelectedDirections(dirs);
              saveModuleDirections(skillId, dirs);
            })
          }
          onResetDirections={() =>
            guardOptionChange(() => {
              const ranked = rankDirectionsDynamically(
                availableDirections,
                question,
                contextJson,
                capabilities,
                skillId
              );
              const def =
                ranked.recommendedSet.size > 0
                  ? Array.from(ranked.recommendedSet)
                  : availableDirections.filter((d) => !ranked.ineligibleReasons[d]).slice(0, 2);
              setSelectedDirections(def);
              saveModuleDirections(skillId, def);
            })
          }
          onChangeDomains={(next) =>
            guardOptionChange(() => {
              setManualDomains(next);
            })
          }
          onResetAutoDomains={() =>
            guardOptionChange(() => {
              setManualDomains(null);
            })
          }
          onChangeIncludeFiveYearTrend={(v) =>
            guardOptionChange(() => {
              setManualFiveYearTrend(v);
            })
          }
          onChangeIncludeCoreAdvice={(v) =>
            guardOptionChange(() => {
              setIncludeCoreAdvice(v);
            })
          }
          onSaveTemplate={(name) => {
            const res = saveUserPromptTemplateSafe({
              id: `tpl_${Date.now()}`,
              name,
              stance,
              expression,
              depth,
              citationMode,
              crossSystemMode: skillId === "cross-system" ? crossMode : undefined,
              selectedDomains: capabilities.allowLifeDomains ? manualDomains ?? undefined : undefined,
              includeFiveYearTrend: capabilities.allowFiveYearTrend ? effectiveIncludeFiveYear : undefined,
              includeCoreAdvice: capabilities.allowCoreAdvice ? effectiveIncludeCoreAdvice : undefined,
              createdAt: new Date().toISOString(),
            });
            setTemplates(res.list);
          }}
          onApplyTemplate={(tpl) =>
            guardOptionChange(() => {
              setStance(tpl.stance);
              setExpression(tpl.expression);
              setDepth(tpl.depth);
              setCitationMode(tpl.citationMode);
              setIncludeClassics(tpl.citationMode !== "none");
              if (capabilities.allowLifeDomains && tpl.selectedDomains !== undefined) {
                setManualDomains(tpl.selectedDomains);
              }
              if (capabilities.allowFiveYearTrend && tpl.includeFiveYearTrend !== undefined) {
                setManualFiveYearTrend(tpl.includeFiveYearTrend);
              }
              if (capabilities.allowCoreAdvice && tpl.includeCoreAdvice !== undefined) {
                setIncludeCoreAdvice(tpl.includeCoreAdvice);
              }
              if (tpl.crossSystemMode && skillId === "cross-system") {
                setCrossMode(tpl.crossSystemMode);
              }
            })
          }
          onDeleteTemplate={(id) => {
            const res = deleteUserPromptTemplateSafe(id);
            setTemplates(res.list);
          }}
        />

        {/* Transit scope selector */}
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-inkMuted">流运时间范围</div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: "single_day", label: "当日流日" },
              { id: "next_7_days", label: "未来 7 日" },
              { id: "natal_only", label: "本命 / 原卦" },
            ].map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => setTScope(sc.id as TransitScope)}
                className={`min-h-[40px] px-2 py-2 rounded-xl text-xs border transition btn-press ${
                  tScope === sc.id
                    ? "border-gold bg-gold/15 text-gold font-semibold"
                    : "bg-panel border-line text-inkMuted hover:text-ink"
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>
        </div>

        {/* Citation inclusion checkboxes */}
        <div className="flex flex-wrap gap-2 text-xs">
          <label className="min-h-[40px] flex items-center gap-2 px-3 py-1.5 rounded-xl bg-panel border border-line cursor-pointer">
            <input
              type="checkbox"
              checked={includeClassics}
              onChange={(e) => {
                const checked = e.target.checked;
                guardOptionChange(() => {
                  setIncludeClassics(checked);
                  setCitationMode(checked ? (citationMode === "none" ? "moderate" : citationMode) : "none");
                });
              }}
              className="w-4 h-4 accent-[#b85a3a]"
            />
            <span className="text-ink">附带古籍原典</span>
          </label>
          <label className="min-h-[40px] flex items-center gap-2 px-3 py-1.5 rounded-xl bg-panel border border-line cursor-pointer">
            <input
              type="checkbox"
              checked={includeSkillQuotes}
              onChange={(e) => guardOptionChange(() => setIncludeSkillQuotes(e.target.checked))}
              className="w-4 h-4 accent-[#b85a3a]"
            />
            <span className="text-ink">附带知识库原话</span>
          </label>
          <button
            type="button"
            onClick={() => guardOptionChange(() => setRuleMode(ruleMode === "matched" ? "full" : "matched"))}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-panel border border-gold/35 text-gold text-xs font-medium btn-press"
          >
            {ruleMode === "matched" ? "模式：精准命中（省字数）" : "模式：完整规则"}
          </button>
        </div>

        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="补充你的具体提问（选填）"
          className="w-full min-h-[44px] rounded-xl bg-panel border border-line px-3.5 py-2.5 text-sm text-ink outline-none focus:border-gold"
        />

        {attachedItems.length > 0 && (
          <div className="rounded-2xl bg-panel border border-gold/35 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-gold">
                已加入本提示词的盘面要素 / 古籍原文 ({attachedItems.length})
              </span>
              <span className="text-[11px] text-inkMuted">移除后同步更新预览与发送</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {attachedItems.map((item) => (
                <span
                  key={item.id}
                  className="inline-flex items-center gap-1.5 max-w-full rounded-xl bg-obsidian border border-line px-2.5 py-1 text-xs text-ink"
                >
                  <span className="text-[10px] text-gold shrink-0">
                    {item.kind === "chart_factor" ? "盘面" : "古籍"}
                  </span>
                  <span className="truncate max-w-[180px]">{item.label}</span>
                  {onRemoveAttachedItem && (
                    <button
                      type="button"
                      aria-label={`移除 ${item.label}`}
                      onClick={() => {
                        onRemoveAttachedItem(item.id);
                        if (editedPrompt !== null) {
                          setEditedPrompt(null);
                          setDraftGuardNotice("");
                        }
                      }}
                      className="text-inkMuted hover:text-[var(--danger)] shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
        )}

        <div ref={preview} className="space-y-2 desk-preview">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-inkMuted">
            <span className="font-medium text-ink">
              提示词预览{editedPrompt !== null ? "（已手动编辑）" : ""}
            </span>
            <span className="flex items-center gap-2">
              {counts.classics > 0 && <span className="text-gold">古籍 {counts.classics} 条</span>}
              {counts.quotes > 0 && <span className="text-gold">知识库 {counts.quotes} 条</span>}
              <span>
                {loading
                  ? "生成中…"
                  : `约 ${activeStats.chars} 字 · ~${activeStats.estimatedTokens} Token`}
              </span>
            </span>
          </div>

          {draftGuardNotice && (
            <div className="rounded-xl bg-panelLight border border-gold/40 px-3 py-2 text-xs text-ink flex items-center justify-between gap-2">
              <span>{draftGuardNotice}</span>
              <button
                type="button"
                onClick={() => {
                  setEditedPrompt(null);
                  setDraftGuardNotice("");
                }}
                className="text-gold font-semibold underline shrink-0"
              >
                还原自动稿
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setShowFullscreen(true)}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-panel border border-line text-xs text-ink hover:border-gold btn-press"
            >
              <Maximize2 className="w-3.5 h-3.5 text-gold" />
              全屏编辑
            </button>
            {editedPrompt !== null && (
              <button
                type="button"
                onClick={() => {
                  setEditedPrompt(null);
                  setDraftGuardNotice("");
                }}
                className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-panel border border-line text-xs text-inkMuted hover:text-ink btn-press"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                还原自动稿
              </button>
            )}
            <button
              type="button"
              data-testid="v5-s7-open-followup-btn"
              onClick={() => setShowExternalFollowup(true)}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-panel border border-gold/35 text-xs text-gold font-medium btn-press"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              外部 AI 追问 · 回答检查
            </button>
            <button
              type="button"
              disabled={!activePrompt.trim() || loading}
              onClick={handleShare}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-panel border border-line text-xs text-ink disabled:opacity-45 btn-press"
            >
              <Share2 className="w-3.5 h-3.5 text-gold" />
              分享
            </button>
            {onSendPromptToAi && (
              <button
                type="button"
                data-testid="v5-s4-toolbar-ai-btn"
                disabled={!activePrompt.trim() || loading}
                onClick={() => onSendPromptToAi(activePrompt, editedPrompt !== null)}
                className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-gold/15 border border-gold/40 text-xs text-gold font-semibold disabled:opacity-45 btn-press"
              >
                <Sparkles className="w-3.5 h-3.5" />
                预览并发给内置 AI
              </button>
            )}
          </div>

          <textarea
            ref={editor}
            rows={10}
            placeholder="正在生成提示词…"
            aria-label="提示词预览与编辑"
            aria-busy={loading}
            data-prompt-ready={loading ? "false" : "true"}
            value={activePrompt}
            onChange={(e) => setEditedPrompt(e.target.value)}
            className="w-full rounded-2xl bg-panel border border-line p-3 text-xs sm:text-sm text-ink leading-relaxed outline-none focus:border-gold"
          />
        </div>
      </div>

      {showFullscreen && (
        <PromptFullscreenEditor
          title={skillName}
          value={activePrompt}
          isEdited={editedPrompt !== null}
          onChange={(next) => setEditedPrompt(next)}
          onReset={() => {
            setEditedPrompt(null);
            setDraftGuardNotice("");
          }}
          onCopy={handleCopy}
          onSendToAi={onSendPromptToAi ? () => onSendPromptToAi(activePrompt, editedPrompt !== null) : undefined}
          onClose={() => setShowFullscreen(false)}
        />
      )}

      {showExternalFollowup && (
        <ExternalFollowupModal
          reportId={reportId}
          skillId={skillId}
          skillName={skillName}
          originalQuestion={question || defaultQuestion}
          contextJson={contextJson}
          selectedDirections={effectiveSelectedDirections}
          transitDate={transitDate}
          crossSystemMode={skillId === "cross-system" ? crossMode : undefined}
          attachedItems={attachedItems}
          onClose={() => setShowExternalFollowup(false)}
        />
      )}

      <div className="report-dock">
        {notice && (
          <button
            type="button"
            onClick={() => setRetry((n) => n + 1)}
            className="col-span-2 min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium border alert-danger btn-press"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>{notice}</span>
          </button>
        )}
        <button
          type="button"
          aria-live="polite"
          data-testid="v5-s4-fixed-copy-btn"
          disabled={!activePrompt.trim() || loading}
          onClick={handleCopy}
          className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-gold text-btnInk font-semibold text-sm disabled:opacity-50 btn-press"
        >
          {copied ? <Check className="w-4 h-4 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
          <span>{copied ? "已复制" : "复制完整提示词"}</span>
        </button>
        {onSendPromptToAi ? (
          <button
            type="button"
            data-testid="v5-s4-open-ai-preview-btn"
            disabled={!activePrompt.trim() || loading}
            onClick={() => onSendPromptToAi(activePrompt, editedPrompt !== null)}
            className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-panel border border-gold/45 text-gold font-semibold text-sm disabled:opacity-50 btn-press"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>预览并内置 AI</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={!activePrompt.trim() || loading}
            onClick={handleShare}
            className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-panel border border-line text-ink font-medium text-sm disabled:opacity-50 btn-press"
          >
            <Share2 className="w-4 h-4 text-gold shrink-0" />
            <span>分享</span>
          </button>
        )}
      </div>
    </div>
  );
};
