/**
 * 确定性伪随机数生成器（Mulberry32）与跨时区起课时刻解析器：
 * - 仅在调用方显式传入整数 seed（如回归测试 / 可重复盘面对照）时启用伪随机；
 *   常规线上运行始终使用 Web Crypto `crypto.getRandomValues` 真随机。
 * - `resolveCastMoment` 支持显式 `cast_timezone`：校验合法 IANA 时区，
 *   以当地时间定日柱/时辰/起课显示时间，以真实 UTC 映射至 UTC+8 定天文节气/年月柱/月将，
 *   消除海外用户跨时区起课错配宿主时区的问题。
 */
import { Solar } from "lunar-javascript";
import type { DstPreference } from "../types";
import {
  formatInstantForTimeZone,
  formatUtcOffsetLabel,
  isValidTimeZone,
  parseExplicitOffsetMinutes,
  parseStrictWallClock,
  requireResolvedLocalDateTimeToUtc,
} from "./timezoneUtils";

/**
 * Resolve the current runtime/device IANA timezone (e.g. "America/New_York", "Asia/Shanghai").
 * Falls back to explicit fixed numeric UTC offset only if Intl omits an IANA zone ID.
 */
export function resolveDeviceTimeZone(): string {
  try {
    const hostTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (isValidTimeZone(hostTz)) {
      return hostTz.trim();
    }
  } catch {
    // Fall back to system numeric offset below
  }
  const offsetMin = -new Date().getTimezoneOffset();
  return formatUtcOffsetLabel(offsetMin);
}

export interface SeededRng {
  nextUint32: () => number;
  nextInt: (maxExclusive: number) => number;
  nextBit: () => 0 | 1;
  nextBytes: (len: number) => Uint8Array;
  shuffle: <T>(items: readonly T[]) => T[];
}

export function createSeededRng(seed: number): SeededRng {
  let state = (Math.trunc(seed) >>> 0) || 0x9e3779b9;

  const nextUint32 = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };

  const nextInt = (maxExclusive: number): number => {
    if (maxExclusive <= 1) return 0;
    return nextUint32() % maxExclusive;
  };

  const nextBit = (): 0 | 1 => ((nextUint32() & 1) as 0 | 1);

  const nextBytes = (len: number): Uint8Array => {
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      out[i] = nextUint32() & 0xff;
    }
    return out;
  };

  const shuffle = <T,>(items: readonly T[]): T[] => {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = nextInt(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  return { nextUint32, nextInt, nextBit, nextBytes, shuffle };
}

/**
 * Strictly parse an ISO-like cast timestamp without allowing V8 `new Date(...)`
 * to silently normalize impossible calendar dates (e.g. 2024-02-30 -> 2024-03-01,
 * 2023-02-29 -> 2023-03-01, 2024-04-31 -> 2024-05-01).
 */
function parseStrictTimestampToUtcMs(
  rawTimestamp: string,
  options?: { timeZone?: string; dstPreference?: DstPreference }
): { utcMs: number; wallParts?: { year: number; month: number; day: number; hour: number; minute: number; second: number }; hasExplicitOffset: boolean } {
  const trimmed = rawTimestamp.trim();
  if (!trimmed) {
    throw new Error("起课/起卦时间戳无效（不能为空）。");
  }

  // Case 1: Explicit offset ISO timestamp: YYYY-MM-DD[T ]HH:MM[:SS][.sss](Z|±HH:MM|±HHMM)
  const offsetMatch = trimmed.match(
    /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)(?:\.(\d{1,3}))?(Z|z|([+-]\d{2}):?(\d{2}))$/
  );
  if (offsetMatch) {
    const wall = parseStrictWallClock(offsetMatch[1], offsetMatch[2]);
    if (!wall) {
      throw new Error(`起课/起卦时间戳包含非法公历日期或时刻（${trimmed}），严禁静默归一化。`);
    }
    const msPart = offsetMatch[3] ? Number(offsetMatch[3].padEnd(3, "0")) : 0;
    const rawOff = offsetMatch[4];
    const normalizedOff =
      rawOff === "Z" || rawOff === "z" ? "Z" : `${offsetMatch[5]}:${offsetMatch[6]}`;
    const offsetMinutes = parseExplicitOffsetMinutes(normalizedOff);
    if (offsetMinutes === null) {
      throw new Error(`起课/起卦时间戳时区偏移无效（${trimmed}）。`);
    }
    const utcMs =
      Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second, msPart) -
      offsetMinutes * 60000;
    return { utcMs, hasExplicitOffset: true };
  }

  // Case 2: Wall-clock datetime without explicit offset: YYYY-MM-DD[T ]HH:MM[:SS][.sss]
  const wallMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)(?:\.(\d{1,3}))?$/);
  if (wallMatch) {
    const wall = parseStrictWallClock(wallMatch[1], wallMatch[2]);
    if (!wall) {
      throw new Error(`起课/起卦时间戳包含非法公历日期或时刻（${trimmed}），严禁静默归一化。`);
    }
    const msPart = wallMatch[3] ? Number(wallMatch[3].padEnd(3, "0")) : 0;
    const effectiveTz = options?.timeZone ?? resolveDeviceTimeZone();
    const resolved = requireResolvedLocalDateTimeToUtc({
      solarDate: wallMatch[1],
      timeStr: wallMatch[2],
      timeZone: effectiveTz,
      disambiguation: options?.dstPreference ?? "reject",
    });
    return { utcMs: resolved.utcMs + msPart, wallParts: resolved.wallParts, hasExplicitOffset: false };
  }

  throw new Error(`起课/起卦时间戳格式无效（${trimmed}），请提供合法 YYYY-MM-DDTHH:MM[:SS][Z|±HH:MM]。`);
}

export function resolveEngineNow(
  timestamp?: string,
  dstPreference?: DstPreference,
  castTimezone?: string
): Date {
  if (castTimezone !== undefined && !isValidTimeZone(castTimezone)) {
    throw new Error(`起课/起卦时区无效（${castTimezone || "空"}），请选择合法 IANA 时区，严禁静默猜测。`);
  }
  if (timestamp === undefined) return new Date();
  const parsed = parseStrictTimestampToUtcMs(timestamp, {
    timeZone: castTimezone?.trim(),
    dstPreference,
  });
  return new Date(parsed.utcMs);
}

export interface ResolvedCastMoment {
  utcMs: number;
  utcIso: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  timeStr: string;
  /** Resolved effective IANA timezone (explicit `castTimezone` if provided, otherwise device IANA timezone). */
  castTimezone: string;
  /** Whether the caller explicitly passed `castTimezone` (false means resolved from device IANA timezone). */
  castTimezoneExplicit: boolean;
  offsetMinutes: number;
  offsetLabel: string;
  isDst: boolean;
  dstPreferenceUsed?: DstPreference;
  solarLocal: ReturnType<typeof Solar.fromYmdHms>;
  lunarLocal: ReturnType<ReturnType<typeof Solar.fromYmdHms>["getLunar"]>;
  ecLocal: ReturnType<ReturnType<ReturnType<typeof Solar.fromYmdHms>["getLunar"]>["getEightChar"]>;
  solarAstroUtc8: ReturnType<typeof Solar.fromYmdHms>;
  lunarAstroUtc8: ReturnType<ReturnType<typeof Solar.fromYmdHms>["getLunar"]>;
  ecAstroUtc8: ReturnType<ReturnType<ReturnType<typeof Solar.fromYmdHms>["getLunar"]>["getEightChar"]>;
  sizhu: string;
}

/**
 * Resolve a divination cast moment cleanly and identically across omitted & explicit timezones:
 * - Strictly rejects invalid calendar dates (e.g. 2024-02-30, 2023-02-29) and malformed timestamps
 *   without ever allowing JS `new Date(...)` silent normalization.
 * - When `castTimezone` is omitted, FIRST resolves the device IANA timezone via `resolveDeviceTimeZone()`,
 *   then executes the EXACT SAME unified timezone, UTC instant, and solar-term pillar pipeline as when
 *   `castTimezone` is explicitly provided — guaranteeing omitted === explicit device IANA timezone!
 * - When `castTimezone` is provided, strictly validates IANA / explicit UTC±HH:MM (rejects empty/illegal zones).
 * - Wall-clock timestamps without offset resolve via `requireResolvedLocalDateTimeToUtc`
 *   (rejecting DST spring-forward gaps & unresolved fall-back overlaps; honoring explicit `dstPreference: "earlier" | "later"`).
 * - Explicit UTC/offset strings ("Z" or "±HH:MM") or omitted timestamps convert the real UTC instant ONCE
 *   into `castTimezone` wall clock (zero double correction).
 * - ALWAYS maps exact `utcMs` -> UTC+8 for astronomical solar-term Year/Month pillars & JieQi,
 *   and uses `castTimezone` local wall clock for Day/Hour pillars & shichen per traditional school rules!
 */
export function resolveCastMoment(params?: {
  timestamp?: string;
  castTimezone?: string;
  dstPreference?: DstPreference;
}): ResolvedCastMoment {
  const pad = (n: number) => String(n).padStart(2, "0");
  const tz = params?.castTimezone;
  const castTimezoneExplicit = tz !== undefined;

  let castTimezone: string;
  if (tz !== undefined) {
    if (!isValidTimeZone(tz)) {
      throw new Error(`起课/起卦时区无效（${tz || "空"}），请选择合法 IANA 时区，严禁静默猜测。`);
    }
    castTimezone = tz.trim();
  } else {
    castTimezone = resolveDeviceTimeZone();
  }

  let year: number;
  let month: number;
  let day: number;
  let hour: number;
  let minute: number;
  let second: number;
  let utcMs: number;

  if (params?.timestamp !== undefined) {
    const parsed = parseStrictTimestampToUtcMs(params.timestamp, {
      timeZone: castTimezone,
      dstPreference: params.dstPreference,
    });
    utcMs = parsed.utcMs;
    if (parsed.wallParts && !parsed.hasExplicitOffset) {
      ({ year, month, day, hour, minute, second } = parsed.wallParts);
    } else {
      const fmt = formatInstantForTimeZone(new Date(utcMs), castTimezone);
      const [y, m, d] = fmt.solarDate.split("-").map(Number);
      const [hh, mm, ss] = fmt.timeStrWithSeconds.split(":").map(Number);
      year = y;
      month = m;
      day = d;
      hour = hh;
      minute = mm;
      second = ss || 0;
    }
  } else {
    const instant = new Date();
    utcMs = instant.getTime();
    const fmt = formatInstantForTimeZone(instant, castTimezone);
    const [y, m, d] = fmt.solarDate.split("-").map(Number);
    const [hh, mm, ss] = fmt.timeStrWithSeconds.split(":").map(Number);
    year = y;
    month = m;
    day = d;
    hour = hh;
    minute = mm;
    second = ss || 0;
  }

  const instantFmt = formatInstantForTimeZone(new Date(utcMs), castTimezone);

  const solarLocal = Solar.fromYmdHms(year, month, day, hour, minute, second);
  const lunarLocal = solarLocal.getLunar();
  const ecLocal = lunarLocal.getEightChar();

  // Exact astronomical UTC+8 instant for JieQi-based Year/Month pillars & solar terms
  const bj = new Date(utcMs + 8 * 3600000);
  const solarAstroUtc8 = Solar.fromYmdHms(
    bj.getUTCFullYear(),
    bj.getUTCMonth() + 1,
    bj.getUTCDate(),
    bj.getUTCHours(),
    bj.getUTCMinutes(),
    bj.getUTCSeconds()
  );
  const lunarAstroUtc8 = solarAstroUtc8.getLunar();
  const ecAstroUtc8 = lunarAstroUtc8.getEightChar();

  // Unified across both omitted (device IANA) and explicit timezones:
  // astronomical solar-term Year & Month + local wall-clock Day & Hour (no double correction)
  const yearGz = ecAstroUtc8.getYear();
  const monthGz = ecAstroUtc8.getMonth();
  const sizhu = `${yearGz} ${monthGz} ${ecLocal.getDay()} ${ecLocal.getTime()}`;
  const timeStr = `${year}-${pad(month)}-${pad(day)} ${pad(hour)}:${pad(minute)}`;

  return {
    utcMs,
    utcIso: new Date(utcMs).toISOString(),
    year,
    month,
    day,
    hour,
    minute,
    second,
    timeStr,
    castTimezone,
    castTimezoneExplicit,
    offsetMinutes: instantFmt.offsetMinutes,
    offsetLabel: instantFmt.offsetLabel,
    isDst: instantFmt.isDst,
    dstPreferenceUsed: params?.dstPreference ?? instantFmt.dstPreference,
    solarLocal,
    lunarLocal,
    ecLocal,
    solarAstroUtc8,
    lunarAstroUtc8,
    ecAstroUtc8,
    sizhu,
  };
}
