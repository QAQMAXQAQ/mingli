import React, { useEffect, useState } from "react";
import {
  Camera,
  ChevronRight,
  Compass,
  History,
  RefreshCw,
  Settings,
  Sparkles,
  Stars,
  Trash2,
  User,
  X,
} from "lucide-react";
import { fetchSkills } from "./api";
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
import { KanxiangScreen } from "./screens/KanxiangScreen";
import { ReportChatScreen } from "./screens/ReportChatScreen";
import { SettingsModal } from "./screens/SettingsModal";
import { TarotScreen } from "./screens/TarotScreen";
import type {
  AppSettings,
  BirthProfile,
  ReportSession,
  SkillCategoryGroup,
  SkillMeta,
} from "./types";

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  chart: <Stars className="w-4 h-4" />,
  divination: <Compass className="w-4 h-4" />,
  vedic: <Sparkles className="w-4 h-4" />,
  tarot: <Sparkles className="w-4 h-4" />,
  kanxiang: <Camera className="w-4 h-4" />,
};

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [profiles, setProfiles] = useState<BirthProfile[]>(() => loadProfiles());
  const [activeProfileId, setActiveProfileId] = useState<string>(() =>
    loadActiveProfileId(loadProfiles())
  );
  const [history, setHistory] = useState<ReportSession[]>(() => loadHistory());

  const [categories, setCategories] = useState<SkillCategoryGroup[]>([]);
  const [activeTab, setActiveTab] = useState<string>("chart");
  const [loadingSkills, setLoadingSkills] = useState<boolean>(true);
  const [skillsError, setSkillsError] = useState<string>("");

  const [selectedSkill, setSelectedSkill] = useState<SkillMeta | null>(null);
  const [activeReport, setActiveReport] = useState<ReportSession | null>(null);
  const [modalTab, setModalTab] = useState<"settings" | "profiles" | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) || profiles[0];

  const loadSkillsList = async () => {
    setLoadingSkills(true);
    setSkillsError("");
    try {
      const res = await fetchSkills();
      setCategories(res.categories);
      if (res.categories.length > 0 && !res.categories.some((c) => c.category === activeTab)) {
        setActiveTab(res.categories[0].category);
      }
    } catch (e) {
      setSkillsError((e as Error).message);
    } finally {
      setLoadingSkills(false);
    }
  };

  useEffect(() => {
    loadSkillsList();
  }, [settings.baseUrl, settings.appToken]);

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

  // Active Report View
  if (activeReport) {
    return (
      <ReportChatScreen
        session={activeReport}
        onUpdateSession={handleUpdateReport}
        onBack={() => setActiveReport(null)}
      />
    );
  }

  // Active Skill Screen (4 universal templates)
  if (selectedSkill) {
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

  const currentGroup = categories.find((c) => c.category === activeTab);

  return (
    <div className="min-h-screen bg-obsidian text-ink pb-10">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-obsidian/90 backdrop-blur border-b border-white/10 px-4 py-3">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-bold tracking-wide text-gold">术数口袋</h1>
            <p className="text-[11px] text-inkMuted">20 项确定性排盘 · 本地部署版</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setModalTab("profiles")}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-panel border border-gold/30 text-xs text-ink"
            >
              <User className="w-3.5 h-3.5 text-gold" />
              <span className="max-w-[72px] truncate">{activeProfile.name}</span>
            </button>
            <button
              onClick={() => setShowHistory(true)}
              className="p-2 rounded-xl bg-panel border border-white/10 text-inkMuted hover:text-ink"
              title="历史记录"
            >
              <History className="w-4 h-4" />
            </button>
            <button
              onClick={() => setModalTab("settings")}
              className="p-2 rounded-xl bg-panel border border-white/10 text-inkMuted hover:text-ink"
              title="服务设置"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto p-4 space-y-4">
        {/* Connection banner if backend unreachable */}
        {skillsError && (
          <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-4 space-y-2">
            <div className="text-xs text-red-200 font-medium">无法连接后端服务：{skillsError}</div>
            <div className="text-[11px] text-inkMuted">
              请确认电脑端后端已启动，并点击右上角设置填写正确的局域网地址与 X-App-Token。
            </div>
            <div className="flex gap-2 pt-1">
              <button
                onClick={loadSkillsList}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-panel text-xs text-ink"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                重试
              </button>
              <button
                onClick={() => setModalTab("settings")}
                className="px-3 py-1.5 rounded-lg bg-gold text-obsidian text-xs font-medium"
              >
                去配置地址
              </button>
            </div>
          </div>
        )}

        {/* 5 Category Tabs */}
        {categories.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {categories.map((cat) => {
              const active = cat.category === activeTab;
              return (
                <button
                  key={cat.category}
                  onClick={() => setActiveTab(cat.category)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap border transition ${
                    active
                      ? "bg-gold text-obsidian border-gold"
                      : "bg-panel text-inkMuted border-white/10 hover:text-ink"
                  }`}
                >
                  {CATEGORY_ICONS[cat.category]}
                  <span>{cat.label}</span>
                  <span className={`text-[10px] ${active ? "text-obsidian/70" : "text-inkMuted"}`}>
                    ({cat.skills.length})
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Skill Cards */}
        {loadingSkills ? (
          <div className="py-16 text-center text-xs text-inkMuted">正在加载 20 项术数技能...</div>
        ) : (
          <div className="space-y-2.5">
            {(currentGroup?.skills || []).map((skill) => (
              <button
                key={skill.id}
                onClick={() => setSelectedSkill(skill)}
                className="w-full text-left rounded-2xl bg-panel border border-white/10 hover:border-gold/50 p-4 transition flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-ink">{skill.name}</span>
                    {skill.ready && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                        就绪
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-inkMuted mt-1 line-clamp-2 leading-relaxed">
                    {skill.description}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-inkMuted shrink-0" />
              </button>
            ))}
          </div>
        )}
      </main>

      {/* Settings / Profiles Modal */}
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

      {/* History Drawer */}
      {showHistory && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-panel border border-white/10 p-5">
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
    </div>
  );
}

export default App;
