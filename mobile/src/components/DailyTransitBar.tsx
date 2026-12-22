import React, { useMemo } from "react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { Solar } from "lunar-javascript";

export type TransitScope = "natal_only" | "single_day" | "next_7_days";

export interface DailyTransitInfo {
  dateStr: string;
  ganZhiYear: string;
  ganZhiMonth: string;
  ganZhiDay: string;
  lunarLabel: string;
  next7Days: Array<{ date: string; ganZhiDay: string }>;
}

export function computeDailyTransitInfo(dateStr: string): DailyTransitInfo {
  const [y, m, d] = dateStr.split("-").map(Number);
  const solar = Solar.fromYmd(y || 2026, m || 12, d || 22);
  const lunar = solar.getLunar();
  const ec = lunar.getEightChar();

  const next7Days: Array<{ date: string; ganZhiDay: string }> = [];
  const base = new Date(Date.UTC(y || 2026, (m || 12) - 1, d || 22));
  for (let i = 0; i < 7; i++) {
    const dt = new Date(base.getTime() + i * 86400000);
    const sy = dt.getUTCFullYear();
    const sm = dt.getUTCMonth() + 1;
    const sd = dt.getUTCDate();
    const s = Solar.fromYmd(sy, sm, sd);
    next7Days.push({
      date: `${sy}-${String(sm).padStart(2, "0")}-${String(sd).padStart(2, "0")}`,
      ganZhiDay: s.getLunar().getEightChar().getDay(),
    });
  }

  return {
    dateStr,
    ganZhiYear: ec.getYear(),
    ganZhiMonth: ec.getMonth(),
    ganZhiDay: ec.getDay(),
    lunarLabel: `${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
    next7Days,
  };
}

interface Props {
  dateStr: string;
  scope: TransitScope;
  onChangeDate: (nextDate: string) => void;
  onChangeScope: (nextScope: TransitScope) => void;
}

export const DailyTransitBar: React.FC<Props> = ({
  dateStr,
  scope,
  onChangeDate,
  onChangeScope,
}) => {
  const info = useMemo(() => computeDailyTransitInfo(dateStr), [dateStr]);

  const shiftDay = (delta: number) => {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + delta));
    const next = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
    onChangeDate(next);
  };

  return (
    <div className="rounded-2xl bg-panel border border-line p-2.5 space-y-2 shadow-sm">
      <div className="flex items-center justify-between text-[10px] text-inkMuted px-0.5">
        <span>流日 / 应期推演基准（注入下方 AI 提示词与解读）</span>
        <span className="text-gold">{scope === "natal_only" ? "仅看原盘/原卦" : scope === "next_7_days" ? "已含未来7日" : "已含当日流日"}</span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => shiftDay(-1)}
          className="p-1.5 rounded-lg bg-obsidian border border-line text-ink hover:border-gold"
          title="前一日"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex-1 text-center min-w-0">
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-ink">
            <Calendar className="w-3.5 h-3.5 text-gold shrink-0" />
            <span>{info.dateStr}</span>
            <span className="text-gold">{info.ganZhiDay}日</span>
          </div>
          <div className="text-[10px] text-inkMuted truncate">
            {info.ganZhiYear}年 · {info.ganZhiMonth}月 · 农历{info.lunarLabel}
          </div>
        </div>

        <button
          type="button"
          onClick={() => shiftDay(1)}
          className="p-1.5 rounded-lg bg-obsidian border border-line text-ink hover:border-gold"
          title="后一日"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1">
        {[
          { id: "single_day", label: "精细到当日流日" },
          { id: "next_7_days", label: "未来 7 日逐日" },
          { id: "natal_only", label: "仅本命 / 原卦" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onChangeScope(item.id as TransitScope)}
            className={`py-1 rounded-lg text-[11px] border transition ${
              scope === item.id
                ? "bg-gold text-btnInk border-gold font-medium"
                : "bg-obsidian border-line text-inkMuted"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
};
