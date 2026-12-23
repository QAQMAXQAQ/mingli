import React, { useState } from "react";

interface Props {
  chart: any;
  onLookup?: (title: string, terms: string[]) => void;
}

const PLANET_ZH: Record<string, string> = {
  sun: "日", moon: "月", mars: "火", mercury: "水",
  jupiter: "木", venus: "金", saturn: "土", rahu: "罗", ketu: "计",
};

const SIGNS_SHORT = ["羊", "牛", "双", "蟹", "狮", "处", "秤", "蝎", "射", "摩", "瓶", "鱼"];

function signIndexFromLabel(label: string): number {
  const keys = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
  const idx = keys.findIndex((k) => (label || "").includes(k));
  return idx >= 0 ? idx : 0;
}

export const VedicChartView: React.FC<Props> = ({ chart, onLookup }) => {
  const [style, setStyle] = useState<"north" | "south">("north");
  const lagnaIdx = signIndexFromLabel(chart?.lagna_ascendant?.sign || "");
  const planetsObj = chart?.planets || {};

  // Group planets by 1..12 house (for North Indian) and by 0..11 sign (for South Indian)
  const housePlanets: Record<number, string[]> = {};
  const signPlanets: Record<number, string[]> = {};
  for (let i = 1; i <= 12; i++) housePlanets[i] = [];
  for (let i = 0; i < 12; i++) signPlanets[i] = [];

  housePlanets[1].push("升");
  signPlanets[lagnaIdx].push("升");

  Object.entries(planetsObj).forEach(([key, val]: [string, any]) => {
    const sIdx = signIndexFromLabel(val?.sign || "");
    const hNum = ((sIdx - lagnaIdx + 12) % 12) + 1;
    const tag = PLANET_ZH[key] || key.slice(0, 2);
    housePlanets[hNum].push(tag);
    signPlanets[sIdx].push(tag);
  });

  // North Indian diamond house centers (in 300x300 viewBox)
  const northPos: Record<number, { x: number; y: number }> = {
    1: { x: 150, y: 72 }, 2: { x: 75, y: 34 }, 3: { x: 32, y: 75 },
    4: { x: 75, y: 150 }, 5: { x: 32, y: 225 }, 6: { x: 75, y: 266 },
    7: { x: 150, y: 228 }, 8: { x: 225, y: 266 }, 9: { x: 268, y: 225 },
    10: { x: 225, y: 150 }, 11: { x: 268, y: 75 }, 12: { x: 225, y: 34 },
  };

  // South Indian 4x4 outer cells mapped to sign index 0..11 (Pisces=11 top-left, Aries=0 col1...)
  const southGrid: Array<number | null> = [
    11, 0, 1, 2,
    10, null, null, 3,
    9, null, null, 4,
    8, 7, 6, 5,
  ];

  const dashas: Array<{ lord: string; start_year: number; end_year: number }> = chart?.vimshottari_dasha || [];

  return (
    <div className="rounded-2xl bg-panel border border-line overflow-hidden shadow-sm">
      <div className="flex items-center justify-between px-3 py-2 border-b border-line bg-panelLight/60">
        <div className="flex gap-1.5">
          <button
            onClick={() => setStyle("north")}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium ${style === "north" ? "bg-gold text-btnInk" : "text-inkMuted"}`}
          >
            北印度菱形盘
          </button>
          <button
            onClick={() => setStyle("south")}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium ${style === "south" ? "bg-gold text-btnInk" : "text-inkMuted"}`}
          >
            南印度方形盘
          </button>
        </div>
        <span className="text-[11px] text-inkMuted">Lahiri {chart?.ayanamsa_lahiri_deg}°</span>
      </div>

      <div className="p-3 flex flex-col items-center">
        {style === "north" ? (
          <svg viewBox="0 0 300 300" className="w-full max-w-[290px] h-auto">
            <rect x="4" y="4" width="292" height="292" fill="var(--bg-base)" stroke="var(--accent)" strokeWidth="1.8" />
            <line x1="4" y1="4" x2="296" y2="296" stroke="var(--border-line)" strokeWidth="1.2" />
            <line x1="296" y1="4" x2="4" y2="296" stroke="var(--border-line)" strokeWidth="1.2" />
            <polygon points="150,4 296,150 150,296 4,150" fill="none" stroke="var(--accent)" strokeWidth="1.4" />
            {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => {
              const pos = northPos[h];
              const sIdx = (lagnaIdx + h - 1) % 12;
              return (
                <g
                  key={h}
                  className="cursor-pointer"
                  onClick={() => onLookup?.(`吠陀第 ${h} 宫`, ["vedic", "Lagna", "Nakshatra", "Dasha"])}
                >
                  <text x={pos.x} y={pos.y - 10} fill="var(--text-muted)" fontSize="9" textAnchor="middle">
                    {h}宫·{SIGNS_SHORT[sIdx]}
                  </text>
                  <text x={pos.x} y={pos.y + 8} fill="var(--accent)" fontSize="11.5" fontWeight="bold" textAnchor="middle">
                    {housePlanets[h].join(" ") || "·"}
                  </text>
                </g>
              );
            })}
          </svg>
        ) : (
          <div className="grid grid-cols-4 w-full max-w-[300px] border border-gold/60">
            {southGrid.map((sIdx, cellIdx) => {
              if (sIdx === null) {
                if (cellIdx === 5) {
                  return (
                    <div key="center" className="col-span-2 row-span-2 border border-line bg-obsidian flex flex-col items-center justify-center p-2 text-center">
                      <div className="text-xs font-bold text-gold">Jyotish D1</div>
                      <div className="text-[10px] text-inkMuted mt-1">
                        月宿 {chart?.planets?.moon?.nakshatra}
                      </div>
                    </div>
                  );
                }
                return null;
              }
              return (
                <button
                  key={sIdx}
                  type="button"
                  onClick={() => onLookup?.(`吠陀 · ${SIGNS_SHORT[sIdx]}宫`, ["vedic", "Lagna", "Dasha"])}
                  className="border border-line bg-panel p-1.5 min-h-[68px] flex flex-col justify-between text-left"
                >
                  <span className="text-[9px] text-inkMuted">{SIGNS_SHORT[sIdx]}</span>
                  <span className="text-xs font-bold text-gold text-center">{signPlanets[sIdx].join(" ") || "·"}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Vimshottari Dasha timeline */}
        {dashas.length > 0 && (
          <div className="w-full mt-3 pt-2 border-t border-line">
            <div className="text-[11px] text-inkMuted mb-1.5">Vimshottari 大运时间轴</div>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {dashas.slice(0, 7).map((ds, i) => (
                <div key={i} className="px-2.5 py-1.5 rounded-xl bg-obsidian border border-line shrink-0 text-center">
                  <div className="text-[11px] font-semibold text-gold">{ds.lord.split(" ")[0]}</div>
                  <div className="text-[9px] text-inkMuted">{ds.start_year}-{ds.end_year}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
