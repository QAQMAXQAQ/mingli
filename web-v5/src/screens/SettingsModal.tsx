import { SheetGrip } from "../components/SheetGrip";
import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, ChevronDown, ChevronRight, ChevronUp, Plus, Trash2, Wifi, X } from "lucide-react";
import { DateTimeCityPicker, type BirthTimeCityValue } from "../components/DateTimeCityPicker";
import { SettingsExtraGroups } from "../components/SettingsExtraGroups";
import { extractUrlHost, resolveProviderSwitchKey, testLlmConnection } from "../services/llmClient";
import { LLM_PRESETS, patchSettingsSafe, type StorageWriteResult } from "../storage";
import { useBackHandler } from "../utils/backHandler";
import { isValidIsoCalendarDate } from "../utils/dateTime";
import { resolveLocalDateTimeToUtc } from "../utils/timezoneUtils";
import type { AppSettings, BirthProfile, FontSizeScale, ScriptLocale, ToneMode } from "../types";

export type SettingsGroup = "appearance" | "chart" | "prompt" | "ai" | "data" | "about";

const SETTINGS_GROUPS: ReadonlyArray<{ id: SettingsGroup; label: string; desc: string }> = [
  { id: "appearance", label: "外观显示", desc: "主题、简繁中文与字体大小" },
  { id: "chart", label: "排盘偏好", desc: "真太阳时换算与生辰档案" },
  { id: "prompt", label: "提示词偏好", desc: "立场、表达、深度与引用策略" },
  { id: "ai", label: "AI 模型", desc: "主模型、视觉模型与连接测试" },
  { id: "data", label: "数据管理", desc: "本机数据概览与脱敏备份" },
  { id: "about", label: "关于", desc: "版本信息与离线隐私说明" },
];

const FONT_SIZE_OPTIONS: ReadonlyArray<{ value: FontSizeScale; label: string }> = [
  { value: "sm", label: "小" },
  { value: "md", label: "标准" },
  { value: "lg", label: "大" },
  { value: "xl", label: "特大" },
];

interface Props {
  initialTab?: "settings" | "profiles";
  initialGroup?: SettingsGroup | null;
  settings: AppSettings;
  profiles: BirthProfile[];
  activeProfileId: string;
  onSaveSettings: (s: AppSettings) => StorageWriteResult | void;
  onSaveProfiles: (list: BirthProfile[], activeId: string) => StorageWriteResult | void;
  onArchiveImported?: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<Props> = ({
  initialTab = "settings",
  initialGroup = null,
  settings,
  profiles,
  activeProfileId,
  onSaveSettings,
  onSaveProfiles,
  onArchiveImported,
  onClose,
}) => {
  const [tab, setTab] = useState<"settings" | "profiles">(initialTab);
  const [group, setGroup] = useState<SettingsGroup | null>(null);
  useEffect(() => {
    if (initialGroup) setGroup(initialGroup);
  }, [initialGroup]);
  useBackHandler(tab === "settings" && group !== null && group !== initialGroup, () => setGroup(null));
  const [llmProvider, setLlmProvider] = useState<"openai_compat" | "gemini">(settings.llmProvider);
  const [llmBaseUrl, setLlmBaseUrl] = useState(settings.llmBaseUrl);
  const [llmApiKey, setLlmApiKey] = useState(settings.llmApiKey);
  const [llmModel, setLlmModel] = useState(settings.llmModel);

  const [showVision, setShowVision] = useState(Boolean(settings.visionApiKey));
  const [visionBaseUrl, setVisionBaseUrl] = useState(settings.visionBaseUrl);
  const [visionApiKey, setVisionApiKey] = useState(settings.visionApiKey);
  const [visionModel, setVisionModel] = useState(settings.visionModel);
  const llmKeyHostRef = useRef<string>(settings.llmApiKey.trim() ? extractUrlHost(settings.llmBaseUrl) : "");
  const visionKeyHostRef = useRef<string>(settings.visionApiKey.trim() ? extractUrlHost(settings.visionBaseUrl) : "");

  const [defaultTone, setDefaultTone] = useState<ToneMode>(settings.defaultTone);
  const [language, setLanguage] = useState<ScriptLocale>(settings.language || "zh-CN");
  const [statusMsg, setStatusMsg] = useState("");
  const [profileErr, setProfileErr] = useState("");
  const [testing, setTesting] = useState(false);

  // Profile editor (supports both Add and inline Edit of existing profile contents)
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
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
    ...settings,
    theme: settings.theme || "paper",
    fontSize: settings.fontSize ?? "md",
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

  const handlePatch = (patch: Partial<AppSettings>) => {
    const res = patchSettingsSafe(patch);
    if (!res.ok) {
      setStatusMsg(`❌ ${res.error || "保存设置失败，请先在「隐私与数据管理」完成事务恢复。"}`);
      return;
    }
    const saved = onSaveSettings(res.list);
    if (saved && !saved.ok) {
      setStatusMsg(`❌ ${saved.error || "保存设置失败，原有配置保持不变。"}`);
    }
  };

  const handleSaveCfg = () => {
    const res = onSaveSettings(buildSettings());
    if (res && !res.ok) {
      setStatusMsg(`❌ ${res.error || "保存配置失败，原有配置保持不变。"}`);
      return;
    }
    setStatusMsg("已保存到手机本地（仅存本机，不上传任何服务器）");
  };

  const handleTest = async () => {
    // B02: 临时测试不提前保存草稿，关闭弹窗时原有效配置不受影响
    setTesting(true);
    setStatusMsg("");
    try {
      const msg = await testLlmConnection(buildSettings());
      setStatusMsg(`✅ ${msg}（如需启用请点击「保存配置」）`);
    } catch (e) {
      setStatusMsg(`❌ ${(e as Error).message}`);
    } finally {
      setTesting(false);
    }
  };

  const applyPreset = (p: (typeof LLM_PRESETS)[number]) => {
    const { apiKey, cleared } = resolveProviderSwitchKey(
      { provider: llmProvider, baseUrl: llmBaseUrl, apiKey: llmApiKey, boundHost: llmKeyHostRef.current },
      { provider: p.provider, baseUrl: p.baseUrl }
    );
    setLlmProvider(p.provider);
    setLlmBaseUrl(p.baseUrl);
    setLlmModel(p.model);
    if (cleared) {
      setLlmApiKey(apiKey);
      llmKeyHostRef.current = "";
      setStatusMsg("已切换服务商域名，为防止密钥误发已清空原 API Key，请填入新平台密钥。");
    }
  };

  const handleStartEditProfile = (p: BirthProfile) => {
    setProfileErr("");
    setEditingProfileId(p.id);
    setNewName(p.name);
    setNewGender(p.gender);
    setNewBirth({
      solar_date: p.solar_date,
      time_str: p.time_str,
      city: p.city,
      latitude: p.latitude,
      longitude: p.longitude,
      timezone: p.timezone,
      dst_preference: p.dst_preference,
      use_true_solar_time: p.use_true_solar_time !== false,
    });
  };

  const handleSaveProfileForm = () => {
    setProfileErr("");
    if (!newName.trim()) {
      setProfileErr("请填写档案姓名或备注。");
      return;
    }
    if (!isValidIsoCalendarDate(newBirth.solar_date)) {
      setProfileErr("出生日期无效，请输入真实存在的公历日期（YYYY-MM-DD，例如 2024-02-29）。");
      return;
    }
    const tzCheck = resolveLocalDateTimeToUtc({
      solarDate: newBirth.solar_date,
      timeStr: newBirth.time_str,
      timeZone: newBirth.timezone,
      disambiguation: newBirth.dst_preference ?? "reject",
    });
    if (!tzCheck.ok) {
      setProfileErr(tzCheck.error);
      return;
    }
    if (editingProfileId) {
      const updatedList = profiles.map((p) =>
        p.id === editingProfileId
          ? {
              ...p,
              name: newName.trim(),
              gender: newGender,
              solar_date: newBirth.solar_date,
              time_str: newBirth.time_str,
              city: newBirth.city,
              latitude: newBirth.latitude,
              longitude: newBirth.longitude,
              timezone: newBirth.timezone,
              dst_preference: newBirth.dst_preference,
              use_true_solar_time: newBirth.use_true_solar_time,
            }
          : p
      );
      const res = onSaveProfiles(updatedList, activeProfileId);
      if (res && !res.ok) {
        setProfileErr(res.error || "保存生辰档案失败，请先在「隐私与数据管理」完成事务恢复。");
        return;
      }
      setEditingProfileId(null);
      setNewName("");
      return;
    }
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
      dst_preference: newBirth.dst_preference,
      use_true_solar_time: newBirth.use_true_solar_time,
    };
    const res = onSaveProfiles([...profiles, item], item.id);
    if (res && !res.ok) {
      setProfileErr(res.error || "新增生辰档案失败，请先在「隐私与数据管理」完成事务恢复。");
      return;
    }
    setNewName("");
  };

  const handleDeleteProfile = (id: string) => {
    if (profiles.length <= 1) return;
    const next = profiles.filter((p) => p.id !== id);
    const res = onSaveProfiles(next, id === activeProfileId ? next[0].id : activeProfileId);
    if (res && !res.ok) {
      setProfileErr(res.error || "删除生辰档案失败，请先在「隐私与数据管理」完成事务恢复。");
    }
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
              onClick={() => { setTab("settings"); setGroup(null); }}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium border btn-press ${
                tab === "settings"
                  ? "bg-gold text-btnInk border-gold"
                  : "bg-panelLight text-inkMuted border-line hover:text-ink"
              }`}
            >
              显示与模型设置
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

        {tab === "settings" && group !== "ai" && statusMsg.startsWith("❌") && (
          <div
            data-testid="v5-settings-write-error"
            className="mb-3 rounded-xl bg-[#c83e37]/10 border border-[#c83e37]/40 p-3 text-xs text-[#c83e37] leading-relaxed"
          >
            {statusMsg}
          </div>
        )}

        {tab === "settings" ? (
          <div className="space-y-3.5">
            {group === null ? (
              /* V3 设置首页：仅展示六分组入口，不平铺字号等二级内容 */
              <nav aria-label="设置分组菜单" className="space-y-2">
                {SETTINGS_GROUPS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGroup(g.id)}
                    className="w-full flex items-center justify-between gap-3 rounded-2xl border border-line bg-obsidian px-4 py-3.5 text-left hover:border-gold/60 btn-press"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-ink">{g.label}</div>
                      <div className="text-xs text-inkMuted mt-0.5 truncate">{g.desc}</div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-inkMuted shrink-0" />
                  </button>
                ))}
              </nav>
            ) : (
              <div className="flex items-center gap-2 pb-1 border-b border-line/70">
                <button
                  type="button"
                  onClick={() => setGroup(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-obsidian border border-line text-xs font-medium text-ink hover:border-gold btn-press"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>返回设置</span>
                </button>
                <span className="text-sm font-semibold text-gold">
                  {SETTINGS_GROUPS.find((x) => x.id === group)?.label}
                </span>
              </div>
            )}

            {group === "appearance" && (
              <div className="space-y-3">
                <section aria-label="主题与文字" className="rounded-2xl border border-line bg-obsidian p-3.5 space-y-2.5">
                  <div className="text-xs font-semibold text-ink">主题与简繁切换</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: "paper", label: "宣纸浅色" },
                        { id: "obsidian", label: "曜石深色" },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handlePatch({ theme: t.id })}
                        className={`min-h-[40px] rounded-xl text-xs font-medium border btn-press ${
                          (settings.theme || "paper") === t.id
                            ? "bg-gold text-btnInk border-gold"
                            : "bg-panel text-ink border-line"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: "zh-CN", label: "简体中文" },
                        { id: "zh-TW", label: "繁體中文" },
                      ] as const
                    ).map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => {
                          setLanguage(l.id);
                          handlePatch({ language: l.id });
                        }}
                        className={`min-h-[40px] rounded-xl text-xs font-medium border btn-press ${
                          (settings.language || "zh-CN") === l.id
                            ? "bg-gold/15 text-gold border-gold font-semibold"
                            : "bg-panel text-ink border-line"
                        }`}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                </section>

                <section aria-label="字体大小" className="rounded-2xl border border-line bg-obsidian p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-sm text-ink">字体大小</h3>
                    <span className="text-xs text-inkMuted truncate">
                      当前：{FONT_SIZE_OPTIONS.find((o) => o.value === (settings.fontSize ?? "md"))?.label ?? "标准"} · 自动保存
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="选择字号">
                    {FONT_SIZE_OPTIONS.map(({ value, label }) => {
                      const active = (settings.fontSize ?? "md") === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handlePatch({ fontSize: value })}
                          className={`min-h-[44px] px-1.5 rounded-xl text-sm font-medium whitespace-nowrap btn-press ${
                            active
                              ? "bg-gold text-btnInk shadow-sm"
                              : "bg-panel text-ink border border-line hover:border-gold/50"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="rounded-xl bg-panel border border-line/80 p-3 space-y-1.5">
                    <p className="font-cn-serif text-base font-semibold leading-relaxed text-ink">
                      天地有四时，春生夏长，秋收冬藏。
                    </p>
                    <p className="text-xs leading-relaxed text-inkMuted">
                      即时预览：古籍原文、命盘正文与 AI 解读将同步缩放，页头与底栏自动防挤压。
                    </p>
                  </div>
                </section>
              </div>
            )}

            {(group === "chart" || group === "prompt" || group === "data" || group === "about") && (
              <SettingsExtraGroups
                group={group}
                settings={settings}
                profileCount={profiles.length}
                onPatchSettings={handlePatch}
                onJumpProfiles={() => setTab("profiles")}
                onArchiveImported={onArchiveImported}
              />
            )}

            {group === "ai" && (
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
                onChange={(e) => {
                  const val = e.target.value;
                  setLlmApiKey(val);
                  llmKeyHostRef.current = val.trim() ? extractUrlHost(llmBaseUrl) : "";
                }}
                placeholder="粘贴你的 sk-... 或 Gemini API Key"
                className="w-full rounded-xl bg-obsidian border border-line px-3 py-2.5 text-sm text-ink focus:border-gold outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-inkMuted mb-1">接口协议</label>
                <select
                  value={llmProvider}
                  onChange={(e) => {
                    const nextProvider = e.target.value as "openai_compat" | "gemini";
                    const { apiKey, cleared } = resolveProviderSwitchKey(
                      { provider: llmProvider, baseUrl: llmBaseUrl, apiKey: llmApiKey, boundHost: llmKeyHostRef.current },
                      { provider: nextProvider, baseUrl: llmBaseUrl }
                    );
                    setLlmProvider(nextProvider);
                    if (cleared) {
                      setLlmApiKey(apiKey);
                      llmKeyHostRef.current = "";
                      setStatusMsg("已切换接口协议，为防止密钥误发已清空原 API Key，请填入对应平台密钥。");
                    }
                  }}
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
                onChange={(e) => {
                  const nextUrl = e.target.value;
                  const { apiKey, cleared } = resolveProviderSwitchKey(
                    { provider: llmProvider, baseUrl: llmBaseUrl, apiKey: llmApiKey, boundHost: llmKeyHostRef.current },
                    { provider: llmProvider, baseUrl: nextUrl }
                  );
                  setLlmBaseUrl(nextUrl);
                  if (cleared) {
                    setLlmApiKey(apiKey);
                    llmKeyHostRef.current = "";
                    setStatusMsg("检测到 API 域名变更，为防止密钥误发已清空原 API Key，请重新确认密钥。");
                  }
                }}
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
                    onChange={(e) => {
                      const nextUrl = e.target.value;
                      const { apiKey, cleared } = resolveProviderSwitchKey(
                        { provider: "openai_compat", baseUrl: visionBaseUrl, apiKey: visionApiKey, boundHost: visionKeyHostRef.current },
                        { provider: "openai_compat", baseUrl: nextUrl }
                      );
                      setVisionBaseUrl(nextUrl);
                      if (cleared) {
                        setVisionApiKey(apiKey);
                        visionKeyHostRef.current = "";
                        setStatusMsg("检测到独立视觉域名变更，为防止密钥误发已清空原视觉 API Key。");
                      }
                    }}
                    placeholder="视觉 Base URL（如 https://dashscope.aliyuncs.com/compatible-mode/v1）"
                    className="w-full rounded-lg bg-panel border border-line px-2.5 py-2 text-xs text-ink outline-none"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="password"
                      value={visionApiKey}
                      onChange={(e) => {
                        const val = e.target.value;
                        setVisionApiKey(val);
                        visionKeyHostRef.current = val.trim() ? extractUrlHost(visionBaseUrl) : "";
                      }}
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
                    data-testid={`v5-profile-row-${p.id}`}
                    onClick={() => {
                      setProfileErr("");
                      const res = onSaveProfiles(profiles, p.id);
                      if (res && !res.ok) {
                        setProfileErr(res.error || "切换当前生辰档案失败，请先完成事务恢复。");
                      }
                    }}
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
                        {p.solar_date} {p.time_str} · {p.city} ({p.latitude.toFixed(1)}°, {p.longitude.toFixed(1)}° · {p.timezone}
                        {p.dst_preference === "earlier"
                          ? " · 重叠第一次"
                          : p.dst_preference === "later"
                          ? " · 重叠第二次"
                          : ""}
                        )
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        data-testid={`v5-profile-edit-${p.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartEditProfile(p);
                        }}
                        className="px-2 py-1 rounded-lg bg-panel border border-line text-[11px] text-gold hover:border-gold"
                      >
                        编辑
                      </button>
                      {profiles.length > 1 && (
                        <button
                          type="button"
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
                  </div>
                );
              })}
            </div>

            <div className="border-t border-line pt-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-medium text-gold">
                  {editingProfileId ? "编辑已有生辰档案（修改后合参将重新排盘）" : "新增生辰档案（仅存本机）"}
                </div>
                {editingProfileId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProfileId(null);
                      setNewName("");
                    }}
                    className="text-[11px] text-inkMuted hover:text-ink"
                  >
                    取消编辑
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  data-testid="v5-profile-name-input"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="姓名或备注（如：朋友A）"
                  className="rounded-xl bg-obsidian border border-line px-3 py-2 text-sm text-ink outline-none focus:border-gold"
                />
                <select
                  data-testid="v5-profile-gender-select"
                  value={newGender}
                  onChange={(e) => setNewGender(e.target.value as "male" | "female")}
                  className="rounded-xl bg-obsidian border border-line px-3 py-2 text-sm text-ink outline-none"
                >
                  <option value="male">男命</option>
                  <option value="female">女命</option>
                </select>
              </div>
              <DateTimeCityPicker
                value={newBirth}
                onChange={(next) => {
                  setProfileErr("");
                  setNewBirth(next);
                }}
              />
              {profileErr && (
                <div
                  data-testid="v5-profile-time-error"
                  className="rounded-xl bg-[#c83e37]/10 border border-[#c83e37]/40 p-2.5 text-xs text-[#c83e37]"
                >
                  {profileErr}
                </div>
              )}
              <button
                type="button"
                data-testid={editingProfileId ? "v5-profile-save-edit-btn" : "v5-profile-add-btn"}
                onClick={handleSaveProfileForm}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-gold text-btnInk font-semibold text-sm"
              >
                <Plus className="w-4 h-4" />
                {editingProfileId ? "保存档案修改" : "添加到本机档案"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
