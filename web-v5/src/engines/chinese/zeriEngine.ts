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

export function calculateZeriOffline(params: {
  question: string;
  event_type?: string;
  start_date?: string; // YYYY-MM-DD
  days?: number;
}): EngineResult {
  const eventType = params.event_type || "开市";
  const keywords = EVENT_KEYWORDS[eventType] || [eventType];
  const scanDays = Math.min(60, Math.max(14, params.days || 30));

  const baseDate = params.start_date
    ? new Date(`${params.start_date}T12:00:00`)
    : new Date();
  if (Number.isNaN(baseDate.getTime())) baseDate.setTime(Date.now());

  const candidates: AuspiciousDayItem[] = [];

  for (let i = 0; i < scanDays; i += 1) {
    const dt = new Date(baseDate.getTime() + i * 86400000);
    const y = dt.getFullYear();
    const m = dt.getMonth() + 1;
    const d = dt.getDate();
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
      weekday: WEEKDAYS[dt.getDay()],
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
    top_days: topDays,
  };

  const offlineMarkdown = [
    `### 传统择日 · 【${eventType}】精选吉日榜`,
    `- **扫描区间**：${startStr} 至 ${endStr}（未来 ${scanDays} 天）`,
    `- **评定依据**：建除十二神 + 十二黄黑道值神 + 二十八宿吉凶 + 通书宜忌冲煞`,
    "",
    "| 推荐日期 | 农历 / 干支 | 建除 / 黄道 | 二十八宿 | 冲煞提醒 | 评分 |",
    "| --- | --- | --- | --- | --- | :---: |",
    ...topDays.map(
      (item) =>
        `| **${item.date}** (${item.weekday}) | ${item.lunar} · ${item.gan_zhi.split(" ").pop()} | ${item.zhixing} · ${item.tianshen}(${item.tianshen_type}) | ${item.xiu}(${item.xiu_luck}) | ${item.chong_sha} | **${item.score}** (${item.grade}) |`
    ),
    "",
    "> 提示：选定吉日时请避开与本人及核心当事人属相相冲之日；可点击「AI 深度解读」结合本人八字进一步精选吉时。",
  ].join("\n");

  return { contextJson, offlineMarkdown };
}
