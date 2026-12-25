import type {
  AppSettings,
  BirthProfile,
  FontSizeScale,
  ReaderAnnotation,
  ReaderBookmark,
  ReaderProgress,
  ReportSession,
  UserPromptTemplate,
} from "./types";
import { detectDefaultLocale } from "./utils/i18nScript";

const VALID_FONT_SIZES = new Set<FontSizeScale>(["sm", "md", "lg", "xl"]);

const KEY_SETTINGS = "shushu_direct_settings_v2";
const KEY_PROFILES = "shushu_profiles_v1";
const KEY_ACTIVE_PROFILE = "shushu_active_profile_v1";
const KEY_HISTORY = "shushu_history_v1";
const KEY_MODULE_DIRECTIONS = "shushu_module_directions_v2";
const KEY_PROMPT_TEMPLATES = "shushu_prompt_templates_v2";
const KEY_READER_PROGRESS = "shushu_reader_progress_v2";
const KEY_READER_BOOKMARKS = "shushu_reader_bookmarks_v2";
const KEY_READER_ANNOTATIONS = "shushu_reader_annotations_v2";

export const LLM_PRESETS = [
  {
    name: "DeepSeek 官方（推荐·国内直连）",
    provider: "openai_compat" as const,
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
  },
  {
    name: "DeepSeek R1 深度推理",
    provider: "openai_compat" as const,
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-reasoner",
  },
  {
    name: "通义千问（支持视觉看相）",
    provider: "openai_compat" as const,
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model: "qwen-vl-max",
  },
  {
    name: "智谱 GLM（支持视觉看相）",
    provider: "openai_compat" as const,
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    model: "glm-4v-plus",
  },
  {
    name: "Google Gemini 官方",
    provider: "gemini" as const,
    baseUrl: "https://generativelanguage.googleapis.com",
    model: "gemini-4-hydrogen",
  },
];

export const CITY_PRESETS: Array<{ city: string; lat: number; lon: number; tz: string }> = [
  { city: "北京", lat: 39.9042, lon: 116.4074, tz: "Asia/Shanghai" },
  { city: "上海", lat: 31.2304, lon: 121.4737, tz: "Asia/Shanghai" },
  { city: "广州", lat: 23.1291, lon: 113.2644, tz: "Asia/Shanghai" },
  { city: "深圳", lat: 22.5431, lon: 114.0579, tz: "Asia/Shanghai" },
  { city: "成都", lat: 30.5728, lon: 104.0668, tz: "Asia/Shanghai" },
  { city: "重庆", lat: 29.563, lon: 106.5516, tz: "Asia/Shanghai" },
  { city: "杭州", lat: 30.2741, lon: 120.1551, tz: "Asia/Shanghai" },
  { city: "西安", lat: 34.3416, lon: 108.9398, tz: "Asia/Shanghai" },
  { city: "武汉", lat: 30.5928, lon: 114.3055, tz: "Asia/Shanghai" },
  { city: "台北", lat: 25.033, lon: 121.5654, tz: "Asia/Taipei" },
  { city: "香港", lat: 22.3193, lon: 114.1694, tz: "Asia/Hong_Kong" },
];

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "paper",
  language: detectDefaultLocale(),
  fontSize: "md",
  llmProvider: "openai_compat",
  llmBaseUrl: "https://api.deepseek.com/v1",
  llmApiKey: "",
  llmModel: "deepseek-chat",
  visionBaseUrl: "",
  visionApiKey: "",
  visionModel: "",
  defaultTone: "balanced",
};

export const DEFAULT_PROFILES: BirthProfile[] = [
  {
    id: "default-self",
    name: "我的档案",
    gender: "male",
    solar_date: "1995-08-15",
    time_str: "14:30",
    city: "北京",
    latitude: 39.9042,
    longitude: 116.4074,
    timezone: "Asia/Shanghai",
    use_true_solar_time: true,
  },
];

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEY_SETTINGS);
    if (!raw) return DEFAULT_SETTINGS;
    const merged = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } as AppSettings;
    if (!merged.fontSize || !VALID_FONT_SIZES.has(merged.fontSize)) {
      merged.fontSize = "md";
    }
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(s: AppSettings): void {
  localStorage.setItem(KEY_SETTINGS, JSON.stringify(s));
}

export function loadProfiles(): BirthProfile[] {
  try {
    const raw = localStorage.getItem(KEY_PROFILES);
    if (!raw) return DEFAULT_PROFILES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_PROFILES;
  } catch {
    return DEFAULT_PROFILES;
  }
}

export function saveProfiles(profiles: BirthProfile[]): void {
  localStorage.setItem(KEY_PROFILES, JSON.stringify(profiles));
}

export function loadActiveProfileId(profiles: BirthProfile[]): string {
  const saved = localStorage.getItem(KEY_ACTIVE_PROFILE);
  if (saved && profiles.some((p) => p.id === saved)) return saved;
  return profiles[0].id;
}

export function saveActiveProfileId(id: string): void {
  localStorage.setItem(KEY_ACTIVE_PROFILE, id);
}

export function loadHistory(): ReportSession[] {
  try {
    const raw = localStorage.getItem(KEY_HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export interface SaveHistoryResult {
  ok: boolean;
  skipped?: boolean;
  code?: "quota_exceeded" | "storage_error";
  error?: string;
}

export function saveHistoryItem(
  session: ReportSession,
  options?: { onlyIfExists?: boolean }
): SaveHistoryResult {
  // Privacy red line & WebView 5MB quota protection:
  // Never persist private face/palm photos or large canvas base64 blobs into localStorage.
  // (Tarot card artwork loads directly from offline ./tarot/*.webp assets.)
  const sanitized: ReportSession = { ...session, imagesBase64: [] };
  const existing = loadHistory();
  if (options?.onlyIfExists && !existing.some((item) => item.id === sanitized.id)) {
    return { ok: true, skipped: true };
  }
  const list = existing.filter((item) => item.id !== sanitized.id);
  const next = [sanitized, ...list].slice(0, 40);
  try {
    localStorage.setItem(KEY_HISTORY, JSON.stringify(next));
    return { ok: true };
  } catch (e) {
    const isQuota =
      e instanceof DOMException &&
      (e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED");
    // B03: 严禁在配额耗尽时静默删除旧历史记录，保持原有数据完整并明确提示用户
    return {
      ok: false,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota
        ? "本机存储空间已满，未删除旧记录；本次更新未写入历史，请清理部分旧记录后重试。"
        : "写入本机历史失败，原有记录保持不变。",
    };
  }
}

export function deleteHistoryItem(id: string): ReportSession[] {
  const next = loadHistory().filter((item) => item.id !== id);
  localStorage.setItem(KEY_HISTORY, JSON.stringify(next));
  return next;
}

/** U05: 按模块记忆用户勾选的分析方向（不破坏旧偏好） */
export function loadModuleDirections(skillId: string): string[] | null {
  try {
    const raw = localStorage.getItem(KEY_MODULE_DIRECTIONS);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, unknown>;
    const list = map?.[skillId];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : null;
  } catch {
    return null;
  }
}

export function saveModuleDirections(skillId: string, directions: string[]): void {
  try {
    const raw = localStorage.getItem(KEY_MODULE_DIRECTIONS);
    const map: Record<string, string[]> = raw ? JSON.parse(raw) : {};
    map[skillId] = directions;
    localStorage.setItem(KEY_MODULE_DIRECTIONS, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

/** U08: 个人提示词模板本地持久化 */
export function loadUserPromptTemplates(): UserPromptTemplate[] {
  try {
    const raw = localStorage.getItem(KEY_PROMPT_TEMPLATES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUserPromptTemplate(tpl: UserPromptTemplate): UserPromptTemplate[] {
  const next = [tpl, ...loadUserPromptTemplates().filter((t) => t.id !== tpl.id)].slice(0, 20);
  try {
    localStorage.setItem(KEY_PROMPT_TEMPLATES, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function deleteUserPromptTemplate(id: string): UserPromptTemplate[] {
  const next = loadUserPromptTemplates().filter((t) => t.id !== id);
  try {
    localStorage.setItem(KEY_PROMPT_TEMPLATES, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

/** U11: 古籍阅读进度持久化 */
export function loadReaderProgress(bookId: string): ReaderProgress | null {
  try {
    const raw = localStorage.getItem(KEY_READER_PROGRESS);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, ReaderProgress>;
    return map?.[bookId] ?? null;
  } catch {
    return null;
  }
}

export function saveReaderProgress(progress: ReaderProgress): void {
  try {
    const raw = localStorage.getItem(KEY_READER_PROGRESS);
    const map: Record<string, ReaderProgress> = raw ? JSON.parse(raw) : {};
    map[progress.bookId] = progress;
    localStorage.setItem(KEY_READER_PROGRESS, JSON.stringify(map));
  } catch {
    // ignore
  }
}

/** U11: 古籍书签持久化 */
export function loadReaderBookmarks(): ReaderBookmark[] {
  try {
    const raw = localStorage.getItem(KEY_READER_BOOKMARKS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toggleReaderBookmark(item: ReaderBookmark): { list: ReaderBookmark[]; added: boolean } {
  const existing = loadReaderBookmarks();
  const exists = existing.some((b) => b.id === item.id);
  const next = exists ? existing.filter((b) => b.id !== item.id) : [item, ...existing].slice(0, 60);
  try {
    localStorage.setItem(KEY_READER_BOOKMARKS, JSON.stringify(next));
  } catch {
    // ignore
  }
  return { list: next, added: !exists };
}

/** U11: 古籍划线/摘录批注持久化 */
export function loadReaderAnnotations(bookId?: string): ReaderAnnotation[] {
  try {
    const raw = localStorage.getItem(KEY_READER_ANNOTATIONS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list: ReaderAnnotation[] = Array.isArray(parsed) ? parsed : [];
    return bookId ? list.filter((a) => a.bookId === bookId) : list;
  } catch {
    return [];
  }
}

export function saveReaderAnnotation(item: ReaderAnnotation): ReaderAnnotation[] {
  const next = [item, ...loadReaderAnnotations().filter((a) => a.id !== item.id)].slice(0, 100);
  try {
    localStorage.setItem(KEY_READER_ANNOTATIONS, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function deleteReaderAnnotation(id: string): ReaderAnnotation[] {
  const next = loadReaderAnnotations().filter((a) => a.id !== id);
  try {
    localStorage.setItem(KEY_READER_ANNOTATIONS, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

/** U12: 局部安全更新设置，避免修改外观/提示词偏好时覆盖无关 API 配置 */
export function patchSettings(patch: Partial<AppSettings>): AppSettings {
  const merged: AppSettings = { ...loadSettings(), ...patch };
  saveSettings(merged);
  return merged;
}

/** U12: 导出本机脱敏数据快照（不含任何 API Key 与私密照片） */
export function exportSanitizedBackupJson(): string {
  const s = loadSettings();
  const safeSettings = { ...s, llmApiKey: "", visionApiKey: "" };
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      version: "v2",
      settings: safeSettings,
      profiles: loadProfiles(),
      templates: loadUserPromptTemplates(),
      bookmarks: loadReaderBookmarks(),
      annotations: loadReaderAnnotations(),
      historyCount: loadHistory().length,
    },
    null,
    2
  );
}
