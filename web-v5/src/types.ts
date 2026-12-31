export type ToneMode = "balanced" | "brutal_honest" | "academic_cited";
export type ScriptLocale = "zh-CN" | "zh-TW";
export type FontSizeScale = "sm" | "md" | "lg" | "xl";
export type AppMode = "guide" | "pro";
export type PreferredAiChannel = "external_copy" | "builtin_key";
export type GuideTab = "home" | "explore" | "archive" | "me";
export type GuideQuestionCategoryId =
  | "love"
  | "career"
  | "immediate"
  | "self"
  | "social"
  | "date";

export type ClarifySlotKey = "goal" | "subject" | "timeRange" | "background";
export type ClarifyTimeHorizon =
  | "immediate_days"
  | "short_months"
  | "medium_year"
  | "long_multi_year"
  | "unsure"
  | "skipped"
  | null;
export type ClarifySubjectType =
  | "self"
  | "two_people"
  | "specific_event"
  | "dates_candidates"
  | "unsure"
  | "skipped"
  | null;
export type ClarifyTrackType =
  | "short_event"
  | "long_personal"
  | "relationship_pair"
  | "date_selection"
  | "environment"
  | "classic_study"
  | "visual_request"
  | "out_of_scope"
  | "unsure";

export type MaterialAvailability = "yes" | "no" | "unknown";

export interface UserMaterialChecklist {
  hasBirthDate?: MaterialAvailability;
  hasExactBirthTime?: MaterialAvailability;
  hasPartnerBirthDate?: MaterialAvailability;
  hasPartnerBirthTime?: MaterialAvailability;
  hasCandidateDates?: MaterialAvailability;
  hasHouseFacingAndPeriod?: MaterialAvailability;
}

export interface ClarifyDetectedIntent {
  id: string;
  code: string;
  label: string;
  desc: string;
  categoryId: GuideQuestionCategoryId;
  track: ClarifyTrackType;
  impliesSubject?: ClarifySubjectType;
  impliesTimeHorizon?: ClarifyTimeHorizon;
  evidence: string;
}

export type OutOfScopeReason =
  | "medical"
  | "legal"
  | "financial_gambling"
  | "crisis"
  | null;

export interface ClarifySlotValue {
  value: string;
  code?: string;
  source: "extracted" | "selected" | "custom" | "unsure" | "skipped";
  evidence?: string;
}

export interface ModuleConstraintConflict {
  skillId: string;
  skillName: string;
  reason: string;
}

export interface ClarifyModuleConstraints {
  /** 用户显式排除的术数 ID（含冲突按安全优先归入排除） */
  excludedSkillIds: string[];
  /** 用户显式偏好/优先的术数 ID（不含已排除与冲突项） */
  preferredSkillIds: string[];
  /** 用户显式「仅限/只看/只要」指定的术数 ID（非空时仅允许从中推荐） */
  onlySkillIds: string[];
  /** 用户是否明确提出过「仅限/只看」指定（即使全部冲突或被拦截也保留标记） */
  hadExclusiveRequest?: boolean;
  /** 同术数或异名同术被同时排除与指定时记录的真实冲突 */
  conflicts: ModuleConstraintConflict[];
  /** 转折改口记录（例如“本来想看八字，现在改看紫微”） */
  revisionNotes: string[];
}

export interface ClarifiedQuestionResult {
  id: string;
  originalQuestion: string;
  categoryId: GuideQuestionCategoryId;
  goal: ClarifySlotValue | null;
  subject: ClarifySlotValue | null;
  timeRange: ClarifySlotValue | null;
  background: ClarifySlotValue | null;
  track: ClarifyTrackType;
  timeHorizon: ClarifyTimeHorizon;
  subjectType: ClarifySubjectType;
  skippedExplicitSlots: ClarifySlotKey[];
  askedRounds: number;
  confirmedQuestion: string;
  materialNotes: string[];
  confirmedAt: string;
  /** P1-1: 显式否定排除的主题、复杂多意图列表、资料可得性信号与编辑重判标记 */
  negatedTopics?: string[];
  isMultiIntent?: boolean;
  detectedIntents?: ClarifyDetectedIntent[];
  materials?: UserMaterialChecklist;
  outOfScopeReason?: OutOfScopeReason;
  reEvaluatedFromEdit?: boolean;
  /** S3.1: 剥离否定片段后的纯正向意图文本与 41 术数级排除/偏好/仅限/冲突约束 */
  positiveText?: string;
  moduleConstraints?: ClarifyModuleConstraints;
}

export interface ClarifierDraftProgress {
  originalQuestion: string;
  categoryId: GuideQuestionCategoryId;
  roundIndex: 0 | 1 | 2;
  answers: Partial<Record<ClarifySlotKey, ClarifySlotValue>>;
  customNotes: Partial<Record<ClarifySlotKey, string>>;
  editedConfirmedQuestion?: string;
  updatedAt: string;
}

export interface QuestionDraft {
  text: string;
  categoryId: GuideQuestionCategoryId | null;
  clarified?: ClarifiedQuestionResult | null;
  clarifyProgress?: ClarifierDraftProgress | null;
  materialOverrides?: UserMaterialChecklist | null;
  updatedAt: string;
}
export type CrossSystemMode =
  | "independent_then_compare"
  | "independent_only"
  | "focused_cross"
  | "divergence_focus";

/** V5-S5: 智能合参各体系职责与时间尺度定义（可选增强，绝不强迫合参） */
export type CrossSystemSlotRoleId =
  | "long_term_career"
  | "immediate_interview_event"
  | "long_term_personal"
  | "long_term_blueprint"
  | "immediate_action"
  | "relationship_core"
  | "relationship_immediate"
  | "date_selection"
  | "timing_strategy"
  | "environment_space"
  | "custom_manual";

export type CrossSystemTimeScale =
  | "long_multi_year"
  | "static_blueprint"
  | "short_event"
  | "pair_static"
  | "date_window"
  | "space_annual";

export interface CrossSystemSlotSpec {
  slotId: string;
  roleId: CrossSystemSlotRoleId;
  chapterTitle: string;
  responsibility: string;
  timeScale: CrossSystemTimeScale;
  timeScaleLabel: string;
  skillId: string;
  skillName: string;
  requiredInputs: string[];
  scopeAndLimits: string;
  materialStatus: "ready" | "needs_input" | "partial_fallback";
  replacementSkillIds: string[];
  /** 为 true 时该分章禁止注入通用人生六领域与多年大运走势 */
  forbidNatalLifeDomains: boolean;
}

export type SmartCrossScenarioType =
  | "job_change_dual_horizon"
  | "long_personal_cross"
  | "short_event_cross"
  | "relationship_cross"
  | "date_strategy_cross"
  | "environment_date_cross"
  | "exclusive_multi_skill";

export interface SmartCrossSystemPlan {
  id: string;
  scenarioType: SmartCrossScenarioType;
  title: string;
  summary: string;
  slots: CrossSystemSlotSpec[];
  defaultCrossMode: CrossSystemMode;
  honestNotices: string[];
  missingMaterials: string[];
  excludedSkillIds: string[];
  effectiveMaterials?: UserMaterialChecklist;
  exclusiveMode: boolean;
  confirmedQuestion: string;
  originalQuestion: string;
}

export type CrossSystemPersonScope =
  | "single_a"
  | "pair_ab"
  | "event_only"
  | "environment_only"
  | "date_only"
  | "macro_year";

export interface CrossSystemPersonSummary {
  profileId?: string;
  name: string;
  gender?: "male" | "female";
  solar_date?: string;
  time_str?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
  dst_preference?: DstPreference;
}

export interface CrossSystemCastMeta {
  cast_time?: string;
  cast_timezone?: string;
  dst_preference?: DstPreference;
  city?: string;
}

export interface CrossSystemEvidenceCard {
  /** V5-S6-C.3: 稳定子盘唯一标识（绑定当前合参报告内分盘序号与体系 ID） */
  sub_card_id?: string;
  system_id: string;
  system_name: string;
  summary_zh: string;
  /** V5-S6-C.3: 本分盘实际离线引擎结构化盘面（仅限本分盘，严禁混入其他体系或无关人物） */
  sub_context?: Record<string, unknown>;
  /** V5-S6-C.3: 本分盘人物与时间作用域隔离元数据 */
  person_scope?: CrossSystemPersonScope;
  person_a?: CrossSystemPersonSummary;
  person_b?: CrossSystemPersonSummary;
  cast_meta?: CrossSystemCastMeta;
  /** V5-S6-B: 真实排盘提取的本体系检索关键词与结构化摘要条件（避免合参仅凭泛文本误匹配古籍） */
  chart_terms?: string[];
  /** V5-S5 可选结构化分章元信息（旧版合参记录缺失时无缝向后兼容） */
  chapter_title?: string;
  responsibility?: string;
  time_scale?: CrossSystemTimeScale;
  time_scale_label?: string;
  required_inputs?: string[];
  forbid_natal_life_domains?: boolean;
  allow_life_domains?: boolean;
  allow_five_year_trend?: boolean;
  timing_term?: string;
  timing_unavailable_reason?: string;
}
export type AnalysisScope = "natal_only" | "single_day" | "next_7_days";
export type PromptStance = "positive" | "objective" | "critique_only";
export type PromptExpression =
  | "academic"
  | "plain"
  | "classic_cited"
  | "direct_conclusion"
  | "deep_research";
export type PromptDepth = "brief" | "standard" | "pro" | "deep_research";
export type ClassicCitationMode = "none" | "moderate" | "strict_cited";
export type LifeDomainKey = "career" | "wealth" | "love" | "children" | "family" | "health";
export type ExternalFollowupKind =
  | "deep_explain"
  | "verify_classics"
  | "check_errors"
  | "counter_argument"
  | "cross_verify"
  | "topic_focus"
  | "target_year"
  | "divergence_check"
  | "objective_review"
  | "custom";

export interface UserPromptTemplate {
  id: string;
  name: string;
  stance: PromptStance;
  expression: PromptExpression;
  depth: PromptDepth;
  citationMode: ClassicCitationMode;
  crossSystemMode?: CrossSystemMode;
  selectedDomains?: LifeDomainKey[];
  includeFiveYearTrend?: boolean;
  includeCoreAdvice?: boolean;
  createdAt: string;
}

export type PromptAttachmentProvenanceTier =
  | "chart_factor"
  | "verbatim_original"
  | "compiled_digest"
  | "project_rule";

/** U10 & U11 & V5-S6-C.3: 从命盘点选的要素或从古籍选取的真实原文引用（含报告/子盘/人物/出处分层绑定） */
export interface PromptAttachedItem {
  id: string;
  kind: "chart_factor" | "classic_quote";
  label: string;
  detail: string;
  source?: string;
  moduleId?: string;
  /** V5-S6-C.3: 严格作用域绑定，防止跨报告/跨体系/跨人物/同名污染 */
  reportId?: string;
  subCardId?: string;
  systemId?: string;
  systemName?: string;
  chapterTitle?: string;
  personScopeKey?: string;
  personScopeLabel?: string;
  /** V5-S6-C.3+: 绑定来源盘面/子盘的稳定内容指纹，同报告同子盘 ID 换数据时立即失效旧重点与旧引文 */
  subContextHash?: string;
  /** V5-S6-C.3: 明确区分原典逐字原文、整理词条译介、项目整理规则与盘面要素，防止整理释义伪装原文 */
  provenanceTier?: PromptAttachmentProvenanceTier;
}

/** U11: 古籍阅读进度、书签与批注 */
export interface ReaderProgress {
  bookId: string;
  chapterIdx: number;
  pageIdx: number;
  updatedAt: string;
}

export interface ReaderBookmark {
  id: string;
  bookId: string;
  bookTitle: string;
  chapterIdx: number;
  chapterTitle: string;
  pageIdx: number;
  snippet: string;
  createdAt: string;
}

export interface ReaderAnnotation {
  id: string;
  bookId: string;
  bookTitle: string;
  chapterIdx: number;
  chapterTitle: string;
  quote: string;
  note: string;
  createdAt: string;
}

export interface SkillMeta {
  id: string;
  name: string;
  category: "chart" | "divination" | "eastern_new" | "rare_treasury" | "world_oracle" | "vedic" | "tarot" | "kanxiang";
  category_label: string;
  ui_template: "chart" | "divination" | "new_system" | "vedic" | "tarot" | "kanxiang";
  description: string;
  form_fields: string[];
  sub_options: string[];
  ready: boolean;
}

export interface SkillCategoryGroup {
  category: string;
  label: string;
  skills: SkillMeta[];
}

export type DstPreference = "earlier" | "later";

export interface CastAdvancedState {
  /** false = 实时当前时刻；true = 按所填公历日期与时刻起课 */
  useCustomDateTime: boolean;
  /** 公历日期 YYYY-MM-DD */
  castDate: string;
  /** 当地时刻 HH:MM（或 HH:MM:SS） */
  castTime: string;
  /** 起课 IANA 时区（或显式 UTC±HH:MM） */
  castTimezone: string;
  /** 夏令时回拨重叠时的先后消歧（earlier=第一次/夏令时，later=第二次/标准时） */
  dstPreference?: DstPreference;
  /** 起课地点城市名 */
  city: string;
  /** 起课地点纬度（字符串保留以拦截非法输入，避免被静默改成 0） */
  latitude: string;
  /** 起课地点经度（字符串保留以拦截非法输入，避免被静默改成 0） */
  longitude: string;
}

export interface BirthProfile {
  id: string;
  name: string;
  gender: "male" | "female";
  solar_date: string; // YYYY-MM-DD
  time_str: string; // HH:MM
  city: string;
  latitude: number;
  longitude: number;
  timezone: string;
  dst_preference?: DstPreference;
  use_true_solar_time?: boolean;
}

export interface AppSettings {
  theme: "paper" | "obsidian";
  language?: ScriptLocale;
  fontSize?: FontSizeScale;
  // Direct Text LLM (DeepSeek / OpenAI-compatible / Gemini)
  llmProvider: "openai_compat" | "gemini";
  llmBaseUrl: string;
  llmApiKey: string;
  llmModel: string;

  // Optional Separate Vision LLM for photo kanxiang / vedic-reader
  visionBaseUrl: string;
  visionApiKey: string;
  visionModel: string;

  defaultTone: ToneMode;
  /** V5 S4: 记住用户偏好的 AI 使用通道（外部复制 / 个人 Key 内置 AI），禁止静默切换 */
  preferredAiChannel?: PreferredAiChannel;
  /** U12: 排盘与提示词默认偏好（旧设置无损兼容） */
  defaultUseTrueSolarTime?: boolean;
  defaultPromptStance?: PromptStance;
  defaultPromptExpression?: PromptExpression;
  defaultPromptDepth?: PromptDepth;
  defaultCitationMode?: ClassicCitationMode;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface KanxiangFeature {
  label: string;
  anchor_xy: number[];
  image_index?: number;
  detail: string;
}

/** V5 S4 & S5: 贯通 S2 确认问题、S3 术数选择与 S5 智能合参来源的只读溯源上下文 */
export interface ReportGuideContext {
  source: "s3_primary" | "s3_alternative" | "s5_smart_cross" | "manual_explore" | "pro_direct";
  originalQuestion: string;
  confirmedQuestion: string;
  track?: ClarifyTrackType;
  timeHorizon?: ClarifyTimeHorizon;
  subjectType?: ClarifySubjectType;
  recommendationReason?: string;
  requiredMaterials?: string[];
  scopeAndLimits?: string;
  missingMaterials?: string[];
  negatedTopics?: string[];
  excludedSkillIds?: string[];
  confirmedAt?: string;
  smartCrossPlanSummary?: {
    scenarioType: SmartCrossScenarioType;
    title: string;
    defaultCrossMode: CrossSystemMode;
    roles: Array<{
      skillId: string;
      skillName: string;
      chapterTitle: string;
      responsibility: string;
      timeScaleLabel: string;
    }>;
  };
}

/** V5 S4: 持久化的提示词工作区状态，确保刷新、返回与档案重开完整恢复编辑稿与选项 */
export interface PromptWorkspaceSnapshot {
  tone: ToneMode;
  ruleMode: "matched" | "full";
  tScope: AnalysisScope;
  includeClassics: boolean;
  includeSkillQuotes: boolean;
  question: string;
  crossSystemMode?: CrossSystemMode;
  stance?: PromptStance;
  expression?: PromptExpression;
  depth?: PromptDepth;
  citationMode?: ClassicCitationMode;
  selectedDirections?: string[];
  selectedDomains?: LifeDomainKey[];
  isAutoDomains?: boolean;
  includeFiveYearTrend?: boolean;
  includeCoreAdvice?: boolean;
  editedPrompt?: string | null;
  attachedItems?: PromptAttachedItem[];
}

export interface ReportSession {
  id: string;
  createdAt: string;
  skillId: string;
  skillName: string;
  tone: ToneMode;
  question: string;
  contextJson: Record<string, unknown>;
  readingMarkdown: string;
  aiInterpreted?: boolean;
  imagesBase64: string[];
  features?: KanxiangFeature[];
  isPrivatePhoto?: boolean;
  /** B09: 持久化的报告分析基准日期与流运范围 */
  analysisDate?: string;
  analysisScope?: AnalysisScope;
  /** V5 S4: 贯通 S2 确认问题、S3 推荐来源与可恢复的提示词工作区状态 */
  guideContext?: ReportGuideContext;
  promptWorkspace?: PromptWorkspaceSnapshot;
  lastAiPromptHash?: string;
  lastAiModelLabel?: string;
  history: ChatMessage[];
}

/** V5-S8: 四类结构化复盘反馈（严格不换算为预测准确率） */
export type ReportReviewStatus =
  | "helpful"
  | "partially_matched"
  | "different_from_reality"
  | "not_happened_yet";

export interface ReportReviewRecord {
  reportId: string;
  status: ReportReviewStatus;
  /** 用户主动补充的事实记录（如实际发生的时间、结果、体感与行动反思） */
  actualFacts: string;
  /** 可选：事件实际发生/观察日期 YYYY-MM-DD */
  observedDate?: string;
  createdAt: string;
  updatedAt: string;
}

/** V5-S8: 可主动开启与撤回的本地到期复盘提醒（默认关闭，仅存本机） */
export type ReviewReminderState = "active" | "completed" | "revoked";

export interface ReviewReminderRecord {
  reportId: string;
  /** 到期日期 YYYY-MM-DD（按本机设备日期比对） */
  dueDate: string;
  /** 可选：用户自定义提醒事项 */
  note: string;
  state: ReviewReminderState;
  createdAt: string;
  updatedAt: string;
}

/** V5-S8: 脱敏安全导出白名单设置（严格排除 API Key、模型端点与照片） */
export interface ExportedSafeSettings {
  theme: "paper" | "obsidian";
  language?: ScriptLocale;
  fontSize?: FontSizeScale;
  defaultTone: ToneMode;
  preferredAiChannel?: PreferredAiChannel;
  defaultUseTrueSolarTime?: boolean;
  defaultPromptStance?: PromptStance;
  defaultPromptExpression?: PromptExpression;
  defaultPromptDepth?: PromptDepth;
  defaultCitationMode?: ClassicCitationMode;
}

export interface ArchiveBackupBundle {
  schema: "shushu-pocket-v5-archive-backup";
  schemaVersion: 1;
  version: "v5";
  exportedAt: string;
  excludedCategories: Array<"api_keys" | "llm_endpoints_and_models" | "photos_and_base64_images">;
  settings: ExportedSafeSettings;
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
}

export type ArchiveImportStrategy =
  | "merge_keep_local"
  | "merge_overwrite_conflicts"
  | "replace_all";
