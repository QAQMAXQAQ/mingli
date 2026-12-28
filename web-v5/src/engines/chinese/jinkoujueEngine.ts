import { Solar } from "lunar-javascript";
import { createSeededRng, resolveEngineNow } from "../../utils/seededRandom";

export interface EngineResult {
  contextJson: Record<string, unknown>;
  offlineMarkdown: string;
}

const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"] as const;
const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"] as const;

const STEM_WX: Record<string, string> = {
  甲: "木", 乙: "木", 丙: "火", 丁: "火", 戊: "土",
  己: "土", 庚: "金", 辛: "金", 壬: "水", 癸: "水",
};
const BRANCH_WX: Record<string, string> = {
  子: "水", 丑: "土", 寅: "木", 卯: "木", 辰: "土", 巳: "火",
  午: "火", 未: "土", 申: "金", 酉: "金", 戌: "土", 亥: "水",
};
const BRANCH_YINYANG: Record<string, "阳" | "阴"> = {
  子: "阳", 寅: "阳", 辰: "阳", 午: "阳", 申: "阳", 戌: "阳",
  丑: "阴", 卯: "阴", 巳: "阴", 未: "阴", 酉: "阴", 亥: "阴",
};

const TWELVE_GENERALS = [
  { name: "贵人", branch: "丑", wx: "土", nature: "吉", meaning: "尊长贵助、权威主事" },
  { name: "腾蛇", branch: "巳", wx: "火", nature: "凶", meaning: "虚惊怪异、缠绕口舌" },
  { name: "朱雀", branch: "午", wx: "火", nature: "中", meaning: "文书信息、口舌是非" },
  { name: "六合", branch: "卯", wx: "木", nature: "吉", meaning: "合作交易、婚姻和合" },
  { name: "勾陈", branch: "辰", wx: "土", nature: "凶", meaning: "田土官司、迟滞牵扯" },
  { name: "青龙", branch: "寅", wx: "木", nature: "吉", meaning: "财帛喜庆、进取升迁" },
  { name: "天空", branch: "戌", wx: "土", nature: "凶", meaning: "虚诈落空、奴仆契约" },
  { name: "白虎", branch: "申", wx: "金", nature: "凶", meaning: "血光刚猛、变动催促" },
  { name: "太常", branch: "未", wx: "土", nature: "吉", meaning: "衣禄宴会、平稳顺遂" },
  { name: "玄武", branch: "子", wx: "水", nature: "凶", meaning: "暗昧失脱、私情隐秘" },
  { name: "太阴", branch: "酉", wx: "金", nature: "吉", meaning: "阴私贵助、暗中成事" },
  { name: "天后", branch: "亥", wx: "水", nature: "吉", meaning: "恩泽庇佑、柔顺得助" },
];

// 日干昼/夜贵人地支（经典歌诀：甲戊庚牛羊，乙己鼠猴乡，丙丁猪鸡位，壬癸蛇兔藏，六辛逢马虎）
const GUI_REN_MAP: Record<string, [string, string]> = {
  甲: ["丑", "未"], 戊: ["丑", "未"], 庚: ["丑", "未"],
  乙: ["子", "申"], 己: ["子", "申"],
  丙: ["亥", "酉"], 丁: ["亥", "酉"],
  壬: ["巳", "卯"], 癸: ["巳", "卯"],
  辛: ["午", "寅"],
};

// 月将（按公历月份近似中气换将）
const MONTH_JIANG = ["子", "亥", "戌", "酉", "申", "未", "午", "巳", "辰", "卯", "寅", "丑"];

// 五鼠遁元起人元天干
const WU_SHU_START: Record<string, number> = {
  甲: 0, 己: 0, 乙: 2, 庚: 2, 丙: 4, 辛: 4, 丁: 6, 壬: 6, 戊: 8, 癸: 8,
};

const WX_GEN: Record<string, string> = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
const WX_KE: Record<string, string> = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };

function secureRandInt(maxExclusive: number): number {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] % maxExclusive;
}

function relationLabel(aWx: string, bWx: string): string {
  if (aWx === bWx) return "比和";
  if (WX_GEN[aWx] === bWx) return "相生（上生下）";
  if (WX_GEN[bWx] === aWx) return "受生（下生上）";
  if (WX_KE[aWx] === bWx) return "相克（上克下）";
  if (WX_KE[bWx] === aWx) return "受克（下克上）";
  return "平";
}

let lastJinkouSig = "";

export function castJinkoujueOffline(params: {
  question: string;
  cast_mode?: "random" | "time" | "number";
  manual_input?: string;
  timestamp?: string;
  seed?: number;
}): EngineResult {
  const mode = params.cast_mode || "random";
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
  const lunar = solar.getLunar();
  const ec = lunar.getEightChar();

  const dayGZ = ec.getDay();
  const dayStem = dayGZ[0] || "甲";
  const timeGZ = ec.getTime();
  const timeBranch = timeGZ[1] || "子";
  const sizhu = `${ec.getYear()} ${ec.getMonth()} ${dayGZ} ${timeGZ}`;

  // 1. 定地分（随机活时 / 当前正时 / 报数）
  let difenIdx = 0;
  let randomHourIdx = 0;
  let sourceLabel = "";
  if (mode === "number" && params.manual_input?.trim()) {
    const num = Math.max(1, parseInt(params.manual_input.replace(/\D/g, ""), 10) || 1);
    difenIdx = (num - 1) % 12;
    sourceLabel = `报数起课（数 ${num} → 地分 ${BRANCHES[difenIdx]}）`;
  } else if (mode === "time") {
    difenIdx = BRANCHES.indexOf(timeBranch as (typeof BRANCHES)[number]);
    if (difenIdx < 0) difenIdx = 0;
    sourceLabel = `当前正时起课（${timeBranch}时 → 地分 ${BRANCHES[difenIdx]}）`;
  } else if (rng) {
    difenIdx = rng.nextInt(12);
    randomHourIdx = rng.nextInt(12);
    sourceLabel = `固定种子活时起课（活时 ${BRANCHES[randomHourIdx]} · 地分 ${BRANCHES[difenIdx]}）`;
  } else {
    // 真随机活时，防止连续两次同地分同将神
    let tries = 0;
    let randHourIdx = secureRandInt(12);
    do {
      difenIdx = secureRandInt(12);
      randHourIdx = secureRandInt(12);
      tries += 1;
    } while (`${difenIdx}-${randHourIdx}` === lastJinkouSig && tries < 6);
    lastJinkouSig = `${difenIdx}-${randHourIdx}`;
    randomHourIdx = randHourIdx;
    sourceLabel = `真随机活时起课（活时 ${BRANCHES[randHourIdx]} · 地分 ${BRANCHES[difenIdx]}）`;
  }

  const difenBranch = BRANCHES[difenIdx];
  const difenWx = BRANCH_WX[difenBranch];

  // 2. 定月将与将神（月将加占时，顺数至地分）
  const yueJiangBranch = MONTH_JIANG[now.getMonth()];
  const yueJiangIdx = BRANCHES.indexOf(yueJiangBranch as (typeof BRANCHES)[number]);
  const hourIdx = mode === "random"
    ? randomHourIdx
    : Math.max(0, BRANCHES.indexOf(timeBranch as (typeof BRANCHES)[number]));
  const jiangShenIdx = (yueJiangIdx + (difenIdx - hourIdx + 12)) % 12;
  const jiangShenBranch = BRANCHES[jiangShenIdx];
  const jiangShenWx = BRANCH_WX[jiangShenBranch];

  // 3. 定贵神（昼夜贵人起例，亥至辰顺、巳至戌逆）
  const isDay = now.getHours() >= 6 && now.getHours() < 18;
  const [dayGui, nightGui] = GUI_REN_MAP[dayStem] || ["丑", "未"];
  const guiStartBranch = isDay ? dayGui : nightGui;
  const guiStartIdx = BRANCHES.indexOf(guiStartBranch as (typeof BRANCHES)[number]);
  const isForward = ["亥", "子", "丑", "寅", "卯", "辰"].includes(guiStartBranch);
  const steps = isForward
    ? (difenIdx - guiStartIdx + 12) % 12
    : (guiStartIdx - difenIdx + 12) % 12;
  const guiShen = TWELVE_GENERALS[steps % 12];

  // 4. 五鼠遁元起人元（日干遁至地分）
  const stemStart = WU_SHU_START[dayStem] ?? 0;
  const renYuanStem = STEMS[(stemStart + difenIdx) % 10];
  const renYuanWx = STEM_WX[renYuanStem];

  // 5. 定用爻（金口诀核心：三阴一阳以阳为用，三阳一阴以阴为用，纯阴纯阳以将神/贵神为用）
  const yinyangList = [
    { pos: "人元", yy: STEMS.indexOf(renYuanStem) % 2 === 0 ? "阳" : "阴" },
    { pos: "贵神", yy: BRANCH_YINYANG[guiShen.branch] },
    { pos: "将神", yy: BRANCH_YINYANG[jiangShenBranch] },
    { pos: "地分", yy: BRANCH_YINYANG[difenBranch] },
  ];
  const yangCount = yinyangList.filter((x) => x.yy === "阳").length;
  let yongYao = "将神（主事核心）";
  if (yangCount === 1) {
    yongYao = `${yinyangList.find((x) => x.yy === "阳")?.pos}（三阴一阳，以阳为用）`;
  } else if (yangCount === 3) {
    yongYao = `${yinyangList.find((x) => x.yy === "阴")?.pos}（三阳一阴，以阴为用）`;
  } else if (yangCount === 2) {
    yongYao = "二阴二阳，以将神与贵神参断";
  }

  const keRelations = [
    `人元(${renYuanStem}${renYuanWx}) 与 贵神(${guiShen.name}${guiShen.wx})：${relationLabel(renYuanWx, guiShen.wx)}`,
    `贵神(${guiShen.name}${guiShen.wx}) 与 将神(${jiangShenBranch}${jiangShenWx})：${relationLabel(guiShen.wx, jiangShenWx)}`,
    `将神(${jiangShenBranch}${jiangShenWx}) 与 地分(${difenBranch}${difenWx})：${relationLabel(jiangShenWx, difenWx)}`,
    `人元(${renYuanStem}${renYuanWx}) 与 地分(${difenBranch}${difenWx})：${relationLabel(renYuanWx, difenWx)}`,
  ];

  const fourPositions = [
    { position: "人元", symbol: renYuanStem, element: renYuanWx, role: "外象、主客天时与事体表象" },
    { position: "贵神", symbol: `${guiShen.name}（${guiShen.branch}）`, element: guiShen.wx, role: `${guiShen.nature}神 · ${guiShen.meaning}` },
    { position: "将神", symbol: jiangShenBranch, element: jiangShenWx, role: "内情核心、财禄主事与成败枢机" },
    { position: "地分", symbol: difenBranch, element: difenWx, role: "根基方位、事体落脚点与终局" },
  ];

  const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  const contextJson: Record<string, unknown> = {
    system: "大六壬金口诀",
    question: params.question,
    time: timeStr,
    sizhu,
    source: sourceLabel,
    yue_jiang: `${yueJiangBranch}将`,
    gui_ren_mode: isDay ? `昼贵（${dayGui}）` : `夜贵（${nightGui}）`,
    yong_yao: yongYao,
    four_positions: fourPositions,
    relations: keRelations,
  };

  const offlineMarkdown = [
    "### 大六壬金口诀 · 离线立课结果",
    `- **起课时间**：${timeStr}（四柱：${sizhu}）`,
    `- **起课方式**：${sourceLabel} · 月将：${yueJiangBranch}将`,
    `- **课体用爻**：${yongYao}`,
    "",
    "| 四位 | 干支 / 神将 | 五行 | 象意定位 |",
    "| --- | --- | --- | --- |",
    ...fourPositions.map((p) => `| ${p.position} | **${p.symbol}** | ${p.element} | ${p.role} |`),
    "",
    "#### 四位生克关系",
    ...keRelations.map((r) => `- ${r}`),
    "",
    "> 提示：以上为本地离线立课结果，可点击上方「AI 深度解读」或「生成 AI 提示词」结合《大六壬金口诀》原典精断应期与应对策略。",
  ].join("\n");

  return { contextJson, offlineMarkdown };
}
