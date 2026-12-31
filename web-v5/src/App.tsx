import { useDesktopWeb } from "./utils/desktopWeb";
import { SheetGrip } from "./components/SheetGrip";
import React, { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Archive,
  BookOpen,
  Camera,
  ChevronRight,
  Compass,
  Flame,
  Globe,
  History,
  Home,
  KeyRound,
  Layers,
  Moon,
  Settings,
  Sparkles,
  Stars,
  Sun,
  Trash2,
  User,
  UserCircle2,
  X,
} from "lucide-react";
import { computeDailyTransitInfo } from "./components/DailyTransitBar";
import { GuideArchiveView } from "./components/v5/GuideArchiveView";
import { GuideExploreView } from "./components/v5/GuideExploreView";
import { GuideHomeView } from "./components/v5/GuideHomeView";
import { GuideMeView } from "./components/v5/GuideMeView";
import { GuideRecommendationView } from "./components/v5/GuideRecommendationView";
import { QuestionClarifierView } from "./components/v5/QuestionClarifierView";
import { ReportReviewSheet } from "./components/v5/ReportReviewSheet";
import {
  getArchiveOperationLabel,
  getDueReviewReminders,
  hasPendingArchiveRecoveryJournal,
  recoverArchiveFromTransactionJournal,
} from "./services/archivePrivacyService";
import { GUIDE_QUESTION_CATEGORIES } from "./registry/moduleMetadataV5";
import { SKILL_CATALOG, SKILL_CATEGORIES } from "./registry/skillRegistry";
import type { SettingsGroup } from "./screens/SettingsModal";
import {
  clearQuestionDraft,
  deleteHistoryItemSafe,
  deleteReportReviewSafe,
  loadActiveProfileId,
  loadAppMode,
  loadFavoriteReports,
  loadFavoriteSkills,
  loadHistory,
  loadProfiles,
  loadQuestionDraft,
  loadReportReviews,
  loadReviewReminders,
  loadSettings,
  markReviewReminderCompletedSafe,
  revokeReviewReminderSafe,
  saveActiveProfileId,
  saveAppMode,
  saveHistoryItem,
  saveProfiles,
  saveQuestionDraft,
  saveReportReview,
  saveReviewReminder,
  saveSettings,
  toggleFavoriteReport,
  toggleFavoriteSkill,
  type StorageWriteResult,
} from "./storage";
import type { ClassicJumpTarget } from "./services/chartClassicLinker";
import type {
  AppMode,
  AppSettings,
  BirthProfile,
  ClarifiedQuestionResult,
  ClarifierDraftProgress,
  GuideQuestionCategoryId,
  GuideTab,
  PromptAttachedItem,
  QuestionDraft,
  ReportGuideContext,
  ReportReviewRecord,
  ReportReviewStatus,
  ReportSession,
  ReviewReminderRecord,
  SkillMeta,
  SmartCrossSystemPlan,
  UserMaterialChecklist,
} from "./types";
import { initAndroidBackButton, useBackHandler } from "./utils/backHandler";
import {
  initWebHistoryRouter,
  navigateBackOrApply,
  pushAppRoute,
  type AppRouteSnapshot,
} from "./utils/webHistory";
import { getViewScrollY, saveViewScrollY } from "./utils/viewStateCache";
import { applyDocumentScript } from "./utils/i18nScript";
import { getDeviceToday, subscribeDeviceDateChange } from "./utils/dateTime";

const CastScreen = lazy(() => import("./screens/CastScreen").then((m) => ({ default: m.CastScreen })));
const ChartFormScreen = lazy(() => import("./screens/ChartFormScreen").then((m) => ({ default: m.ChartFormScreen })));
const ClassicsLibraryScreen = lazy(() =>
  import("./screens/ClassicsLibraryScreen").then((m) => ({ default: m.ClassicsLibraryScreen }))
);
const CrossSystemScreen = lazy(() =>
  import("./screens/CrossSystemScreen").then((m) => ({ default: m.CrossSystemScreen }))
);
const KanxiangScreen = lazy(() => import("./screens/KanxiangScreen").then((m) => ({ default: m.KanxiangScreen })));
const NewSystemsScreen = lazy(() =>
  import("./screens/NewSystemsScreen").then((m) => ({ default: m.NewSystemsScreen }))
);
const QiuqianScreen = lazy(() => import("./screens/QiuqianScreen").then((m) => ({ default: m.QiuqianScreen })));
const ReportChatScreen = lazy(() =>
  import("./screens/ReportChatScreen").then((m) => ({ default: m.ReportChatScreen }))
);
const SettingsModal = lazy(() => import("./screens/SettingsModal").then((m) => ({ default: m.SettingsModal })));
const TarotScreen = lazy(() => import("./screens/TarotScreen").then((m) => ({ default: m.TarotScreen })));
const VedicPrashnaScreen = lazy(() =>
  import("./screens/VedicPrashnaScreen").then((m) => ({ default: m.VedicPrashnaScreen }))
);

const LazyFallback: React.FC = () => (
  <div className="min-h-screen bg-obsidian text-inkMuted flex items-center justify-center text-xs">
    正在加载离线模块…
  </div>
);

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  chart: <Stars className="w-4 h-4" />,
  divination: <Compass className="w-4 h-4" />,
  eastern_new: <Flame className="w-4 h-4" />,
  rare_treasury: <Sparkles className="w-4 h-4" />,
  world_oracle: <Globe className="w-4 h-4" />,
  vedic: <Sparkles className="w-4 h-4" />,
  tarot: <Sparkles className="w-4 h-4" />,
  kanxiang: <Camera className="w-4 h-4" />,
};

const SKILL_GLYPHS: Record<string, { glyph: string; tint: string }> = {
  bazi: { glyph: "乾", tint: "from-[#b85a3a]/20 to-[#d4b483]/20 text-[#b85a3a] border-[#b85a3a]/30" },
  ziwei: { glyph: "紫", tint: "from-[#7a3e9d]/20 to-[#d4b483]/20 text-[#7a3e9d] border-[#7a3e9d]/30" },
  "bazi-ziwei": { glyph: "乾", tint: "from-[#b85a3a]/20 to-[#d4b483]/20 text-[#b85a3a] border-[#b85a3a]/30" },
  "western-astro": { glyph: "☉", tint: "from-[#2665a8]/20 to-[#7a3e9d]/20 text-[#2665a8] border-[#2665a8]/30" },
  "qizheng-siyu": { glyph: "宿", tint: "from-[#c9921a]/20 to-[#b85a3a]/20 text-[#c9921a] border-[#c9921a]/30" },
  mingyu: { glyph: "衍", tint: "from-[#2e7d47]/20 to-[#d4b483]/20 text-[#2e7d47] border-[#2e7d47]/30" },
  "liuyao-divination": { glyph: "䷀", tint: "from-[#c83e37]/20 to-[#c9921a]/20 text-[#c83e37] border-[#c83e37]/30" },
  "meihua-yishu": { glyph: "梅", tint: "from-[#b85a3a]/20 to-[#c83e37]/15 text-[#b85a3a] border-[#b85a3a]/30" },
  "qimen-forecast": { glyph: "遁", tint: "from-[#2665a8]/20 to-[#2e7d47]/20 text-[#2665a8] border-[#2665a8]/30" },
  "liuren-skill": { glyph: "壬", tint: "from-[#2665a8]/20 to-[#7a3e9d]/20 text-[#2665a8] border-[#2665a8]/30" },
  "xiaoliuren-divination": { glyph: "掌", tint: "from-[#2e7d47]/20 to-[#c9921a]/20 text-[#2e7d47] border-[#2e7d47]/30" },
  "taiyi-skill": { glyph: "乙", tint: "from-[#7a3e9d]/20 to-[#b85a3a]/20 text-[#7a3e9d] border-[#7a3e9d]/30" },
  "dayan-yijing": { glyph: "蓍", tint: "from-[#a67532]/20 to-[#d4b483]/20 text-[#a67532] border-[#a67532]/30" },
  "lianshan-yi": { glyph: "艮", tint: "from-[#2e7d47]/20 to-[#a67532]/20 text-[#2e7d47] border-[#2e7d47]/30" },
  tarot: { glyph: "✦", tint: "from-[#7a3e9d]/20 to-[#d4b483]/25 text-[#7a3e9d] border-[#7a3e9d]/30" },
  "tenpai-kanxiang": { glyph: "相", tint: "from-[#b85a3a]/20 to-[#a67532]/20 text-[#b85a3a] border-[#b85a3a]/30" },
  jinkoujue: { glyph: "金", tint: "from-[#c9921a]/20 to-[#b85a3a]/20 text-[#c9921a] border-[#c9921a]/30" },
  "xuankong-feixing": { glyph: "玄", tint: "from-[#2e7d47]/20 to-[#2665a8]/20 text-[#2e7d47] border-[#2e7d47]/30" },
  lingqijing: { glyph: "棋", tint: "from-[#b85a3a]/20 to-[#d4b483]/20 text-[#b85a3a] border-[#b85a3a]/30" },
  "heluo-lishu": { glyph: "洛", tint: "from-[#2665a8]/20 to-[#d4b483]/20 text-[#2665a8] border-[#2665a8]/30" },
  "xiuyao-hehun": { glyph: "宿", tint: "from-[#c83e37]/20 to-[#7a3e9d]/20 text-[#c83e37] border-[#c83e37]/30" },
  "zeri-huangli": { glyph: "吉", tint: "from-[#c9921a]/20 to-[#c83e37]/20 text-[#c9921a] border-[#c9921a]/30" },
  lenormand: { glyph: "♣", tint: "from-[#7a3e9d]/20 to-[#2665a8]/20 text-[#7a3e9d] border-[#7a3e9d]/30" },
  runes: { glyph: "ᚠ", tint: "from-[#2665a8]/20 to-[#a67532]/20 text-[#2665a8] border-[#2665a8]/30" },
  geomancy: { glyph: "⛨", tint: "from-[#a67532]/20 to-[#b85a3a]/20 text-[#a67532] border-[#a67532]/30" },
  numerology: { glyph: "⑨", tint: "from-[#2e7d47]/20 to-[#7a3e9d]/20 text-[#2e7d47] border-[#2e7d47]/30" },
  "mayan-tzolkin": { glyph: "☀", tint: "from-[#c9921a]/20 to-[#2e7d47]/20 text-[#c9921a] border-[#c9921a]/30" },
  "human-design": { glyph: "◈", tint: "from-[#7a3e9d]/20 to-[#b85a3a]/20 text-[#7a3e9d] border-[#7a3e9d]/30" },
  xiaochengtu: { glyph: "九", tint: "from-[#b85a3a]/20 to-[#c9921a]/20 text-[#b85a3a] border-[#b85a3a]/30" },
  "yapai-shenshu": { glyph: "牌", tint: "from-[#a67532]/20 to-[#b85a3a]/20 text-[#a67532] border-[#a67532]/30" },
  "huangji-jingshi": { glyph: "元", tint: "from-[#2665a8]/20 to-[#d4b483]/20 text-[#2665a8] border-[#2665a8]/30" },
  "huangji-guice": { glyph: "策", tint: "from-[#7a3e9d]/20 to-[#a67532]/20 text-[#7a3e9d] border-[#7a3e9d]/30" },
  yanqin: { glyph: "禽", tint: "from-[#2e7d47]/20 to-[#b85a3a]/20 text-[#2e7d47] border-[#2e7d47]/30" },
  cezi: { glyph: "字", tint: "from-[#c83e37]/20 to-[#d4b483]/20 text-[#c83e37] border-[#c83e37]/30" },
};

function getSkillBadge(skill: SkillMeta) {
  if (SKILL_GLYPHS[skill.id]) return SKILL_GLYPHS[skill.id];
  if (skill.category === "vedic") {
    return { glyph: "ॐ", tint: "from-[#7a3e9d]/20 to-[#c9921a]/20 text-[#7a3e9d] border-[#7a3e9d]/30" };
  }
  return { glyph: "易", tint: "from-[#b85a3a]/20 to-[#d4b483]/20 text-[#b85a3a] border-[#b85a3a]/30" };
}

const GUIDE_TABS: ReadonlyArray<{ id: GuideTab; label: string; icon: React.ReactNode }> = [
  { id: "home", label: "首页", icon: <Home className="w-4 h-4" /> },
  { id: "explore", label: "探索", icon: <Compass className="w-4 h-4" /> },
  { id: "archive", label: "档案", icon: <Archive className="w-4 h-4" /> },
  { id: "me", label: "我的", icon: <UserCircle2 className="w-4 h-4" /> },
];

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [profiles, setProfiles] = useState<BirthProfile[]>(() => loadProfiles());
  const [activeProfileId, setActiveProfileId] = useState<string>(() =>
    loadActiveProfileId(loadProfiles())
  );
  const [history, setHistory] = useState<ReportSession[]>(() => loadHistory());

  // V5 S1 state: Guide vs Pro mode (persisted), 4-tab navigation, question draft, favorite skills
  const [appMode, setAppMode] = useState<AppMode>(() => loadAppMode());
  const [guideTab, setGuideTab] = useState<GuideTab>("home");
  const [draft, setDraft] = useState<QuestionDraft>(() => loadQuestionDraft());
  const [favoriteSkills, setFavoriteSkills] = useState<string[]>(() => loadFavoriteSkills());
  const [favoriteReports, setFavoriteReports] = useState<string[]>(() => loadFavoriteReports());
  const [reportReviews, setReportReviews] = useState<ReportReviewRecord[]>(() => loadReportReviews());
  const [reviewReminders, setReviewReminders] = useState<ReviewReminderRecord[]>(() =>
    loadReviewReminders()
  );
  const [reviewSheetReport, setReviewSheetReport] = useState<ReportSession | null>(null);
  useBackHandler(Boolean(reviewSheetReport), () => setReviewSheetReport(null));
  const [skillLaunchQuestion, setSkillLaunchQuestion] = useState<string>("");
  const [skillGuideContext, setSkillGuideContext] = useState<ReportGuideContext | undefined>(undefined);
  const [smartCrossPlan, setSmartCrossPlan] = useState<SmartCrossSystemPlan | null>(null);
  const [showClarifier, setShowClarifier] = useState(false);
  const [clarifyStep, setClarifyStep] = useState(0);
  const [showRecommendation, setShowRecommendation] = useState(false);

  const [activeTab, setActiveTab] = useState<string>("chart");
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [selectedSkill, setSelectedSkill] = useState<SkillMeta | null>(null);
  const [showQiuqian, setShowQiuqian] = useState(false);
  const [showCrossSystem, setShowCrossSystem] = useState(false);
  const [showClassicsLibrary, setShowClassicsLibrary] = useState(false);
  const [reportClassicsAttach, setReportClassicsAttach] = useState<{
    onAttach: (item: PromptAttachedItem) => void;
    jumpTarget?: ClassicJumpTarget;
  } | null>(null);
  const [activeReport, setActiveReport] = useState<ReportSession | null>(null);
  const [modalTab, setModalTab] = useState<"settings" | "profiles" | null>(null);
  const [modalInitialGroup, setModalInitialGroup] = useState<SettingsGroup | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [storageNotice, setStorageNotice] = useState<string>("");
  const deletedReportIdsRef = useRef<Set<string>>(new Set());
  const sessionCacheRef = useRef<Map<string, ReportSession>>(new Map());
  const historyRef = useRef<ReportSession[]>(history);
  historyRef.current = history;

  // Keep in-memory cache of loaded history sessions for instant Back/Forward restoration without re-casting
  useEffect(() => {
    for (const item of history) {
      if (!sessionCacheRef.current.has(item.id)) {
        sessionCacheRef.current.set(item.id, item);
      }
    }
  }, [history]);

  // Preload ReportChatScreen chunk as soon as user enters any cast/chart/cross workbench so going offline before casting never fails lazy chunk load
  useEffect(() => {
    if (showCrossSystem || selectedSkill) {
      void import("./screens/ReportChatScreen");
    }
  }, [showCrossSystem, selectedSkill]);

  const buildRouteSnapshot = (overrides: Partial<AppRouteSnapshot> = {}): AppRouteSnapshot => ({
    appMode,
    guideTab,
    proActiveTab: activeTab,
    showClarifier,
    clarifyStep,
    showRecommendation,
    selectedSkillId: selectedSkill?.id ?? null,
    skillLaunchQuestion,
    showQiuqian,
    showCrossSystem,
    showClassicsLibrary,
    activeReportId: activeReport?.id ?? null,
    modalTab,
    modalInitialGroup,
    showHistory,
    ...overrides,
  });

  const routeStateRef = useRef<AppRouteSnapshot>(buildRouteSnapshot());
  routeStateRef.current = buildRouteSnapshot();

  const isRootVisible =
    !showClarifier &&
    !showRecommendation &&
    !selectedSkill &&
    !showQiuqian &&
    !showCrossSystem &&
    !showClassicsLibrary &&
    !activeReport &&
    !showHistory &&
    !modalTab;
  const currentScrollKey = appMode === "guide" ? `guide:${guideTab}` : `pro:${activeTab}`;

  const captureCurrentRootScroll = () => {
    if (typeof window === "undefined") return;
    if (isRootVisible) {
      saveViewScrollY(currentScrollKey, window.scrollY);
    }
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onScroll = () => {
      if (isRootVisible) {
        saveViewScrollY(currentScrollKey, window.scrollY);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isRootVisible, currentScrollKey]);

  useEffect(() => {
    if (typeof window === "undefined" || !isRootVisible) return;
    const targetY = getViewScrollY(currentScrollKey);
    const rafId = window.requestAnimationFrame(() => {
      window.scrollTo(0, targetY);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isRootVisible, currentScrollKey]);

  const applyRouteSnapshot = (route: AppRouteSnapshot) => {
    saveAppMode(route.appMode);
    setAppMode(route.appMode);
    setGuideTab(route.guideTab);
    setActiveTab(route.proActiveTab || "chart");
    setShowClarifier(Boolean(route.showClarifier));
    setClarifyStep(typeof route.clarifyStep === "number" ? route.clarifyStep : 0);
    setShowRecommendation(Boolean(route.showRecommendation));
    setSkillLaunchQuestion(route.skillLaunchQuestion || "");
    setSelectedSkill(
      route.selectedSkillId ? SKILL_CATALOG.find((s) => s.id === route.selectedSkillId) || null : null
    );
    setShowQiuqian(route.showQiuqian);
    setShowCrossSystem(route.showCrossSystem);
    setShowClassicsLibrary(route.showClassicsLibrary);
    setModalTab(route.modalTab);
    setModalInitialGroup(route.modalInitialGroup);
    setShowHistory(route.showHistory);
    if (!route.showHistory) setConfirmDeleteId(null);

    if (!route.activeReportId || deletedReportIdsRef.current.has(route.activeReportId)) {
      setActiveReport(null);
    } else {
      const found =
        sessionCacheRef.current.get(route.activeReportId) ||
        historyRef.current.find((h) => h.id === route.activeReportId) ||
        loadHistory().find((h) => h.id === route.activeReportId) ||
        null;
      setActiveReport(found);
    }
  };

  const applyRouteRef = useRef(applyRouteSnapshot);
  applyRouteRef.current = applyRouteSnapshot;

  const commitRoute = (next: AppRouteSnapshot, options?: { replace?: boolean }) => {
    captureCurrentRootScroll();
    applyRouteSnapshot(next);
    pushAppRoute(next, options);
  };

  const goBackWithFallback = (fallback: AppRouteSnapshot) => {
    navigateBackOrApply(fallback, (r) => applyRouteRef.current(r));
  };

  const closeHistory = () => {
    setConfirmDeleteId(null);
    goBackWithFallback(buildRouteSnapshot({ showHistory: false }));
  };

  const closeSettingsModal = () => {
    goBackWithFallback(buildRouteSnapshot({ modalTab: null, modalInitialGroup: null }));
  };

  const closeActiveReport = () => {
    goBackWithFallback(buildRouteSnapshot({ activeReportId: null }));
  };

  const closeSelectedSkill = () => {
    goBackWithFallback(buildRouteSnapshot({ selectedSkillId: null }));
  };

  const closeQiuqian = () => {
    goBackWithFallback(buildRouteSnapshot({ showQiuqian: false }));
  };

  const closeCrossSystem = () => {
    goBackWithFallback(buildRouteSnapshot({ showCrossSystem: false }));
  };

  const closeClassicsLibrary = () => {
    goBackWithFallback(buildRouteSnapshot({ showClassicsLibrary: false }));
  };

  // Sub-overlay (Classics reader opened from inside Report) closes first via unified Browser History stack
  useBackHandler(Boolean(reportClassicsAttach), () => setReportClassicsAttach(null));

  // Initialize real Browser History API router (no sentinel pushState at root so Home exits cleanly)
  useEffect(() => {
    return initWebHistoryRouter(routeStateRef.current, (restoredRoute) => {
      applyRouteRef.current(restoredRoute);
    });
  }, []);

  // Escape key aligns with in-app back & Browser Back (modally closes top layer; never traps at root Home)
  useEffect(() => {
    return initAndroidBackButton(() => {
      const cur = routeStateRef.current;
      if (cur.modalTab) {
        goBackWithFallback({ ...cur, modalTab: null, modalInitialGroup: null });
      } else if (cur.showHistory) {
        setConfirmDeleteId(null);
        goBackWithFallback({ ...cur, showHistory: false });
      } else if (cur.activeReportId) {
        goBackWithFallback({ ...cur, activeReportId: null });
      } else if (cur.selectedSkillId) {
        goBackWithFallback({ ...cur, selectedSkillId: null });
      } else if (cur.showQiuqian) {
        goBackWithFallback({ ...cur, showQiuqian: false });
      } else if (cur.showCrossSystem) {
        goBackWithFallback({ ...cur, showCrossSystem: false });
      } else if (cur.showRecommendation) {
        goBackWithFallback({ ...cur, showRecommendation: false });
      } else if (cur.showClarifier) {
        if (cur.clarifyStep > 0) {
          goBackWithFallback({ ...cur, clarifyStep: cur.clarifyStep - 1 });
        } else {
          goBackWithFallback({ ...cur, showClarifier: false, clarifyStep: 0 });
        }
      } else if (cur.showClassicsLibrary) {
        goBackWithFallback({ ...cur, showClassicsLibrary: false });
      }
    });
  }, []);

  const switchMode = (nextMode: AppMode) => {
    commitRoute(buildRouteSnapshot({ appMode: nextMode }));
  };

  const switchGuideTab = (nextTab: GuideTab) => {
    commitRoute(buildRouteSnapshot({ guideTab: nextTab }));
  };

  const switchProCategoryTab = (nextTab: string) => {
    commitRoute(buildRouteSnapshot({ proActiveTab: nextTab }), { replace: true });
  };

  const handleChangeDraftText = (text: string) => {
    const textChanged = text.trim() !== draft.text.trim();
    const saved = saveQuestionDraft({
      text,
      categoryId: draft.categoryId,
      clarified: textChanged ? null : draft.clarified ?? null,
      clarifyProgress: textChanged ? null : draft.clarifyProgress ?? null,
      materialOverrides: textChanged ? null : draft.materialOverrides ?? null,
    });
    setDraft(saved);
  };

  const handleSelectCategory = (
    categoryId: GuideQuestionCategoryId | null,
    applySampleIfEmpty = false
  ) => {
    let nextText = draft.text;
    if (categoryId && applySampleIfEmpty && !draft.text.trim()) {
      const found = GUIDE_QUESTION_CATEGORIES.find((c) => c.id === categoryId);
      if (found) nextText = found.sampleQuestion;
    }
    const changed = nextText.trim() !== draft.text.trim() || categoryId !== draft.categoryId;
    const saved = saveQuestionDraft({
      text: nextText,
      categoryId,
      clarified: changed ? null : draft.clarified ?? null,
      clarifyProgress: changed ? null : draft.clarifyProgress ?? null,
      materialOverrides: changed ? null : draft.materialOverrides ?? null,
    });
    setDraft(saved);
  };

  const handleSaveClarifyProgress = (progress: ClarifierDraftProgress | null) => {
    setDraft((prev) =>
      saveQuestionDraft({
        text: prev.text,
        categoryId: prev.categoryId,
        clarified: prev.clarified ?? null,
        clarifyProgress: progress,
        materialOverrides: prev.materialOverrides ?? null,
      })
    );
  };

  const handleUpdateMaterialOverrides = (nextMaterials: UserMaterialChecklist | null) => {
    setDraft((prev) =>
      saveQuestionDraft({
        text: prev.text,
        categoryId: prev.categoryId,
        clarified: prev.clarified ?? null,
        clarifyProgress: prev.clarifyProgress ?? null,
        materialOverrides: nextMaterials,
      })
    );
  };

  const handleOpenClarifier = () => {
    const resumeStep =
      draft.clarifyProgress &&
      draft.clarifyProgress.originalQuestion.trim() === draft.text.trim()
        ? draft.clarifyProgress.roundIndex
        : 0;
    commitRoute(
      buildRouteSnapshot({
        showClarifier: true,
        showRecommendation: false,
        clarifyStep: resumeStep,
      })
    );
  };

  const handleOpenRecommendation = () => {
    if (!draft.clarified) {
      handleOpenClarifier();
      return;
    }
    commitRoute(buildRouteSnapshot({ showClarifier: false, showRecommendation: true }));
  };

  const handleConfirmClarifiedAndRecommend = (result: ClarifiedQuestionResult) => {
    const saved = saveQuestionDraft({
      text: draft.text.trim() ? draft.text : result.originalQuestion,
      categoryId: result.categoryId,
      clarified: result,
      clarifyProgress: draft.clarifyProgress ?? null,
      materialOverrides: null,
    });
    setDraft(saved);
    commitRoute(buildRouteSnapshot({ showClarifier: false, showRecommendation: true }));
  };

  const handleConfirmClarifiedQuestion = (result: ClarifiedQuestionResult) => {
    const saved = saveQuestionDraft({
      text: draft.text.trim() ? draft.text : result.originalQuestion,
      categoryId: result.categoryId,
      clarified: result,
      clarifyProgress: draft.clarifyProgress ?? null,
      materialOverrides: draft.materialOverrides ?? null,
    });
    setDraft(saved);
    commitRoute(
      buildRouteSnapshot({ showClarifier: false, showRecommendation: false, guideTab: "explore" })
    );
  };

  const effectiveDraftQuestion = draft.clarified?.confirmedQuestion?.trim() || draft.text.trim();

  const handleClearDraft = () => {
    setDraft(clearQuestionDraft());
  };

  const handleToggleFavorite = (skillId: string) => {
    const res = toggleFavoriteSkill(skillId);
    setFavoriteSkills(res.list);
    if (!res.ok && res.error) setStorageNotice(res.error);
  };

  const handleToggleFavoriteReport = (reportId: string) => {
    const res = toggleFavoriteReport(reportId);
    setFavoriteReports(res.list);
    if (!res.ok && res.error) {
      setStorageNotice(res.error);
    }
    return { ok: res.ok, error: res.error };
  };

  const handleSaveReportReview = (input: {
    reportId: string;
    status: ReportReviewStatus;
    actualFacts: string;
    observedDate?: string;
  }) => {
    const res = saveReportReview(input);
    setReportReviews(res.list);
    if (!res.ok && res.error) setStorageNotice(res.error);
    return { ok: res.ok, error: res.error };
  };

  const handleDeleteReportReview = (reportId: string) => {
    const res = deleteReportReviewSafe(reportId);
    setReportReviews(res.list);
    if (!res.ok && res.error) setStorageNotice(res.error);
    return { ok: res.ok, error: res.error };
  };

  const handleSaveReviewReminder = (input: {
    reportId: string;
    dueDate: string;
    note?: string;
  }) => {
    const res = saveReviewReminder(input);
    setReviewReminders(res.list);
    if (!res.ok && res.error) setStorageNotice(res.error);
    return { ok: res.ok, error: res.error };
  };

  const handleRevokeReviewReminder = (reportId: string) => {
    const res = revokeReviewReminderSafe(reportId);
    setReviewReminders(res.list);
    if (!res.ok && res.error) setStorageNotice(res.error);
    return { ok: res.ok, error: res.error };
  };

  const handleCompleteReviewReminder = (reportId: string) => {
    const res = markReviewReminderCompletedSafe(reportId);
    setReviewReminders(res.list);
    if (!res.ok && res.error) setStorageNotice(res.error);
    return { ok: res.ok, error: res.error };
  };

  const handleArchiveImported = () => {
    const nextSettings = loadSettings();
    const nextProfiles = loadProfiles();
    const nextActiveId = loadActiveProfileId(nextProfiles);
    const nextHistory = loadHistory();
    deletedReportIdsRef.current.clear();
    sessionCacheRef.current.clear();
    for (const item of nextHistory) {
      sessionCacheRef.current.set(item.id, item);
    }
    setSettings(nextSettings);
    setProfiles(nextProfiles);
    setActiveProfileId(nextActiveId);
    setHistory(nextHistory);
    setFavoriteSkills(loadFavoriteSkills());
    setFavoriteReports(loadFavoriteReports());
    setReportReviews(loadReportReviews());
    setReviewReminders(loadReviewReminders());
    if (reportRef.current) {
      const updatedActive = nextHistory.find((h) => h.id === reportRef.current?.id) || null;
      setActiveReport(updatedActive);
    }
  };

  const openSkill = (
    skill: SkillMeta,
    carriedQuestion = "",
    guideCtx?: ReportGuideContext
  ) => {
    const resolvedCtx: ReportGuideContext | undefined =
      guideCtx ??
      (appMode === "guide" && (draft.clarified || carriedQuestion.trim())
        ? {
            source: "manual_explore",
            originalQuestion: draft.clarified?.originalQuestion || draft.text || carriedQuestion,
            confirmedQuestion: carriedQuestion || draft.clarified?.confirmedQuestion || draft.text,
            track: draft.clarified?.track,
            timeHorizon: draft.clarified?.timeHorizon,
            subjectType: draft.clarified?.subjectType,
            negatedTopics: draft.clarified?.negatedTopics,
            excludedSkillIds: draft.clarified?.moduleConstraints?.excludedSkillIds,
            confirmedAt: draft.clarified?.confirmedAt,
          }
        : undefined);
    setSkillGuideContext(resolvedCtx);
    commitRoute(
      buildRouteSnapshot({
        selectedSkillId: skill.id,
        skillLaunchQuestion: carriedQuestion,
      })
    );
  };

  const openReportSession = (session: ReportSession) => {
    sessionCacheRef.current.set(session.id, session);
    commitRoute(buildRouteSnapshot({ activeReportId: session.id }));
  };

  const openSettings = (tab: "settings" | "profiles", group: SettingsGroup | null = null) => {
    commitRoute(buildRouteSnapshot({ modalTab: tab, modalInitialGroup: group }));
  };

  const openHistoryModal = () => {
    commitRoute(buildRouteSnapshot({ showHistory: true }));
  };

  const launchSkillWithFeedback = (skill: SkillMeta, carriedQuestion = "") => {
    setLaunchingId(skill.id);
    window.setTimeout(() => {
      setLaunchingId(null);
      openSkill(skill, carriedQuestion);
    }, 170);
  };

  const [deviceToday, setDeviceToday] = useState<string>(() => getDeviceToday());

  useEffect(() => {
    return subscribeDeviceDateChange((nextDate) => {
      setDeviceToday(nextDate);
    });
  }, []);

  const todayInfo = computeDailyTransitInfo(deviceToday);
  const activeProfile = profiles.find((p) => p.id === activeProfileId) || profiles[0];

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", settings.theme || "paper");
  }, [settings.theme]);

  useEffect(() => {
    applyDocumentScript(settings.language || "zh-CN");
  }, [settings.language]);

  useLayoutEffect(() => {
    document.documentElement.dataset.fontSize = settings.fontSize ?? "md";
  }, [settings.fontSize]);

  const toggleTheme = () => {
    const nextTheme = settings.theme === "obsidian" ? "paper" : "obsidian";
    handleSaveSettings({ ...settings, theme: nextTheme });
  };

  const toggleLanguage = () => {
    const nextLang = settings.language === "zh-TW" ? "zh-CN" : "zh-TW";
    handleSaveSettings({ ...settings, language: nextLang });
  };

  const handleSaveSettings = (next: AppSettings): StorageWriteResult => {
    const res = saveSettings(next);
    if (!res.ok) {
      if (res.error) setStorageNotice(res.error);
      setSettings(loadSettings());
      return res;
    }
    setSettings(next);
    return res;
  };

  const handleSaveProfiles = (list: BirthProfile[], activeId: string): StorageWriteResult => {
    const pRes = saveProfiles(list);
    if (!pRes.ok) {
      if (pRes.error) setStorageNotice(pRes.error);
      const currentProfiles = loadProfiles();
      setProfiles(currentProfiles);
      setActiveProfileId(loadActiveProfileId(currentProfiles));
      return pRes;
    }
    const aRes = saveActiveProfileId(activeId);
    if (!aRes.ok) {
      if (aRes.error) setStorageNotice(aRes.error);
      const currentProfiles = loadProfiles();
      setProfiles(currentProfiles);
      setActiveProfileId(loadActiveProfileId(currentProfiles));
      return aRes;
    }
    setProfiles(list);
    setActiveProfileId(activeId);
    return { ok: true };
  };

  // V5-S8.1 / S8.2: 启动时如检测到本地事务日志：
  // - preparing/recovering：自动还原操作前快照并同步界面
  // - committed：绝不回滚新数据，仅静默清理残留日志
  useEffect(() => {
    if (!hasPendingArchiveRecoveryJournal()) return;
    const rec = recoverArchiveFromTransactionJournal();
    if (rec.ok && rec.recovered) {
      handleArchiveImported();
      const opLabel = getArchiveOperationLabel(rec.operation);
      setStorageNotice(
        rec.warning
          ? `检测到上次「${opLabel}」因存储受阻未完成，已自动还原操作前数据（${rec.warning}）。`
          : `检测到上次「${opLabel}」因存储受阻未完成，已自动从本地事务日志还原操作前数据。`
      );
    } else if (rec.ok && rec.cleanedCommittedJournal) {
      // 已提交日志清理成功，新数据保持不变，无需误报回滚
    } else if (!rec.ok && rec.error) {
      setStorageNotice(rec.error);
    }
  }, []);

  const handleDeleteHistory = (id: string) => {
    const res = deleteHistoryItemSafe(id);
    // 无论成功或失败，始终从实际存储重同步四项集合，确保 UI 与存储 100% 一致
    setHistory(res.list);
    setFavoriteReports(loadFavoriteReports());
    setReportReviews(loadReportReviews());
    setReviewReminders(loadReviewReminders());
    if (!res.ok) {
      if (res.error) setStorageNotice(res.error);
      return;
    }
    if (res.warning) {
      setStorageNotice(res.warning);
    }
    deletedReportIdsRef.current.add(id);
    sessionCacheRef.current.delete(id);
    if (reviewSheetReport?.id === id) {
      setReviewSheetReport(null);
    }
    if (reportRef.current?.id === id) {
      closeActiveReport();
    }
  };

  const handleReportReady = (session: ReportSession) => {
    deletedReportIdsRef.current.delete(session.id);
    sessionCacheRef.current.set(session.id, session);
    const res = saveHistoryItem(session);
    if (!res.ok && res.error) {
      setStorageNotice(res.error);
    } else {
      setStorageNotice("");
    }
    setHistory(loadHistory());
    commitRoute(buildRouteSnapshot({ activeReportId: session.id }));
  };

  const handleUpdateReport = (next: ReportSession) => {
    if (deletedReportIdsRef.current.has(next.id)) return;
    sessionCacheRef.current.set(next.id, next);
    const res = saveHistoryItem(next, { onlyIfExists: true });
    if (res.skipped) return;
    if (!res.ok && res.error) {
      setStorageNotice(res.error);
    }
    setHistory(loadHistory());
    if (reportRef.current && reportRef.current.id === next.id) {
      setActiveReport(next);
    }
  };

  const reportRef = useRef(activeReport);
  reportRef.current = activeReport;
  const dueReviewReminders = getDueReviewReminders(reviewReminders, history, deviceToday);
  const desktopWeb = useDesktopWeb();
  const report = activeReport && (
    <ReportChatScreen
      key={activeReport.id}
      session={activeReport}
      appMode={appMode}
      onSwitchAppMode={(nextMode) => {
        saveAppMode(nextMode);
        setAppMode(nextMode);
        pushAppRoute(buildRouteSnapshot({ appMode: nextMode }), { replace: true });
      }}
      onUpdateSession={handleUpdateReport}
      onBack={closeActiveReport}
      desktopLinks={desktopWeb && appMode === "guide" && activeReport.skillId !== "mingyu" ? (
        <nav aria-label="主导航" className="desk-links">
          {GUIDE_TABS.map(t => (
            <button type="button" key={t.id} onClick={() => commitRoute(buildRouteSnapshot({
              guideTab: t.id, activeReportId: null, selectedSkillId: null, showHistory: false,
              showClarifier: false, showRecommendation: false, showQiuqian: false,
              showCrossSystem: false, showClassicsLibrary: false, modalTab: null,
            }))}>{t.icon}{t.label}</button>
          ))}
        </nav>
      ) : null}
      onOpenClassicsReader={(onAttach, jumpTarget) => setReportClassicsAttach({ onAttach, jumpTarget })}
      onOpenAiSettings={() => openSettings("settings", "ai")}
      isFavorited={favoriteReports.includes(activeReport.id)}
      onToggleFavoriteReport={handleToggleFavoriteReport}
      review={reportReviews.find((r) => r.reportId === activeReport.id) ?? null}
      reminder={reviewReminders.find((r) => r.reportId === activeReport.id) ?? null}
      onSaveReview={handleSaveReportReview}
      onDeleteReview={handleDeleteReportReview}
      onSaveReminder={handleSaveReviewReminder}
      onRevokeReminder={handleRevokeReviewReminder}
      onCompleteReminder={handleCompleteReviewReminder}
    />
  );

  const renderScreen = () => {
    if (showClassicsLibrary) {
      return <ClassicsLibraryScreen onBack={closeClassicsLibrary} />;
    }

    if (showCrossSystem) {
      return (
        <CrossSystemScreen
          key={smartCrossPlan ? `smart:${smartCrossPlan.id}` : "manual"}
          profile={activeProfile}
          profiles={profiles}
          defaultTone={settings.defaultTone}
          initialQuestion={
            smartCrossPlan?.confirmedQuestion ||
            (appMode === "guide" ? effectiveDraftQuestion : "")
          }
          initialSmartPlan={smartCrossPlan}
          guideContext={
            smartCrossPlan && skillGuideContext?.source === "s5_smart_cross"
              ? skillGuideContext
              : appMode === "guide" && (draft.clarified || effectiveDraftQuestion)
              ? {
                  source: "manual_explore",
                  originalQuestion: draft.clarified?.originalQuestion || draft.text || effectiveDraftQuestion,
                  confirmedQuestion: effectiveDraftQuestion,
                  track: draft.clarified?.track,
                  timeHorizon: draft.clarified?.timeHorizon,
                  subjectType: draft.clarified?.subjectType,
                  negatedTopics: draft.clarified?.negatedTopics,
                  confirmedAt: draft.clarified?.confirmedAt,
                }
              : undefined
          }
          onFallbackSingleSkill={(skillId, carriedQ) => {
            const found = SKILL_CATALOG.find((s) => s.id === skillId);
            if (!found) return;
            setSmartCrossPlan(null);
            commitRoute(
              buildRouteSnapshot({
                showCrossSystem: false,
                selectedSkillId: found.id,
                skillLaunchQuestion: carriedQ || effectiveDraftQuestion,
              })
            );
          }}
          onOpenProfilesModal={() => openSettings("profiles")}
          onBack={closeCrossSystem}
          onComplete={(sess) => {
            handleReportReady(sess);
          }}
        />
      );
    }

    if (showQiuqian) {
      return (
        <QiuqianScreen
          defaultTone={settings.defaultTone}
          onBack={closeQiuqian}
          onOpenReport={(sess) => {
            handleReportReady(sess);
          }}
        />
      );
    }

    if (selectedSkill) {
      if (selectedSkill.id === "vedic-prashna") {
        return (
          <VedicPrashnaScreen
            key={`${selectedSkill.id}:${skillLaunchQuestion}`}
            skill={selectedSkill}
            profile={activeProfile}
            defaultTone={settings.defaultTone}
            initialQuestion={skillLaunchQuestion}
            guideContext={skillGuideContext}
            onBack={closeSelectedSkill}
            onComplete={handleReportReady}
          />
        );
      }
      if (selectedSkill.ui_template === "chart" || selectedSkill.ui_template === "vedic") {
        return (
          <ChartFormScreen
            key={`${selectedSkill.id}:${skillLaunchQuestion}`}
            skill={selectedSkill}
            profile={activeProfile}
            profiles={profiles}
            defaultTone={settings.defaultTone}
            initialQuestion={skillLaunchQuestion}
            guideContext={skillGuideContext}
            onBack={closeSelectedSkill}
            onComplete={handleReportReady}
          />
        );
      }
      if (selectedSkill.ui_template === "divination") {
        return (
          <CastScreen
            key={`${selectedSkill.id}:${skillLaunchQuestion}`}
            skill={selectedSkill}
            profile={activeProfile}
            defaultTone={settings.defaultTone}
            initialQuestion={skillLaunchQuestion}
            guideContext={skillGuideContext}
            onBack={closeSelectedSkill}
            onComplete={handleReportReady}
          />
        );
      }
      if (selectedSkill.ui_template === "tarot") {
        return (
          <TarotScreen
            key={`${selectedSkill.id}:${skillLaunchQuestion}`}
            skill={selectedSkill}
            profile={activeProfile}
            defaultTone={settings.defaultTone}
            initialQuestion={skillLaunchQuestion}
            guideContext={skillGuideContext}
            onBack={closeSelectedSkill}
            onComplete={handleReportReady}
          />
        );
      }
      if (selectedSkill.ui_template === "new_system") {
        return (
          <NewSystemsScreen
            key={`${selectedSkill.id}:${skillLaunchQuestion}`}
            skill={selectedSkill}
            profile={activeProfile}
            profiles={profiles}
            defaultTone={settings.defaultTone}
            initialQuestion={skillLaunchQuestion}
            guideContext={skillGuideContext}
            onBack={closeSelectedSkill}
            onComplete={handleReportReady}
          />
        );
      }
      if (selectedSkill.ui_template === "kanxiang") {
        return (
          <KanxiangScreen
            key={`${selectedSkill.id}:${skillLaunchQuestion}`}
            skill={selectedSkill}
            defaultTone={settings.defaultTone}
            initialQuestion={skillLaunchQuestion}
            guideContext={skillGuideContext}
            onBack={closeSelectedSkill}
            onComplete={handleReportReady}
          />
        );
      }
    }

    if (showRecommendation && draft.clarified) {
      return (
        <GuideRecommendationView
          clarified={draft.clarified}
          materialOverrides={draft.materialOverrides}
          onUpdateMaterials={handleUpdateMaterialOverrides}
          onSelectSkill={(skill, confirmedQ, guideCtx) => openSkill(skill, confirmedQ, guideCtx)}
          onSelectSmartCrossSystem={(plan, guideCtx) => {
            setSmartCrossPlan(plan);
            setSkillGuideContext(guideCtx);
            commitRoute(buildRouteSnapshot({ showCrossSystem: true }));
          }}
          onOpenManualCrossSystem={() => {
            setSmartCrossPlan(null);
            commitRoute(buildRouteSnapshot({ showCrossSystem: true }));
          }}
          onOpenClassics={() => commitRoute(buildRouteSnapshot({ showClassicsLibrary: true }))}
          onManualExplore={() =>
            commitRoute(
              buildRouteSnapshot({
                showRecommendation: false,
                showClarifier: false,
                guideTab: "explore",
              })
            )
          }
          onEditQuestion={() =>
            commitRoute(
              buildRouteSnapshot({
                showRecommendation: false,
                showClarifier: true,
                clarifyStep: 2,
              })
            )
          }
          onSwitchToPro={() =>
            commitRoute(
              buildRouteSnapshot({
                appMode: "pro",
                showRecommendation: false,
                showClarifier: false,
              })
            )
          }
          onBack={() => goBackWithFallback(buildRouteSnapshot({ showRecommendation: false }))}
        />
      );
    }

    if (showClarifier) {
      return (
        <QuestionClarifierView
          originalQuestion={draft.text}
          initialCategoryId={draft.categoryId}
          stepIndex={clarifyStep}
          savedProgress={draft.clarifyProgress}
          previousClarified={draft.clarified}
          onChangeStep={(nextStep, opts) =>
            commitRoute(buildRouteSnapshot({ showClarifier: true, clarifyStep: nextStep }), opts)
          }
          onStepBack={(prevStep) =>
            goBackWithFallback(buildRouteSnapshot({ showClarifier: true, clarifyStep: prevStep }))
          }
          onSaveProgress={handleSaveClarifyProgress}
          onConfirmAndRecommend={handleConfirmClarifiedAndRecommend}
          onConfirmAndExplore={handleConfirmClarifiedQuestion}
          onBackToHome={() =>
            goBackWithFallback(buildRouteSnapshot({ showClarifier: false, clarifyStep: 0 }))
          }
        />
      );
    }

    return null;
  };

  const screen = renderScreen();

  useEffect(() => {
    if (!screen && !activeReport && !showHistory && !modalTab) return;
    const root = document.documentElement;
    const old = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = old;
    };
  }, [Boolean(screen), Boolean(activeReport), showHistory, modalTab]);

  const currentGroup = SKILL_CATEGORIES.find((c) => c.category === activeTab) || SKILL_CATEGORIES[0];

  return (
    <>
      <div
        ref={(el) => {
          if (el) el.inert = Boolean(screen || report);
        }}
        data-desktop-home={desktopWeb && appMode === "guide" ? "" : undefined}
        data-app-mode={appMode}
        className={`min-h-screen bg-obsidian text-ink ${appMode === "guide" ? "pb-24 md:pb-12" : "safe-bottom pb-12"}`}
      >
        {appMode === "guide" ? (
          <>
            {/* V5 Guide Mode Header */}
            <header className="sticky top-0 z-20 bg-obsidian/94 backdrop-blur-md border-b border-line px-3 sm:px-5 pb-3 safe-top">
              <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-8 h-8 rounded-lg bg-gold/15 border border-gold/40 text-gold font-cn-serif font-bold text-sm hidden min-[360px]:flex items-center justify-center shrink-0"
                  >
                    易
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h1 className="font-cn-serif text-base sm:text-lg font-bold tracking-[0.08em] text-gold truncate leading-tight">
                        术数口袋
                      </h1>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-gold/15 border border-gold/30 text-gold font-medium shrink-0">
                        智能模式
                      </span>
                    </div>
                    <p className="hidden sm:block text-[11px] text-inkMuted mt-0.5 truncate">
                      本地离线排盘 · 出处可核对 · 自选 AI 工具
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    data-testid="v5-mode-switch-pro"
                    onClick={() => switchMode("pro")}
                    className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-panel border border-gold/40 text-xs font-semibold text-gold hover:border-gold flex items-center gap-1 btn-press whitespace-nowrap"
                    title="进入 V4 经典专业模式"
                  >
                    <Layers className="w-3.5 h-3.5 shrink-0" />
                    <span>专业模式</span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleLanguage}
                    data-no-i18n="true"
                    aria-label="切换简体中文或繁體中文"
                    className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-panel border border-line text-xs font-cn-serif font-bold text-gold hover:border-gold btn-press shrink-0"
                    title={settings.language === "zh-TW" ? "切換為簡體中文" : "切换为繁體中文"}
                  >
                    {settings.language === "zh-TW" ? "简" : "繁"}
                  </button>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label="切换宣纸浅色或曜石深色主题"
                    className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-panel border border-line text-inkMuted hover:text-ink hover:border-gold/50 btn-press shrink-0"
                    title="切换宣纸浅色 / 曜石深色主题"
                  >
                    {settings.theme === "obsidian" ? (
                      <Sun className="w-4 h-4 text-gold" />
                    ) : (
                      <Moon className="w-4 h-4 text-gold" />
                    )}
                  </button>
                </div>
              </div>
            </header>

            {/* Responsive 4-Tab Navigation: fixed bottom on mobile (<md), clean sticky sub-bar on desktop (md+) */}
            <nav
              aria-label="主导航"
              data-testid="v5-bottom-nav"
              className="fixed bottom-0 inset-x-0 z-30 bg-panel/96 backdrop-blur-md border-t border-line safe-bottom md:static md:z-10 md:bg-obsidian/80 md:border-t-0 md:border-b md:pb-0"
            >
              <div className="max-w-4xl mx-auto grid grid-cols-4 md:flex md:items-center md:gap-2 px-1.5 sm:px-5 py-1.5 md:py-2">
                {GUIDE_TABS.map((t) => {
                  const active = guideTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      data-testid={`v5-nav-${t.id}`}
                      aria-current={active ? "page" : undefined}
                      onClick={() => switchGuideTab(t.id)}
                      className={`min-h-[46px] md:min-h-[40px] md:px-4 rounded-xl flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 text-[11px] md:text-xs font-semibold transition-colors btn-press ${
                        active
                          ? "text-gold md:bg-gold/14 md:border md:border-gold/35"
                          : "text-inkMuted hover:text-ink md:border md:border-transparent"
                      }`}
                    >
                      <span className="shrink-0">{t.icon}</span>
                      <span className="truncate">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </nav>

            {/* V5 Guide Mode Main Content */}
            <main className="max-w-4xl mx-auto px-3 sm:px-5 pt-4">
              {guideTab === "home" && (
                <GuideHomeView
                  todayInfo={todayInfo}
                  draft={draft}
                  history={history}
                  dueReminders={dueReviewReminders}
                  onChangeDraftText={handleChangeDraftText}
                  onSelectCategory={handleSelectCategory}
                  onClearDraft={handleClearDraft}
                  onStartClarify={handleOpenClarifier}
                  onViewRecommendation={handleOpenRecommendation}
                  onGoExploreWithDraft={() => switchGuideTab("explore")}
                  onOpenShortcutSkill={(skillId) => {
                    const found = SKILL_CATALOG.find((s) => s.id === skillId);
                    if (found) openSkill(found, effectiveDraftQuestion);
                  }}
                  onOpenReport={openReportSession}
                  onOpenReviewForReport={(sess) => setReviewSheetReport(sess)}
                  onRevokeReminder={handleRevokeReviewReminder}
                  onGoArchive={() => switchGuideTab("archive")}
                  onSwitchToPro={() => switchMode("pro")}
                />
              )}

              {guideTab === "explore" && (
                <GuideExploreView
                  draft={draft}
                  favoriteSkills={favoriteSkills}
                  onToggleFavorite={handleToggleFavorite}
                  onSelectSkill={(skill) => openSkill(skill, effectiveDraftQuestion)}
                  onOpenClassics={() => commitRoute(buildRouteSnapshot({ showClassicsLibrary: true }))}
                  onOpenCrossSystem={() => {
                    setSmartCrossPlan(null);
                    commitRoute(buildRouteSnapshot({ showCrossSystem: true }));
                  }}
                  onEditDraftOnHome={() => switchGuideTab("home")}
                  onStartClarify={handleOpenClarifier}
                  onViewRecommendation={handleOpenRecommendation}
                  onClearDraft={handleClearDraft}
                />
              )}

              {guideTab === "archive" && (
                <GuideArchiveView
                  profiles={profiles}
                  activeProfileId={activeProfileId}
                  history={history}
                  favoriteSkills={favoriteSkills}
                  favoriteReports={favoriteReports}
                  reviews={reportReviews}
                  reminders={reviewReminders}
                  todayStr={deviceToday}
                  onSelectActiveProfile={(id) => {
                    const res = saveActiveProfileId(id);
                    if (!res.ok) {
                      if (res.error) setStorageNotice(res.error);
                      setActiveProfileId(loadActiveProfileId(loadProfiles()));
                      return;
                    }
                    setActiveProfileId(id);
                  }}
                  onOpenProfilesModal={() => openSettings("profiles", null)}
                  onOpenReport={openReportSession}
                  onDeleteHistory={handleDeleteHistory}
                  onOpenSkill={(skill) => openSkill(skill, effectiveDraftQuestion)}
                  onToggleFavorite={handleToggleFavorite}
                  onToggleFavoriteReport={handleToggleFavoriteReport}
                  onOpenReviewForReport={(sess) => setReviewSheetReport(sess)}
                  onRevokeReminder={handleRevokeReviewReminder}
                  onOpenDataBackup={() => openSettings("settings", "data")}
                />
              )}

              {guideTab === "me" && (
                <GuideMeView
                  settings={settings}
                  profileCount={profiles.length}
                  historyCount={history.length}
                  onOpenSettingsGroup={(grp) => openSettings("settings", grp)}
                  onSwitchToPro={() => switchMode("pro")}
                />
              )}
            </main>
          </>
        ) : (
          /* V5 Pro Mode — Preserves complete V4 offline professional workbench with 1-tap switch back to Guide Mode */
          <div data-testid="v5-pro-workbench">
            <header className="sticky top-0 z-20 bg-obsidian/92 backdrop-blur-md border-b border-line px-2.5 sm:px-4 pb-3 safe-top">
              <div className="max-w-xl mx-auto flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-8 h-8 rounded-lg bg-gold/15 border border-gold/40 text-gold font-cn-serif font-bold text-sm hidden min-[420px]:flex items-center justify-center shrink-0"
                  >
                    易
                  </span>
                  <div className="min-w-0">
                    <h1 className="font-cn-serif text-sm sm:text-lg font-bold tracking-[0.06em] text-gold truncate leading-tight">
                      术数口袋
                    </h1>
                    <p className="hidden min-[520px]:block text-[11px] text-inkMuted mt-0.5">
                      专业模式 · 纯本地离线排盘
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                  <button
                    type="button"
                    data-testid="v5-mode-switch-guide"
                    onClick={() => switchMode("guide")}
                    aria-label="切换回 V5 智能模式"
                    className="min-h-[38px] px-2 sm:px-2.5 rounded-xl bg-gold/12 border border-gold/45 text-[11px] sm:text-xs font-semibold text-gold hover:border-gold flex items-center gap-1 btn-press whitespace-nowrap"
                    title="返回 V5 智能首页"
                  >
                    <Compass className="w-3.5 h-3.5 shrink-0" />
                    <span>智能</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openSettings("profiles", null)}
                    aria-label="切换或管理生辰档案"
                    className="flex items-center gap-1 min-h-[38px] px-2 rounded-xl bg-panel border border-gold/35 text-xs font-medium text-ink hover:border-gold btn-press"
                  >
                    <User className="w-3.5 h-3.5 text-gold shrink-0" />
                    <span className="hidden min-[400px]:inline max-w-[56px] sm:max-w-[76px] truncate">
                      {activeProfile.name}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleLanguage}
                    data-no-i18n="true"
                    aria-label="切换简体中文或繁體中文"
                    className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-panel border border-line text-xs font-cn-serif font-bold text-gold hover:border-gold btn-press"
                    title={settings.language === "zh-TW" ? "切換為簡體中文" : "切换为繁體中文"}
                  >
                    {settings.language === "zh-TW" ? "简" : "繁"}
                  </button>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label="切换宣纸浅色或曜石深色主题"
                    className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-panel border border-line text-inkMuted hover:text-ink hover:border-gold/50 btn-press"
                    title="切换宣纸浅色 / 曜石深色主题"
                  >
                    {settings.theme === "obsidian" ? (
                      <Sun className="w-4 h-4 text-gold" />
                    ) : (
                      <Moon className="w-4 h-4 text-gold" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={openHistoryModal}
                    aria-label="打开历史记录"
                    className="relative w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-panel border border-line text-inkMuted hover:text-ink hover:border-gold/50 btn-press"
                    title="历史记录"
                  >
                    <History className="w-4 h-4" />
                    {history.length > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-gold text-btnInk text-[10px] font-bold flex items-center justify-center leading-none">
                        {history.length > 99 ? "99+" : history.length}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => openSettings("settings", null)}
                    aria-label="打开显示与模型设置"
                    className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-panel border border-line text-inkMuted hover:text-ink hover:border-gold/50 btn-press"
                    title="显示与模型设置"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </header>

            <main className="max-w-xl mx-auto px-3 sm:px-4 pt-4 space-y-5 animate-fade-up">
              {/* Today's Hero Ritual Card */}
              <section className="relative overflow-hidden rounded-3xl bg-panel border border-line p-4 sm:p-5 shadow-sm space-y-4">
                <div className="pointer-events-none absolute -top-10 -right-8 w-32 h-32 rounded-full bg-gold/10 blur-2xl animate-soft-float" />
                <div className="relative flex items-start justify-between gap-2 pb-3 border-b border-line/70">
                  <div className="min-w-0">
                    <div className="text-[11px] tracking-[0.14em] text-inkMuted">今日流日历法</div>
                    <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="font-cn-serif text-2xl font-bold text-ink tracking-wider">
                        {todayInfo.ganZhiDay}日
                      </span>
                      <span className="font-cn-serif text-sm font-medium text-gold">
                        农历{todayInfo.lunarLabel}
                      </span>
                    </div>
                    <div className="text-xs text-inkMuted mt-1">
                      {todayInfo.dateStr} · {todayInfo.ganZhiYear}年 {todayInfo.ganZhiMonth}月
                    </div>
                  </div>
                  <span className="shrink-0 text-[11px] px-2.5 py-1 rounded-full bg-gold/12 text-gold font-medium border border-gold/25">
                    {SKILL_CATALOG.length} 项离线引擎
                  </span>
                </div>

                {/* Primary Ritual CTAs */}
                <div className="relative grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => commitRoute(buildRouteSnapshot({ showQiuqian: true }))}
                    className="group min-h-[54px] py-3 px-2.5 sm:px-3 rounded-2xl bg-gold text-btnInk font-semibold text-xs sm:text-sm shadow-sm flex items-center justify-center gap-1.5 sm:gap-2 btn-press hover:shadow-md"
                  >
                    <span className="inline-block text-base transition-transform duration-200 group-hover:-rotate-12 group-active:rotate-12">
                      🎋
                    </span>
                    <span className="font-cn-serif tracking-wide">摇签筒求签</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const tarotSkill = SKILL_CATALOG.find((s) => s.id === "tarot");
                      if (tarotSkill) launchSkillWithFeedback(tarotSkill);
                    }}
                    className="group min-h-[54px] py-3 px-2.5 sm:px-3 rounded-2xl bg-obsidian border border-gold/45 text-gold font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 btn-press hover:border-gold"
                  >
                    <span className="inline-block text-base transition-transform duration-200 group-hover:scale-110 group-hover:rotate-6">
                      🃏
                    </span>
                    <span className="font-cn-serif tracking-wide">今日塔罗一牌</span>
                  </button>
                </div>

                {/* Secondary Professional Tools */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSmartCrossPlan(null);
                      commitRoute(buildRouteSnapshot({ showCrossSystem: true }));
                    }}
                    className="group relative w-full min-h-[52px] py-2.5 px-3 rounded-2xl bg-panelLight/80 border border-line text-left flex items-center justify-between gap-2 btn-press hover:border-gold/60"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-ink truncate">⚡ 多盘联动合参</div>
                      <div className="text-[10px] text-inkMuted truncate mt-0.5">跨体系交叉印证</div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gold shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => commitRoute(buildRouteSnapshot({ showClassicsLibrary: true }))}
                    className="group relative w-full min-h-[52px] py-2.5 px-3 rounded-2xl bg-panelLight/80 border border-line text-left flex items-center justify-between gap-2 btn-press hover:border-gold/60"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-xs font-semibold text-ink truncate">
                        <BookOpen className="w-3.5 h-3.5 text-gold shrink-0" />
                        <span className="truncate">古籍藏书阁</span>
                      </div>
                      <div className="text-[10px] text-inkMuted truncate mt-0.5">21 部全本 · 原典精解</div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gold shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </button>
                </div>
              </section>

              {/* Gentle prompt if no API key configured yet */}
              {!settings.llmApiKey && (
                <div className="rounded-2xl bg-panel border border-gold/35 p-3.5 flex items-center justify-between gap-3 shadow-sm">
                  <div className="text-xs text-inkMuted leading-relaxed min-w-0">
                    <span className="text-gold font-semibold">离线排盘、古籍与提示词复制已就绪。</span>
                    如需内置 AI 深度解读、追问与看相，可按需填入 API Key。
                  </div>
                  <button
                    type="button"
                    onClick={() => openSettings("settings", "ai")}
                    className="shrink-0 min-h-[40px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gold text-btnInk text-xs font-semibold btn-press"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    配置 Key
                  </button>
                </div>
              )}

              {/* Category Section & Tabs */}
              <section className="space-y-3">
                <div className="flex items-baseline justify-between px-0.5">
                  <div className="flex items-center gap-2">
                    <span className="w-1 h-4 rounded-full bg-gold" aria-hidden="true" />
                    <h2 className="font-cn-serif text-sm font-bold tracking-wider text-ink">术数门类</h2>
                  </div>
                  <span className="text-[11px] text-inkMuted">
                    {currentGroup.label} · {currentGroup.skills.length} 项
                  </span>
                </div>

                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar" role="tablist" aria-label="术数门类筛选">
                  {SKILL_CATEGORIES.map((cat) => {
                    const active = cat.category === activeTab;
                    return (
                      <button
                        key={cat.category}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => switchProCategoryTab(cat.category)}
                        className={`flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap border btn-press shrink-0 ${
                          active
                            ? "bg-gold text-btnInk border-gold shadow-sm"
                            : "bg-panel text-inkMuted border-line hover:text-ink hover:border-gold/50"
                        }`}
                      >
                        <span className={active ? "animate-pop-in" : ""}>{CATEGORY_ICONS[cat.category]}</span>
                        <span>{cat.label}</span>
                        <span className={`text-[11px] ${active ? "text-btnInk/85" : "text-inkMuted"}`}>
                          ({cat.skills.length})
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div key={activeTab} className="space-y-3">
                  {currentGroup.skills.map((skill, idx) => {
                    const badge = getSkillBadge(skill);
                    const isLaunching = launchingId === skill.id;
                    const isVisionOnly = skill.id === "tenpai-kanxiang" || skill.id === "vedic-reader";
                    return (
                      <button
                        key={skill.id}
                        type="button"
                        onClick={() => launchSkillWithFeedback(skill)}
                        style={{ "--stagger-i": idx } as React.CSSProperties}
                        className={`group w-full text-left rounded-2xl bg-panel border p-4 flex items-center justify-between gap-3 shadow-sm module-card animate-stagger-item ${
                          isLaunching
                            ? "border-gold ring-2 ring-gold/40 animate-card-launch"
                            : "border-line hover:border-gold/60"
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            className={`relative w-12 h-12 rounded-2xl bg-gradient-to-br border flex items-center justify-center font-cn-serif text-lg font-bold shrink-0 transition-transform duration-200 group-hover:scale-105 group-active:scale-95 ${badge.tint}`}
                          >
                            <span>{badge.glyph}</span>
                            {isLaunching && (
                              <span className="absolute inset-0 rounded-2xl border-2 border-gold animate-pulse-ring" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="font-cn-serif text-[15px] font-bold text-ink tracking-wide">
                                {skill.name}
                              </span>
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0 border ${
                                  isVisionOnly
                                    ? "bg-gold/12 text-gold border-gold/25"
                                    : "bg-[#2e7d47]/12 text-[#2e7d47] border-[#2e7d47]/25"
                                }`}
                              >
                                {isVisionOnly ? "联网识图" : "离线可用"}
                              </span>
                            </div>
                            <p className="text-xs text-inkMuted mt-1.5 line-clamp-2 leading-relaxed">
                              {skill.description}
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-inkMuted shrink-0 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-gold" />
                      </button>
                    );
                  })}
                </div>
              </section>
            </main>
          </div>
        )}

        {modalTab && (
          <Suspense fallback={<LazyFallback />}>
            <SettingsModal
              initialTab={modalTab}
              initialGroup={modalInitialGroup}
              settings={settings}
              profiles={profiles}
              activeProfileId={activeProfileId}
              onSaveSettings={handleSaveSettings}
              onSaveProfiles={handleSaveProfiles}
              onArchiveImported={handleArchiveImported}
              onClose={closeSettingsModal}
            />
          </Suspense>
        )}

        {reviewSheetReport && (
          <ReportReviewSheet
            session={reviewSheetReport}
            review={reportReviews.find((r) => r.reportId === reviewSheetReport.id) ?? null}
            reminder={reviewReminders.find((r) => r.reportId === reviewSheetReport.id) ?? null}
            onSaveReview={handleSaveReportReview}
            onDeleteReview={handleDeleteReportReview}
            onSaveReminder={handleSaveReviewReminder}
            onRevokeReminder={handleRevokeReviewReminder}
            onCompleteReminder={handleCompleteReviewReminder}
            onClose={() => setReviewSheetReport(null)}
          />
        )}

        {showHistory && (
          <div
            onClick={closeHistory}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4 animate-backdrop-in"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-panel border border-line p-5 safe-bottom-sheet animate-sheet-up"
            >
              <SheetGrip close={closeHistory} />
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-cn-serif text-base font-bold text-gold tracking-wide">
                    本机历史记录 ({history.length})
                  </h2>
                  <p className="text-[11px] text-inkMuted mt-0.5">所有排盘与追问仅保存在本机</p>
                </div>
                <button
                  type="button"
                  onClick={closeHistory}
                  aria-label="关闭历史记录"
                  className="w-10 h-10 flex items-center justify-center rounded-xl text-inkMuted hover:text-ink hover:bg-panelLight"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {history.length === 0 ? (
                <div className="py-12 text-center text-xs text-inkMuted">
                  暂无记录，完成任意一次排盘或占卜后会自动保存在此
                </div>
              ) : (
                <div className="space-y-2.5">
                  {history.map((item) => {
                    const isConfirming = confirmDeleteId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl bg-obsidian border transition-colors ${
                          isConfirming ? "border-[var(--danger-border)]" : "border-line hover:border-gold/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 p-3.5">
                          <button
                            type="button"
                            onClick={() => openReportSession(item)}
                            className="flex-1 min-w-0 text-left"
                          >
                            <div className="font-cn-serif text-sm font-bold text-ink truncate">
                              {item.skillName}
                            </div>
                            <div className="text-xs text-inkMuted truncate mt-0.5">{item.question}</div>
                            <div className="text-[11px] text-inkMuted/80 mt-1">
                              {new Date(item.createdAt).toLocaleString("zh-CN")}
                            </div>
                          </button>
                          <button
                            type="button"
                            aria-label={`删除 ${item.skillName} 记录`}
                            onClick={() => setConfirmDeleteId(isConfirming ? null : item.id)}
                            className={`w-10 h-10 flex items-center justify-center rounded-xl shrink-0 transition-colors ${
                              isConfirming
                                ? "alert-danger border"
                                : "text-inkMuted hover:text-[var(--danger)] hover:bg-panel"
                            }`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {isConfirming && (
                          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-t border-[var(--danger-border)] alert-danger rounded-b-2xl">
                            <span className="text-xs font-medium">确认删除这条记录？删除后不可恢复</span>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[36px] px-3 rounded-lg bg-panel border border-line text-xs text-ink font-medium btn-press"
                              >
                                取消
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  handleDeleteHistory(item.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="min-h-[36px] px-3 rounded-lg bg-[var(--danger)] text-white text-xs font-semibold btn-press"
                              >
                                确认删除
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {storageNotice && (
          <div
            role="alert"
            className="fixed top-[max(0.75rem,env(safe-area-inset-top))] inset-x-4 mx-auto z-[80] max-w-md rounded-2xl border p-3 shadow-xl alert-danger flex items-start justify-between gap-2 animate-pop-in"
          >
            <span className="text-xs leading-relaxed">{storageNotice}</span>
            <button
              type="button"
              aria-label="关闭存储提示"
              onClick={() => setStorageNotice("")}
              className="w-7 h-7 flex items-center justify-center rounded-lg shrink-0 hover:bg-black/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {screen && (
        <div
          aria-hidden={Boolean(report) || undefined}
          className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-obsidian"
          ref={(el) => {
            if (el) el.inert = Boolean(report);
          }}
        >
          <Suspense fallback={<LazyFallback />}>{screen}</Suspense>
        </div>
      )}

      {report && <Suspense fallback={<LazyFallback />}>{report}</Suspense>}

      {reportClassicsAttach && (
        <div className="fixed inset-0 z-[90] bg-obsidian">
          <Suspense fallback={<LazyFallback />}>
            <ClassicsLibraryScreen
              onBack={() => setReportClassicsAttach(null)}
              onAttachToPrompt={(item) => reportClassicsAttach.onAttach(item)}
              returnLabel="返回当前报告"
              initialJump={reportClassicsAttach.jumpTarget}
            />
          </Suspense>
        </div>
      )}
    </>
  );
}

export default App;
