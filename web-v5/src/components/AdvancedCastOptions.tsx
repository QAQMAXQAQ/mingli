import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  Globe,
  MapPin,
  RotateCcw,
  Search,
} from "lucide-react";
import { CHINA_CITIES, type CityItem } from "../data/cities";
import type { CastAdvancedState } from "../types";
import {
  createDefaultCastAdvancedState,
  validateCastAdvancedState,
  type CastLocationSeed,
} from "../utils/castAdvancedUtils";
import {
  COMMON_TIMEZONES,
  formatInstantForTimeZone,
  isValidTimeZone,
  resolveLocalDateTimeToUtc,
} from "../utils/timezoneUtils";

interface Props {
  value: CastAdvancedState;
  onChange: (next: CastAdvancedState) => void;
  defaultLocation?: CastLocationSeed;
  /** True for modules where geographic lat/lon directly changes the chart (e.g. Vedic Prashna Lagna) */
  locationAffectsChart?: boolean;
  /** Optional custom heading */
  title?: string;
}

const CUSTOM_TZ_VALUE = "__custom_iana__";

/**
 * Default-collapsed advanced cast settings panel (起课地点 / 日期时间 / 时区 / 夏令时重叠先后 / 恢复当前).
 * Inner inputs are ONLY mounted when expanded, keeping default views clean and preserving existing DOM selectors.
 */
export const AdvancedCastOptions: React.FC<Props> = ({
  value,
  onChange,
  defaultLocation,
  locationAffectsChart = false,
  title = "高级起课设置（地点 / 日期时间 / 时区）",
}) => {
  const [expanded, setExpanded] = useState(false);
  const [cityQuery, setCityQuery] = useState("");
  const [showCityList, setShowCityList] = useState(false);
  const [customTzMode, setCustomTzMode] = useState<boolean>(
    () => !COMMON_TIMEZONES.some((t) => t.id === value.castTimezone)
  );

  const validation = useMemo(() => validateCastAdvancedState(value), [value]);

  // Probe strict (reject) so overlap choice buttons remain visible after user picks earlier/later
  const rawOverlapProbe = useMemo(() => {
    if (!value.useCustomDateTime || !isValidTimeZone(value.castTimezone)) return null;
    const probe = resolveLocalDateTimeToUtc({
      solarDate: value.castDate,
      timeStr: value.castTime,
      timeZone: value.castTimezone,
      disambiguation: "reject",
    });
    return !probe.ok && probe.status === "ambiguous" ? probe : null;
  }, [value.useCustomDateTime, value.castDate, value.castTime, value.castTimezone]);

  const emitChange = (next: CastAdvancedState) => {
    if (next.dstPreference) {
      if (!next.useCustomDateTime || !isValidTimeZone(next.castTimezone)) {
        onChange({ ...next, dstPreference: undefined });
        return;
      }
      const check = resolveLocalDateTimeToUtc({
        solarDate: next.castDate,
        timeStr: next.castTime,
        timeZone: next.castTimezone,
        disambiguation: "reject",
      });
      if (check.ok || check.status !== "ambiguous") {
        onChange({ ...next, dstPreference: undefined });
        return;
      }
    }
    onChange(next);
  };

  const handleResetToCurrent = () => {
    const fresh = createDefaultCastAdvancedState(defaultLocation, new Date());
    setCustomTzMode(!COMMON_TIMEZONES.some((t) => t.id === fresh.castTimezone));
    setCityQuery("");
    setShowCityList(false);
    onChange(fresh);
  };

  const filteredCities = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    if (!q) return CHINA_CITIES.slice(0, 18);
    return CHINA_CITIES.filter(
      (c) => c.city.toLowerCase().includes(q) || c.province.toLowerCase().includes(q)
    ).slice(0, 24);
  }, [cityQuery]);

  const selectCity = (c: CityItem) => {
    const nextTz = c.tz;
    const isCommon = COMMON_TIMEZONES.some((t) => t.id === nextTz);
    setCustomTzMode(!isCommon);
    let nextDate = value.castDate;
    let nextTime = value.castTime;
    if (!value.useCustomDateTime) {
      const fmt = formatInstantForTimeZone(new Date(), nextTz);
      nextDate = fmt.solarDate;
      nextTime = fmt.timeStr;
    }
    emitChange({
      ...value,
      city: c.city,
      latitude: String(c.lat),
      longitude: String(c.lon),
      castTimezone: nextTz,
      castDate: nextDate,
      castTime: nextTime,
    });
    setCityQuery("");
    setShowCityList(false);
  };

  const liveOffsetSummary = useMemo(() => {
    if (!isValidTimeZone(value.castTimezone)) return "非法时区";
    if (value.useCustomDateTime && validation.resolvedUtc) {
      return `${validation.resolvedUtc.offsetLabel}${validation.resolvedUtc.isDst ? " 夏令时" : ""}`;
    }
    const fmt = formatInstantForTimeZone(new Date(), value.castTimezone);
    return `${fmt.offsetLabel}${fmt.isDst ? " 夏令时" : ""}`;
  }, [value.castTimezone, value.useCustomDateTime, validation.resolvedUtc]);

  const summaryBadge = !validation.ok
    ? "参数待修正"
    : value.useCustomDateTime
    ? `自定义 ${value.castDate} ${value.castTime} · ${value.castTimezone}`
    : `当前实时 · ${value.castTimezone}`;

  return (
    <section
      data-testid="v5-advanced-cast-box"
      className="rounded-2xl bg-panel border border-line overflow-hidden text-xs"
    >
      <button
        type="button"
        data-testid="v5-advanced-cast-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-obsidian/40 transition"
      >
        <div className="min-w-0">
          <div className="font-medium text-ink flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-gold shrink-0" />
            <span className="truncate">{title}</span>
          </div>
          <div
            data-testid="v5-advanced-cast-summary"
            className={`text-[11px] truncate mt-0.5 ${
              !validation.ok ? "text-[#c83e37] font-medium" : "text-inkMuted"
            }`}
          >
            {summaryBadge}
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] text-gold shrink-0">
          <span>{expanded ? "收起" : "展开"}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </span>
      </button>

      {expanded && (
        <div
          data-testid="v5-advanced-cast-panel"
          className="px-3.5 pb-3.5 pt-2 border-t border-line space-y-3"
        >
          {/* Mode bar + Reset to current */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-inkMuted">
              {value.useCustomDateTime
                ? "已锁定自定义起课日期时间"
                : "默认取起课瞬间设备实时时刻（修改日期/时间即切为自定义）"}
            </span>
            <button
              type="button"
              data-testid="v5-cast-reset-now"
              onClick={handleResetToCurrent}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-obsidian border border-gold/45 text-[11px] font-medium text-gold shrink-0 btn-press"
            >
              <RotateCcw className="w-3 h-3" />
              <span>恢复当前</span>
            </button>
          </div>

          {/* Date & Time inputs */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="v5-cast-date-input" className="block text-[11px] text-inkMuted mb-1 flex items-center gap-1">
                <Clock className="w-3 h-3 text-gold" />
                <span>起课日期 (YYYY-MM-DD)</span>
              </label>
              <input
                id="v5-cast-date-input"
                data-testid="v5-cast-date-input"
                type="text"
                inputMode="numeric"
                value={value.castDate}
                onChange={(e) =>
                  emitChange({
                    ...value,
                    useCustomDateTime: true,
                    castDate: e.target.value,
                  })
                }
                placeholder="如 2024-02-04"
                className="w-full rounded-xl bg-obsidian border border-line px-2.5 py-2 text-xs text-ink outline-none focus:border-gold"
              />
            </div>
            <div>
              <label htmlFor="v5-cast-time-input" className="block text-[11px] text-inkMuted mb-1">
                起课时刻 (HH:MM)
              </label>
              <input
                id="v5-cast-time-input"
                data-testid="v5-cast-time-input"
                type="text"
                inputMode="numeric"
                value={value.castTime}
                onChange={(e) =>
                  emitChange({
                    ...value,
                    useCustomDateTime: true,
                    castTime: e.target.value,
                  })
                }
                placeholder="如 03:30"
                className="w-full rounded-xl bg-obsidian border border-line px-2.5 py-2 text-xs text-ink outline-none focus:border-gold"
              />
            </div>
          </div>

          {/* IANA Timezone Picker + optional custom IANA input */}
          <div className="space-y-1.5">
            <label htmlFor="v5-cast-tz-select" className="block text-[11px] text-inkMuted">
              起课时区（IANA 标准时区 · 年月柱按精确天文交节，当地日时按流派）
            </label>
            <select
              id="v5-cast-tz-select"
              data-testid="v5-cast-tz-select"
              value={customTzMode ? CUSTOM_TZ_VALUE : value.castTimezone}
              onChange={(e) => {
                const v = e.target.value;
                if (v === CUSTOM_TZ_VALUE) {
                  setCustomTzMode(true);
                  return;
                }
                setCustomTzMode(false);
                let nextDate = value.castDate;
                let nextTime = value.castTime;
                if (!value.useCustomDateTime && isValidTimeZone(v)) {
                  const fmt = formatInstantForTimeZone(new Date(), v);
                  nextDate = fmt.solarDate;
                  nextTime = fmt.timeStr;
                }
                emitChange({
                  ...value,
                  castTimezone: v,
                  castDate: nextDate,
                  castTime: nextTime,
                });
              }}
              className="w-full rounded-xl bg-obsidian border border-line px-2.5 py-2 text-xs text-ink outline-none focus:border-gold"
            >
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz.id} value={tz.id}>
                  {tz.label}
                </option>
              ))}
              <option value={CUSTOM_TZ_VALUE}>手动输入其他 IANA 时区…</option>
            </select>

            {customTzMode && (
              <input
                type="text"
                aria-label="自定义 IANA 时区"
                data-testid="v5-cast-tz-custom-input"
                value={value.castTimezone}
                onChange={(e) => emitChange({ ...value, castTimezone: e.target.value })}
                placeholder="输入合法 IANA 时区，如 Australia/Lord_Howe"
                className="w-full rounded-xl bg-obsidian border border-line px-2.5 py-2 text-xs text-ink outline-none focus:border-gold"
              />
            )}
          </div>

          {/* DST Fall-Back Overlap Explicit Disambiguation */}
          {rawOverlapProbe && rawOverlapProbe.candidates && (
            <div
              data-testid="v5-cast-dst-overlap-picker"
              className="rounded-xl border border-gold/50 bg-gold/10 px-3 py-2.5 space-y-2"
            >
              <div className="flex items-start gap-1.5 text-[11px] text-ink leading-relaxed">
                <AlertTriangle className="w-3.5 h-3.5 text-gold shrink-0 mt-0.5" />
                <span>
                  夏令时回拨重叠时刻（{value.castDate} {value.castTime} 在 {value.castTimezone} 出现两次），请明确选择先后：
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {rawOverlapProbe.candidates.map((cand) => {
                  const active = value.dstPreference === cand.preference;
                  const label =
                    cand.preference === "earlier"
                      ? `第一次（${cand.offsetLabel}${cand.isDst ? " 夏令时" : ""}）`
                      : `第二次（${cand.offsetLabel}${cand.isDst ? " 夏令时" : " 标准时"}）`;
                  return (
                    <button
                      key={cand.preference}
                      type="button"
                      data-testid={`v5-cast-dst-${cand.preference}`}
                      aria-pressed={active}
                      onClick={() => onChange({ ...value, dstPreference: cand.preference })}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border text-left transition ${
                        active
                          ? "bg-gold text-btnInk border-gold"
                          : "bg-panel border-line text-ink hover:border-gold"
                      }`}
                    >
                      <div>{label}</div>
                      <div className="text-[10px] opacity-80">
                        UTC {cand.utcIso.slice(0, 16).replace("T", " ")}Z
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Location (City search + Latitude / Longitude) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-inkMuted flex items-center gap-1">
                <MapPin className="w-3 h-3 text-gold" />
                <span>
                  起课地点（{locationAffectsChart ? "直接参与恒星上升点计算" : "可选同步城市与时区"}）
                </span>
              </span>
              <span className="text-[10px] text-inkMuted">{value.city || "自定义"}</span>
            </div>

            <div className="flex items-center rounded-xl bg-obsidian border border-line px-2.5">
              <Search className="w-3.5 h-3.5 text-inkMuted mr-1.5 shrink-0" />
              <input
                aria-label="搜索起课城市"
                data-testid="v5-cast-city-search"
                value={cityQuery}
                onFocus={() => setShowCityList(true)}
                onChange={(e) => {
                  setCityQuery(e.target.value);
                  setShowCityList(true);
                }}
                placeholder={`当前：${value.city || "未选"}（搜索城市可同步经纬与时区，如：纽约/东京/北京）`}
                className="w-full bg-transparent py-1.5 text-xs text-ink outline-none"
              />
            </div>

            {showCityList && (
              <div className="max-h-36 overflow-y-auto rounded-xl bg-obsidian border border-line p-1.5 grid grid-cols-3 gap-1">
                {filteredCities.map((c) => (
                  <button
                    key={`${c.province}-${c.city}`}
                    type="button"
                    data-testid={`v5-cast-city-opt-${c.city}`}
                    onClick={() => selectCity(c)}
                    className={`px-2 py-1 rounded-lg text-left text-[11px] ${
                      value.city === c.city
                        ? "bg-gold text-btnInk font-medium"
                        : "bg-panel text-ink hover:border-gold/50"
                    }`}
                  >
                    <div>{c.city}</div>
                    <div className="text-[9px] opacity-70">{c.tz}</div>
                  </button>
                ))}
                {filteredCities.length === 0 && (
                  <div className="col-span-3 py-2 text-center text-[11px] text-inkMuted">
                    未找到匹配城市，请在下方手填经纬度与时区
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="v5-cast-lat-input" className="block text-[10px] text-inkMuted mb-0.5">
                  起课纬度 (-90 ~ 90°)
                </label>
                <input
                  id="v5-cast-lat-input"
                  data-testid="v5-cast-lat-input"
                  type="text"
                  inputMode="decimal"
                  value={value.latitude}
                  onChange={(e) => emitChange({ ...value, latitude: e.target.value })}
                  className="w-full rounded-lg bg-obsidian border border-line px-2 py-1.5 text-xs text-ink outline-none focus:border-gold"
                />
              </div>
              <div>
                <label htmlFor="v5-cast-lon-input" className="block text-[10px] text-inkMuted mb-0.5">
                  起课经度 (-180 ~ 180°)
                </label>
                <input
                  id="v5-cast-lon-input"
                  data-testid="v5-cast-lon-input"
                  type="text"
                  inputMode="decimal"
                  value={value.longitude}
                  onChange={(e) => emitChange({ ...value, longitude: e.target.value })}
                  className="w-full rounded-lg bg-obsidian border border-line px-2 py-1.5 text-xs text-ink outline-none focus:border-gold"
                />
              </div>
            </div>
          </div>

          {/* Live Error Banner (DST gap, unresolved overlap, invalid date/time/tz/coords) */}
          {!validation.ok && (
            <div
              data-testid="v5-cast-error-banner"
              role="alert"
              className="rounded-xl border border-[#c83e37]/50 bg-[#c83e37]/10 px-3 py-2 text-[11px] text-[#c83e37] flex items-start gap-2 leading-relaxed"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                {validation.errors.map((err, idx) => (
                  <p key={idx}>{err}</p>
                ))}
              </div>
            </div>
          )}

          {/* Live Resolved Status Banner */}
          {validation.ok && (
            <div
              data-testid="v5-cast-status-banner"
              className="rounded-xl bg-obsidian/80 border border-line/80 px-2.5 py-1.5 text-[11px] text-inkMuted flex flex-wrap items-center justify-between gap-1"
            >
              <span>
                有效时区：<strong className="text-ink">{value.castTimezone}</strong>（{liveOffsetSummary}）
              </span>
              <span className="font-mono text-[10px]">
                {validation.resolvedUtc
                  ? `UTC ${validation.resolvedUtc.utcIso.slice(0, 16).replace("T", " ")}Z`
                  : "起课瞬间实时换算 UTC"}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
