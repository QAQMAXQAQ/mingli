/**
 * 确定性伪随机数生成器（Mulberry32）与跨时区起课时刻解析器：
 * - 仅在调用方显式传入整数 seed（如回归测试 / 可重复盘面对照）时启用伪随机；
 *   常规线上运行始终使用 Web Crypto `crypto.getRandomValues` 真随机。
 * - `resolveCastMoment` 支持显式 `cast_timezone`：校验合法 IANA 时区，
 *   以当地时间定日柱/时辰/起课显示时间，以真实 UTC 映射至 UTC+8 定天文节气/年月柱/月将，
 *   消除海外用户跨时区起课错配宿主时区的问题。
 */
import { Solar } from "lunar-javascript";
import {
  formatInstantForTimeZone,
  isValidTimeZone,
  requireResolvedLocalDateTimeToUtc,
} from "./timezoneUtils";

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

export function resolveEngineNow(timestamp?: string): Date {
  if (!timestamp) return new Date();
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) throw new Error("起课时间戳无效");
  return parsed;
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
  castTimezone: string | null;
  solarLocal: ReturnType<typeof Solar.fromYmdHms>;
  lunarLocal: ReturnType<ReturnType<typeof Solar.fromYmdHms>["getLunar"]>;
  ecLocal: ReturnType<ReturnType<ReturnType<typeof Solar.fromYmdHms>["getLunar"]>["getEightChar"]>;
  solarAstroUtc8: ReturnType<typeof Solar.fromYmdHms>;
  lunarAstroUtc8: ReturnType<ReturnType<typeof Solar.fromYmdHms>["getLunar"]>;
  ecAstroUtc8: ReturnType<ReturnType<ReturnType<typeof Solar.fromYmdHms>["getLunar"]>["getEightChar"]>;
  sizhu: string;
}

/**
 * Resolve a divination cast moment cleanly across timezones:
 * - If `castTimezone` is provided: validates IANA timezone strictly (rejects illegal zone!).
 *   - If `timestamp` is a wall-clock string without offset ("YYYY-MM-DDTHH:MM[:SS]" or "YYYY-MM-DD HH:MM"),
 *     interprets it in `castTimezone` via `requireResolvedLocalDateTimeToUtc`.
 *   - If `timestamp` has explicit UTC/offset ("Z" or "±HH:MM") or is omitted (`new Date()`),
 *     converts that real UTC instant into `castTimezone` wall clock.
 *   - Maps `utcMs` -> UTC+8 for astronomical solar-term Year/Month pillars & JieQi,
 *     and uses `castTimezone` local clock for Day/Hour pillars & shichen!
 * - If `castTimezone` is omitted: preserves exact host-local behavior for legacy/deterministic callers.
 */
export function resolveCastMoment(params?: {
  timestamp?: string;
  castTimezone?: string;
}): ResolvedCastMoment {
  const pad = (n: number) => String(n).padStart(2, "0");
  const tz = params?.castTimezone;

  let year: number;
  let month: number;
  let day: number;
  let hour: number;
  let minute: number;
  let second: number;
  let utcMs: number;
  let castTimezone: string | null = null;

  if (tz !== undefined) {
    if (!isValidTimeZone(tz)) {
      throw new Error(`起课/起卦时区无效（${tz || "空"}），请选择合法 IANA 时区，严禁静默猜测。`);
    }
    castTimezone = tz.trim();
    const rawTs = params?.timestamp?.trim();
    const wallMatch = rawTs?.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)$/);
    if (wallMatch) {
      const resolved = requireResolvedLocalDateTimeToUtc({
        solarDate: wallMatch[1],
        timeStr: wallMatch[2],
        timeZone: castTimezone,
        disambiguation: "reject",
      });
      utcMs = resolved.utcMs;
      ({ year, month, day, hour, minute, second } = resolved.wallParts);
    } else {
      const instant = rawTs ? new Date(rawTs) : new Date();
      if (Number.isNaN(instant.getTime())) {
        throw new Error(`起课/起卦时间戳无效（${rawTs}）。`);
      }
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
  } else {
    const now = resolveEngineNow(params?.timestamp);
    utcMs = now.getTime();
    year = now.getFullYear();
    month = now.getMonth() + 1;
    day = now.getDate();
    hour = now.getHours();
    minute = now.getMinutes();
    second = now.getSeconds();
  }

  const solarLocal = Solar.fromYmdHms(year, month, day, hour, minute, second);
  const lunarLocal = solarLocal.getLunar();
  const ecLocal = lunarLocal.getEightChar();

  // Astronomical UTC+8 instant for JieQi-based Year/Month pillars & solar terms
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

  const yearGz = castTimezone ? ecAstroUtc8.getYear() : ecLocal.getYear();
  const monthGz = castTimezone ? ecAstroUtc8.getMonth() : ecLocal.getMonth();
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
    solarLocal,
    lunarLocal,
    ecLocal,
    solarAstroUtc8,
    lunarAstroUtc8,
    ecAstroUtc8,
    sizhu,
  };
}
