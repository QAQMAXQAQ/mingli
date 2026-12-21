import { loadSettings } from "./storage";
import type { ChatMessage, SkillCategoryGroup, SkillMeta, ToneMode } from "./types";

interface ApiEnvelope<T> {
  ok: boolean;
  data: T;
  error: string | null;
}

function getBaseUrl(): string {
  return loadSettings().baseUrl.replace(/\/+$/, "");
}

function getHeaders(isJson = true): Record<string, string> {
  const { appToken } = loadSettings();
  const h: Record<string, string> = {
    "X-App-Token": appToken,
  };
  if (isJson) {
    h["Content-Type"] = "application/json";
  }
  return h;
}

async function requestJson<T>(path: string, init: RequestInit = {}, timeoutMs = 120000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(`${getBaseUrl()}${path}`, {
      ...init,
      signal: controller.signal,
    });
    const text = await resp.text();
    let parsed: ApiEnvelope<T>;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`服务端返回非 JSON（HTTP ${resp.status}）`);
    }
    if (!resp.ok || !parsed.ok) {
      throw new Error(parsed.error || `请求失败（HTTP ${resp.status}）`);
    }
    return parsed.data;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("请求超时（超过 120 秒），请检查后端服务或网络");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchHealth() {
  return requestJson<{
    status: string;
    engines_ready: Record<string, unknown>;
  }>("/api/v1/health", { method: "GET" }, 10000);
}

export async function fetchSkills() {
  return requestJson<{
    total: number;
    ready_count: number;
    categories: SkillCategoryGroup[];
    skills: SkillMeta[];
  }>("/api/v1/skills", {
    method: "GET",
    headers: getHeaders(false),
  }, 15000);
}

export async function runChart(payload: {
  skill_id: "bazi-ziwei" | "mingyu";
  solar_date: string;
  time_str: string;
  longitude: number;
  gender: "male" | "female";
  subsystem?: string;
  question: string;
  tone: ToneMode;
}) {
  return requestJson<{
    skill_id: string;
    true_solar_time_info: Record<string, unknown>;
    bazi_json: Record<string, unknown>;
    ziwei_json: Record<string, unknown>;
    reading_markdown: string;
  }>("/api/v1/chart/run", {
    method: "POST",
    headers: getHeaders(true),
    body: JSON.stringify(payload),
  });
}

export async function castDivination(payload: {
  skill_id: string;
  question: string;
  intent?: string;
  purpose?: string;
  cast_mode?: string;
  manual_input?: string;
  date?: string;
  time?: string;
  year?: number;
  tone: ToneMode;
}) {
  return requestJson<{
    skill_id: string;
    hexagram_data: Record<string, unknown>;
    reading_markdown: string;
  }>("/api/v1/divination/cast", {
    method: "POST",
    headers: getHeaders(true),
    body: JSON.stringify(payload),
  });
}

export async function runVedic(payload: {
  skill_id: string;
  solar_date: string;
  time_str: string;
  latitude: number;
  longitude: number;
  timezone: string;
  question: string;
  life_events?: string;
  person_b?: {
    name: string;
    solar_date: string;
    time_str: string;
    latitude: number;
    longitude: number;
    timezone: string;
  };
  tone: ToneMode;
}) {
  return requestJson<{
    skill_id: string;
    chart_data: Record<string, unknown>;
    reading_markdown: string;
  }>("/api/v1/vedic/run", {
    method: "POST",
    headers: getHeaders(true),
    body: JSON.stringify(payload),
  });
}

export async function uploadVedicChart(file: File, question: string, tone: ToneMode) {
  const form = new FormData();
  form.append("file", file);
  form.append("question", question);
  form.append("tone", tone);
  return requestJson<{
    skill_id: string;
    reading_markdown: string;
  }>("/api/v1/vedic/read-chart", {
    method: "POST",
    headers: getHeaders(false),
    body: form,
  });
}

export async function drawTarot(payload: {
  spread: string;
  question: string;
  mode: string;
  tone: ToneMode;
}) {
  return requestJson<{
    spread: string;
    spread_name: string;
    seed: string;
    time_factor: string;
    cards: Array<Record<string, unknown>>;
    spread_image_base64: string;
    reading_markdown: string;
  }>("/api/v1/tarot/draw", {
    method: "POST",
    headers: getHeaders(true),
    body: JSON.stringify(payload),
  });
}

export async function tarotSelfPrepare(spread: string) {
  return requestJson<{
    spread: string;
    commitment: string;
    count: number;
    positions: string[];
  }>("/api/v1/tarot/self-prepare", {
    method: "POST",
    headers: getHeaders(true),
    body: JSON.stringify({ spread }),
  });
}

export async function tarotSelfReveal(payload: {
  commitment: string;
  picks: number[];
  question: string;
  tone: ToneMode;
}) {
  return requestJson<{
    commitment: string;
    picks: number[];
    cards: Array<Record<string, unknown>>;
    spread_image_base64: string;
    reading_markdown: string;
  }>("/api/v1/tarot/self-reveal", {
    method: "POST",
    headers: getHeaders(true),
    body: JSON.stringify(payload),
  });
}

export async function analyzeKanxiang(
  type: string,
  files: File[],
  focus: string,
  tone: ToneMode
) {
  const form = new FormData();
  form.append("type", type);
  form.append("focus", focus);
  form.append("tone", tone);
  for (const f of files) {
    form.append("images", f);
  }
  return requestJson<{
    type: string;
    image_valid: boolean;
    retake_advice: string;
    annotated_images_base64: string[];
    features: Array<{ label: string; anchor_xy: number[]; detail: string }>;
    reading_markdown: string;
  }>("/api/v1/kanxiang/analyze", {
    method: "POST",
    headers: getHeaders(false),
    body: form,
  });
}

export async function sendFollowup(payload: {
  skill_id: string;
  context_json: Record<string, unknown>;
  history: ChatMessage[];
  message: string;
  tone: ToneMode;
}) {
  return requestJson<{
    skill_id: string;
    reply_markdown: string;
  }>("/api/v1/chat/followup", {
    method: "POST",
    headers: getHeaders(true),
    body: JSON.stringify(payload),
  });
}
