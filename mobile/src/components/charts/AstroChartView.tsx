import React, { useState } from "react";
import { TROPICAL_SIGNS, type AstroAspect, type AstroPlanet } from "../../engines/astroEngine";

interface Props {
  data: any;
  onLookup?: (title: string, terms: string[]) => void;
}

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((180 - deg) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy - r * Math.sin(rad) };
}

export const AstroChartView: React.FC<Props> = ({ data, onLookup }) => {
  const [mode, setMode] = useState<"natal" | "transit">("transit");
  const natalPlanets: AstroPlanet[] = data?.natal_planets || [];
  const transitPlanets: AstroPlanet[] = data?.transit_planets || [];
  const natalAspects: AstroAspect[] = data?.natal_aspects || [];
  const transitAspects: AstroAspect[] = data?.transit_aspects || [];
  const ascLon: number = data?.asc_longitude || 0;

  const activeAspects = mode === "transit" ? transitAspects : natalAspects;
  const cx = 160;
  const cy = 160;
  const rOuter = 148;
  const rSign = 124;
  const rPlanet = 96;
  const rInner = 68;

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
            本命盘
          </button>
        </div>
        <span className="text-[11px] text-inkMuted">流日 {data?.transit_date}</span>
      </div>

      {/* SVG Circular Astro Wheel */}
      <div className="p-3 flex flex-col items-center">
        <svg viewBox="0 0 320 320" className="w-full max-w-[310px] h-auto animate-wheel-in">
          <circle cx={cx} cy={cy} r={rOuter} fill="none" stroke="var(--border-line)" strokeWidth="1.5" />
          <circle cx={cx} cy={cy} r={rSign} fill="none" stroke="var(--border-line)" strokeWidth="1.2" />
          <circle cx={cx} cy={cy} r={rInner} fill="none" stroke="var(--border-line)" strokeWidth="1" />

          {/* 12 Zodiac Sign sectors */}
          {TROPICAL_SIGNS.map((sign, i) => {
            const startDeg = i * 30 - ascLon;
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

          {/* Aspect web in center */}
          {activeAspects.slice(0, 10).map((asp, idx) => {
            const p1 = polar(cx, cy, rInner - 2, asp.lon1 - ascLon);
            const p2 = polar(cx, cy, rInner - 2, asp.lon2 - ascLon);
            return (
              <line
                key={`${mode}-${idx}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={asp.color}
                strokeWidth="1.15"
                strokeOpacity="0.7"
                className="animate-draw-line"
              />
            );
          })}

          {/* Natal planets (inner ring) */}
          {natalPlanets.map((pl) => {
            const pos = polar(cx, cy, rPlanet, pl.longitude - ascLon);
            return (
              <g
                key={pl.id}
                className="cursor-pointer"
                onClick={() => onLookup?.(`西洋占星 · ${pl.name}落${pl.sign}`, [pl.name, pl.sign, "西洋占星"])}
              >
                <circle cx={pos.x} cy={pos.y} r="9" fill="var(--bg-card)" stroke="var(--accent)" strokeWidth="1" />
                <text x={pos.x} y={pos.y} fill="var(--text-main)" fontSize="10" fontWeight="bold" textAnchor="middle" dominantBaseline="central">
                  {pl.sym}
                </text>
              </g>
            );
          })}

          {/* Transit planets (outer dot ring when transit mode) */}
          {mode === "transit" &&
            transitPlanets.slice(0, 5).map((tp) => {
              const pos = polar(cx, cy, rSign - 10, tp.longitude - ascLon);
              return (
                <text
                  key={`t-${tp.id}`}
                  x={pos.x}
                  y={pos.y}
                  fill="#2665a8"
                  fontSize="10"
                  fontWeight="bold"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {tp.sym}
                </text>
              );
            })}
        </svg>

        {/* Planet pills */}
        <div className="w-full grid grid-cols-2 gap-1.5 mt-2">
          {natalPlanets.slice(0, 6).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onLookup?.(`西洋占星 · ${p.name}落${p.sign}`, [p.name, p.sign, "西洋占星"])}
              className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-obsidian border border-line text-[11px] hover:border-gold"
            >
              <span className="font-medium text-ink">
                {p.sym} {p.name}
              </span>
              <span className="text-inkMuted">
                {p.sign} {p.degree}° · {p.house}宫
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
