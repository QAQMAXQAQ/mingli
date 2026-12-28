import { Solar } from "lunar-javascript";
import { createSeededRng, resolveEngineNow } from "../../utils/seededRandom";
import type { EngineResult } from "./jinkoujueEngine";

interface LingqiHex {
  name: string;
  grade: "上上" | "上吉" | "中吉" | "中平" | "中下" | "下凶";
  verse: string;
  meaning: string;
}

// 经典灵棋经代表卦名表（覆盖上中下 0..4 全部 125 组合，核心名卦取自《灵棋经》原典）
const CLASSIC_LINGQI: Record<string, LingqiHex> = {
  "1-1-1": { name: "大通卦", grade: "上上", verse: "纯一不杂，天地初开；百事通达，贵人自来。", meaning: "一上、一中、一下，三才俱备，象征起步顺遂、气运通泰。" },
  "1-1-2": { name: "渐泰卦", grade: "上吉", verse: "登高自卑，行远自迩；渐入佳境，福禄绵延。", meaning: "根基渐厚，事情循序渐进，忌急躁冒进。" },
  "1-1-3": { name: "吉庆卦", grade: "上吉", verse: "喜气盈门，和风拂柳；所求遂意，利见大人。", meaning: "人缘和合，有意外喜讯或合作机缘。" },
  "1-1-4": { name: "富盛卦", grade: "上上", verse: "仓廪实足，百川归海；财源广进，宜守正道。", meaning: "下棋满盛，财帛丰厚，利于正业积累与置产。" },
  "1-2-1": { name: "大成卦", grade: "上上", verse: "中正平和，功业可期；谋望得助，水到渠成。", meaning: "中棋得位，贵人从中斡旋，大事可成。" },
  "1-2-2": { name: "升腾卦", grade: "上吉", verse: "潜龙出渊，扶摇直上；乘势而起，名利双收。", meaning: "运势由平转升，适合把握晋升、转型窗口。" },
  "1-3-1": { name: "福祥卦", grade: "上吉", verse: "天赐嘉祥，百忧冰释；稳中求进，自有后福。", meaning: "困境渐解，宜保持定力，静候佳音。" },
  "2-1-1": { name: "辟地卦", grade: "中吉", verse: "拓土开疆，先劳后逸；勤勉耕耘，终见丰收。", meaning: "前期多劳碌，只要方向明确，必有回报。" },
  "2-2-1": { name: "慎德卦", grade: "中吉", verse: "君子修身，慎终如始；守正不阿，可免后患。", meaning: "宜重信誉与合规，切忌投机取巧。" },
  "2-2-2": { name: "咸亨卦", grade: "上上", verse: "阴阳调和，上下同心；无往不利，万事咸亨。", meaning: "上中下均衡各二，最得中和之道，诸事顺畅。" },
  "2-3-2": { name: "安泰卦", grade: "上吉", verse: "风平浪静，舟行顺水；安居乐业，无惊无险。", meaning: "局势平稳安康，适合稳健推进长期计划。" },
  "3-1-1": { name: "明辨卦", grade: "中平", verse: "明镜高悬，是非自见；勿听浮言，当机立断。", meaning: "信息繁杂，需以事实为据，果断取舍。" },
  "3-2-1": { name: "扶衰卦", grade: "中吉", verse: "枯木逢春，危中有救；得遇良友，转危为安。", meaning: "虽有波折，但有外援相扶，终能化险为夷。" },
  "3-3-3": { name: "盈满卦", grade: "上吉", verse: "三阳开泰，盛极宜谦；持盈保泰，福泽长存。", meaning: "气势正旺，宜见好就收、居安思危。" },
  "4-1-1": { name: "高危卦", grade: "中下", verse: "登高履薄，慎防失足；退步留余，方可无虞。", meaning: "上重下轻，目标过高而根基未稳，宜先夯实基础。" },
  "4-2-2": { name: "强盛卦", grade: "上吉", verse: "天时得助，气贯长虹；大展宏图，谨防骄躁。", meaning: "天时势强，利于突破僵局，切忌刚愎自用。" },
  "4-4-4": { name: "纯阳大成卦", grade: "上上", verse: "十二纯阳，干坤朗照；气运鼎盛，慎守谦冲。", meaning: "十二枚棋子全现字面，极罕见之盛象，主大事定鼎，亦忌盛极而衰。" },
  "0-0-0": { name: "纯阴潜藏卦", grade: "下凶", verse: "潜龙勿用，云雾未开；静守待时，切忌妄动。", meaning: "十二枚皆背，时机未熟，宜韬光养晦、暂缓重大决策。" },
};

const TIER_NAMES = ["潜", "初", "和", "盛", "极"];
const COMBINED_THEMES: Array<{ grade: LingqiHex["grade"]; nameSuffix: string; verse: string; meaning: string }> = [
  { grade: "下凶", nameSuffix: "闭塞", verse: "云遮明月，道阻且长；宜守不宜进，静待转机。", meaning: "当前阻力较重，资源尚未聚齐，宜收缩防线、查漏补缺。" },
  { grade: "中下", nameSuffix: "微滞", verse: "舟行逆水，进退维谷；莫争一时利，退一步海阔。", meaning: "进展偏慢或暗藏变量，宜耐心沟通，避免硬碰硬。" },
  { grade: "中平", nameSuffix: "守常", verse: "平湖秋月，波澜不惊；循规蹈矩，稳步前行。", meaning: "平顺无大碍，亦无暴利，按既有节奏执行即可。" },
  { grade: "中吉", nameSuffix: "渐明", verse: "拨云见日，柳暗花明；勤力耕耘，必有所得。", meaning: "前途渐明，经过一番努力后可见实质性进展。" },
  { grade: "上吉", nameSuffix: "通泰", verse: "顺风扬帆，贵人提携；谋事可成，吉庆相随。", meaning: "天时地利人和皆有助力，适合果断推进关键事项。" },
  { grade: "上上", nameSuffix: "大昌", verse: "紫气东来，百福骈臻；乘时而动，功成名就。", meaning: "大吉之象，气势畅通无阻，所谋多能如愿以偿。" },
];

function secureCoinBit(): 0 | 1 {
  const arr = new Uint8Array(1);
  crypto.getRandomValues(arr);
  return (arr[0] & 1) as 0 | 1;
}

function tossFourChess(bitFn: () => 0 | 1 = secureCoinBit): { count: number; faces: boolean[] } {
  const faces = [bitFn() === 1, bitFn() === 1, bitFn() === 1, bitFn() === 1];
  const count = faces.filter(Boolean).length;
  return { count, faces };
}

function resolveLingqiHex(top: number, mid: number, bot: number): LingqiHex {
  const key = `${top}-${mid}-${bot}`;
  if (CLASSIC_LINGQI[key]) return CLASSIC_LINGQI[key];

  // 按三才均衡度与总阳数（0..12）系统定卦名与吉凶
  const total = top + mid + bot;
  const balanced = Math.abs(top - mid) <= 1 && Math.abs(mid - bot) <= 1;
  const zeroCount = [top, mid, bot].filter((x) => x === 0).length;

  let tierIdx = 2;
  if (zeroCount >= 2 || total <= 2) tierIdx = 0;
  else if (zeroCount === 1 && total <= 5) tierIdx = 1;
  else if (balanced && total >= 6 && total <= 10) tierIdx = 4;
  else if (total >= 9 && zeroCount === 0) tierIdx = 5;
  else if (total >= 5 && zeroCount === 0) tierIdx = 3;
  else tierIdx = 2;

  const base = COMBINED_THEMES[tierIdx];
  const name = `${TIER_NAMES[top]}${TIER_NAMES[mid]}${base.nameSuffix}卦`;
  const balanceNote =
    top > bot + 2
      ? "上强下弱，宜先固根基。"
      : bot > top + 2
      ? "根基厚实，宜借势发力。"
      : mid === 0
      ? "中爻空缺，沟通协调尤为关键。"
      : "三才呼应，顺势而为即可。";

  return {
    name,
    grade: base.grade,
    verse: base.verse,
    meaning: `${base.meaning}${balanceNote}`,
  };
}

let lastLingqiSig = "";

export function castLingqijingOffline(params: {
  question: string;
  timestamp?: string;
  seed?: number;
}): EngineResult {
  const rng = typeof params.seed === "number" ? createSeededRng(params.seed) : null;
  const now = resolveEngineNow(params.timestamp);
  const solar = Solar.fromYmdHms(
    now.getFullYear(),
    now.getMonth() + 1,
    now.getDate(),
    now.getHours(),
    now.getMinutes(),
    now.getSeconds()
  );
  const ec = solar.getLunar().getEightChar();
  const sizhu = `${ec.getYear()} ${ec.getMonth()} ${ec.getDay()} ${ec.getTime()}`;

  let top: { count: number; faces: boolean[] };
  let mid: { count: number; faces: boolean[] };
  let bot: { count: number; faces: boolean[] };
  if (rng) {
    top = tossFourChess(rng.nextBit);
    mid = tossFourChess(rng.nextBit);
    bot = tossFourChess(rng.nextBit);
  } else {
    top = tossFourChess();
    mid = tossFourChess();
    bot = tossFourChess();
    let tries = 0;
    while (`${top.count}-${mid.count}-${bot.count}` === lastLingqiSig && tries < 6) {
      top = tossFourChess();
      mid = tossFourChess();
      bot = tossFourChess();
      tries += 1;
    }
    lastLingqiSig = `${top.count}-${mid.count}-${bot.count}`;
  }

  const hex = resolveLingqiHex(top.count, mid.count, bot.count);
  const hexIndex = top.count * 25 + mid.count * 5 + bot.count + 1; // 1..125
  const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  const contextJson: Record<string, unknown> = {
    system: "灵棋经",
    question: params.question,
    time: timeStr,
    sizhu,
    hex_index: hexIndex,
    code: `${top.count}上 ${mid.count}中 ${bot.count}下`,
    hex_name: hex.name,
    grade: hex.grade,
    verse: hex.verse,
    meaning: hex.meaning,
    tiers: [
      { label: "上棋（天时）", count: top.count, faces: top.faces, glyph: "上" },
      { label: "中棋（人和）", count: mid.count, faces: mid.faces, glyph: "中" },
      { label: "下棋（地利）", count: bot.count, faces: bot.faces, glyph: "下" },
    ],
  };

  const renderChess = (faces: boolean[], glyph: string) =>
    faces.map((f) => (f ? `【${glyph}】` : "【○】")).join(" ");

  const offlineMarkdown = [
    "### 东方朔《灵棋经》· 离线投棋结果",
    `- **起占时间**：${timeStr}（${sizhu}）`,
    `- **所获卦象**：第 ${hexIndex} 象 · **${hex.name}**（**${hex.grade}**）`,
    `- **棋子组合**：**${top.count} 上 · ${mid.count} 中 · ${bot.count} 下**`,
    "",
    "| 三才棋位 | 投掷棋面（字面为阳 / ○为背） | 现字数 |",
    "| --- | --- | :---: |",
    `| 上棋（天时） | ${renderChess(top.faces, "上")} | ${top.count} |`,
    `| 中棋（人和） | ${renderChess(mid.faces, "中")} | ${mid.count} |`,
    `| 下棋（地利） | ${renderChess(bot.faces, "下")} | ${bot.count} |`,
    "",
    `> **古韵签诗**：「${hex.verse}」`,
    `> **象意简断**：${hex.meaning}`,
    "",
    "> 提示：藏书阁已收录公版《灵棋经》全本，可点击上方「AI 深度解读」结合所问事项细解天时、人和、地利三层动向。",
  ].join("\n");

  return { contextJson, offlineMarkdown };
}
