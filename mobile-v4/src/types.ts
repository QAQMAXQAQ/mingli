export type ToneMode = "balanced" | "brutal_honest" | "academic_cited";
export type ScriptLocale = "zh-CN" | "zh-TW";
export type FontSizeScale = "sm" | "md" | "lg" | "xl";
export type CrossSystemMode =
  | "independent_then_compare"
  | "independent_only"
  | "focused_cross"
  | "divergence_focus";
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

/** U10 & U11: 从命盘点选的要素或从古籍选取的真实原文引用 */
export interface PromptAttachedItem {
  id: string;
  kind: "chart_factor" | "classic_quote";
  label: string;
  detail: string;
  source?: string;
  moduleId?: string;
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
  history: ChatMessage[];
}
