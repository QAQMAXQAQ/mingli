import { Solar } from "lunar-javascript";
import type { EngineResult } from "./jinkoujueEngine";

export const ZERI_EVENT_TYPES = [
  "嫁娶", "开市", "入宅", "动土", "出行", "签约", "求财", "祈福", "安床", "修造",
] as const;

const EVENT_KEYWORDS: Record<string, string[]> = {
  嫁娶: ["嫁娶", "纳采", "订盟", "会亲友"],
  开市: ["开市", "交易", "立券", "挂匾", "纳财"],
  入宅: ["入宅", "移徙", "安床", "安门"],
  动土: ["动土", "修造", "竖柱", "上梁", "破土"],
  出行: ["出行", "赴任", "移徙", "远行"],
  签约: ["立券", "交易", "纳财", "开市", "订盟"],
  求财: ["纳财", "交易", "开市", "立券"],
  祈福: ["祈福", "斋醮", "祭祀", "求嗣", "开光"],
  安床: ["安床", "入宅", "嫁娶", "修造"],
  修造: ["修造", "动土", "竖柱", "上梁", "安门"],
};

// 建除十二神吉凶权重（成、开、满、定、除、执偏吉）
const ZHIXING_SCORE: Record<string, number> = {
  成: 18, 开: 18, 定: 14, 满: 14, 执: 12, 除: 10,
  平: 6, 建: 4, 收: 4, 危: -4, 闭: -8, 破: -16,
};

export interface AuspiciousDayItem {
  date: string;
  weekday: string;
  lunar: string;
  gan_zhi: string;
  zhixing: string;
  tianshen: string;
  tianshen_type: string;
  xiu: string;
  xiu_luck: string;
  chong_sha: string;
  yi: string[];
  ji: string[];
  score: number;
  grade: "上吉" | "中吉" | "平吉";
}

const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

export const ZERI_MAX_SCAN_DAYS = 60;

export function parseStrictCalendarDate(raw?: string): { year: number; month: number; day: number; utcMs: number } | null {
  if (typeof raw !== "string") return null;
  const m = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() + 1 !== month || dt.getUTCDate() !== day) {
    return null;
  }
  return { year, month, day, utcMs: dt.getTime() };
}

export function calculateZeriOffline(params: {
  question: string;
  event_type?: string;
  start_date?: string; // YYYY-MM-DD
  end_date?: string; // YYYY-MM-DD（含首尾，杜绝静默截断）
  days?: number;
  strict?: boolean;
}): EngineResult {
  const rawEvent = (params.event_type || "").trim();
  if (params.strict && !rawEvent) {
    throw new Error("传统择日必填真实择吉事项，严禁默认套用「签约」或「开市」。");
  }
  const eventType = rawEvent || "开市";
  const keywords = EVENT_KEYWORDS[eventType] || [eventType];

  let startParsed = params.start_date ? parseStrictCalendarDate(params.start_date) : null;
  if (params.strict && !startParsed) {
    throw new Error("传统择日必填合法起始日期（YYYY-MM-DD），严禁默认套用「今天起 30 天」。");
  }
  if (params.start_date !== undefined && !startParsed) {
    throw new Error(`传统择日起始日期无效：${params.start_date}，请填写合法公历日期（YYYY-MM-DD）。`);
  }

  let scanDays: number;
  if (params.end_date !== undefined) {
    if (!startParsed) {
      throw new Error("指定结束日期时必须同时提供合法起始日期（YYYY-MM-DD）。");
    }
    const endParsed = parseStrictCalendarDate(params.end_date);
    if (!endParsed) {
      throw new Error(`传统择日结束日期无效：${params.end_date}，请填写合法公历日期（YYYY-MM-DD）。`);
    }
    const diffDays = Math.round((endParsed.utcMs - startParsed.utcMs) / 86400000) + 1;
    if (diffDays < 1) {
      throw new Error(`择日结束日期（${params.end_date}）早于起始日期（${params.start_date}），请核对起止区间。`);
    }
    if (diffDays > ZERI_MAX_SCAN_DAYS) {
      throw new Error(
        `择日起止区间共 ${diffDays} 天，超过单次离线扫描上限（${ZERI_MAX_SCAN_DAYS} 天）；系统严禁静默截断日期区间，请缩小起止范围后重试。`
      );
    }
    scanDays = diffDays;
  } else if (params.days !== undefined) {
    if (!Number.isInteger(params.days) || params.days < 1) {
      throw new Error(`择日扫描天数必须为正整数，收到非法值：${String(params.days)}。`);
    }
    if (params.days > ZERI_MAX_SCAN_DAYS) {
      throw new Error(
        `择日扫描天数（${params.days} 天）超过单次离线扫描上限（${ZERI_MAX_SCAN_DAYS} 天）；系统严禁静默截断，请缩小范围。`
      );
    }
    scanDays = params.days;
  } else {
    if (params.strict) {
      throw new Error("传统择日必填结束日期（或明确扫描天数），严禁默认套用 30 天。");
    }
    scanDays = 30;
  }

  if (!startParsed) {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const d = now.getDate();
    startParsed = { year: y, month: m, day: d, utcMs: Date.UTC(y, m - 1, d) };
  }

  const baseDate = new Date(Date.UTC(startParsed.year, startParsed.month - 1, startParsed.day, 12, 0, 0));

  const candidates: AuspiciousDayItem[] = [];

  for (let i = 0; i < scanDays; i += 1) {
    const dt = new Date(baseDate.getTime() + i * 86400000);
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth() + 1;
    const d = dt.getUTCDate();
    const dateStr = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

    const solar = Solar.fromYmd(y, m, d);
    const lunar = solar.getLunar() as any;

    const ganZhi = `${lunar.getYearInGanZhi()}年 ${lunar.getMonthInGanZhi()}月 ${lunar.getDayInGanZhi()}日`;
    const lunarLabel = `${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`;
    const zhixing: string = lunar.getZhiXing?.() || "平";
    const tianshen: string = lunar.getDayTianShen?.() || "青龙";
    const tianshenType: string = lunar.getDayTianShenType?.() || "黄道";
    const xiu: string = lunar.getXiu?.() || "角";
    const xiuLuck: string = lunar.getXiuLuck?.() || "吉";
    const chongDesc: string = lunar.getDayChongDesc?.() || "";
    const sha: string = lunar.getDaySha?.() || "";
    const yi: string[] = Array.isArray(lunar.getDayYi?.()) ? lunar.getDayYi() : [];
    const ji: string[] = Array.isArray(lunar.getDayJi?.()) ? lunar.getDayJi() : [];

    let score = 55;
    score += ZHIXING_SCORE[zhixing] ?? 0;
    if (tianshenType === "黄道") score += 16;
    else score -= 8;
    if (xiuLuck === "吉") score += 8;
    else score -= 4;

    const hitYi = keywords.filter((kw) => yi.includes(kw)).length;
    const hitJi = keywords.filter((kw) => ji.includes(kw)).length;
    score += hitYi * 12;
    score -= hitJi * 20;
    if (ji.includes("诸事不宜")) score -= 25;

    const clamped = Math.min(99, Math.max(20, score));
    const grade: AuspiciousDayItem["grade"] =
      clamped >= 84 ? "上吉" : clamped >= 70 ? "中吉" : "平吉";

    candidates.push({
      date: dateStr,
      weekday: WEEKDAYS[dt.getUTCDay()],
      lunar: lunarLabel,
      gan_zhi: ganZhi,
      zhixing: `${zhixing}日`,
      tianshen,
      tianshen_type: tianshenType,
      xiu: `${xiu}宿`,
      xiu_luck: xiuLuck,
      chong_sha: chongDesc ? `冲${chongDesc} · 煞${sha}` : `煞${sha || "南"}`,
      yi: yi.slice(0, 8),
      ji: ji.slice(0, 6),
      score: clamped,
      grade,
    });
  }

  const topDays = [...candidates]
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  const startStr = candidates[0]?.date || "";
  const endStr = candidates[candidates.length - 1]?.date || "";

  const contextJson: Record<string, unknown> = {
    system: "传统择日（董公 / 建除 / 宿曜黄历）",
    question: params.question,
    event_type: eventType,
    date_range: `${startStr} 至 ${endStr}（共扫描 ${scanDays} 天）`,
    ...(params.end_date !== undefined || params.strict
      ? { start_date: startStr, end_date: endStr, scan_days: scanDays }
      : {}),
    top_days: topDays,
  };

  const offlineMarkdown = [
    `### 传统择日 · 【${eventType}】精选吉日榜`,
    `- **扫描区间**：${startStr} 至 ${endStr}（共扫描 ${scanDays} 天）`,
    `- **评定依据**：建除十二神 + 十二黄黑道值神 + 二十八宿吉凶 + 通书宜忌冲煞`,
    "",
    "| 推荐日期 | 农历 / 干支 | 建除 / 黄道 | 二十八宿 | 冲煞提醒 | 评分 |",
    "| --- | --- | --- | --- | --- | :---: |",
    ...topDays.map(
      (item) =>
        `| **${item.date}** (${item.weekday}) | ${item.lunar} · ${item.gan_zhi.split(" ").pop()} | ${item.zhixing} · ${item.tianshen}(${item.tianshen_type}) | ${item.xiu}(${item.xiu_luck}) | ${item.chong_sha} | **${item.score}** (${item.grade}) |`
    ),
    "",
    "> 提示：选定吉日时请避开与本人及核心当事人属相相冲之日；可点击「AI 深度解读」结合所办事项进一步精选吉时。",
  ].join("\n");

  return { contextJson, offlineMarkdown };
}
