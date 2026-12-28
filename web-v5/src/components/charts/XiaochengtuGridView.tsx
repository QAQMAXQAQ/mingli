import React, { useState } from "react";
import type { XiaochengtuPalace } from "../../engines/chinese/xiaochengtuEngine";

interface Props {
  data: any;
  onLookup?: (title: string, terms: string[]) => void;
}

const HEPI_BADGE: Record<string, string> = {
  阖: "bg-[#2665a8]/15 text-[#2665a8] border-[#2665a8]/40",
  辟: "bg-[#2e7d47]/15 text-[#2e7d47] border-[#2e7d47]/40",
  往: "bg-[#c83e37]/15 text-[#c83e37] border-[#c83e37]/40",
  来: "bg-gold/15 text-gold border-gold/40",
};

export const XiaochengtuGridView: React.FC<Props> = ({ data, onLookup }) => {
  const palaces: XiaochengtuPalace[] = Array.isArray(data?.palaces) ? data.palaces : [];
  const [selectedLuoshu, setSelectedLuoshu] = useState<number>(5);

  const active = palaces.find((p) => p.luoshu === selectedLuoshu) || palaces[4] || palaces[0];
  if (!palaces.length) return null;

  // 选中任意宫位时，联动高亮同属「四正 / 四隅 / 中宫」与同四象宫位
  const isLinked = (p: XiaochengtuPalace) =>
    active && p.luoshu !== active.luoshu && (p.role === active.role || p.hepi === active.hepi);

  return (
    <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-bold text-gold">周易小成图 · 洛书九宫触摸联动</span>
        <span className="text-[11px] text-inkMuted">
          {data?.ben_gua?.name} → {data?.bian_gua?.name}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
        {(["阖", "辟", "往", "来"] as const).map((k) => (
          <div key={k} className={`rounded-xl border px-2 py-1 font-semibold ${HEPI_BADGE[k]}`}>
            {k} · {data?.hepi_counts?.[k] ?? 0}宫
          </div>
        ))}
      </div>

      {/* 标准洛书九宫 3x3 网格（4巽 9离 2坤 / 3震 5中 7兑 / 8艮 1坎 6乾） */}
      <div className="grid grid-cols-3 gap-1.5">
        {palaces.map((p) => {
          const isSel = active?.luoshu === p.luoshu;
          const linked = isLinked(p);
          return (
            <button
              key={p.luoshu}
              type="button"
              onClick={() => setSelectedLuoshu(p.luoshu)}
              className={`rounded-xl p-2.5 text-left border transition-all btn-press ${
                isSel
                  ? "bg-gold/15 border-gold ring-1 ring-gold/40"
                  : linked
                  ? "bg-obsidian border-gold/45"
                  : "bg-obsidian border-line hover:border-gold/40"
              }`}
            >
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-inkMuted">{p.luoshu} {p.palace_name}</span>
                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${HEPI_BADGE[p.hepi]}`}>
                  {p.hepi}
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline justify-between">
                <span className="text-base font-bold text-gold">
                  {p.heaven_trigram}{p.heaven_symbol}
                </span>
                <span className="text-[10px] text-inkMuted">地:{p.earth_trigram}</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[9px] text-inkMuted">
                <span>{p.role}</span>
                {p.is_moving_focus && <span className="text-[#c83e37] font-semibold">动焦</span>}
              </div>
            </button>
          );
        })}
      </div>

      {/* 选中宫位联动详情 + 一键双层出处 */}
      {active && (
        <div className="rounded-xl bg-obsidian border border-gold/35 p-3 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-gold">
              洛书{active.luoshu} {active.palace_name}（{active.direction} · {active.role}）
            </span>
            <button
              type="button"
              onClick={() =>
                onLookup?.(
                  `小成图 · ${active.palace_name}天盘${active.heaven_trigram}（${active.hepi}）`,
                  [active.hepi, active.heaven_trigram, active.role, "小成图"]
                )
              }
              className="px-2.5 py-1 rounded-lg bg-gold/15 border border-gold/40 text-gold text-[11px] font-semibold btn-press"
            >
              查双层出处
            </button>
          </div>
          <div className="text-ink">
            地盘 <strong>{active.earth_trigram}{active.earth_symbol}</strong> · 天盘 <strong>{active.heaven_trigram}{active.heaven_symbol}</strong> · 四象 <strong>【{active.hepi}】</strong>
          </div>
          <div className="text-[11px] text-inkMuted">
            {active.source_label} ｜ {active.wx_relation}
          </div>
        </div>
      )}
    </div>
  );
};
