import type { CastAdvancedState, DstPreference } from "../types";
import { resolveDeviceTimeZone } from "./seededRandom";
import {
  formatInstantForTimeZone,
  isValidTimeZone,
  parseStrictWallClock,
  resolveLocalDateTimeToUtc,
  type ResolvedLocalDateTimeSuccess,
  type UtcCandidate,
} from "./timezoneUtils";

export interface CastLocationSeed {
  city?: string;
  latitude?: number;
  longitude?: number;
}

export function createDefaultCastAdvancedState(
  location?: CastLocationSeed,
  now: Date = new Date()
): CastAdvancedState {
  const tz = resolveDeviceTimeZone();
  const fmt = formatInstantForTimeZone(now, tz);
  return {
    useCustomDateTime: false,
    castDate: fmt.solarDate,
    castTime: fmt.timeStr,
    castTimezone: tz,
    dstPreference: undefined,
    city: location?.city?.trim() || "北京",
    latitude: String(location?.latitude ?? 39.9042),
    longitude: String(location?.longitude ?? 116.4074),
  };
}

export interface CastAdvancedValidationResult {
  ok: boolean;
  errors: string[];
  status: "ok" | "invalid_timezone" | "invalid_datetime" | "invalid_coords" | "gap" | "ambiguous";
  candidates?: [UtcCandidate, UtcCandidate];
  resolvedUtc?: ResolvedLocalDateTimeSuccess;
  parsedLat?: number;
  parsedLon?: number;
  effectiveTimestamp?: string;
  castTimezone: string;
  dstPreference?: DstPreference;
}

/**
 * Strictly validate advanced cast settings (location coords, IANA timezone, date/time,
 * DST spring-forward gap rejection, and DST fall-back overlap explicit disambiguation).
 */
export function validateCastAdvancedState(
  state: CastAdvancedState,
  options?: { requireValidCoords?: boolean }
): CastAdvancedValidationResult {
  const errors: string[] = [];
  const tz = (state.castTimezone || "").trim();
  const requireCoords = options?.requireValidCoords !== false;

  const latStr = String(state.latitude ?? "").trim();
  const lonStr = String(state.longitude ?? "").trim();
  const latNum = latStr !== "" ? Number(latStr) : Number.NaN;
  const lonNum = lonStr !== "" ? Number(lonStr) : Number.NaN;

  let coordError = false;
  if (requireCoords) {
    if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
      errors.push(`起课地点纬度无效（${latStr || "空"}），须在 -90° 至 90° 之间。`);
      coordError = true;
    }
    if (!Number.isFinite(lonNum) || lonNum < -180 || lonNum > 180) {
      errors.push(`起课地点经度无效（${lonStr || "空"}），须在 -180° 至 180° 之间。`);
      coordError = true;
    }
  }

  if (!isValidTimeZone(tz)) {
    errors.push(
      `起课/起卦时区无效（${tz || "空"}），请选择合法 IANA 时区（如 Asia/Shanghai、America/New_York），严禁静默猜测。`
    );
    return {
      ok: false,
      errors,
      status: "invalid_timezone",
      castTimezone: tz,
    };
  }

  if (state.useCustomDateTime) {
    const dStr = (state.castDate || "").trim();
    const tStr = (state.castTime || "").trim();
    const wall = parseStrictWallClock(dStr, tStr);
    if (!wall) {
      errors.push(
        `起课日期或时刻无效（${dStr || "空"} ${tStr || "空"}），请填写合法公历日期（YYYY-MM-DD）与时刻（HH:MM），严禁静默归一化。`
      );
      return {
        ok: false,
        errors,
        status: "invalid_datetime",
        castTimezone: tz,
      };
    }

    const rawProbe = resolveLocalDateTimeToUtc({
      solarDate: dStr,
      timeStr: tStr,
      timeZone: tz,
      disambiguation: "reject",
    });

    if (!rawProbe.ok && rawProbe.status === "gap") {
      errors.push(rawProbe.error);
      return {
        ok: false,
        errors,
        status: "gap",
        castTimezone: tz,
      };
    }

    const resolved = resolveLocalDateTimeToUtc({
      solarDate: dStr,
      timeStr: tStr,
      timeZone: tz,
      disambiguation: state.dstPreference ?? "reject",
    });

    if (!resolved.ok) {
      errors.push(resolved.error);
      return {
        ok: false,
        errors,
        status: resolved.status === "ambiguous" ? "ambiguous" : "invalid_datetime",
        candidates: resolved.candidates,
        castTimezone: tz,
      };
    }

    if (coordError) {
      return {
        ok: false,
        errors,
        status: "invalid_coords",
        resolvedUtc: resolved,
        castTimezone: tz,
        dstPreference: state.dstPreference,
      };
    }

    const pad = (n: number) => String(n).padStart(2, "0");
    const effectiveTimestamp = `${wall.year}-${pad(wall.month)}-${pad(wall.day)}T${pad(wall.hour)}:${pad(wall.minute)}:${pad(wall.second)}`;

    return {
      ok: true,
      errors: [],
      status: "ok",
      candidates: !rawProbe.ok && rawProbe.status === "ambiguous" ? rawProbe.candidates : undefined,
      resolvedUtc: resolved,
      parsedLat: latNum,
      parsedLon: lonNum,
      effectiveTimestamp,
      castTimezone: tz,
      dstPreference: state.dstPreference,
    };
  }

  if (coordError) {
    return {
      ok: false,
      errors,
      status: "invalid_coords",
      castTimezone: tz,
    };
  }

  return {
    ok: true,
    errors: [],
    status: "ok",
    parsedLat: latNum,
    parsedLon: lonNum,
    effectiveTimestamp: undefined,
    castTimezone: tz,
    dstPreference: undefined,
  };
}

export interface NormalizedEngineCastParams {
  timestamp?: string;
  cast_timezone: string;
  dst_preference?: DstPreference;
  city: string;
  latitude: number;
  longitude: number;
  castDate?: string;
  castTime?: string;
}

export function toEngineCastParams(state: CastAdvancedState): NormalizedEngineCastParams {
  const checked = validateCastAdvancedState(state, { requireValidCoords: true });
  if (!checked.ok) {
    throw new Error(checked.errors.join("；"));
  }
  return {
    timestamp: checked.effectiveTimestamp,
    cast_timezone: checked.castTimezone,
    dst_preference: checked.dstPreference,
    city: (state.city || "").trim() || "自定义地点",
    latitude: checked.parsedLat ?? 39.9042,
    longitude: checked.parsedLon ?? 116.4074,
    castDate: state.useCustomDateTime ? state.castDate.trim() : undefined,
    castTime: state.useCustomDateTime ? state.castTime.trim() : undefined,
  };
}
