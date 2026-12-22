import React, { useState } from "react";

const WX_CLASS: Record<string, string> = {
  "甲": "wx-wood", "乙": "wx-wood", "寅": "wx-wood", "卯": "wx-wood",
  "丙": "wx-fire", "丁": "wx-fire", "巳": "wx-fire", "午": "wx-fire",
  "戊": "wx-earth", "己": "wx-earth", "辰": "wx-earth", "戌": "wx-earth", "丑": "wx-earth", "未": "wx-earth",
  "庚": "wx-metal", "辛": "wx-metal", "申": "wx-metal", "酉": "wx-metal",
  "壬": "wx-water", "癸": "wx-water", "子": "wx-water", "亥": "wx-water",
};

function wxColor(char: string): string {
  return WX_CLASS[char] || "text-ink";
}

interface PillarData {
  gan_zhi: string;
  gan?: string;
  zhi?: string;
  na_yin?: string;
  shi_shen_gan?: string;
  hide_gan?: string[];
  di_shi?: string;
  xun_kong?: string;
}

interface DaYunItem {
  start_year: number;
  end_year: number;
  start_age: number;
  gan_zhi: string;
  liu_nian?: Array<{ year: number; age: number; gan_zhi: string }>;
}

interface Props {
  tstInfo: any;
  bazi: any;
  onLookup?: (title: string, terms: string[]) => void;
}

export const BaziChartView: React.FC<Props> = ({ tstInfo, bazi, onLookup }) => {
  const [subTab, setSubTab] = useState<"detail" | "info">("detail");
  const daYunList: DaYunItem[] = bazi?.da_yun || [];
  const [selectedDyIdx, setSelectedDyIdx] = useState<number>(daYunList.length > 1 ? 1 : 0);
  const selectedDy = daYunList[selectedDyIdx];
  const [selectedLnIdx, setSelectedLnIdx] = useState<number>(0);
  const selectedLn = selectedDy?.liu_nian?.[selectedLnIdx];

  const pillars: Record<string, PillarData> = bazi?.pillars || {};
  const cols: Array<{ title: string; gan: string; zhi: string; shishen: string; hide: string[]; dishi: string; kong: string; nayin: string; highlight?: boolean }> = [
    { key: "year", title: "年柱" },
    { key: "month", title: "月柱" },
    { key: "day", title: "日柱" },
    { key: "hour", title: "时柱" },
  ].map(({ key, title }) => {
    const p = pillars[key] || { gan_zhi: "--" };
    return {
      title,
      gan: p.gan || p.gan_zhi?.[0] || "-",
      zhi: p.zhi || p.gan_zhi?.[1] || "-",
      shishen: p.shi_shen_gan || "-",
      hide: p.hide_gan || [],
      dishi: p.di_shi || "-",
      kong: p.xun_kong || "-",
      nayin: p.na_yin || "-",
    };
  });

  if (selectedDy && selectedDy.gan_zhi && selectedDy.gan_zhi !== "童限") {
    cols.push({
      title: "大运",
      gan: selectedDy.gan_zhi[0] || "-",
      zhi: selectedDy.gan_zhi[1] || "-",
      shishen: `${selectedDy.start_age}岁`,
      hide: [],
      dishi: "-",
      kong: "-",
      nayin: `${selectedDy.start_year}`,
      highlight: true,
    });
  }
  if (selectedLn && selectedLn.gan_zhi) {
    cols.push({
      title: "流年",
      gan: selectedLn.gan_zhi[0] || "-",
      zhi: selectedLn.gan_zhi[1] || "-",
      shishen: `${selectedLn.age}岁`,
      hide: [],
      dishi: "-",
      kong: "-",
      nayin: `${selectedLn.year}`,
      highlight: true,
    });
  }

  // Count five elements across 8 characters
  const allChars = cols.slice(0, 4).flatMap((c) => [c.gan, c.zhi]);
  const wxCounts = [
    { name: "木", cls: "bg-[#2e7d47]", count: allChars.filter((c) => WX_CLASS[c] === "wx-wood").length },
    { name: "火", cls: "bg-[#c83e37]", count: allChars.filter((c) => WX_CLASS[c] === "wx-fire").length },
    { name: "土", cls: "bg-[#a67532]", count: allChars.filter((c) => WX_CLASS[c] === "wx-earth").length },
    { name: "金", cls: "bg-[#c9921a]", count: allChars.filter((c) => WX_CLASS[c] === "wx-metal").length },
    { name: "水", cls: "bg-[#2665a8]", count: allChars.filter((c) => WX_CLASS[c] === "wx-water").length },
  ];

  return (
    <div className="rounded-2xl bg-panel border border-line overflow-hidden shadow-sm">
      {/* Top Tabs (问真风格) */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-line bg-panelLight/60">
        <div className="flex gap-1.5">
          <button
            onClick={() => setSubTab("detail")}
            className={`px-3 py-1 rounded-lg text-xs font-medium ${
              subTab === "detail" ? "bg-gold text-btnInk" : "text-inkMuted"
            }`}
          >
            专业细盘
          </button>
          <button
            onClick={() => setSubTab("info")}
            className={`px-3 py-1 rounded-lg text-xs font-medium ${
              subTab === "info" ? "bg-gold text-btnInk" : "text-inkMuted"
            }`}
          >
            基本信息 · 五行
          </button>
        </div>
        <span className="text-[11px] text-inkMuted">
          真太阳时 {tstInfo?.true_solar_time?.slice(0, 5)}
        </span>
      </div>

      {subTab === "detail" ? (
        <div>
          {/* Multi-column aligned Bazi Grid */}
          <div className="overflow-x-auto">
            <table className="w-full text-center border-collapse text-xs">
              <thead>
                <tr className="border-b border-line bg-panelLight/40 text-inkMuted text-[11px]">
                  <th className="py-2 px-1.5 font-normal w-12 text-left">项目</th>
                  {cols.map((c) => (
                    <th key={c.title} className={`py-2 px-1 font-medium ${c.highlight ? "text-gold" : "text-ink"}`}>
                      {c.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                <tr>
                  <td className="py-1.5 px-1.5 text-[11px] text-inkMuted text-left">主星</td>
                  {cols.map((c) => (
                    <td key={c.title} className="py-1.5 px-1 text-[11px] text-inkMuted">{c.shishen}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-1.5 text-[11px] text-inkMuted text-left">天干</td>
                  {cols.map((c) => (
                    <td key={c.title} className={`py-2 px-1 text-2xl font-bold ${wxColor(c.gan)}`}>{c.gan}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 px-1.5 text-[11px] text-inkMuted text-left">地支</td>
                  {cols.map((c) => (
                    <td key={c.title} className={`py-2 px-1 text-2xl font-bold ${wxColor(c.zhi)}`}>{c.zhi}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-1.5 px-1.5 text-[11px] text-inkMuted text-left">藏干</td>
                  {cols.map((c) => (
                    <td key={c.title} className="py-1.5 px-1 text-[11px] leading-tight">
                      {c.hide.length > 0 ? (
                        <div className="flex flex-col items-center">
                          {c.hide.map((h, i) => (
                            <span key={i} className={`font-medium ${wxColor(h)}`}>{h}</span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-inkMuted">-</span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-1.5 px-1.5 text-[11px] text-inkMuted text-left">星运</td>
                  {cols.map((c) => (
                    <td key={c.title} className="py-1.5 px-1 text-[11px] text-ink">{c.dishi}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-1.5 px-1.5 text-[11px] text-inkMuted text-left">空亡</td>
                  {cols.map((c) => (
                    <td key={c.title} className="py-1.5 px-1 text-[11px] text-inkMuted">{c.kong}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-1.5 px-1.5 text-[11px] text-inkMuted text-left">纳音</td>
                  {cols.map((c) => (
                    <td key={c.title} className="py-1.5 px-1 text-[10px] text-inkMuted">{c.nayin}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          {/* 刑冲合害 pills (clickable for offline citation lookup) */}
          {Array.isArray(bazi?.relations) && bazi.relations.length > 0 && (
            <div className="px-3 py-2 border-t border-line flex flex-wrap items-center gap-1.5 bg-panelLight/30">
              <span className="text-[11px] text-inkMuted">刑冲合害（点查出处）：</span>
              {bazi.relations.map((rel: string, i: number) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => onLookup?.(`八字关系 · ${rel}`, [rel, "刑冲合害"])}
                  className={`px-2 py-0.5 rounded-full text-[11px] border ${
                    rel.includes("冲") || rel.includes("害")
                      ? "border-[#c83e37]/40 text-[#c83e37] bg-[#c83e37]/10"
                      : "border-[#2e7d47]/40 text-[#2e7d47] bg-[#2e7d47]/10"
                  }`}
                >
                  {rel}
                </button>
              ))}
            </div>
          )}

          {/* Bottom Linked Timeline: 大运 -> 流年 */}
          {daYunList.length > 0 && (
            <div className="p-3 border-t border-line space-y-2">
              <div className="text-[11px] text-inkMuted">大运联动（点击切换右侧大运列）</div>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {daYunList.map((dy, idx) => (
                  <button
                    key={idx}
                    onClick={() => { setSelectedDyIdx(idx); setSelectedLnIdx(0); }}
                    className={`px-2.5 py-1.5 rounded-xl text-center shrink-0 border transition ${
                      selectedDyIdx === idx
                        ? "border-gold bg-gold/15 text-gold"
                        : "border-line bg-obsidian text-inkMuted"
                    }`}
                  >
                    <div className="text-[10px] opacity-80">{dy.start_year}</div>
                    <div className="text-xs font-bold text-ink">{dy.gan_zhi}</div>
                    <div className="text-[10px]">{dy.start_age}岁</div>
                  </button>
                ))}
              </div>

              {selectedDy?.liu_nian && selectedDy.liu_nian.length > 0 && (
                <div className="flex gap-1.5 overflow-x-auto pt-1">
                  {selectedDy.liu_nian.map((ln, idx) => (
                    <button
                      key={ln.year}
                      onClick={() => setSelectedLnIdx(idx)}
                      className={`px-2 py-1 rounded-lg text-center shrink-0 border text-[11px] ${
                        selectedLnIdx === idx
                          ? "border-gold bg-gold text-btnInk font-medium"
                          : "border-line bg-obsidian text-inkMuted"
                      }`}
                    >
                      <div>{ln.year}</div>
                      <div>{ln.gan_zhi}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="p-4 space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-obsidian p-2.5 border border-line">
              <div className="text-inkMuted text-[11px]">真太阳时</div>
              <div className="font-medium text-ink mt-0.5">{tstInfo?.true_solar_date} {tstInfo?.true_solar_time}</div>
            </div>
            <div className="rounded-xl bg-obsidian p-2.5 border border-line">
              <div className="text-inkMuted text-[11px]">农历 / 生肖</div>
              <div className="font-medium text-ink mt-0.5">{bazi?.lunar_date} · {bazi?.zodiac}</div>
            </div>
            <div className="rounded-xl bg-obsidian p-2.5 border border-line">
              <div className="text-inkMuted text-[11px]">胎元 / 命宫 / 身宫</div>
              <div className="font-medium text-ink mt-0.5">{bazi?.tai_yuan} / {bazi?.ming_gong} / {bazi?.shen_gong}</div>
            </div>
            <div className="rounded-xl bg-obsidian p-2.5 border border-line">
              <div className="text-inkMuted text-[11px]">经度偏差</div>
              <div className="font-medium text-ink mt-0.5">{tstInfo?.longitude}°E（偏移 {tstInfo?.total_offset_minutes} 分钟）</div>
            </div>
          </div>

          <div className="space-y-1.5 pt-1">
            <div className="text-[11px] text-inkMuted">四柱五行分布（共 8 字）</div>
            {wxCounts.map((w) => (
              <div key={w.name} className="flex items-center gap-2">
                <span className="w-5 text-ink font-medium">{w.name}</span>
                <div className="flex-1 h-2.5 rounded-full bg-obsidian overflow-hidden">
                  <div className={`h-full ${w.cls} rounded-full`} style={{ width: `${(w.count / 8) * 100}%` }} />
                </div>
                <span className="w-6 text-right text-inkMuted">{w.count}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
