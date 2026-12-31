import {
  DEFAULT_PROFILES,
  DEFAULT_SETTINGS,
  V5_ARCHIVE_STORAGE_KEYS,
  loadActiveProfileId,
  loadAllModuleDirections,
  loadFavoriteReports,
  loadFavoriteSkills,
  loadHistory,
  loadProfiles,
  loadReaderAnnotations,
  loadReaderBookmarks,
  loadReportReviews,
  loadReviewReminders,
  loadSettings,
  loadUserPromptTemplates,
} from "../storage";
import {
  DANGEROUS_KEYS,
  classifySensitiveFieldKey,
  isPlainObject,
  sanitizeDynamicChartContext,
  scanUnknownObjectKeys,
  scrubDataImageUrlsInString,
  type PrivacyScrubStats,
} from "./archiveSanitizer";
import {
  executeArchiveTransaction,
  getArchiveOperationLabel,
  getPendingArchiveTransactionState,
  hasBlockingArchiveTransaction,
  hasPendingArchiveRecoveryJournal,
  recoverArchiveFromTransactionJournal,
  type ArchiveTransactionOperation,
  type ArchiveTransactionRecoveryResult,
  type ArchiveTransactionState,
  type PendingArchiveTransactionInfo,
} from "./archiveTransactionService";
import { isValidIsoCalendarDate } from "../utils/dateTime";

export {
  getArchiveOperationLabel,
  getPendingArchiveTransactionState,
  hasBlockingArchiveTransaction,
  hasPendingArchiveRecoveryJournal,
  recoverArchiveFromTransactionJournal,
};
export type {
  ArchiveTransactionOperation,
  ArchiveTransactionRecoveryResult,
  ArchiveTransactionState,
  PendingArchiveTransactionInfo,
};
import type {
  AppSettings,
  ArchiveBackupBundle,
  ArchiveImportStrategy,
  BirthProfile,
  ClassicCitationMode,
  CrossSystemMode,
  ExportedSafeSettings,
  FontSizeScale,
  KanxiangFeature,
  LifeDomainKey,
  PromptAttachedItem,
  PromptAttachmentProvenanceTier,
  PromptDepth,
  PromptExpression,
  PromptStance,
  PromptWorkspaceSnapshot,
  ReaderAnnotation,
  ReaderBookmark,
  ReportGuideContext,
  ReportReviewRecord,
  ReportReviewStatus,
  ReportSession,
  ReviewReminderRecord,
  UserPromptTemplate,
} from "../types";

export const ARCHIVE_BACKUP_SCHEMA = "shushu-pocket-v5-archive-backup" as const;
export const ARCHIVE_BACKUP_SCHEMA_VERSION = 1 as const;
export const MAX_IMPORT_BYTES = 8 * 1024 * 1024; // 8 MB safety ceiling

export const REVIEW_NO_ACCURACY_NOTICE =
  "复盘反馈仅用于记录个人事件脉络与实际观察，系统绝不换算、不统计所谓“预测准确率”。";

export const REPORT_REVIEW_OPTIONS: ReadonlyArray<{
  id: ReportReviewStatus;
  label: string;
  shortDesc: string;
  badgeClass: string;
}> = [
  {
    id: "helpful",
    label: "有帮助",
    shortDesc: "梳理了思路、提醒了准备重点或提供了有效参考",
    badgeClass: "bg-[#2e7d47]/15 text-[#2e7d47] border-[#2e7d47]/35",
  },
  {
    id: "partially_matched",
    label: "部分符合",
    shortDesc: "部分细节或节奏贴近实际，但存在偏差或未覆盖点",
    badgeClass: "bg-gold/15 text-gold border-gold/40",
  },
  {
    id: "different_from_reality",
    label: "与实际不同",
    shortDesc: "实际发展与盘面推演或外部 AI 解读明显不符",
    badgeClass: "bg-[#c83e37]/15 text-[#c83e37] border-[#c83e37]/35",
  },
  {
    id: "not_happened_yet",
    label: "尚未发生",
    shortDesc: "事情仍在推进或尚未到观察窗口，后续再补充事实",
    badgeClass: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35",
  },
];

export function getReviewStatusOption(status: ReportReviewStatus) {
  return (
    REPORT_REVIEW_OPTIONS.find((opt) => opt.id === status) ?? REPORT_REVIEW_OPTIONS[3]
  );
}

const VALID_REVIEW_STATUSES = new Set<ReportReviewStatus>([
  "helpful",
  "partially_matched",
  "different_from_reality",
  "not_happened_yet",
]);

const VALID_REMINDER_STATES = new Set(["active", "completed", "revoked"]);
const VALID_FONT_SIZES = new Set<FontSizeScale>(["sm", "md", "lg", "xl"]);
const VALID_STANCES = new Set<PromptStance>(["positive", "objective", "critique_only"]);
const VALID_EXPRESSIONS = new Set<PromptExpression>([
  "academic",
  "plain",
  "classic_cited",
  "direct_conclusion",
  "deep_research",
]);
const VALID_DEPTHS = new Set<PromptDepth>(["brief", "standard", "pro", "deep_research"]);
const VALID_CITATIONS = new Set<ClassicCitationMode>(["none", "moderate", "strict_cited"]);
const VALID_CROSS_MODES = new Set<CrossSystemMode>([
  "independent_then_compare",
  "independent_only",
  "focused_cross",
  "divergence_focus",
]);
const VALID_LIFE_DOMAINS = new Set<LifeDomainKey>([
  "career",
  "wealth",
  "love",
  "children",
  "family",
  "health",
]);
const VALID_PROVENANCE_TIERS = new Set<PromptAttachmentProvenanceTier>([
  "chart_factor",
  "verbatim_original",
  "compiled_digest",
  "project_rule",
]);

export function getDueReviewReminders(
  reminders: ReviewReminderRecord[],
  history: ReportSession[],
  todayStr: string
): Array<{ reminder: ReviewReminderRecord; report: ReportSession }> {
  const reportById = new Map(history.map((h) => [h.id, h]));
  return reminders
    .filter((r) => r.state === "active" && r.dueDate <= todayStr && reportById.has(r.reportId))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map((reminder) => ({
      reminder,
      report: reportById.get(reminder.reportId)!,
    }));
}

const ALLOWED_SETTINGS_KEYS = new Set([
  "theme",
  "language",
  "fontSize",
  "defaultTone",
  "preferredAiChannel",
  "defaultUseTrueSolarTime",
  "defaultPromptStance",
  "defaultPromptExpression",
  "defaultPromptDepth",
  "defaultCitationMode",
]);

function extractSafeSettingsWhitelist(
  s: Record<string, unknown> | Partial<AppSettings> | undefined,
  stats?: PrivacyScrubStats
): ExportedSafeSettings {
  if (s && isPlainObject(s) && stats) {
    scanUnknownObjectKeys(s, ALLOWED_SETTINGS_KEYS, stats);
  }
  const typed = s as Partial<AppSettings> | undefined;
  const safe: ExportedSafeSettings = {
    theme: typed?.theme === "obsidian" ? "obsidian" : "paper",
    language: typed?.language === "zh-TW" ? "zh-TW" : "zh-CN",
    fontSize: typed?.fontSize && VALID_FONT_SIZES.has(typed.fontSize) ? typed.fontSize : "md",
    defaultTone:
      typed?.defaultTone === "brutal_honest" || typed?.defaultTone === "academic_cited"
        ? typed.defaultTone
        : "balanced",
    preferredAiChannel:
      typed?.preferredAiChannel === "builtin_key" ? "builtin_key" : "external_copy",
  };
  if (typeof typed?.defaultUseTrueSolarTime === "boolean") {
    safe.defaultUseTrueSolarTime = typed.defaultUseTrueSolarTime;
  }
  if (typed?.defaultPromptStance && VALID_STANCES.has(typed.defaultPromptStance)) {
    safe.defaultPromptStance = typed.defaultPromptStance;
  }
  if (typed?.defaultPromptExpression && VALID_EXPRESSIONS.has(typed.defaultPromptExpression)) {
    safe.defaultPromptExpression = typed.defaultPromptExpression;
  }
  if (typed?.defaultPromptDepth && VALID_DEPTHS.has(typed.defaultPromptDepth)) {
    safe.defaultPromptDepth = typed.defaultPromptDepth;
  }
  if (typed?.defaultCitationMode && VALID_CITATIONS.has(typed.defaultCitationMode)) {
    safe.defaultCitationMode = typed.defaultCitationMode;
  }
  return safe;
}

const ALLOWED_PROFILE_KEYS = new Set([
  "id",
  "name",
  "gender",
  "solar_date",
  "time_str",
  "city",
  "latitude",
  "longitude",
  "timezone",
  "dst_preference",
  "use_true_solar_time",
]);

function sanitizeBirthProfileWhitelist(
  p: BirthProfile,
  stats?: PrivacyScrubStats
): BirthProfile {
  if (stats && isPlainObject(p)) {
    scanUnknownObjectKeys(p as unknown as Record<string, unknown>, ALLOWED_PROFILE_KEYS, stats);
  }
  const scrub = (v: string) => (stats ? scrubDataImageUrlsInString(v, stats) : v);
  const out: BirthProfile = {
    id: scrub(p.id),
    name: scrub(p.name),
    gender: p.gender === "female" ? "female" : "male",
    solar_date: p.solar_date,
    time_str: p.time_str,
    city: scrub(p.city),
    latitude: p.latitude,
    longitude: p.longitude,
    timezone: scrub(p.timezone),
  };
  if (p.dst_preference === "earlier" || p.dst_preference === "later") {
    out.dst_preference = p.dst_preference;
  }
  if (typeof p.use_true_solar_time === "boolean") {
    out.use_true_solar_time = p.use_true_solar_time;
  }
  return out;
}

const ALLOWED_FEATURE_KEYS = new Set(["label", "anchor_xy", "image_index", "detail"]);

function sanitizeKanxiangFeatureWhitelist(
  raw: unknown,
  stats: PrivacyScrubStats
): KanxiangFeature | null {
  if (!isPlainObject(raw)) return null;
  scanUnknownObjectKeys(raw, ALLOWED_FEATURE_KEYS, stats);
  if (typeof raw.label !== "string" || typeof raw.detail !== "string") return null;
  const anchor = Array.isArray(raw.anchor_xy)
    ? raw.anchor_xy.filter((n): n is number => typeof n === "number" && Number.isFinite(n))
    : [];
  const out: KanxiangFeature = {
    label: scrubDataImageUrlsInString(raw.label, stats),
    anchor_xy: anchor,
    detail: scrubDataImageUrlsInString(raw.detail, stats),
  };
  if (typeof raw.image_index === "number" && Number.isInteger(raw.image_index) && raw.image_index >= 0) {
    out.image_index = raw.image_index;
  }
  return out;
}

const ALLOWED_ATTACHED_ITEM_KEYS = new Set([
  "id",
  "kind",
  "label",
  "detail",
  "source",
  "moduleId",
  "reportId",
  "subCardId",
  "systemId",
  "systemName",
  "chapterTitle",
  "personScopeKey",
  "personScopeLabel",
  "subContextHash",
  "provenanceTier",
]);

function sanitizePromptAttachedItemWhitelist(
  raw: unknown,
  stats: PrivacyScrubStats
): PromptAttachedItem | null {
  if (!isPlainObject(raw)) return null;
  scanUnknownObjectKeys(raw, ALLOWED_ATTACHED_ITEM_KEYS, stats);
  if (
    typeof raw.id !== "string" ||
    !raw.id.trim() ||
    (raw.kind !== "chart_factor" && raw.kind !== "classic_quote") ||
    typeof raw.label !== "string" ||
    typeof raw.detail !== "string"
  ) {
    return null;
  }
  const out: PromptAttachedItem = {
    id: scrubDataImageUrlsInString(raw.id, stats),
    kind: raw.kind,
    label: scrubDataImageUrlsInString(raw.label, stats),
    detail: scrubDataImageUrlsInString(raw.detail, stats),
  };
  if (typeof raw.source === "string") out.source = scrubDataImageUrlsInString(raw.source, stats);
  if (typeof raw.moduleId === "string") out.moduleId = scrubDataImageUrlsInString(raw.moduleId, stats);
  if (typeof raw.reportId === "string") out.reportId = scrubDataImageUrlsInString(raw.reportId, stats);
  if (typeof raw.subCardId === "string") out.subCardId = scrubDataImageUrlsInString(raw.subCardId, stats);
  if (typeof raw.systemId === "string") out.systemId = scrubDataImageUrlsInString(raw.systemId, stats);
  if (typeof raw.systemName === "string") out.systemName = scrubDataImageUrlsInString(raw.systemName, stats);
  if (typeof raw.chapterTitle === "string") out.chapterTitle = scrubDataImageUrlsInString(raw.chapterTitle, stats);
  if (typeof raw.personScopeKey === "string") {
    out.personScopeKey = scrubDataImageUrlsInString(raw.personScopeKey, stats);
  }
  if (typeof raw.personScopeLabel === "string") {
    out.personScopeLabel = scrubDataImageUrlsInString(raw.personScopeLabel, stats);
  }
  if (typeof raw.subContextHash === "string") {
    out.subContextHash = scrubDataImageUrlsInString(raw.subContextHash, stats);
  }
  if (
    typeof raw.provenanceTier === "string" &&
    VALID_PROVENANCE_TIERS.has(raw.provenanceTier as PromptAttachmentProvenanceTier)
  ) {
    out.provenanceTier = raw.provenanceTier as PromptAttachmentProvenanceTier;
  }
  return out;
}

const ALLOWED_WORKSPACE_KEYS = new Set([
  "tone",
  "ruleMode",
  "tScope",
  "includeClassics",
  "includeSkillQuotes",
  "question",
  "crossSystemMode",
  "stance",
  "expression",
  "depth",
  "citationMode",
  "selectedDirections",
  "selectedDomains",
  "isAutoDomains",
  "includeFiveYearTrend",
  "includeCoreAdvice",
  "editedPrompt",
  "attachedItems",
]);

function sanitizePromptWorkspaceWhitelist(
  raw: Record<string, unknown>,
  stats: PrivacyScrubStats
): PromptWorkspaceSnapshot {
  scanUnknownObjectKeys(raw, ALLOWED_WORKSPACE_KEYS, stats);
  const out: PromptWorkspaceSnapshot = {
    tone:
      raw.tone === "brutal_honest" || raw.tone === "academic_cited" ? raw.tone : "balanced",
    ruleMode: raw.ruleMode === "full" ? "full" : "matched",
    tScope:
      raw.tScope === "single_day" || raw.tScope === "next_7_days" ? raw.tScope : "natal_only",
    includeClassics: Boolean(raw.includeClassics),
    includeSkillQuotes: Boolean(raw.includeSkillQuotes),
    question: typeof raw.question === "string" ? scrubDataImageUrlsInString(raw.question, stats) : "",
  };
  if (typeof raw.crossSystemMode === "string" && VALID_CROSS_MODES.has(raw.crossSystemMode as CrossSystemMode)) {
    out.crossSystemMode = raw.crossSystemMode as CrossSystemMode;
  }
  if (typeof raw.stance === "string" && VALID_STANCES.has(raw.stance as PromptStance)) {
    out.stance = raw.stance as PromptStance;
  }
  if (typeof raw.expression === "string" && VALID_EXPRESSIONS.has(raw.expression as PromptExpression)) {
    out.expression = raw.expression as PromptExpression;
  }
  if (typeof raw.depth === "string" && VALID_DEPTHS.has(raw.depth as PromptDepth)) {
    out.depth = raw.depth as PromptDepth;
  }
  if (typeof raw.citationMode === "string" && VALID_CITATIONS.has(raw.citationMode as ClassicCitationMode)) {
    out.citationMode = raw.citationMode as ClassicCitationMode;
  }
  if (Array.isArray(raw.selectedDirections)) {
    out.selectedDirections = raw.selectedDirections
      .filter((x): x is string => typeof x === "string")
      .map((s) => scrubDataImageUrlsInString(s, stats));
  }
  if (Array.isArray(raw.selectedDomains)) {
    out.selectedDomains = raw.selectedDomains.filter(
      (x): x is LifeDomainKey => typeof x === "string" && VALID_LIFE_DOMAINS.has(x as LifeDomainKey)
    );
  }
  if (typeof raw.isAutoDomains === "boolean") out.isAutoDomains = raw.isAutoDomains;
  if (typeof raw.includeFiveYearTrend === "boolean") out.includeFiveYearTrend = raw.includeFiveYearTrend;
  if (typeof raw.includeCoreAdvice === "boolean") out.includeCoreAdvice = raw.includeCoreAdvice;
  if (raw.editedPrompt === null) {
    out.editedPrompt = null;
  } else if (typeof raw.editedPrompt === "string") {
    out.editedPrompt = scrubDataImageUrlsInString(raw.editedPrompt, stats);
  }
  if (Array.isArray(raw.attachedItems)) {
    out.attachedItems = raw.attachedItems
      .map((item) => sanitizePromptAttachedItemWhitelist(item, stats))
      .filter((item): item is PromptAttachedItem => Boolean(item));
  }
  return out;
}

const ALLOWED_GUIDE_CONTEXT_KEYS = new Set([
  "source",
  "originalQuestion",
  "confirmedQuestion",
  "track",
  "timeHorizon",
  "subjectType",
  "recommendationReason",
  "requiredMaterials",
  "scopeAndLimits",
  "missingMaterials",
  "negatedTopics",
  "excludedSkillIds",
  "confirmedAt",
  "smartCrossPlanSummary",
]);

const ALLOWED_SMART_CROSS_SUMMARY_KEYS = new Set([
  "scenarioType",
  "title",
  "defaultCrossMode",
  "roles",
]);

const ALLOWED_SMART_CROSS_ROLE_KEYS = new Set([
  "skillId",
  "skillName",
  "chapterTitle",
  "responsibility",
  "timeScaleLabel",
]);

function sanitizeGuideContextWhitelist(
  raw: Record<string, unknown>,
  stats: PrivacyScrubStats
): ReportGuideContext | undefined {
  scanUnknownObjectKeys(raw, ALLOWED_GUIDE_CONTEXT_KEYS, stats);
  const validSources = new Set([
    "s3_primary",
    "s3_alternative",
    "s5_smart_cross",
    "manual_explore",
    "pro_direct",
  ]);
  const source =
    typeof raw.source === "string" && validSources.has(raw.source)
      ? (raw.source as ReportGuideContext["source"])
      : "manual_explore";
  const out: ReportGuideContext = {
    source,
    originalQuestion:
      typeof raw.originalQuestion === "string"
        ? scrubDataImageUrlsInString(raw.originalQuestion, stats)
        : "",
    confirmedQuestion:
      typeof raw.confirmedQuestion === "string"
        ? scrubDataImageUrlsInString(raw.confirmedQuestion, stats)
        : "",
  };
  if (typeof raw.track === "string") out.track = raw.track as ReportGuideContext["track"];
  if (typeof raw.timeHorizon === "string" || raw.timeHorizon === null) {
    out.timeHorizon = raw.timeHorizon as ReportGuideContext["timeHorizon"];
  }
  if (typeof raw.subjectType === "string" || raw.subjectType === null) {
    out.subjectType = raw.subjectType as ReportGuideContext["subjectType"];
  }
  if (typeof raw.recommendationReason === "string") {
    out.recommendationReason = scrubDataImageUrlsInString(raw.recommendationReason, stats);
  }
  if (Array.isArray(raw.requiredMaterials)) {
    out.requiredMaterials = raw.requiredMaterials
      .filter((x): x is string => typeof x === "string")
      .map((s) => scrubDataImageUrlsInString(s, stats));
  }
  if (typeof raw.scopeAndLimits === "string") {
    out.scopeAndLimits = scrubDataImageUrlsInString(raw.scopeAndLimits, stats);
  }
  if (Array.isArray(raw.missingMaterials)) {
    out.missingMaterials = raw.missingMaterials
      .filter((x): x is string => typeof x === "string")
      .map((s) => scrubDataImageUrlsInString(s, stats));
  }
  if (Array.isArray(raw.negatedTopics)) {
    out.negatedTopics = raw.negatedTopics
      .filter((x): x is string => typeof x === "string")
      .map((s) => scrubDataImageUrlsInString(s, stats));
  }
  if (Array.isArray(raw.excludedSkillIds)) {
    out.excludedSkillIds = raw.excludedSkillIds
      .filter((x): x is string => typeof x === "string")
      .map((s) => scrubDataImageUrlsInString(s, stats));
  }
  if (typeof raw.confirmedAt === "string") {
    out.confirmedAt = scrubDataImageUrlsInString(raw.confirmedAt, stats);
  }
  if (isPlainObject(raw.smartCrossPlanSummary)) {
    const sum = raw.smartCrossPlanSummary;
    scanUnknownObjectKeys(sum, ALLOWED_SMART_CROSS_SUMMARY_KEYS, stats);
    const roles = Array.isArray(sum.roles)
      ? sum.roles
          .filter(isPlainObject)
          .map((r) => {
            scanUnknownObjectKeys(r, ALLOWED_SMART_CROSS_ROLE_KEYS, stats);
            return {
              skillId: typeof r.skillId === "string" ? scrubDataImageUrlsInString(r.skillId, stats) : "",
              skillName:
                typeof r.skillName === "string" ? scrubDataImageUrlsInString(r.skillName, stats) : "",
              chapterTitle:
                typeof r.chapterTitle === "string"
                  ? scrubDataImageUrlsInString(r.chapterTitle, stats)
                  : "",
              responsibility:
                typeof r.responsibility === "string"
                  ? scrubDataImageUrlsInString(r.responsibility, stats)
                  : "",
              timeScaleLabel:
                typeof r.timeScaleLabel === "string"
                  ? scrubDataImageUrlsInString(r.timeScaleLabel, stats)
                  : "",
            };
          })
      : [];
    out.smartCrossPlanSummary = {
      scenarioType: String(sum.scenarioType || "long_personal_cross") as NonNullable<
        ReportGuideContext["smartCrossPlanSummary"]
      >["scenarioType"],
      title: typeof sum.title === "string" ? scrubDataImageUrlsInString(sum.title, stats) : "",
      defaultCrossMode:
        typeof sum.defaultCrossMode === "string" &&
        VALID_CROSS_MODES.has(sum.defaultCrossMode as CrossSystemMode)
          ? (sum.defaultCrossMode as CrossSystemMode)
          : "independent_then_compare",
      roles,
    };
  }
  return out;
}

const ALLOWED_REPORT_KEYS = new Set([
  "id",
  "createdAt",
  "skillId",
  "skillName",
  "tone",
  "question",
  "contextJson",
  "readingMarkdown",
  "aiInterpreted",
  "imagesBase64",
  "features",
  "isPrivatePhoto",
  "analysisDate",
  "analysisScope",
  "guideContext",
  "promptWorkspace",
  "lastAiPromptHash",
  "lastAiModelLabel",
  "history",
]);

function sanitizeReportSessionWhitelist(
  session: ReportSession,
  stats: PrivacyScrubStats
): ReportSession {
  if (isPlainObject(session)) {
    scanUnknownObjectKeys(session as unknown as Record<string, unknown>, ALLOWED_REPORT_KEYS, stats);
  }
  if (Array.isArray(session.imagesBase64) && session.imagesBase64.length > 0) {
    stats.strippedPhotos = true;
  }
  if (session.isPrivatePhoto) {
    stats.strippedPhotos = true;
  }
  const cleanContext =
    (sanitizeDynamicChartContext(session.contextJson, stats) as Record<string, unknown>) || {};
  const cleanHistory = Array.isArray(session.history)
    ? session.history
        .filter(
          (m) =>
            isPlainObject(m) &&
            (m.role === "user" || m.role === "assistant") &&
            typeof m.content === "string"
        )
        .map((m) => {
          scanUnknownObjectKeys(
            m as unknown as Record<string, unknown>,
            new Set(["role", "content"]),
            stats
          );
          return {
            role: m.role,
            content: scrubDataImageUrlsInString(m.content, stats),
          };
        })
    : [];

  const out: ReportSession = {
    id: scrubDataImageUrlsInString(session.id, stats),
    createdAt: scrubDataImageUrlsInString(session.createdAt, stats),
    skillId: scrubDataImageUrlsInString(session.skillId, stats),
    skillName: scrubDataImageUrlsInString(session.skillName, stats),
    tone:
      session.tone === "brutal_honest" || session.tone === "academic_cited"
        ? session.tone
        : "balanced",
    question:
      typeof session.question === "string" ? scrubDataImageUrlsInString(session.question, stats) : "",
    contextJson: cleanContext,
    readingMarkdown:
      typeof session.readingMarkdown === "string"
        ? scrubDataImageUrlsInString(session.readingMarkdown, stats)
        : "",
    aiInterpreted: Boolean(session.aiInterpreted),
    imagesBase64: [],
    history: cleanHistory,
  };
  if (Array.isArray(session.features)) {
    out.features = session.features
      .map((f) => sanitizeKanxiangFeatureWhitelist(f, stats))
      .filter((f): f is KanxiangFeature => Boolean(f));
  }
  if (typeof session.analysisDate === "string" && isValidIsoCalendarDate(session.analysisDate)) {
    out.analysisDate = session.analysisDate;
  }
  if (
    session.analysisScope === "natal_only" ||
    session.analysisScope === "single_day" ||
    session.analysisScope === "next_7_days"
  ) {
    out.analysisScope = session.analysisScope;
  }
  if (isPlainObject(session.guideContext)) {
    out.guideContext = sanitizeGuideContextWhitelist(
      session.guideContext as unknown as Record<string, unknown>,
      stats
    );
  }
  if (isPlainObject(session.promptWorkspace)) {
    out.promptWorkspace = sanitizePromptWorkspaceWhitelist(
      session.promptWorkspace as unknown as Record<string, unknown>,
      stats
    );
  }
  if (typeof session.lastAiPromptHash === "string") {
    out.lastAiPromptHash = scrubDataImageUrlsInString(session.lastAiPromptHash, stats);
  }
  if (typeof session.lastAiModelLabel === "string") {
    out.lastAiModelLabel = scrubDataImageUrlsInString(session.lastAiModelLabel, stats);
  }
  return out;
}

const ALLOWED_TEMPLATE_KEYS = new Set([
  "id",
  "name",
  "stance",
  "expression",
  "depth",
  "citationMode",
  "crossSystemMode",
  "selectedDomains",
  "includeFiveYearTrend",
  "includeCoreAdvice",
  "createdAt",
]);

function sanitizeUserPromptTemplateWhitelist(
  raw: unknown,
  stats: PrivacyScrubStats
): UserPromptTemplate | null {
  if (!isPlainObject(raw)) return null;
  scanUnknownObjectKeys(raw, ALLOWED_TEMPLATE_KEYS, stats);
  if (typeof raw.id !== "string" || !raw.id.trim() || typeof raw.name !== "string" || !raw.name.trim()) {
    return null;
  }
  const out: UserPromptTemplate = {
    id: scrubDataImageUrlsInString(raw.id, stats),
    name: scrubDataImageUrlsInString(raw.name, stats),
    stance:
      typeof raw.stance === "string" && VALID_STANCES.has(raw.stance as PromptStance)
        ? (raw.stance as PromptStance)
        : "objective",
    expression:
      typeof raw.expression === "string" && VALID_EXPRESSIONS.has(raw.expression as PromptExpression)
        ? (raw.expression as PromptExpression)
        : "plain",
    depth:
      typeof raw.depth === "string" && VALID_DEPTHS.has(raw.depth as PromptDepth)
        ? (raw.depth as PromptDepth)
        : "standard",
    citationMode:
      typeof raw.citationMode === "string" && VALID_CITATIONS.has(raw.citationMode as ClassicCitationMode)
        ? (raw.citationMode as ClassicCitationMode)
        : "moderate",
    createdAt:
      typeof raw.createdAt === "string" && raw.createdAt
        ? scrubDataImageUrlsInString(raw.createdAt, stats)
        : new Date().toISOString(),
  };
  if (typeof raw.crossSystemMode === "string" && VALID_CROSS_MODES.has(raw.crossSystemMode as CrossSystemMode)) {
    out.crossSystemMode = raw.crossSystemMode as CrossSystemMode;
  }
  if (Array.isArray(raw.selectedDomains)) {
    out.selectedDomains = raw.selectedDomains.filter(
      (x): x is LifeDomainKey => typeof x === "string" && VALID_LIFE_DOMAINS.has(x as LifeDomainKey)
    );
  }
  if (typeof raw.includeFiveYearTrend === "boolean") out.includeFiveYearTrend = raw.includeFiveYearTrend;
  if (typeof raw.includeCoreAdvice === "boolean") out.includeCoreAdvice = raw.includeCoreAdvice;
  return out;
}

const ALLOWED_BOOKMARK_KEYS = new Set([
  "id",
  "bookId",
  "bookTitle",
  "chapterIdx",
  "chapterTitle",
  "pageIdx",
  "snippet",
  "createdAt",
]);

function sanitizeReaderBookmarkWhitelist(
  raw: unknown,
  stats: PrivacyScrubStats
): ReaderBookmark | null {
  if (!isPlainObject(raw)) return null;
  scanUnknownObjectKeys(raw, ALLOWED_BOOKMARK_KEYS, stats);
  if (
    typeof raw.id !== "string" ||
    !raw.id.trim() ||
    typeof raw.bookId !== "string" ||
    !raw.bookId.trim()
  ) {
    return null;
  }
  return {
    id: scrubDataImageUrlsInString(raw.id, stats),
    bookId: scrubDataImageUrlsInString(raw.bookId, stats),
    bookTitle:
      typeof raw.bookTitle === "string" ? scrubDataImageUrlsInString(raw.bookTitle, stats) : "",
    chapterIdx:
      typeof raw.chapterIdx === "number" && Number.isInteger(raw.chapterIdx) && raw.chapterIdx >= 0
        ? raw.chapterIdx
        : 0,
    chapterTitle:
      typeof raw.chapterTitle === "string"
        ? scrubDataImageUrlsInString(raw.chapterTitle, stats)
        : "",
    pageIdx:
      typeof raw.pageIdx === "number" && Number.isInteger(raw.pageIdx) && raw.pageIdx >= 0
        ? raw.pageIdx
        : 0,
    snippet: typeof raw.snippet === "string" ? scrubDataImageUrlsInString(raw.snippet, stats) : "",
    createdAt:
      typeof raw.createdAt === "string" && raw.createdAt
        ? scrubDataImageUrlsInString(raw.createdAt, stats)
        : new Date().toISOString(),
  };
}

const ALLOWED_ANNOTATION_KEYS = new Set([
  "id",
  "bookId",
  "bookTitle",
  "chapterIdx",
  "chapterTitle",
  "quote",
  "note",
  "createdAt",
]);

function sanitizeReaderAnnotationWhitelist(
  raw: unknown,
  stats: PrivacyScrubStats
): ReaderAnnotation | null {
  if (!isPlainObject(raw)) return null;
  scanUnknownObjectKeys(raw, ALLOWED_ANNOTATION_KEYS, stats);
  if (
    typeof raw.id !== "string" ||
    !raw.id.trim() ||
    typeof raw.bookId !== "string" ||
    !raw.bookId.trim()
  ) {
    return null;
  }
  return {
    id: scrubDataImageUrlsInString(raw.id, stats),
    bookId: scrubDataImageUrlsInString(raw.bookId, stats),
    bookTitle:
      typeof raw.bookTitle === "string" ? scrubDataImageUrlsInString(raw.bookTitle, stats) : "",
    chapterIdx:
      typeof raw.chapterIdx === "number" && Number.isInteger(raw.chapterIdx) && raw.chapterIdx >= 0
        ? raw.chapterIdx
        : 0,
    chapterTitle:
      typeof raw.chapterTitle === "string"
        ? scrubDataImageUrlsInString(raw.chapterTitle, stats)
        : "",
    quote: typeof raw.quote === "string" ? scrubDataImageUrlsInString(raw.quote, stats) : "",
    note: typeof raw.note === "string" ? scrubDataImageUrlsInString(raw.note, stats) : "",
    createdAt:
      typeof raw.createdAt === "string" && raw.createdAt
        ? scrubDataImageUrlsInString(raw.createdAt, stats)
        : new Date().toISOString(),
  };
}

const ALLOWED_REVIEW_KEYS = new Set([
  "reportId",
  "status",
  "actualFacts",
  "observedDate",
  "createdAt",
  "updatedAt",
]);

function sanitizeReviewRecordWhitelist(
  raw: ReportReviewRecord,
  stats?: PrivacyScrubStats
): ReportReviewRecord {
  if (stats && isPlainObject(raw)) {
    scanUnknownObjectKeys(raw as unknown as Record<string, unknown>, ALLOWED_REVIEW_KEYS, stats);
  }
  const scrub = (s: string) => (stats ? scrubDataImageUrlsInString(s, stats) : s);
  return {
    reportId: scrub(raw.reportId),
    status: raw.status,
    actualFacts: scrub(raw.actualFacts).trim().slice(0, 2000),
    ...(raw.observedDate && isValidIsoCalendarDate(raw.observedDate)
      ? { observedDate: raw.observedDate }
      : {}),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

const ALLOWED_REMINDER_KEYS = new Set([
  "reportId",
  "dueDate",
  "note",
  "state",
  "createdAt",
  "updatedAt",
]);

function sanitizeReminderRecordWhitelist(
  raw: ReviewReminderRecord,
  stats?: PrivacyScrubStats
): ReviewReminderRecord {
  if (stats && isPlainObject(raw)) {
    scanUnknownObjectKeys(raw as unknown as Record<string, unknown>, ALLOWED_REMINDER_KEYS, stats);
  }
  const scrub = (s: string) => (stats ? scrubDataImageUrlsInString(s, stats) : s);
  return {
    reportId: scrub(raw.reportId),
    dueDate: raw.dueDate,
    note: scrub(raw.note).trim().slice(0, 200),
    state: raw.state,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function sanitizeModuleDirectionsWhitelist(
  raw: unknown,
  stats: PrivacyScrubStats
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!isPlainObject(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (DANGEROUS_KEYS.has(k)) continue;
    const kind = classifySensitiveFieldKey(k);
    if (kind === "secret") {
      stats.strippedSecrets = true;
      continue;
    }
    if (kind === "photo") {
      stats.strippedPhotos = true;
      continue;
    }
    if (Array.isArray(v)) {
      out[k] = v
        .filter((x): x is string => typeof x === "string")
        .map((s) => scrubDataImageUrlsInString(s, stats));
    }
  }
  return out;
}

/**
 * 构建 V5-S8 / S8.1 脱敏严格嵌套白名单档案备份包：
 * - 严格排除 API Key、模型端点/模型配置与所有照片/Base64 图像（含 features/templates/bookmarks/annotations/contextJson 等嵌套字段）
 * - 完整保留普通与合参报告、生辰档案、收藏、四类复盘记录、本地提醒与古籍书签/批注
 */
export function buildArchiveBackupBundle(): ArchiveBackupBundle {
  const stats: PrivacyScrubStats = { strippedSecrets: false, strippedPhotos: false };
  const profiles = loadProfiles().map((p) => sanitizeBirthProfileWhitelist(p, stats));
  const activeProfileId = loadActiveProfileId(profiles);
  const history = loadHistory().map((s) => sanitizeReportSessionWhitelist(s, stats));
  const validReportIds = new Set(history.map((h) => h.id));

  const favoriteReports = Array.from(
    new Set(loadFavoriteReports().filter((id) => validReportIds.has(id)))
  );
  const reviews = loadReportReviews()
    .filter((r) => validReportIds.has(r.reportId))
    .map((r) => sanitizeReviewRecordWhitelist(r, stats));
  const reminders = loadReviewReminders()
    .filter((r) => validReportIds.has(r.reportId))
    .map((r) => sanitizeReminderRecordWhitelist(r, stats));

  const templates = loadUserPromptTemplates()
    .map((t) => sanitizeUserPromptTemplateWhitelist(t, stats))
    .filter((t): t is UserPromptTemplate => Boolean(t));
  const bookmarks = loadReaderBookmarks()
    .map((b) => sanitizeReaderBookmarkWhitelist(b, stats))
    .filter((b): b is ReaderBookmark => Boolean(b));
  const annotations = loadReaderAnnotations()
    .map((a) => sanitizeReaderAnnotationWhitelist(a, stats))
    .filter((a): a is ReaderAnnotation => Boolean(a));

  return {
    schema: ARCHIVE_BACKUP_SCHEMA,
    schemaVersion: ARCHIVE_BACKUP_SCHEMA_VERSION,
    version: "v5",
    exportedAt: new Date().toISOString(),
    excludedCategories: ["api_keys", "llm_endpoints_and_models", "photos_and_base64_images"],
    settings: extractSafeSettingsWhitelist(loadSettings(), stats),
    profiles,
    activeProfileId,
    history,
    favoriteReports,
    favoriteSkills: Array.from(new Set(loadFavoriteSkills())),
    reviews,
    reminders,
    templates,
    bookmarks,
    annotations,
    moduleDirections: sanitizeModuleDirectionsWhitelist(loadAllModuleDirections(), stats),
  };
}

export function exportArchiveBackupJson(): string {
  return JSON.stringify(buildArchiveBackupBundle(), null, 2);
}

export interface ValidatedImportBundle {
  isLegacyV5Backup: boolean;
  exportedAt: string;
  settings: ExportedSafeSettings | null;
  profiles: BirthProfile[];
  activeProfileId?: string;
  history: ReportSession[];
  favoriteReports: string[];
  favoriteSkills: string[];
  reviews: ReportReviewRecord[];
  reminders: ReviewReminderRecord[];
  templates: UserPromptTemplate[];
  bookmarks: ReaderBookmark[];
  annotations: ReaderAnnotation[];
  moduleDirections: Record<string, string[]>;
  strippedWarnings: string[];
  orphanReferenceCount: number;
}

export interface ArchiveImportPreview {
  ok: true;
  bundle: ValidatedImportBundle;
  counts: {
    profiles: number;
    totalReports: number;
    crossSystemReports: number;
    singleSystemReports: number;
    favoriteReports: number;
    favoriteSkills: number;
    reviews: number;
    reminders: number;
    templates: number;
    bookmarks: number;
    annotations: number;
  };
  conflicts: {
    profileIds: string[];
    reportIds: string[];
    reviewReportIds: string[];
    reminderReportIds: string[];
    totalConflicts: number;
  };
  strippedWarnings: string[];
  sensitiveDataWarning: string;
}

export interface ArchiveImportValidationError {
  ok: false;
  code:
    | "empty_input"
    | "file_too_large"
    | "invalid_json"
    | "unsafe_keys"
    | "unsupported_schema"
    | "unsupported_version"
    | "corrupted_payload";
  error: string;
}

function hasDangerousJsonPropertyKey(rawText: string): boolean {
  return /"(?:__proto__|constructor|prototype)"\s*:/.test(rawText);
}

function validateBirthProfile(
  raw: unknown,
  stats: PrivacyScrubStats
): BirthProfile | null {
  if (!isPlainObject(raw)) return null;
  if (
    typeof raw.id !== "string" ||
    !raw.id.trim() ||
    typeof raw.name !== "string" ||
    !raw.name.trim() ||
    (raw.gender !== "male" && raw.gender !== "female") ||
    typeof raw.solar_date !== "string" ||
    !isValidIsoCalendarDate(raw.solar_date) ||
    typeof raw.time_str !== "string" ||
    !/^\d{2}:\d{2}(?::\d{2})?$/.test(raw.time_str) ||
    typeof raw.city !== "string" ||
    typeof raw.latitude !== "number" ||
    !Number.isFinite(raw.latitude) ||
    typeof raw.longitude !== "number" ||
    !Number.isFinite(raw.longitude) ||
    typeof raw.timezone !== "string" ||
    !raw.timezone.trim()
  ) {
    return null;
  }
  return sanitizeBirthProfileWhitelist(raw as unknown as BirthProfile, stats);
}

function validateReportSession(
  raw: unknown,
  stats: PrivacyScrubStats
): ReportSession | null {
  if (!isPlainObject(raw)) return null;
  if (
    typeof raw.id !== "string" ||
    !raw.id.trim() ||
    typeof raw.createdAt !== "string" ||
    !raw.createdAt.trim() ||
    typeof raw.skillId !== "string" ||
    !raw.skillId.trim() ||
    typeof raw.skillName !== "string" ||
    !raw.skillName.trim() ||
    !isPlainObject(raw.contextJson)
  ) {
    return null;
  }
  return sanitizeReportSessionWhitelist(raw as unknown as ReportSession, stats);
}

function validateReviewRecord(
  raw: unknown,
  stats: PrivacyScrubStats
): ReportReviewRecord | null {
  if (!isPlainObject(raw)) return null;
  if (
    typeof raw.reportId !== "string" ||
    !raw.reportId.trim() ||
    typeof raw.status !== "string" ||
    !VALID_REVIEW_STATUSES.has(raw.status as ReportReviewStatus) ||
    typeof raw.actualFacts !== "string"
  ) {
    return null;
  }
  if (
    raw.observedDate !== undefined &&
    (typeof raw.observedDate !== "string" || !isValidIsoCalendarDate(raw.observedDate))
  ) {
    return null;
  }
  const now = new Date().toISOString();
  const base: ReportReviewRecord = {
    reportId: raw.reportId,
    status: raw.status as ReportReviewStatus,
    actualFacts: raw.actualFacts,
    ...(typeof raw.observedDate === "string" ? { observedDate: raw.observedDate } : {}),
    createdAt: typeof raw.createdAt === "string" && raw.createdAt ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === "string" && raw.updatedAt ? raw.updatedAt : now,
  };
  scanUnknownObjectKeys(raw, ALLOWED_REVIEW_KEYS, stats);
  return sanitizeReviewRecordWhitelist(base, stats);
}

function validateReminderRecord(
  raw: unknown,
  stats: PrivacyScrubStats
): ReviewReminderRecord | null {
  if (!isPlainObject(raw)) return null;
  if (
    typeof raw.reportId !== "string" ||
    !raw.reportId.trim() ||
    typeof raw.dueDate !== "string" ||
    !isValidIsoCalendarDate(raw.dueDate) ||
    typeof raw.state !== "string" ||
    !VALID_REMINDER_STATES.has(raw.state)
  ) {
    return null;
  }
  const now = new Date().toISOString();
  const base: ReviewReminderRecord = {
    reportId: raw.reportId,
    dueDate: raw.dueDate,
    note: typeof raw.note === "string" ? raw.note : "",
    state: raw.state as ReviewReminderRecord["state"],
    createdAt: typeof raw.createdAt === "string" && raw.createdAt ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === "string" && raw.updatedAt ? raw.updatedAt : now,
  };
  scanUnknownObjectKeys(raw, ALLOWED_REMINDER_KEYS, stats);
  return sanitizeReminderRecordWhitelist(base, stats);
}

export function previewArchiveImport(
  rawText: string
): ArchiveImportPreview | ArchiveImportValidationError {
  if (!rawText || !rawText.trim()) {
    return { ok: false, code: "empty_input", error: "导入内容为空，请选择或粘贴备份 JSON 文件。" };
  }
  if (rawText.length > MAX_IMPORT_BYTES) {
    return {
      ok: false,
      code: "file_too_large",
      error: "导入文件超过 8 MB 安全上限，已拒绝解析，本机数据未改动。",
    };
  }
  if (hasDangerousJsonPropertyKey(rawText)) {
    return {
      ok: false,
      code: "unsafe_keys",
      error: "检测到不安全的键名（原型污染风险），已拒绝导入，本机数据未改动。",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      code: "invalid_json",
      error: "文件不是合法的 JSON 格式，可能已损坏或被截断，本机数据未改动。",
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      code: "corrupted_payload",
      error: "备份根节点必须为 JSON 对象，已拒绝导入，本机数据未改动。",
    };
  }

  const hasS8Schema = parsed.schema !== undefined;
  if (hasS8Schema && parsed.schema !== ARCHIVE_BACKUP_SCHEMA) {
    return {
      ok: false,
      code: "unsupported_schema",
      error: `不识别的备份格式（schema=${String(parsed.schema)}），仅支持术数口袋 V5 档案备份。`,
    };
  }

  if (parsed.schemaVersion !== undefined && parsed.schemaVersion !== ARCHIVE_BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      code: "unsupported_version",
      error: `不支持的备份结构版本（schemaVersion=${String(parsed.schemaVersion)}），当前仅支持版本 ${ARCHIVE_BACKUP_SCHEMA_VERSION}。`,
    };
  }

  if (parsed.version !== "v5") {
    return {
      ok: false,
      code: "unsupported_version",
      error: `备份版本不匹配（version=${String(parsed.version ?? "缺失")}），仅支持术数口袋 V5 备份文件。`,
    };
  }

  const isLegacyV5Backup = !hasS8Schema;
  const stats: PrivacyScrubStats = { strippedSecrets: false, strippedPhotos: false };

  // 校验主要集合类型（存在但不是数组则判定损坏）
  const mustBeArrayKeys = [
    "profiles",
    "history",
    "favoriteReports",
    "favoriteSkills",
    "favorites",
    "reviews",
    "reminders",
    "templates",
    "bookmarks",
    "annotations",
  ] as const;
  for (const key of mustBeArrayKeys) {
    if (parsed[key] !== undefined && !Array.isArray(parsed[key])) {
      return {
        ok: false,
        code: "corrupted_payload",
        error: `备份字段「${key}」格式损坏（应为数组），已拒绝导入，本机数据未改动。`,
      };
    }
  }

  const profiles: BirthProfile[] = [];
  const seenProfileIds = new Set<string>();
  if (Array.isArray(parsed.profiles)) {
    for (const item of parsed.profiles) {
      const valid = validateBirthProfile(item, stats);
      if (!valid) {
        return {
          ok: false,
          code: "corrupted_payload",
          error: "生辰档案条目存在缺失、非法生辰日期或损坏字段，已拒绝导入，本机数据未改动。",
        };
      }
      if (seenProfileIds.has(valid.id)) {
        return {
          ok: false,
          code: "corrupted_payload",
          error: `备份中存在重复的生辰档案 ID（${valid.id}），已拒绝导入，本机数据未改动。`,
        };
      }
      seenProfileIds.add(valid.id);
      profiles.push(valid);
    }
  }

  const history: ReportSession[] = [];
  const seenReportIds = new Set<string>();
  if (Array.isArray(parsed.history)) {
    for (const item of parsed.history) {
      const valid = validateReportSession(item, stats);
      if (!valid) {
        return {
          ok: false,
          code: "corrupted_payload",
          error: "历史报告条目缺少必要字段或盘面结构损坏，已拒绝导入，本机数据未改动。",
        };
      }
      if (seenReportIds.has(valid.id)) {
        return {
          ok: false,
          code: "corrupted_payload",
          error: `备份中存在重复的报告 ID（${valid.id}），为避免事件关联错乱已拒绝导入，本机数据未改动。`,
        };
      }
      seenReportIds.add(valid.id);
      history.push(valid);
    }
  }

  const rawReviews: ReportReviewRecord[] = [];
  const seenReviewIds = new Set<string>();
  if (Array.isArray(parsed.reviews)) {
    for (const item of parsed.reviews) {
      const valid = validateReviewRecord(item, stats);
      if (!valid) {
        return {
          ok: false,
          code: "corrupted_payload",
          error: "复盘记录包含非法反馈类别、非法观察日期或损坏字段，已拒绝导入，本机数据未改动。",
        };
      }
      if (seenReviewIds.has(valid.reportId)) {
        return {
          ok: false,
          code: "corrupted_payload",
          error: `备份中存在重复的复盘报告 ID（${valid.reportId}），已拒绝导入，本机数据未改动。`,
        };
      }
      seenReviewIds.add(valid.reportId);
      rawReviews.push(valid);
    }
  }

  const rawReminders: ReviewReminderRecord[] = [];
  const seenReminderIds = new Set<string>();
  if (Array.isArray(parsed.reminders)) {
    for (const item of parsed.reminders) {
      const valid = validateReminderRecord(item, stats);
      if (!valid) {
        return {
          ok: false,
          code: "corrupted_payload",
          error: "复盘提醒包含非法日期或状态字段，已拒绝导入，本机数据未改动。",
        };
      }
      if (seenReminderIds.has(valid.reportId)) {
        return {
          ok: false,
          code: "corrupted_payload",
          error: `备份中存在重复的提醒报告 ID（${valid.reportId}），已拒绝导入，本机数据未改动。`,
        };
      }
      seenReminderIds.add(valid.reportId);
      rawReminders.push(valid);
    }
  }

  const rawFavReports = Array.isArray(parsed.favoriteReports)
    ? Array.from(
        new Set(
          parsed.favoriteReports.filter(
            (x): x is string => typeof x === "string" && x.trim().length > 0
          )
        )
      )
    : [];

  // V5-S8.1: 孤立引用隔离 —— 备份中收藏/复盘/提醒必须指向本备份内真实存在的报告 ID，严禁串接到本机同名或复用 ID 报告
  const incomingReportIdSet = seenReportIds;
  const favoriteReports = rawFavReports.filter((id) => incomingReportIdSet.has(id));
  const reviews = rawReviews.filter((r) => incomingReportIdSet.has(r.reportId));
  const reminders = rawReminders.filter((r) => incomingReportIdSet.has(r.reportId));
  const orphanReferenceCount =
    rawFavReports.length -
    favoriteReports.length +
    (rawReviews.length - reviews.length) +
    (rawReminders.length - reminders.length);

  const rawFavSkills = Array.isArray(parsed.favoriteSkills)
    ? parsed.favoriteSkills
    : Array.isArray(parsed.favorites)
      ? parsed.favorites
      : [];
  const favoriteSkills = Array.from(
    new Set(rawFavSkills.filter((x): x is string => typeof x === "string" && x.trim().length > 0))
  );

  const templates: UserPromptTemplate[] = [];
  if (Array.isArray(parsed.templates)) {
    const seen = new Set<string>();
    for (const item of parsed.templates) {
      const valid = sanitizeUserPromptTemplateWhitelist(item, stats);
      if (valid && !seen.has(valid.id)) {
        seen.add(valid.id);
        templates.push(valid);
      }
    }
  }

  const bookmarks: ReaderBookmark[] = [];
  if (Array.isArray(parsed.bookmarks)) {
    const seen = new Set<string>();
    for (const item of parsed.bookmarks) {
      const valid = sanitizeReaderBookmarkWhitelist(item, stats);
      if (valid && !seen.has(valid.id)) {
        seen.add(valid.id);
        bookmarks.push(valid);
      }
    }
  }

  const annotations: ReaderAnnotation[] = [];
  if (Array.isArray(parsed.annotations)) {
    const seen = new Set<string>();
    for (const item of parsed.annotations) {
      const valid = sanitizeReaderAnnotationWhitelist(item, stats);
      if (valid && !seen.has(valid.id)) {
        seen.add(valid.id);
        annotations.push(valid);
      }
    }
  }

  const moduleDirections = sanitizeModuleDirectionsWhitelist(parsed.moduleDirections, stats);
  const safeSettings = isPlainObject(parsed.settings)
    ? extractSafeSettingsWhitelist(parsed.settings, stats)
    : null;

  const strippedWarnings: string[] = [];
  if (stats.strippedSecrets) {
    strippedWarnings.push("检测到备份中夹带 API Key 或模型端点字段，已自动忽略，本机密钥配置不受影响。");
  }
  if (stats.strippedPhotos) {
    strippedWarnings.push("检测到备份中包含图像/Base64 字段，已按隐私红线自动剥离。");
  }
  if (orphanReferenceCount > 0) {
    strippedWarnings.push(
      `检测到 ${orphanReferenceCount} 条未关联到备份内报告的孤立收藏/复盘/提醒引用，已自动丢弃以防串用。`
    );
  }

  const bundle: ValidatedImportBundle = {
    isLegacyV5Backup,
    exportedAt: typeof parsed.exportedAt === "string" ? parsed.exportedAt : "",
    settings: safeSettings,
    profiles,
    activeProfileId: typeof parsed.activeProfileId === "string" ? parsed.activeProfileId : undefined,
    history,
    favoriteReports,
    favoriteSkills,
    reviews,
    reminders,
    templates,
    bookmarks,
    annotations,
    moduleDirections,
    strippedWarnings,
    orphanReferenceCount,
  };

  // 计算与本机现有数据的冲突
  const localProfileIds = new Set(loadProfiles().map((p) => p.id));
  const localReportIds = new Set(loadHistory().map((h) => h.id));
  const localReviewIds = new Set(loadReportReviews().map((r) => r.reportId));
  const localReminderIds = new Set(loadReviewReminders().map((r) => r.reportId));

  const conflictingProfileIds = profiles.filter((p) => localProfileIds.has(p.id)).map((p) => p.id);
  const conflictingReportIds = history.filter((h) => localReportIds.has(h.id)).map((h) => h.id);
  const conflictingReviewReportIds = reviews
    .filter((r) => localReviewIds.has(r.reportId))
    .map((r) => r.reportId);
  const conflictingReminderReportIds = reminders
    .filter((r) => localReminderIds.has(r.reportId))
    .map((r) => r.reportId);

  const crossSystemReports = history.filter((h) => h.skillId === "cross-system").length;

  return {
    ok: true,
    bundle,
    counts: {
      profiles: profiles.length,
      totalReports: history.length,
      crossSystemReports,
      singleSystemReports: history.length - crossSystemReports,
      favoriteReports: favoriteReports.length,
      favoriteSkills: favoriteSkills.length,
      reviews: reviews.length,
      reminders: reminders.length,
      templates: templates.length,
      bookmarks: bookmarks.length,
      annotations: annotations.length,
    },
    conflicts: {
      profileIds: conflictingProfileIds,
      reportIds: conflictingReportIds,
      reviewReportIds: conflictingReviewReportIds,
      reminderReportIds: conflictingReminderReportIds,
      totalConflicts:
        conflictingProfileIds.length +
        conflictingReportIds.length +
        conflictingReviewReportIds.length +
        conflictingReminderReportIds.length,
    },
    strippedWarnings,
    sensitiveDataWarning:
      "该备份包含个人生辰、问事记录与复盘笔记，导入过程仅在当前浏览器本地执行，不会上传至任何服务器。",
  };
}

export interface ArchiveImportApplyResult {
  ok: boolean;
  code?:
    | ArchiveImportValidationError["code"]
    | "pending_transaction_recovery"
    | "quota_exceeded"
    | "storage_error";
  error?: string;
  warning?: string;
  rolledBack?: boolean;
  rollbackFailed?: boolean;
  recoveryJournalPersisted?: boolean;
  cleanupFailed?: boolean;
  unrestoredKeys?: string[];
  appliedSummary?: {
    profiles: number;
    history: number;
    favoriteReports: number;
    favoriteSkills: number;
    reviews: number;
    reminders: number;
  };
  strippedWarnings?: string[];
}

function mergeByKey<T>(
  localList: T[],
  incomingList: T[],
  getKey: (item: T) => string,
  strategy: ArchiveImportStrategy
): T[] {
  if (strategy === "replace_all") {
    const seen = new Set<string>();
    const out: T[] = [];
    for (const item of incomingList) {
      const k = getKey(item);
      if (!seen.has(k)) {
        seen.add(k);
        out.push(item);
      }
    }
    return out;
  }

  const map = new Map<string, T>();
  if (strategy === "merge_keep_local") {
    for (const item of localList) map.set(getKey(item), item);
    for (const item of incomingList) {
      const k = getKey(item);
      if (!map.has(k)) map.set(k, item);
    }
  } else {
    // merge_overwrite_conflicts
    for (const item of localList) map.set(getKey(item), item);
    for (const item of incomingList) {
      map.set(getKey(item), item);
    }
  }
  return Array.from(map.values());
}

/**
 * 原子导入档案备份（V5-S8.1 加固版）：
 * - 去掉所有静默截断（40/100/20/60/41），完整保留所有合法记录
 * - 同 ID 冲突按“整份事件”决策（收藏/复盘/提醒严格跟随胜出方，绝不跨盘面串用）
 * - 写入前先持久化事务恢复日志（WAL）；任何写入失败后先尝试回滚并逐键核验，
 *   严禁在回滚失败时假报“已回滚”，保留事务日志支持后续恢复
 * - 绝不覆盖本机已配置的 API Key 与模型端点
 */
export function applyArchiveImport(
  rawText: string,
  strategy: ArchiveImportStrategy = "merge_keep_local"
): ArchiveImportApplyResult {
  // V5-S8.2: 事务屏障优先检查 —— 未恢复异常事务时绝不允许二次导入覆盖唯一日志
  const pendingTx = getPendingArchiveTransactionState();
  if (pendingTx.needsRollback || pendingTx.corrupted) {
    const prevLabel = getArchiveOperationLabel(pendingTx.journal?.operation);
    return {
      ok: false,
      code: "pending_transaction_recovery",
      rolledBack: false,
      rollbackFailed: false,
      recoveryJournalPersisted: true,
      error: pendingTx.corrupted
        ? "检测到损坏的本地事务日志，已暂停本次档案导入；请先清理或恢复事务日志后再重试。"
        : `检测到未恢复的「${prevLabel}」异常事务日志，为防止覆盖原恢复快照，已拒绝二次导入。请先完成事务恢复后再重试。`,
    };
  }

  const preview = previewArchiveImport(rawText);
  if (!preview.ok) {
    return { ok: false, code: preview.code, error: preview.error };
  }

  const { bundle } = preview;
  const allKeys = Object.values(V5_ARCHIVE_STORAGE_KEYS);

  // 1. Settings: 仅合并非密钥白名单偏好，100% 保留本机 API Key 与模型配置
  const localSettings = loadSettings();
  const nextSettings: AppSettings =
    bundle.settings && strategy !== "merge_keep_local"
      ? {
          ...localSettings,
          ...bundle.settings,
          llmProvider: localSettings.llmProvider,
          llmBaseUrl: localSettings.llmBaseUrl,
          llmApiKey: localSettings.llmApiKey,
          llmModel: localSettings.llmModel,
          visionBaseUrl: localSettings.visionBaseUrl,
          visionApiKey: localSettings.visionApiKey,
          visionModel: localSettings.visionModel,
        }
      : localSettings;

  // 2. Profiles（无截断）
  const localProfiles = loadProfiles();
  let nextProfiles = mergeByKey(localProfiles, bundle.profiles, (p) => p.id, strategy);
  if (nextProfiles.length === 0) {
    nextProfiles = DEFAULT_PROFILES;
  }
  const localActiveId = loadActiveProfileId(localProfiles);
  const preferredActiveId =
    strategy === "replace_all" && bundle.activeProfileId
      ? bundle.activeProfileId
      : localActiveId;
  const nextActiveProfileId = nextProfiles.some((p) => p.id === preferredActiveId)
    ? preferredActiveId
    : nextProfiles[0].id;

  // 3. History（普通与合参报告完整保留，无静默截断，按创建时间倒序，强制 imagesBase64=[]）
  const localHistory = loadHistory();
  const localHistoryIdSet = new Set(localHistory.map((h) => h.id));
  const incomingHistoryIdSet = new Set(bundle.history.map((h) => h.id));

  const mergedHistory = mergeByKey(localHistory, bundle.history, (h) => h.id, strategy)
    .map((h) => ({ ...h, imagesBase64: [] }))
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));

  // V5-S8.1: 整份事件归属决策 —— 每个存活 reportId 严格归属 "local" 或 "incoming" 一方
  const eventOwner = new Map<string, "local" | "incoming">();
  for (const h of mergedHistory) {
    if (strategy === "replace_all") {
      eventOwner.set(h.id, "incoming");
    } else if (strategy === "merge_keep_local") {
      eventOwner.set(h.id, localHistoryIdSet.has(h.id) ? "local" : "incoming");
    } else {
      // merge_overwrite_conflicts
      eventOwner.set(h.id, incomingHistoryIdSet.has(h.id) ? "incoming" : "local");
    }
  }

  // 4. Report favorites, reviews, reminders（严格按整份事件归属，绝不跨盘面串用、绝不截断、绝不保留孤立引用）
  const localFavReportSet = new Set(loadFavoriteReports());
  const incomingFavReportSet = new Set(bundle.favoriteReports);
  const localReviewByReportId = new Map(loadReportReviews().map((r) => [r.reportId, r]));
  const incomingReviewByReportId = new Map(bundle.reviews.map((r) => [r.reportId, r]));
  const localReminderByReportId = new Map(loadReviewReminders().map((r) => [r.reportId, r]));
  const incomingReminderByReportId = new Map(bundle.reminders.map((r) => [r.reportId, r]));

  const nextFavoriteReports: string[] = [];
  const nextReviews: ReportReviewRecord[] = [];
  const nextReminders: ReviewReminderRecord[] = [];

  for (const h of mergedHistory) {
    const owner = eventOwner.get(h.id);
    if (owner === "local") {
      if (localFavReportSet.has(h.id)) nextFavoriteReports.push(h.id);
      const rev = localReviewByReportId.get(h.id);
      if (rev) nextReviews.push(rev);
      const rem = localReminderByReportId.get(h.id);
      if (rem) nextReminders.push(rem);
    } else if (owner === "incoming") {
      if (incomingFavReportSet.has(h.id)) nextFavoriteReports.push(h.id);
      const rev = incomingReviewByReportId.get(h.id);
      if (rev) nextReviews.push(rev);
      const rem = incomingReminderByReportId.get(h.id);
      if (rem) nextReminders.push(rem);
    }
  }

  // 5. Skill favorites, templates, bookmarks, annotations, moduleDirections（均无静默截断）
  const nextFavoriteSkills = Array.from(
    new Set(
      strategy === "replace_all"
        ? bundle.favoriteSkills
        : [...loadFavoriteSkills(), ...bundle.favoriteSkills]
    )
  );

  const nextTemplates = mergeByKey(
    loadUserPromptTemplates(),
    bundle.templates,
    (t) => t.id,
    strategy
  );

  const nextBookmarks = mergeByKey(
    loadReaderBookmarks(),
    bundle.bookmarks,
    (b) => b.id,
    strategy
  );

  const nextAnnotations = mergeByKey(
    loadReaderAnnotations(),
    bundle.annotations,
    (a) => a.id,
    strategy
  );

  const localDirs = loadAllModuleDirections();
  const nextModuleDirections: Record<string, string[]> =
    strategy === "replace_all"
      ? { ...bundle.moduleDirections }
      : strategy === "merge_overwrite_conflicts"
        ? { ...localDirs, ...bundle.moduleDirections }
        : { ...bundle.moduleDirections, ...localDirs };

  const writes: Array<[string, string]> = [
    [V5_ARCHIVE_STORAGE_KEYS.settings, JSON.stringify(nextSettings)],
    [V5_ARCHIVE_STORAGE_KEYS.profiles, JSON.stringify(nextProfiles)],
    [V5_ARCHIVE_STORAGE_KEYS.activeProfile, nextActiveProfileId],
    [V5_ARCHIVE_STORAGE_KEYS.history, JSON.stringify(mergedHistory)],
    [V5_ARCHIVE_STORAGE_KEYS.favoriteReports, JSON.stringify(nextFavoriteReports)],
    [V5_ARCHIVE_STORAGE_KEYS.favoriteSkills, JSON.stringify(nextFavoriteSkills)],
    [V5_ARCHIVE_STORAGE_KEYS.reportReviews, JSON.stringify(nextReviews)],
    [V5_ARCHIVE_STORAGE_KEYS.reviewReminders, JSON.stringify(nextReminders)],
    [V5_ARCHIVE_STORAGE_KEYS.promptTemplates, JSON.stringify(nextTemplates)],
    [V5_ARCHIVE_STORAGE_KEYS.readerBookmarks, JSON.stringify(nextBookmarks)],
    [V5_ARCHIVE_STORAGE_KEYS.readerAnnotations, JSON.stringify(nextAnnotations)],
    [V5_ARCHIVE_STORAGE_KEYS.moduleDirections, JSON.stringify(nextModuleDirections)],
  ];

  const tx = executeArchiveTransaction({
    operation: "import",
    targetKeys: allKeys,
    writes,
    meta: { strategy },
  });

  if (!tx.ok) {
    return {
      ok: false,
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
    cleanupFailed: tx.cleanupFailed,
    warning: tx.warning,
    appliedSummary: {
      profiles: nextProfiles.length,
      history: mergedHistory.length,
      favoriteReports: nextFavoriteReports.length,
      favoriteSkills: nextFavoriteSkills.length,
      reviews: nextReviews.length,
      reminders: nextReminders.length,
    },
    strippedWarnings: bundle.strippedWarnings,
  };
}

export function resetSafeSettingsDefaults(): AppSettings {
  const cur = loadSettings();
  return {
    ...DEFAULT_SETTINGS,
    llmProvider: cur.llmProvider,
    llmBaseUrl: cur.llmBaseUrl,
    llmApiKey: cur.llmApiKey,
    llmModel: cur.llmModel,
    visionBaseUrl: cur.visionBaseUrl,
    visionApiKey: cur.visionApiKey,
    visionModel: cur.visionModel,
  };
}
