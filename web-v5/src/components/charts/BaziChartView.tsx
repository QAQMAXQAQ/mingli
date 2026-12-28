import React, { useEffect, useMemo, useState } from "react";
import { Solar } from "lunar-javascript";
import {
  computeFullShenSha,
  getShiShen,
  ZHI_HIDE_GAN,
  type ShenShaContext,
} from "../../engines/baziShensha";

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
  transitDate?: string;
  onPillar?: (fields: Record<string,string>) => void;
  onLookup?: (title: string, terms: string[]) => void;
}

export const BaziChartView: React.FC<Props> = ({ tstInfo, bazi, transitDate, onLookup, onPillar }) => {
  const [subTab, setSubTab] = useState<"detail" | "info">("detail");
  const daYunList: DaYunItem[] = bazi?.da_yun || [];

  const now = new Date();
  const currentYear = now.getFullYear();

  // Auto-locate the DaYun & LiuNian matching currentYear instead of hardcoding index 1
  const initialDyIdx = useMemo(() => {
    const found = daYunList.findIndex((dy) => currentYear >= dy.start_year && currentYear <= dy.end_year);
    if (found >= 0) return found;
    return daYunList.length > 1 ? 1 : 0;
  }, [daYunList, currentYear]);

  const [selectedDyIdx, setSelectedDyIdx] = useState<number>(initialDyIdx);
  const selectedDy = daYunList[selectedDyIdx] || daYunList[0];

  const initialLnIdx = useMemo(() => {
    const list = selectedDy?.liu_nian || [];
    const found = list.findIndex((ln) => ln.year === currentYear);
    return found >= 0 ? found : 0;
  }, [selectedDy, currentYear]);

  const [selectedLnIdx, setSelectedLnIdx] = useState<number>(initialLnIdx);
  const [selectedMonth, setSelectedMonth] = useState<number>(() => now.getMonth() + 1);
  const [selectedDay, setSelectedDay] = useState<number>(() => now.getDate());

  // Sync with top DailyTransitBar whenever transitDate changes
  useEffect(() => {
    if (!transitDate) return;
    const [ty, tm, td] = transitDate.split("-").map(Number);
    if (!ty || !tm || !td) return;
    const dyIdx = daYunList.findIndex((dy) => ty >= dy.start_year && ty <= dy.end_year);
    if (dyIdx >= 0) {
      setSelectedDyIdx(dyIdx);
      const lnList = daYunList[dyIdx]?.liu_nian || [];
      const lnIdx = lnList.findIndex((ln) => ln.year === ty);
      if (lnIdx >= 0) setSelectedLnIdx(lnIdx);
    }
    setSelectedMonth(tm);
    setSelectedDay(td);
  }, [transitDate, daYunList]);

  // Always guarantee a valid LiuNian list (even for 童限 or legacy saved sessions)
  const effectiveLiuNianList = useMemo(() => {
    if (selectedDy?.liu_nian && selectedDy.liu_nian.length > 0) {
      return selectedDy.liu_nian;
    }
    const baseYear = selectedDy?.start_year || currentYear;
    const baseAge = selectedDy?.start_age || 1;
    return Array.from({ length: 10 }, (_, i) => {
      const yr = baseYear + i;
      const ec = Solar.fromYmd(yr, 6, 15).getLunar().getEightChar();
      return { year: yr, age: baseAge + i, gan_zhi: ec.getYear() };
    });
  }, [selectedDy, currentYear]);

  const selectedLn = effectiveLiuNianList[Math.min(selectedLnIdx, effectiveLiuNianList.length - 1)] || effectiveLiuNianList[0];
  const activeYear = selectedLn?.year || currentYear;

  // Compute 12 流月 and 当月 流日 deterministically via lunar-javascript
  const liuYueList = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const m = i + 1;
      const ec = Solar.fromYmd(activeYear, m, 15).getLunar().getEightChar();
      return { month: m, gan_zhi: ec.getMonth(), na_yin: ec.getMonthNaYin?.() || "-" };
    });
  }, [activeYear]);

  const liuRiList = useMemo(() => {
    const daysInMonth = new Date(activeYear, selectedMonth, 0).getDate();
    return Array.from({ length: daysInMonth }, (_, i) => {
      const d = i + 1;
      const ec = Solar.fromYmd(activeYear, selectedMonth, d).getLunar().getEightChar();
      return { day: d, gan_zhi: ec.getDay(), na_yin: ec.getDayNaYin?.() || "-" };
    });
  }, [activeYear, selectedMonth]);

  const activeLiuYue = liuYueList[selectedMonth - 1] || liuYueList[0];
  const activeLiuRi = liuRiList[Math.min(selectedDay - 1, liuRiList.length - 1)] || liuRiList[0];

  const pillars: Record<string, PillarData> = bazi?.pillars || {};
  const yearGan = pillars.year?.gan || pillars.year?.gan_zhi?.[0] || "甲";
  const yearZhi = pillars.year?.zhi || pillars.year?.gan_zhi?.[1] || "子";
  const monthZhi = pillars.month?.zhi || pillars.month?.gan_zhi?.[1] || "寅";
  const dayGan = pillars.day?.gan || bazi?.day_master || "甲";
  const dayZhi = pillars.day?.zhi || pillars.day?.gan_zhi?.[1] || "子";
  const dayXunKong = pillars.day?.xun_kong || "";

  const shenShaCtx: ShenShaContext = {
    yearGan,
    yearZhi,
    monthZhi,
    dayGan,
    dayZhi,
    dayXunKong,
  };

  const cols: Array<{
    title: string;
    subLabel?: string;
    gan: string;
    zhi: string;
    shishen: string;
    hide: string[];
    dishi: string;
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
      hide: p.hide_gan || ZHI_HIDE_GAN[zhi] || [],
      dishi: p.di_shi || "-",
      kong: p.xun_kong || "-",
      nayin: p.na_yin || "-",
      shensha: computeFullShenSha(shenShaCtx, gan, zhi, key === "day"),
    };
  });

  // Always include 大运 / 流年 / 流月 / 流日 (8 柱完整联动)
  const dyGz = selectedDy?.gan_zhi && selectedDy.gan_zhi !== "童限" ? selectedDy.gan_zhi : pillars.month?.gan_zhi || "甲子";
  const dyGan = dyGz[0] || "-";
  const dyZhi = dyGz[1] || "-";
  cols.push({
    title: "大运",
    subLabel: selectedDy?.gan_zhi === "童限" ? "童限" : `${selectedDy?.start_age || 1}岁`,
    gan: dyGan,
    zhi: dyZhi,
    shishen: getShiShen(dayGan, dyGan),
    hide: ZHI_HIDE_GAN[dyZhi] || [],
    dishi: "-",
    kong: "-",
    nayin: `${selectedDy?.start_year || currentYear}`,
    shensha: computeFullShenSha(shenShaCtx, dyGan, dyZhi, false),
    highlight: true,
  });

  if (selectedLn?.gan_zhi) {
    const g = selectedLn.gan_zhi[0] || "-";
    const z = selectedLn.gan_zhi[1] || "-";
    cols.push({
      title: "流年",
      subLabel: `${selectedLn.year}`,
      gan: g,
      zhi: z,
      shishen: getShiShen(dayGan, g),
      hide: ZHI_HIDE_GAN[z] || [],
      dishi: "-",
      kong: "-",
      nayin: `${selectedLn.age}岁`,
      shensha: computeFullShenSha(shenShaCtx, g, z, false),
      highlight: true,
    });
  }

  if (activeLiuYue?.gan_zhi) {
    const g = activeLiuYue.gan_zhi[0] || "-";
    const z = activeLiuYue.gan_zhi[1] || "-";
    cols.push({
      title: "流月",
      subLabel: `${selectedMonth}月`,
      gan: g,
      zhi: z,
      shishen: getShiShen(dayGan, g),
      hide: ZHI_HIDE_GAN[z] || [],
      dishi: "-",
      kong: "-",
      nayin: activeLiuYue.na_yin || "-",
      shensha: computeFullShenSha(shenShaCtx, g, z, false),
      highlight: true,
    });
  }

  if (activeLiuRi?.gan_zhi) {
    const g = activeLiuRi.gan_zhi[0] || "-";
    const z = activeLiuRi.gan_zhi[1] || "-";
    cols.push({
      title: "流日",
      subLabel: `${activeLiuRi.day}日`,
      gan: g,
      zhi: z,
      shishen: getShiShen(dayGan, g),
      hide: ZHI_HIDE_GAN[z] || [],
      dishi: "-",
      kong: "-",
      nayin: activeLiuRi.na_yin || "-",
      shensha: computeFullShenSha(shenShaCtx, g, z, false),
      highlight: true,
    });
  }

  const luckCols = cols.slice(4);
  const allChars = cols.slice(0, 4).flatMap((c) => [c.gan, c.zhi]);
  const wxCounts = [
    { name: "木", cls: "bg-[#2e7d47]", count: allChars.filter((c) => WX_CLASS[c] === "wx-wood").length },
    { name: "火", cls: "bg-[#c83e37]", count: allChars.filter((c) => WX_CLASS[c] === "wx-fire").length },
    { name: "土", cls: "bg-[#a67532]", count: allChars.filter((c) => WX_CLASS[c] === "wx-earth").length },
    { name: "金", cls: "bg-[#c9921a]", count: allChars.filter((c) => WX_CLASS[c] === "wx-metal").length },
    { name: "水", cls: "bg-[#2665a8]", count: allChars.filter((c) => WX_CLASS[c] === "wx-water").length },
  ];

  // Aggregate unique natal Shensha summary
  const natalShenShaAll = Array.from(new Set(cols.slice(0, 4).flatMap((c) => c.shensha)));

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
          {/* Always-visible 4-pillar Luck Summary (大运 / 流年 / 流月 / 流日) so mobile users never miss it */}
          <div className="px-3 pt-2.5 pb-2 border-b border-line bg-panelLight/25">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold text-gold">当前选中岁运（大运 · 流年 · 流月 · 流日）</span>
              <span className="text-[10px] text-inkMuted">{activeYear}-{String(selectedMonth).padStart(2, "0")}-{String(activeLiuRi?.day || 1).padStart(2, "0")}</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {luckCols.map((lc) => (
                <div key={lc.title} className="rounded-xl bg-obsidian border border-gold/30 p-2 text-center">
                  <div className="text-[10px] text-inkMuted">
                    {lc.title} · <span className="text-gold">{lc.subLabel}</span>
                  </div>
                  <div className="text-base font-bold mt-0.5 tracking-wider">
                    <span className={wxColor(lc.gan)}>{lc.gan}</span>
                    <span className={wxColor(lc.zhi)}>{lc.zhi}</span>
                  </div>
                  <div className="text-[10px] text-inkMuted">{lc.shishen}</div>
                  {lc.shensha.length > 0 && (
                    <div className="text-[9px] text-gold truncate mt-0.5">{lc.shensha.slice(0, 2).join("·")}</div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* 8-Column Full Table (左右滑动可看全部 8 柱明细与完整神煞) */}
          <div className="overflow-x-auto">
            <table className="w-full text-center border-collapse text-xs min-w-[520px]">
              <thead>
                <tr className="border-b border-line bg-panelLight/40 text-inkMuted text-[11px]">
                  <th className="py-2 px-1.5 font-normal w-11 text-left sticky left-0 bg-panelLight/95">项目</th>
                  {cols.map((c) => (
                    <th key={c.title} className={`py-2 px-1 font-medium ${c.highlight ? "text-gold" : "text-ink"}`}>
                      <div>{c.title}</div>
                      {c.subLabel && <div className="text-[9px] font-normal text-inkMuted">{c.subLabel}</div>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                <tr>
                  <td className="py-1.5 px-1.5 text-[11px] text-inkMuted text-left sticky left-0 bg-panel">十神</td>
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
                      <button className="min-h-[44px] min-w-[44px]" aria-label={c.title+"详情 "+c.gan}
                        onClick={() => onPillar?.({柱位:c.title,干支:c.gan+c.zhi,十神:c.shishen,藏干:c.hide.join("、"),星运:c.dishi,空亡:c.kong,纳音:c.nayin,神煞:c.shensha.join("、")})}>
                        {c.gan}
                      </button>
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
                      <button className="min-h-[44px] min-w-[44px]" aria-label={c.title+"详情 "+c.zhi}
                        onClick={() => onPillar?.({柱位:c.title,干支:c.gan+c.zhi,十神:c.shishen,藏干:c.hide.join("、"),星运:c.dishi,空亡:c.kong,纳音:c.nayin,神煞:c.shensha.join("、")})}>
                        {c.zhi}
                      </button>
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
                  <td className="py-1.5 px-1.5 text-[11px] text-inkMuted text-left sticky left-0 bg-panel align-top">神煞</td>
                  {cols.map((c) => (
                    <td key={c.title} className="py-1.5 px-0.5 align-top">
                      <div className="flex flex-col items-center gap-1">
                        {c.shensha.length > 0 ? c.shensha.map((ss) => (
                          <button
                            key={ss}
                            type="button"
                            onClick={() => onLookup?.(`八字神煞 · ${ss}`, [ss, "神煞"])}
                            className="px-1.5 py-0.5 rounded bg-gold/15 text-gold text-[9px] leading-tight whitespace-nowrap hover:bg-gold/25"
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

          {/* Complete Natal Shensha Summary Strip */}
          {natalShenShaAll.length > 0 && (
            <div className="px-3 py-2 border-t border-line flex flex-wrap items-center gap-1.5 bg-panelLight/20">
              <span className="text-[11px] text-inkMuted">本命神煞总览（共 {natalShenShaAll.length} 项，点查出处）：</span>
              {natalShenShaAll.map((ss) => (
                <button
                  key={ss}
                  type="button"
                  onClick={() => onLookup?.(`八字神煞 · ${ss}`, [ss, "神煞"])}
                  className="px-2 py-0.5 rounded-full text-[10px] bg-gold/15 border border-gold/35 text-gold"
                >
                  {ss}
                </button>
              ))}
            </div>
          )}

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
          <div className="p-3 border-t border-line space-y-2">
            <div className="text-[11px] font-medium text-gold">四级时间轴点选联动（大运 → 流年 → 流月 → 流日）</div>

            {daYunList.length > 0 && (
              <div className="space-y-1">
                <div className="text-[10px] text-inkMuted">大运</div>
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
              </div>
            )}

            <div className="space-y-1">
              <div className="text-[10px] text-inkMuted">流年（点击切换整年流月与流日）</div>
              <div className="flex gap-1 overflow-x-auto no-scrollbar">
                {effectiveLiuNianList.map((ln, idx) => (
                  <button
                    key={ln.year}
                    onClick={() => setSelectedLnIdx(idx)}
                    className={`px-2 py-1 rounded-lg text-center shrink-0 border text-[10px] btn-press ${
                      selectedLn?.year === ln.year ? "border-gold bg-gold text-btnInk font-semibold shadow-sm" : "border-line bg-obsidian text-inkMuted"
                    }`}
                  >
                    <div>{ln.year}</div>
                    <div>{ln.gan_zhi}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] text-inkMuted">{activeYear}年 流月</div>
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
            </div>

            <div className="space-y-1">
              <div className="text-[10px] text-inkMuted">{activeYear}年{selectedMonth}月 流日</div>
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
          </div>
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
