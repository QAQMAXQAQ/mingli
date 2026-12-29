import type { DstPreference } from "../../types";
import type { EngineResult } from "../chinese/jinkoujueEngine";
import { createSeededRng, resolveCastMoment } from "../../utils/seededRandom";

export interface LenormandCard {
  num: number;
  name: string;
  suit: string;
  polarity: "吉" | "中" | "凶";
  keywords: string;
  glyph: string;
}

export const LENORMAND_DECK: LenormandCard[] = [
  { num: 1, name: "骑士", suit: "红心9", polarity: "吉", keywords: "消息、进展、访客、行动力", glyph: "🏇" },
  { num: 2, name: "四叶草", suit: "方块6", polarity: "吉", keywords: "小确幸、契机、短暂好运", glyph: "🍀" },
  { num: 3, name: "帆船", suit: "黑桃10", polarity: "吉", keywords: "远行、贸易、跨界、探索", glyph: "⛵" },
  { num: 4, name: "房屋", suit: "红心K", polarity: "吉", keywords: "家庭、根基、房产、安全感", glyph: "🏠" },
  { num: 5, name: "大树", suit: "红心7", polarity: "中", keywords: "健康、成长、长远积累、缓慢", glyph: "🌳" },
  { num: 6, name: "乌云", suit: "梅花K", polarity: "凶", keywords: "迷雾、困惑、犹豫、短暂波折", glyph: "☁️" },
  { num: 7, name: "灵蛇", suit: "梅花Q", polarity: "凶", keywords: "曲折、诱惑、竞争者、须防暗算", glyph: "🐍" },
  { num: 8, name: "棺木", suit: "方块9", polarity: "凶", keywords: "结束、停滞、转型蜕变、收尾", glyph: "⚰️" },
  { num: 9, name: "花束", suit: "黑桃Q", polarity: "吉", keywords: "礼物、赞美、邀约、美满喜悦", glyph: "💐" },
  { num: 10, name: "镰刀", suit: "方块J", polarity: "凶", keywords: "果断切割、突变、收获、警示", glyph: "⚔️" },
  { num: 11, name: "鞭子", suit: "梅花J", polarity: "凶", keywords: "争执、反复、内耗、高强度推进", glyph: "⚡" },
  { num: 12, name: "飞鸟", suit: "方块7", polarity: "中", keywords: "沟通、议论、短讯、双人协作", glyph: "🕊️" },
  { num: 13, name: "孩童", suit: "黑桃J", polarity: "吉", keywords: "新开始、纯粹、小额起步、好奇", glyph: "🌱" },
  { num: 14, name: "狐狸", suit: "梅花9", polarity: "凶", keywords: "职场谋略、精明、谨防套路", glyph: "🦊" },
  { num: 15, name: "棕熊", suit: "梅花10", polarity: "吉", keywords: "权威、财力、上司、强力庇护", glyph: "🐻" },
  { num: 16, name: "星辰", suit: "红心6", polarity: "吉", keywords: "愿景、灵感、清晰指引、好名声", glyph: "⭐" },
  { num: 17, name: "送子鸟", suit: "红心Q", polarity: "吉", keywords: "变动、迁徙、升级、良性转折", glyph: "🦢" },
  { num: 18, name: "忠犬", suit: "红心10", polarity: "吉", keywords: "挚友、忠诚、贵人支持、信赖", glyph: "🐕" },
  { num: 19, name: "高塔", suit: "黑桃6", polarity: "中", keywords: "机构、边界、独立、长远格局", glyph: "🏛️" },
  { num: 20, name: "花园", suit: "黑桃8", polarity: "吉", keywords: "社交、公开场合、人脉圈层", glyph: "🌺" },
  { num: 21, name: "高山", suit: "梅花8", polarity: "凶", keywords: "阻碍、延迟、考验、须绕道破局", glyph: "⛰️" },
  { num: 22, name: "十字路口", suit: "方块Q", polarity: "中", keywords: "抉择、多选项、分岔与自由", glyph: "🔀" },
  { num: 23, name: "老鼠", suit: "梅花7", polarity: "凶", keywords: "损耗、焦虑、细节漏洞、渐失", glyph: "🐭" },
  { num: 24, name: "爱心", suit: "红心J", polarity: "吉", keywords: "爱意、热忱、和谐、真心投入", glyph: "❤️" },
  { num: 25, name: "指环", suit: "梅花A", polarity: "吉", keywords: "契约、承诺、婚姻、循环合作", glyph: "💍" },
  { num: 26, name: "书本", suit: "方块10", polarity: "中", keywords: "秘密、学习、未公开信息、专业", glyph: "📖" },
  { num: 27, name: "信件", suit: "黑桃7", polarity: "中", keywords: "文件、合同、正式通知、文字往来", glyph: "✉️" },
  { num: 28, name: "绅士", suit: "红心A", polarity: "中", keywords: "核心男性人物 / 理性主导面", glyph: "🎩" },
  { num: 29, name: "淑女", suit: "黑桃A", polarity: "中", keywords: "核心女性人物 / 感性直觉面", glyph: "👑" },
  { num: 30, name: "百合", suit: "黑桃K", polarity: "吉", keywords: "成熟、平静、长辈、细水长流", glyph: "⚜️" },
  { num: 31, name: "太阳", suit: "方块A", polarity: "吉", keywords: "大吉、成功、明朗、能量充沛", glyph: "☀️" },
  { num: 32, name: "月亮", suit: "红心8", polarity: "吉", keywords: "情绪、创意、声誉、潜意识吸引", glyph: "🌙" },
  { num: 33, name: "钥匙", suit: "方块8", polarity: "吉", keywords: "关键解法、突破口、必然成功", glyph: "🔑" },
  { num: 34, name: "鱼群", suit: "方块K", polarity: "吉", keywords: "现金流、丰盛、商业贸易、自由", glyph: "🐟" },
  { num: 35, name: "船锚", suit: "黑桃9", polarity: "吉", keywords: "稳定、长期落定、事业扎根", glyph: "⚓" },
  { num: 36, name: "十字架", suit: "梅花6", polarity: "凶", keywords: "责任、宿命课题、压力与信念", glyph: "✝️" },
];

const SPREAD_META: Record<string, { label: string; positions: string[] }> = {
  three: {
    label: "三牌连读（因果脉络）",
    positions: ["起因 / 现状", "核心 / 过程", "走向 / 结果"],
  },
  five: {
    label: "五牌十字（全维剖析）",
    positions: ["核心主题", "过去影响", "近期趋势", "外在助力", "潜在阻碍"],
  },
  nine: {
    label: "九宫格牌阵（全景推演）",
    positions: [
      "过去·表层", "现在·表层", "未来·表层",
      "过去·核心", "全局中心牌", "未来·核心",
      "过去·根基", "现在·根基", "未来·根基",
    ],
  },
};

function secureShuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  const rand = new Uint32Array(copy.length);
  crypto.getRandomValues(rand);
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = rand[i] % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

let lastLenormandSig = "";

export function drawLenormandOffline(params: {
  question: string;
  spread?: "three" | "five" | "nine";
  seed?: number;
  timestamp?: string;
  cast_timezone?: string;
  dst_preference?: DstPreference;
}): EngineResult {
  const spreadKey = params.spread || "three";
  const meta = SPREAD_META[spreadKey] || SPREAD_META.three;
  const count = meta.positions.length;
  const hasCastTime =
    params.timestamp !== undefined ||
    params.cast_timezone !== undefined ||
    params.dst_preference !== undefined;
  const cm = hasCastTime
    ? resolveCastMoment({
        timestamp: params.timestamp,
        castTimezone: params.cast_timezone,
        dstPreference: params.dst_preference,
      })
    : null;

  let picked: LenormandCard[] = [];
  if (typeof params.seed === "number") {
    const rng = createSeededRng(params.seed);
    picked = rng.shuffle(LENORMAND_DECK).slice(0, count);
  } else {
    let tries = 0;
    do {
      picked = secureShuffle(LENORMAND_DECK).slice(0, count);
      tries += 1;
    } while (picked.map((c) => c.num).join(",") === lastLenormandSig && tries < 6);
    lastLenormandSig = picked.map((c) => c.num).join(",");
  }

  const cards = picked.map((card, idx) => ({
    ...card,
    position: meta.positions[idx],
  }));

  const posCount = cards.filter((c) => c.polarity === "吉").length;
  const negCount = cards.filter((c) => c.polarity === "凶").length;
  const mood =
    posCount > negCount + 1
      ? "整体偏吉，推进阻力较小"
      : negCount > posCount + 1
      ? "整体偏慎，存在明显考验与变量"
      : "吉凶交织，成败取决于关键节点取舍";

  const contextJson: Record<string, unknown> = {
    system: "雷诺曼牌（36 张古典体系）",
    question: params.question,
    ...(cm ? { cast_time: cm.timeStr, cast_timezone: cm.castTimezone, cast_utc_iso: cm.utcIso } : {}),
    spread_key: spreadKey,
    spread: meta.label,
    overall_mood: mood,
    cards,
  };

  const offlineMarkdown = [
    `### 雷诺曼牌 · ${meta.label}`,
    `- **能量基调**：${mood}（吉牌 ${posCount} 张 / 凶牌 ${negCount} 张）`,
    "",
    "| 牌位 | 牌号与名称 | 扑克花色 | 吉凶 | 核心关键词 |",
    "| --- | --- | --- | :---: | --- |",
    ...cards.map(
      (c) => `| ${c.position} | ${c.glyph} **${c.num}. ${c.name}** | ${c.suit} | ${c.polarity} | ${c.keywords} |`
    ),
    "",
    "> 提示：雷诺曼重「相邻牌串联成句」，可点击上方「AI 深度解读」将上述牌组连读出具体事件与时间线。",
  ].join("\n");

  return { contextJson, offlineMarkdown };
}
