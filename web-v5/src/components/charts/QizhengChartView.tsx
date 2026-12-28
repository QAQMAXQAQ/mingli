import React, { useState } from "react";
import { BRANCHES, MANSIONS_28 } from "../../engines/qizhengEngine";

interface Props {
  data: any;
  onLookup?: (title: string, terms: string[]) => void;
}

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((90 - deg) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy - r * Math.sin(rad) };
}

export const QizhengChartView: React.FC<Props> = ({ data, onLookup }) => {
  const bodies: any[] = data?.eleven_bodies || [];
  const [selectedBodyName, setSelectedBodyName] = useState<string>(bodies[0]?.name || "");
  const [selectedMansion, setSelectedMansion] = useState<string>(data?.ming_mansion || "");
  const cx = 165;
  const cy = 165;

  const activeBody = bodies.find((b) => b.name === selectedBodyName) || null;
  const activeMansionName = activeBody?.mansion || selectedMansion;
  const samePalaceBodies = activeBody
    ? bodies.filter((b) => b.palace === activeBody.palace && b.name !== activeBody.name)
    : [];

  return (
    <div className="rounded-2xl bg-panel border border-line overflow-hidden shadow-sm">
      <div className="px-3.5 py-2.5 border-b border-line bg-panelLight/60 flex items-center justify-between text-xs">
        <span className="font-semibold text-gold">七政四余同心圆星盘 · 果老星宗</span>
        <span className="text-[11px] text-inkMuted">
          命宫 {data?.ming_branch} · {data?.ming_mansion}
        </span>
      </div>

      <div className="p-3 flex flex-col items-center">
        <svg viewBox="0 0 330 330" className="w-full max-w-[310px] h-auto animate-wheel-in">
          {/* Concentric rings: 28 Mansions / 12 Branches / 11 Bodies */}
          <circle cx={cx} cy={cy} r={154} fill="none" stroke="var(--border-line)" strokeWidth="1.5" />
          <circle cx={cx} cy={cy} r={130} fill="none" stroke="var(--border-line)" strokeWidth="1.2" />
          <circle cx={cx} cy={cy} r={102} fill="none" stroke="var(--border-line)" strokeWidth="1" />
          <circle cx={cx} cy={cy} r={54} fill="var(--bg-base)" stroke="var(--accent)" strokeWidth="1" />

          {/* 28 Mansions outer ring (interactive touch linkage) */}
          {MANSIONS_28.map((m, i) => {
            const deg = i * (360 / 28);
            const mid = deg + 360 / 56;
            const p1 = polar(cx, cy, 154, deg);
            const p2 = polar(cx, cy, 130, deg);
            const lp = polar(cx, cy, 142, mid);
            const isHighlighted = activeMansionName && m.startsWith(activeMansionName[0]);
            return (
              <g
                key={m}
                className="cursor-pointer"
                onClick={() => {
                  setSelectedMansion(m);
                  setSelectedBodyName("");
                }}
              >
                <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={isHighlighted ? "var(--accent)" : "var(--border-line)"} strokeWidth={isHighlighted ? "1.3" : "0.6"} />
                <text
                  x={lp.x}
                  y={lp.y}
                  fill={isHighlighted ? "var(--accent)" : "var(--text-muted)"}
                  fontSize={isHighlighted ? "9.5" : "8"}
                  fontWeight={isHighlighted ? "bold" : "normal"}
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {m[0]}
                </text>
              </g>
            );
          })}

          {/* 12 Earthly Branches middle ring */}
          {BRANCHES.map((b, i) => {
            const deg = i * 30;
            const mid = deg + 15;
            const p1 = polar(cx, cy, 130, deg);
            const p2 = polar(cx, cy, 54, deg);
            const lp = polar(cx, cy, 116, mid);
            const isActivePalace = activeBody?.palace && String(activeBody.palace).includes(b);
            return (
              <g key={b}>
                <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={isActivePalace ? "var(--accent)" : "var(--border-line)"} strokeWidth={isActivePalace ? "1.4" : "0.8"} />
                <text x={lp.x} y={lp.y} fill="var(--accent)" fontSize={isActivePalace ? "12" : "11"} fontWeight="bold" textAnchor="middle" dominantBaseline="central">
                  {b}
                </text>
              </g>
            );
          })}

          {/* 11 Bodies */}
          {bodies.map((b, idx) => {
            const r = idx < 7 ? 84 : 68;
            const pos = polar(cx, cy, r, b.longitude);
            const isSelected = activeBody?.name === b.name;
            return (
              <g
                key={b.name}
                className="cursor-pointer"
                onClick={() => {
                  setSelectedBodyName(b.name);
                  setSelectedMansion(b.mansion || "");
                }}
              >
                {isSelected && (
                  <line x1={cx} y1={cy} x2={pos.x} y2={pos.y} stroke={b.color} strokeWidth="1.2" strokeDasharray="3 2" opacity="0.7" />
                )}
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={isSelected ? "10.5" : "8.5"}
                  fill="var(--bg-card)"
                  stroke={b.color}
                  strokeWidth={isSelected ? "2" : "1.2"}
                />
                <text x={pos.x} y={pos.y} fill={b.color} fontSize="9.5" fontWeight="bold" textAnchor="middle" dominantBaseline="central">
                  {b.short}
                </text>
              </g>
            );
          })}

          {/* Center label */}
          <text x={cx} y={cy - 8} fill="var(--accent)" fontSize="12" fontWeight="bold" textAnchor="middle">
            果老星宗
          </text>
          <text x={cx} y={cy + 10} fill="var(--text-muted)" fontSize="9.5" textAnchor="middle">
            命度 {data?.ming_mansion}
          </text>
        </svg>

        {/* V4 星宿联动详情条 */}
        {(activeBody || selectedMansion) && (
          <div className="w-full mt-2 rounded-xl bg-obsidian border border-gold/35 px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              {activeBody ? (
                <>
                  <div className="font-semibold text-gold truncate">
                    {activeBody.name} · 躔{activeBody.mansion} · 落{activeBody.palace}
                  </div>
                  <div className="text-[11px] text-inkMuted truncate">
                    {samePalaceBodies.length > 0
                      ? `同宫会照：${samePalaceBodies.map((x) => x.name).join("、")}`
                      : "单星独守本宫，宜参恩用仇难与命度主"}
                  </div>
                </>
              ) : (
                <div className="font-semibold text-gold truncate">当前选中星宿：{selectedMansion}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                activeBody
                  ? onLookup?.(`七政四余 · ${activeBody.name}入${activeBody.mansion}`, [activeBody.name, activeBody.mansion, "七政四余", "果老星宗"])
                  : onLookup?.(`七政四余 · ${selectedMansion}`, [selectedMansion, "七政四余", "果老星宗"])
              }
              className="shrink-0 px-2.5 py-1.5 rounded-lg bg-gold/15 border border-gold/40 text-gold text-[11px] font-semibold btn-press"
            >
              查双层出处
            </button>
          </div>
        )}

        <div className="w-full grid grid-cols-2 gap-1.5 mt-2">
          {bodies.slice(0, 8).map((b) => (
            <button
              key={b.name}
              type="button"
              onClick={() => {
                setSelectedBodyName(b.name);
                setSelectedMansion(b.mansion || "");
                onLookup?.(`七政四余 · ${b.name}入${b.mansion}`, [b.name, b.mansion, "果老星宗"]);
              }}
              className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-obsidian border text-[11px] transition-colors ${
                activeBody?.name === b.name ? "border-gold ring-1 ring-gold/30" : "border-line hover:border-gold"
              }`}
            >
              <span className="font-semibold" style={{ color: b.color }}>{b.name}</span>
              <span className="text-inkMuted">{b.palace} · {b.mansion}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
