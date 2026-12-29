import React, { useMemo, useState } from "react";
import { AlertTriangle, Clock, MapPin, Search, Sun } from "lucide-react";
import { CHINA_CITIES, type CityItem } from "../data/cities";
import { equationOfTimeMinutes } from "../engines/baziZiweiEngine";
import type { DstPreference } from "../types";
import {
  COMMON_TIMEZONES,
  resolveLocalDateTimeToUtc,
} from "../utils/timezoneUtils";

const SHICHEN_QUICK = [
  { label: "早子", time: "00:30" },
  { label: "丑", time: "02:00" },
  { label: "寅", time: "04:00" },
  { label: "卯", time: "06:00" },
  { label: "辰", time: "08:00" },
  { label: "巳", time: "10:00" },
  { label: "午", time: "12:00" },
  { label: "未", time: "14:00" },
  { label: "申", time: "16:00" },
  { label: "酉", time: "18:00" },
  { label: "戌", time: "20:00" },
  { label: "亥", time: "22:00" },
  { label: "晚子", time: "23:30" },
];

const YEARS = Array.from({ length: 120 }, (_, i) => 2035 - i);
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

export interface BirthTimeCityValue {
  solar_date: string; // YYYY-MM-DD
  time_str: string; // HH:MM
  city: string;
  latitude: number;
  longitude: number;
  timezone: string;
  dst_preference?: DstPreference;
  use_true_solar_time: boolean;
}

interface Props {
  value: BirthTimeCityValue;
  onChange: (next: BirthTimeCityValue) => void;
}

export const DateTimeCityPicker: React.FC<Props> = ({ value, onChange }) => {
  const [cityQuery, setCityQuery] = useState("");
  const [showCityList, setShowCityList] = useState(false);

  const [y, m, d] = useMemo(() => {
    const parts = value.solar_date.split("-").map(Number);
    return [parts[0] || 1995, parts[1] || 8, parts[2] || 15];
  }, [value.solar_date]);

  const [hh, mm] = useMemo(() => {
    const parts = value.time_str.split(":").map(Number);
    return [isNaN(parts[0]) ? 12 : parts[0], isNaN(parts[1]) ? 0 : parts[1]];
  }, [value.time_str]);

  const maxDay = new Date(y, m, 0).getDate();
  const days = Array.from({ length: maxDay }, (_, i) => i + 1);
  const pad = (n: number) => String(n).padStart(2, "0");

  // Probe strict (reject) first so overlap choices stay visible even after user selects earlier/later
  const rawProbe = useMemo(
    () =>
      resolveLocalDateTimeToUtc({
        solarDate: value.solar_date,
        timeStr: value.time_str,
        timeZone: value.timezone,
        disambiguation: "reject",
      }),
    [value.solar_date, value.time_str, value.timezone]
  );

  const resolvedUtc = useMemo(
    () =>
      resolveLocalDateTimeToUtc({
        solarDate: value.solar_date,
        timeStr: value.time_str,
        timeZone: value.timezone,
        disambiguation: value.dst_preference ?? "reject",
      }),
    [value.solar_date, value.time_str, value.timezone, value.dst_preference]
  );

  const emitChange = (next: BirthTimeCityValue) => {
    // Clear stale dst_preference whenever the new wall-clock datetime is not an overlap
    if (next.dst_preference) {
      const check = resolveLocalDateTimeToUtc({
        solarDate: next.solar_date,
        timeStr: next.time_str,
        timeZone: next.timezone,
        disambiguation: "reject",
      });
      if (check.ok || check.status !== "ambiguous") {
        onChange({ ...next, dst_preference: undefined });
        return;
      }
    }
    onChange(next);
  };

  const updateDate = (ny: number, nm: number, nd: number) => {
    const clampedDay = Math.min(nd, new Date(ny, nm, 0).getDate());
    emitChange({ ...value, solar_date: `${ny}-${pad(nm)}-${pad(clampedDay)}` });
  };

  const updateTime = (nh: number, nmin: number) => {
    emitChange({ ...value, time_str: `${pad(nh)}:${pad(nmin)}` });
  };

  const filteredCities = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    if (!q) return CHINA_CITIES.slice(0, 24);
    return CHINA_CITIES.filter(
      (c) => c.city.toLowerCase().includes(q) || c.province.toLowerCase().includes(q)
    ).slice(0, 30);
  }, [cityQuery]);

  const selectCity = (c: CityItem) => {
    emitChange({
      ...value,
      city: c.city,
      latitude: c.lat,
      longitude: c.lon,
      timezone: c.tz,
    });
    setCityQuery("");
    setShowCityList(false);
  };

  const lonDisplay = `${Math.abs(value.longitude).toFixed(2)}°${value.longitude >= 0 ? "E" : "W"}`;

  // Real True Solar Time offset relative to civil clock = (longitude * 4 - tzOffsetMinutes) + EoT
  const tstPreview = useMemo(() => {
    if (!resolvedUtc.ok) return null;
    const start = Date.UTC(y, 0, 0);
    const curr = Date.UTC(y, m - 1, d);
    const doy = Math.floor((curr - start) / 86400000);
    const lmtOffset = value.longitude * 4.0 - resolvedUtc.offsetMinutes;
    const eot = equationOfTimeMinutes(doy);
    const total = lmtOffset + eot;
    return {
      lmtOffset: lmtOffset.toFixed(1),
      eot: eot.toFixed(1),
      total: total.toFixed(1),
    };
  }, [resolvedUtc, value.longitude, y, m, d]);

  return (
    <div className="space-y-3">
      {/* Date: Year / Month / Day sleek selectors */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs text-inkMuted flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-gold" />
            公历出生日期与时间
          </span>
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              emitChange({
                ...value,
                solar_date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
                time_str: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
              });
            }}
            className="text-[11px] text-gold hover:underline"
          >
            填入当前时间
          </button>
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          <select
            aria-label="出生年份"
            data-testid="v5-birth-year-select"
            value={y}
            onChange={(e) => updateDate(Number(e.target.value), m, d)}
            className="col-span-2 rounded-xl bg-obsidian border border-line px-2 py-2.5 text-xs text-ink outline-none focus:border-gold"
          >
            {YEARS.map((yr) => (
              <option key={yr} value={yr}>{yr}年</option>
            ))}
          </select>
          <select
            aria-label="出生月份"
            data-testid="v5-birth-month-select"
            value={m}
            onChange={(e) => updateDate(y, Number(e.target.value), d)}
            className="rounded-xl bg-obsidian border border-line px-1.5 py-2.5 text-xs text-ink outline-none focus:border-gold"
          >
            {MONTHS.map((mo) => (
              <option key={mo} value={mo}>{mo}月</option>
            ))}
          </select>
          <select
            aria-label="出生日"
            data-testid="v5-birth-day-select"
            value={Math.min(d, maxDay)}
            onChange={(e) => updateDate(y, m, Number(e.target.value))}
            className="rounded-xl bg-obsidian border border-line px-1.5 py-2.5 text-xs text-ink outline-none focus:border-gold"
          >
            {days.map((dy) => (
              <option key={dy} value={dy}>{dy}日</option>
            ))}
          </select>
          <div className="flex gap-1">
            <select
              aria-label="出生小时"
              data-testid="v5-birth-hour-select"
              value={hh}
              onChange={(e) => updateTime(Number(e.target.value), mm)}
              className="w-1/2 rounded-xl bg-obsidian border border-line px-1 py-2.5 text-xs text-ink outline-none focus:border-gold"
            >
              {HOURS.map((hr) => (
                <option key={hr} value={hr}>{pad(hr)}时</option>
              ))}
            </select>
            <select
              aria-label="出生分钟"
              data-testid="v5-birth-minute-select"
              value={mm}
              onChange={(e) => updateTime(hh, Number(e.target.value))}
              className="w-1/2 rounded-xl bg-obsidian border border-line px-1 py-2.5 text-xs text-ink outline-none focus:border-gold"
            >
              {MINUTES.map((mi) => (
                <option key={mi} value={mi}>{pad(mi)}分</option>
              ))}
            </select>
          </div>
        </div>

        {/* 12 Shichen quick pills */}
        <div className="flex gap-1 overflow-x-auto pt-2 pb-0.5">
          {SHICHEN_QUICK.map((sc) => (
            <button
              key={sc.label}
              type="button"
              onClick={() => emitChange({ ...value, time_str: sc.time })}
              className={`px-2 py-1 rounded-lg text-[11px] whitespace-nowrap border ${
                value.time_str === sc.time
                  ? "bg-gold text-btnInk border-gold font-medium"
                  : "bg-obsidian border-line text-inkMuted hover:text-ink"
              }`}
            >
              {sc.label}时
            </button>
          ))}
        </div>
      </div>

      {/* Searchable 120+ City Picker */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs text-inkMuted flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-gold" />
            出生地城市（内置 {CHINA_CITIES.length} 城，支持搜索）
          </span>
          <span className="text-[11px] text-inkMuted">
            {value.city} · {lonDisplay}
          </span>
        </div>

        <div className="relative">
          <div className="flex items-center rounded-xl bg-obsidian border border-line px-2.5">
            <Search className="w-3.5 h-3.5 text-inkMuted mr-1.5 shrink-0" />
            <input
              aria-label="搜索出生地城市"
              data-testid="v5-birth-city-search"
              value={cityQuery}
              onFocus={() => setShowCityList(true)}
              onChange={(e) => {
                setCityQuery(e.target.value);
                setShowCityList(true);
              }}
              placeholder={`当前：${value.city}（输入城市或省份名搜索，如：成都/东京/纽约）`}
              className="w-full bg-transparent py-2 text-xs text-ink outline-none"
            />
          </div>

          {showCityList && (
            <div className="mt-1.5 max-h-44 overflow-y-auto rounded-xl bg-panel border border-line p-1.5 grid grid-cols-3 gap-1 shadow-lg">
              {filteredCities.map((c) => (
                <button
                  key={`${c.province}-${c.city}`}
                  type="button"
                  data-testid={`v5-city-opt-${c.city}`}
                  onClick={() => selectCity(c)}
                  className={`px-2 py-1.5 rounded-lg text-left text-xs transition ${
                    value.city === c.city
                      ? "bg-gold text-btnInk font-medium"
                      : "bg-obsidian text-ink hover:border-gold/50"
                  }`}
                >
                  <div>{c.city}</div>
                  <div className="text-[10px] opacity-70">{c.province} {c.lon.toFixed(1)}°</div>
                </button>
              ))}
              {filteredCities.length === 0 && (
                <div className="col-span-3 py-3 text-center text-xs text-inkMuted">
                  未找到匹配城市，可在下方直接修改经纬度与时区
                </div>
              )}
            </div>
          )}
        </div>

        {/* Exact Latitude / Longitude / IANA Timezone fine-tuning */}
        <div className="grid grid-cols-3 gap-1.5 mt-2">
          <div>
            <label className="block text-[10px] text-inkMuted mb-0.5">纬度 (°)</label>
            <input
              type="number"
              step="0.0001"
              aria-label="出生地纬度"
              data-testid="v5-birth-lat-input"
              value={value.latitude}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n)) emitChange({ ...value, latitude: n });
              }}
              className="w-full rounded-lg bg-obsidian border border-line px-2 py-1.5 text-xs text-ink outline-none focus:border-gold"
            />
          </div>
          <div>
            <label className="block text-[10px] text-inkMuted mb-0.5">经度 (°)</label>
            <input
              type="number"
              step="0.0001"
              aria-label="出生地经度"
              data-testid="v5-birth-lon-input"
              value={value.longitude}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n)) emitChange({ ...value, longitude: n });
              }}
              className="w-full rounded-lg bg-obsidian border border-line px-2 py-1.5 text-xs text-ink outline-none focus:border-gold"
            />
          </div>
          <div>
            <label className="block text-[10px] text-inkMuted mb-0.5">时区 (IANA)</label>
            <select
              aria-label="出生地时区"
              data-testid="v5-birth-tz-select"
              value={value.timezone}
              onChange={(e) => emitChange({ ...value, timezone: e.target.value })}
              className="w-full rounded-lg bg-obsidian border border-line px-1.5 py-1.5 text-xs text-ink outline-none focus:border-gold"
            >
              {!COMMON_TIMEZONES.some((t) => t.id === value.timezone) && (
                <option value={value.timezone}>{value.timezone}</option>
              )}
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz.id} value={tz.id}>
                  {tz.id}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Live IANA Historical Timezone / DST / Gap / Overlap Banner */}
        {!rawProbe.ok && rawProbe.status === "gap" && (
          <div
            data-testid="v5-dst-gap-error"
            className="mt-2 rounded-xl border border-[#c83e37]/50 bg-[#c83e37]/10 px-3 py-2 text-[11px] text-[#c83e37] flex items-start gap-2 leading-relaxed"
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{rawProbe.error}</span>
          </div>
        )}

        {!rawProbe.ok && rawProbe.status === "ambiguous" && rawProbe.candidates && (
          <div
            data-testid="v5-dst-overlap-picker"
            className="mt-2 rounded-xl border border-gold/50 bg-gold/10 px-3 py-2.5 space-y-2"
          >
            <div className="flex items-start gap-1.5 text-[11px] text-ink leading-relaxed">
              <AlertTriangle className="w-3.5 h-3.5 text-gold shrink-0 mt-0.5" />
              <span>
                夏令时回拨重叠时刻（{value.solar_date} {value.time_str} 在 {value.timezone} 出现两次），请明确选择对应时刻：
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {rawProbe.candidates.map((cand) => {
                const active = value.dst_preference === cand.preference;
                const label =
                  cand.preference === "earlier"
                    ? `第一次出现（${cand.offsetLabel}${cand.isDst ? " 夏令时" : ""}）`
                    : `第二次出现（${cand.offsetLabel}${cand.isDst ? " 夏令时" : " 标准时"}）`;
                return (
                  <button
                    key={cand.preference}
                    type="button"
                    data-testid={`v5-dst-overlap-${cand.preference}`}
                    onClick={() => onChange({ ...value, dst_preference: cand.preference })}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border text-left transition ${
                      active
                        ? "bg-gold text-btnInk border-gold"
                        : "bg-panel border-line text-ink hover:border-gold"
                    }`}
                  >
                    <div>{label}</div>
                    <div className="text-[10px] opacity-80">UTC {cand.utcIso.slice(0, 16).replace("T", " ")}Z</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {!rawProbe.ok && (rawProbe.status === "invalid_timezone" || rawProbe.status === "invalid_datetime") && (
          <div
            data-testid="v5-tz-invalid-error"
            className="mt-2 rounded-xl border border-[#c83e37]/50 bg-[#c83e37]/10 px-3 py-2 text-[11px] text-[#c83e37] flex items-start gap-2 leading-relaxed"
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{rawProbe.error}</span>
          </div>
        )}

        {resolvedUtc.ok && (
          <div
            data-testid="v5-tz-status-banner"
            className="mt-2 rounded-xl bg-obsidian/80 border border-line/80 px-2.5 py-1.5 text-[11px] text-inkMuted flex flex-wrap items-center justify-between gap-1"
          >
            <span>
              历史时区判定：<strong className="text-ink">{resolvedUtc.offsetLabel}</strong>
              {resolvedUtc.isDst ? "（夏令时 · 仅扣一次夏令时）" : "（标准时）"}
            </span>
            <span className="font-mono text-[10px]">
              UTC {resolvedUtc.utcIso.slice(0, 16).replace("T", " ")}Z
            </span>
          </div>
        )}
      </div>

      {/* True Solar Time Toggle + Real UTC+Longitude+EoT Preview */}
      <div className="rounded-xl bg-obsidian border border-line p-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink">
            <Sun className="w-3.5 h-3.5 text-gold" />
            <span>启用真太阳时修正</span>
          </div>
          <p className="text-[11px] text-inkMuted mt-0.5">
            {value.use_true_solar_time
              ? tstPreview
                ? `已开启：按真 UTC + ${lonDisplay} 换算（相对当地钟表偏移 ${Number(tstPreview.total) >= 0 ? "+" : ""}${tstPreview.total} 分钟；经度平太阳 ${Number(tstPreview.lmtOffset) >= 0 ? "+" : ""}${tstPreview.lmtOffset} 分 + 均时差 ${Number(tstPreview.eot) >= 0 ? "+" : ""}${tstPreview.eot} 分）`
                : `已开启：请先修正上方时区/夏令时异常后换算真太阳时`
              : "已关闭：日柱与时辰按所填当地钟表时刻，节气年月仍按真实 UTC 时刻校准"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChange({ ...value, use_true_solar_time: !value.use_true_solar_time })}
          className={`w-11 h-6 rounded-full transition relative shrink-0 ${
            value.use_true_solar_time ? "bg-gold" : "bg-panelLight border border-line"
          }`}
        >
          <span
            className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
              value.use_true_solar_time ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>
    </div>
  );
};
