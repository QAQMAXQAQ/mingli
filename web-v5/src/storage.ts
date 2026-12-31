import type {
  AppMode,
  AppSettings,
  BirthProfile,
  FontSizeScale,
  QuestionDraft,
  ReaderAnnotation,
  ReaderBookmark,
  ReaderProgress,
  ReportReviewRecord,
  ReportReviewStatus,
  ReportSession,
  ReviewReminderRecord,
  UserPromptTemplate,
} from "./types";
import { detectDefaultLocale } from "./utils/i18nScript";
import { isValidIsoCalendarDate } from "./utils/dateTime";
import {
  ARCHIVE_TX_JOURNAL_KEY,
  KEY_ACTIVE_PROFILE,
  KEY_APP_MODE,
  KEY_FAVORITE_REPORTS,
  KEY_FAVORITE_SKILLS,
  KEY_HISTORY,
  KEY_MODULE_DIRECTIONS,
  KEY_PROFILES,
  KEY_PROMPT_TEMPLATES,
  KEY_QUESTION_DRAFT,
  KEY_READER_ANNOTATIONS,
  KEY_READER_BOOKMARKS,
  KEY_READER_PROGRESS,
  KEY_REPORT_REVIEWS,
  KEY_REVIEW_REMINDERS,
  KEY_SETTINGS,
  V5_ARCHIVE_STORAGE_KEYS,
} from "./storageKeys";
import {
  executeArchiveTransaction,
  hasBlockingArchiveTransaction,
} from "./services/archiveTransactionService";

export { ARCHIVE_TX_JOURNAL_KEY, V5_ARCHIVE_STORAGE_KEYS };

const VALID_FONT_SIZES = new Set<FontSizeScale>(["sm", "md", "lg", "xl"]);

const PENDING_TX_WRITE_BLOCK_MSG =
  "检测到未恢复的异常事务日志，为防止新写入随后被旧快照回退，已暂停写入；请先在「隐私与数据管理」完成事务恢复。";

const VALID_REVIEW_STATUSES = new Set<ReportReviewStatus>([
  "helpful",
  "partially_matched",
  "different_from_reality",
  "not_happened_yet",
]);

function isQuotaError(e: unknown): boolean {
  return (
    e instanceof DOMException &&
    (e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED")
  );
}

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
  preferredAiChannel: "external_copy",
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
    if (merged.preferredAiChannel !== "external_copy" && merged.preferredAiChannel !== "builtin_key") {
      merged.preferredAiChannel = "external_copy";
    }
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export interface StorageWriteResult {
  ok: boolean;
  code?: "quota_exceeded" | "storage_error" | "invalid_input" | "pending_transaction_recovery" | "id_conflict";
  error?: string;
}

export function saveSettings(s: AppSettings): StorageWriteResult {
  if (hasBlockingArchiveTransaction()) {
    return {
      ok: false,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
    };
  }
  try {
    localStorage.setItem(KEY_SETTINGS, JSON.stringify(s));
    return { ok: true };
  } catch (e) {
    const isQuota = isQuotaError(e);
    return {
      ok: false,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota
        ? "本机存储空间已满，未能保存设置，原有配置保持不变。"
        : "写入本机设置失败，原有配置保持不变。",
    };
  }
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

export function saveProfiles(profiles: BirthProfile[]): StorageWriteResult {
  if (hasBlockingArchiveTransaction()) {
    return {
      ok: false,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
    };
  }
  try {
    localStorage.setItem(KEY_PROFILES, JSON.stringify(profiles));
    return { ok: true };
  } catch (e) {
    const isQuota = isQuotaError(e);
    return {
      ok: false,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota
        ? "本机存储空间已满，未能保存生辰档案，原有档案保持不变。"
        : "写入本机生辰档案失败，原有档案保持不变。",
    };
  }
}

export function loadActiveProfileId(profiles: BirthProfile[]): string {
  const saved = localStorage.getItem(KEY_ACTIVE_PROFILE);
  if (saved && profiles.some((p) => p.id === saved)) return saved;
  return profiles[0].id;
}

export function saveActiveProfileId(id: string): StorageWriteResult {
  if (hasBlockingArchiveTransaction()) {
    return {
      ok: false,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
    };
  }
  try {
    localStorage.setItem(KEY_ACTIVE_PROFILE, id);
    return { ok: true };
  } catch (e) {
    const isQuota = isQuotaError(e);
    return {
      ok: false,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota
        ? "本机存储空间已满，未能切换当前生辰档案。"
        : "写入当前生辰档案失败，原选择保持不变。",
    };
  }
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
  code?: "quota_exceeded" | "storage_error" | "invalid_input" | "pending_transaction_recovery" | "id_conflict";
  error?: string;
}

export interface StorageMutationResult<T> {
  ok: boolean;
  list: T;
  code?: "quota_exceeded" | "storage_error" | "invalid_input" | "pending_transaction_recovery" | "id_conflict";
  error?: string;
  warning?: string;
  rolledBack?: boolean;
  rollbackFailed?: boolean;
  recoveryJournalPersisted?: boolean;
  cleanupFailed?: boolean;
  unrestoredKeys?: string[];
}

function stableJsonForIdentity(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableJsonForIdentity(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJsonForIdentity(obj[k])}`).join(",")}}`;
}

/**
 * 判定同 ID 写入是否属于同一份报告的正常编辑/追问/AI重试，
 * 防止把不同新事件（问题、术数、创建时间或盘面变化）误当成旧事件覆盖并继承旧提醒/复盘/收藏。
 */
function isSameReportIdentity(prev: ReportSession, next: ReportSession): boolean {
  if (prev.skillId !== next.skillId) return false;
  if ((prev.question || "").trim() !== (next.question || "").trim()) return false;
  if (prev.createdAt && next.createdAt && prev.createdAt !== next.createdAt) return false;
  if (stableJsonForIdentity(prev.contextJson ?? {}) !== stableJsonForIdentity(next.contextJson ?? {})) {
    return false;
  }
  return true;
}

export function saveHistoryItem(
  session: ReportSession,
  options?: { onlyIfExists?: boolean }
): SaveHistoryResult {
  if (hasBlockingArchiveTransaction()) {
    return {
      ok: false,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
    };
  }
  // Privacy red line & WebView quota protection:
  // Never persist private face/palm photos or large canvas base64 blobs into localStorage.
  // (Tarot card artwork loads directly from offline ./tarot/*.webp assets.)
  const sanitized: ReportSession = { ...session, imagesBase64: [] };
  const existing = loadHistory();
  const prev = existing.find((item) => item.id === sanitized.id);
  if (options?.onlyIfExists && !prev) {
    return { ok: true, skipped: true };
  }
  if (prev && !isSameReportIdentity(prev, sanitized)) {
    return {
      ok: false,
      code: "id_conflict",
      error:
        "检测到与现有报告同 ID 但属于不同事件（问题、术数、创建时间或盘面不一致），已阻止覆盖以防误继承旧收藏、复盘或提醒。",
    };
  }
  const list = existing.filter((item) => item.id !== sanitized.id);
  // V5-S8.1: 严禁静默截断（如 slice(0, 40)），保留全部历史记录；容量不足时明确拒绝并保持原数据不变
  const next = [sanitized, ...list];
  try {
    localStorage.setItem(KEY_HISTORY, JSON.stringify(next));
    return { ok: true };
  } catch (e) {
    const isQuota = isQuotaError(e);
    // B03 / V5-S8.1: 严禁在配额耗尽时静默删除旧历史记录，保持原有数据完整并明确提示用户
    return {
      ok: false,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota
        ? "本机存储空间已满，未删除旧记录；本次更新未写入历史，请清理部分旧记录后重试。"
        : "写入本机历史失败，原有记录保持不变。",
    };
  }
}

export function deleteHistoryItemSafe(id: string): StorageMutationResult<ReportSession[]> {
  const keys = [
    KEY_HISTORY,
    KEY_FAVORITE_REPORTS,
    KEY_REPORT_REVIEWS,
    KEY_REVIEW_REMINDERS,
  ] as const;

  const prevHistory = loadHistory();
  const nextHistory = prevHistory.filter((item) => item.id !== id);
  const nextFavReports = loadFavoriteReports().filter((rid) => rid !== id);
  const nextReviews = loadReportReviews().filter((r) => r.reportId !== id);
  const nextReminders = loadReviewReminders().filter((r) => r.reportId !== id);

  const tx = executeArchiveTransaction({
    operation: "delete_report",
    targetKeys: keys,
    writes: [
      [KEY_HISTORY, JSON.stringify(nextHistory)],
      [KEY_FAVORITE_REPORTS, JSON.stringify(nextFavReports)],
      [KEY_REPORT_REVIEWS, JSON.stringify(nextReviews)],
      [KEY_REVIEW_REMINDERS, JSON.stringify(nextReminders)],
    ],
    meta: { reportId: id },
  });

  if (!tx.ok) {
    return {
      ok: false,
      list: loadHistory(),
      code: tx.code,
      rolledBack: tx.rolledBack,
      rollbackFailed: tx.rollbackFailed,
      recoveryJournalPersisted: tx.recoveryJournalPersisted,
      cleanupFailed: tx.cleanupFailed,
      unrestoredKeys: tx.unrestoredKeys,
      error: tx.error,
    };
  }

  return {
    ok: true,
    list: nextHistory,
    cleanupFailed: tx.cleanupFailed,
    warning: tx.warning,
  };
}

export function deleteHistoryItem(id: string): ReportSession[] {
  return deleteHistoryItemSafe(id).list;
}

export function cleanupAssociatedReportRecords(reportId: string): {
  ok: boolean;
  code?: "pending_transaction_recovery" | "quota_exceeded" | "storage_error";
  rolledBack?: boolean;
  rollbackFailed?: boolean;
  recoveryJournalPersisted?: boolean;
  error?: string;
} {
  const keys = [KEY_FAVORITE_REPORTS, KEY_REPORT_REVIEWS, KEY_REVIEW_REMINDERS] as const;
  const favReports = loadFavoriteReports().filter((rid) => rid !== reportId);
  const reviews = loadReportReviews().filter((r) => r.reportId !== reportId);
  const reminders = loadReviewReminders().filter((r) => r.reportId !== reportId);

  const tx = executeArchiveTransaction({
    operation: "cleanup_report",
    targetKeys: keys,
    writes: [
      [KEY_FAVORITE_REPORTS, JSON.stringify(favReports)],
      [KEY_REPORT_REVIEWS, JSON.stringify(reviews)],
      [KEY_REVIEW_REMINDERS, JSON.stringify(reminders)],
    ],
    meta: { reportId },
  });
  return {
    ok: tx.ok,
    code: tx.code,
    rolledBack: tx.rolledBack,
    rollbackFailed: tx.rollbackFailed,
    recoveryJournalPersisted: tx.recoveryJournalPersisted,
    error: tx.error,
  };
}

export function loadAllModuleDirections(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(KEY_MODULE_DIRECTIONS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
      if (Array.isArray(v)) {
        out[k] = v.filter((x): x is string => typeof x === "string");
      }
    }
    return out;
  } catch {
    return {};
  }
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

export function saveModuleDirections(skillId: string, directions: string[]): StorageWriteResult {
  if (hasBlockingArchiveTransaction()) {
    return {
      ok: false,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
    };
  }
  try {
    const raw = localStorage.getItem(KEY_MODULE_DIRECTIONS);
    const map: Record<string, string[]> = raw ? JSON.parse(raw) : {};
    map[skillId] = directions;
    localStorage.setItem(KEY_MODULE_DIRECTIONS, JSON.stringify(map));
    return { ok: true };
  } catch (e) {
    const isQuota = isQuotaError(e);
    return {
      ok: false,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota ? "本机存储空间已满，未能保存分析方向偏好。" : "保存分析方向偏好失败。",
    };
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

export function saveUserPromptTemplateSafe(
  tpl: UserPromptTemplate
): StorageMutationResult<UserPromptTemplate[]> {
  const existing = loadUserPromptTemplates();
  if (hasBlockingArchiveTransaction()) {
    return {
      ok: false,
      list: existing,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
    };
  }
  const next = [tpl, ...existing.filter((t) => t.id !== tpl.id)];
  try {
    localStorage.setItem(KEY_PROMPT_TEMPLATES, JSON.stringify(next));
    return { ok: true, list: next };
  } catch (e) {
    const isQuota = isQuotaError(e);
    return {
      ok: false,
      list: existing,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota ? "本机存储空间已满，未能保存提示词模板。" : "保存提示词模板失败。",
    };
  }
}

export function saveUserPromptTemplate(tpl: UserPromptTemplate): UserPromptTemplate[] {
  return saveUserPromptTemplateSafe(tpl).list;
}

export function deleteUserPromptTemplateSafe(
  id: string
): StorageMutationResult<UserPromptTemplate[]> {
  const existing = loadUserPromptTemplates();
  if (hasBlockingArchiveTransaction()) {
    return {
      ok: false,
      list: existing,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
    };
  }
  const next = existing.filter((t) => t.id !== id);
  try {
    localStorage.setItem(KEY_PROMPT_TEMPLATES, JSON.stringify(next));
    return { ok: true, list: next };
  } catch (e) {
    const isQuota = isQuotaError(e);
    return {
      ok: false,
      list: existing,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota ? "本机存储空间已满，未能删除提示词模板。" : "删除提示词模板失败。",
    };
  }
}

export function deleteUserPromptTemplate(id: string): UserPromptTemplate[] {
  return deleteUserPromptTemplateSafe(id).list;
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

export function saveReaderProgress(progress: ReaderProgress): StorageWriteResult {
  if (hasBlockingArchiveTransaction()) {
    return {
      ok: false,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
    };
  }
  try {
    const raw = localStorage.getItem(KEY_READER_PROGRESS);
    const map: Record<string, ReaderProgress> = raw ? JSON.parse(raw) : {};
    map[progress.bookId] = progress;
    localStorage.setItem(KEY_READER_PROGRESS, JSON.stringify(map));
    return { ok: true };
  } catch (e) {
    const isQuota = isQuotaError(e);
    return {
      ok: false,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota ? "本机存储空间已满，未能保存阅读进度。" : "保存阅读进度失败。",
    };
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

export function toggleReaderBookmark(item: ReaderBookmark): {
  list: ReaderBookmark[];
  added: boolean;
  ok: boolean;
  code?: "quota_exceeded" | "storage_error" | "pending_transaction_recovery";
  error?: string;
} {
  const existing = loadReaderBookmarks();
  if (hasBlockingArchiveTransaction()) {
    return {
      list: existing,
      added: false,
      ok: false,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
    };
  }
  const exists = existing.some((b) => b.id === item.id);
  const next = exists ? existing.filter((b) => b.id !== item.id) : [item, ...existing];
  try {
    localStorage.setItem(KEY_READER_BOOKMARKS, JSON.stringify(next));
    return { list: next, added: !exists, ok: true };
  } catch (e) {
    const isQuota = isQuotaError(e);
    return {
      list: existing,
      added: false,
      ok: false,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota ? "本机存储空间已满，未能更新古籍书签。" : "更新古籍书签失败。",
    };
  }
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

export function saveReaderAnnotationSafe(
  item: ReaderAnnotation
): StorageMutationResult<ReaderAnnotation[]> {
  const existing = loadReaderAnnotations();
  if (hasBlockingArchiveTransaction()) {
    return {
      ok: false,
      list: existing,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
    };
  }
  const next = [item, ...existing.filter((a) => a.id !== item.id)];
  try {
    localStorage.setItem(KEY_READER_ANNOTATIONS, JSON.stringify(next));
    return { ok: true, list: next };
  } catch (e) {
    const isQuota = isQuotaError(e);
    return {
      ok: false,
      list: existing,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota ? "本机存储空间已满，未能保存古籍批注。" : "保存古籍批注失败。",
    };
  }
}

export function saveReaderAnnotation(item: ReaderAnnotation): ReaderAnnotation[] {
  return saveReaderAnnotationSafe(item).list;
}

export function deleteReaderAnnotationSafe(
  id: string
): StorageMutationResult<ReaderAnnotation[]> {
  const existing = loadReaderAnnotations();
  if (hasBlockingArchiveTransaction()) {
    return {
      ok: false,
      list: existing,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
    };
  }
  const next = existing.filter((a) => a.id !== id);
  try {
    localStorage.setItem(KEY_READER_ANNOTATIONS, JSON.stringify(next));
    return { ok: true, list: next };
  } catch (e) {
    const isQuota = isQuotaError(e);
    return {
      ok: false,
      list: existing,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota ? "本机存储空间已满，未能删除古籍批注。" : "删除古籍批注失败。",
    };
  }
}

export function deleteReaderAnnotation(id: string): ReaderAnnotation[] {
  return deleteReaderAnnotationSafe(id).list;
}

/** U12: 局部安全更新设置，避免修改外观/提示词偏好时覆盖无关 API 配置 */
export function patchSettingsSafe(patch: Partial<AppSettings>): StorageMutationResult<AppSettings> {
  const current = loadSettings();
  const merged: AppSettings = { ...current, ...patch };
  const res = saveSettings(merged);
  if (!res.ok) {
    return { ok: false, list: current, code: res.code, error: res.error };
  }
  return { ok: true, list: merged };
}

export function patchSettings(patch: Partial<AppSettings>): AppSettings {
  return patchSettingsSafe(patch).list;
}

/** U12: 导出本机脱敏数据快照（严格排除 API Key、模型端点与私密照片，并做嵌套白名单过滤） */
export function exportSanitizedBackupJson(): string {
  const s = loadSettings();
  const safeSettings = {
    theme: s.theme,
    language: s.language,
    fontSize: s.fontSize,
    defaultTone: s.defaultTone,
    preferredAiChannel: s.preferredAiChannel,
    defaultUseTrueSolarTime: s.defaultUseTrueSolarTime,
    defaultPromptStance: s.defaultPromptStance,
    defaultPromptExpression: s.defaultPromptExpression,
    defaultPromptDepth: s.defaultPromptDepth,
    defaultCitationMode: s.defaultCitationMode,
    llmApiKey: "",
    visionApiKey: "",
  };
  const safeProfiles = loadProfiles().map((p) => ({
    id: p.id,
    name: p.name,
    gender: p.gender,
    solar_date: p.solar_date,
    time_str: p.time_str,
    city: p.city,
    latitude: p.latitude,
    longitude: p.longitude,
    timezone: p.timezone,
    ...(p.dst_preference ? { dst_preference: p.dst_preference } : {}),
    ...(typeof p.use_true_solar_time === "boolean"
      ? { use_true_solar_time: p.use_true_solar_time }
      : {}),
  }));
  const safeTemplates = loadUserPromptTemplates().map((t) => ({
    id: t.id,
    name: t.name,
    stance: t.stance,
    expression: t.expression,
    depth: t.depth,
    citationMode: t.citationMode,
    ...(t.crossSystemMode ? { crossSystemMode: t.crossSystemMode } : {}),
    ...(Array.isArray(t.selectedDomains) ? { selectedDomains: t.selectedDomains } : {}),
    ...(typeof t.includeFiveYearTrend === "boolean"
      ? { includeFiveYearTrend: t.includeFiveYearTrend }
      : {}),
    ...(typeof t.includeCoreAdvice === "boolean"
      ? { includeCoreAdvice: t.includeCoreAdvice }
      : {}),
    createdAt: t.createdAt,
  }));
  const safeBookmarks = loadReaderBookmarks().map((b) => ({
    id: b.id,
    bookId: b.bookId,
    bookTitle: b.bookTitle,
    chapterIdx: b.chapterIdx,
    chapterTitle: b.chapterTitle,
    pageIdx: b.pageIdx,
    snippet: b.snippet,
    createdAt: b.createdAt,
  }));
  const safeAnnotations = loadReaderAnnotations().map((a) => ({
    id: a.id,
    bookId: a.bookId,
    bookTitle: a.bookTitle,
    chapterIdx: a.chapterIdx,
    chapterTitle: a.chapterTitle,
    quote: a.quote,
    note: a.note,
    createdAt: a.createdAt,
  }));
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      version: "v5",
      settings: safeSettings,
      profiles: safeProfiles,
      templates: safeTemplates,
      bookmarks: safeBookmarks,
      annotations: safeAnnotations,
      favorites: loadFavoriteSkills(),
      favoriteReports: loadFavoriteReports(),
      reviews: loadReportReviews(),
      reminders: loadReviewReminders(),
      historyCount: loadHistory().length,
    },
    null,
    2
  );
}

/** V5 S1: 导游模式 / 专业模式记忆（独立 V5 存储命名空间，不读写 V4） */
export function loadAppMode(): AppMode {
  try {
    const raw = localStorage.getItem(KEY_APP_MODE);
    return raw === "pro" ? "pro" : "guide";
  } catch {
    return "guide";
  }
}

export function saveAppMode(mode: AppMode): void {
  try {
    localStorage.setItem(KEY_APP_MODE, mode);
  } catch {
    // ignore storage errors
  }
}

/** V5 S1/S2: 首页问题草稿、澄清进度与已确认结构化问题持久化与恢复 */
export function loadQuestionDraft(): QuestionDraft {
  try {
    const raw = localStorage.getItem(KEY_QUESTION_DRAFT);
    if (!raw) return { text: "", categoryId: null, updatedAt: "" };
    const parsed = JSON.parse(raw) as Partial<QuestionDraft>;
    const validCategories = new Set(["love", "career", "immediate", "self", "social", "date"]);
    const out: QuestionDraft = {
      text: typeof parsed.text === "string" ? parsed.text : "",
      categoryId:
        typeof parsed.categoryId === "string" && validCategories.has(parsed.categoryId)
          ? (parsed.categoryId as QuestionDraft["categoryId"])
          : null,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
    };
    if (
      parsed.clarified &&
      typeof parsed.clarified === "object" &&
      typeof parsed.clarified.confirmedQuestion === "string"
    ) {
      out.clarified = parsed.clarified;
    }
    if (
      parsed.clarifyProgress &&
      typeof parsed.clarifyProgress === "object" &&
      typeof parsed.clarifyProgress.originalQuestion === "string"
    ) {
      out.clarifyProgress = parsed.clarifyProgress;
    }
    if (
      parsed.materialOverrides &&
      typeof parsed.materialOverrides === "object" &&
      Object.keys(parsed.materialOverrides).length > 0
    ) {
      out.materialOverrides = parsed.materialOverrides;
    }
    return out;
  } catch {
    return { text: "", categoryId: null, updatedAt: "" };
  }
}

export function saveQuestionDraft(draft: Omit<QuestionDraft, "updatedAt">): QuestionDraft {
  const next: QuestionDraft = {
    text: draft.text,
    categoryId: draft.categoryId,
    updatedAt: new Date().toISOString(),
  };
  if (draft.clarified) next.clarified = draft.clarified;
  if (draft.clarifyProgress) next.clarifyProgress = draft.clarifyProgress;
  if (draft.materialOverrides && Object.keys(draft.materialOverrides).length > 0) {
    next.materialOverrides = draft.materialOverrides;
  }
  try {
    if (
      !next.text.trim() &&
      !next.categoryId &&
      !next.clarified &&
      !next.clarifyProgress &&
      !next.materialOverrides
    ) {
      localStorage.removeItem(KEY_QUESTION_DRAFT);
    } else {
      localStorage.setItem(KEY_QUESTION_DRAFT, JSON.stringify(next));
    }
  } catch {
    // ignore storage errors
  }
  return next;
}

export function clearQuestionDraft(): QuestionDraft {
  try {
    localStorage.removeItem(KEY_QUESTION_DRAFT);
  } catch {
    // ignore storage errors
  }
  return { text: "", categoryId: null, updatedAt: "" };
}

/** V5 S1: 探索页术数收藏 */
export function loadFavoriteSkills(): string[] {
  try {
    const raw = localStorage.getItem(KEY_FAVORITE_SKILLS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteSkill(skillId: string): {
  ok: boolean;
  list: string[];
  added: boolean;
  code?: "pending_transaction_recovery" | "quota_exceeded" | "storage_error";
  error?: string;
} {
  const existing = loadFavoriteSkills();
  if (hasBlockingArchiveTransaction()) {
    return {
      ok: false,
      list: existing,
      added: false,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
    };
  }
  const exists = existing.includes(skillId);
  const next = exists ? existing.filter((id) => id !== skillId) : [skillId, ...existing];
  try {
    localStorage.setItem(KEY_FAVORITE_SKILLS, JSON.stringify(next));
    return { ok: true, list: next, added: !exists };
  } catch (e) {
    const isQuota = isQuotaError(e);
    return {
      ok: false,
      list: existing,
      added: false,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota ? "本机存储空间已满，未能更新术数收藏。" : "更新术数收藏失败，原状态保持不变。",
    };
  }
}

/** V5-S8: 报告收藏（支持普通与合参报告，删除报告时自动关联清理） */
export function loadFavoriteReports(): string[] {
  try {
    const raw = localStorage.getItem(KEY_FAVORITE_REPORTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string" && x.length > 0) : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteReport(reportId: string): {
  ok: boolean;
  list: string[];
  added: boolean;
  code?: "pending_transaction_recovery" | "quota_exceeded" | "storage_error";
  error?: string;
} {
  const existing = loadFavoriteReports();
  if (hasBlockingArchiveTransaction()) {
    return {
      ok: false,
      list: existing,
      added: false,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
    };
  }
  const exists = existing.includes(reportId);
  const next = exists ? existing.filter((id) => id !== reportId) : [reportId, ...existing];
  try {
    localStorage.setItem(KEY_FAVORITE_REPORTS, JSON.stringify(next));
    return { ok: true, list: next, added: !exists };
  } catch (e) {
    const isQuota = isQuotaError(e);
    return {
      ok: false,
      list: existing,
      added: false,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota
        ? "本机存储空间已满，未能更新报告收藏状态。"
        : "更新报告收藏状态失败，原有收藏保持不变。",
    };
  }
}

/** V5-S8: 报告四类复盘反馈与事实记录（严禁换算为预测准确率） */
export function loadReportReviews(): ReportReviewRecord[] {
  try {
    const raw = localStorage.getItem(KEY_REPORT_REVIEWS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ReportReviewRecord =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof item.reportId === "string" &&
        item.reportId.length > 0 &&
        VALID_REVIEW_STATUSES.has(item.status) &&
        typeof item.actualFacts === "string" &&
        (item.observedDate === undefined ||
          (typeof item.observedDate === "string" && isValidIsoCalendarDate(item.observedDate)))
    );
  } catch {
    return [];
  }
}

export function saveReportReview(input: {
  reportId: string;
  status: ReportReviewStatus;
  actualFacts: string;
  observedDate?: string;
}): SaveHistoryResult & { list: ReportReviewRecord[] } {
  const existing = loadReportReviews();
  if (hasBlockingArchiveTransaction()) {
    return {
      ok: false,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
      list: existing,
    };
  }
  const trimmedDate = typeof input.observedDate === "string" ? input.observedDate.trim() : "";
  if (trimmedDate && !isValidIsoCalendarDate(trimmedDate)) {
    return {
      ok: false,
      code: "invalid_input",
      error: "观察日期无效，请输入真实存在的公历日期（YYYY-MM-DD，例如 2024-02-29）。",
      list: existing,
    };
  }
  const prev = existing.find((r) => r.reportId === input.reportId);
  const now = new Date().toISOString();
  const record: ReportReviewRecord = {
    reportId: input.reportId,
    status: input.status,
    actualFacts: input.actualFacts.trim().slice(0, 2000),
    ...(trimmedDate ? { observedDate: trimmedDate } : {}),
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
  };
  const next = [record, ...existing.filter((r) => r.reportId !== input.reportId)];
  try {
    localStorage.setItem(KEY_REPORT_REVIEWS, JSON.stringify(next));
    return { ok: true, list: next };
  } catch (e) {
    const isQuota = isQuotaError(e);
    return {
      ok: false,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota ? "本机存储空间已满，未能保存复盘记录，原有数据未受损。" : "保存复盘记录失败。",
      list: existing,
    };
  }
}

export function deleteReportReviewSafe(reportId: string): StorageMutationResult<ReportReviewRecord[]> {
  const existing = loadReportReviews();
  if (hasBlockingArchiveTransaction()) {
    return {
      ok: false,
      list: existing,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
    };
  }
  const next = existing.filter((r) => r.reportId !== reportId);
  try {
    localStorage.setItem(KEY_REPORT_REVIEWS, JSON.stringify(next));
    return { ok: true, list: next };
  } catch (e) {
    const isQuota = isQuotaError(e);
    return {
      ok: false,
      list: existing,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota ? "本机存储空间已满，未能清除复盘记录。" : "清除复盘记录失败，原记录保持不变。",
    };
  }
}

export function deleteReportReview(reportId: string): ReportReviewRecord[] {
  return deleteReportReviewSafe(reportId).list;
}

/** V5-S8: 可主动开启和撤回的本地到期复盘提醒 */
export function loadReviewReminders(): ReviewReminderRecord[] {
  try {
    const raw = localStorage.getItem(KEY_REVIEW_REMINDERS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ReviewReminderRecord =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof item.reportId === "string" &&
        item.reportId.length > 0 &&
        typeof item.dueDate === "string" &&
        isValidIsoCalendarDate(item.dueDate) &&
        (item.state === "active" || item.state === "completed" || item.state === "revoked")
    );
  } catch {
    return [];
  }
}

export function saveReviewReminder(input: {
  reportId: string;
  dueDate: string;
  note?: string;
}): SaveHistoryResult & { list: ReviewReminderRecord[] } {
  const existing = loadReviewReminders();
  if (hasBlockingArchiveTransaction()) {
    return {
      ok: false,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
      list: existing,
    };
  }
  const trimmedDueDate = typeof input.dueDate === "string" ? input.dueDate.trim() : "";
  if (!isValidIsoCalendarDate(trimmedDueDate)) {
    return {
      ok: false,
      code: "invalid_input",
      error: "提醒日期无效，请输入真实存在的公历日期（YYYY-MM-DD，例如 2024-02-29）。",
      list: existing,
    };
  }
  const prev = existing.find((r) => r.reportId === input.reportId);
  const now = new Date().toISOString();
  const record: ReviewReminderRecord = {
    reportId: input.reportId,
    dueDate: trimmedDueDate,
    note: (input.note ?? "").trim().slice(0, 200),
    state: "active",
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
  };
  const next = [record, ...existing.filter((r) => r.reportId !== input.reportId)];
  try {
    localStorage.setItem(KEY_REVIEW_REMINDERS, JSON.stringify(next));
    return { ok: true, list: next };
  } catch (e) {
    const isQuota = isQuotaError(e);
    return {
      ok: false,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota ? "本机存储空间已满，未能保存复盘提醒，原有数据未受损。" : "保存复盘提醒失败。",
      list: existing,
    };
  }
}

export function revokeReviewReminderSafe(reportId: string): StorageMutationResult<ReviewReminderRecord[]> {
  const existing = loadReviewReminders();
  if (hasBlockingArchiveTransaction()) {
    return {
      ok: false,
      list: existing,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
    };
  }
  const next = existing.filter((r) => r.reportId !== reportId);
  try {
    localStorage.setItem(KEY_REVIEW_REMINDERS, JSON.stringify(next));
    return { ok: true, list: next };
  } catch (e) {
    const isQuota = isQuotaError(e);
    return {
      ok: false,
      list: existing,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota ? "本机存储空间已满，未能撤回提醒。" : "撤回提醒失败，原提醒状态保持不变。",
    };
  }
}

export function revokeReviewReminder(reportId: string): ReviewReminderRecord[] {
  return revokeReviewReminderSafe(reportId).list;
}

export function markReviewReminderCompletedSafe(
  reportId: string
): StorageMutationResult<ReviewReminderRecord[]> {
  const existing = loadReviewReminders();
  if (hasBlockingArchiveTransaction()) {
    return {
      ok: false,
      list: existing,
      code: "pending_transaction_recovery",
      error: PENDING_TX_WRITE_BLOCK_MSG,
    };
  }
  const now = new Date().toISOString();
  const next = existing.map((r) =>
    r.reportId === reportId ? { ...r, state: "completed" as const, updatedAt: now } : r
  );
  try {
    localStorage.setItem(KEY_REVIEW_REMINDERS, JSON.stringify(next));
    return { ok: true, list: next };
  } catch (e) {
    const isQuota = isQuotaError(e);
    return {
      ok: false,
      list: existing,
      code: isQuota ? "quota_exceeded" : "storage_error",
      error: isQuota ? "本机存储空间已满，未能标记提醒完成。" : "标记提醒完成失败，原提醒状态保持不变。",
    };
  }
}

export function markReviewReminderCompleted(reportId: string): ReviewReminderRecord[] {
  return markReviewReminderCompletedSafe(reportId).list;
}
