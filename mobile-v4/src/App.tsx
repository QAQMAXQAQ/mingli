import { SheetGrip } from "./components/SheetGrip";
import React, { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  BookOpen,
  Camera,
  ChevronRight,
  Compass,
  Flame,
  Globe,
  History,
  KeyRound,
  Moon,
  Settings,
  Sparkles,
  Stars,
  Sun,
  Trash2,
  User,
  X,
} from "lucide-react";
import { computeDailyTransitInfo } from "./components/DailyTransitBar";
import { SKILL_CATALOG, SKILL_CATEGORIES } from "./registry/skillRegistry";
import {
  deleteHistoryItem,
  loadActiveProfileId,
  loadHistory,
  loadProfiles,
  loadSettings,
  saveActiveProfileId,
  saveHistoryItem,
  saveProfiles,
  saveSettings,
} from "./storage";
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
import type { ClassicJumpTarget } from "./services/chartClassicLinker";
import type { AppSettings, BirthProfile, PromptAttachedItem, ReportSession, SkillMeta } from "./types";
import { exitAndroidApp, initAndroidBackButton, useBackHandler } from "./utils/backHandler";
import { applyDocumentScript } from "./utils/i18nScript";
import { getDeviceToday, subscribeDeviceDateChange } from "./utils/dateTime";

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  chart: <Stars className="w-4 h-4" />,
  divination: <Compass className="w-4 h-4" />,
  eastern_new: <Flame className="w-4 h-4" />,
  world_oracle: <Globe className="w-4 h-4" />,
  vedic: <Sparkles className="w-4 h-4" />,
  tarot: <Sparkles className="w-4 h-4" />,
  kanxiang: <Camera className="w-4 h-4" />,
};

const SKILL_GLYPHS: Record<string, { glyph: string; tint: string }> = {
  "bazi": { glyph: "乾", tint: "from-[#b85a3a]/20 to-[#d4b483]/20 text-[#b85a3a] border-[#b85a3a]/30" },
  "ziwei": { glyph: "紫", tint: "from-[#7a3e9d]/20 to-[#d4b483]/20 text-[#7a3e9d] border-[#7a3e9d]/30" },
  "bazi-ziwei": { glyph: "乾", tint: "from-[#b85a3a]/20 to-[#d4b483]/20 text-[#b85a3a] border-[#b85a3a]/30" },
  "western-astro": { glyph: "☉", tint: "from-[#2665a8]/20 to-[#7a3e9d]/20 text-[#2665a8] border-[#2665a8]/30" },
  "qizheng-siyu": { glyph: "宿", tint: "from-[#c9921a]/20 to-[#b85a3a]/20 text-[#c9921a] border-[#c9921a]/30" },
  "mingyu": { glyph: "衍", tint: "from-[#2e7d47]/20 to-[#d4b483]/20 text-[#2e7d47] border-[#2e7d47]/30" },
  "liuyao-divination": { glyph: "䷀", tint: "from-[#c83e37]/20 to-[#c9921a]/20 text-[#c83e37] border-[#c83e37]/30" },
  "meihua-yishu": { glyph: "梅", tint: "from-[#b85a3a]/20 to-[#c83e37]/15 text-[#b85a3a] border-[#b85a3a]/30" },
  "qimen-forecast": { glyph: "遁", tint: "from-[#2665a8]/20 to-[#2e7d47]/20 text-[#2665a8] border-[#2665a8]/30" },
  "liuren-skill": { glyph: "壬", tint: "from-[#2665a8]/20 to-[#7a3e9d]/20 text-[#2665a8] border-[#2665a8]/30" },
  "xiaoliuren-divination": { glyph: "掌", tint: "from-[#2e7d47]/20 to-[#c9921a]/20 text-[#2e7d47] border-[#2e7d47]/30" },
  "taiyi-skill": { glyph: "乙", tint: "from-[#7a3e9d]/20 to-[#b85a3a]/20 text-[#7a3e9d] border-[#7a3e9d]/30" },
  "dayan-yijing": { glyph: "蓍", tint: "from-[#a67532]/20 to-[#d4b483]/20 text-[#a67532] border-[#a67532]/30" },
  "lianshan-yi": { glyph: "艮", tint: "from-[#2e7d47]/20 to-[#a67532]/20 text-[#2e7d47] border-[#2e7d47]/30" },
  "tarot": { glyph: "✦", tint: "from-[#7a3e9d]/20 to-[#d4b483]/25 text-[#7a3e9d] border-[#7a3e9d]/30" },
  "tenpai-kanxiang": { glyph: "相", tint: "from-[#b85a3a]/20 to-[#a67532]/20 text-[#b85a3a] border-[#b85a3a]/30" },
  "jinkoujue": { glyph: "金", tint: "from-[#c9921a]/20 to-[#b85a3a]/20 text-[#c9921a] border-[#c9921a]/30" },
  "xuankong-feixing": { glyph: "玄", tint: "from-[#2e7d47]/20 to-[#2665a8]/20 text-[#2e7d47] border-[#2e7d47]/30" },
  "lingqijing": { glyph: "棋", tint: "from-[#b85a3a]/20 to-[#d4b483]/20 text-[#b85a3a] border-[#b85a3a]/30" },
  "heluo-lishu": { glyph: "洛", tint: "from-[#2665a8]/20 to-[#d4b483]/20 text-[#2665a8] border-[#2665a8]/30" },
  "xiuyao-hehun": { glyph: "宿", tint: "from-[#c83e37]/20 to-[#7a3e9d]/20 text-[#c83e37] border-[#c83e37]/30" },
  "zeri-huangli": { glyph: "吉", tint: "from-[#c9921a]/20 to-[#c83e37]/20 text-[#c9921a] border-[#c9921a]/30" },
  "lenormand": { glyph: "♣", tint: "from-[#7a3e9d]/20 to-[#2665a8]/20 text-[#7a3e9d] border-[#7a3e9d]/30" },
  "runes": { glyph: "ᚠ", tint: "from-[#2665a8]/20 to-[#a67532]/20 text-[#2665a8] border-[#2665a8]/30" },
  "geomancy": { glyph: "⛨", tint: "from-[#a67532]/20 to-[#b85a3a]/20 text-[#a67532] border-[#a67532]/30" },
  "numerology": { glyph: "⑨", tint: "from-[#2e7d47]/20 to-[#7a3e9d]/20 text-[#2e7d47] border-[#2e7d47]/30" },
  "mayan-tzolkin": { glyph: "☀", tint: "from-[#c9921a]/20 to-[#2e7d47]/20 text-[#c9921a] border-[#c9921a]/30" },
  "human-design": { glyph: "◈", tint: "from-[#7a3e9d]/20 to-[#b85a3a]/20 text-[#7a3e9d] border-[#7a3e9d]/30" },
};

function getSkillBadge(skill: SkillMeta) {
  if (SKILL_GLYPHS[skill.id]) return SKILL_GLYPHS[skill.id];
  if (skill.category === "vedic") {
    return { glyph: "ॐ", tint: "from-[#7a3e9d]/20 to-[#c9921a]/20 text-[#7a3e9d] border-[#7a3e9d]/30" };
  }
  return { glyph: "易", tint: "from-[#b85a3a]/20 to-[#d4b483]/20 text-[#b85a3a] border-[#b85a3a]/30" };
}

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [profiles, setProfiles] = useState<BirthProfile[]>(() => loadProfiles());
  const [activeProfileId, setActiveProfileId] = useState<string>(() =>
    loadActiveProfileId(loadProfiles())
  );
  const [history, setHistory] = useState<ReportSession[]>(() => loadHistory());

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
  const [showHistory, setShowHistory] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [storageNotice, setStorageNotice] = useState<string>("");
  const [exitToast, setExitToast] = useState(false);
  const lastBackPressRef = useRef<number>(0);
  const deletedReportIdsRef = useRef<Set<string>>(new Set());

  const closeHistory = () => {
    setShowHistory(false);
    setConfirmDeleteId(null);
  };

  // Android system / gesture back button stack (LIFO: later hooks pop first)
  useBackHandler(Boolean(selectedSkill), () => setSelectedSkill(null));
  useBackHandler(showQiuqian, () => setShowQiuqian(false));
  useBackHandler(showCrossSystem, () => setShowCrossSystem(false));
  useBackHandler(showClassicsLibrary, () => setShowClassicsLibrary(false));
  useBackHandler(showHistory, closeHistory);
  useBackHandler(Boolean(modalTab), () => setModalTab(null));
  useBackHandler(Boolean(activeReport), () => setActiveReport(null));
  useBackHandler(Boolean(reportClassicsAttach), () => setReportClassicsAttach(null));

  useEffect(() => {
    return initAndroidBackButton(() => {
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        exitAndroidApp();
      } else {
        lastBackPressRef.current = now;
        setExitToast(true);
        window.setTimeout(() => setExitToast(false), 1800);
      }
    });
  }, []);

  const launchSkillWithFeedback = (skill: SkillMeta) => {
    setLaunchingId(skill.id);
    window.setTimeout(() => {
      setLaunchingId(null);
      setSelectedSkill(skill);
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

  const handleSaveSettings = (next: AppSettings) => {
    saveSettings(next);
    setSettings(next);
  };

  const handleSaveProfiles = (list: BirthProfile[], activeId: string) => {
    saveProfiles(list);
    saveActiveProfileId(activeId);
    setProfiles(list);
    setActiveProfileId(activeId);
  };

  const handleReportReady = (session: ReportSession) => {
    deletedReportIdsRef.current.delete(session.id);
    const res = saveHistoryItem(session);
    if (!res.ok && res.error) {
      setStorageNotice(res.error);
    } else {
      setStorageNotice("");
    }
    setHistory(loadHistory());
    setActiveReport(session);
  };

  const handleUpdateReport = (next: ReportSession) => {
    // B06: 已删除的报告在迟到响应返回时严禁复活回历史记录或抢回界面
    if (deletedReportIdsRef.current.has(next.id)) return;
    const res = saveHistoryItem(next, { onlyIfExists: true });
    if (res.skipped) return;
    if (!res.ok && res.error) {
      setStorageNotice(res.error);
    }
    setHistory(loadHistory());
    // B05: 迟到请求仅在仍停留在同一报告时更新当前视图，避免覆盖已切换的会话
    if (reportRef.current && reportRef.current.id === next.id) {
      setActiveReport(next);
    }
  };

  const reportRef = useRef(activeReport);
  reportRef.current = activeReport;
  const report = activeReport && (
      <ReportChatScreen
        key={activeReport.id}
        session={activeReport}
        onUpdateSession={handleUpdateReport}
        onBack={() => setActiveReport(null)}
        onOpenClassicsReader={(onAttach, jumpTarget) => setReportClassicsAttach({ onAttach, jumpTarget })}
      />
    );
  const renderScreen = () => {
  if (showClassicsLibrary) {
    return <ClassicsLibraryScreen onBack={() => setShowClassicsLibrary(false)} />;
  }

  if (showCrossSystem) {
    return (
      <CrossSystemScreen
        profile={activeProfile}
        defaultTone={settings.defaultTone}
        onBack={() => setShowCrossSystem(false)}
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
        onBack={() => setShowQiuqian(false)}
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
          skill={selectedSkill}
          profile={activeProfile}
          defaultTone={settings.defaultTone}
          onBack={() => setSelectedSkill(null)}
          onComplete={handleReportReady}
        />
      );
    }
    if (selectedSkill.ui_template === "chart" || selectedSkill.ui_template === "vedic") {
      return (
        <ChartFormScreen
          skill={selectedSkill}
          profile={activeProfile}
          profiles={profiles}
          defaultTone={settings.defaultTone}
          onBack={() => setSelectedSkill(null)}
          onComplete={handleReportReady}
        />
      );
    }
    if (selectedSkill.ui_template === "divination") {
      return (
        <CastScreen
          skill={selectedSkill}
          defaultTone={settings.defaultTone}
          onBack={() => setSelectedSkill(null)}
          onComplete={handleReportReady}
        />
      );
    }
    if (selectedSkill.ui_template === "tarot") {
      return (
        <TarotScreen
          skill={selectedSkill}
          defaultTone={settings.defaultTone}
          onBack={() => setSelectedSkill(null)}
          onComplete={handleReportReady}
        />
      );
    }
    if (selectedSkill.ui_template === "new_system") {
      return (
        <NewSystemsScreen
          skill={selectedSkill}
          profile={activeProfile}
          profiles={profiles}
          defaultTone={settings.defaultTone}
          onBack={() => setSelectedSkill(null)}
          onComplete={handleReportReady}
        />
      );
    }
    if (selectedSkill.ui_template === "kanxiang") {
      return (
        <KanxiangScreen
          skill={selectedSkill}
          defaultTone={settings.defaultTone}
          onBack={() => setSelectedSkill(null)}
          onComplete={handleReportReady}
        />
      );
    }
  }

  return null;
  };
  const screen = renderScreen();
  useEffect(() => {
    if (!screen && !activeReport && !showHistory && !modalTab) return;
    const root = document.documentElement;
    const old = root.style.overflow;
    root.style.overflow = "hidden";
    return () => { root.style.overflow = old; };
  }, [Boolean(screen), Boolean(activeReport), showHistory, modalTab]);
  const currentGroup = SKILL_CATEGORIES.find((c) => c.category === activeTab) || SKILL_CATEGORIES[0];

  return (
    <>
    <div ref={el => { if (el) el.inert = Boolean(screen || report); }} className="min-h-screen bg-obsidian text-ink safe-bottom pb-12">
      <header className="sticky top-0 z-20 bg-obsidian/92 backdrop-blur-md border-b border-line px-3.5 sm:px-4 pb-3 safe-top">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-lg bg-gold/15 border border-gold/40 text-gold font-cn-serif font-bold text-sm hidden min-[420px]:flex items-center justify-center shrink-0"
            >
              易
            </span>
            <div className="min-w-0">
              <h1 className="font-cn-serif text-base sm:text-lg font-bold tracking-[0.08em] text-gold truncate leading-tight">
                术数口袋
              </h1>
              <p className="hidden min-[520px]:block text-[11px] text-inkMuted mt-0.5">
                纯本地离线排盘 · 联网直连 API
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setModalTab("profiles")}
              aria-label="切换或管理生辰档案"
              className="flex items-center gap-1.5 min-h-[40px] px-2.5 rounded-xl bg-panel border border-gold/35 text-xs font-medium text-ink hover:border-gold btn-press"
            >
              <User className="w-3.5 h-3.5 text-gold shrink-0" />
              <span className="hidden min-[360px]:inline max-w-[56px] sm:max-w-[76px] truncate">{activeProfile.name}</span>
            </button>
            <button
              type="button"
              onClick={toggleLanguage}
              data-no-i18n="true"
              aria-label="切换简体中文或繁體中文"
              className="w-10 h-10 flex items-center justify-center rounded-xl bg-panel border border-line text-xs font-cn-serif font-bold text-gold hover:border-gold btn-press"
              title={settings.language === "zh-TW" ? "切換為簡體中文" : "切换为繁體中文"}
            >
              {settings.language === "zh-TW" ? "简" : "繁"}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="切换宣纸浅色或曜石深色主题"
              className="w-10 h-10 flex items-center justify-center rounded-xl bg-panel border border-line text-inkMuted hover:text-ink hover:border-gold/50 btn-press"
              title="切换宣纸浅色 / 曜石深色主题"
            >
              {settings.theme === "obsidian" ? <Sun className="w-4 h-4 text-gold" /> : <Moon className="w-4 h-4 text-gold" />}
            </button>
            <button
              type="button"
              onClick={() => setShowHistory(true)}
              aria-label="打开历史记录"
              className="relative w-10 h-10 flex items-center justify-center rounded-xl bg-panel border border-line text-inkMuted hover:text-ink hover:border-gold/50 btn-press"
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
              onClick={() => setModalTab("settings")}
              aria-label="打开显示与模型设置"
              className="w-10 h-10 flex items-center justify-center rounded-xl bg-panel border border-line text-inkMuted hover:text-ink hover:border-gold/50 btn-press"
              title="显示与模型设置"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-3.5 sm:px-4 pt-4 space-y-5 animate-fade-up">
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
              onClick={() => setShowQiuqian(true)}
              className="group min-h-[54px] py-3 px-3 rounded-2xl bg-gold text-btnInk font-semibold text-sm shadow-sm flex items-center justify-center gap-2 btn-press hover:shadow-md"
            >
              <span className="inline-block text-base transition-transform duration-200 group-hover:-rotate-12 group-active:rotate-12">🎋</span>
              <span className="font-cn-serif tracking-wide">摇签筒求签</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const tarotSkill = SKILL_CATALOG.find((s) => s.id === "tarot");
                if (tarotSkill) launchSkillWithFeedback(tarotSkill);
              }}
              className="group min-h-[54px] py-3 px-3 rounded-2xl bg-obsidian border border-gold/45 text-gold font-semibold text-sm flex items-center justify-center gap-2 btn-press hover:border-gold"
            >
              <span className="inline-block text-base transition-transform duration-200 group-hover:scale-110 group-hover:rotate-6">🃏</span>
              <span className="font-cn-serif tracking-wide">今日塔罗一牌</span>
            </button>
          </div>

          {/* Secondary Professional Tools */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setShowCrossSystem(true)}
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
              onClick={() => setShowClassicsLibrary(true)}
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

        {/* Gentle prompt if no API key configured yet (offline & prompt copy work 100%) */}
        {!settings.llmApiKey && (
          <div className="rounded-2xl bg-panel border border-gold/35 p-3.5 flex items-center justify-between gap-3 shadow-sm">
            <div className="text-xs text-inkMuted leading-relaxed min-w-0">
              <span className="text-gold font-semibold">离线排盘、古籍与提示词复制已就绪。</span>
              如需内置 AI 深度解读、追问与看相，可按需填入 API Key。
            </div>
            <button
              type="button"
              onClick={() => setModalTab("settings")}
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
                  onClick={() => setActiveTab(cat.category)}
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

          {/* Skill Cards with staggered entrance & distinct module click animation */}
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

      {modalTab && (
        <Suspense fallback={<LazyFallback />}>
          <SettingsModal
            initialTab={modalTab}
            settings={settings}
            profiles={profiles}
            activeProfileId={activeProfileId}
            onSaveSettings={handleSaveSettings}
            onSaveProfiles={handleSaveProfiles}
            onClose={() => setModalTab(null)}
          />
        </Suspense>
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
              <div className="py-12 text-center text-xs text-inkMuted">暂无记录，完成任意一次排盘或占卜后会自动保存在此</div>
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
                          onClick={() => {
                            setActiveReport(item);
                          }}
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
                                deletedReportIdsRef.current.add(item.id);
                                setHistory(deleteHistoryItem(item.id));
                                if (reportRef.current?.id === item.id) {
                                  setActiveReport(null);
                                }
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
          className="fixed bottom-[max(4.5rem,calc(env(safe-area-inset-bottom)+3.5rem))] left-1/2 -translate-x-1/2 z-[80] w-[min(92vw,28rem)] rounded-2xl border p-3 shadow-xl alert-danger flex items-start justify-between gap-2 animate-pop-in"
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
      {exitToast && (
        <div className="fixed bottom-[max(2rem,calc(env(safe-area-inset-bottom)+1rem))] left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-full bg-ink text-obsidian text-xs font-medium shadow-lg animate-pop-in pointer-events-none whitespace-nowrap">
          再按一次返回键退出术数口袋
        </div>
      )}
    </div>
    {screen && (
      <div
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
