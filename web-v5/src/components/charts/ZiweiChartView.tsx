import React, { useMemo, useState } from "react";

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

// Standard 10 Heavenly Stem Flying-Star SiHua table [禄, 权, 科, 忌]
const STEM_SIHUA: Record<string, [string, string, string, string]> = {
  "甲": ["廉贞", "破军", "武曲", "太阳"],
  "乙": ["天机", "天梁", "紫微", "太阴"],
  "丙": ["天同", "天机", "文昌", "廉贞"],
  "丁": ["太阴", "天同", "天机", "巨门"],
  "戊": ["贪狼", "太阴", "右弼", "天机"],
  "己": ["武曲", "贪狼", "天梁", "文曲"],
  "庚": ["太阳", "武曲", "太阴", "天同"],
  "辛": ["巨门", "太阳", "文曲", "文昌"],
  "壬": ["天梁", "紫微", "左辅", "武曲"],
  "癸": ["破军", "巨门", "太阴", "贪狼"],
};

const PALACE_NAMES_SHORT = ["命", "兄", "夫", "子", "财", "疾", "迁", "友", "官", "田", "福", "父"];

const MUTAGEN_BADGE: Record<string, string> = {
  "化禄": "bg-[#2e7d47] text-white",
  "化权": "bg-[#c83e37] text-white",
  "化科": "bg-[#2665a8] text-white",
  "化忌": "bg-[#7a3e9d] text-white",
};

const FLY_OUTLINE: Record<string, string> = {
  "飞禄": "border-[#2e7d47] text-[#2e7d47] bg-[#2e7d47]/10",
  "飞权": "border-[#c83e37] text-[#c83e37] bg-[#c83e37]/10",
  "飞科": "border-[#2665a8] text-[#2665a8] bg-[#2665a8]/10",
  "飞忌": "border-[#7a3e9d] text-[#7a3e9d] bg-[#7a3e9d]/10",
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
  const [horizon, setHorizon] = useState<"natal" | "decadal" | "yearly" | "daily">("decadal");

  const palaceByBranch = new Map<string, any>();
  palaces.forEach((p) => palaceByBranch.set(p.earthly_branch, p));

  const selectedPalace = palaces.find((p) => p.index === selectedIdx) || mingPalace;
  const oppIdx = (selectedIdx + 6) % 12;
  const tri1Idx = (selectedIdx + 4) % 12;
  const tri2Idx = (selectedIdx + 8) % 12;
  const relatedSet = new Set([selectedIdx, oppIdx, tri1Idx, tri2Idx]);

  // Real Flying-Star SiHua targets from selected palace's heavenly stem
  const flyingTargets = useMemo(() => {
    const map = new Map<number, string[]>();
    if (!selectedPalace?.heavenly_stem) return map;
    const targets = STEM_SIHUA[selectedPalace.heavenly_stem];
    if (!targets) return map;
    const labels = ["飞禄", "飞权", "飞科", "飞忌"];
    palaces.forEach((p) => {
      const starNames = new Set([
        ...(p.major_stars || []).map((s: any) => s.name),
        ...(p.minor_stars || []).map((s: any) => s.name),
      ]);
      const hits: string[] = [];
      targets.forEach((star, i) => {
        if (starNames.has(star)) hits.push(labels[i]);
      });
      if (hits.length > 0) map.set(p.index, hits);
    });
    return map;
  }, [palaces, selectedPalace]);

  // Overlay palace badge (大命 / 流命 / 日命) based on selected palace as active horizon origin
  const getOverlayLabel = (pIdx: number): string => {
    if (horizon === "natal") return "";
    const offset = (selectedIdx - pIdx + 12) % 12;
    const prefix = horizon === "decadal" ? "大" : horizon === "yearly" ? "流" : "日";
    return `${prefix}${PALACE_NAMES_SHORT[offset]}`;
  };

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
    const flyTags = chartMode === "feixing" ? flyingTargets.get(p.index) || [] : [];
    const overlayName = getOverlayLabel(p.index);

    return (
      <button
        key={branch}
        type="button"
        onClick={() => setSelectedIdx(p.index)}
        className={`relative text-left p-1 border flex flex-col justify-between min-h-[106px] transition overflow-hidden ${
          isSelected
            ? "border-gold bg-gold/15 ring-1 ring-gold z-10"
            : flyTags.length > 0
            ? "border-[#b85a3a]/60 bg-[#b85a3a]/5"
            : isRelated
            ? "border-gold/45 bg-gold/5"
            : "border-line bg-panel"
        }`}
      >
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
            {(p.major_stars || []).length === 0 && <span className="text-[10px] text-inkMuted/60">空宫</span>}
          </div>

          <div className="flex flex-col items-end leading-tight">
            {(p.minor_stars || []).slice(0, 4).map((s: any, i: number) => (
              <div key={i} className="flex items-center gap-0.5">
                <span className={`text-[9px] ${s.category === "liu_sha" ? "text-[#7a3e9d] font-medium" : s.category === "liu_ji" ? "text-[#2665a8]" : "text-inkMuted"}`}>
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

        {/* Flying-star outline badges (空心描边) or adjective stars */}
        <div className="flex flex-wrap gap-0.5 my-0.5 leading-none">
          {flyTags.length > 0
            ? flyTags.map((ft) => (
                <span key={`${selectedIdx}-${ft}`} className={`text-[8px] px-1 py-0.5 rounded border font-semibold animate-pop-in ${FLY_OUTLINE[ft]}`}>
                  {ft}
                </span>
              ))
            : (p.adjective_stars || []).slice(0, 2).map((n: string, i: number) => (
                <span key={i} className="text-[8px] text-inkMuted/70">{n}</span>
              ))}
        </div>

        {/* Bottom bar: GanZhi + Palace name + 身 + Overlay badge + Decadal */}
        <div className="flex items-end justify-between w-full pt-0.5 border-t border-line/60 gap-0.5">
          <span className="text-[8.5px] text-inkMuted font-mono">{p.heavenly_stem}{p.earthly_branch}</span>
          <div className="flex items-center gap-0.5">
            {p.is_body_palace && <span className="text-[8px] px-0.5 rounded bg-[#c83e37] text-white font-bold">身</span>}
            <span className={`text-[9.5px] font-semibold ${isSelected ? "text-gold" : "text-ink"}`}>{p.name}</span>
            {overlayName && (
              <span className="text-[8px] px-0.5 rounded bg-[#2665a8]/15 text-[#2665a8] font-medium">
                {overlayName}
              </span>
            )}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="rounded-2xl bg-panel border border-line overflow-hidden shadow-sm">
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
              className={`px-2.5 py-1 rounded-lg text-xs font-medium ${chartMode === m.id ? "bg-gold text-btnInk" : "text-inkMuted"}`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <span className="text-[10px] text-inkMuted">
          {chartMode === "feixing" ? `宫干${selectedPalace?.heavenly_stem}飞化已标出` : "点宫看三方四正"}
        </span>
      </div>

      <div className="grid grid-cols-4 relative select-none">
        {renderPalaceCell("巳")}
        {renderPalaceCell("午")}
        {renderPalaceCell("未")}
        {renderPalaceCell("申")}
        {renderPalaceCell("辰")}

        <div className="col-span-2 row-span-2 relative border border-line bg-obsidian/80 p-2 flex flex-col justify-between overflow-hidden">
          <svg
            key={`lines-${selectedIdx}-${chartMode}`}
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none opacity-65"
          >
            <line x1={pSelf.x} y1={pSelf.y} x2={pOpp.x} y2={pOpp.y} stroke="#b85a3a" strokeWidth="1.35" className="animate-draw-line" />
            <line x1={pSelf.x} y1={pSelf.y} x2={pTri1.x} y2={pTri1.y} stroke="#d4b483" strokeWidth="1" strokeDasharray="3,2" className="animate-draw-line" />
            <line x1={pSelf.x} y1={pSelf.y} x2={pTri2.x} y2={pTri2.y} stroke="#d4b483" strokeWidth="1" strokeDasharray="3,2" className="animate-draw-line" />
            <line x1={pTri1.x} y1={pTri1.y} x2={pTri2.x} y2={pTri2.y} stroke="#d4b483" strokeWidth="0.75" strokeDasharray="2,2" className="animate-draw-line" />
          </svg>

          <div className="relative z-10 text-center space-y-0.5">
            <div className="text-xs font-bold text-gold">{ziwei?.five_elements_class} · {ziwei?.gender}命</div>
            <div className="text-[10px] text-inkMuted">命主 {ziwei?.soul_star} · 身主 {ziwei?.body_star}</div>
            <div className="text-[10px] text-ink font-mono">{tstInfo?.true_solar_date} {tstInfo?.true_solar_time?.slice(0, 5)}</div>
          </div>

          {/* 叠宫层切换：本命 / 大限 / 流年 / 流日 */}
          <div className="relative z-10 flex justify-center gap-1">
            {[
              { id: "natal", label: "本命" },
              { id: "decadal", label: "大限" },
              { id: "yearly", label: "流年" },
              { id: "daily", label: "流日" },
            ].map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => setHorizon(h.id as any)}
                className={`px-1.5 py-0.5 rounded text-[9px] border ${
                  horizon === h.id ? "bg-gold text-btnInk border-gold font-medium" : "bg-panel border-line text-inkMuted"
                }`}
              >
                {h.label}
              </button>
            ))}
          </div>

          <div className="relative z-10 rounded-lg bg-panel/95 border border-line p-1.5 text-[10px] space-y-0.5">
            <div className="font-semibold text-gold text-center">
              {selectedPalace?.name}（{selectedPalace?.heavenly_stem}{selectedPalace?.earthly_branch}）
              {selectedPalace?.decadal?.range ? ` ${selectedPalace.decadal.range[0]}-${selectedPalace.decadal.range[1]}岁` : ""}
            </div>
            {onLookup && selectedPalace && (
              <button
                type="button"
                onClick={() => {
                  const stars = (selectedPalace.major_stars || []).map((s: any) => s.name);
                  onLookup(`紫微 · ${selectedPalace.name}原典解析`, [selectedPalace.name, ...stars, "四化"]);
                }}
                className="w-full py-0.5 rounded bg-gold/15 text-gold text-[10px] font-medium"
              >
                查看本宫古籍出处
              </button>
            )}
          </div>
        </div>

        {renderPalaceCell("酉")}
        {renderPalaceCell("卯")}
        {renderPalaceCell("戌")}
        {renderPalaceCell("寅")}
        {renderPalaceCell("丑")}
        {renderPalaceCell("子")}
        {renderPalaceCell("亥")}
      </div>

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
                selectedIdx === p.index ? "border-gold bg-gold text-btnInk font-medium" : "border-line bg-obsidian text-inkMuted"
              }`}
            >
              {p.decadal.range[0]}-{p.decadal.range[1]}岁 {p.name}
            </button>
          ))}
      </div>
    </div>
  );
};
