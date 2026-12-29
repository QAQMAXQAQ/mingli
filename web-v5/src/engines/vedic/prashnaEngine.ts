import type { DstPreference } from "../../types";
import { formatLocalDate } from "../../utils/dateTime";
import { resolveCastMoment } from "../../utils/seededRandom";
import { calculateVedicChartOffline } from "../vedicEngine";
import { buildKp249Ascendant, lookupKp249, parseKp249Input } from "./kp249Engine";

const SIGNS_ZH = [
  "白羊",
  "金牛",
  "双子",
  "巨蟹",
  "狮子",
  "处女",
  "天秤",
  "天蝎",
  "射手",
  "摩羯",
  "水瓶",
  "双鱼",
];

export interface VedicPrashnaCastParams {
  mode: "classical" | "kp249";
  kp_number?: number | string | null;
  question: string;
  city: string;
  latitude: number;
  longitude: number;
  timestamp?: string;
  cast_timezone?: string;
  dst_preference?: DstPreference;
}

export interface VedicPrashnaCastResult {
  skillName: string;
  castTimeLabel: string;
  contextJson: Record<string, unknown>;
  offlineMarkdown: string;
}

/**
 * Shared offline Vedic Prashna (Classical Shatpanchasika/Tajika + KP 1–249) cast engine.
 * Used by BOTH standalone VedicPrashnaScreen and CrossSystemExecutor to guarantee 100%
 * parity of cast moment, timezone, DST disambiguation, geographic coordinates, and output structure.
 */
export function castVedicPrashnaOffline(params: VedicPrashnaCastParams): VedicPrashnaCastResult {
  const numVal =
    params.mode === "kp249"
      ? typeof params.kp_number === "number"
        ? parseKp249Input(String(params.kp_number))
        : parseKp249Input(String(params.kp_number ?? ""))
      : null;
  if (params.mode === "kp249" && numVal === null) {
    throw new Error("KP 报数须为 1 到 249 之间的整数");
  }

  if (!Number.isFinite(params.latitude) || params.latitude < -90 || params.latitude > 90) {
    throw new Error(`起盘地点纬度无效（${String(params.latitude)}），需在 -90° 至 90° 之间。`);
  }
  if (!Number.isFinite(params.longitude) || params.longitude < -180 || params.longitude > 180) {
    throw new Error(`起盘地点经度无效（${String(params.longitude)}），需在 -180° 至 180° 之间。`);
  }

  const cm = resolveCastMoment({
    timestamp: params.timestamp,
    castTimezone: params.cast_timezone,
    dstPreference: params.dst_preference,
  });

  const pad = (n: number) => String(n).padStart(2, "0");
  const nowDate = `${cm.year}-${pad(cm.month)}-${pad(cm.day)}`;
  const nowTime = `${pad(cm.hour)}:${pad(cm.minute)}`;
  const nowTimeWithSec = `${nowTime}:${pad(cm.second)}`;

  const res = calculateVedicChartOffline({
    solar_date: nowDate,
    time_str: nowTimeWithSec,
    latitude: params.latitude,
    longitude: params.longitude,
    timezone: cm.castTimezone,
    dst_preference: cm.dstPreferenceUsed,
  });

  // Deterministic Tajika aspect check between Moon & Jupiter
  const moonLon = res.chart.planets.moon.longitude;
  const jupLon = res.chart.planets.jupiter.longitude;
  const sep = Math.abs(moonLon - jupLon);
  const ang = sep > 180 ? 360 - sep : sep;
  const tajikaContact =
    ang < 15 || Math.abs(ang - 60) < 10 || Math.abs(ang - 120) < 10
      ? "Ithasala（入相吉合 · 成事信号强）"
      : Math.abs(ang - 90) < 10 || Math.abs(ang - 180) < 10
      ? "Mutthashila 紧张接触（需克服阻力与延迟）"
      : "Easarapha（相位分离 · 宜转守或另择时机）";

  // KP 1-249 independent integer-arcsecond engine
  const kpEntry = params.mode === "kp249" && numVal !== null ? lookupKp249(numVal) : null;
  const kpAscendant = kpEntry ? buildKp249Ascendant(kpEntry) : null;

  // 7-day Moon Gochara transit window formatted in the exact cast timezone
  const timing7Days = Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(cm.utcMs + i * 86400000);
    const dStr = formatLocalDate(dt, cm.castTimezone);
    const mSignIdx = Math.floor(((moonLon + i * 13.18) % 360) / 30) % 12;
    return {
      date: dStr,
      moon_sign: SIGNS_ZH[mSignIdx] + "座",
      hint: i === 0 ? "起问当日" : i === 2 || i === 5 ? "关键推进窗口" : "平稳过渡",
    };
  });

  const horaryChart = {
    ...res.chart,
    // KP 报数模式：第一宫上升必须使用报数上升（禁止把起盘时刻即时上升误作报数上升）
    lagna_ascendant: kpAscendant ?? res.chart.lagna_ascendant,
    // 即时卜卦盘不混入本命 120 年 Vimshottari 大运，避免误触发大运类释义
    vimshottari_dasha: [],
  };

  const cityLabel = (params.city || "").trim() || "自定义地点";

  const contextJson: Record<string, unknown> = {
    school: "vedic-prashna",
    prashna_mode: kpEntry
      ? `KP 1-249 报数卜卦（第 ${kpEntry.number} 号）`
      : "古典即时提问盘 (Shatpanchasika + Tajika)",
    cast_time: `${nowDate} ${nowTime}`,
    cast_timezone: cm.castTimezone,
    cast_offset_label: cm.offsetLabel,
    cast_utc_iso: cm.utcIso,
    cast_location: {
      city: cityLabel,
      latitude: params.latitude,
      longitude: params.longitude,
    },
    kp_number: kpEntry ? kpEntry.number : null,
    kp_mapping: kpEntry,
    instant_ascendant: kpEntry ? res.chart.lagna_ascendant : null,
    tajika_contact: kpEntry ? null : tajikaContact,
    chart_a: horaryChart,
    timing_7_days: timing7Days,
  };

  const offlineMarkdown = [
    `## 离线印度占卜 · ${kpEntry ? `KP 第 ${kpEntry.number} 号卜卦` : "Prashna 即时提问盘"}`,
    "",
    `- **起盘时刻**：\`${nowDate} ${nowTime}\`（${cm.castTimezone} ${cm.offsetLabel} · ${cityLabel} ${Math.abs(params.latitude).toFixed(2)}°${params.latitude >= 0 ? "N" : "S"}, ${Math.abs(params.longitude).toFixed(2)}°${params.longitude >= 0 ? "E" : "W"}）`,
    kpEntry
      ? `- **KP 报数上升（第 ${kpEntry.number} 号）**：**${kpEntry.sign_zh} ${kpEntry.start_dms}**（子分区 \`${kpEntry.start_dms}–${kpEntry.end_dms}\`，取值：${kpEntry.chosen_rule}）`
      : `- **提问上升（Prashna Lagna）**：**${res.chart.lagna_ascendant.sign}** ${res.chart.lagna_ascendant.degree_in_sign}°（${res.chart.lagna_ascendant.nakshatra}）`,
    kpEntry
      ? `- **KP 三级主星**：星座主 **${kpEntry.sign_lord}** ｜ 宿主 **${kpEntry.star_lord}**（${kpEntry.nakshatra}） ｜ 子主 **${kpEntry.sub_lord}**`
      : "",
    kpEntry
      ? `- **起盘时刻即时上升（仅作时刻参考，非 KP 报数上升）**：${res.chart.lagna_ascendant.sign} ${res.chart.lagna_ascendant.degree_in_sign}°（${res.chart.lagna_ascendant.nakshatra}）`
      : "",
    `- **月亮状态（Chandra）**：**${res.chart.planets.moon.sign}** ${res.chart.planets.moon.degree_in_sign}°（${res.chart.planets.moon.nakshatra}）`,
    !kpEntry ? `- **Tajika 接触相位**：**${tajikaContact}**` : "",
    `- **未来 7 日月亮过境应期**：${timing7Days.map((t) => `${t.date.slice(5)}(${t.moon_sign}·${t.hint})`).join(" → ")}`,
    "",
    kpEntry
      ? "> 已在手机本地完成 KP 1–249 整数角秒离线起盘（报数上升与起盘即时上升严格分离），点击上方「提示词」或「AI 解读」可按 KP 报数规则展开推演。"
      : "> 已在手机本地离线起盘，点击上方「提示词」或「AI 解读」可按《五十六颂》《提问之道》展开因果推演。",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    skillName: kpEntry ? `印度 KP 卜卦 (#${kpEntry.number})` : "印度 Prashna 即时提问盘",
    castTimeLabel: `${nowDate} ${nowTime} (${cm.castTimezone})`,
    contextJson,
    offlineMarkdown,
  };
}
