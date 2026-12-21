import type { AppSettings, BirthProfile, ReportSession } from "./types";

const KEY_SETTINGS = "shushu_settings_v1";
const KEY_PROFILES = "shushu_profiles_v1";
const KEY_ACTIVE_PROFILE = "shushu_active_profile_v1";
const KEY_HISTORY = "shushu_history_v1";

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
  baseUrl: "http://127.0.0.1:8000",
  appToken: "dev-secret-token",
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
  },
];

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEY_SETTINGS);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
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

export function saveHistoryItem(session: ReportSession): void {
  // Privacy rule: never persist user face/palm photos into localStorage
  const sanitized: ReportSession = session.isPrivatePhoto
    ? { ...session, imagesBase64: [] }
    : session;
  const list = loadHistory().filter((item) => item.id !== sanitized.id);
  const next = [sanitized, ...list].slice(0, 30);
  localStorage.setItem(KEY_HISTORY, JSON.stringify(next));
}

export function deleteHistoryItem(id: string): ReportSession[] {
  const next = loadHistory().filter((item) => item.id !== id);
  localStorage.setItem(KEY_HISTORY, JSON.stringify(next));
  return next;
}
