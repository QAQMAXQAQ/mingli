import React, { useEffect, useRef, useState } from "react";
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
import { CastScreen } from "./screens/CastScreen";
import { ChartFormScreen } from "./screens/ChartFormScreen";
import { ClassicsLibraryScreen } from "./screens/ClassicsLibraryScreen";
import { CrossSystemScreen } from "./screens/CrossSystemScreen";
import { KanxiangScreen } from "./screens/KanxiangScreen";
import { NewSystemsScreen } from "./screens/NewSystemsScreen";
import { QiuqianScreen } from "./screens/QiuqianScreen";
import { ReportChatScreen } from "./screens/ReportChatScreen";
import { SettingsModal } from "./screens/SettingsModal";
import { TarotScreen } from "./screens/TarotScreen";
import { VedicPrashnaScreen } from "./screens/VedicPrashnaScreen";
import type { AppSettings, BirthProfile, ReportSession, SkillMeta } from "./types";
import { exitAndroidApp, initAndroidBackButton, useBackHandler } from "./utils/backHandler";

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
  const [activeReport, setActiveReport] = useState<ReportSession | null>(null);
  const [modalTab, setModalTab] = useState<"settings" | "profiles" | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [exitToast, setExitToast] = useState(false);
  const lastBackPressRef = useRef<number>(0);

  // Android system / gesture back button stack (LIFO)
  useBackHandler(Boolean(selectedSkill), () => setSelectedSkill(null));
  useBackHandler(showQiuqian, () => setShowQiuqian(false));
  useBackHandler(showCrossSystem, () => setShowCrossSystem(false));
  useBackHandler(showClassicsLibrary, () => setShowClassicsLibrary(false));
  useBackHandler(Boolean(activeReport), () => setActiveReport(null));
  useBackHandler(showHistory, () => setShowHistory(false));
  useBackHandler(Boolean(modalTab), () => setModalTab(null));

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

  const todayInfo = computeDailyTransitInfo(new Date().toISOString().slice(0, 10));

  const activeProfile = profiles.find((p) => p.id === activeProfileId) || profiles[0];

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", settings.theme || "paper");
  }, [settings.theme]);

  // Reset scroll to top whenever navigating between full-screen views
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [activeReport?.id, selectedSkill?.id, showClassicsLibrary, showCrossSystem, showQiuqian]);

  const toggleTheme = () => {
    const nextTheme = settings.theme === "obsidian" ? "paper" : "obsidian";
    handleSaveSettings({ ...settings, theme: nextTheme });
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
    saveHistoryItem(session);
    setHistory(loadHistory());
    setActiveReport(session);
    setSelectedSkill(null);
  };

  const handleUpdateReport = (next: ReportSession) => {
    saveHistoryItem(next);
    setHistory(loadHistory());
    setActiveReport(next);
  };

  if (activeReport) {
    return (
      <ReportChatScreen
        key={activeReport.id}
        session={activeReport}
        onUpdateSession={handleUpdateReport}
        onBack={() => setActiveReport(null)}
      />
    );
  }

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
          setShowCrossSystem(false);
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
          setShowQiuqian(false);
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

  const currentGroup = SKILL_CATEGORIES.find((c) => c.category === activeTab) || SKILL_CATEGORIES[0];

  return (
    <div className="min-h-screen bg-obsidian text-ink pb-10">
      <header className="sticky top-0 z-20 bg-obsidian/90 backdrop-blur border-b border-line px-4 py-3">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-bold tracking-wide text-gold">术数口袋</h1>
            <p className="text-[11px] text-inkMuted">零后端纯本地 · 离线排盘 / 联网直连 API</p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setModalTab("profiles")}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-panel border border-gold/30 text-xs text-ink"
            >
              <User className="w-3.5 h-3.5 text-gold" />
              <span className="max-w-[68px] truncate">{activeProfile.name}</span>
            </button>
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-panel border border-line text-inkMuted hover:text-ink"
              title="切换宣纸浅色 / 墨玉深色主题"
            >
              {settings.theme === "obsidian" ? <Sun className="w-4 h-4 text-gold" /> : <Moon className="w-4 h-4 text-gold" />}
            </button>
            <button
              onClick={() => setShowHistory(true)}
              className="p-2 rounded-xl bg-panel border border-line text-inkMuted hover:text-ink"
              title="历史记录"
            >
              <History className="w-4 h-4" />
            </button>
            <button
              onClick={() => setModalTab("settings")}
              className="p-2 rounded-xl bg-panel border border-line text-inkMuted hover:text-ink"
              title="API 设置"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto p-4 space-y-4 animate-fade-up">
        {/* Today's Hero Ritual Card (该大的大，该小的小 + 呼吸光晕微动效) */}
        <div className="relative overflow-hidden rounded-3xl bg-panel border border-line p-4 shadow-sm space-y-3">
          <div className="pointer-events-none absolute -top-8 -right-6 w-28 h-28 rounded-full bg-gold/10 blur-2xl animate-soft-float" />
          <div className="relative flex items-end justify-between">
            <div>
              <div className="text-[11px] text-inkMuted">今日流日历法</div>
              <div className="text-xl font-bold text-ink tracking-wide mt-0.5">
                {todayInfo.ganZhiDay}日 <span className="text-sm font-normal text-gold">· 农历{todayInfo.lunarLabel}</span>
              </div>
              <div className="text-[11px] text-inkMuted mt-0.5">
                {todayInfo.dateStr} · {todayInfo.ganZhiYear}年 {todayInfo.ganZhiMonth}月
              </div>
            </div>
            <span className="text-[11px] px-2.5 py-1 rounded-full bg-gold/15 text-gold font-medium border border-gold/20">
              {SKILL_CATALOG.length} 项离线引擎
            </span>
          </div>

          <div className="relative grid grid-cols-2 gap-2.5 pt-1">
            <button
              onClick={() => setShowQiuqian(true)}
              className="group py-3.5 px-3 rounded-2xl bg-gold text-btnInk font-bold text-sm shadow-sm flex items-center justify-center gap-1.5 btn-press hover:shadow-md"
            >
              <span className="inline-block transition-transform duration-200 group-hover:-rotate-12 group-active:rotate-12">🎋</span>
              <span>摇签筒求签</span>
            </button>
            <button
              onClick={() => {
                const tarotSkill = SKILL_CATALOG.find((s) => s.id === "tarot");
                if (tarotSkill) launchSkillWithFeedback(tarotSkill);
              }}
              className="group py-3.5 px-3 rounded-2xl bg-obsidian border border-gold/40 text-gold font-bold text-sm flex items-center justify-center gap-1.5 btn-press hover:border-gold"
            >
              <span className="inline-block transition-transform duration-200 group-hover:scale-110 group-hover:rotate-6">🃏</span>
              <span>今日塔罗一牌</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setShowCrossSystem(true)}
              className="group relative w-full py-3 px-3 rounded-2xl bg-panelLight border border-gold/40 text-ink font-semibold text-xs flex items-center justify-between btn-press hover:border-gold"
            >
              <span className="truncate">⚡ 多盘联动合参</span>
              <ChevronRight className="w-4 h-4 text-gold shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
            </button>
            <button
              onClick={() => setShowClassicsLibrary(true)}
              className="group relative w-full py-3 px-3 rounded-2xl bg-panelLight border border-gold/40 text-ink font-semibold text-xs flex items-center justify-between btn-press hover:border-gold"
            >
              <span className="flex items-center gap-1.5 truncate">
                <BookOpen className="w-3.5 h-3.5 text-gold shrink-0" />
                古籍藏书阁
              </span>
              <ChevronRight className="w-4 h-4 text-gold shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
            </button>
          </div>
        </div>

        {/* Gentle prompt if no API key configured yet (offline still works 100%) */}
        {!settings.llmApiKey && (
          <div className="rounded-2xl bg-panel border border-gold/30 p-3.5 flex items-center justify-between gap-3">
            <div className="text-xs text-inkMuted leading-relaxed">
              <span className="text-gold font-medium">离线排盘/起卦/抽牌已全部就绪！</span>
              如需开启 AI 深度解读，填入 DeepSeek 或 Gemini API Key 即可。
            </div>
            <button
              onClick={() => setModalTab("settings")}
              className="shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gold text-obsidian text-xs font-semibold"
            >
              <KeyRound className="w-3.5 h-3.5" />
              填 Key
            </button>
          </div>
        )}

        {/* 5 Category Tabs */}
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {SKILL_CATEGORIES.map((cat) => {
            const active = cat.category === activeTab;
            return (
              <button
                key={cat.category}
                onClick={() => setActiveTab(cat.category)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap border btn-press ${
                  active
                    ? "bg-gold text-btnInk border-gold shadow-sm scale-[1.02]"
                    : "bg-panel text-inkMuted border-line hover:text-ink hover:border-gold/40"
                }`}
              >
                <span className={active ? "animate-pop-in" : ""}>{CATEGORY_ICONS[cat.category]}</span>
                <span>{cat.label}</span>
                <span className={`text-[10px] ${active ? "text-btnInk/80" : "text-inkMuted"}`}>
                  ({cat.skills.length})
                </span>
              </button>
            );
          })}
        </div>

        {/* Skill Cards with staggered entrance & distinct module click animation */}
        <div key={activeTab} className="space-y-2.5">
          {currentGroup.skills.map((skill, idx) => {
            const badge = getSkillBadge(skill);
            const isLaunching = launchingId === skill.id;
            return (
              <button
                key={skill.id}
                onClick={() => launchSkillWithFeedback(skill)}
                style={{ "--stagger-i": idx } as React.CSSProperties}
                className={`group w-full text-left rounded-2xl bg-panel border p-3.5 flex items-center justify-between gap-3 shadow-sm module-card animate-stagger-item ${
                  isLaunching
                    ? "border-gold ring-2 ring-gold/40 animate-card-launch"
                    : "border-line hover:border-gold/60"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`relative w-11 h-11 rounded-2xl bg-gradient-to-br border flex items-center justify-center text-base font-bold shrink-0 transition-transform duration-200 group-hover:scale-105 group-active:scale-95 ${badge.tint}`}
                  >
                    <span>{badge.glyph}</span>
                    {isLaunching && (
                      <span className="absolute inset-0 rounded-2xl border-2 border-gold animate-pulse-ring" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-ink">{skill.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#2e7d47]/15 text-[#2e7d47] font-medium shrink-0">
                        {skill.id === "tenpai-kanxiang" || skill.id === "vedic-reader" ? "联网识图" : "离线可用"}
                      </span>
                    </div>
                    <p className="text-xs text-inkMuted mt-1 line-clamp-2 leading-relaxed">
                      {skill.description}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-inkMuted shrink-0 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-gold" />
              </button>
            );
          })}
        </div>
      </main>

      {modalTab && (
        <SettingsModal
          initialTab={modalTab}
          settings={settings}
          profiles={profiles}
          activeProfileId={activeProfileId}
          onSaveSettings={handleSaveSettings}
          onSaveProfiles={handleSaveProfiles}
          onClose={() => setModalTab(null)}
        />
      )}

      {showHistory && (
        <div
          onClick={() => setShowHistory(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4 animate-backdrop-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-panel border border-line p-5 animate-sheet-up"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-gold">本机历史记录 ({history.length})</h2>
              <button onClick={() => setShowHistory(false)} className="p-1 text-inkMuted">
                <X className="w-5 h-5" />
              </button>
            </div>
            {history.length === 0 ? (
              <div className="py-10 text-center text-xs text-inkMuted">暂无记录</div>
            ) : (
              <div className="space-y-2.5">
                {history.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => {
                      setShowHistory(false);
                      setActiveReport(item);
                    }}
                    className="flex items-center justify-between p-3 rounded-xl bg-obsidian border border-white/10 cursor-pointer hover:border-gold/40"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-ink truncate">{item.skillName}</div>
                      <div className="text-xs text-inkMuted truncate mt-0.5">{item.question}</div>
                      <div className="text-[10px] text-inkMuted/70 mt-1">
                        {new Date(item.createdAt).toLocaleString("zh-CN")}
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setHistory(deleteHistoryItem(item.id));
                      }}
                      className="p-1.5 text-inkMuted hover:text-red-400 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {exitToast && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full bg-ink text-obsidian text-xs font-medium shadow-lg animate-pop-in pointer-events-none">
          再按一次返回键退出术数口袋
        </div>
      )}
    </div>
  );
}

export default App;
