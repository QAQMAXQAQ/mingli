import React, { useState } from "react";

interface Props {
  data: any;
  onLookup?: (title: string, terms: string[]) => void;
}

// Traditional LuoShu 3x3 grid order: 巽4 离9 坤2 / 震3 中5 兑7 / 艮8 坎1 乾6
const LUOSHU_KEYS = ["巽四宫", "离九宫", "坤二宫", "震三宫", "中五宫", "兑七宫", "艮八宫", "坎一宫", "乾六宫"];

export const QimenGridView: React.FC<Props> = ({ data, onLookup }) => {
  const [selected, setSelected] = useState<string>("");
  const palaces: Array<{ palace: string; shen: string; xing: string; men: string }> = data?.palaces || [];

  const findPalace = (prefix: string) => palaces.find((p) => p.palace.startsWith(prefix));

  return (
    <div className="rounded-2xl bg-panel border border-line overflow-hidden shadow-sm">
      <div className="px-3 py-2 border-b border-line bg-panelLight/60 flex items-center justify-between text-xs">
        <span className="font-semibold text-gold">奇门九宫 · {data?.dun || "时家奇门"}</span>
        <span className="text-[11px] text-inkMuted">{data?.jieqi} · {data?.sizhu}</span>
      </div>
      <div className="grid grid-cols-3">
        {LUOSHU_KEYS.map((key) => {
          if (key === "中五宫") {
            return (
              <div key={key} className="border border-line bg-obsidian/70 p-2 flex flex-col items-center justify-center min-h-[92px] text-center">
                <div className="text-xs font-bold text-gold">中五宫</div>
                <div className="text-[10px] text-inkMuted mt-1">{data?.dun}</div>
                <div className="text-[10px] text-inkMuted">{data?.purpose || "综合"}</div>
              </div>
            );
          }
          const p = findPalace(key);
          const isSel = selected === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setSelected(key);
                if (p) onLookup?.(`奇门 · ${key}`, [p.men, p.xing, p.shen, key]);
              }}
              className={`border p-2 min-h-[92px] flex flex-col justify-between text-left transition ${
                isSel ? "border-gold bg-gold/15" : "border-line bg-panel"
              }`}
            >
              <div className="flex justify-between text-[10px]">
                <span className="text-[#2665a8] font-medium">{p?.shen || "-"}</span>
                <span className="text-inkMuted">{key}</span>
              </div>
              <div className="text-center text-sm font-bold text-[#c83e37]">{p?.xing || "-"}</div>
              <div className="text-center text-xs font-semibold text-[#2e7d47]">{p?.men || "-"}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
