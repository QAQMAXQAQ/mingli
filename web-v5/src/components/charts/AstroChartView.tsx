import React, { useMemo, useState } from "react";
import {
  calculateWesternAstroOffline,
  TROPICAL_SIGNS,
  type AstroAspect,
  type AstroHouse,
  type AstroPlanet,
} from "../../engines/astroEngine";

interface Props {
  data: any;
  transitDate?: string;
  onLookup?: (title: string, terms: string[]) => void;
}

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((180 - deg) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy - r * Math.sin(rad) };
}

const ELEMENT_COLORS: Record<string, string> = {
  火: "bg-[#c83e37]",
  土: "bg-[#a67532]",
  风: "bg-[#c9921a]",
  水: "bg-[#2665a8]",
};

export const AstroChartView: React.FC<Props> = ({ data, transitDate, onLookup }) => {
  const [mode, setMode] = useState<"transit" | "natal">("transit");
  const [detailTab, setDetailTab] = useState<"planets" | "aspects" | "houses">("planets");
  const [rotationOffset, setRotationOffset] = useState<number>(0);
  const [selectedPlanetId, setSelectedPlanetId] = useState<string>("");

  // Recompute outer transit ring & aspects live when user changes DailyTransitBar date
  const liveData = useMemo(() => {
    if (
      transitDate &&
      transitDate !== data?.transit_date &&
      data?.birth?.solar_date &&
      data?.birth?.time_str
    ) {
      return calculateWesternAstroOffline({
        solar_date: data.birth.solar_date,
        time_str: data.birth.time_str,
        longitude: data.birth.longitude ?? 120,
        transit_date: transitDate,
      }).contextJson;
    }
    return data;
  }, [data, transitDate]);

  const natalPlanets: AstroPlanet[] = liveData?.natal_planets || [];
  const transitPlanets: AstroPlanet[] = liveData?.transit_planets || [];
  const natalAspects: AstroAspect[] = liveData?.natal_aspects || [];
  const transitAspects: AstroAspect[] = liveData?.transit_aspects || [];
  const ascLon: number = liveData?.asc_longitude || 0;

  // Backward compatible fallback if old history record lacks natal_houses or modalities
  const natalHouses: AstroHouse[] = useMemo(() => {
    if (Array.isArray(data?.natal_houses) && data.natal_houses.length === 12) {
      return data.natal_houses;
    }
    return Array.from({ length: 12 }, (_, idx) => {
      const cuspLon = (((ascLon + idx * 30) % 360) + 360) % 360;
      const sign = TROPICAL_SIGNS[Math.floor(cuspLon / 30) % 12];
      const planets = natalPlanets
        .filter((p) => p.house === idx + 1 && p.id !== "asc" && p.id !== "mc")
        .map((p) => `${p.sym}${p.name}`);
      return {
        house: idx + 1,
        sign: sign.name,
        signSym: sign.sym,
        ruler: sign.ruler,
        theme: `第 ${idx + 1} 宫`,
        planets,
      };
    });
  }, [data?.natal_houses, ascLon, natalPlanets]);

  const elementCounts: Array<{ element: string; count: number }> = useMemo(() => {
    if (Array.isArray(data?.elements) && data.elements.length === 4) return data.elements;
    return ["火", "土", "风", "水"].map((el) => ({
      element: el,
      count: natalPlanets.slice(0, 10).filter((p) => p.element === el).length,
    }));
  }, [data?.elements, natalPlanets]);

  const modalityCounts: Array<{ modality: string; count: number }> = useMemo(() => {
    if (Array.isArray(data?.modalities) && data.modalities.length === 3) return data.modalities;
    return ["开创", "固定", "变动"].map((mod) => ({
      modality: mod,
      count: natalPlanets.slice(0, 10).filter((p) => p.modality === mod).length,
    }));
  }, [data?.modalities, natalPlanets]);

  const activeAspects = mode === "transit" ? transitAspects : natalAspects;
  const cx = 160;
  const cy = 160;
  const rOuter = 148;
  const rSign = 124;
  const rPlanet = 94;
  const rInner = 66;

  const sun = natalPlanets[0];
  const moon = natalPlanets[1];
  const asc = natalPlanets.find((p) => p.id === "asc");
  const mc = natalPlanets.find((p) => p.id === "mc");

  return (
    <div className="rounded-2xl bg-panel border border-line overflow-hidden shadow-sm">
      <div className="flex items-center justify-between px-3 py-2 border-b border-line bg-panelLight/60">
        <div className="flex gap-1.5">
          <button
            onClick={() => setMode("transit")}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium btn-press ${mode === "transit" ? "bg-gold text-btnInk shadow-sm" : "text-inkMuted"}`}
          >
            行运流日双轮盘
          </button>
          <button
            onClick={() => setMode("natal")}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium btn-press ${mode === "natal" ? "bg-gold text-btnInk shadow-sm" : "text-inkMuted"}`}
          >
            本命详盘
          </button>
        </div>
        <span className="text-[11px] text-inkMuted">流日 {liveData?.transit_date || transitDate}</span>
      </div>

      {/* Big Three + MC Summary Banner */}
      {sun && moon && (
        <div className="grid grid-cols-4 gap-1.5 px-3 pt-3 text-center">
          {[
            { label: "太阳星座", p: sun },
            { label: "月亮星座", p: moon },
            { label: "上升星座", p: asc },
            { label: "中天星座", p: mc },
          ].map((item) => (
            <div key={item.label} className="rounded-xl bg-obsidian border border-line px-1.5 py-2">
              <div className="text-[10px] text-inkMuted">{item.label}</div>
              <div className="text-xs font-bold text-gold mt-0.5 truncate">
                {item.p ? `${item.p.signSym} ${item.p.sign}` : "-"}
              </div>
              <div className="text-[10px] text-inkMuted">
                {item.p ? `${item.p.degree}° · ${item.p.house}宫` : ""}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SVG Circular Astro Wheel + V4 旋转控制与相位高亮联动 */}
      <div className="p-3 flex flex-col items-center">
        <div className="w-full flex items-center justify-between gap-2 mb-2 px-1">
          <span className="text-[11px] text-inkMuted">星盘旋转：{rotationOffset}°</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setRotationOffset((d) => (d - 30 + 360) % 360)}
              className="px-2 py-0.5 rounded-lg bg-obsidian border border-line text-[11px] text-inkMuted hover:text-gold"
            >
              -30°
            </button>
            <button
              type="button"
              onClick={() => setRotationOffset(0)}
              className="px-2 py-0.5 rounded-lg bg-obsidian border border-line text-[11px] text-gold"
            >
              回上升
            </button>
            <button
              type="button"
              onClick={() => setRotationOffset((d) => (d + 30) % 360)}
              className="px-2 py-0.5 rounded-lg bg-obsidian border border-line text-[11px] text-inkMuted hover:text-gold"
            >
              +30°
            </button>
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={360}
          step={5}
          value={rotationOffset}
          onChange={(e) => setRotationOffset(Number(e.target.value))}
          aria-label="旋转西占星盘角度"
          className="w-full max-w-[300px] accent-gold mb-2"
        />

        <svg viewBox="0 0 320 320" className="w-full max-w-[300px] h-auto animate-wheel-in">
          <circle cx={cx} cy={cy} r={rOuter} fill="none" stroke="var(--border-line)" strokeWidth="1.5" />
          <circle cx={cx} cy={cy} r={rSign} fill="none" stroke="var(--border-line)" strokeWidth="1.2" />
          <circle cx={cx} cy={cy} r={rInner} fill="none" stroke="var(--border-line)" strokeWidth="1" />

          {/* 12 Zodiac Sign sectors */}
          {TROPICAL_SIGNS.map((sign, i) => {
            const startDeg = i * 30 - ascLon + rotationOffset;
            const midDeg = startDeg + 15;
            const p1 = polar(cx, cy, rOuter, startDeg);
            const p2 = polar(cx, cy, rInner, startDeg);
            const labelPos = polar(cx, cy, (rOuter + rSign) / 2, midDeg);
            return (
              <g key={sign.name}>
                <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="var(--border-line)" strokeWidth="0.8" />
                <text
                  x={labelPos.x}
                  y={labelPos.y}
                  fill={sign.color}
                  fontSize="12"
                  fontWeight="bold"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {sign.sym}
                </text>
              </g>
            );
          })}

          {/* Aspect web in center (interactive planet-aspect linkage) */}
          {activeAspects.slice(0, 14).map((asp, idx) => {
            const p1 = polar(cx, cy, rInner - 2, asp.lon1 - ascLon + rotationOffset);
            const p2 = polar(cx, cy, rInner - 2, asp.lon2 - ascLon + rotationOffset);
            const selectedPl = natalPlanets.find((p) => p.id === selectedPlanetId);
            const linked =
              !selectedPl ||
              asp.p1.includes(selectedPl.name) ||
              asp.p2.includes(selectedPl.name);
            return (
              <line
                key={`${mode}-${idx}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={asp.color}
                strokeWidth={selectedPl && linked ? "2.1" : "1.1"}
                strokeOpacity={linked ? "0.85" : "0.18"}
                className="cursor-pointer animate-draw-line"
                onClick={() =>
                  onLookup?.(`西洋占星相位 · ${asp.p1}${asp.type}${asp.p2}`, [asp.type, asp.p1, asp.p2, "西洋占星"])
                }
              />
            );
          })}

          {/* Natal planets (inner ring) */}
          {natalPlanets.map((pl) => {
            const pos = polar(cx, cy, rPlanet, pl.longitude - ascLon + rotationOffset);
            const isSel = selectedPlanetId === pl.id;
            return (
              <g
                key={pl.id}
                className="cursor-pointer"
                onClick={() => {
                  setSelectedPlanetId((prev) => (prev === pl.id ? "" : pl.id));
                  onLookup?.(`西洋占星 · ${pl.name}落${pl.sign}`, [pl.name, pl.sign, "西洋占星"]);
                }}
              >
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={isSel ? "10.5" : "8.5"}
                  fill="var(--bg-card)"
                  stroke="var(--accent)"
                  strokeWidth={isSel ? "2" : "1"}
                />
                <text x={pos.x} y={pos.y} fill="var(--text-main)" fontSize="9.5" fontWeight="bold" textAnchor="middle" dominantBaseline="central">
                  {pl.sym}
                </text>
              </g>
            );
          })}

          {/* Transit planets (outer dot ring when transit mode) */}
          {mode === "transit" &&
            transitPlanets.slice(0, 7).map((tp) => {
              const pos = polar(cx, cy, rSign - 10, tp.longitude - ascLon);
              return (
                <text
                  key={`t-${tp.id}`}
                  x={pos.x}
                  y={pos.y}
                  fill="#2665a8"
                  fontSize="9.5"
                  fontWeight="bold"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {tp.sym}
                </text>
              );
            })}
        </svg>

        {/* 3 Detailed Data Tabs */}
        <div className="w-full grid grid-cols-3 gap-1.5 mt-3">
          {([
            { id: "planets", label: `全星体 (${natalPlanets.length})` },
            { id: "aspects", label: `${mode === "transit" ? "行运" : "本命"}相位 (${activeAspects.length})` },
            { id: "houses", label: "12宫与元素" },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setDetailTab(t.id)}
              className={`py-1.5 rounded-xl text-[11px] font-medium border btn-press ${
                detailTab === t.id
                  ? "bg-gold/15 border-gold text-gold"
                  : "bg-obsidian border-line text-inkMuted"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Complete Planets Table */}
        {detailTab === "planets" && (
          <div className="w-full grid grid-cols-2 gap-1.5 mt-2.5">
            {natalPlanets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onLookup?.(`西洋占星 · ${p.name}落${p.sign}`, [p.name, p.sign, `${p.house}宫`, "西洋占星"])}
                className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-obsidian border border-line text-[11px] hover:border-gold text-left"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-ink flex items-center gap-1">
                    <span>{p.sym}</span>
                    <span>{p.name}</span>
                    {p.dignity && p.dignity !== "平" && (
                      <span
                        className={`text-[9px] px-1 rounded ${
                          p.dignity === "入庙" || p.dignity === "耀升"
                            ? "bg-[#2e7d47]/15 text-[#2e7d47]"
                            : "bg-[#c83e37]/15 text-[#c83e37]"
                        }`}
                      >
                        {p.dignity}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-inkMuted">{p.element}象 · {p.modality || "本命"}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-gold font-medium">{p.sign} {p.degree}°</div>
                  <div className="text-[10px] text-inkMuted">第 {p.house} 宫</div>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Tab 2: Detailed Aspects List */}
        {detailTab === "aspects" && (
          <div className="w-full space-y-1.5 mt-2.5 max-h-64 overflow-y-auto">
            {activeAspects.length === 0 ? (
              <div className="text-center py-6 text-xs text-inkMuted">当前无显著主要相位</div>
            ) : (
              activeAspects.map((asp, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onLookup?.(`占星相位 · ${asp.p1}${asp.type}${asp.p2}`, [asp.p1, asp.p2, asp.type, "相位"])}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-obsidian border border-line hover:border-gold text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: asp.color }} />
                    <span className="font-semibold text-ink">
                      {mode === "transit" ? `行运${asp.p1}` : asp.p1}
                      <span className="mx-1 text-gold">{asp.type}</span>
                      {mode === "transit" ? `本命${asp.p2}` : asp.p2}
                    </span>
                  </div>
                  <div className="text-[10px] text-inkMuted shrink-0">
                    {asp.nature || `${asp.angle}°`} · 容许 {asp.orb}°
                  </div>
                </button>
              ))
            )}
          </div>
        )}

        {/* Tab 3: 4 Elements + 3 Modalities + 12 Houses */}
        {detailTab === "houses" && (
          <div className="w-full space-y-3 mt-2.5">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-obsidian border border-line p-2.5 space-y-1.5">
                <div className="text-[10px] font-semibold text-gold">四元素能量分布</div>
                {elementCounts.map((e) => (
                  <div key={e.element} className="flex items-center gap-1.5 text-[10px]">
                    <span className="w-4 text-ink">{e.element}</span>
                    <div className="flex-1 h-2 rounded-full bg-panel overflow-hidden">
                      <div
                        className={`h-full rounded-full ${ELEMENT_COLORS[e.element] || "bg-gold"}`}
                        style={{ width: `${Math.min(100, (e.count / 10) * 100)}%` }}
                      />
                    </div>
                    <span className="w-4 text-right text-inkMuted">{e.count}</span>
                  </div>
                ))}
              </div>
              <div className="rounded-xl bg-obsidian border border-line p-2.5 space-y-1.5">
                <div className="text-[10px] font-semibold text-gold">三模式能量分布</div>
                {modalityCounts.map((m) => (
                  <div key={m.modality} className="flex items-center gap-1.5 text-[10px]">
                    <span className="w-6 text-ink">{m.modality}</span>
                    <div className="flex-1 h-2 rounded-full bg-panel overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gold"
                        style={{ width: `${Math.min(100, (m.count / 10) * 100)}%` }}
                      />
                    </div>
                    <span className="w-4 text-right text-inkMuted">{m.count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto">
              {natalHouses.map((h) => (
                <div key={h.house} className="rounded-xl bg-obsidian border border-line px-2.5 py-2 text-[11px] space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-gold">第 {h.house} 宫 · {h.signSym}{h.sign}</span>
                    <span className="text-[10px] text-inkMuted">主星：{h.ruler}</span>
                  </div>
                  <div className="text-[10px] text-inkMuted truncate">{h.theme}</div>
                  {h.planets.length > 0 && (
                    <div className="text-[10px] text-ink font-medium pt-0.5">落星：{h.planets.join(" ")}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
