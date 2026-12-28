import { Solar } from "lunar-javascript";
import { createSeededRng } from "../../utils/seededRandom";
import type { EngineResult } from "./jinkoujueEngine";

export interface TrigramMeta {
  id: number; // 先天数 1..8 (乾1兑2离3震4巽5坎6艮7坤8)
  name: string;
  symbol: string;
  wx: string;
  yinyang: "阳" | "阴";
  luoshu: number; // 后天洛书宫位 1..9
  direction: string;
  nature: string;
  bits: [0 | 1, 0 | 1, 0 | 1]; // [初爻, 中爻, 上爻]
}

export const TRIGRAMS: TrigramMeta[] = [
  { id: 1, name: "乾", symbol: "☰", wx: "金", yinyang: "阳", luoshu: 6, direction: "西北", nature: "天·刚健", bits: [1, 1, 1] },
  { id: 2, name: "兑", symbol: "☱", wx: "金", yinyang: "阴", luoshu: 7, direction: "正西", nature: "泽·喜悦", bits: [1, 1, 0] },
  { id: 3, name: "离", symbol: "☲", wx: "火", yinyang: "阴", luoshu: 9, direction: "正南", nature: "火·明丽", bits: [1, 0, 1] },
  { id: 4, name: "震", symbol: "☳", wx: "木", yinyang: "阳", luoshu: 3, direction: "正东", nature: "雷·动发", bits: [1, 0, 0] },
  { id: 5, name: "巽", symbol: "☴", wx: "木", yinyang: "阴", luoshu: 4, direction: "东南", nature: "风·入顺", bits: [0, 1, 1] },
  { id: 6, name: "坎", symbol: "☵", wx: "水", yinyang: "阳", luoshu: 1, direction: "正北", nature: "水·险陷", bits: [0, 1, 0] },
  { id: 7, name: "艮", symbol: "☶", wx: "土", yinyang: "阳", luoshu: 8, direction: "东北", nature: "山·止蓄", bits: [0, 0, 1] },
  { id: 8, name: "坤", symbol: "☷", wx: "土", yinyang: "阴", luoshu: 2, direction: "西南", nature: "地·厚载", bits: [0, 0, 0] },
];

const BY_BITS = new Map<string, TrigramMeta>(
  TRIGRAMS.map((t) => [t.bits.join(""), t])
);
const BY_LUOSHU = new Map<number, TrigramMeta>(
  TRIGRAMS.map((t) => [t.luoshu, t])
);

const WX_GEN: Record<string, string> = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
const WX_KE: Record<string, string> = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };

function wxRelation(heavenWx: string, earthWx: string): string {
  if (heavenWx === earthWx) return "比和";
  if (WX_GEN[heavenWx] === earthWx) return "天生地（泄气而顺）";
  if (WX_GEN[earthWx] === heavenWx) return "地生天（得地利扶助）";
  if (WX_KE[heavenWx] === earthWx) return "天克地（主动克制）";
  if (WX_KE[earthWx] === heavenWx) return "地克天（受阻压制）";
  return "平";
}

function resolveHepi(earth: TrigramMeta | null, heaven: TrigramMeta): "阖" | "辟" | "往" | "来" {
  // 霍斐然《周易小成图》四象：阳静阴动、内外升降
  // 乾坤坎离震巽艮兑：阳卦入阳宫/同气聚合为「阖」，阳入阴宫开启为「辟」，阴入阳宫外行为「往」，阴入阴宫内归为「来」
  if (!earth) {
    return heaven.yinyang === "阳" ? "辟" : "阖";
  }
  if (heaven.yinyang === "阳" && earth.yinyang === "阳") return "阖";
  if (heaven.yinyang === "阳" && earth.yinyang === "阴") return "辟";
  if (heaven.yinyang === "阴" && earth.yinyang === "阳") return "往";
  return "来";
}

function secureInt(max: number): number {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] % max;
}

function tossLineVal(intFn: (max: number) => number = secureInt): 6 | 7 | 8 | 9 {
  // 传统三币法：6老阴(1/8)、7少阳(3/8)、8少阴(3/8)、9老阳(1/8)
  const sum = (intFn(2) + 2) + (intFn(2) + 2) + (intFn(2) + 2);
  return sum as 6 | 7 | 8 | 9;
}

function trigramFromBits(b0: 0 | 1, b1: 0 | 1, b2: 0 | 1): TrigramMeta {
  return BY_BITS.get(`${b0}${b1}${b2}`) || TRIGRAMS[0];
}

export interface XiaochengtuPalace {
  luoshu: number; // 1..9
  palace_name: string;
  direction: string;
  role: "四正" | "四隅" | "中宫";
  earth_trigram: string;
  earth_symbol: string;
  heaven_trigram: string;
  heaven_symbol: string;
  source_label: string;
  hepi: "阖" | "辟" | "往" | "来";
  wx_relation: string;
  is_moving_focus: boolean;
}

export function castXiaochengtuOffline(params: {
  question: string;
  cast_mode?: "random" | "time" | "manual";
  manual_input?: string;
  timestamp?: string;
  seed?: number;
}): EngineResult {
  const rng = typeof params.seed === "number" ? createSeededRng(params.seed) : null;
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

  const mode = params.cast_mode || "random";
  let rawLines: Array<6 | 7 | 8 | 9> = [];

  if (mode === "manual" && params.manual_input) {
    const digits = params.manual_input.replace(/[^6789]/g, "");
    if (digits.length >= 6) {
      rawLines = digits.slice(0, 6).split("").map((d) => Number(d) as 6 | 7 | 8 | 9);
    } else {
      const nums = (params.manual_input.match(/\d+/g) || []).map(Number);
      const upperIdx = (((nums[0] || 1) - 1) % 8 + 8) % 8;
      const lowerIdx = (((nums[1] || 2) - 1) % 8 + 8) % 8;
      const movingIdx = (((nums[2] || (nums[0] || 1) + (nums[1] || 2)) - 1) % 6 + 6) % 6;
      const lower = TRIGRAMS[lowerIdx];
      const upper = TRIGRAMS[upperIdx];
      const bits: Array<0 | 1> = [...lower.bits, ...upper.bits];
      rawLines = bits.map((b, i) => {
        if (i === movingIdx) return b === 1 ? 9 : 6;
        return b === 1 ? 7 : 8;
      });
    }
  } else if (mode === "time") {
    const lunar = solar.getLunar();
    const yNum = Math.abs(lunar.getYear()) % 12 || 12;
    const mNum = Math.abs(lunar.getMonth());
    const dNum = Math.abs(lunar.getDay());
    const hNum = Math.floor((safeNow.getHours() + 1) / 2) % 12 + 1;
    const upperIdx = ((yNum + mNum + dNum - 1) % 8 + 8) % 8;
    const lowerIdx = ((yNum + mNum + dNum + hNum - 1) % 8 + 8) % 8;
    const movingIdx = ((yNum + mNum + dNum + hNum - 1) % 6 + 6) % 6;
    const lower = TRIGRAMS[lowerIdx];
    const upper = TRIGRAMS[upperIdx];
    const bits: Array<0 | 1> = [...lower.bits, ...upper.bits];
    rawLines = bits.map((b, i) => {
      if (i === movingIdx) return b === 1 ? 9 : 6;
      return b === 1 ? 7 : 8;
    });
  } else {
    const intFn = rng ? rng.nextInt : secureInt;
    rawLines = [
      tossLineVal(intFn),
      tossLineVal(intFn),
      tossLineVal(intFn),
      tossLineVal(intFn),
      tossLineVal(intFn),
      tossLineVal(intFn),
    ];
  }

  const benBits = rawLines.map((v) => (v === 7 || v === 9 ? 1 : 0)) as [0 | 1, 0 | 1, 0 | 1, 0 | 1, 0 | 1, 0 | 1];
  const bianBits = rawLines.map((v) => (v === 7 || v === 6 ? 1 : 0)) as [0 | 1, 0 | 1, 0 | 1, 0 | 1, 0 | 1, 0 | 1];
  const movingLines = rawLines
    .map((v, idx) => (v === 6 || v === 9 ? idx + 1 : 0))
    .filter((x) => x > 0);

  const benLower = trigramFromBits(benBits[0], benBits[1], benBits[2]);
  const benUpper = trigramFromBits(benBits[3], benBits[4], benBits[5]);
  const huLower = trigramFromBits(benBits[1], benBits[2], benBits[3]);
  const huUpper = trigramFromBits(benBits[2], benBits[3], benBits[4]);
  const bianLower = trigramFromBits(bianBits[0], bianBits[1], bianBits[2]);
  const bianUpper = trigramFromBits(bianBits[3], bianBits[4], bianBits[5]);
  const zhongUpper = trigramFromBits(bianBits[1], bianBits[2], bianBits[3]);
  const zhongLower = trigramFromBits(bianBits[2], bianBits[3], bianBits[4]);
  // 中宫合枢取本卦上/下与互卦中爻合成
  const centerTrigram = trigramFromBits(benBits[2], benBits[3], movingLines.length > 0 ? bianBits[2] : benBits[4]);

  // 霍斐然《周易小成图》九宫布盘（四正：本卦/变卦主正位；四隅：互卦/变互主隅位；中宫：合枢）
  const palaceAssignments: Record<number, { heaven: TrigramMeta; source: string; moving: boolean }> = {
    1: { heaven: benLower, source: "本卦下卦（坎位立基）", moving: movingLines.some((l) => l <= 3) },
    9: { heaven: benUpper, source: "本卦上卦（离位显象）", moving: movingLines.some((l) => l >= 4) },
    3: { heaven: bianLower, source: "变卦下卦（震位动始）", moving: movingLines.length > 0 },
    7: { heaven: bianUpper, source: "变卦上卦（兑位归结）", moving: movingLines.length > 0 },
    4: { heaven: huUpper, source: "本互上卦（巽位风行）", moving: movingLines.includes(4) || movingLines.includes(5) },
    2: { heaven: huLower, source: "本互下卦（坤位承化）", moving: movingLines.includes(2) || movingLines.includes(3) },
    8: { heaven: zhongLower, source: "变互下卦（艮位止变）", moving: movingLines.includes(2) || movingLines.includes(3) },
    6: { heaven: zhongUpper, source: "变互上卦（乾位总纲）", moving: movingLines.includes(4) || movingLines.includes(5) },
    5: { heaven: centerTrigram, source: "中宫合枢（太极主轴）", moving: movingLines.includes(3) || movingLines.includes(4) },
  };

  // 标准洛书九宫展示顺序（上排 4巽 9离 2坤，中排 3震 5中 7兑，下排 8艮 1坎 6乾）
  const gridOrder = [4, 9, 2, 3, 5, 7, 8, 1, 6];
  const palaces: XiaochengtuPalace[] = gridOrder.map((num) => {
    const earth = BY_LUOSHU.get(num) || null;
    const assigned = palaceAssignments[num];
    const role: XiaochengtuPalace["role"] =
      num === 5 ? "中宫" : [1, 3, 7, 9].includes(num) ? "四正" : "四隅";
    const hepi = resolveHepi(earth, assigned.heaven);
    const wxRel = earth ? wxRelation(assigned.heaven.wx, earth.wx) : `中宫土枢配${assigned.heaven.wx}`;
    return {
      luoshu: num,
      palace_name: earth ? `${earth.name}宫` : "中宫",
      direction: earth ? earth.direction : "中央",
      role,
      earth_trigram: earth ? earth.name : "中土",
      earth_symbol: earth ? earth.symbol : "☯",
      heaven_trigram: assigned.heaven.name,
      heaven_symbol: assigned.heaven.symbol,
      source_label: assigned.source,
      hepi,
      wx_relation: wxRel,
      is_moving_focus: assigned.moving,
    };
  });

  const hepiCounts = {
    阖: palaces.filter((p) => p.hepi === "阖").length,
    辟: palaces.filter((p) => p.hepi === "辟").length,
    往: palaces.filter((p) => p.hepi === "往").length,
    来: palaces.filter((p) => p.hepi === "来").length,
  };

  const benName = `${benUpper.name}上${benLower.name}下`;
  const bianName = `${bianUpper.name}上${bianLower.name}下`;
  const huName = `${huUpper.name}上${huLower.name}下`;
  const timeStr = `${safeNow.getFullYear()}-${String(safeNow.getMonth() + 1).padStart(2, "0")}-${String(safeNow.getDate()).padStart(2, "0")} ${String(safeNow.getHours()).padStart(2, "0")}:${String(safeNow.getMinutes()).padStart(2, "0")}`;

  const summaryZh = [
    `【周易小成图九宫】起盘时间：${timeStr}（四柱：${sizhu}）`,
    `本卦：${benName}（${benUpper.symbol}${benLower.symbol}）｜互卦：${huName}｜变卦：${bianName}｜动爻：${movingLines.length ? movingLines.map((n) => `第${n}爻`).join("、") : "静卦无动爻"}`,
    `四象统计：阖${hepiCounts.阖}宫 · 辟${hepiCounts.辟}宫 · 往${hepiCounts.往}宫 · 来${hepiCounts.来}宫；中宫天盘落【${centerTrigram.name} ${centerTrigram.symbol}】`,
    ...palaces.map(
      (p) => `- 洛书${p.luoshu}${p.palace_name}（${p.direction}/${p.role}）：地盘${p.earth_trigram} · 天盘${p.heaven_trigram}${p.heaven_symbol}｜四象【${p.hepi}】｜${p.wx_relation}｜${p.source_label}`
    ),
  ].join("\n");

  const offlineMarkdown = [
    `## 周易小成图 · 洛书九宫排盘`,
    ``,
    `- **问事时间**：${timeStr}（四柱：\`${sizhu}\`）`,
    `- **本卦 / 互卦 / 变卦**：${benName}（${benUpper.symbol}${benLower.symbol}） → 互卦 ${huName} → 变卦 ${bianName}`,
    `- **动爻**：${movingLines.length ? movingLines.map((n) => `第 ${n} 爻`).join("、") : "六爻安静（以本卦与互卦四正四隅断）"}`,
    `- **阖辟往来分布**：阖 ${hepiCounts.阖} · 辟 ${hepiCounts.辟} · 往 ${hepiCounts.往} · 来 ${hepiCounts.来}`,
    ``,
    `### 九宫天地盘对照表`,
    `| 洛书宫位 | 方位/定位 | 地盘 | 天盘 | 四象 | 五行生克 | 来源 |`,
    `|---|---|---|---|---|---|---|`,
    ...palaces.map(
      (p) => `| ${p.luoshu} ${p.palace_name} | ${p.direction}（${p.role}） | ${p.earth_trigram}${p.earth_symbol} | **${p.heaven_trigram}${p.heaven_symbol}** | ${p.hepi} | ${p.wx_relation} | ${p.source_label} |`
    ),
    ``,
    `> 典籍依据：霍斐然《周易小成图》以《说卦传》后天八卦配洛书九宫为地盘，以本卦、互卦、变卦落四正四隅中宫为天盘，依「阖、辟、往、来」四象观事态开合进退。`,
  ].join("\n");

  return {
    contextJson: {
      system: "xiaochengtu",
      system_name: "周易小成图",
      school: "霍斐然《周易小成图》洛书九宫派",
      cast_time: timeStr,
      sizhu,
      cast_mode: mode,
      raw_lines: rawLines,
      moving_lines: movingLines,
      ben_gua: { name: benName, upper: benUpper.name, lower: benLower.name, symbol: `${benUpper.symbol}${benLower.symbol}` },
      hu_gua: { name: huName, upper: huUpper.name, lower: huLower.name },
      bian_gua: { name: bianName, upper: bianUpper.name, lower: bianLower.name },
      center_trigram: centerTrigram.name,
      hepi_counts: hepiCounts,
      palaces,
      question: params.question,
      summary_zh: summaryZh,
    },
    offlineMarkdown,
  };
}
