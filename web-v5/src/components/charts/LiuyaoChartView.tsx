import React from "react";

interface Props {
  data: any;
  onLookup?: (title: string, terms: string[]) => void;
}

export const LiuyaoChartView: React.FC<Props> = ({ data, onLookup }) => {
  const rows: Array<{ pos: number; value: number; symbol: string; liushen: string }> = data?.yao_rows || [];

  return (
    <div className="rounded-2xl bg-panel border border-line overflow-hidden shadow-sm">
      <div className="px-3 py-2 border-b border-line bg-panelLight/60 flex items-center justify-between text-xs">
        <button
          type="button"
          onClick={() => onLookup?.(`六爻 · ${data?.original_hexagram}`, [data?.original_hexagram || "", data?.changed_hexagram || "", "六爻"])}
          className="font-semibold text-gold hover:underline text-left"
        >
          {data?.original_hexagram} → {data?.changed_hexagram}（点查出处）
        </button>
        <span className="text-[11px] text-inkMuted">日空：{data?.xunkong || "-"}</span>
      </div>
      <div className="px-3 py-1.5 text-[11px] text-inkMuted border-b border-line">
        干支：{data?.sizhu} · 占类：{data?.intent || "通用"}
      </div>
      <div className="divide-y divide-line text-xs">
        {[...rows].reverse().map((r, idx) => {
          const isMoving = r.value === 6 || r.value === 9;
          return (
            <div
              key={r.pos}
              style={{ "--stagger-i": rows.length - 1 - idx } as React.CSSProperties}
              className={`flex items-center justify-between px-4 py-2 animate-stagger-item ${isMoving ? "animate-moving-line" : ""}`}
            >
              <span className="w-12 text-inkMuted">第 {r.pos} 爻</span>
              <span className="w-12 font-medium text-[#2665a8]">{r.liushen}</span>
              <span className={`font-mono text-sm font-bold ${isMoving ? "text-[#c83e37]" : "text-ink"}`}>
                {r.symbol}
              </span>
              <span className="w-14 text-right text-[11px] text-inkMuted">
                {r.value === 9 ? "老阳动" : r.value === 6 ? "老阴动" : r.value === 7 ? "少阳" : "少阴"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
