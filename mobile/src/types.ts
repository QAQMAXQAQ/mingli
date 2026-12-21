export type ToneMode = "balanced" | "brutal_honest";

export interface SkillMeta {
  id: string;
  name: string;
  category: "chart" | "divination" | "vedic" | "tarot" | "kanxiang";
  category_label: string;
  ui_template: "chart" | "divination" | "vedic" | "tarot" | "kanxiang";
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
}

export interface AppSettings {
  baseUrl: string;
  appToken: string;
  defaultTone: ToneMode;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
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
  imagesBase64: string[];
  features?: Array<{ label: string; anchor_xy: number[]; detail: string }>;
  isPrivatePhoto?: boolean;
  history: ChatMessage[];
}
