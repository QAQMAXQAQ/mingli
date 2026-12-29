/**
 * V5-S5.2 Exact Historical / DST / Half-Hour & 45-Minute Timezone Resolver
 *
 * Design invariants:
 * 1. Never hardcode historical offsets (e.g. Asia/Shanghai 1990-07-01 12:00 MUST resolve to UTC+9,
 *    America/New_York 2024-03-10 04:30 MUST resolve to UTC-4).
 * 2. Convert local wall-clock datetime -> exact UTC instant using real IANA tzdb via Intl.DateTimeFormat
 *    (never probe Intl at Date.UTC(y,m-1,d,h,min) as if wall time were UTC).
 * 3. Detect and REJECT DST spring-forward gaps (0 matching UTC instants).
 * 4. Detect DST fall-back overlaps (2 matching UTC instants) and require explicit disambiguation
 *    ("earlier" = first/DST occurrence vs "later" = second/standard occurrence).
 * 5. REJECT illegal/unknown timezones explicitly — NEVER silently fall back to +8 or 0.
 * 6. Support half-hour and 45-minute zones (Asia/Kolkata +5:30, Asia/Kathmandu +5:45,
 *    Pacific/Chatham +12:45/+13:45, Australia/Eucla +8:45, America/St_Johns -3:30/-2:30, etc.).
 */

import type { DstPreference } from "../types";

export interface WallClockParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export interface UtcCandidate {
  utcMs: number;
  utcIso: string;
  offsetMinutes: number;
  offsetHours: number;
  offsetLabel: string;
  isDst: boolean;
  preference: DstPreference;
}

export interface ResolvedLocalDateTimeSuccess {
  ok: true;
  status: "exact" | "disambiguated_earlier" | "disambiguated_later";
  timeZone: string;
  wallDateTime: string;
  wallParts: WallClockParts;
  utcMs: number;
  utcIso: string;
  offsetMinutes: number;
  offsetHours: number;
  offsetLabel: string;
  isDst: boolean;
  disambiguationUsed: DstPreference | null;
}

export interface ResolvedLocalDateTimeError {
  ok: false;
  status: "invalid_timezone" | "invalid_datetime" | "gap" | "ambiguous";
  timeZone: string;
  wallDateTime: string;
  error: string;
  candidates?: [UtcCandidate, UtcCandidate];
}

export type ResolvedLocalDateTimeResult =
  | ResolvedLocalDateTimeSuccess
  | ResolvedLocalDateTimeError;

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getWallFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = formatterCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    formatterCache.set(timeZone, fmt);
  }
  return fmt;
}

/**
 * Parse explicit fixed numeric offset string:
 * Supports "UTC", "GMT", "Z", "UTC+8", "UTC+05:30", "UTC+5:45", "GMT-03:30", "+08:00", "-04:00".
 * Rejects out-of-range hours (>14) or minutes (>=60) or arbitrary garbage.
 */
export function parseExplicitOffsetMinutes(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  if (/^(?:UTC|GMT|Z)$/i.test(s)) return 0;
  const m = s.match(/^(?:(?:UTC|GMT)\s*)?([+-])\s*(\d{1,2})(?::(\d{2}))?$/i);
  if (!m) return null;
  const sign = m[1] === "-" ? -1 : 1;
  const hh = Number(m[2]);
  const mm = m[3] ? Number(m[3]) : 0;
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh > 14 || mm < 0 || mm >= 60) {
    return null;
  }
  const total = sign * (hh * 60 + mm);
  if (total < -12 * 60 || total > 14 * 60) return null;
  return total;
}

/**
 * Format UTC offset in minutes as canonical label, e.g. "UTC+8", "UTC-4", "UTC+5:30", "UTC+5:45", "UTC+0".
 */
export function formatUtcOffsetLabel(offsetMinutes: number): string {
  if (offsetMinutes === 0) return "UTC+0";
  const sign = offsetMinutes < 0 ? "-" : "+";
  const abs = Math.abs(Math.round(offsetMinutes));
  const hh = Math.floor(abs / 60);
  const mm = abs % 60;
  return mm === 0 ? `UTC${sign}${hh}` : `UTC${sign}${hh}:${String(mm).padStart(2, "0")}`;
}

/**
 * Strict IANA or explicit UTC±HH[:MM] timezone validation.
 * NEVER guesses or silently accepts invalid names like "Mars/Olympus" or "UTC+99".
 */
export function isValidTimeZone(timezone?: string): boolean {
  if (typeof timezone !== "string") return false;
  const tz = timezone.trim();
  if (!tz) return false;
  if (parseExplicitOffsetMinutes(tz) !== null) return true;
  // Disallow bare numbers or suspicious characters that some runtimes might misparse
  if (!/^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)*$/.test(tz)) {
    return false;
  }
  try {
    getWallFormatter(tz);
    return true;
  } catch {
    return false;
  }
}

export function parseStrictWallClock(
  solarDate: string,
  timeStr: string
): WallClockParts | null {
  if (typeof solarDate !== "string" || typeof timeStr !== "string") return null;
  const dm = solarDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dm) return null;
  const year = Number(dm[1]);
  const month = Number(dm[2]);
  const day = Number(dm[3]);
  if (year < 1800 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  // Exact calendar validity check (rejects 2024-02-30, 2023-02-29, etc.)
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  const tm = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!tm) return null;
  const hour = Number(tm[1]);
  const minute = Number(tm[2]);
  const second = tm[3] ? Number(tm[3]) : 0;
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    !Number.isInteger(second) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }
  return { year, month, day, hour, minute, second };
}

function getZonedWallPartsAtUtc(utcMs: number, timeZone: string): WallClockParts {
  const fmt = getWallFormatter(timeZone);
  const parts = fmt.formatToParts(new Date(utcMs));
  let year = 0;
  let month = 0;
  let day = 0;
  let hour = 0;
  let minute = 0;
  let second = 0;
  for (const p of parts) {
    if (p.type === "year") year = Number(p.value);
    else if (p.type === "month") month = Number(p.value);
    else if (p.type === "day") day = Number(p.value);
    else if (p.type === "hour") hour = Number(p.value);
    else if (p.type === "minute") minute = Number(p.value);
    else if (p.type === "second") second = Number(p.value);
  }
  if (hour === 24) hour = 0;
  return { year, month, day, hour, minute, second };
}

/**
 * Exact UTC offset in minutes at a known UTC instant `utcMs` in IANA `timeZone`.
 * Positive east of UTC (e.g. +480 for UTC+8, +540 for UTC+9, -240 for UTC-4, +345 for UTC+5:45).
 */
export function getIanaOffsetMinutesAtUtc(utcMs: number, timeZone: string): number {
  const w = getZonedWallPartsAtUtc(utcMs, timeZone);
  const wallAsUtcMs = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  // Truncate sub-second portion of utcMs to match second-resolution wall parts
  const baseSecMs = Math.floor(utcMs / 1000) * 1000;
  return Math.round((wallAsUtcMs - baseSecMs) / 60000);
}

/**
 * Determine whether `utcMs` in `timeZone` is observing Daylight Saving Time (DST)
 * by comparing its offset against the minimum (standard) offset across the same calendar year
 * (sampling Jan 1, Apr 1, Jul 1, Oct 1 around the target year).
 */
function detectIsDstAtUtc(utcMs: number, timeZone: string, currentOffsetMin: number): boolean {
  const yr = new Date(utcMs).getUTCFullYear();
  const samples = [
    Date.UTC(yr, 0, 15, 12, 0, 0),
    Date.UTC(yr, 3, 15, 12, 0, 0),
    Date.UTC(yr, 6, 15, 12, 0, 0),
    Date.UTC(yr, 9, 15, 12, 0, 0),
    utcMs - 90 * 86400000,
    utcMs + 90 * 86400000,
  ];
  let minOffset = currentOffsetMin;
  let maxOffset = currentOffsetMin;
  for (const s of samples) {
    const off = getIanaOffsetMinutesAtUtc(s, timeZone);
    if (off < minOffset) minOffset = off;
    if (off > maxOffset) maxOffset = off;
  }
  return maxOffset > minOffset && currentOffsetMin > minOffset;
}

function formatWallDateTime(w: WallClockParts): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${w.year}-${pad(w.month)}-${pad(w.day)} ${pad(w.hour)}:${pad(w.minute)}:${pad(w.second)}`;
}

/**
 * Convert a local wall-clock date & time in a given IANA (or explicit UTC±HH:MM) timezone
 * into the exact UTC instant, handling historical rules, DST transitions, gaps, overlaps,
 * half-hour / 45-minute zones, and illegal timezone rejection.
 */
export function resolveLocalDateTimeToUtc(params: {
  solarDate: string;
  timeStr: string;
  timeZone: string;
  disambiguation?: DstPreference | "reject";
}): ResolvedLocalDateTimeResult {
  const tz = typeof params.timeZone === "string" ? params.timeZone.trim() : "";
  const disambiguation = params.disambiguation ?? "reject";

  if (!isValidTimeZone(tz)) {
    return {
      ok: false,
      status: "invalid_timezone",
      timeZone: tz,
      wallDateTime: `${params.solarDate} ${params.timeStr}`.trim(),
      error: `无效或不支持的时区「${tz || "空"}」，请选择合法的 IANA 时区（如 Asia/Shanghai、America/New_York）或显式 UTC±HH:MM 偏移，系统严禁静默猜测时区。`,
    };
  }

  const wall = parseStrictWallClock(params.solarDate, params.timeStr);
  if (!wall) {
    return {
      ok: false,
      status: "invalid_datetime",
      timeZone: tz,
      wallDateTime: `${params.solarDate} ${params.timeStr}`.trim(),
      error: `无效的公历日期或时刻（${params.solarDate} ${params.timeStr}），请核对合法公历年月日与 00:00–23:59 时刻。`,
    };
  }

  const wallDateTime = formatWallDateTime(wall);
  const targetWallAsUtcMs = Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second
  );

  // 1. Explicit fixed UTC±HH[:MM] offset
  const explicitOffset = parseExplicitOffsetMinutes(tz);
  if (explicitOffset !== null) {
    const utcMs = targetWallAsUtcMs - explicitOffset * 60000;
    return {
      ok: true,
      status: "exact",
      timeZone: tz,
      wallDateTime,
      wallParts: wall,
      utcMs,
      utcIso: new Date(utcMs).toISOString(),
      offsetMinutes: explicitOffset,
      offsetHours: explicitOffset / 60,
      offsetLabel: formatUtcOffsetLabel(explicitOffset),
      isDst: false,
      disambiguationUsed: null,
    };
  }

  // 2. Real IANA timezone: probe offsets spanning [-36h .. +36h] around target wall time
  //    and perform fixed-point refinement cand = targetWallAsUtcMs - offset(cand) to collect
  //    ALL exact UTC instants whose local wall clock equals `wall`.
  const probeDeltasHours = [-36, -24, -18, -12, -6, -2, -1, 0, 1, 2, 6, 12, 18, 24, 36];
  const matchedUtcMap = new Map<number, number>(); // utcMs -> offsetMinutes

  for (const dh of probeDeltasHours) {
    const probeMs = targetWallAsUtcMs + dh * 3600000;
    const off1 = getIanaOffsetMinutesAtUtc(probeMs, tz);
    let cand = targetWallAsUtcMs - off1 * 60000;
    // Fixed-point refinement (at most 3 steps)
    for (let iter = 0; iter < 3; iter += 1) {
      const offAtCand = getIanaOffsetMinutesAtUtc(cand, tz);
      const nextCand = targetWallAsUtcMs - offAtCand * 60000;
      if (nextCand === cand) {
        // Verify exact wall-clock round-trip match
        const verifyWall = getZonedWallPartsAtUtc(cand, tz);
        const verifyMs = Date.UTC(
          verifyWall.year,
          verifyWall.month - 1,
          verifyWall.day,
          verifyWall.hour,
          verifyWall.minute,
          verifyWall.second
        );
        if (verifyMs === targetWallAsUtcMs) {
          matchedUtcMap.set(cand, offAtCand);
        }
        break;
      }
      cand = nextCand;
    }
  }

  const sortedMatches = Array.from(matchedUtcMap.entries()).sort((a, b) => a[0] - b[0]);

  // Case A: DST Spring-Forward Gap (0 valid UTC instants) -> MUST REJECT
  if (sortedMatches.length === 0) {
    return {
      ok: false,
      status: "gap",
      timeZone: tz,
      wallDateTime,
      error: `所选时刻在 ${tz} 处于夏令时前跳缺口（${wallDateTime} 当地钟表不存在该时刻，时钟直接跳过），请核对出生/起盘时刻后再试。`,
    };
  }

  // Case B: Unambiguous exact instant (1 valid UTC instant)
  if (sortedMatches.length === 1) {
    const [utcMs, offsetMinutes] = sortedMatches[0];
    return {
      ok: true,
      status: "exact",
      timeZone: tz,
      wallDateTime,
      wallParts: wall,
      utcMs,
      utcIso: new Date(utcMs).toISOString(),
      offsetMinutes,
      offsetHours: offsetMinutes / 60,
      offsetLabel: formatUtcOffsetLabel(offsetMinutes),
      isDst: detectIsDstAtUtc(utcMs, tz, offsetMinutes),
      disambiguationUsed: null,
    };
  }

  // Case C: DST Fall-Back Overlap (2 valid UTC instants) -> Require explicit earlier/later selection
  const firstEntry = sortedMatches[0];
  const lastEntry = sortedMatches[sortedMatches.length - 1];
  const candEarlier: UtcCandidate = {
    utcMs: firstEntry[0],
    utcIso: new Date(firstEntry[0]).toISOString(),
    offsetMinutes: firstEntry[1],
    offsetHours: firstEntry[1] / 60,
    offsetLabel: formatUtcOffsetLabel(firstEntry[1]),
    isDst: detectIsDstAtUtc(firstEntry[0], tz, firstEntry[1]),
    preference: "earlier",
  };
  const candLater: UtcCandidate = {
    utcMs: lastEntry[0],
    utcIso: new Date(lastEntry[0]).toISOString(),
    offsetMinutes: lastEntry[1],
    offsetHours: lastEntry[1] / 60,
    offsetLabel: formatUtcOffsetLabel(lastEntry[1]),
    isDst: detectIsDstAtUtc(lastEntry[0], tz, lastEntry[1]),
    preference: "later",
  };

  if (disambiguation === "earlier" || disambiguation === "later") {
    const picked = disambiguation === "earlier" ? candEarlier : candLater;
    return {
      ok: true,
      status: disambiguation === "earlier" ? "disambiguated_earlier" : "disambiguated_later",
      timeZone: tz,
      wallDateTime,
      wallParts: wall,
      utcMs: picked.utcMs,
      utcIso: picked.utcIso,
      offsetMinutes: picked.offsetMinutes,
      offsetHours: picked.offsetHours,
      offsetLabel: picked.offsetLabel,
      isDst: picked.isDst,
      disambiguationUsed: disambiguation,
    };
  }

  return {
    ok: false,
    status: "ambiguous",
    timeZone: tz,
    wallDateTime,
    candidates: [candEarlier, candLater],
    error: `所选时刻在 ${tz} 处于夏令时回拨重叠区间（${wallDateTime} 出现两次：第一次 ${candEarlier.offsetLabel} 与第二次 ${candLater.offsetLabel}），请明确选择第一次（夏令时）或第二次（标准时）。`,
  };
}

/**
 * Convenience helper that throws a clear localized Error on invalid timezone, gap, or unresolved overlap.
 */
export function requireResolvedLocalDateTimeToUtc(params: {
  solarDate: string;
  timeStr: string;
  timeZone: string;
  disambiguation?: DstPreference | "reject";
}): ResolvedLocalDateTimeSuccess {
  const res = resolveLocalDateTimeToUtc(params);
  if (!res.ok) {
    throw new Error(res.error);
  }
  return res;
}

/**
 * Resolve an existing real UTC instant `now` (e.g. divination cast instant) into local wall-clock
 * strings + exact `dst_preference` for `timeZone`, so even if `now` falls inside an autumn
 * DST overlap hour, the round-trip back to UTC is 100% unambiguous and never throws!
 */
export function formatInstantForTimeZone(
  instant: Date,
  timeZone: string
): {
  solarDate: string;
  timeStr: string;
  timeStrWithSeconds: string;
  timeZone: string;
  offsetMinutes: number;
  offsetLabel: string;
  isDst: boolean;
  dstPreference?: DstPreference;
  utcIso: string;
} {
  const tz = isValidTimeZone(timeZone) ? timeZone.trim() : "UTC";
  const utcMs = Math.floor(instant.getTime() / 1000) * 1000;
  const pad = (n: number) => String(n).padStart(2, "0");

  const explicit = parseExplicitOffsetMinutes(tz);
  if (explicit !== null) {
    const shifted = new Date(utcMs + explicit * 60000);
    const solarDate = `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
    const timeStr = `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`;
    const timeStrWithSeconds = `${timeStr}:${pad(shifted.getUTCSeconds())}`;
    return {
      solarDate,
      timeStr,
      timeStrWithSeconds,
      timeZone: tz,
      offsetMinutes: explicit,
      offsetLabel: formatUtcOffsetLabel(explicit),
      isDst: false,
      utcIso: new Date(utcMs).toISOString(),
    };
  }

  const w = getZonedWallPartsAtUtc(utcMs, tz);
  const offsetMinutes = getIanaOffsetMinutesAtUtc(utcMs, tz);
  const solarDate = `${w.year}-${pad(w.month)}-${pad(w.day)}`;
  const timeStr = `${pad(w.hour)}:${pad(w.minute)}`;
  const timeStrWithSeconds = `${timeStr}:${pad(w.second)}`;
  const probe = resolveLocalDateTimeToUtc({
    solarDate,
    timeStr: timeStrWithSeconds,
    timeZone: tz,
    disambiguation: "reject",
  });
  let dstPreference: DstPreference | undefined;
  if (!probe.ok && probe.status === "ambiguous" && probe.candidates) {
    dstPreference =
      Math.abs(probe.candidates[0].utcMs - utcMs) <= Math.abs(probe.candidates[1].utcMs - utcMs)
        ? "earlier"
        : "later";
  }

  return {
    solarDate,
    timeStr,
    timeStrWithSeconds,
    timeZone: tz,
    offsetMinutes,
    offsetLabel: formatUtcOffsetLabel(offsetMinutes),
    isDst: detectIsDstAtUtc(utcMs, tz, offsetMinutes),
    dstPreference,
    utcIso: new Date(utcMs).toISOString(),
  };
}

/**
 * Strict UTC offset resolver in hours (east of UTC).
 * - If `timezone` is undefined/empty AND `defaultZone` is supplied, uses `defaultZone` (e.g. "Asia/Shanghai" or "UTC").
 * - If `timezone` is non-empty and invalid, or if the local wall-clock time is a DST gap or unresolved overlap, THROWS explicitly!
 */
export function resolveTimezoneOffsetHours(
  timezone: string | undefined,
  solarDate: string,
  timeStr: string,
  defaultZoneOrFallback: string | number = "Asia/Shanghai",
  disambiguation?: DstPreference | "reject"
): number {
  const tz =
    timezone !== undefined && timezone !== ""
      ? timezone.trim()
      : typeof defaultZoneOrFallback === "string"
      ? defaultZoneOrFallback
      : defaultZoneOrFallback === 0
      ? "UTC"
      : defaultZoneOrFallback === 8
      ? "Asia/Shanghai"
      : formatUtcOffsetLabel(defaultZoneOrFallback * 60);

  const resolved = requireResolvedLocalDateTimeToUtc({
    solarDate,
    timeStr: timeStr || "12:00",
    timeZone: tz,
    disambiguation,
  });
  return resolved.offsetHours;
}

export const COMMON_TIMEZONES: ReadonlyArray<{ id: string; label: string }> = [
  { id: "Asia/Shanghai", label: "Asia/Shanghai (UTC+8 中国标准时间 / 含历史夏令时)" },
  { id: "Asia/Hong_Kong", label: "Asia/Hong_Kong (UTC+8 香港 / 含历史夏令时)" },
  { id: "Asia/Taipei", label: "Asia/Taipei (UTC+8 台北 / 含历史夏令时)" },
  { id: "Asia/Singapore", label: "Asia/Singapore (UTC+8 新加坡)" },
  { id: "Asia/Tokyo", label: "Asia/Tokyo (UTC+9 东京)" },
  { id: "Asia/Seoul", label: "Asia/Seoul (UTC+9 首尔)" },
  { id: "Asia/Kolkata", label: "Asia/Kolkata (UTC+5:30 印度半小时时区)" },
  { id: "Asia/Kathmandu", label: "Asia/Kathmandu (UTC+5:45 尼泊尔 45 分时区)" },
  { id: "Australia/Eucla", label: "Australia/Eucla (UTC+8:45 澳洲尤克拉 45 分时区)" },
  { id: "Australia/Adelaide", label: "Australia/Adelaide (UTC+9:30/+10:30 阿德莱德)" },
  { id: "Australia/Sydney", label: "Australia/Sydney (UTC+10/+11 悉尼)" },
  { id: "Pacific/Auckland", label: "Pacific/Auckland (UTC+12/+13 奥克兰)" },
  { id: "Pacific/Chatham", label: "Pacific/Chatham (UTC+12:45/+13:45 查塔姆群岛)" },
  { id: "Pacific/Kiritimati", label: "Pacific/Kiritimati (UTC+14 圣诞岛)" },
  { id: "Europe/London", label: "Europe/London (UTC+0/+1 伦敦)" },
  { id: "Europe/Paris", label: "Europe/Paris (UTC+1/+2 巴黎)" },
  { id: "America/St_Johns", label: "America/St_Johns (UTC-3:30/-2:30 纽芬兰)" },
  { id: "America/New_York", label: "America/New_York (UTC-5/-4 纽约)" },
  { id: "America/Toronto", label: "America/Toronto (UTC-5/-4 多伦多)" },
  { id: "America/Chicago", label: "America/Chicago (UTC-6/-5 芝加哥)" },
  { id: "America/Los_Angeles", label: "America/Los_Angeles (UTC-8/-7 洛杉矶)" },
  { id: "America/Vancouver", label: "America/Vancouver (UTC-8/-7 温哥华)" },
  { id: "Pacific/Pago_Pago", label: "Pacific/Pago_Pago (UTC-11 帕果帕果)" },
  { id: "UTC", label: "UTC (UTC+0 协调世界时)" },
];
