import { useDesktopWeb } from "../utils/desktopWeb";
import { SheetGrip } from "../components/SheetGrip";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Compass,
  Copy,
  Download,
  Eye,
  KeyRound,
  Loader2,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react";
import { AiSendPreviewModal } from "../components/AiSendPreviewModal";
import { DailyTransitBar, type TransitScope } from "../components/DailyTransitBar";
import { ExternalFollowupModal, type FollowupModalTab } from "../components/ExternalFollowupModal";
import { KnowledgeCitationSheet } from "../components/KnowledgeCitationSheet";
import { PromptExportSheet, type PromptDraftState } from "../components/PromptExportSheet";
import { AstroChartView } from "../components/charts/AstroChartView";
import { BaziChartView } from "../components/charts/BaziChartView";
import { LiuyaoChartView } from "../components/charts/LiuyaoChartView";
import { NEW_SYSTEM_IDS, NewSystemChartView } from "../components/charts/NewSystemChartView";
import { QimenGridView } from "../components/charts/QimenGridView";
import { QizhengChartView } from "../components/charts/QizhengChartView";
import { VedicChartView } from "../components/charts/VedicChartView";
import { ZiweiChartView } from "../components/charts/ZiweiChartView";
import { GuidedPilotPanel } from "../components/v5/GuidedPilotPanel";
import { GuidedCrossSystemPanel } from "../components/v5/GuidedCrossSystemPanel";
import { ReportReviewSheet } from "../components/v5/ReportReviewSheet";
import { resolveTarotCardImageUrl } from "../engines/tarotEngine";
import {
  bindAttachedItemToScope,
  buildCrossSystemPersonScope,
  extractCrossSystemGuidedOverview,
  extractGuidedPilotOverview,
  filterAttachedItemsForSession,
  getCrossSystemSubCardId,
  resolveCrossSystemFocusDetail,
  resolveGuidedPilotFocusDetail,
  validateCrossSystemSubCardIdentity,
  type CrossSystemSubChartGuidedOverview,
  type GuidedPilotFocus,
  type PilotActualBasisField,
  type PilotGlossaryTerm,
} from "../services/guideExplainerPilot";
import {
  extractChartClassicFocuses,
  resolveClassicForChartLookup,
  resolveClassicForFocus,
  type ChartClassicFocus,
  type ClassicJumpTarget,
} from "../services/chartClassicLinker";
import {
  extractChartTerms,
  getFullBookProvenanceInfo,
  lookupCitation,
  searchDualCitations,
  type ClassicEntry,
  type FullBookExcerpt,
  type KnowledgeEntry,
  type ProjectRuleNote,
} from "../services/knowledgeIndex";
import {
  getBuiltinAiChannelStatus,
  interpretChartOrCastDirect,
  resolveBuiltinAiSendPayload,
  resolveBuiltinFollowupPayload,
  sendFollowupDirect,
} from "../services/llmClient";
import { buildOneClickSummaryCopy } from "../services/promptBuilder";
import { computePromptFingerprint } from "../services/promptNineStep";
import { patchSettings } from "../storage";
import type {
  AppMode,
  ChatMessage,
  CrossSystemEvidenceCard,
  PromptAttachedItem,
  PromptWorkspaceSnapshot,
  ReportReviewRecord,
  ReportReviewStatus,
  ReportSession,
  ReviewReminderRecord,
  ToneMode,
} from "../types";
import { useBackHandler } from "../utils/backHandler";
import { getDeviceToday, subscribeDeviceDateChange } from "../utils/dateTime";

interface Props {
  session: ReportSession;
  appMode?: AppMode;
  onSwitchAppMode?: (nextMode: AppMode) => void;
  onUpdateSession: (next: ReportSession) => void;
  desktopLinks?: React.ReactNode;
  onBack: () => void;
  onOpenClassicsReader?: (onAttach: (item: PromptAttachedItem) => void, jumpTarget?: ClassicJumpTarget) => void;
  onOpenAiSettings?: () => void;
  isFavorited?: boolean;
  onToggleFavoriteReport?: (reportId: string) => void;
  review?: ReportReviewRecord | null;
  reminder?: ReviewReminderRecord | null;
  onSaveReview?: (input: {
    reportId: string;
    status: ReportReviewStatus;
    actualFacts: string;
    observedDate?: string;
  }) => { ok: boolean; error?: string };
  onDeleteReview?: (reportId: string) => { ok: boolean; error?: string } | void;
  onSaveReminder?: (input: {
    reportId: string;
    dueDate: string;
    note?: string;
  }) => { ok: boolean; error?: string };
  onRevokeReminder?: (reportId: string) => { ok: boolean; error?: string } | void;
  onCompleteReminder?: (reportId: string) => { ok: boolean; error?: string } | void;
}

const CITATION_REGEX = /\[(古籍|知识库|出处)[:：]\s*([^\]]+)\]/g;

const NATAL_SKILLS = new Set([
  "bazi",
  "ziwei",
  "bazi-ziwei",
  "western-astro",
  "qizheng-siyu",
  "cross-system",
  "mingyu",
]);

function defaultTransitScopeFor(skillId: string): TransitScope {
  return NATAL_SKILLS.has(skillId) || skillId.startsWith("vedic") ? "single_day" : "natal_only";
}

interface ReportViewSnapshot {
  page: number;
  scale: number;
  chartTab: "bazi" | "ziwei";
  transitDate: string;
  transitScope: TransitScope;
  input: string;
  tone: ToneMode;
  showRaw: boolean;
  scrollTops: [number, number, number, number];
  guideScrollTop?: number;
  promptDraft?: PromptDraftState;
  attachedItems?: PromptAttachedItem[];
}

const reportViewStateCache = new Map<string, ReportViewSnapshot>();

function setCachedViewState(id: string, snap: ReportViewSnapshot) {
  if (reportViewStateCache.has(id)) {
    reportViewStateCache.delete(id);
  }
  reportViewStateCache.set(id, snap);
  if (reportViewStateCache.size > 24) {
    const oldest = reportViewStateCache.keys().next().value;
    if (oldest) reportViewStateCache.delete(oldest);
  }
}

// Keep long reports and previous replies out of unrelated UI updates.
const ReportMarkdown = React.memo(function ReportMarkdown({ text }: { text: string }) {
  return <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>;
});

export const ReportChatScreen: React.FC<Props> = ({
  session,
  appMode = "pro",
  onSwitchAppMode,
  onUpdateSession,
  desktopLinks,
  onBack,
  onOpenClassicsReader,
  onOpenAiSettings,
  isFavorited = false,
  onToggleFavoriteReport,
  review,
  reminder,
  onSaveReview,
  onDeleteReview,
  onSaveReminder,
  onRevokeReminder,
  onCompleteReminder,
}) => {
  const initialSnap = reportViewStateCache.get(session.id);
  const persistedWs = session.promptWorkspace;
  const [attachedItems, setAttachedItems] = useState<PromptAttachedItem[]>(() =>
    filterAttachedItemsForSession(
      initialSnap?.attachedItems ?? persistedWs?.attachedItems ?? [],
      session.id,
      session.skillId,
      session.contextJson
    )
  );
  const attachedIdSet = useMemo(() => new Set(attachedItems.map((i) => i.id)), [attachedItems]);
  const quickChartFactors = useMemo(() => {
    const terms = extractChartTerms(session.skillId, session.contextJson);
    return terms.slice(0, 10).map((t) => ({
      id: `factor_${session.skillId}_${t}`,
      kind: "chart_factor" as const,
      label: t,
      detail: `${session.skillName}盘面要素「${t}」`,
      moduleId: session.skillId,
    }));
  }, [session.skillId, session.skillName, session.contextJson]);

  const toggleAttachedItem = (item: PromptAttachedItem) => {
    const bound = bindAttachedItemToScope(item, {
      reportId: session.id,
      systemId: item.systemId ?? session.skillId,
      systemName: item.systemName ?? session.skillName,
    });
    setAttachedItems((prev) =>
      prev.some((x) => x.id === bound.id) ? prev.filter((x) => x.id !== bound.id) : [...prev, bound]
    );
  };
  const addAttachedItem = (item: PromptAttachedItem) => {
    const bound = bindAttachedItemToScope(item, {
      reportId: session.id,
      systemId: item.systemId ?? session.skillId,
      systemName: item.systemName ?? session.skillName,
    });
    setAttachedItems((prev) => (prev.some((x) => x.id === bound.id) ? prev : [...prev, bound]));
  };
  const removeAttachedItem = (id: string) => {
    setAttachedItems((prev) => prev.filter((x) => x.id !== id));
  };

  const [showRaw, setShowRaw] = useState(initialSnap?.showRaw ?? false);
  const [chartTab, setChartTab] = useState<"bazi" | "ziwei">(initialSnap?.chartTab ?? "bazi");
  const [zoomImg, setZoomImg] = useState<string | null>(null);
  const [zoomTarotCard, setZoomTarotCard] = useState<{
    idx: number;
    nameZh: string;
    nameEn?: string;
    position?: string;
    orientation: "" | "正位" | "逆位";
    isReversed: boolean;
    imgSrc: string;
  } | null>(null);
  const [tarotZoomScale, setTarotZoomScale] = useState<number>(1);
  const [input, setInput] = useState(initialSnap?.input ?? "");
  const [tone, setTone] = useState<ToneMode>(initialSnap?.tone ?? session.tone);
  const [sending, setSending] = useState(false);
  const [interpreting, setInterpreting] = useState(false);
  const [pendingFollowup, setPendingFollowup] = useState<string | null>(null);
  const [errState, setErrState] = useState<{
    source: "interpret" | "followup";
    message: string;
    retryMessage?: string;
    retryPrompt?: string;
  } | null>(null);
  const [aiPreviewModal, setAiPreviewModal] = useState<{
    mode: "interpret" | "followup";
    promptText: string;
    isEdited: boolean;
    rawFollowupMessage?: string;
  } | null>(null);
  const [smartFollowupModalTab, setSmartFollowupModalTab] = useState<FollowupModalTab | null>(null);
  const [showReviewSheet, setShowReviewSheet] = useState<boolean>(false);
  useBackHandler(showReviewSheet, () => setShowReviewSheet(false));
  const [externalEditedSync, setExternalEditedSync] = useState<{ seq: number; text: string } | null>(null);
  const [localImages, setLocalImages] = useState<string[]>(session.imagesBase64);

  const [page, setPage] = useState<number>(initialSnap?.page ?? (session.aiInterpreted ? 2 : 0));
  const [tabDir, setTabDir] = useState<"none" | "next" | "prev">("none");
  const [full, setFull] = useState(false);
  const [details, setDetails] = useState<Record<string, string> | null>(null);
  const [scale, setScale] = useState<number>(initialSnap?.scale ?? 1);
  const [transitDate, setTransitDate] = useState<string>(
    () => initialSnap?.transitDate ?? session.analysisDate ?? getDeviceToday()
  );
  const manualTransitDateRef = useRef<boolean>(Boolean(initialSnap?.transitDate || session.analysisDate));
  const [transitScope, setTransitScope] = useState<TransitScope>(
    () => initialSnap?.transitScope ?? session.analysisScope ?? defaultTransitScopeFor(session.skillId)
  );

  const viewport = useRef<HTMLDivElement>(null);
  const pane1WrapRef = useRef<HTMLElement>(null);
  const pane2ScrollRef = useRef<HTMLDivElement>(null);
  const pane3ScrollRef = useRef<HTMLDivElement>(null);
  const scrollTopsRef = useRef<[number, number, number, number]>(
    initialSnap?.scrollTops ? [...initialSnap.scrollTops] : [0, 0, 0, 0]
  );
  const guideScrollTopRef = useRef<number>(initialSnap?.guideScrollTop ?? 0);
  const [liveQuestion, setLiveQuestion] = useState<string>(
    initialSnap?.promptDraft?.question ?? persistedWs?.question ?? session.question
  );
  const [copiedGuidePrompt, setCopiedGuidePrompt] = useState(false);
  const promptDraftRef = useRef<PromptDraftState | undefined>(
    initialSnap?.promptDraft ?? persistedWs
  );
  const livePromptRef = useRef<{ text: string; isEdited: boolean }>({
    text: (initialSnap?.promptDraft?.editedPrompt ?? persistedWs?.editedPrompt ?? "") || "",
    isEdited: Boolean(initialSnap?.promptDraft?.editedPrompt ?? persistedWs?.editedPrompt),
  });
  const sessionLatestRef = useRef<ReportSession>(session);
  sessionLatestRef.current = session;
  const lastPersistedWsJsonRef = useRef<string>(
    persistedWs ? JSON.stringify(persistedWs) : ""
  );
  const wsPersistTimerRef = useRef<number | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);

  const mountedRef = useRef(true);
  const sessionIdRef = useRef(session.id);
  const prevSessionIdRef = useRef(session.id);
  const aiReqSeqRef = useRef(0);
  const lookupSeqRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);
  const requestLockRef = useRef(false);
  const isComposingRef = useRef(false);
  const pinchingRef = useRef(false);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  const isBusy = interpreting || sending;
  sessionIdRef.current = session.id;

  const schedulePersistWorkspace = (
    draft?: PromptDraftState,
    items: PromptAttachedItem[] = attachedItems
  ) => {
    if (!draft) return;
    const nextWs: PromptWorkspaceSnapshot = {
      tone: draft.tone,
      ruleMode: draft.ruleMode,
      tScope: draft.tScope,
      includeClassics: draft.includeClassics,
      includeSkillQuotes: draft.includeSkillQuotes,
      question: draft.question,
      crossSystemMode: draft.crossSystemMode,
      stance: draft.stance,
      expression: draft.expression,
      depth: draft.depth,
      citationMode: draft.citationMode,
      selectedDirections: draft.selectedDirections,
      selectedDomains: draft.selectedDomains,
      isAutoDomains: draft.isAutoDomains,
      includeFiveYearTrend: draft.includeFiveYearTrend,
      includeCoreAdvice: draft.includeCoreAdvice,
      editedPrompt: draft.editedPrompt ?? null,
      attachedItems: items,
    };
    const serialized = JSON.stringify(nextWs);
    if (serialized === lastPersistedWsJsonRef.current) return;
    if (wsPersistTimerRef.current !== null) {
      window.clearTimeout(wsPersistTimerRef.current);
    }
    wsPersistTimerRef.current = window.setTimeout(() => {
      if (!mountedRef.current) return;
      if (serialized === lastPersistedWsJsonRef.current) return;
      lastPersistedWsJsonRef.current = serialized;
      onUpdateSession({
        ...sessionLatestRef.current,
        promptWorkspace: nextWs,
      });
    }, 180);
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      aiAbortRef.current?.abort();
      aiAbortRef.current = null;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (wsPersistTimerRef.current !== null) {
        window.clearTimeout(wsPersistTimerRef.current);
        wsPersistTimerRef.current = null;
      }
    };
  }, []);

  const persistSnapshot = (overrides?: Partial<ReportViewSnapshot>) => {
    setCachedViewState(sessionIdRef.current, {
      page,
      scale,
      chartTab,
      transitDate,
      transitScope,
      input,
      tone,
      showRaw,
      scrollTops: [...scrollTopsRef.current] as [number, number, number, number],
      guideScrollTop: guideScrollTopRef.current,
      promptDraft: promptDraftRef.current,
      attachedItems,
      ...overrides,
    });
  };

  useEffect(() => {
    persistSnapshot();
    schedulePersistWorkspace(promptDraftRef.current, attachedItems);
  }, [session.id, page, scale, chartTab, transitDate, transitScope, input, tone, showRaw, attachedItems]);

  useEffect(() => {
    setLocalImages(session.imagesBase64);
    if (prevSessionIdRef.current !== session.id) {
      prevSessionIdRef.current = session.id;
      aiAbortRef.current?.abort();
      aiAbortRef.current = null;
      const snap = reportViewStateCache.get(session.id);
      const savedWs = session.promptWorkspace;
      setPage(snap?.page ?? (session.aiInterpreted ? 2 : 0));
      setTabDir("none");
      setScale(snap?.scale ?? 1);
      setChartTab(snap?.chartTab ?? "bazi");
      setTransitDate(snap?.transitDate ?? session.analysisDate ?? getDeviceToday());
      manualTransitDateRef.current = Boolean(snap?.transitDate || session.analysisDate);
      setTransitScope(snap?.transitScope ?? session.analysisScope ?? defaultTransitScopeFor(session.skillId));
      setInput(snap?.input ?? "");
      setTone(snap?.tone ?? session.tone);
      setShowRaw(snap?.showRaw ?? false);
      scrollTopsRef.current = snap?.scrollTops ? [...snap.scrollTops] : [0, 0, 0, 0];
      guideScrollTopRef.current = snap?.guideScrollTop ?? 0;
      promptDraftRef.current = snap?.promptDraft ?? savedWs;
      setLiveQuestion(snap?.promptDraft?.question ?? savedWs?.question ?? session.question);
      setCopiedGuidePrompt(false);
      lastPersistedWsJsonRef.current = savedWs ? JSON.stringify(savedWs) : "";
      livePromptRef.current = {
        text: (promptDraftRef.current?.editedPrompt ?? "") || "",
        isEdited: Boolean(promptDraftRef.current?.editedPrompt),
      };
      setAttachedItems(
        filterAttachedItemsForSession(
          snap?.attachedItems ?? savedWs?.attachedItems ?? [],
          session.id,
          session.skillId,
          session.contextJson
        )
      );
      setFlippedCards({});
      setZoomTarotCard(null);
      setTarotZoomScale(1);
      setErrState(null);
      setAiPreviewModal(null);
      setSmartFollowupModalTab(null);
      setPendingFollowup(null);
      setFull(false);
      setDetails(null);
    }
  }, [session.id, session.imagesBase64, session.tone, session.aiInterpreted, session.skillId]);

  // 同报告 ID 换数据 / 子盘失效时立即清理旧重点与旧引文，保持所有通道一致
  useEffect(() => {
    setAttachedItems((prev) => {
      if (prev.length === 0) return prev;
      const filtered = filterAttachedItemsForSession(
        prev,
        session.id,
        session.skillId,
        session.contextJson
      );
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [session.id, session.skillId, session.contextJson]);

  const pilotOverview = useMemo(
    () => extractGuidedPilotOverview(session.skillId, session.contextJson, liveQuestion),
    [session.skillId, session.contextJson, liveQuestion]
  );
  const crossSystemOverview = useMemo(
    () =>
      session.skillId === "cross-system"
        ? extractCrossSystemGuidedOverview(session.contextJson, liveQuestion, session.id)
        : null,
    [session.skillId, session.contextJson, liveQuestion, session.id]
  );
  const hasGuidedOverview = Boolean(pilotOverview || crossSystemOverview);
  const isPilotGuidedView = appMode === "guide" && hasGuidedOverview;

  useLayoutEffect(() => {
    const [s0, s1, s2, s3] = scrollTopsRef.current;
    if (viewport.current) {
      viewport.current.scrollTop = isPilotGuidedView ? guideScrollTopRef.current : s0;
    }
    const p1 = pane1WrapRef.current?.querySelector(".report-scroll");
    if (p1) p1.scrollTop = s1;
    if (pane2ScrollRef.current) pane2ScrollRef.current.scrollTop = s2;
    if (pane3ScrollRef.current) pane3ScrollRef.current.scrollTop = s3;
  }, [session.id, isPilotGuidedView]);

  useEffect(() => {
    return subscribeDeviceDateChange((nextDate) => {
      if (!manualTransitDateRef.current) {
        setTransitDate(nextDate);
      }
    });
  }, []);

  const wideReport = useDesktopWeb() && session.skillId !== "mingyu";
  const desktop = wideReport && !full;
  const centerPage = desktop && page === 1 ? 0 : page;
  const [showGuide, setShowGuide] = useState(false);
  const [editRequest, setEditRequest] = useState(0);
  const switchPage = (nextPage: number) => {
    const clamped = Math.max(0, Math.min(3, nextPage));
    if (wideReport && clamped === 1) {
      setFull(false);
      setEditRequest(n => n + 1);
      return;
    }
    if (clamped === page) return;
    setTabDir(clamped > page ? "next" : "prev");
    setPage(clamped);
  };

  const zoom = (n: number) => setScale(Math.round(Math.min(3, Math.max(1, n)) * 100) / 100);

  const startSwipe = (e: React.TouchEvent) => {
    swipe.current = null;
    if (desktop || full || e.touches.length !== 1 || pinchingRef.current) return;
    if (page === 0 && scale > 1.01) return;
    const { clientX: x, clientY: y } = e.touches[0];
    let el = e.target as HTMLElement | null;
    if (x < 24 || x > window.innerWidth - 24) return;
    if (!el || el.closest("input,textarea,select,pre,svg,table,[data-no-swipe]")) return;
    while (el && el !== e.currentTarget) {
      if (el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(el).overflowX)) {
        return;
      }
      el = el.parentElement;
    }
    swipe.current = { x, y };
  };

  const endSwipe = (e: React.TouchEvent) => {
    const from = swipe.current;
    swipe.current = null;
    if (!from || e.touches.length || pinchingRef.current || window.getSelection()?.toString()) return;
    const dx = e.changedTouches[0].clientX - from.x;
    const dy = e.changedTouches[0].clientY - from.y;
    if (Math.abs(dx) > Math.max(55, Math.abs(dy) * 1.6)) {
      switchPage(page - Math.sign(dx));
    }
  };

  useEffect(() => {
    const box = viewport.current;
    if (!box) return;
    let initial = 0;
    const distance = (e: TouchEvent) =>
      Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    const start = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        pinchingRef.current = true;
        swipe.current = null;
        initial = distance(e) / Number(box.dataset.scale || "1");
      }
    };
    const move = (e: TouchEvent) => {
      if (initial && e.touches.length === 2) {
        e.preventDefault();
        zoom(distance(e) / initial);
      }
    };
    const end = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        initial = 0;
        if (e.touches.length === 0) {
          pinchingRef.current = false;
        }
      }
    };
    box.addEventListener("touchstart", start, { passive: true });
    box.addEventListener("touchmove", move, { passive: false });
    box.addEventListener("touchend", end, { passive: true });
    box.addEventListener("touchcancel", end, { passive: true });
    return () => {
      box.removeEventListener("touchstart", start);
      box.removeEventListener("touchmove", move);
      box.removeEventListener("touchend", end);
      box.removeEventListener("touchcancel", end);
    };
  }, []);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});
  const [citationModal, setCitationModal] = useState<{
    title: string;
    classics: ClassicEntry[];
    skillQuotes: KnowledgeEntry[];
    fullBookExcerpts: FullBookExcerpt[];
    projectRules?: ProjectRuleNote[];
    initialTab?: "fulltext" | "classics" | "quotes";
    matchReason?: string;
    structuralInterpretation?: string;
    vernacularSummary?: string;
    actualBasis?: PilotActualBasisField[];
    glossaryTerms?: PilotGlossaryTerm[];
    noMatchNotice?: string;
    jumpTarget?: ClassicJumpTarget;
    subCard?: CrossSystemEvidenceCard;
    subCardIndex?: number;
  } | null>(null);
  const [liveCitations, setLiveCitations] = useState<{
    classics: ClassicEntry[];
    fullBookExcerpts: FullBookExcerpt[];
    skillQuotes: KnowledgeEntry[];
    projectRules: ProjectRuleNote[];
  }>({ classics: [], fullBookExcerpts: [], skillQuotes: [], projectRules: [] });

  const chartFocuses = useMemo(
    () => extractChartClassicFocuses(session.skillId, session.contextJson),
    [session.skillId, session.contextJson]
  );

  // Real-time live lookup against strictly same-system full-text books + classics
  useEffect(() => {
    let active = true;
    const crossCards =
      session.skillId === "cross-system" && Array.isArray((session.contextJson as any)?.evidence_cards)
        ? ((session.contextJson as any).evidence_cards as CrossSystemEvidenceCard[])
        : null;

    if (crossCards && crossCards.length > 0) {
      const validCrossCards = crossCards.filter((card) => {
        if (!card || typeof card.system_id !== "string" || !card.system_id.trim()) return false;
        if (!validateCrossSystemSubCardIdentity(card).valid) return false;
        const sc = card.sub_context;
        if (!sc || typeof sc !== "object" || Array.isArray(sc) || Object.keys(sc).length === 0) {
          return false;
        }
        return true;
      });
      if (validCrossCards.length === 0) {
        setLiveCitations({ classics: [], fullBookExcerpts: [], skillQuotes: [], projectRules: [] });
        return () => {
          active = false;
        };
      }
      Promise.all(
        validCrossCards.map((card) => {
          const cardTerms =
            Array.isArray(card.chart_terms) && card.chart_terms.length > 0
              ? card.chart_terms
              : (card.summary_zh || "").match(/[\u4e00-\u9fff]{2,4}/g)?.slice(0, 8) || [];
          return searchDualCitations(card.system_id, cardTerms, {
            strict: true,
            question: session.question,
            contextJson: card.sub_context || { summary_zh: card.summary_zh || "" },
          });
        })
      ).then((results) => {
        if (!active) return;
        const classics: ClassicEntry[] = [];
        const fullBookExcerpts: FullBookExcerpt[] = [];
        const skillQuotes: KnowledgeEntry[] = [];
        const projectRules: ProjectRuleNote[] = [];
        for (const r of results) {
          for (const c of r.classics) if (!classics.some((x) => x.id === c.id)) classics.push(c);
          for (const f of r.fullBookExcerpts) if (!fullBookExcerpts.some((x) => x.id === f.id)) fullBookExcerpts.push(f);
          for (const q of r.skillQuotes) if (!skillQuotes.some((x) => x.id === q.id)) skillQuotes.push(q);
          for (const p of r.projectRules) if (!projectRules.some((x) => x.id === p.id)) projectRules.push(p);
        }
        setLiveCitations({ classics, fullBookExcerpts, skillQuotes, projectRules });
      });
      return () => {
        active = false;
      };
    }

    const focusTerms = chartFocuses.flatMap((f) => f.searchTerms).slice(0, 10);
    const terms = focusTerms.length > 0 ? focusTerms : extractChartTerms(session.skillId, session.contextJson);
    searchDualCitations(session.skillId, terms, {
      strict: true,
      question: session.question,
      contextJson: session.contextJson,
    }).then((res) => {
      if (!active) return;
      setLiveCitations(res);
    });
    return () => {
      active = false;
    };
  }, [session.id, session.skillId, session.contextJson, session.question, chartFocuses]);

  // Android back button closes overlays inside ReportChatScreen before leaving screen
  useBackHandler(full, () => setFull(false));
  useBackHandler(Boolean(details), () => setDetails(null));
  useBackHandler(Boolean(citationModal), () => setCitationModal(null));
  useBackHandler(Boolean(smartFollowupModalTab), () => setSmartFollowupModalTab(null));
  useBackHandler(Boolean(zoomTarotCard), () => setZoomTarotCard(null));
  useBackHandler(Boolean(zoomImg), () => setZoomImg(null));

  // Extract unique [古籍: ...] & [知识库: ...] tags from AI reading
  const extractedCitations = useMemo(() => {
    const found: Array<{ kind: string; label: string }> = [];
    const seen = new Set<string>();
    const allText = [session.readingMarkdown, ...session.history.map((h) => h.content)].join("\n");
    let m: RegExpExecArray | null;
    CITATION_REGEX.lastIndex = 0;
    while ((m = CITATION_REGEX.exec(allText)) !== null) {
      const kind = m[1].trim();
      const label = m[2].trim();
      const key = `${kind}:${label}`;
      if (label && !seen.has(key)) {
        seen.add(key);
        found.push({ kind, label });
      }
    }
    return found.slice(0, 12);
  }, [session.readingMarkdown, session.history]);

  const handleLookupTerms = async (title: string, terms: string[]) => {
    const seq = ++lookupSeqRef.current;
    const targetSessionId = session.id;
    const res = await resolveClassicForChartLookup(session.skillId, title, terms, session.contextJson, session.question);
    if (!mountedRef.current || lookupSeqRef.current !== seq || sessionIdRef.current !== targetSessionId) return;
    setCitationModal({
      title: res.title,
      classics: res.classics,
      skillQuotes: res.skillQuotes,
      fullBookExcerpts: res.fullBookExcerpts,
      projectRules: res.projectRules,
      matchReason: res.matchReason,
      structuralInterpretation: res.structuralInterpretation,
      noMatchNotice: res.noMatchNotice,
      jumpTarget: res.jumpTarget,
    });
  };

  const handleInspectPilotFocus = async (focus: GuidedPilotFocus) => {
    const seq = ++lookupSeqRef.current;
    const targetSessionId = session.id;
    const detail = await resolveGuidedPilotFocusDetail(focus, session.contextJson, liveQuestion);
    if (!mountedRef.current || lookupSeqRef.current !== seq || sessionIdRef.current !== targetSessionId) return;
    setCitationModal({
      title: `${focus.category} · ${focus.label}`,
      classics: [...detail.verifiedOriginals, ...detail.compiledDigests],
      skillQuotes: detail.skillQuotes,
      fullBookExcerpts: detail.fullBookExcerpts,
      projectRules: detail.projectRules,
      initialTab: detail.fullBookExcerpts.length > 0 ? "fulltext" : "classics",
      matchReason:
        focus.questionRelevanceNote ||
        `由当前盘面真实字段（${focus.actualBasis.map((b) => `${b.label}=${b.value}`).join("、")}）提取。`,
      structuralInterpretation: focus.provenanceBoundaryNote,
      vernacularSummary: focus.vernacularSummary,
      actualBasis: focus.actualBasis,
      glossaryTerms: focus.glossaryTerms,
      noMatchNotice: detail.noMatchNotice,
      jumpTarget: detail.jumpTarget,
    });
  };

  const handleCopyGuideLivePrompt = async () => {
    const targetSessionId = session.id;
    let text = livePromptRef.current.text.trim();
    if (!text) {
      const draft = promptDraftRef.current;
      const prepared = await resolveBuiltinAiSendPayload({
        skillId: session.skillId,
        skillName: session.skillName,
        question: draft?.question?.trim() || session.question,
        contextJson: session.contextJson,
        tone,
        ruleMode: draft?.ruleMode ?? "matched",
        includeClassics: draft?.includeClassics,
        includeSkillQuotes: draft?.includeSkillQuotes,
        transitDate,
        transitScope: draft?.tScope ?? transitScope,
        stance: draft?.stance,
        expression: draft?.expression,
        depth: draft?.depth,
        citationMode: draft?.citationMode,
        selectedDirections: draft?.selectedDirections,
        selectedDomains: draft?.isAutoDomains === false ? draft?.selectedDomains : undefined,
        includeFiveYearTrend: draft?.includeFiveYearTrend,
        includeCoreAdvice: draft?.includeCoreAdvice,
        crossSystemMode: draft?.crossSystemMode,
        attachedItems,
        reportId: session.id,
        guideContext: session.guideContext,
      });
      text = prepared.previewText;
    }
    if (!mountedRef.current || sessionIdRef.current !== targetSessionId) return;
    await copyTextToClipboard(text);
    patchSettings({ preferredAiChannel: "external_copy" });
    setCopiedGuidePrompt(true);
    window.setTimeout(() => {
      if (mountedRef.current) setCopiedGuidePrompt(false);
    }, 1800);
  };

  const handleInspectCrossFocus = async (
    subChart: CrossSystemSubChartGuidedOverview,
    focus: GuidedPilotFocus
  ) => {
    if (subChart.status !== "ready" || !subChart.subContext) return;
    const seq = ++lookupSeqRef.current;
    const targetSessionId = session.id;
    const detail = await resolveCrossSystemFocusDetail(subChart, focus, liveQuestion);
    if (!mountedRef.current || lookupSeqRef.current !== seq || sessionIdRef.current !== targetSessionId) return;
    setCitationModal({
      title: `${subChart.chapterTitle ? `${subChart.chapterTitle} · ` : ""}${subChart.systemName} · ${focus.label}`,
      classics: [...detail.verifiedOriginals, ...detail.compiledDigests],
      skillQuotes: detail.skillQuotes,
      fullBookExcerpts: detail.fullBookExcerpts,
      projectRules: detail.projectRules,
      initialTab: detail.fullBookExcerpts.length > 0 ? "fulltext" : "classics",
      matchReason:
        focus.questionRelevanceNote ||
        `由【${subChart.systemName} / ${subChart.personScope.detailLine}】真实字段（${focus.actualBasis
          .map((b) => `${b.label}=${b.value}`)
          .join("、")}）提取。`,
      structuralInterpretation: `${subChart.personScope.label}。${focus.provenanceBoundaryNote}`,
      vernacularSummary: focus.vernacularSummary,
      actualBasis: focus.actualBasis,
      glossaryTerms: focus.glossaryTerms,
      noMatchNotice: detail.noMatchNotice,
      jumpTarget: detail.jumpTarget,
      subCard: subChart.card,
      subCardIndex: subChart.chapterIndex,
    });
  };

  const handleInspectCrossSubChartClassics = async (subChart: CrossSystemSubChartGuidedOverview) => {
    if (subChart.status !== "ready" || !subChart.subContext) return;
    const seq = ++lookupSeqRef.current;
    const targetSessionId = session.id;
    const cardTerms =
      Array.isArray(subChart.card.chart_terms) && subChart.card.chart_terms.length > 0
        ? subChart.card.chart_terms
        : (subChart.card.summary_zh || "").match(/[\u4e00-\u9fff]{2,4}/g)?.slice(0, 8) || [];
    const res = await searchDualCitations(subChart.systemId, cardTerms, {
      strict: true,
      question: liveQuestion,
      contextJson: subChart.subContext || { summary_zh: subChart.card.summary_zh || "" },
    });
    if (!mountedRef.current || lookupSeqRef.current !== seq || sessionIdRef.current !== targetSessionId) return;
    setCitationModal({
      title: `${subChart.chapterTitle ? `${subChart.chapterTitle} · ` : ""}${subChart.systemName} · 本体系古籍出处`,
      classics: res.classics,
      skillQuotes: res.skillQuotes,
      fullBookExcerpts: res.fullBookExcerpts,
      projectRules: res.projectRules,
      initialTab: res.fullBookExcerpts.length > 0 ? "fulltext" : "classics",
      structuralInterpretation: `${subChart.personScope.label}。${subChart.provenanceScopeNote}`,
      noMatchNotice:
        res.fullBookExcerpts.length === 0 && res.classics.length === 0 && res.projectRules.length === 0
          ? "本地本体系书库暂未检索到与该分盘直接对应的可靠原文或整理词条，已按无据不编原则不跨体系补位。"
          : undefined,
      subCard: subChart.card,
      subCardIndex: subChart.chapterIndex,
    });
  };

  const handleSwitchModeLossless = (nextMode: AppMode) => {
    if (!onSwitchAppMode || !hasGuidedOverview || nextMode === appMode) return;
    if (viewport.current) {
      if (isPilotGuidedView) guideScrollTopRef.current = viewport.current.scrollTop;
      else scrollTopsRef.current[0] = viewport.current.scrollTop;
    }
    persistSnapshot();
    onSwitchAppMode(nextMode);
  };

  const handleOpenFocusClassic = async (focus: ChartClassicFocus) => {
    const seq = ++lookupSeqRef.current;
    const targetSessionId = session.id;
    const res = await resolveClassicForFocus(session.skillId, focus, session.contextJson, session.question);
    if (!mountedRef.current || lookupSeqRef.current !== seq || sessionIdRef.current !== targetSessionId) return;
    setCitationModal({
      title: res.title,
      classics: res.classics,
      skillQuotes: res.skillQuotes,
      fullBookExcerpts: res.fullBookExcerpts,
      projectRules: res.projectRules,
      matchReason: res.matchReason,
      structuralInterpretation: res.structuralInterpretation,
      noMatchNotice: res.noMatchNotice,
      jumpTarget: res.jumpTarget,
    });
  };

  const handleLookupCitationTag = async (kind: string, label: string) => {
    const seq = ++lookupSeqRef.current;
    const targetSessionId = session.id;
    const res = await lookupCitation(label, session.skillId, session.contextJson);
    if (!mountedRef.current || lookupSeqRef.current !== seq || sessionIdRef.current !== targetSessionId) return;
    setCitationModal({
      title: `${kind} · ${label}`,
      classics: res.classics,
      skillQuotes: res.skillQuotes,
      fullBookExcerpts: res.fullBookExcerpts,
      projectRules: res.projectRules,
      initialTab: kind === "知识库" ? "quotes" : res.fullBookExcerpts.length > 0 ? "fulltext" : "classics",
    });
  };

  const handleOpenChartKnowledge = async () => {
    const seq = ++lookupSeqRef.current;
    const targetSessionId = session.id;
    const terms = extractChartTerms(session.skillId, session.contextJson);
    const res = await searchDualCitations(session.skillId, terms, {
      strict: true,
      question: session.question,
      contextJson: session.contextJson,
    });
    if (!mountedRef.current || lookupSeqRef.current !== seq || sessionIdRef.current !== targetSessionId) return;
    setCitationModal({
      title: `${session.skillName} · 全本古籍与典籍出处`,
      classics: res.classics,
      skillQuotes: res.skillQuotes,
      fullBookExcerpts: res.fullBookExcerpts,
      projectRules: res.projectRules,
    });
  };

  const handleCopyCoreSummary = async () => {
    const targetSessionId = session.id;
    const text = await buildOneClickSummaryCopy({
      skillId: session.skillId,
      skillName: session.skillName,
      question: session.question,
      contextJson: session.contextJson,
      readingMarkdown: session.readingMarkdown,
      history: session.history,
      transitDate,
    });
    if (!mountedRef.current || sessionIdRef.current !== targetSessionId) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    if (!mountedRef.current) return;
    setCopiedSummary(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setCopiedSummary(false);
    }, 2000);
  };

  const handleDownloadImage = (b64: string, idx: number) => {
    const a = document.createElement("a");
    a.href = `data:image/jpeg;base64,${b64}`;
    a.download = `shushu_${session.skillId}_${idx + 1}.jpg`;
    a.click();
  };

  const handleClearPhotos = () => {
    setLocalImages([]);
    onUpdateSession({ ...session, imagesBase64: [] });
  };

  const copyTextToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
  };

  const openInterpretPreview = async (overridePrompt?: string, overrideIsEdited?: boolean) => {
    if (isBusy) return;
    const direct = overridePrompt?.trim();
    if (direct) {
      setAiPreviewModal({
        mode: "interpret",
        promptText: direct,
        isEdited: Boolean(overrideIsEdited),
      });
      return;
    }
    const edited = promptDraftRef.current?.editedPrompt?.trim();
    if (edited) {
      setAiPreviewModal({
        mode: "interpret",
        promptText: edited,
        isEdited: true,
      });
      return;
    }
    if (livePromptRef.current.text.trim()) {
      setAiPreviewModal({
        mode: "interpret",
        promptText: livePromptRef.current.text,
        isEdited: livePromptRef.current.isEdited,
      });
      return;
    }
    const draft = promptDraftRef.current;
    const prepared = await resolveBuiltinAiSendPayload({
      skillId: session.skillId,
      skillName: session.skillName,
      question: draft?.question?.trim() || session.question,
      contextJson: session.contextJson,
      tone,
      ruleMode: draft?.ruleMode ?? "matched",
      includeClassics: draft?.includeClassics,
      includeSkillQuotes: draft?.includeSkillQuotes,
      transitDate,
      transitScope: draft?.tScope ?? transitScope,
      stance: draft?.stance,
      expression: draft?.expression,
      depth: draft?.depth,
      citationMode: draft?.citationMode,
      selectedDirections: draft?.selectedDirections,
      selectedDomains: draft?.isAutoDomains === false ? draft?.selectedDomains : undefined,
      includeFiveYearTrend: draft?.includeFiveYearTrend,
      includeCoreAdvice: draft?.includeCoreAdvice,
      crossSystemMode: draft?.crossSystemMode,
      attachedItems,
      reportId: session.id,
      guideContext: session.guideContext,
    });
    if (!mountedRef.current || sessionIdRef.current !== session.id) return;
    setAiPreviewModal({
      mode: "interpret",
      promptText: prepared.previewText,
      isEdited: prepared.isEdited,
    });
  };

  const openFollowupPreview = async (overrideMsg?: string) => {
    const msg = (overrideMsg !== undefined ? overrideMsg : input).trim();
    if (!msg || isBusy) return;
    const targetSession = sessionLatestRef.current;
    const prepared = await resolveBuiltinFollowupPayload({
      reportId: targetSession.id,
      skillId: targetSession.skillId,
      contextJson: targetSession.contextJson,
      history: targetSession.history,
      message: msg,
      tone,
      originalQuestion: targetSession.question,
      readingSummary: targetSession.readingMarkdown,
      transitDate,
      transitScope,
      crossSystemMode: promptDraftRef.current?.crossSystemMode,
      attachedItems,
    });
    if (!mountedRef.current || sessionIdRef.current !== targetSession.id) return;
    setAiPreviewModal({
      mode: "followup",
      promptText: prepared.previewText,
      isEdited: false,
      rawFollowupMessage: msg,
    });
  };

  const handleOneClickAiInterpret = async (customEditedPrompt?: string) => {
    if (requestLockRef.current || interpreting || sending) return;
    const seq = ++aiReqSeqRef.current;
    const targetSession = sessionLatestRef.current;
    const targetTone = tone;
    const draft = promptDraftRef.current;
    const exactPrompt =
      customEditedPrompt?.trim() ||
      draft?.editedPrompt?.trim() ||
      livePromptRef.current.text.trim() ||
      undefined;

    requestLockRef.current = true;
    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    setErrState(null);
    setInterpreting(true);
    try {
      patchSettings({ preferredAiChannel: "builtin_key" });
      const channelInfo = getBuiltinAiChannelStatus();
      const prepared = await resolveBuiltinAiSendPayload({
        skillId: targetSession.skillId,
        skillName: targetSession.skillName,
        question: draft?.question?.trim() || targetSession.question,
        contextJson: targetSession.contextJson,
        tone: targetTone,
        ruleMode: draft?.ruleMode ?? "matched",
        includeClassics: draft?.includeClassics,
        includeSkillQuotes: draft?.includeSkillQuotes,
        transitDate,
        transitScope: draft?.tScope ?? transitScope,
        stance: draft?.stance,
        expression: draft?.expression,
        depth: draft?.depth,
        citationMode: draft?.citationMode,
        selectedDirections: draft?.selectedDirections,
        selectedDomains: draft?.isAutoDomains === false ? draft?.selectedDomains : undefined,
        includeFiveYearTrend: draft?.includeFiveYearTrend,
        includeCoreAdvice: draft?.includeCoreAdvice,
        crossSystemMode: draft?.crossSystemMode,
        attachedItems,
        reportId: targetSession.id,
        guideContext: targetSession.guideContext,
        customEditedPrompt: exactPrompt,
      });
      const md = await interpretChartOrCastDirect({
        skillId: targetSession.skillId,
        skillName: targetSession.skillName,
        question: draft?.question?.trim() || targetSession.question,
        contextJson: targetSession.contextJson,
        tone: targetTone,
        transitDate,
        transitScope: draft?.tScope ?? transitScope,
        customEditedPrompt: prepared.previewText,
        signal: controller.signal,
      });
      // V5-S4: 退出当前报告或已发起更新请求后，迟到响应严禁抢回界面或覆写状态
      if (!mountedRef.current || aiReqSeqRef.current !== seq || sessionIdRef.current !== targetSession.id) {
        return;
      }
      onUpdateSession({
        ...sessionLatestRef.current,
        tone: targetTone,
        analysisDate: transitDate,
        analysisScope: transitScope,
        readingMarkdown: md,
        aiInterpreted: true,
        lastAiPromptHash: computePromptFingerprint(prepared.previewText),
        lastAiModelLabel: channelInfo.channelLabel,
      });
    } catch (e) {
      if (mountedRef.current && aiReqSeqRef.current === seq && sessionIdRef.current === targetSession.id) {
        setErrState({
          source: "interpret",
          message: (e as Error).message || "AI 解读请求失败，请检查网络或 API 设置。",
          retryPrompt: exactPrompt,
        });
      }
    } finally {
      if (aiReqSeqRef.current === seq) {
        requestLockRef.current = false;
        aiAbortRef.current = null;
      }
      if (mountedRef.current && aiReqSeqRef.current === seq) {
        setInterpreting(false);
      }
    }
  };

  const handleSend = async (overrideMsg?: string) => {
    const isRetry = typeof overrideMsg === "string";
    const msg = (isRetry ? overrideMsg : input).trim();
    if (!msg || requestLockRef.current || sending || interpreting) return;
    const seq = ++aiReqSeqRef.current;
    const targetSession = sessionLatestRef.current;
    const targetTone = tone;
    requestLockRef.current = true;
    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    setErrState(null);
    setSending(true);
    setPendingFollowup(msg);
    const optimisticHistory: ChatMessage[] = [...targetSession.history, { role: "user", content: msg }];
    if (!isRetry) {
      setInput("");
    }
    try {
      patchSettings({ preferredAiChannel: "builtin_key" });
      const reply = await sendFollowupDirect({
        reportId: targetSession.id,
        skillId: targetSession.skillId,
        contextJson: targetSession.contextJson,
        history: targetSession.history,
        message: msg,
        tone: targetTone,
        originalQuestion: targetSession.question,
        readingSummary: targetSession.readingMarkdown,
        transitDate,
        transitScope,
        crossSystemMode: promptDraftRef.current?.crossSystemMode,
        attachedItems,
        signal: controller.signal,
      });
      if (!mountedRef.current || aiReqSeqRef.current !== seq || sessionIdRef.current !== targetSession.id) {
        return;
      }
      if (isRetry) {
        setInput((old) => (old.trim() === msg ? "" : old));
      }
      onUpdateSession({
        ...sessionLatestRef.current,
        history: [...optimisticHistory, { role: "assistant", content: reply }],
      });
    } catch (e) {
      if (mountedRef.current && aiReqSeqRef.current === seq && sessionIdRef.current === targetSession.id) {
        setErrState({
          source: "followup",
          message: (e as Error).message || "追问发送失败，请检查网络或 API 设置。",
          retryMessage: msg,
        });
        if (!isRetry) {
          // 仅当用户尚未输入新草稿时才回填原内容，避免覆盖用户新草稿
          setInput((current) => (current.trim().length > 0 ? current : msg));
        }
      }
    } finally {
      if (aiReqSeqRef.current === seq) {
        requestLockRef.current = false;
        aiAbortRef.current = null;
      }
      if (mountedRef.current && aiReqSeqRef.current === seq) {
        setPendingFollowup(null);
        setSending(false);
      }
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    // 防止中文/日文等输入法在候选词组合阶段按回车误发送
    if (e.nativeEvent.isComposing || isComposingRef.current || e.keyCode === 229) return;
    e.preventDefault();
    if (!isBusy && input.trim()) {
      void handleSend();
    }
  };

  const cycleTone = () => {
    const order: ToneMode[] = ["balanced", "brutal_honest", "academic_cited"];
    const next = order[(order.indexOf(tone) + 1) % order.length];
    setTone(next);
  };

  const toneLabel =
    tone === "brutal_honest" ? "挑短板模式" : tone === "academic_cited" ? "学术溯源" : "平衡客观";

  return (

    <div data-compact-report={!wideReport && session.skillId !== "mingyu" ? "" : undefined} data-desktop-report={desktop ? "" : undefined} className={"report-shell"+(full?" immersive":"")}>
      <header className="sticky top-0 z-20 flex items-center justify-between gap-2 bg-obsidian/95 backdrop-blur-md border-b border-line px-3.5 sm:px-4 pb-3 safe-top">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="返回上一页"
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-panel border border-line text-ink shrink-0 hover:border-gold/50 btn-press"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-cn-serif text-sm sm:text-base font-bold text-ink truncate tracking-wide">
              {session.skillName}
            </h1>
            {session.question !== session.skillName && <p className="text-xs text-inkMuted truncate mt-0.5">{session.question}</p>}
          </div>
        </div>
          <div className="flex items-center gap-1 shrink-0">
            {onToggleFavoriteReport && (
              <button
                type="button"
                data-testid="v5-s8-report-fav-btn"
                aria-label={isFavorited ? "取消收藏本报告" : "收藏本报告"}
                aria-pressed={isFavorited}
                onClick={() => onToggleFavoriteReport(session.id)}
                className={`w-10 h-10 flex items-center justify-center rounded-xl border btn-press shrink-0 ${
                  isFavorited
                    ? "bg-gold/15 border-gold text-gold"
                    : "bg-panel border-line text-inkMuted hover:text-gold"
                }`}
                title={isFavorited ? "取消收藏本报告" : "收藏本报告"}
              >
                <Bookmark className={`w-4 h-4 ${isFavorited ? "fill-current" : ""}`} />
              </button>
            )}
            {onSaveReview && onDeleteReview && onSaveReminder && onRevokeReminder && onCompleteReminder && (
              <button
                type="button"
                data-testid="v5-s8-report-review-btn"
                onClick={() => setShowReviewSheet(true)}
                className={`min-h-[40px] inline-flex items-center gap-1 px-2 py-2 rounded-xl border font-semibold text-[11px] btn-press shrink-0 ${
                  review || reminder?.state === "active"
                    ? "bg-gold/12 border-gold/45 text-gold"
                    : "bg-panel border-line text-ink hover:border-gold"
                }`}
                title="事件复盘与本地提醒"
              >
                <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                <span>复盘</span>
              </button>
            )}
            {onSwitchAppMode && hasGuidedOverview && (
              <button
                type="button"
                data-testid="report-mode-toggle"
                onClick={() => handleSwitchModeLossless(appMode === "guide" ? "pro" : "guide")}
                className="min-h-[40px] inline-flex items-center gap-1 px-2 py-2 rounded-xl bg-panel border border-gold/40 text-gold font-semibold text-[11px] shadow-sm hover:bg-gold/10 btn-press shrink-0"
              >
                <Compass className="w-3.5 h-3.5 shrink-0" />
                <span>{appMode === "guide" ? "专业" : "智能"}</span>
              </button>
            )}
            <button
              type="button"
              aria-label={copiedSummary ? "摘要已复制" : "复制报告摘要"}
              data-summary-action=""
              onClick={handleCopyCoreSummary}
              className="min-h-[40px] flex items-center justify-center gap-1 px-2 py-2 rounded-xl bg-panel border border-line text-ink font-semibold text-[11px] shadow-sm hover:border-gold btn-press shrink-0"
            >
              {copiedSummary ? (
                <Check className="w-3.5 h-3.5 text-[#2e7d47] shrink-0" />
              ) : (
                <ClipboardCheck className="w-3.5 h-3.5 text-gold shrink-0" />
              )}
              <span className="hidden min-[380px]:inline truncate">
                {copiedSummary ? "已复制" : "摘要"}
              </span>
            </button>
          </div>

      </header>
      {desktop && <aside className="desk-rail">
        <div className="desk-title"><Compass size={21} />术数口袋</div>
        {desktopLinks}
        <div className="desk-label">当前报告</div>
        <nav className="desk-links" aria-label="报告导航">
          {([ [0, Compass, "命盘"], [3, BookOpen, "古籍"], [2, Sparkles, "AI 解读"] ] as const).map(([id, Icon, label]) => (
            <button type="button" key={id} aria-current={centerPage === id ? "page" : undefined}
              onClick={() => switchPage(id)}><Icon size={17} />{label}</button>
          ))}
        </nav>
      </aside>}
      <nav hidden={desktop} className="report-tabs" role="tablist" aria-label="报告分栏">
        {(
          [
            { name: "命盘", badge: 0 },
            { name: "提示词", badge: 0 },
            { name: "AI 解读", badge: Math.floor(session.history.length / 2) },
            { name: "古籍", badge: liveCitations.fullBookExcerpts.length + liveCitations.classics.length },
          ] as const
        ).map((tab, i) => (
          <button key={tab.name} type="button" role="tab" aria-selected={page === i} onClick={() => switchPage(i)}>
            <span>{tab.name}</span>
            {tab.badge > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-gold/15 text-gold font-semibold leading-none">
                {tab.badge > 99 ? "99+" : tab.badge}
              </span>
            )}
          </button>
        ))}
        <i style={{ transform: `translateX(${page * 100}%)` }} />
      </nav>
      <div
        className="report-pages"
        data-dir={tabDir}
        onTouchStart={startSwipe}
        onTouchEnd={endSwipe}
        onTouchCancel={() => {
          swipe.current = null;
        }}
      >
      <section role="tabpanel" hidden={centerPage !== 0}>
        <div className="chart-tools">
          {desktop && isPilotGuidedView && (
            <button type="button" aria-pressed={showGuide} onClick={() => {
              setShowGuide(value => !value);
              viewport.current?.scrollTo(0, 0);
            }}>
              {showGuide ? "返回盘面" : "智能讲解"}
            </button>
          )}
          <button type="button" onClick={() => setFull(!full)}>
            {full ? "退出全屏" : "全屏"}
          </button>
          <button type="button" aria-label="缩小" disabled={scale <= 1} onClick={() => zoom(scale - 0.25)}>
            −
          </button>
          <button type="button" aria-label="还原比例" onClick={() => zoom(1)}>
            {Math.round(scale * 100)}%
          </button>
          <button type="button" aria-label="放大" disabled={scale >= 3} onClick={() => zoom(scale + 0.25)}>
            ＋
          </button>
          <button
            type="button"
            onClick={() =>
              setDetails({
                模块: session.skillName,
                问题: session.question,
                时间: new Date(session.createdAt).toLocaleString("zh-CN"),
                流运日期: transitDate,
              })
            }
          >
            详情
          </button>
        </div>
        <div
          className="report-scroll"
          ref={viewport}
          data-scale={scale}
          onScroll={(e) => {
            if (isPilotGuidedView) {
              guideScrollTopRef.current = e.currentTarget.scrollTop;
            } else {
              scrollTopsRef.current[0] = e.currentTarget.scrollTop;
            }
            persistSnapshot();
          }}
        >
        <div className="space-y-4" data-chart-first={wideReport && !showGuide ? "" : undefined} style={{ zoom: scale }}>
            {session.guideContext && (
              <section
                data-testid="v5-s4-guide-context-card"
                aria-label="本次智能问题与选术依据"
                className="rounded-2xl bg-panel border border-gold/35 p-3.5 space-y-1.5 text-xs shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-gold inline-flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {session.guideContext.source === "s3_primary"
                        ? "智能首选推荐 · 已贯通原问题"
                        : session.guideContext.source === "s3_alternative"
                        ? "智能备选改选 · 已贯通原问题"
                        : session.guideContext.source === "s5_smart_cross"
                        ? "智能合参推荐 · 分章独立推演"
                        : "探索手选 · 已贯通原问题"}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => switchPage(1)}
                    className="text-gold underline font-medium shrink-0"
                  >
                    去预览/复制提示词
                  </button>
                </div>
                <p className="text-ink leading-relaxed break-words">
                  已确认问题：「{session.guideContext.confirmedQuestion || session.question}」
                </p>
                {session.guideContext.recommendationReason && (
                  <p className="text-inkMuted leading-relaxed">
                    选术理由：{session.guideContext.recommendationReason}
                  </p>
                )}
                {session.guideContext.smartCrossPlanSummary &&
                  session.guideContext.smartCrossPlanSummary.roles.length > 0 && (
                    <div
                      data-testid="v5-s5-report-roles"
                      className="pt-1 flex flex-wrap gap-1.5"
                    >
                      {session.guideContext.smartCrossPlanSummary.roles.map((r, i) => (
                        <span
                          key={`${r.skillId}_${i}`}
                          className="text-[11px] px-2 py-0.5 rounded-lg bg-obsidian border border-line text-ink"
                        >
                          分章 {i + 1}：{r.chapterTitle}（{r.skillName}）
                        </span>
                      ))}
                    </div>
                  )}
                {session.guideContext.missingMaterials && session.guideContext.missingMaterials.length > 0 && (
                  <p className="text-[11px] text-gold/95 leading-relaxed">
                    资料提示：{session.guideContext.missingMaterials.join("；")}
                  </p>
                )}
              </section>
            )}
            {appMode === "guide" && crossSystemOverview && (
              <GuidedCrossSystemPanel
                desktop={wideReport}
                overview={crossSystemOverview}
                question={liveQuestion}
                aiInterpreted={Boolean(session.aiInterpreted)}
                attachedItems={attachedItems}
                attachedIdSet={attachedIdSet}
                onToggleFocusAttach={(focus) => toggleAttachedItem(focus.attachPayload)}
                onRemoveAttachedItem={removeAttachedItem}
                onInspectFocus={(sub, focus) => void handleInspectCrossFocus(sub, focus)}
                onInspectSubChartClassics={(sub) => void handleInspectCrossSubChartClassics(sub)}
                onSwitchToPro={() => handleSwitchModeLossless("pro")}
                onGoPromptTab={() => switchPage(1)}
                onGoAiTab={() => switchPage(2)}
                onOpenSmartFollowup={(tab) => setSmartFollowupModalTab(tab ?? "followup")}
              />
            )}
            {appMode === "guide" && pilotOverview && (
              <GuidedPilotPanel
                desktop={wideReport}
                overview={pilotOverview}
                question={liveQuestion}
                aiInterpreted={Boolean(session.aiInterpreted)}
                attachedItems={attachedItems}
                attachedIdSet={attachedIdSet}
                onToggleFocusAttach={(focus) => toggleAttachedItem(focus.attachPayload)}
                onRemoveAttachedItem={removeAttachedItem}
                onInspectFocus={(focus) => void handleInspectPilotFocus(focus)}
                onSwitchToPro={() => handleSwitchModeLossless("pro")}
                onGoPromptTab={() => switchPage(1)}
                onGoAiTab={() => switchPage(2)}
                onOpenSmartFollowup={(tab) => setSmartFollowupModalTab(tab ?? "followup")}
              />
            )}
            <div className="chart-stage space-y-4">
        {/* Global Daily Transit Bar (精细到流日 / 未来 7 日) */}
        <DailyTransitBar
          dateStr={transitDate}
          scope={transitScope}
          onChangeDate={(nextDate) => {
            manualTransitDateRef.current = true;
            setTransitDate(nextDate);
            onUpdateSession({ ...session, analysisDate: nextDate, analysisScope: transitScope });
          }}
          onChangeScope={(nextScope) => {
            setTransitScope(nextScope);
            onUpdateSession({ ...session, analysisDate: transitDate, analysisScope: nextScope });
          }}
        />

        {/* Vedic North / South Indian Chart */}
        {session.skillId.startsWith("vedic") && Boolean((session.contextJson as any)?.chart_a) && (
          <VedicChartView
            chart={(session.contextJson as any).chart_a}
            kpMapping={(session.contextJson as any).kp_mapping}
            instantAscendant={(session.contextJson as any).instant_ascendant}
            onLookup={handleLookupTerms}
          />
        )}

        {/* Qizheng Siyu Concentric Chart (果老星宗) */}
        {session.skillId === "qizheng-siyu" && Boolean((session.contextJson as any)?.eleven_bodies) && (
          <QizhengChartView data={session.contextJson} onLookup={handleLookupTerms} />
        )}

        {/* Western Astro Circular Chart (测测风格) */}
        {session.skillId === "western-astro" && Boolean((session.contextJson as any)?.natal_planets) && (
          <AstroChartView data={session.contextJson} transitDate={transitDate} onLookup={handleLookupTerms} />
        )}

        {/* Standalone Bazi Chart */}
        {session.skillId === "bazi" && Boolean((session.contextJson as any)?.bazi) && (
          <BaziChartView onPillar={setDetails}
            tstInfo={(session.contextJson as any).true_solar_time_info}
            bazi={(session.contextJson as any).bazi}
            transitDate={transitDate}
            onLookup={handleLookupTerms}
          />
        )}

        {/* Standalone Ziwei 4x4 Chart */}
        {session.skillId === "ziwei" && Boolean((session.contextJson as any)?.ziwei) && (
          <ZiweiChartView
            ziwei={(session.contextJson as any).ziwei}
            tstInfo={(session.contextJson as any).true_solar_time_info}
            onLookup={handleLookupTerms}
          />
        )}

        {/* Visual Professional Charts (Combined Legacy / Mingyu) */}
        {(session.skillId === "bazi-ziwei" || session.skillId === "mingyu") &&
          Boolean((session.contextJson as any)?.bazi) &&
          Boolean((session.contextJson as any)?.ziwei) && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setChartTab("bazi")}
                  className={`py-2 rounded-xl text-xs font-semibold border btn-press ${
                    chartTab === "bazi"
                      ? "bg-gold text-btnInk border-gold shadow-sm"
                      : "bg-panel text-inkMuted border-line"
                  }`}
                >
                  问真八字专业细盘
                </button>
                <button
                  onClick={() => setChartTab("ziwei")}
                  className={`py-2 rounded-xl text-xs font-semibold border btn-press ${
                    chartTab === "ziwei"
                      ? "bg-gold text-btnInk border-gold shadow-sm"
                      : "bg-panel text-inkMuted border-line"
                  }`}
                >
                  吉真紫微 4×4 方盘
                </button>
              </div>
              <div key={chartTab} className="animate-fade-up">
                {chartTab === "bazi" ? (
                  <BaziChartView onPillar={setDetails}
                    tstInfo={(session.contextJson as any).true_solar_time_info}
                    bazi={(session.contextJson as any).bazi}
                    transitDate={transitDate}
                    onLookup={handleLookupTerms}
                  />
                ) : (
                  <ZiweiChartView
                    ziwei={(session.contextJson as any).ziwei}
                    tstInfo={(session.contextJson as any).true_solar_time_info}
                    onLookup={handleLookupTerms}
                  />
                )}
              </div>
            </div>
          )}

        {session.skillId === "qimen-forecast" && Boolean((session.contextJson as any)?.palaces) && (
          <QimenGridView data={session.contextJson} onLookup={handleLookupTerms} />
        )}

        {session.skillId === "liuyao-divination" && Boolean((session.contextJson as any)?.yao_rows) && (
          <LiuyaoChartView data={session.contextJson} onLookup={handleLookupTerms} />
        )}

        {NEW_SYSTEM_IDS.has(session.skillId) && (
          <NewSystemChartView
            skillId={session.skillId}
            data={session.contextJson}
            onLookup={handleLookupTerms}
          />
        )}

        {/* V5-S5: Cross-system structured per-chapter real evidence cards (isolated per system) */}
        {session.skillId === "cross-system" &&
          Array.isArray((session.contextJson as any)?.evidence_cards) &&
          ((session.contextJson as any).evidence_cards as CrossSystemEvidenceCard[]).length > 0 && (
            <section
              data-testid="v5-s5-report-evidence-cards"
              aria-label="分体系合参盘面证据卡"
              className="space-y-2.5"
            >
              {((session.contextJson as any).evidence_cards as CrossSystemEvidenceCard[]).map((card, idx) => (
                <article
                  key={`${card.system_id}_${idx}`}
                  data-testid={`v5-s5-evidence-card-${card.system_id}`}
                  className="rounded-2xl bg-panel border border-line p-3.5 space-y-2 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[11px] font-semibold text-gold">
                        {card.chapter_title ? `分章 ${idx + 1} · ${card.chapter_title}` : `分盘 ${idx + 1}`}
                      </div>
                      <h3 className="font-cn-serif text-sm font-bold text-ink">{card.system_name}</h3>
                    </div>
                    <button
                      type="button"
                      data-testid={`v5-s5-card-classics-${card.system_id}`}
                      onClick={() => {
                        const cardTerms =
                          Array.isArray(card.chart_terms) && card.chart_terms.length > 0
                            ? card.chart_terms
                            : (card.summary_zh || "").match(/[\u4e00-\u9fff]{2,4}/g)?.slice(0, 8) || [];
                        void searchDualCitations(card.system_id, cardTerms, {
                          strict: true,
                          question: session.question,
                          contextJson: card.sub_context || { summary_zh: card.summary_zh || "" },
                        }).then((res) => {
                          if (!mountedRef.current || sessionIdRef.current !== session.id) return;
                          setCitationModal({
                            title: `${card.chapter_title ? `${card.chapter_title} · ` : ""}${card.system_name} · 本体系古籍出处`,
                            classics: res.classics,
                            skillQuotes: res.skillQuotes,
                            fullBookExcerpts: res.fullBookExcerpts,
                            projectRules: res.projectRules,
                            subCard: card,
                            subCardIndex: idx,
                          });
                        });
                      }}
                      className="min-h-[32px] px-2.5 py-1 rounded-xl bg-obsidian border border-gold/40 text-[11px] text-gold font-medium inline-flex items-center gap-1 btn-press shrink-0"
                    >
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>查本体系古籍</span>
                    </button>
                  </div>
                  {card.time_scale_label && (
                    <div className="text-[11px] text-inkMuted">
                      <strong className="text-ink">时间尺度：</strong>
                      {card.time_scale_label}
                    </div>
                  )}
                  {card.responsibility && (
                    <div className="text-xs text-ink leading-relaxed">
                      <strong className="text-gold">职责边界：</strong>
                      {card.responsibility}
                    </div>
                  )}
                  <pre className="whitespace-pre-wrap break-words text-[11px] text-inkMuted bg-obsidian rounded-xl border border-line/70 p-2.5 leading-relaxed font-sans max-h-48 overflow-y-auto">
                    {card.summary_zh}
                  </pre>
                </article>
              ))}
            </section>
          )}

        {/* V3: 本盘重点结构可点关键字（与本体系古籍直接联动） */}
        {chartFocuses.length > 0 && (
          <section
            aria-label="本盘重点结构与古籍联动"
            className="rounded-2xl bg-panel border border-gold/30 p-3.5 space-y-2.5 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-gold">
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>本盘重点结构 · 点选查本体系古籍</span>
              </div>
              <span className="text-[11px] text-inkMuted">按盘面结构动态排序</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {chartFocuses.map((focus) => (
                <button
                  key={focus.id}
                  type="button"
                  onClick={() => void handleOpenFocusClassic(focus)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-obsidian border border-line hover:border-gold text-xs text-ink btn-press"
                >
                  <span className="text-[10px] text-gold font-medium">{focus.category}</span>
                  <span className="font-medium">{focus.label}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {localImages.length > 0 && (
          <div className="space-y-3">
            {localImages.map((b64, idx) => (
              <div key={idx} className="rounded-2xl bg-panel border border-line overflow-hidden">
                <div
                  className="relative cursor-zoom-in"
                  data-testid={session.skillId === "tarot" && idx === 0 ? "tarot-spread-composite-wrap" : undefined}
                  onClick={() => setZoomImg(b64)}
                >
                  <img
                    src={`data:image/jpeg;base64,${b64}`}
                    alt={`结果图 ${idx + 1}`}
                    data-testid={session.skillId === "tarot" && idx === 0 ? "tarot-spread-composite-img" : undefined}
                    className="w-full h-auto block"
                  />
                  <div className="absolute bottom-2 right-2 flex items-center gap-1 rounded-lg bg-black/70 px-2.5 py-1 text-xs text-white">
                    <ZoomIn className="w-3.5 h-3.5 text-[#d4b483]" />
                    点击放大牌阵图
                  </div>
                </div>
                <div className="flex items-center justify-between px-3 py-2 border-t border-line text-xs">
                  <button onClick={() => handleDownloadImage(b64, idx)} className="flex items-center gap-1 text-gold hover:underline">
                    <Download className="w-3.5 h-3.5" />
                    保存图片
                  </button>
                  {session.isPrivatePhoto && (
                    <button onClick={handleClearPhotos} className="flex items-center gap-1 text-[#c83e37]">
                      <Trash2 className="w-3.5 h-3.5" />
                      阅后清除标注图
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Tarot interactive 3D flip cards + HD offline 768x1152 single-card zoom */}
        {session.skillId === "tarot" && Array.isArray((session.contextJson as any)?.cards) && (() => {
          const validCards = ((session.contextJson as any).cards as unknown[])
            .map((c, origIdx) => ({ c: c as any, origIdx }))
            .filter(({ c }) => {
              if (!c || typeof c !== "object" || Array.isArray(c)) return false;
              const nm =
                typeof c.name_zh === "string" && c.name_zh.trim()
                  ? c.name_zh.trim()
                  : typeof c.card === "string" && c.card.trim()
                  ? c.card.trim()
                  : typeof c.name === "string" && c.name.trim()
                  ? c.name.trim()
                  : "";
              return Boolean(nm);
            });
          if (validCards.length === 0) return null;
          const rawSeed = (session.contextJson as any)?.seed;
          const seedBadge =
            typeof rawSeed === "string" && rawSeed.trim()
              ? rawSeed.trim()
              : typeof rawSeed === "number" && Number.isFinite(rawSeed)
              ? String(rawSeed)
              : "";
          return (
          <div data-testid="tarot-cards-grid" className="rounded-2xl bg-panel border border-line p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-medium text-gold">
                单牌高清原图与 3D 翻面（轻点牌面翻转 · 点右上角放大高清单牌）
              </div>
              {seedBadge && (
                <span data-testid="tarot-seed-badge" className="text-[10px] font-mono text-inkMuted shrink-0">
                  #{seedBadge.slice(0, 6)}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {validCards.map(({ c, origIdx }) => {
                const flipped = Boolean(flippedCards[origIdx]);
                const cardName =
                  (typeof c.name_zh === "string" && c.name_zh.trim()) ||
                  (typeof c.card === "string" && c.card.trim()) ||
                  (typeof c.name === "string" && c.name.trim()) ||
                  "";
                const cardNameEn = typeof c.name_en === "string" && c.name_en.trim() ? c.name_en.trim() : undefined;
                const rawOri = typeof c.orientation === "string" ? c.orientation.trim() : "";
                const oriLabel: "" | "正位" | "逆位" =
                  rawOri === "正位" || rawOri === "逆位" ? rawOri : "";
                const posLabel = typeof c.position === "string" ? c.position.trim() : "";
                const imgSrc = resolveTarotCardImageUrl(c);
                const isReversed = c.rotation_degrees === 180 || oriLabel === "逆位";
                const openHdZoom = () => {
                  if (!imgSrc) return;
                  setTarotZoomScale(1);
                  setZoomTarotCard({
                    idx: origIdx,
                    nameZh: cardName,
                    nameEn: cardNameEn,
                    position: posLabel || undefined,
                    orientation: oriLabel,
                    isReversed,
                    imgSrc,
                  });
                };
                return (
                  <div
                    key={`${session.id}_${c.id || origIdx}_${origIdx}`}
                    data-testid={`tarot-card-slot-${origIdx}`}
                    className="tarot-3d-scene min-h-[272px] sm:min-h-[300px]"
                  >
                    <div
                      data-testid={`tarot-card-3d-${origIdx}`}
                      data-flipped={flipped ? "true" : "false"}
                      className={`relative w-full h-full tarot-3d-card ${flipped ? "is-flipped" : ""}`}
                    >
                      <div className="tarot-3d-face absolute inset-0 rounded-xl bg-obsidian border border-gold/40 p-2 flex flex-col justify-between text-left shadow-sm overflow-hidden">
                        <div className="flex items-center justify-between gap-1">
                          <div className="text-[10px] text-gold font-medium truncate">
                            {posLabel ? `${origIdx + 1}. ${posLabel}` : `#${origIdx + 1}`}
                          </div>
                          {imgSrc && (
                            <button
                              type="button"
                              data-testid={`tarot-card-zoom-${origIdx}`}
                              aria-label={`放大查看${cardName}高清原图`}
                              onClick={(e) => {
                                e.stopPropagation();
                                openHdZoom();
                              }}
                              className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 min-h-[26px] rounded-md bg-panel border border-gold/40 text-[10px] text-gold font-medium hover:bg-gold/15 btn-press"
                            >
                              <ZoomIn className="w-3 h-3 shrink-0" />
                              <span>高清</span>
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          data-testid={`tarot-card-flip-${origIdx}`}
                          aria-label={`翻转${cardName}`}
                          onClick={() => setFlippedCards((prev) => ({ ...prev, [origIdx]: !prev[origIdx] }))}
                          className="relative flex-1 my-1.5 w-full rounded-lg overflow-hidden bg-[#121420] border border-gold/25 flex items-center justify-center p-0.5 btn-press"
                        >
                          {imgSrc ? (
                            <img
                              src={imgSrc}
                              alt={`${cardName}${oriLabel ? `（${oriLabel}）` : ""}`}
                              data-testid={`tarot-card-img-${origIdx}`}
                              data-reversed={isReversed ? "true" : "false"}
                              decoding="async"
                              className={`max-w-full max-h-full aspect-[2/3] object-contain ${isReversed ? "rotate-180" : ""}`}
                            />
                          ) : (
                            <span className="text-xs font-bold text-gold">{cardName}</span>
                          )}
                        </button>
                        <div className="flex items-center justify-between gap-1 text-[11px]">
                          <span className="font-bold text-ink truncate">{cardName}</span>
                          {oriLabel && (
                            <span
                              data-testid={`tarot-card-ori-${origIdx}`}
                              className={`shrink-0 text-[10px] ${isReversed ? "text-[#c83e37]" : "text-gold"}`}
                            >
                              {oriLabel}
                            </span>
                          )}
                        </div>
                      </div>
                      <div
                        className="tarot-3d-face tarot-3d-back absolute inset-0 rounded-xl bg-gradient-to-br from-[#2a2342] via-[#1b1f36] to-[#121420] border border-[#d4b483] p-3 flex flex-col items-center justify-center text-center shadow-md cursor-pointer"
                        onClick={() => setFlippedCards((prev) => ({ ...prev, [origIdx]: false }))}
                      >
                        <span className="text-[#d4b483] text-lg">✦</span>
                        <span className="text-xs font-semibold text-[#ede9e0] mt-1.5">
                          {cardName}{oriLabel ? `（${oriLabel}）` : ""}
                        </span>
                        {posLabel && <span className="text-[10px] text-[#b4adc8] mt-1">{posLabel}</span>}
                        <div className="mt-3 flex flex-col gap-1.5 w-full">
                          <button
                            type="button"
                            data-testid={`tarot-card-cite-${origIdx}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleLookupTerms(`单牌典籍 · ${cardName}${oriLabel ? `（${oriLabel}）` : ""}`, [
                                cardName,
                                ...(oriLabel ? [oriLabel] : []),
                                "塔罗",
                              ]);
                            }}
                            className="w-full py-1.5 px-2 rounded-lg border border-[#d4b483]/50 bg-[#d4b483]/15 text-[10px] font-medium text-[#f5dfae] btn-press"
                          >
                            查《塔罗图钥》
                          </button>
                          {imgSrc && (
                            <button
                              type="button"
                              data-testid={`tarot-card-back-zoom-${origIdx}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                openHdZoom();
                              }}
                              className="w-full py-1.5 px-2 rounded-lg border border-white/20 bg-white/10 text-[10px] font-medium text-[#ede9e0] inline-flex items-center justify-center gap-1 btn-press"
                            >
                              <ZoomIn className="w-3 h-3" />
                              <span>查看高清大图</span>
                            </button>
                          )}
                          <button
                            type="button"
                            data-testid={`tarot-card-unflip-${origIdx}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setFlippedCards((prev) => ({ ...prev, [origIdx]: false }));
                            }}
                            className="w-full py-1 text-[10px] text-[#b4adc8] hover:text-white"
                          >
                            翻回正面
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          );
        })()}

        {session.features && session.features.length > 0 && (
          <div className="rounded-2xl bg-panel border border-line p-4 space-y-2">
            <div className="text-xs font-medium text-gold">部位特征定位明细</div>
            {session.features.map((f, i) => (
              <div key={i} className="text-xs bg-obsidian rounded-xl p-2.5 border border-line">
                <span className="font-semibold text-gold mr-2">
                  {i + 1}. {f.label}
                </span>
                <span className="text-inkMuted">{f.detail}</span>
              </div>
            ))}
          </div>
        )}


            </div>
          {quickChartFactors.length > 0 && (
            <div className="rounded-2xl bg-panel border border-line p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-gold">点选盘面重点加入提示词（已选 {attachedItems.length} 项）</span>
                {attachedItems.length > 0 && (
                  <button type="button" onClick={() => switchPage(1)} className="text-gold underline">
                    去提示词查看
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {quickChartFactors.map((f) => {
                  const active = attachedIdSet.has(f.id);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => toggleAttachedItem(f)}
                      className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs border btn-press ${
                        active
                          ? "border-gold bg-gold/15 text-gold font-semibold"
                          : "border-line bg-obsidian text-inkMuted hover:text-ink"
                      }`}
                    >
                      {active ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                      <span>{f.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {!session.aiInterpreted && (
            <article className="rounded-2xl bg-panel border border-line p-4 sm:p-5 markdown-body shadow-sm">
              <ReportMarkdown text={session.readingMarkdown} />
            </article>
          )}
          </div>
        </div>
        {!full && !desktop && (
          <div className="report-dock">
            {appMode === "guide" && hasGuidedOverview ? (
              <>
                <button
                  type="button"
                  data-testid="v5-s6c1-guide-copy-btn"
                  className="bg-gold text-btnInk"
                  onClick={() => void handleCopyGuideLivePrompt()}
                >
                  {copiedGuidePrompt ? "已复制提示词" : "一键复制给 AI"}
                </button>
                <button type="button" className="border border-line text-ink" onClick={() => switchPage(1)}>
                  编辑提示词
                </button>
              </>
            ) : (
              <>
                <button type="button" className="bg-gold text-btnInk" onClick={() => switchPage(1)}>
                  生成 AI 提示词
                </button>
                <button type="button" className="border border-line text-ink" onClick={() => switchPage(2)}>
                  AI 解读
                </button>
              </>
            )}
          </div>
        )}
      </section>
      <section
        role={desktop ? "region" : "tabpanel"}
        aria-label={desktop ? "提示词工作区" : undefined}
        hidden={!desktop && page !== 1}
        className="prompt-pane"
        ref={pane1WrapRef}
        onScrollCapture={(e) => {
          const target = e.target as HTMLElement | null;
          if (target?.classList?.contains("report-scroll")) {
            scrollTopsRef.current[1] = target.scrollTop;
            persistSnapshot();
          }
        }}
      >
        <PromptExportSheet
          desktop={desktop}
          editRequest={editRequest}
          key={session.id}
          reportId={session.id}
          skillId={session.skillId}
          skillName={session.skillName}
          defaultQuestion={session.question}
          defaultTone={tone}
          contextJson={session.contextJson}
          transitDate={transitDate}
          transitScope={transitScope}
          initialState={promptDraftRef.current}
          guideContext={session.guideContext}
          externalEditedSync={externalEditedSync}
          onStateChange={(st) => {
            promptDraftRef.current = st;
            if (st.question !== liveQuestion) setLiveQuestion(st.question);
            persistSnapshot({ promptDraft: st });
            schedulePersistWorkspace(st, attachedItems);
          }}
          onActivePromptChange={(prompt, isEdited) => {
            livePromptRef.current = { text: prompt, isEdited };
          }}
          attachedItems={attachedItems}
          onRemoveAttachedItem={removeAttachedItem}
          onSendPromptToAi={(edited, isEdited) => {
            void openInterpretPreview(edited, isEdited);
          }}
        />
      </section>
      <section role="tabpanel" hidden={page !== 2}>
        <div
          className="report-scroll space-y-4"
          ref={pane2ScrollRef}
          onScroll={(e) => {
            scrollTopsRef.current[2] = e.currentTarget.scrollTop;
            persistSnapshot();
          }}
        >
          {(() => {
            const ch = getBuiltinAiChannelStatus();
            return (
              <div
                data-testid="v5-s4-ai-channel-bar"
                className="rounded-2xl bg-panel border border-line p-3 space-y-1.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    data-testid="v5-s4-ai-status-badge"
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                      session.aiInterpreted
                        ? "bg-[#2e7d47]/15 text-[#2e7d47] border-[#2e7d47]/30"
                        : "bg-gold/12 text-gold border-gold/30"
                    }`}
                  >
                    {session.aiInterpreted ? "已由内置 AI 解读" : "已生成提示词 · 未调用内置 AI"}
                  </span>
                  {session.lastAiPromptHash && (
                    <span className="text-[11px] text-inkMuted">
                      发送稿指纹 #{session.lastAiPromptHash.slice(0, 8)}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-inkMuted leading-relaxed">
                  内置通道：{ch.channelLabel}（发送前可预览完整提示词，禁止自动付费请求）
                </div>
              </div>
            );
          })()}

          <button
            type="button"
            data-testid="v5-s4-ai-interpret-btn"
            onClick={() => void openInterpretPreview()}
            disabled={isBusy}
            className="w-full min-h-[48px] flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl bg-gold text-btnInk font-semibold text-base disabled:opacity-60 shadow-sm btn-press"
          >
            {interpreting ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Sparkles className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate">
              {interpreting
                ? "解读中..."
                : sending
                ? "追问中..."
                : session.aiInterpreted
                ? "预览并重新生成 AI 解读"
                : "预览并调用内置 AI 解读"}
            </span>
          </button>
        {interpreting && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl bg-panel border border-gold/40 p-4 space-y-3 shadow-sm animate-fade-up"
          >
            <div className="flex items-center gap-2.5 text-xs font-semibold text-gold">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>正在结合本盘数据与古籍出处生成 AI 深度解读，请稍候…</span>
            </div>
            <div className="space-y-2">
              <div className="h-3 rounded-full bg-panelLight animate-pulse w-3/4" />
              <div className="h-3 rounded-full bg-panelLight animate-pulse w-full" />
              <div className="h-3 rounded-full bg-panelLight animate-pulse w-5/6" />
            </div>
          </div>
        )}

        {session.aiInterpreted ? (
          <article className="rounded-2xl bg-panel border border-line p-4 sm:p-5 markdown-body text-sm shadow-sm">
            <ReportMarkdown text={session.readingMarkdown} />
          </article>
        ) : (
          <div className="rounded-2xl bg-panel border border-line p-4 sm:p-5 space-y-3 shadow-sm">
            <div className="font-cn-serif font-bold text-base text-ink">尚未生成内置 AI 解读</div>
            <p className="text-sm text-inkMuted leading-relaxed">
              推荐先切到「提示词」一键复制本盘完整结构化提示词，粘贴到任意外部大模型免费精读；若已在设置中填写 API Key，也可直接点击上方按钮调用内置 AI 解读与多轮追问。
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => switchPage(1)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gold/15 border border-gold/40 text-gold text-xs font-semibold btn-press"
              >
                <Copy className="w-3.5 h-3.5" />
                前往复制提示词
              </button>
              <button
                type="button"
                onClick={() => switchPage(3)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-panelLight border border-line text-ink text-xs font-medium btn-press"
              >
                <BookOpen className="w-3.5 h-3.5 text-gold" />
                先看本盘古籍出处
              </button>
              {onOpenAiSettings && (
                <button
                  type="button"
                  data-testid="v5-s4-ai-tab-open-settings"
                  onClick={onOpenAiSettings}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-panelLight border border-line text-ink text-xs font-medium btn-press"
                >
                  <KeyRound className="w-3.5 h-3.5 text-gold" />
                  配置个人 API Key
                </button>
              )}
            </div>
          </div>
        )}
        {/* Clickable [古籍: ...] & [知识库: ...] Citation Pills */}
        {extractedCitations.length > 0 && (
          <div className="rounded-2xl bg-panel border border-line p-3.5 space-y-2">
            <div className="text-xs font-medium text-gold flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              本文引用出处（点击核对古籍原典与知识库原话）
            </div>
            <div className="flex flex-wrap gap-1.5">
              {extractedCitations.map((item) => (
                <button
                  key={`${item.kind}:${item.label}`}
                  type="button"
                  onClick={() => handleLookupCitationTag(item.kind, item.label)}
                  className={`px-2.5 py-1 rounded-full border text-[11px] transition ${
                    item.kind === "古籍"
                      ? "bg-[#b85a3a]/10 border-[#b85a3a]/40 text-[#b85a3a]"
                      : "bg-panelLight border-line text-ink hover:border-gold"
                  }`}
                >
                  {item.kind}：{item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {(session.history.length > 0 || pendingFollowup) && (
          <div className="space-y-3 pt-2">
            <div className="text-xs text-inkMuted text-center font-cn-serif tracking-wider">
              — 基于原盘的多轮追问 —
            </div>
            {session.history.map((m, i) => (
              <div
                key={i}
                className={`rounded-2xl p-3.5 sm:p-4 text-sm ${
                  m.role === "user"
                    ? "bg-gold/14 border border-gold/35 text-ink ml-6 sm:ml-8"
                    : "bg-panel border border-line markdown-body mr-2 sm:mr-4 shadow-sm"
                }`}
              >
                {m.role === "user" ? m.content : <ReportMarkdown text={m.content} />}
              </div>
            ))}
            {pendingFollowup && (
              <>
                <div className="rounded-2xl p-3.5 sm:p-4 text-sm bg-gold/14 border border-gold/35 text-ink ml-6 sm:ml-8 opacity-90">
                  {pendingFollowup}
                </div>
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-2xl p-3.5 sm:p-4 bg-panel border border-gold/35 mr-2 sm:mr-4 space-y-2.5 shadow-sm animate-fade-up"
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-gold">
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>正在基于原盘推演回复…</span>
                  </div>
                  <div className="space-y-1.5">
                    <div className="h-2.5 rounded-full bg-panelLight animate-pulse w-4/5" />
                    <div className="h-2.5 rounded-full bg-panelLight animate-pulse w-2/3" />
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {errState && (
          <div
            role="alert"
            className="rounded-2xl border p-3.5 space-y-2.5 alert-danger animate-fade-up"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0 space-y-1">
                <div className="text-xs font-semibold">
                  {errState.source === "interpret" ? "AI 深度解读失败" : "追问发送失败"}
                </div>
                <div className="text-xs leading-relaxed break-words opacity-95">{errState.message}</div>
              </div>
              <button
                type="button"
                onClick={() => setErrState(null)}
                aria-label="关闭错误提示"
                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-black/10 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setErrState(null)}
                className="min-h-[36px] px-3 rounded-xl bg-panel border border-line text-xs text-ink font-medium btn-press"
              >
                知道了
              </button>
              <button
                type="button"
                data-testid="v5-s4-ai-retry-btn"
                disabled={isBusy}
                onClick={() => {
                  if (errState.source === "interpret") {
                    void handleOneClickAiInterpret(errState.retryPrompt);
                  } else if (errState.retryMessage) {
                    void handleSend(errState.retryMessage);
                  }
                }}
                className="min-h-[36px] flex items-center gap-1.5 px-3 rounded-xl bg-gold text-btnInk text-xs font-semibold disabled:opacity-60 btn-press"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {errState.source === "interpret" ? "重新解读" : "重试上一条"}
              </button>
            </div>
          </div>
        )}
        </div>
      <div className="shrink-0 bg-obsidian/95 backdrop-blur-md border-t border-line px-3.5 sm:px-4 pt-2.5 safe-bottom">
        <div className="max-w-2xl mx-auto space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] text-inkMuted">
            <span className="truncate">
              {interpreting
                ? "AI 深度解读进行中，完成后可继续追问"
                : sending
                ? "正在发送追问并等待回复…"
                : "针对本盘面继续追问（手机直连 API，不重排）"}
            </span>
            <button
              type="button"
              onClick={cycleTone}
              disabled={isBusy}
              className="min-h-[28px] px-2.5 py-0.5 rounded-full bg-panel border border-gold/35 text-gold font-medium shrink-0 disabled:opacity-50 btn-press"
            >
              风格：{toneLabel}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onCompositionStart={() => {
                isComposingRef.current = true;
              }}
              onCompositionEnd={() => {
                isComposingRef.current = false;
              }}
              onKeyDown={handleInputKeyDown}
              placeholder={
                interpreting
                  ? "解读完成后可发送追问，当前可先输入草稿…"
                  : "输入追问，例如：今年下半年适合跳槽吗？"
              }
              className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-panel border border-line px-3.5 py-2.5 text-sm text-ink outline-none focus:border-gold"
            />
            <button
              type="button"
              data-testid="v5-s4-followup-preview-btn"
              onClick={() => void openFollowupPreview()}
              disabled={isBusy || !input.trim()}
              aria-label="发送前预览追问"
              title="发送前预览追问内容"
              className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-panel border border-line text-gold font-medium flex items-center justify-center disabled:opacity-45 shrink-0 btn-press"
            >
              <Eye className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleSend()}
              disabled={isBusy || !input.trim()}
              aria-label="发送追问"
              className="min-w-[48px] min-h-[44px] px-4 rounded-xl bg-gold text-btnInk font-medium flex items-center justify-center disabled:opacity-45 shrink-0 btn-press"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      </section>
      <section role="tabpanel" hidden={page !== 3}>
        <div
          className="report-scroll space-y-4"
          ref={pane3ScrollRef}
          onScroll={(e) => {
            scrollTopsRef.current[3] = e.currentTarget.scrollTop;
            persistSnapshot();
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-cn-serif font-bold text-lg text-ink">本盘典籍</h2>
            <span className="text-xs text-inkMuted">离线检索 · 精准溯源</span>
          </div>

          {liveCitations.fullBookExcerpts.length > 0 || liveCitations.classics.length > 0 ? (
            <div className="rounded-2xl bg-panel border border-gold/30 p-3.5 sm:p-4 space-y-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-gold flex items-center gap-1.5 min-w-0">
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span className="truncate">本盘实时匹配典籍（已按完整度与原文/整理词条分层）</span>
                </span>
                <button
                  type="button"
                  onClick={handleOpenChartKnowledge}
                  className="text-xs text-gold font-semibold underline shrink-0 min-h-[32px] px-1"
                >
                  全部 ({liveCitations.fullBookExcerpts.length + liveCitations.classics.length})
                </button>
              </div>

              {liveCitations.fullBookExcerpts.slice(0, 4).map((ex) => {
                const prov = getFullBookProvenanceInfo(ex);
                return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={handleOpenChartKnowledge}
                  className="w-full text-left rounded-xl bg-obsidian border border-line hover:border-gold/50 p-3 space-y-1.5 btn-press"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-gold truncate">
                      《{ex.bookTitle}》· {ex.chapterTitle}
                    </span>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] ${
                        prov.tierKey === "verified_complete"
                          ? "bg-gold/15 text-gold"
                          : prov.tierKey === "unverified_edition"
                          ? "bg-[#b85a3a]/15 text-[#b85a3a]"
                          : "bg-[#c9921a]/15 text-[#c9921a]"
                      }`}
                    >
                      {prov.shortBadge} · #{ex.matchedTerm}
                    </span>
                  </div>
                  {ex.matchReason && (
                    <div className="text-[11px] text-inkMuted truncate">匹配说明：{ex.matchReason}</div>
                  )}
                  <p className="text-sm text-ink/90 classic-prose line-clamp-3 leading-relaxed">「{ex.excerpt}」</p>
                </button>
                );
              })}

              {liveCitations.classics.slice(0, 4).map((cl) => {
                const isCompiled = cl.provenance_tier === "compiled_reference_digest";
                return (
                  <button
                    key={cl.id}
                    type="button"
                    onClick={handleOpenChartKnowledge}
                    className="w-full text-left rounded-xl bg-obsidian border border-line hover:border-gold/50 p-3 space-y-1.5 btn-press"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-gold truncate">
                        {isCompiled ? `${cl.book} · ${cl.chapter}` : `《${cl.book}》· ${cl.chapter}`}
                      </span>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-medium ${
                          isCompiled ? "bg-panelLight text-inkMuted" : "bg-gold/15 text-gold"
                        }`}
                      >
                        {isCompiled ? "体系整理词条·非原文" : "原典精解"}
                      </span>
                    </div>
                    <p className="text-sm text-ink/90 classic-prose line-clamp-3 leading-relaxed">
                      {isCompiled ? cl.original_text : `「${cl.original_text}」`}
                    </p>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl bg-panel border border-line p-4 space-y-2 text-sm text-inkMuted">
              <div className="font-medium text-ink">暂未自动命中特定卷章</div>
              <p className="text-xs leading-relaxed">
                当前盘面暂未检索到直接对应的公版古籍原典出处；已按严格隔离原则不硬配其他体系典籍，亦不编造引文。
              </p>
            </div>
          )}

          {liveCitations.projectRules.length > 0 && (
            <div
              data-testid="report-project-rules-card"
              className="rounded-2xl bg-panel border border-line p-3.5 sm:p-4 space-y-2.5 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded bg-panelLight text-ink text-[11px] font-semibold">
                  项目整理规则 · 非古籍原典
                </span>
                <span className="text-[11px] text-inkMuted">不作为古籍引文引用</span>
              </div>
              {liveCitations.projectRules.map((rule) => (
                <div key={rule.id} className="rounded-xl bg-obsidian border border-line p-3 space-y-1.5 text-xs">
                  <div className="font-semibold text-ink">
                    {rule.dimension ? `[${rule.dimension}] ` : ""}
                    {rule.title}
                  </div>
                  {rule.matched_reason && (
                    <div className="text-[11px] text-gold/95 leading-relaxed">命中依据：{rule.matched_reason}</div>
                  )}
                  <p className="text-inkMuted leading-relaxed">{rule.summary}</p>
                  <ul className="list-disc pl-4 space-y-1 text-[11px] text-inkMuted leading-relaxed">
                    {rule.rule_points.map((pt, idx) => (
                      <li key={idx}>{pt}</li>
                    ))}
                  </ul>
                  <div className="text-[10px] text-gold/90">{rule.disclaimer}</div>
                </div>
              ))}
            </div>
          )}

          {/* Offline Knowledge Base Lookup Entry */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleOpenChartKnowledge}
              className="w-full min-h-[46px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-panelLight/80 border border-line text-sm font-medium text-ink hover:border-gold/50 btn-press"
            >
              <BookOpen className="w-4 h-4 text-gold shrink-0" />
              <span>查阅本盘命中出处与原文</span>
            </button>
            {onOpenClassicsReader && (
              <button
                type="button"
                onClick={() => onOpenClassicsReader(addAttachedItem)}
                className="w-full min-h-[46px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-gold/15 border border-gold/40 text-sm font-semibold text-gold btn-press"
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>进入全本古籍选原文</span>
              </button>
            )}
          </div>
        </div>
      </section>
      </div>
      {details && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] animate-backdrop-in"
          onClick={() => setDetails(null)}
        >
          <div
            className="bg-panel w-full max-w-lg max-h-[82dvh] overflow-auto rounded-t-3xl p-4 sm:p-5 safe-bottom-sheet animate-sheet-up border-t border-line"
            onClick={(e) => e.stopPropagation()}
          >
            <SheetGrip close={() => setDetails(null)} />
            <div className="flex items-center justify-between gap-2 pb-2">
              <h2 className="font-cn-serif font-bold text-lg text-ink truncate">{session.skillName}</h2>
              <button
                type="button"
                aria-label="关闭详情"
                onClick={() => setDetails(null)}
                className="w-10 h-10 flex items-center justify-center rounded-xl bg-panelLight border border-line text-inkMuted hover:text-ink shrink-0 btn-press"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <dl className="my-2">
              {Object.entries(details).map(([key, value]) => {
                const factorId = `detail_${session.skillId}_${key}_${value}`;
                const added = attachedIdSet.has(factorId);
                return (
                  <div key={key} className="flex items-center justify-between gap-2 border-t border-line py-3 text-sm">
                    <div className="flex gap-3 min-w-0">
                      <dt className="w-20 shrink-0 text-inkMuted">{key}</dt>
                      <dd className="font-medium text-ink break-all">{value || "—"}</dd>
                    </div>
                    {value && (
                      <button
                        type="button"
                        onClick={() =>
                          toggleAttachedItem({
                            id: factorId,
                            kind: "chart_factor",
                            label: `${key}·${value.slice(0, 14)}`,
                            detail: `${key}：${value}`,
                            moduleId: session.skillId,
                          })
                        }
                        className={`min-h-[32px] px-2 rounded-lg text-[11px] border shrink-0 btn-press ${
                          added ? "border-gold bg-gold/15 text-gold font-semibold" : "border-line bg-obsidian text-inkMuted"
                        }`}
                      >
                        {added ? "已加入" : "+提示词"}
                      </button>
                    )}
                  </div>
                );
              })}
            </dl>
            <div className="rounded-2xl bg-obsidian/60 border border-line overflow-hidden mt-3">
              <button
                type="button"
                onClick={() => setShowRaw(!showRaw)}
                className="w-full min-h-[44px] flex items-center justify-between px-4 py-3 text-xs text-inkMuted hover:text-ink"
              >
                <span>查看底层确定性排盘 / 起卦原始数据（已锁定，追问不重排）</span>
                {showRaw ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
              </button>
              {showRaw && (
                <pre className="p-3 pt-0 text-[11px] font-mono text-inkMuted overflow-x-auto max-h-72">
                  {JSON.stringify(session.contextJson, null, 2)}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
      {citationModal && (
        <KnowledgeCitationSheet
          title={citationModal.title}
          classics={citationModal.classics}
          skillQuotes={citationModal.skillQuotes}
          fullBookExcerpts={citationModal.fullBookExcerpts}
          projectRules={citationModal.projectRules}
          initialTab={citationModal.initialTab}
          matchReason={citationModal.matchReason}
          structuralInterpretation={citationModal.structuralInterpretation}
          vernacularSummary={citationModal.vernacularSummary}
          actualBasis={citationModal.actualBasis}
          glossaryTerms={citationModal.glossaryTerms}
          noMatchNotice={citationModal.noMatchNotice}
          jumpTarget={citationModal.jumpTarget}
          onJumpToReader={
            onOpenClassicsReader
              ? (target) => {
                  setCitationModal(null);
                  onOpenClassicsReader(addAttachedItem, target);
                }
              : undefined
          }
          onClose={() => setCitationModal(null)}
          onAttachToPrompt={(item) =>
            toggleAttachedItem(
              bindAttachedItemToScope(item, {
                reportId: session.id,
                subCard: citationModal.subCard,
                subCardIndex: citationModal.subCardIndex,
                systemId: citationModal.subCard?.system_id ?? session.skillId,
                systemName: citationModal.subCard?.system_name ?? session.skillName,
              })
            )
          }
          onRemoveAttachedItem={removeAttachedItem}
          attachedIds={attachedIdSet}
          resolveAttachId={
            citationModal.subCard
              ? (rawId) => {
                  const subId = getCrossSystemSubCardId(
                    citationModal.subCard!,
                    citationModal.subCardIndex ?? 0
                  );
                  const pKey = buildCrossSystemPersonScope(citationModal.subCard!).key;
                  return rawId.startsWith("cs_")
                    ? rawId
                    : `cs_item_${session.id}_${subId}_${pKey}_${rawId}`;
                }
              : undefined
          }
        />
      )}

      {aiPreviewModal && (
        <AiSendPreviewModal
          mode={aiPreviewModal.mode}
          skillName={session.skillName}
          initialPrompt={aiPreviewModal.promptText}
          isEdited={aiPreviewModal.isEdited}
          allowEdit={aiPreviewModal.mode === "interpret"}
          onConfirmSend={(finalPrompt) => {
            const modalMode = aiPreviewModal.mode;
            const rawFollowup = aiPreviewModal.rawFollowupMessage;
            setAiPreviewModal(null);
            if (modalMode === "interpret") {
              if (finalPrompt !== livePromptRef.current.text) {
                livePromptRef.current = { text: finalPrompt, isEdited: true };
                setExternalEditedSync((prev) => ({ seq: (prev?.seq ?? 0) + 1, text: finalPrompt }));
                if (promptDraftRef.current) {
                  promptDraftRef.current = {
                    ...promptDraftRef.current,
                    editedPrompt: finalPrompt,
                  };
                  persistSnapshot({ promptDraft: promptDraftRef.current });
                  schedulePersistWorkspace(promptDraftRef.current, attachedItems);
                }
              }
              switchPage(2);
              void handleOneClickAiInterpret(finalPrompt);
            } else if (rawFollowup) {
              void handleSend(rawFollowup);
            }
          }}
          onCopyInstead={async (text) => {
            await copyTextToClipboard(text);
            patchSettings({ preferredAiChannel: "external_copy" });
          }}
          onOpenAiSettings={onOpenAiSettings}
          onClose={() => setAiPreviewModal(null)}
        />
      )}

      {zoomTarotCard && (
        <div
          data-testid="tarot-hd-zoom-modal"
          data-no-swipe="true"
          role="dialog"
          aria-modal="true"
          aria-label="高清塔罗单牌预览"
          className="fixed inset-0 z-[80] bg-black/95 flex flex-col animate-backdrop-in"
          onClick={() => setZoomTarotCard(null)}
        >
          <div
            className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10 bg-[#12141e]/95 safe-top"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-[#f3ead8] truncate">
                  {zoomTarotCard.position ? `${zoomTarotCard.idx + 1}. ${zoomTarotCard.position} · ` : ""}
                  {zoomTarotCard.nameZh}
                </span>
                {zoomTarotCard.orientation && (
                  <span
                    data-testid="tarot-hd-zoom-orientation"
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      zoomTarotCard.isReversed
                        ? "bg-[#c83e37]/25 text-[#f7948e] border border-[#c83e37]/50"
                        : "bg-[#d4b483]/20 text-[#f0d59f] border border-[#d4b483]/40"
                    }`}
                  >
                    {zoomTarotCard.orientation}
                  </span>
                )}
              </div>
              {zoomTarotCard.nameEn && (
                <div className="text-[11px] text-[#9aa3ba] truncate">{zoomTarotCard.nameEn}</div>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="tarot-zoom-scale-btn"
                onClick={() => setTarotZoomScale((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))}
                className="min-h-[36px] px-2.5 rounded-xl bg-white/10 border border-white/15 text-xs text-[#f3ead8] font-medium btn-press"
              >
                {tarotZoomScale}x
              </button>
              <button
                type="button"
                data-testid="tarot-zoom-close"
                aria-label="关闭高清牌面预览"
                onClick={() => setZoomTarotCard(null)}
                className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/10 border border-white/15 text-[#f3ead8] btn-press"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 overflow-auto flex items-center justify-center p-4"
            onClick={() => setZoomTarotCard(null)}
          >
            <div
              className="flex items-center justify-center"
              onClick={(e) => e.stopPropagation()}
              style={{
                width: tarotZoomScale === 1 ? "min(88vw, 440px)" : `min(${Math.round(88 * tarotZoomScale)}vw, ${Math.round(440 * tarotZoomScale)}px)`,
              }}
            >
              <img
                data-testid="tarot-hd-zoom-img"
                src={zoomTarotCard.imgSrc}
                alt={`${zoomTarotCard.nameZh}${zoomTarotCard.orientation ? `（${zoomTarotCard.orientation}）` : ""}`}
                data-reversed={zoomTarotCard.isReversed ? "true" : "false"}
                className={`w-full h-auto aspect-[2/3] object-contain rounded-2xl border border-[#d4b483]/50 shadow-2xl bg-[#121420] ${
                  zoomTarotCard.isReversed ? "rotate-180" : ""
                }`}
              />
            </div>
          </div>

          <div
            className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-white/10 bg-[#12141e]/95 safe-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-[11px] text-[#9aa3ba]">
              {zoomTarotCard.isReversed
                ? "768×1152 高清原图 · 逆位（已按抽牌方向旋转 180°）"
                : zoomTarotCard.orientation === "正位"
                ? "768×1152 高清原图 · 正位（原比例 2:3 无拉伸）"
                : "768×1152 高清原图（原比例 2:3 无拉伸）"}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="tarot-zoom-open-cite"
                onClick={() => {
                  const target = zoomTarotCard;
                  setZoomTarotCard(null);
                  void handleLookupTerms(
                    `单牌典籍 · ${target.nameZh}${target.orientation ? `（${target.orientation}）` : ""}`,
                    [target.nameZh, ...(target.orientation ? [target.orientation] : []), "塔罗"]
                  );
                }}
                className="min-h-[36px] px-3 rounded-xl bg-[#d4b483]/20 border border-[#d4b483]/45 text-xs text-[#f0d59f] font-medium btn-press"
              >
                查《塔罗图钥》
              </button>
              <button
                type="button"
                onClick={() => setZoomTarotCard(null)}
                className="min-h-[36px] px-3 rounded-xl bg-white/10 border border-white/15 text-xs text-[#f3ead8] font-medium btn-press"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {showReviewSheet &&
        onSaveReview &&
        onDeleteReview &&
        onSaveReminder &&
        onRevokeReminder &&
        onCompleteReminder && (
          <ReportReviewSheet
            session={session}
            review={review}
            reminder={reminder}
            onSaveReview={onSaveReview}
            onDeleteReview={onDeleteReview}
            onSaveReminder={onSaveReminder}
            onRevokeReminder={onRevokeReminder}
            onCompleteReminder={onCompleteReminder}
            onClose={() => setShowReviewSheet(false)}
          />
        )}

      {smartFollowupModalTab && (
        <ExternalFollowupModal
          reportId={session.id}
          skillId={session.skillId}
          skillName={session.skillName}
          originalQuestion={liveQuestion || session.question}
          contextJson={session.contextJson}
          selectedDirections={promptDraftRef.current?.selectedDirections}
          transitDate={transitDate}
          crossSystemMode={
            session.skillId === "cross-system"
              ? promptDraftRef.current?.crossSystemMode ?? "independent_then_compare"
              : undefined
          }
          attachedItems={attachedItems}
          initialTab={smartFollowupModalTab}
          onSendFollowupToAi={(followupText) => {
            setInput(followupText);
            void openFollowupPreview(followupText);
          }}
          onClose={() => setSmartFollowupModalTab(null)}
        />
      )}

      {zoomImg && (
        <div
          data-testid="composite-zoom-modal"
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-2 overflow-auto"
          onClick={() => setZoomImg(null)}
        >
          <button
            type="button"
            aria-label="关闭放大预览"
            onClick={() => setZoomImg(null)}
            className="fixed top-4 right-4 p-2 rounded-full bg-panel text-ink"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={`data:image/jpeg;base64,${zoomImg}`}
            alt="放大预览"
            className="max-w-none w-full sm:w-auto sm:max-h-[92vh] rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};

