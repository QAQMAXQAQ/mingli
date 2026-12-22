import React, { useState } from "react";

// Standard 4x4 Ziwei palace layout mapped by Earthly Branch
// Top row: 巳(5), 午(6), 未(7), 申(8)
// Middle left: 辰(4), Middle right: 酉(9)
// Lower-mid left: 卯(3), Lower-mid right: 戌(10)
// Bottom row: 寅(2), 丑(1), 子(0), 亥(11)
const GRID_BRANCH_MAP: Array<{ branch: string; row: number; col: number; cx: number; cy: number }> = [
  { branch: "巳", row: 0, col: 0, cx: 0, cy: 0 },
  { branch: "午", row: 0, col: 1, cx: 33, cy: 0 },
  { branch: "未", row: 0, col: 2, cx: 67, cy: 0 },
  { branch: "申", row: 0, col: 3, cx: 100, cy: 0 },
  { branch: "辰", row: 1, col: 0, cx: 0, cy: 33 },
  { branch: "酉", row: 1, col: 3, cx: 100, cy: 33 },
  { branch: "卯", row: 2, col: 0, cx: 0, cy: 67 },
  { branch: "戌", row: 2, col: 3, cx: 100, cy: 67 },
  { branch: "寅", row: 3, col: 0, cx: 0, cy: 100 },
  { branch: "丑", row: 3, col: 1, cx: 33, cy: 100 },
  { branch: "子", row: 3, col: 2, cx: 67, cy: 100 },
  { branch: "亥", row: 3, col: 3, cx: 100, cy: 100 },
];

const MUTAGEN_BADGE: Record<string, string> = {
  "化禄": "bg-[#2e7d47] text-white",
  "化权": "bg-[#c83e37] text-white",
  "化科": "bg-[#2665a8] text-white",
  "化忌": "bg-[#7a3e9d] text-white",
};

interface Props {
  ziwei: any;
  tstInfo: any;
  onLookup?: (title: string, terms: string[]) => void;
}

export const ZiweiChartView: React.FC<Props> = ({ ziwei, tstInfo, onLookup }) => {
  const palaces: any[] = ziwei?.palaces || [];
  const mingPalace = palaces.find((p) => p.name === "命宫") || palaces[0];
  const [selectedIdx, setSelectedIdx] = useState<number>(mingPalace?.index ?? 0);
  const [chartMode, setChartMode] = useState<"sanhe" | "feixing" | "sihua">("sanhe");

  const palaceByBranch = new Map<string, any>();
  palaces.forEach((p) => palaceByBranch.set(p.earthly_branch, p));

  const selectedPalace = palaces.find((p) => p.index === selectedIdx) || mingPalace;
  const oppIdx = (selectedIdx + 6) % 12;
  const tri1Idx = (selectedIdx + 4) % 12;
  const tri2Idx = (selectedIdx + 8) % 12;
  const relatedSet = new Set([selectedIdx, oppIdx, tri1Idx, tri2Idx]);

  const getAnchor = (pIdx: number) => {
    const p = palaces.find((x) => x.index === pIdx);
    const cell = GRID_BRANCH_MAP.find((g) => g.branch === p?.earthly_branch);
    return cell ? { x: cell.cx, y: cell.cy } : { x: 50, y: 50 };
  };

  const pSelf = getAnchor(selectedIdx);
  const pOpp = getAnchor(oppIdx);
  const pTri1 = getAnchor(tri1Idx);
  const pTri2 = getAnchor(tri2Idx);

  const renderPalaceCell = (branch: string) => {
    const p = palaceByBranch.get(branch);
    if (!p) return <div key={branch} className="border border-line bg-panel" />;

    const isSelected = p.index === selectedIdx;
    const isRelated = relatedSet.has(p.index);

    return (
      <button
        key={branch}
        type="button"
        onClick={() => setSelectedIdx(p.index)}
        className={`relative text-left p-1 border flex flex-col justify-between min-h-[104px] transition overflow-hidden ${
          isSelected
            ? "border-gold bg-gold/15 ring-1 ring-gold z-10"
            : isRelated
            ? "border-gold/45 bg-gold/5"
            : "border-line bg-panel"
        }`}
      >
        {/* Top row: Major stars (left) + Minor Ji/Sha stars (right) */}
        <div className="flex justify-between items-start gap-0.5 w-full">
          <div className="flex flex-col leading-tight">
            {(p.major_stars || []).map((s: any, i: number) => (
              <div key={i} className="flex items-center gap-0.5">
                <span className="text-[11px] font-bold text-[#c83e37]">{s.name}</span>
                {s.brightness && <span className="text-[9px] text-inkMuted">{s.brightness}</span>}
                {s.mutagen && (
                  <span className={`text-[8px] px-0.5 rounded font-medium ${MUTAGEN_BADGE[s.mutagen] || "bg-gold text-btnInk"}`}>
                    {s.mutagen.replace("化", "")}
                  </span>
                )}
              </div>
            ))}
            {(p.major_stars || []).length === 0 && (
              <span className="text-[10px] text-inkMuted/60">空宫</span>
            )}
          </div>

          <div className="flex flex-col items-end leading-tight">
            {(p.minor_stars || []).slice(0, 4).map((s: any, i: number) => (
              <div key={i} className="flex items-center gap-0.5">
                <span
                  className={`text-[9px] ${
                    s.category === "liu_sha"
                      ? "text-[#7a3e9d] font-medium"
                      : s.category === "liu_ji"
                      ? "text-[#2665a8]"
                      : "text-inkMuted"
                  }`}
                >
                  {s.name}
                </span>
                {s.mutagen && (
                  <span className={`text-[8px] px-0.5 rounded ${MUTAGEN_BADGE[s.mutagen] || ""}`}>
                    {s.mutagen.replace("化", "")}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Middle small adjective / changsheng */}
        <div className="flex flex-wrap gap-x-1 text-[8px] text-inkMuted/75 my-0.5 leading-none">
          {(p.adjective_stars || []).slice(0, 2).map((n: string, i: number) => (
            <span key={i}>{n}</span>
          ))}
          {p.changsheng12 && <span>{p.changsheng12}</span>}
        </div>

        {/* Bottom bar: GanZhi + Palace name + Body badge + Decadal range */}
        <div className="flex items-end justify-between w-full pt-0.5 border-t border-line/60">
          <span className="text-[9px] text-inkMuted font-mono">
            {p.heavenly_stem}{p.earthly_branch}
          </span>
          <div className="flex items-center gap-0.5">
            {p.is_body_palace && (
              <span className="text-[8px] px-1 rounded bg-[#c83e37] text-white font-bold">身</span>
            )}
            <span className={`text-[10px] font-semibold ${isSelected ? "text-gold" : "text-ink"}`}>
              {p.name}
            </span>
          </div>
          <span className="text-[8px] text-inkMuted">
            {p.decadal?.range ? `${p.decadal.range[0]}-${p.decadal.range[1]}` : ""}
          </span>
        </div>
      </button>
    );
  };

  return (
    <div className="rounded-2xl bg-panel border border-line overflow-hidden shadow-sm">
      {/* Top Mode Switcher (吉真风格) */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-line bg-panelLight/60">
        <div className="flex gap-1">
          {[
            { id: "sanhe", label: "三合盘" },
            { id: "feixing", label: "飞星盘" },
            { id: "sihua", label: "四化盘" },
          ].map((m) => (
            <button
              key={m.id}
              onClick={() => setChartMode(m.id as any)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                chartMode === m.id ? "bg-gold text-btnInk" : "text-inkMuted"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-inkMuted">点击任意宫位看三方四正</span>
      </div>

      {/* Full-screen 4x4 Ziwei Grid */}
      <div className="grid grid-cols-4 relative select-none">
        {/* Row 0: 巳 午 未 申 */}
        {renderPalaceCell("巳")}
        {renderPalaceCell("午")}
        {renderPalaceCell("未")}
        {renderPalaceCell("申")}

        {/* Row 1 Left: 辰 */}
        {renderPalaceCell("辰")}

        {/* Center 2x2 Merged Middle Palace with SanFangSiZheng SVG lines */}
        <div className="col-span-2 row-span-2 relative border border-line bg-obsidian/80 p-2.5 flex flex-col justify-between overflow-hidden">
          {/* SVG SanFangSiZheng Lines */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none opacity-45"
          >
            {/* Opposite line (本宫 - 对宫) */}
            <line x1={pSelf.x} y1={pSelf.y} x2={pOpp.x} y2={pOpp.y} stroke="#b85a3a" strokeWidth="1.2" />
            {/* Trine dashed triangle */}
            <line x1={pSelf.x} y1={pSelf.y} x2={pTri1.x} y2={pTri1.y} stroke="#d4b483" strokeWidth="0.9" strokeDasharray="3,2" />
            <line x1={pSelf.x} y1={pSelf.y} x2={pTri2.x} y2={pTri2.y} stroke="#d4b483" strokeWidth="0.9" strokeDasharray="3,2" />
            <line x1={pTri1.x} y1={pTri1.y} x2={pTri2.x} y2={pTri2.y} stroke="#d4b483" strokeWidth="0.7" strokeDasharray="2,2" />
          </svg>

          <div className="relative z-10 text-center space-y-1">
            <div className="text-xs font-bold text-gold">
              {ziwei?.five_elements_class} · {ziwei?.gender}命
            </div>
            <div className="text-[10px] text-inkMuted">
              命主 {ziwei?.soul_star} · 身主 {ziwei?.body_star}
            </div>
            <div className="text-[10px] text-ink font-mono">
              {tstInfo?.true_solar_date} {tstInfo?.true_solar_time?.slice(0, 5)}
            </div>
            <div className="text-[10px] text-inkMuted">{ziwei?.lunar_date}</div>
          </div>

          <div className="relative z-10 rounded-lg bg-panel/90 border border-line p-1.5 text-[10px] space-y-0.5">
            <div className="font-semibold text-gold text-center">
              当前焦点：{selectedPalace?.name}（{selectedPalace?.heavenly_stem}{selectedPalace?.earthly_branch}）
            </div>
            <div className="text-inkMuted text-center">
              {chartMode === "sihua"
                ? `生年四化：${(ziwei?.birth_mutagens || []).map((m: any) => `${m.star}${m.mutagen.replace("化", "")}`).join(" ")}`
                : `大限：${selectedPalace?.decadal?.range ? `${selectedPalace.decadal.range[0]}–${selectedPalace.decadal.range[1]}岁` : "—"}`}
            </div>
            {onLookup && selectedPalace && (
              <button
                type="button"
                onClick={() => {
                  const stars = (selectedPalace.major_stars || []).map((s: any) => s.name);
                  onLookup(`紫微 · ${selectedPalace.name}解析`, [selectedPalace.name, ...stars, "四化"]);
                }}
                className="w-full mt-1 py-0.5 rounded bg-gold/15 text-gold text-[10px] font-medium"
              >
                查看本宫离线出处
              </button>
            )}
          </div>
        </div>

        {/* Row 1 Right: 酉 */}
        {renderPalaceCell("酉")}

        {/* Row 2 Left: 卯, Right: 戌 */}
        {renderPalaceCell("卯")}
        {renderPalaceCell("戌")}

        {/* Row 3: 寅 丑 子 亥 */}
        {renderPalaceCell("寅")}
        {renderPalaceCell("丑")}
        {renderPalaceCell("子")}
        {renderPalaceCell("亥")}
      </div>

      {/* Bottom Decadal Quick Bar */}
      <div className="px-3 py-2 border-t border-line flex gap-1.5 overflow-x-auto bg-panelLight/40">
        {palaces
          .filter((p) => p.decadal?.range)
          .sort((a, b) => a.decadal.range[0] - b.decadal.range[0])
          .slice(0, 8)
          .map((p) => (
            <button
              key={p.index}
              onClick={() => setSelectedIdx(p.index)}
              className={`px-2 py-1 rounded-lg text-[10px] shrink-0 border ${
                selectedIdx === p.index
                  ? "border-gold bg-gold text-btnInk font-medium"
                  : "border-line bg-obsidian text-inkMuted"
              }`}
            >
              {p.decadal.range[0]}-{p.decadal.range[1]}岁 {p.name}
            </button>
          ))}
      </div>
    </div>
  );
};
