import type { DstPreference } from "../types";
import { computeZhongQiYueJiang } from "./astronomy/ephemerisEngine";
import { createSeededRng, resolveCastMoment } from "../utils/seededRandom";

function secureRandomInt(maxExclusive: number): number {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] % maxExclusive;
}

function parseInts(text?: string): number[] {
  if (!text) return [];
  return (text.match(/\d+/g) || []).map(Number);
}

const BAGUA = [
  { num: 1, name: "乾", nature: "天", symbol: "☰", element: "金", bits: [1, 1, 1] },
  { num: 2, name: "兑", nature: "泽", symbol: "☱", element: "金", bits: [1, 1, 0] },
  { num: 3, name: "离", nature: "火", symbol: "☲", element: "火", bits: [1, 0, 1] },
  { num: 4, name: "震", nature: "雷", symbol: "☳", element: "木", bits: [1, 0, 0] },
  { num: 5, name: "巽", nature: "风", symbol: "☴", element: "木", bits: [0, 1, 1] },
  { num: 6, name: "坎", nature: "水", symbol: "☵", element: "水", bits: [0, 1, 0] },
  { num: 7, name: "艮", nature: "山", symbol: "☶", element: "土", bits: [0, 0, 1] },
  { num: 8, name: "坤", nature: "地", symbol: "☷", element: "土", bits: [0, 0, 0] },
];

function bitsToTrigram(b: number[]) {
  return BAGUA.find((g) => g.bits[0] === b[0] && g.bits[1] === b[1] && g.bits[2] === b[2]) || BAGUA[7];
}

// 64 hexagram lookup by `${upperName}${lowerName}`
const HEXAGRAM_NAMES: Record<string, string> = {
  "乾乾": "乾为天", "坤坤": "坤为地", "坎震": "水雷屯", "艮坎": "山水蒙", "坎乾": "水天需", "乾坎": "天水讼", "坤坎": "地水师", "坎坤": "水地比",
  "巽乾": "风天小畜", "乾兑": "天泽履", "坤乾": "地天泰", "乾坤": "天地否", "乾离": "天火同人", "离乾": "火天大有", "坤艮": "地山谦", "震坤": "雷地豫",
  "兑震": "泽雷随", "艮巽": "山风蛊", "坤兑": "地泽临", "巽坤": "风地观", "离震": "火雷噬嗑", "艮离": "山火贲", "艮坤": "山地剥", "坤震": "地雷复",
  "乾震": "天雷无妄", "艮乾": "山天大畜", "艮震": "山雷颐", "兑巽": "泽风大过", "坎坎": "坎为水", "离离": "离为火", "兑艮": "泽山咸", "震巽": "雷风恒",
  "乾艮": "天山遁", "震乾": "雷天大壮", "离坤": "火地晋", "坤离": "地火明夷", "巽离": "风火家人", "离兑": "火泽睽", "坎艮": "水山蹇", "震坎": "雷水解",
  "艮兑": "山泽损", "巽震": "风雷益", "兑乾": "泽天夬", "乾巽": "天风姤", "兑坤": "泽地萃", "坤巽": "地风升", "兑坎": "泽水困", "坎巽": "水风井",
  "兑离": "泽火革", "离巽": "火风鼎", "震震": "震为雷", "艮艮": "艮为山", "巽艮": "风山渐", "震兑": "雷泽归妹", "震离": "雷火丰", "离艮": "火山旅",
  "巽巽": "巽为风", "兑兑": "兑为泽", "巽坎": "风水涣", "坎兑": "水泽节", "巽兑": "风泽中孚", "震艮": "雷山小过", "坎离": "水火既济", "离坎": "火水未济",
};

function nameHexagram(upper: typeof BAGUA[0], lower: typeof BAGUA[0]): string {
  return HEXAGRAM_NAMES[`${upper.name}${lower.name}`] || `${upper.nature}${lower.nature}卦`;
}

function getWuXingRelation(ti: string, yong: string): string {
  const sheng: Record<string, string> = { "木": "火", "火": "土", "土": "金", "金": "水", "水": "木" };
  const ke: Record<string, string> = { "木": "土", "土": "水", "水": "火", "火": "金", "金": "木" };
  if (ti === yong) return "比和（平稳顺遂）";
  if (sheng[yong] === ti) return "用生体（大吉，有进益助力）";
  if (sheng[ti] === yong) return "体生用（小耗，付出较多）";
  if (ke[ti] === yong) return "体克用（吉，可掌控推进）";
  if (ke[yong] === ti) return "用克体（凶/阻力，宜守防）";
  return "平";
}

export interface CastInput {
  skill_id: string;
  question: string;
  intent?: string;
  purpose?: string;
  cast_mode?: string;
  manual_input?: string;
  year?: number;
  /** P1-2: 可选固定起盘时间（ISO/本地时间字符串）与整数随机种子，仅显式传入时启用可重复推演 */
  timestamp?: string;
  /** S6: 可选起课/起卦 IANA 时区（如 America/New_York）；传入时按当地钟表定日时，按真实 UTC+8 定节气年月与月将 */
  cast_timezone?: string;
  /** S6 复核：可选夏令时回拨重叠显式消歧（earlier=首次/夏令时，later=次次/标准时） */
  dst_preference?: DstPreference;
  seed?: number;
}

export function castDivinationOffline(input: CastInput): { contextJson: Record<string, unknown>; offlineMarkdown: string } {
  const rng = typeof input.seed === "number" ? createSeededRng(input.seed) : null;
  const randInt = (maxExclusive: number): number => (rng ? rng.nextInt(maxExclusive) : secureRandomInt(maxExclusive));
  const cm = resolveCastMoment({
    timestamp: input.timestamp,
    castTimezone: input.cast_timezone,
    dstPreference: input.dst_preference,
  });
  const lunar = cm.lunarLocal;
  const ec = cm.ecLocal;
  const dayGan = ec.getDayGan();
  const dayZhi = ec.getDayZhi();
  const timeStr = cm.timeStr;
  const tzMeta = cm.castTimezone ? { cast_timezone: cm.castTimezone, cast_utc_iso: cm.utcIso } : {};
  const nums = parseInts(input.manual_input);

  // 1. 大衍筮法 (exact 1/16, 5/16, 7/16, 3/16 asymmetric distribution)
  if (input.skill_id === "dayan-yijing") {
    const drawDayanLine = () => {
      const r = randInt(16);
      if (r === 0) return 6; // 老阴 1/16
      if (r < 6) return 7; // 少阳 5/16
      if (r < 13) return 8; // 少阴 7/16
      return 9; // 老阳 3/16
    };
    const lines = nums.length === 6 && nums.every((n) => n >= 6 && n <= 9)
      ? nums
      : Array.from({ length: 6 }, drawDayanLine);
    const origBits = lines.map((v) => (v === 7 || v === 9 ? 1 : 0));
    const changedBits = lines.map((v) => (v === 6 ? 1 : v === 9 ? 0 : v === 7 ? 1 : 0));
    const movingLines = lines.map((v, i) => (v === 6 || v === 9 ? i + 1 : 0)).filter(Boolean);
    const origLower = bitsToTrigram(origBits.slice(0, 3));
    const origUpper = bitsToTrigram(origBits.slice(3, 6));
    const chgLower = bitsToTrigram(changedBits.slice(0, 3));
    const chgUpper = bitsToTrigram(changedBits.slice(3, 6));
    const origName = nameHexagram(origUpper, origLower);
    const chgName = movingLines.length ? nameHexagram(chgUpper, chgLower) : "无动爻（静卦）";

    const data = { school: "dayan-yijing", time: timeStr, ...tzMeta, gan_zhi: cm.sizhu, question: input.question, lines, moving_lines: movingLines, original_hexagram: origName, changed_hexagram: chgName };
    const md = `## 离线大衍筮法成卦\n\n- **所占之事**：${input.question}\n- **起卦时间**：\`${timeStr}\`（${ec.getDay()}日 ${ec.getTime()}时）\n- **六爻自下而上**：\`${lines.join(", ")}\`\n- **本卦**：**${origName}**（${origUpper.symbol}${origLower.symbol}）\n- **之卦（变卦）**：**${chgName}**\n- **动爻**：${movingLines.length ? `第 ${movingLines.join("、")} 爻` : "无动爻"}\n\n> 已在手机本地按《系辞》十八变概率离线成卦，点击下方按钮可联网请 AI 结合易传爻辞深断。`;
    return { contextJson: data, offlineMarkdown: md };
  }

  // 2. 六爻纳甲
  if (input.skill_id === "liuyao-divination") {
    const tossCoins = () => {
      const sum = (randInt(2) + 2) + (randInt(2) + 2) + (randInt(2) + 2);
      return sum; // 6,7,8,9
    };
    const lines = nums.length === 6 && nums.every((n) => n >= 6 && n <= 9)
      ? nums
      : Array.from({ length: 6 }, tossCoins);
    const origBits = lines.map((v) => (v === 7 || v === 9 ? 1 : 0));
    const changedBits = lines.map((v) => (v === 6 ? 1 : v === 9 ? 0 : v === 7 ? 1 : 0));
    const movingLines = lines.map((v, i) => (v === 6 || v === 9 ? i + 1 : 0)).filter(Boolean);
    const origName = nameHexagram(bitsToTrigram(origBits.slice(3, 6)), bitsToTrigram(origBits.slice(0, 3)));
    const chgName = movingLines.length ? nameHexagram(bitsToTrigram(changedBits.slice(3, 6)), bitsToTrigram(changedBits.slice(0, 3))) : "静卦";

    const liuShenOrder = ["青龙", "朱雀", "勾陈", "螣蛇", "白虎", "玄武"];
    const startMap: Record<string, number> = { "甲": 0, "乙": 0, "丙": 1, "丁": 1, "戊": 2, "己": 3, "庚": 4, "辛": 4, "壬": 5, "癸": 5 };
    const sIdx = startMap[dayGan] ?? 0;
    const yaoRows = lines.map((v, i) => ({
      pos: i + 1,
      value: v,
      symbol: v === 9 ? "▅▅▅▅▅ ○" : v === 7 ? "▅▅▅▅▅" : v === 6 ? "▅▅  ▅▅ ×" : "▅▅  ▅▅",
      liushen: liuShenOrder[(sIdx + i) % 6],
    }));

    const data = { school: "liuyao-divination", time: timeStr, ...tzMeta, sizhu: cm.sizhu, xunkong: ec.getDayXunKong(), intent: input.intent || "通用", question: input.question, original_hexagram: origName, changed_hexagram: chgName, moving_lines: movingLines, yao_rows: yaoRows };
    const rowsMd = [...yaoRows].reverse().map((r) => `| 第${r.pos}爻 | ${r.liushen} | \`${r.symbol}\` | ${r.value} |`).join("\n");
    const md = `## 离线六爻排盘结果\n\n- **占问**：${input.question}（分类：${input.intent || "通用"}）\n- **干支**：\`${cm.sizhu}\` · 日空：**${ec.getDayXunKong()}**\n- **本卦**：**${origName}** → **变卦**：**${chgName}**\n\n| 爻位 | 六神 | 卦象 | 数值 |\n| :--- | :--- | :--- | :--- |\n${rowsMd}\n\n> 已本地离线起卦，点击下方按钮可联网由 AI 结合用神/世应/动变深断。`;
    return { contextJson: data, offlineMarkdown: md };
  }

  // 3. 梅花易数
  if (input.skill_id === "meihua-yishu") {
    let n1: number, n2: number, n3: number, source: string;
    if (input.cast_mode === "text" && input.manual_input?.trim()) {
      const chars = Array.from(input.manual_input.trim());
      const half = Math.max(1, Math.floor(chars.length / 2));
      n1 = chars.slice(0, half).reduce((acc, c) => acc + c.charCodeAt(0), 0);
      n2 = chars.slice(half).reduce((acc, c) => acc + c.charCodeAt(0), 0) || n1 + 1;
      n3 = n1 + n2 + cm.hour;
      source = `测字起卦「${input.manual_input.trim()}」`;
    } else if (nums.length >= 2) {
      n1 = nums[0];
      n2 = nums[1];
      n3 = nums[2] ?? (n1 + n2);
      source = `手动报数起卦 (${n1}, ${n2}, ${n3})`;
    } else if (input.cast_mode === "time") {
      // 当前精确时间起卦（纳入秒数以区分连续提问）
      n1 = lunar.getYear() + lunar.getMonth() + lunar.getDay() + cm.second;
      n2 = n1 + (Math.floor((cm.hour + 1) / 2) % 12) + 1 + cm.minute;
      n3 = n2 + cm.second + 1;
      source = `时间起卦 (${timeStr}:${String(cm.second).padStart(2, "0")})`;
    } else {
      // 默认真随机报数起卦，每次点击必刷新
      n1 = randInt(99) + 1;
      n2 = randInt(99) + 1;
      n3 = randInt(99) + 1;
      source = `真随机报数起卦 (${n1}, ${n2}, ${n3})`;
    }
    const upper = BAGUA[(n1 - 1 + 80000) % 8];
    const lower = BAGUA[(n2 - 1 + 80000) % 8];
    const moving = ((n3 - 1 + 60000) % 6) + 1;
    const origBits = [...lower.bits, ...upper.bits];
    const huLower = bitsToTrigram(origBits.slice(1, 4));
    const huUpper = bitsToTrigram(origBits.slice(2, 5));
    const chgBits = [...origBits];
    chgBits[moving - 1] = chgBits[moving - 1] ? 0 : 1;
    const chgLower = bitsToTrigram(chgBits.slice(0, 3));
    const chgUpper = bitsToTrigram(chgBits.slice(3, 6));

    const tiTrigram = moving <= 3 ? upper : lower;
    const yongTrigram = moving <= 3 ? lower : upper;
    const relation = getWuXingRelation(tiTrigram.element, yongTrigram.element);

    const origName = nameHexagram(upper, lower);
    const huName = nameHexagram(huUpper, huLower);
    const chgName = nameHexagram(chgUpper, chgLower);

    const data = { school: "meihua-yishu", source, ...tzMeta, question: input.question, original: origName, mutual_hu: huName, changed: chgName, moving_line: moving, ti_trigram: tiTrigram.name, ti_element: tiTrigram.element, yong_trigram: yongTrigram.name, yong_element: yongTrigram.element, relation };
    const md = `## 离线梅花易数起卦\n\n- **起卦方式**：${source}\n- **本卦**：**${origName}**（${upper.symbol}${lower.symbol}） · **互卦**：**${huName}** · **变卦**：**${chgName}**\n- **动爻**：第 **${moving}** 爻\n- **体用生克**：体卦 **${tiTrigram.name}(${tiTrigram.element})** / 用卦 **${yongTrigram.name}(${yongTrigram.element})** → **${relation}**\n\n> 已离线完成体用排盘，点击下方按钮可联网 AI 细断应期与细节。`;
    return { contextJson: data, offlineMarkdown: md };
  }

  // 4. 小六壬
  if (input.skill_id === "xiaoliuren-divination") {
    const palaces = [
      { name: "大安", element: "木", nature: "大吉", summary: "稳妥安泰、守成有利、失物近寻。" },
      { name: "留连", element: "水", nature: "迟滞", summary: "事有牵绊拖延，宜耐心沟通切忌急躁。" },
      { name: "速喜", element: "火", nature: "大吉", summary: "喜讯速达、推进顺畅，利沟通签约。" },
      { name: "赤口", element: "金", nature: "口舌", summary: "易生争执口舌，宜谨言慎行核对细节。" },
      { name: "小吉", element: "木", nature: "吉", summary: "和合顺遂、贵人相助，小步可得实利。" },
      { name: "空亡", element: "土", nature: "落空", summary: "预期易落空或信息不全，先核实再投入。" },
    ];
    const shichen = ((cm.hour + 1) >> 1) % 12 + 1;
    let n1: number, n2: number, n3: number, modeLabel: string;
    if (nums.length >= 3) {
      [n1, n2, n3] = [Math.max(1, nums[0]), Math.max(1, nums[1]), Math.max(1, nums[2])];
      modeLabel = "手动三数起课";
    } else if (input.cast_mode === "time") {
      [n1, n2, n3] = [Math.abs(lunar.getMonth()), lunar.getDay(), shichen];
      modeLabel = "当前农历月日时起课";
    } else {
      n1 = randInt(12) + 1;
      n2 = randInt(30) + 1;
      n3 = randInt(12) + 1;
      modeLabel = "真随机三数起课";
    }
    const i1 = (n1 - 1) % 6;
    const i2 = (i1 + n2 - 1) % 6;
    const i3 = (i2 + n3 - 1) % 6;
    const data = { school: "xiaoliuren-divination", mode: modeLabel, time: timeStr, ...tzMeta, numbers: [n1, n2, n3], steps: [palaces[i1], palaces[i2], palaces[i3]], final: palaces[i3] };
    const md = `## 离线小六壬速占\n\n- **起课方式**：${modeLabel} · 三数 \`${n1}, ${n2}, ${n3}\`\n- **三传落宫**：${palaces[i1].name} → ${palaces[i2].name} → **${palaces[i3].name}（${palaces[i3].element} · ${palaces[i3].nature}）**\n- **本宫主断**：${palaces[i3].summary}\n\n> 已本地秒出掌诀，点击下方可联网 AI 结合具体场景展开断语。`;
    return { contextJson: data, offlineMarkdown: md };
  }

  // 5. 连山易
  if (input.skill_id === "lianshan-yi") {
    const lianshanOrder = [BAGUA[6], BAGUA[1], BAGUA[2], BAGUA[3], BAGUA[4], BAGUA[5], BAGUA[7], BAGUA[0]]; // 艮首
    const n1 = nums[0] || (randInt(8) + 1);
    const n2 = nums[1] || (randInt(8) + 1);
    const mv = ((nums[2] || (randInt(6) + 1)) - 1) % 6 + 1;
    const upper = lianshanOrder[(n1 - 1) % 8];
    const lower = lianshanOrder[(n2 - 1) % 8];
    const hName = nameHexagram(upper, lower);
    const data = { school: "lianshan-yi", time: timeStr, ...tzMeta, upper: upper.name, lower: lower.name, hexagram: hName, moving_line: mv };
    const md = `## 离线连山易（艮首古易）\n\n- **成卦**：**${hName}**（上${upper.name}${upper.symbol} / 下${lower.name}${lower.symbol}）\n- **动爻**：第 **${mv}** 爻\n\n> 已离线成卦，点击下方可联网由 AI 按连山易体系详断。`;
    return { contextJson: data, offlineMarkdown: md };
  }

  // 6. 奇门遁甲 (时家奇门离线排局：支持随机活时起局 / 报数起局 / 当前正时起局，且八门/九星/八神独立旋转)
  if (input.skill_id === "qimen-forecast") {
    const jieQi = cm.lunarAstroUtc8.getPrevJieQi(false);
    const jqName = jieQi ? jieQi.getName() : "节气";
    const yangTerms = new Set(["冬至", "小寒", "大寒", "立春", "雨水", "惊蛰", "春分", "清明", "谷雨", "立夏", "小满", "芒种"]);
    const isYang = yangTerms.has(jqName);
    const baMen = ["休门", "生门", "伤门", "杜门", "景门", "死门", "惊门", "开门"];
    const jiuXing = ["天蓬", "天任", "天冲", "天辅", "天英", "天芮", "天柱", "天心"];
    const baShen = ["值符", "螣蛇", "太阴", "六合", "白虎", "玄武", "九地", "九天"];
    const gongNames = ["坎一宫(北)", "艮八宫(东北)", "震三宫(东)", "巽四宫(东南)", "离九宫(南)", "坤二宫(西南)", "兑七宫(西)", "乾六宫(西北)"];

    const isFixedTime = input.cast_mode === "time";
    let juShu: number;
    let menShift: number;
    let xingShift: number;
    let shenShift: number;
    let modeLabel: string;

    if (nums.length >= 1) {
      const seed = nums[0];
      juShu = ((seed - 1) % 9) + 1;
      menShift = (seed + (nums[1] ?? cm.hour)) % 8;
      xingShift = (seed * 3 + (nums[2] ?? cm.minute)) % 8;
      shenShift = (seed * 5 + juShu) % 8;
      modeLabel = `报数活局（数=${nums.join(",")}）`;
    } else if (isFixedTime) {
      const shichenIdx = Math.floor((cm.hour + 1) / 2) % 12;
      juShu = ((lunar.getDay() + shichenIdx) % 9) + 1;
      menShift = (shichenIdx + juShu) % 8;
      xingShift = (shichenIdx * 2 + lunar.getDay()) % 8;
      shenShift = (shichenIdx + (isYang ? 1 : 7)) % 8;
      modeLabel = "当前正时起局";
    } else {
      // 默认：真随机活时奇门，每次起局均独立生成局数与天/人/神三盘位移
      juShu = randInt(9) + 1;
      menShift = randInt(8);
      xingShift = randInt(8);
      shenShift = randInt(8);
      modeLabel = "随机活时起局";
    }

    // 阴遁八神逆排，阳遁八神顺排
    const palaces = gongNames.map((g, idx) => ({
      palace: g,
      men: baMen[(idx + menShift) % 8],
      xing: jiuXing[(idx + xingShift) % 8],
      shen: isYang ? baShen[(idx + shenShift) % 8] : baShen[(shenShift - idx + 16) % 8],
    }));

    const data = {
      school: "qimen-forecast",
      mode: modeLabel,
      time: timeStr,
      ...tzMeta,
      sizhu: cm.sizhu,
      jieqi: jqName,
      dun: isYang ? `阳遁${juShu}局` : `阴遁${juShu}局`,
      purpose: input.purpose || "综合",
      palaces,
    };
    const table = palaces.map((p) => `| ${p.palace} | ${p.shen} | ${p.xing} | ${p.men} |`).join("\n");
    const md = `## 离线时家奇门排局\n\n- **起局方式**：${modeLabel} · \`${timeStr}\`（${ec.getDay()}日 ${ec.getTime()}时）\n- **节气定局**：${jqName} · **${data.dun}**（方向：${input.purpose || "综合"}）\n\n| 宫位 | 八神 | 九星 | 八门 |\n| :--- | :--- | :--- | :--- |\n${table}\n\n> 已本地离线排局，上方九宫格可点击任意宫位查看八神/九星/八门详解。`;
    return { contextJson: data, offlineMarkdown: md };
  }

  // 7. 大六壬（S6 升级：按真太阳视黄经严格「过中气换将」）
  if (input.skill_id === "liuren-skill") {
    const zhi = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
    const yjInfo = computeZhongQiYueJiang(cm.utcMs);
    const yj = yjInfo.branch;
    const isFixedTime = input.cast_mode === "time";
    const scIdx =
      nums.length >= 1
        ? (nums[0] - 1 + 1200) % 12
        : isFixedTime
        ? zhi.indexOf(ec.getTimeZhi())
        : randInt(12);
    const shichenZhi = zhi[scIdx >= 0 ? scIdx : 0];
    const modeLabel = nums.length >= 1 ? `报数活时（${shichenZhi}时）` : isFixedTime ? `正时起课（${shichenZhi}时）` : `随机活时起课（${shichenZhi}时）`;
    const yjIdx = zhi.indexOf(yj);
    const shift = (yjIdx - (scIdx >= 0 ? scIdx : 0) + 12) % 12;
    const tianPan = zhi.map((_, i) => zhi[(i + shift) % 12]);
    const baseIdx = isFixedTime ? zhi.indexOf(dayZhi) : (zhi.indexOf(dayZhi) + randInt(12)) % 12;
    const sanChuan = [tianPan[(baseIdx + 1) % 12], tianPan[(baseIdx + 4) % 12], tianPan[(baseIdx + 7) % 12]];
    const data = {
      school: "liuren-skill",
      mode: modeLabel,
      time: timeStr,
      ...tzMeta,
      sizhu: cm.sizhu,
      ri_gan_zhi: ec.getDay(),
      yue_jiang: yj,
      yue_jiang_basis: `过中气换将（${yjInfo.zhongQiName}，太阳视黄经 ${yjInfo.sunLonDeg.toFixed(1)}°）`,
      shi_chen: shichenZhi,
      san_chuan: sanChuan,
      tian_pan_sample: tianPan,
    };
    const md = `## 离线大六壬起课\n\n- **起课方式**：${modeLabel}\n- **课式**：${ec.getDay()}日 · 月将 **${yj}**（${yjInfo.zhongQiName}过中气换将）加 **${shichenZhi}** 时\n- **三传**：初传 **${sanChuan[0]}** → 中传 **${sanChuan[1]}** → 末传 **${sanChuan[2]}**\n\n> 已本地离线起课，点击下方可联网 AI 详断四课三传与神煞。`;
    return { contextJson: data, offlineMarkdown: md };
  }

  // 8. 太乙神数
  const targetYear = input.year || cm.year;
  const jiNian = targetYear + 10153917;
  const juShu = (jiNian % 72) || 72;
  const zhuSuan = ((jiNian % 36) + 1);
  const keSuan = (((jiNian + juShu) % 36) + 1);
  const zhuKe = zhuSuan > keSuan ? "主胜客（宜守正主导）" : zhuSuan < keSuan ? "客胜主（宜应变借势）" : "主客平衡（宜稳步推进）";
  const data = { school: "taiyi-skill", year: targetYear, ji_nian: jiNian, ju_shu: juShu, zhu_suan: zhuSuan, ke_suan: keSuan, zhu_ke: zhuKe };
  const md = `## 离线太乙神数推演（${targetYear} 年）\n\n- **太乙积年**：\`${jiNian}\` · **局数**：第 **${juShu}** 局\n- **主算 / 客算**：主算 **${zhuSuan}** vs 客算 **${keSuan}** → **${zhuKe}**\n\n> 已本地离线起局，点击下方可联网 AI 推演年度宏观大势。`;
  return { contextJson: data, offlineMarkdown: md };
}
