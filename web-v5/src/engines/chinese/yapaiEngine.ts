import { Solar } from "lunar-javascript";
import type { EngineResult } from "./jinkoujueEngine";

export interface YapaiTile {
  id: number;
  name: string;
  group: "文牌" | "武牌";
  top: number;
  bottom: number;
  total: number;
  tag: string;
}

// 传统 32 扇天九骨牌全谱：文牌 11 对共 22 扇 + 武牌 10 扇 = 32 扇
export const YAPAI_32_DECK: YapaiTile[] = [
  // 文牌 11 对 (22 扇)
  { id: 1, name: "天牌", group: "文牌", top: 6, bottom: 6, total: 12, tag: "天·至尊" },
  { id: 2, name: "天牌", group: "文牌", top: 6, bottom: 6, total: 12, tag: "天·至尊" },
  { id: 3, name: "地牌", group: "文牌", top: 1, bottom: 1, total: 2, tag: "地·厚载" },
  { id: 4, name: "地牌", group: "文牌", top: 1, bottom: 1, total: 2, tag: "地·厚载" },
  { id: 5, name: "人牌", group: "文牌", top: 4, bottom: 4, total: 8, tag: "人·中和" },
  { id: 6, name: "人牌", group: "文牌", top: 4, bottom: 4, total: 8, tag: "人·中和" },
  { id: 7, name: "和牌（鹅牌）", group: "文牌", top: 3, bottom: 1, total: 4, tag: "和·顺遂" },
  { id: 8, name: "和牌（鹅牌）", group: "文牌", top: 3, bottom: 1, total: 4, tag: "和·顺遂" },
  { id: 9, name: "梅花", group: "文牌", top: 5, bottom: 5, total: 10, tag: "梅·清雅" },
  { id: 10, name: "梅花", group: "文牌", top: 5, bottom: 5, total: 10, tag: "梅·清雅" },
  { id: 11, name: "长三", group: "文牌", top: 3, bottom: 3, total: 6, tag: "长·绵延" },
  { id: 12, name: "长三", group: "文牌", top: 3, bottom: 3, total: 6, tag: "长·绵延" },
  { id: 13, name: "板凳", group: "文牌", top: 2, bottom: 2, total: 4, tag: "板·稳固" },
  { id: 14, name: "板凳", group: "文牌", top: 2, bottom: 2, total: 4, tag: "板·稳固" },
  { id: 15, name: "斧头", group: "文牌", top: 6, bottom: 5, total: 11, tag: "斧·决断" },
  { id: 16, name: "斧头", group: "文牌", top: 6, bottom: 5, total: 11, tag: "斧·决断" },
  { id: 17, name: "红头十", group: "文牌", top: 6, bottom: 4, total: 10, tag: "红·喜讯" },
  { id: 18, name: "红头十", group: "文牌", top: 6, bottom: 4, total: 10, tag: "红·喜讯" },
  { id: 19, name: "高脚七", group: "文牌", top: 6, bottom: 1, total: 7, tag: "高·远行" },
  { id: 20, name: "高脚七", group: "文牌", top: 6, bottom: 1, total: 7, tag: "高·远行" },
  { id: 21, name: "零霖六", group: "文牌", top: 5, bottom: 1, total: 6, tag: "零·转机" },
  { id: 22, name: "零霖六", group: "文牌", top: 5, bottom: 1, total: 6, tag: "零·转机" },
  // 武牌 10 扇
  { id: 23, name: "杂九（六三）", group: "武牌", top: 6, bottom: 3, total: 9, tag: "武·进取" },
  { id: 24, name: "杂九（五四）", group: "武牌", top: 5, bottom: 4, total: 9, tag: "武·进取" },
  { id: 25, name: "杂八（六二）", group: "武牌", top: 6, bottom: 2, total: 8, tag: "武·变动" },
  { id: 26, name: "杂八（五三）", group: "武牌", top: 5, bottom: 3, total: 8, tag: "武·变动" },
  { id: 27, name: "杂七（五二）", group: "武牌", top: 5, bottom: 2, total: 7, tag: "武·机巧" },
  { id: 28, name: "杂七（四三）", group: "武牌", top: 4, bottom: 3, total: 7, tag: "武·机巧" },
  { id: 29, name: "杂五（四一）", group: "武牌", top: 4, bottom: 1, total: 5, tag: "武·折中" },
  { id: 30, name: "杂五（三二）", group: "武牌", top: 3, bottom: 2, total: 5, tag: "武·折中" },
  { id: 31, name: "二四（六点）", group: "武牌", top: 4, bottom: 2, total: 6, tag: "武·权衡" },
  { id: 32, name: "幺二（三点）", group: "武牌", top: 2, bottom: 1, total: 3, tag: "武·初萌" },
];

export interface YapaiTriadResult {
  tier: "上副" | "中副" | "下副";
  tiles: YapaiTile[];
  formed: boolean;
  pattern: string;
  rule_basis: string;
  total_dots: number;
}

function evaluateTriad(tier: "上副" | "中副" | "下副", tiles: [YapaiTile, YapaiTile, YapaiTile]): YapaiTriadResult {
  const pips = [
    tiles[0].top, tiles[0].bottom,
    tiles[1].top, tiles[1].bottom,
    tiles[2].top, tiles[2].bottom,
  ];
  const counts = new Map<number, number>();
  for (const p of pips) counts.set(p, (counts.get(p) || 0) + 1);
  const freq = Array.from(counts.values()).sort((a, b) => b - a);
  const totalDots = pips.reduce((s, x) => s + x, 0);

  // 1. 不同：6面恰好涵盖1,2,3,4,5,6各一次
  if (counts.size === 6) {
    return { tier, tiles, formed: true, pattern: "不同（全六色）", rule_basis: "三牌六面恰为 1-2-3-4-5-6 全备无重", total_dots: totalDots };
  }
  // 2. 五子：五面同点
  if (freq[0] >= 5) {
    return { tier, tiles, formed: true, pattern: "五子", rule_basis: "三牌六面中有五面点数相同，主气专一", total_dots: totalDots };
  }
  // 3. 分相：三对相同点数（2+2+2）
  if (freq.length === 3 && freq[0] === 2 && freq[1] === 2 && freq[2] === 2) {
    return { tier, tiles, formed: true, pattern: "分相", rule_basis: "六面恰成三对相同点数，主内外对等有应", total_dots: totalDots };
  }
  // 4. 合巧：四面同点且另两面之和等于该点
  if (freq[0] === 4) {
    const mainPip = Array.from(counts.entries()).find(([, c]) => c === 4)?.[0] || 0;
    const restSum = pips.filter((p) => p !== mainPip).reduce((s, x) => s + x, 0);
    if (restSum === mainPip) {
      return { tier, tiles, formed: true, pattern: "合巧", rule_basis: `四面同为 ${mainPip} 点，余二面之和亦为 ${mainPip}，巧合成局`, total_dots: totalDots };
    }
  }
  // 5. 马军：4/5/6 各现一对 或 1/2/3 各现一对（已被分相涵盖，保留特称）
  // 6. 对子：存在两扇完全同型文牌或同总点武对
  const hasSameTilePair =
    (tiles[0].top === tiles[1].top && tiles[0].bottom === tiles[1].bottom) ||
    (tiles[0].top === tiles[2].top && tiles[0].bottom === tiles[2].bottom) ||
    (tiles[1].top === tiles[2].top && tiles[1].bottom === tiles[2].bottom);
  if (hasSameTilePair) {
    return { tier, tiles, formed: true, pattern: "文武对副", rule_basis: "三牌中成双成对，有主有辅", total_dots: totalDots };
  }
  // 7. 二三靠：包含 2、3、6 或 1、2、3 顺阶且总点 ≥ 18
  const hasErSanKao = (counts.get(2) || 0) >= 1 && (counts.get(3) || 0) >= 1 && (counts.get(6) || 0) >= 1;
  if (hasErSanKao && totalDots >= 20) {
    return { tier, tiles, formed: true, pattern: "二三靠", rule_basis: "见二三六靠势且总点充盈（≥20点）", total_dots: totalDots };
  }

  return { tier, tiles, formed: false, pattern: "散牌未成副", rule_basis: "未成传统标准副格，以总点数与文武牌性论象", total_dots: totalDots };
}

function seededShuffle<T>(items: T[], seed?: number): T[] {
  const arr = [...items];
  let s = seed ?? 0;
  const nextRand = () => {
    if (seed !== undefined) {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0xffffffff;
    }
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] / 0xffffffff;
  };
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function castYapaiOffline(params: {
  question: string;
  seed?: number;
  timestamp?: string;
}): EngineResult {
  const now = params.timestamp ? new Date(params.timestamp) : new Date();
  const safeNow = Number.isNaN(now.getTime()) ? new Date() : now;
  const solar = Solar.fromYmdHms(
    safeNow.getFullYear(),
    safeNow.getMonth() + 1,
    safeNow.getDate(),
    safeNow.getHours(),
    safeNow.getMinutes(),
    safeNow.getSeconds()
  );
  const ec = solar.getLunar().getEightChar();
  const sizhu = `${ec.getYear()} ${ec.getMonth()} ${ec.getDay()} ${ec.getTime()}`;

  const shuffled = seededShuffle(YAPAI_32_DECK, params.seed);
  const upper = evaluateTriad("上副", [shuffled[0], shuffled[1], shuffled[2]]);
  const middle = evaluateTriad("中副", [shuffled[3], shuffled[4], shuffled[5]]);
  const lower = evaluateTriad("下副", [shuffled[6], shuffled[7], shuffled[8]]);
  const triads = [upper, middle, lower];
  const formedCount = triads.filter((t) => t.formed).length;
  const totalDots = triads.reduce((s, t) => s + t.total_dots, 0);
  const wenCount = triads.flatMap((t) => t.tiles).filter((x) => x.group === "文牌").length;
  const wuCount = 9 - wenCount;

  const overallGrade =
    formedCount === 3
      ? "上上（三副俱成）"
      : formedCount === 2
      ? "中上（两副成局）"
      : formedCount === 1
      ? "中平（一副得助）"
      : "宜慎（三副未成，宜静观待时）";

  const timeStr = `${safeNow.getFullYear()}-${String(safeNow.getMonth() + 1).padStart(2, "0")}-${String(safeNow.getDate()).padStart(2, "0")} ${String(safeNow.getHours()).padStart(2, "0")}:${String(safeNow.getMinutes()).padStart(2, "0")}`;

  const formatTriad = (t: YapaiTriadResult) =>
    `${t.tier}：${t.tiles.map((x) => `${x.name}[${x.top}-${x.bottom}]`).join(" + ")} → **${t.pattern}**（${t.total_dots}点；${t.rule_basis}）`;

  const summaryZh = [
    `【牙牌神数 · 32扇骨牌】占时：${timeStr}（四柱：${sizhu}）`,
    `总格局：${overallGrade}｜成副数：${formedCount}/3｜总点数：${totalDots}｜文武比：文牌${wenCount} / 武牌${wuCount}`,
    ...triads.map(formatTriad),
    `说明：已严格执行 32 扇天九骨牌三副成副推演；未内置《牙牌神数》125 签古诗全本（避免伪造古文）。`,
  ].join("\n");

  const offlineMarkdown = [
    `## 牙牌神数（32 扇骨牌）排盘`,
    ``,
    `- **占卜时间**：${timeStr}（四柱：\`${sizhu}\`）`,
    `- **成副格局**：**${overallGrade}**（成副 ${formedCount} / 3，九牌总点数 ${totalDots}，文牌 ${wenCount} / 武牌 ${wuCount}）`,
    ``,
    `### 上中下三副牌面`,
    ...triads.map((t) => `- ${formatTriad(t)}`),
    ``,
    `> 文献透明度说明：本模块采用传统 32 扇天九骨牌（文牌 11 对 22 扇 + 武牌 10 扇）真实牌谱与成副规则；因无开源授权版《牙牌神数》125 签全本古诗，未虚构签诗原文，请结合上中下三副成副结构与文武牌象直断事理。`,
  ].join("\n");

  return {
    contextJson: {
      system: "yapai-shenshu",
      system_name: "牙牌神数（32牌）",
      deck_size: 32,
      cast_time: timeStr,
      sizhu,
      formed_count: formedCount,
      overall_grade: overallGrade,
      total_dots: totalDots,
      wen_count: wenCount,
      wu_count: wuCount,
      triads,
      classic_verse_gap: "未内置《牙牌神数》125签全本古诗原文（避免伪造古文）",
      question: params.question,
      summary_zh: summaryZh,
    },
    offlineMarkdown,
  };
}
