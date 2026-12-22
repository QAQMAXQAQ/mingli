import React, { useMemo, useState } from "react";
import { Solar } from "lunar-javascript";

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

function getShenShaForPillar(dayGan: string, dayZhi: string, zhi: string): string[] {
  const tags: string[] = [];
  const tianYi: Record<string, string[]> = {
    "甲": ["丑", "未"], "戊": ["丑", "未"], "庚": ["丑", "未"],
    "乙": ["子", "申"], "己": ["子", "申"],
    "丙": ["亥", "酉"], "丁": ["亥", "酉"],
    "壬": ["卯", "巳"], "癸": ["卯", "巳"], "辛": ["午", "寅"],
  };
  const wenChang: Record<string, string> = {
    "甲": "巳", "乙": "午", "丙": "申", "丁": "酉", "戊": "申",
    "己": "酉", "庚": "亥", "辛": "子", "壬": "寅", "癸": "卯",
  };
  const yiMa: Record<string, string> = {
    "申": "寅", "子": "寅", "辰": "寅", "寅": "申", "午": "申", "戌": "申",
    "亥": "巳", "卯": "巳", "未": "巳", "巳": "亥", "酉": "亥", "丑": "亥",
  };
  const taoHua: Record<string, string> = {
    "申": "酉", "子": "酉", "辰": "酉", "寅": "卯", "午": "卯", "戌": "卯",
    "亥": "子", "卯": "子", "未": "子", "巳": "午", "酉": "午", "丑": "午",
  };
  if (tianYi[dayGan]?.includes(zhi)) tags.push("天乙贵人");
  if (wenChang[dayGan] === zhi) tags.push("文昌");
  if (yiMa[dayZhi] === zhi) tags.push("驿马");
  if (taoHua[dayZhi] === zhi) tags.push("桃花");
  return tags;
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

  const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth() + 1);
  const [selectedDay, setSelectedDay] = useState<number>(() => new Date().getDate());

  // Compute 12 流月 and 当月 流日 deterministically via lunar-javascript
  const activeYear = selectedLn?.year || new Date().getFullYear();
  const liuYueList = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const m = i + 1;
      const ec = Solar.fromYmd(activeYear, m, 15).getLunar().getEightChar();
      return { month: m, gan_zhi: ec.getMonth() };
    });
  }, [activeYear]);

  const liuRiList = useMemo(() => {
    const daysInMonth = new Date(activeYear, selectedMonth, 0).getDate();
    return Array.from({ length: daysInMonth }, (_, i) => {
      const d = i + 1;
      const ec = Solar.fromYmd(activeYear, selectedMonth, d).getLunar().getEightChar();
      return { day: d, gan_zhi: ec.getDay() };
    });
  }, [activeYear, selectedMonth]);

  const activeLiuYue = liuYueList[selectedMonth - 1];
  const activeLiuRi = liuRiList[Math.min(selectedDay - 1, liuRiList.length - 1)];

  const pillars: Record<string, PillarData> = bazi?.pillars || {};
  const dayGan = pillars.day?.gan || bazi?.day_master || "甲";
  const dayZhi = pillars.day?.zhi || pillars.day?.gan_zhi?.[1] || "子";

  const cols: Array<{
    title: string;
    gan: string;
    zhi: string;
    shishen: string;
    hide: string[];
    dishi: string;
    zizuo: string;
    kong: string;
    nayin: string;
    shensha: string[];
    highlight?: boolean;
  }> = [
    { key: "year", title: "年柱" },
    { key: "month", title: "月柱" },
    { key: "day", title: "日柱" },
    { key: "hour", title: "时柱" },
  ].map(({ key, title }) => {
    const p = pillars[key] || { gan_zhi: "--" };
    const gan = p.gan || p.gan_zhi?.[0] || "-";
    const zhi = p.zhi || p.gan_zhi?.[1] || "-";
    return {
      title,
      gan,
      zhi,
      shishen: p.shi_shen_gan || "-",
      hide: p.hide_gan || [],
      dishi: p.di_shi || "-",
      zizuo: p.di_shi || "-",
      kong: p.xun_kong || "-",
      nayin: p.na_yin || "-",
      shensha: getShenShaForPillar(dayGan, dayZhi, zhi),
    };
  });

  if (selectedDy && selectedDy.gan_zhi && selectedDy.gan_zhi !== "童限") {
    const g = selectedDy.gan_zhi[0] || "-";
    const z = selectedDy.gan_zhi[1] || "-";
    cols.push({
      title: "大运",
      gan: g, zhi: z, shishen: `${selectedDy.start_age}岁`,
      hide: [], dishi: "-", zizuo: "-", kong: "-", nayin: `${selectedDy.start_year}`,
      shensha: getShenShaForPillar(dayGan, dayZhi, z), highlight: true,
    });
  }
  if (selectedLn?.gan_zhi) {
    const g = selectedLn.gan_zhi[0] || "-";
    const z = selectedLn.gan_zhi[1] || "-";
    cols.push({
      title: "流年",
      gan: g, zhi: z, shishen: `${selectedLn.age}岁`,
      hide: [], dishi: "-", zizuo: "-", kong: "-", nayin: `${selectedLn.year}`,
      shensha: getShenShaForPillar(dayGan, dayZhi, z), highlight: true,
    });
  }
  if (activeLiuYue?.gan_zhi) {
    const g = activeLiuYue.gan_zhi[0] || "-";
    const z = activeLiuYue.gan_zhi[1] || "-";
    cols.push({
      title: "流月",
      gan: g, zhi: z, shishen: `${selectedMonth}月`,
      hide: [], dishi: "-", zizuo: "-", kong: "-", nayin: "-",
      shensha: getShenShaForPillar(dayGan, dayZhi, z), highlight: true,
    });
  }
  if (activeLiuRi?.gan_zhi) {
    const g = activeLiuRi.gan_zhi[0] || "-";
    const z = activeLiuRi.gan_zhi[1] || "-";
    cols.push({
      title: "流日",
      gan: g, zhi: z, shishen: `${activeLiuRi.day}日`,
      hide: [], dishi: "-", zizuo: "-", kong: "-", nayin: "-",
      shensha: getShenShaForPillar(dayGan, dayZhi, z), highlight: true,
    });
  }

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
      <div className="flex items-center justify-between px-3 py-2 border-b border-line bg-panelLight/60">
        <div className="flex gap-1.5">
          <button
            onClick={() => setSubTab("detail")}
            className={`px-3 py-1 rounded-lg text-xs font-medium btn-press ${subTab === "detail" ? "bg-gold text-btnInk shadow-sm" : "text-inkMuted"}`}
          >
            专业细盘（8 柱联动）
          </button>
          <button
            onClick={() => setSubTab("info")}
            className={`px-3 py-1 rounded-lg text-xs font-medium btn-press ${subTab === "info" ? "bg-gold text-btnInk shadow-sm" : "text-inkMuted"}`}
          >
            基本信息 · 五行
          </button>
        </div>
        <span className="text-[11px] text-inkMuted">真太阳时 {tstInfo?.true_solar_time?.slice(0, 5)}</span>
      </div>

      {subTab === "detail" ? (
        <div key="detail" className="animate-fade-up">
          <div className="overflow-x-auto">
            <table className="w-full text-center border-collapse text-xs min-w-[440px]">
              <thead>
                <tr className="border-b border-line bg-panelLight/40 text-inkMuted text-[11px]">
                  <th className="py-2 px-1.5 font-normal w-11 text-left sticky left-0 bg-panelLight/95">项目</th>
                  {cols.map((c) => (
                    <th key={c.title} className={`py-2 px-1 font-medium ${c.highlight ? "text-gold" : "text-ink"}`}>
                      {c.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                <tr>
                  <td className="py-1.5 px-1.5 text-[11px] text-inkMuted text-left sticky left-0 bg-panel">主星</td>
                  {cols.map((c) => (
                    <td key={c.title} className="py-1.5 px-1 text-[10px] text-inkMuted">{c.shishen}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-1.5 px-1.5 text-[11px] text-inkMuted text-left sticky left-0 bg-panel">天干</td>
                  {cols.map((c) => (
                    <td
                      key={`${c.title}-${c.gan}`}
                      className={`py-1.5 px-1 text-xl font-bold ${wxColor(c.gan)} ${c.highlight ? "animate-col-slide" : ""}`}
                    >
                      {c.gan}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-1.5 px-1.5 text-[11px] text-inkMuted text-left sticky left-0 bg-panel">地支</td>
                  {cols.map((c) => (
                    <td
                      key={`${c.title}-${c.zhi}`}
                      className={`py-1.5 px-1 text-xl font-bold ${wxColor(c.zhi)} ${c.highlight ? "animate-col-slide" : ""}`}
                    >
                      {c.zhi}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-1.5 px-1.5 text-[11px] text-inkMuted text-left sticky left-0 bg-panel">藏干</td>
                  {cols.map((c) => (
                    <td key={c.title} className="py-1.5 px-1 text-[10px] leading-tight">
                      {c.hide.length > 0 ? (
                        <div className="flex flex-col items-center">
                          {c.hide.map((h, i) => <span key={i} className={`font-medium ${wxColor(h)}`}>{h}</span>)}
                        </div>
                      ) : <span className="text-inkMuted">-</span>}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-1.5 px-1.5 text-[11px] text-inkMuted text-left sticky left-0 bg-panel">星运</td>
                  {cols.map((c) => <td key={c.title} className="py-1.5 px-1 text-[10px] text-ink">{c.dishi}</td>)}
                </tr>
                <tr>
                  <td className="py-1.5 px-1.5 text-[11px] text-inkMuted text-left sticky left-0 bg-panel">空亡</td>
                  {cols.map((c) => <td key={c.title} className="py-1.5 px-1 text-[10px] text-inkMuted">{c.kong}</td>)}
                </tr>
                <tr>
                  <td className="py-1.5 px-1.5 text-[11px] text-inkMuted text-left sticky left-0 bg-panel">纳音</td>
                  {cols.map((c) => <td key={c.title} className="py-1.5 px-1 text-[9px] text-inkMuted">{c.nayin}</td>)}
                </tr>
                <tr>
                  <td className="py-1.5 px-1.5 text-[11px] text-inkMuted text-left sticky left-0 bg-panel">神煞</td>
                  {cols.map((c) => (
                    <td key={c.title} className="py-1.5 px-0.5">
                      <div className="flex flex-col items-center gap-0.5">
                        {c.shensha.length > 0 ? c.shensha.map((ss) => (
                          <button
                            key={ss}
                            type="button"
                            onClick={() => onLookup?.(`八字神煞 · ${ss}`, [ss, "神煞"])}
                            className="px-1 py-0.5 rounded bg-gold/15 text-gold text-[9px] leading-none"
                          >
                            {ss}
                          </button>
                        )) : <span className="text-[10px] text-inkMuted/50">-</span>}
                      </div>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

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

          {/* 4-Level Linked Timeline: 大运 -> 流年 -> 流月 -> 流日 */}
          {daYunList.length > 0 && (
            <div className="p-3 border-t border-line space-y-2">
              <div className="text-[11px] text-inkMuted">四级时间轴联动（大运 → 流年 → 流月 → 流日）</div>
              <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                {daYunList.map((dy, idx) => (
                  <button
                    key={idx}
                    onClick={() => { setSelectedDyIdx(idx); setSelectedLnIdx(0); }}
                    className={`px-2.5 py-1 rounded-xl text-center shrink-0 border btn-press ${
                      selectedDyIdx === idx ? "border-gold bg-gold/15 text-gold shadow-sm" : "border-line bg-obsidian text-inkMuted"
                    }`}
                  >
                    <div className="text-[9px]">{dy.start_year}</div>
                    <div className="text-xs font-bold text-ink">{dy.gan_zhi}</div>
                    <div className="text-[9px]">{dy.start_age}岁</div>
                  </button>
                ))}
              </div>

              {selectedDy?.liu_nian && selectedDy.liu_nian.length > 0 && (
                <div className="flex gap-1 overflow-x-auto no-scrollbar">
                  {selectedDy.liu_nian.map((ln, idx) => (
                    <button
                      key={ln.year}
                      onClick={() => setSelectedLnIdx(idx)}
                      className={`px-2 py-1 rounded-lg text-center shrink-0 border text-[10px] btn-press ${
                        selectedLnIdx === idx ? "border-gold bg-gold text-btnInk font-medium shadow-sm" : "border-line bg-obsidian text-inkMuted"
                      }`}
                    >
                      <div>{ln.year}</div>
                      <div>{ln.gan_zhi}</div>
                    </button>
                  ))}
                </div>
              )}

              {/* 流月 */}
              <div className="flex gap-1 overflow-x-auto no-scrollbar">
                {liuYueList.map((ly) => (
                  <button
                    key={ly.month}
                    onClick={() => setSelectedMonth(ly.month)}
                    className={`px-2 py-1 rounded-lg text-center shrink-0 border text-[10px] btn-press ${
                      selectedMonth === ly.month ? "border-gold bg-gold/20 text-gold font-semibold" : "border-line bg-obsidian text-inkMuted"
                    }`}
                  >
                    {ly.month}月 {ly.gan_zhi}
                  </button>
                ))}
              </div>

              {/* 流日 */}
              <div className="flex gap-1 overflow-x-auto no-scrollbar">
                {liuRiList.map((lr) => (
                  <button
                    key={lr.day}
                    onClick={() => setSelectedDay(lr.day)}
                    className={`px-1.5 py-1 rounded-lg text-center shrink-0 border text-[10px] btn-press ${
                      selectedDay === lr.day ? "border-gold bg-gold text-btnInk font-semibold" : "border-line bg-obsidian text-inkMuted"
                    }`}
                  >
                    {lr.day}日 {lr.gan_zhi}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div key="info" className="p-4 space-y-3 text-xs animate-fade-up">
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
                  <div className={`h-full ${w.cls} rounded-full transition-all duration-300`} style={{ width: `${(w.count / 8) * 100}%` }} />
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
