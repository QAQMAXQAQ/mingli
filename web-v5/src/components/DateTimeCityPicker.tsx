import React, { useMemo, useState } from "react";
import { Clock, MapPin, Search, Sun } from "lucide-react";
import { CHINA_CITIES, type CityItem } from "../data/cities";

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

  const updateDate = (ny: number, nm: number, nd: number) => {
    const clampedDay = Math.min(nd, new Date(ny, nm, 0).getDate());
    onChange({ ...value, solar_date: `${ny}-${pad(nm)}-${pad(clampedDay)}` });
  };

  const updateTime = (nh: number, nmin: number) => {
    onChange({ ...value, time_str: `${pad(nh)}:${pad(nmin)}` });
  };

  const filteredCities = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    if (!q) return CHINA_CITIES.slice(0, 24);
    return CHINA_CITIES.filter(
      (c) => c.city.toLowerCase().includes(q) || c.province.toLowerCase().includes(q)
    ).slice(0, 30);
  }, [cityQuery]);

  const selectCity = (c: CityItem) => {
    onChange({
      ...value,
      city: c.city,
      latitude: c.lat,
      longitude: c.lon,
      timezone: c.tz,
    });
    setCityQuery("");
    setShowCityList(false);
  };

  // Approximate longitude offset from 120°E
  const lonOffsetMin = ((value.longitude - 120.0) * 4).toFixed(1);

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
              onChange({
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
            value={y}
            onChange={(e) => updateDate(Number(e.target.value), m, d)}
            className="col-span-2 rounded-xl bg-obsidian border border-line px-2 py-2.5 text-xs text-ink outline-none focus:border-gold"
          >
            {YEARS.map((yr) => (
              <option key={yr} value={yr}>{yr}年</option>
            ))}
          </select>
          <select
            value={m}
            onChange={(e) => updateDate(y, Number(e.target.value), d)}
            className="rounded-xl bg-obsidian border border-line px-1.5 py-2.5 text-xs text-ink outline-none focus:border-gold"
          >
            {MONTHS.map((mo) => (
              <option key={mo} value={mo}>{mo}月</option>
            ))}
          </select>
          <select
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
              value={hh}
              onChange={(e) => updateTime(Number(e.target.value), mm)}
              className="w-1/2 rounded-xl bg-obsidian border border-line px-1 py-2.5 text-xs text-ink outline-none focus:border-gold"
            >
              {HOURS.map((hr) => (
                <option key={hr} value={hr}>{pad(hr)}时</option>
              ))}
            </select>
            <select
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
              onClick={() => onChange({ ...value, time_str: sc.time })}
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
            {value.city} · {value.longitude.toFixed(2)}°E
          </span>
        </div>

        <div className="relative">
          <div className="flex items-center rounded-xl bg-obsidian border border-line px-2.5">
            <Search className="w-3.5 h-3.5 text-inkMuted mr-1.5 shrink-0" />
            <input
              value={cityQuery}
              onFocus={() => setShowCityList(true)}
              onChange={(e) => {
                setCityQuery(e.target.value);
                setShowCityList(true);
              }}
              placeholder={`当前：${value.city}（输入城市或省份名搜索，如：成都/苏州/新疆）`}
              className="w-full bg-transparent py-2 text-xs text-ink outline-none"
            />
          </div>

          {showCityList && (
            <div className="mt-1.5 max-h-44 overflow-y-auto rounded-xl bg-panel border border-line p-1.5 grid grid-cols-3 gap-1 shadow-lg">
              {filteredCities.map((c) => (
                <button
                  key={`${c.province}-${c.city}`}
                  type="button"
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
                  未找到匹配城市，可在下方直接修改经度
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* True Solar Time Toggle + Custom Longitude */}
      <div className="rounded-xl bg-obsidian border border-line p-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink">
            <Sun className="w-3.5 h-3.5 text-gold" />
            <span>启用真太阳时修正</span>
          </div>
          <p className="text-[11px] text-inkMuted mt-0.5">
            {value.use_true_solar_time
              ? `已开启：按 ${value.longitude.toFixed(2)}°E 换算（经度偏移约 ${Number(lonOffsetMin) >= 0 ? "+" : ""}${lonOffsetMin} 分钟 + 均时差）`
              : "已关闭：直接使用输入的北京时间钟面时刻排盘"}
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
