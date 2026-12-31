/**
 * V5-S8.2: 独立存储键常量（消除 storage.ts 与 archiveTransactionService.ts 的循环依赖）
 */
export const KEY_SETTINGS = "shushu_v5_settings";
export const KEY_PROFILES = "shushu_v5_profiles";
export const KEY_ACTIVE_PROFILE = "shushu_v5_active_profile";
export const KEY_HISTORY = "shushu_v5_history";
export const KEY_MODULE_DIRECTIONS = "shushu_v5_module_directions";
export const KEY_PROMPT_TEMPLATES = "shushu_v5_prompt_templates";
export const KEY_READER_PROGRESS = "shushu_v5_reader_progress";
export const KEY_READER_BOOKMARKS = "shushu_v5_reader_bookmarks";
export const KEY_READER_ANNOTATIONS = "shushu_v5_reader_annotations";
export const KEY_APP_MODE = "shushu_v5_app_mode";
export const KEY_QUESTION_DRAFT = "shushu_v5_question_draft";
export const KEY_FAVORITE_SKILLS = "shushu_v5_favorite_skills";
export const KEY_FAVORITE_REPORTS = "shushu_v5_favorite_reports";
export const KEY_REPORT_REVIEWS = "shushu_v5_report_reviews";
export const KEY_REVIEW_REMINDERS = "shushu_v5_review_reminders";

/** V5-S8.1 / S8.2: 档案统一持久化事务恢复日志键（导入与级联删除共享） */
export const ARCHIVE_TX_JOURNAL_KEY = "shushu_v5_archive_tx_journal";

export const V5_ARCHIVE_STORAGE_KEYS = {
  settings: KEY_SETTINGS,
  profiles: KEY_PROFILES,
  activeProfile: KEY_ACTIVE_PROFILE,
  history: KEY_HISTORY,
  moduleDirections: KEY_MODULE_DIRECTIONS,
  promptTemplates: KEY_PROMPT_TEMPLATES,
  readerProgress: KEY_READER_PROGRESS,
  readerBookmarks: KEY_READER_BOOKMARKS,
  readerAnnotations: KEY_READER_ANNOTATIONS,
  favoriteSkills: KEY_FAVORITE_SKILLS,
  favoriteReports: KEY_FAVORITE_REPORTS,
  reportReviews: KEY_REPORT_REVIEWS,
  reviewReminders: KEY_REVIEW_REMINDERS,
} as const;
