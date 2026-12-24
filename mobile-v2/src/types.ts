export type ToneMode = "balanced" | "brutal_honest" | "academic_cited";
export type ScriptLocale = "zh-CN" | "zh-TW";

export interface SkillMeta {
  id: string;
  name: string;
  category: "chart" | "divination" | "eastern_new" | "world_oracle" | "vedic" | "tarot" | "kanxiang";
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
  history: ChatMessage[];
}
