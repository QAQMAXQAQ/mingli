import { SheetGrip } from "../components/SheetGrip";
import React, { useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Plus, Trash2, Wifi, X } from "lucide-react";
import { DateTimeCityPicker, type BirthTimeCityValue } from "../components/DateTimeCityPicker";
import { testLlmConnection } from "../services/llmClient";
import { LLM_PRESETS } from "../storage";
import type { AppSettings, BirthProfile, ScriptLocale, ToneMode } from "../types";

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
  const [llmProvider, setLlmProvider] = useState<"openai_compat" | "gemini">(settings.llmProvider);
  const [llmBaseUrl, setLlmBaseUrl] = useState(settings.llmBaseUrl);
  const [llmApiKey, setLlmApiKey] = useState(settings.llmApiKey);
  const [llmModel, setLlmModel] = useState(settings.llmModel);

  const [showVision, setShowVision] = useState(Boolean(settings.visionApiKey));
  const [visionBaseUrl, setVisionBaseUrl] = useState(settings.visionBaseUrl);
  const [visionApiKey, setVisionApiKey] = useState(settings.visionApiKey);
  const [visionModel, setVisionModel] = useState(settings.visionModel);

  const [defaultTone, setDefaultTone] = useState<ToneMode>(settings.defaultTone);
  const [language, setLanguage] = useState<ScriptLocale>(settings.language || "zh-CN");
  const [statusMsg, setStatusMsg] = useState("");
  const [testing, setTesting] = useState(false);

  // Profile editor
  const [newName, setNewName] = useState("");
  const [newGender, setNewGender] = useState<"male" | "female">("male");
  const [newBirth, setNewBirth] = useState<BirthTimeCityValue>({
    solar_date: "1995-08-15",
    time_str: "14:30",
    city: "北京",
    latitude: 39.9042,
    longitude: 116.4074,
    timezone: "Asia/Shanghai",
    use_true_solar_time: true,
  });

  const buildSettings = (overrideLang?: ScriptLocale): AppSettings => ({
    theme: settings.theme || "paper",
    language: overrideLang ?? language,
    llmProvider,
    llmBaseUrl: llmBaseUrl.trim() || "https://api.deepseek.com/v1",
    llmApiKey: llmApiKey.trim(),
    llmModel: llmModel.trim() || "deepseek-chat",
    visionBaseUrl: visionBaseUrl.trim(),
    visionApiKey: visionApiKey.trim(),
    visionModel: visionModel.trim(),
    defaultTone,
  });

  const handleSaveCfg = () => {
    onSaveSettings(buildSettings());
    setStatusMsg("已保存到手机本地（仅存本机，不上传任何服务器）");
  };

  const handleTest = async () => {
    onSaveSettings(buildSettings());
    setTesting(true);
    setStatusMsg("");
    try {
      const msg = await testLlmConnection();
      setStatusMsg(`✅ ${msg}`);
    } catch (e) {
      setStatusMsg(`❌ ${(e as Error).message}`);
    } finally {
      setTesting(false);
    }
  };

  const applyPreset = (p: (typeof LLM_PRESETS)[number]) => {
    setLlmProvider(p.provider);
    setLlmBaseUrl(p.baseUrl);
    setLlmModel(p.model);
  };

  const handleAddProfile = () => {
    if (!newName.trim()) return;
    const item: BirthProfile = {
      id: `p_${Date.now()}`,
      name: newName.trim(),
      gender: newGender,
      solar_date: newBirth.solar_date,
      time_str: newBirth.time_str,
      city: newBirth.city,
      latitude: newBirth.latitude,
      longitude: newBirth.longitude,
      timezone: newBirth.timezone,
      use_true_solar_time: newBirth.use_true_solar_time,
    };
    onSaveProfiles([...profiles, item], item.id);
    setNewName("");
  };

  const handleDeleteProfile = (id: string) => {
    if (profiles.length <= 1) return;
    const next = profiles.filter((p) => p.id !== id);
    onSaveProfiles(next, id === activeProfileId ? next[0].id : activeProfileId);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4 animate-backdrop-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-panel border border-line p-5 safe-bottom-sheet shadow-2xl animate-sheet-up"
      >
            <SheetGrip close={onClose} />
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setTab("settings")}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium border btn-press ${
                tab === "settings"
                  ? "bg-gold text-btnInk border-gold"
                  : "bg-panelLight text-inkMuted border-line hover:text-ink"
              }`}
            >
              大模型 API 设置
            </button>
            <button
              type="button"
              onClick={() => setTab("profiles")}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium border btn-press ${
                tab === "profiles"
                  ? "bg-gold text-btnInk border-gold"
                  : "bg-panelLight text-inkMuted border-line hover:text-ink"
              }`}
            >
              生辰档案 ({profiles.length})
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置弹窗"
            className="w-10 h-10 flex items-center justify-center rounded-xl text-inkMuted hover:text-ink hover:bg-panelLight shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {tab === "settings" ? (
          <div className="space-y-3.5">
            <div className="text-xs text-inkMuted bg-obsidian rounded-xl p-3 border border-line leading-relaxed">
              零后端模式：排盘、起卦、抽牌、古籍与提示词复制 100% 离线运行；仅在使用内置「AI 深度解读」、追问或视觉看相时，才由手机直连下方 API。
            </div>

            <div>
              <label className="block text-xs text-inkMuted mb-1.5">一键填入常用平台</label>
              <div className="flex flex-wrap gap-1.5">
                {LLM_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-obsidian border border-line text-[11px] text-ink hover:border-gold btn-press"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-inkMuted mb-1">API Key（DeepSeek / 千问 / 智谱 / Gemini）</label>
              <input
                type="password"
                value={llmApiKey}
                onChange={(e) => setLlmApiKey(e.target.value)}
                placeholder="粘贴你的 sk-... 或 Gemini API Key"
                className="w-full rounded-xl bg-obsidian border border-line px-3 py-2.5 text-sm text-ink focus:border-gold outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-inkMuted mb-1">接口协议</label>
                <select
                  value={llmProvider}
                  onChange={(e) => setLlmProvider(e.target.value as "openai_compat" | "gemini")}
                  className="w-full rounded-xl bg-obsidian border border-line px-2.5 py-2.5 text-xs text-ink"
                >
                  <option value="openai_compat">OpenAI 兼容（DeepSeek等）</option>
                  <option value="gemini">Google Gemini 原生</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-inkMuted mb-1">模型名称</label>
                <input
                  value={llmModel}
                  onChange={(e) => setLlmModel(e.target.value)}
                  placeholder="deepseek-chat"
                  className="w-full rounded-xl bg-obsidian border border-line px-2.5 py-2.5 text-xs text-ink outline-none focus:border-gold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-inkMuted mb-1">API Base URL（支持直连或中转）</label>
              <input
                value={llmBaseUrl}
                onChange={(e) => setLlmBaseUrl(e.target.value)}
                placeholder="https://api.deepseek.com/v1"
                className="w-full rounded-xl bg-obsidian border border-line px-3 py-2.5 text-xs text-ink outline-none focus:border-gold"
              />
            </div>

            {/* Optional separate Vision LLM for Kanxiang */}
            <div className="rounded-xl bg-obsidian border border-line overflow-hidden">
              <button
                type="button"
                onClick={() => setShowVision(!showVision)}
                className="w-full flex items-center justify-between px-3 py-3 text-xs text-gold"
              >
                <span className="text-left">独立视觉看相模型（选填：如主模型为 DeepSeek 时配置）</span>
                {showVision ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
              </button>
              {showVision && (
                <div className="p-3 pt-0 space-y-2">
                  <input
                    value={visionBaseUrl}
                    onChange={(e) => setVisionBaseUrl(e.target.value)}
                    placeholder="视觉 Base URL（如 https://dashscope.aliyuncs.com/compatible-mode/v1）"
                    className="w-full rounded-lg bg-panel border border-line px-2.5 py-2 text-xs text-ink outline-none"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="password"
                      value={visionApiKey}
                      onChange={(e) => setVisionApiKey(e.target.value)}
                      placeholder="视觉 API Key"
                      className="rounded-lg bg-panel border border-line px-2.5 py-2 text-xs text-ink outline-none"
                    />
                    <input
                      value={visionModel}
                      onChange={(e) => setVisionModel(e.target.value)}
                      placeholder="如 qwen-vl-max"
                      className="rounded-lg bg-panel border border-line px-2.5 py-2 text-xs text-ink outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs text-inkMuted mb-1.5">界面与解读语言（支持海外/港台繁体）</label>
              <div className="grid grid-cols-2 gap-2" data-no-i18n="true">
                <button
                  type="button"
                  onClick={() => {
                    setLanguage("zh-CN");
                    onSaveSettings(buildSettings("zh-CN"));
                  }}
                  className={`min-h-[40px] py-2 rounded-xl text-xs border btn-press ${
                    language === "zh-CN"
                      ? "border-gold bg-gold/15 text-gold font-semibold"
                      : "border-line bg-obsidian text-inkMuted hover:text-ink"
                  }`}
                >
                  简体中文
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLanguage("zh-TW");
                    onSaveSettings(buildSettings("zh-TW"));
                  }}
                  className={`min-h-[40px] py-2 rounded-xl text-xs border btn-press ${
                    language === "zh-TW"
                      ? "border-gold bg-gold/15 text-gold font-semibold"
                      : "border-line bg-obsidian text-inkMuted hover:text-ink"
                  }`}
                >
                  繁體中文（海外/港台）
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs text-inkMuted mb-1.5">默认解读风格</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDefaultTone("balanced")}
                  className={`min-h-[40px] py-2 rounded-xl text-xs border btn-press ${
                    defaultTone === "balanced" ? "border-gold bg-gold/15 text-gold font-medium" : "border-line bg-obsidian text-inkMuted"
                  }`}
                >
                  平衡客观（默认）
                </button>
                <button
                  type="button"
                  onClick={() => setDefaultTone("brutal_honest")}
                  className={`min-h-[40px] py-2 rounded-xl text-xs border btn-press ${
                    defaultTone === "brutal_honest" ? "border-gold bg-gold/15 text-gold font-medium" : "border-line bg-obsidian text-inkMuted"
                  }`}
                >
                  纯挑短板不画饼
                </button>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={handleTest}
                disabled={testing}
                className="flex-1 min-h-[44px] flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-panelLight border border-line text-sm text-ink btn-press disabled:opacity-60"
              >
                <Wifi className="w-4 h-4 text-gold" />
                {testing ? "测试中..." : "测试 API"}
              </button>
              <button
                type="button"
                onClick={handleSaveCfg}
                className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-gold text-btnInk font-semibold text-sm btn-press"
              >
                保存配置
              </button>
            </div>

            {statusMsg && (
              <div className="rounded-xl bg-obsidian border border-gold/30 p-3 text-xs text-gold">
                {statusMsg}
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
                      isActive ? "border-gold bg-gold/10" : "border-line bg-obsidian"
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

            <div className="border-t border-line pt-4 space-y-3">
              <div className="text-xs font-medium text-gold">新增生辰档案（仅存本机）</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="姓名或备注（如：朋友A）"
                  className="rounded-xl bg-obsidian border border-line px-3 py-2 text-sm text-ink outline-none focus:border-gold"
                />
                <select
                  value={newGender}
                  onChange={(e) => setNewGender(e.target.value as "male" | "female")}
                  className="rounded-xl bg-obsidian border border-line px-3 py-2 text-sm text-ink outline-none"
                >
                  <option value="male">男命</option>
                  <option value="female">女命</option>
                </select>
              </div>
              <DateTimeCityPicker value={newBirth} onChange={setNewBirth} />
              <button
                onClick={handleAddProfile}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-gold text-btnInk font-semibold text-sm"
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
