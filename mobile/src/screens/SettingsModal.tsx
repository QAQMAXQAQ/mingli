import React, { useState } from "react";
import { CheckCircle2, Plus, Trash2, Wifi, X } from "lucide-react";
import { fetchHealth } from "../api";
import { CITY_PRESETS } from "../storage";
import type { AppSettings, BirthProfile, ToneMode } from "../types";

interface Props {
  initialTab?: "settings" | "profiles";
  settings: AppSettings;
  profiles: BirthProfile[];
  activeProfileId: string;
  onSaveSettings: (s: AppSettings) => void;
  onSaveProfiles: (list: BirthProfile[], activeId: string) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<Props> = ({
  initialTab = "settings",
  settings,
  profiles,
  activeProfileId,
  onSaveSettings,
  onSaveProfiles,
  onClose,
}) => {
  const [tab, setTab] = useState<"settings" | "profiles">(initialTab);
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl);
  const [appToken, setAppToken] = useState(settings.appToken);
  const [defaultTone, setDefaultTone] = useState<ToneMode>(settings.defaultTone);
  const [healthMsg, setHealthMsg] = useState<string>("");
  const [testing, setTesting] = useState(false);

  // Profile editor state
  const [newName, setNewName] = useState("");
  const [newGender, setNewGender] = useState<"male" | "female">("male");
  const [newDate, setNewDate] = useState("1995-08-15");
  const [newTime, setNewTime] = useState("14:30");
  const [newCity, setNewCity] = useState("北京");

  const handleSaveCfg = () => {
    onSaveSettings({
      baseUrl: baseUrl.trim() || "http://127.0.0.1:8000",
      appToken: appToken.trim(),
      defaultTone,
    });
    setHealthMsg("已保存配置");
  };

  const handleTestHealth = async () => {
    onSaveSettings({
      baseUrl: baseUrl.trim() || "http://127.0.0.1:8000",
      appToken: appToken.trim(),
      defaultTone,
    });
    setTesting(true);
    setHealthMsg("");
    try {
      const res = await fetchHealth();
      const readyCount = res.engines_ready?.skills_ready_count ?? "?";
      const gMode = res.engines_ready?.gemini_mode ?? "?";
      setHealthMsg(`连接成功：${readyCount}/20 个 Skill 就绪（Gemini: ${gMode}）`);
    } catch (e) {
      setHealthMsg(`连接失败：${(e as Error).message}`);
    } finally {
      setTesting(false);
    }
  };

  const handleAddProfile = () => {
    if (!newName.trim()) return;
    const preset = CITY_PRESETS.find((c) => c.city === newCity) || CITY_PRESETS[0];
    const item: BirthProfile = {
      id: `p_${Date.now()}`,
      name: newName.trim(),
      gender: newGender,
      solar_date: newDate,
      time_str: newTime,
      city: preset.city,
      latitude: preset.lat,
      longitude: preset.lon,
      timezone: preset.tz,
    };
    const next = [...profiles, item];
    onSaveProfiles(next, item.id);
    setNewName("");
  };

  const handleDeleteProfile = (id: string) => {
    if (profiles.length <= 1) return;
    const next = profiles.filter((p) => p.id !== id);
    const nextActive = id === activeProfileId ? next[0].id : activeProfileId;
    onSaveProfiles(next, nextActive);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-panel border border-white/10 p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex gap-2">
            <button
              onClick={() => setTab("settings")}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
                tab === "settings" ? "bg-gold text-obsidian" : "bg-panelLight text-inkMuted"
              }`}
            >
              服务设置
            </button>
            <button
              onClick={() => setTab("profiles")}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
                tab === "profiles" ? "bg-gold text-obsidian" : "bg-panelLight text-inkMuted"
              }`}
            >
              生辰档案 ({profiles.length})
            </button>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-inkMuted hover:text-ink">
            <X className="w-5 h-5" />
          </button>
        </div>

        {tab === "settings" ? (
          <div className="space-y-4">
            <div>
              <label className="block text-xs text-inkMuted mb-1">后端服务地址（Base URL）</label>
              <input
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="http://192.168.1.100:8000"
                className="w-full rounded-xl bg-obsidian border border-white/10 px-3 py-2.5 text-sm text-ink focus:border-gold outline-none"
              />
              <p className="mt-1 text-xs text-inkMuted">
                手机连同局域网时填电脑局域网 IP（如 http://192.168.x.x:8000），或填海外服务器地址。
              </p>
            </div>

            <div>
              <label className="block text-xs text-inkMuted mb-1">私密口令（X-App-Token）</label>
              <input
                value={appToken}
                onChange={(e) => setAppToken(e.target.value)}
                placeholder="与后端 .env 的 APP_TOKEN 一致"
                className="w-full rounded-xl bg-obsidian border border-white/10 px-3 py-2.5 text-sm text-ink focus:border-gold outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-inkMuted mb-1.5">默认解读风格</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setDefaultTone("balanced")}
                  className={`py-2.5 rounded-xl text-sm border ${
                    defaultTone === "balanced"
                      ? "border-gold bg-gold/15 text-gold"
                      : "border-white/10 bg-obsidian text-inkMuted"
                  }`}
                >
                  平衡客观（默认）
                </button>
                <button
                  onClick={() => setDefaultTone("brutal_honest")}
                  className={`py-2.5 rounded-xl text-sm border ${
                    defaultTone === "brutal_honest"
                      ? "border-gold bg-gold/15 text-gold"
                      : "border-white/10 bg-obsidian text-inkMuted"
                  }`}
                >
                  纯挑短板不画饼
                </button>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={handleTestHealth}
                disabled={testing}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-panelLight border border-white/10 text-sm text-ink hover:border-gold/50"
              >
                <Wifi className="w-4 h-4 text-gold" />
                {testing ? "检测中..." : "测试连通性"}
              </button>
              <button
                onClick={handleSaveCfg}
                className="flex-1 py-2.5 rounded-xl bg-gold text-obsidian font-semibold text-sm"
              >
                保存配置
              </button>
            </div>

            {healthMsg && (
              <div className="rounded-xl bg-obsidian border border-gold/30 p-3 text-xs text-gold">
                {healthMsg}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              {profiles.map((p) => {
                const isActive = p.id === activeProfileId;
                return (
                  <div
                    key={p.id}
                    onClick={() => onSaveProfiles(profiles, p.id)}
                    className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer ${
                      isActive ? "border-gold bg-gold/10" : "border-white/10 bg-obsidian"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm text-ink">{p.name}</span>
                        <span className="text-xs px-1.5 py-0.5 rounded bg-panelLight text-inkMuted">
                          {p.gender === "male" ? "男" : "女"}
                        </span>
                        {isActive && <CheckCircle2 className="w-4 h-4 text-gold" />}
                      </div>
                      <div className="text-xs text-inkMuted mt-0.5">
                        {p.solar_date} {p.time_str} · {p.city} ({p.longitude.toFixed(1)}°E)
                      </div>
                    </div>
                    {profiles.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteProfile(p.id);
                        }}
                        className="p-1.5 text-inkMuted hover:text-red-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="border-t border-white/10 pt-4 space-y-3">
              <div className="text-xs font-medium text-gold">新增生辰档案（仅存本机）</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="姓名或备注（如：朋友A）"
                  className="rounded-xl bg-obsidian border border-white/10 px-3 py-2 text-sm text-ink outline-none focus:border-gold"
                />
                <select
                  value={newGender}
                  onChange={(e) => setNewGender(e.target.value as "male" | "female")}
                  className="rounded-xl bg-obsidian border border-white/10 px-3 py-2 text-sm text-ink outline-none"
                >
                  <option value="male">男</option>
                  <option value="female">女</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="rounded-xl bg-obsidian border border-white/10 px-2.5 py-2 text-xs text-ink"
                />
                <input
                  type="time"
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                  className="rounded-xl bg-obsidian border border-white/10 px-2.5 py-2 text-xs text-ink"
                />
                <select
                  value={newCity}
                  onChange={(e) => setNewCity(e.target.value)}
                  className="rounded-xl bg-obsidian border border-white/10 px-2.5 py-2 text-xs text-ink"
                >
                  {CITY_PRESETS.map((c) => (
                    <option key={c.city} value={c.city}>
                      {c.city}
                    </option>
                  ))}
                </select>
              </div>
              <button
                onClick={handleAddProfile}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-gold text-obsidian font-semibold text-sm"
              >
                <Plus className="w-4 h-4" />
                添加到本机档案
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
