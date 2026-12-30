import { SKILL_CAPABILITY_WHITELIST, type SkillPurpose } from "./promptEnhancements";
import { isRareTreasurySkill, matchRareTreasuryKnowledge } from "./rareTreasuryKnowledge";

export type ClassicMethodTag =
  | "general"
  | "classical_prashna"
  | "kp249"
  | "vimshottari_dasha"
  | "d9_navamsa"
  | "ashtakoota";

export type ChartConditionFlag =
  | "has_dasha"
  | "has_kp_number"
  | "has_tajika"
  | "has_d9"
  | "has_synastry";

export interface ClassicStructuredMeta {
  allowedSkills?: string[];
  purposes: SkillPurpose[];
  methods?: ClassicMethodTag[];
  requiresChartConditions?: ChartConditionFlag[];
}

export interface KnowledgeEntry {
  id: string;
  skill_id: string;
  source_file: string;
  section_title: string;
  keywords: string[];
  summary: string;
  content: string;
}

export type ClassicProvenanceTier =
  | "verified_primary_original"
  | "compiled_reference_digest";

export interface ClassicEntry {
  id: string;
  category: string;
  book: string;
  chapter: string;
  edition?: string;
  school?: string;
  original_text: string;
  explanation: string;
  keywords: string[];
  /** P1-3: 严格区分可核验原典原文 vs 项目整理词条/译介释义，严禁混淆或伪造 */
  provenance_tier?: ClassicProvenanceTier;
  provenance_label?: string;
}

export type FullBookCompleteness = "complete" | "partial" | "missing";

export type FullBookPartialKind = "missing_volumes" | "missing_tables";

export type FullBookProvenanceTier =
  | "verified_public_domain"
  | "public_domain_partial"
  | "public_domain_unverified_edition"
  | "missing_public_domain_fulltext";

export interface FullBookCatalogItem {
  id: string;
  title: string;
  category: string;
  author: string;
  description: string;
  chapter_count: number;
  total_chars: number;
  source?: string;
  source_url?: string | null;
  source_revid?: number | null;
  edition?: string;
  provenance_tier?: FullBookProvenanceTier;
  completeness?: FullBookCompleteness;
  partial_kind?: FullBookPartialKind;
  expected_volumes?: string;
  included_volumes?: string;
  missing_volumes?: string[];
  missing_tables?: string[];
  license_note?: string;
  verified_at?: string;
  caveat?: string;
}

export interface FullBookChapter {
  title: string;
  content: string;
  source_url?: string;
  source_page?: string;
  revid?: number | null;
}

export interface FullBookProvenanceInfo {
  tierKey: "verified_complete" | "verified_partial_tables" | "verified_partial" | "unverified_edition" | "missing";
  shortBadge: string;
  excerptTag: string;
  detailLabel: string;
}

export function getFullBookProvenanceInfo(meta: {
  completeness?: FullBookCompleteness;
  provenance_tier?: FullBookProvenanceTier;
  provenanceTier?: FullBookProvenanceTier;
  partial_kind?: FullBookPartialKind;
  partialKind?: FullBookPartialKind;
  missing_volumes?: string[];
  missing_tables?: string[];
}): FullBookProvenanceInfo {
  const tier = meta.provenance_tier ?? meta.provenanceTier;
  const partialKind = meta.partial_kind ?? meta.partialKind;
  if (meta.completeness === "missing" || tier === "missing_public_domain_fulltext") {
    return {
      tierKey: "missing",
      shortBadge: "公版标缺",
      excerptTag: "公版标缺·暂无正文",
      detailLabel: "公版全本标缺（暂无正文）",
    };
  }
  if (tier === "public_domain_unverified_edition") {
    return {
      tierKey: "unverified_edition",
      shortBadge: "公版整理本·待校",
      excerptTag: "公版汇辑整理本·版本待校",
      detailLabel: "公版汇辑整理本（版本待校·非完整原编）",
    };
  }
  if (meta.completeness === "partial" || tier === "public_domain_partial") {
    const isTablesOnlyGap =
      partialKind === "missing_tables" ||
      (Array.isArray(meta.missing_tables) &&
        meta.missing_tables.length > 0 &&
        (!Array.isArray(meta.missing_volumes) || meta.missing_volumes.length === 0));
    if (isTablesOnlyGap) {
      return {
        tierKey: "verified_partial_tables",
        shortBadge: "卷目齐·缺排表",
        excerptTag: "公版原文·卷目齐缺排表",
        detailLabel: "公版原文（卷目齐全·缺排表）",
      };
    }
    return {
      tierKey: "verified_partial",
      shortBadge: "部分卷目·已标缺",
      excerptTag: "公版部分卷目原文·已标缺",
      detailLabel: "公版部分卷目原文（已标缺）",
    };
  }
  return {
    tierKey: "verified_complete",
    shortBadge: "已核验全本",
    excerptTag: "公版全本原文",
    detailLabel: "已核验公版全本原文",
  };
}

export function getFullBookPromptHeading(excerpts: FullBookExcerpt[]): string {
  const tiers = new Set(
    excerpts.map((ex) =>
      getFullBookProvenanceInfo({
        completeness: ex.completeness,
        provenanceTier: ex.provenanceTier,
        partialKind: ex.partialKind,
      }).tierKey
    )
  );
  if (tiers.size === 1) {
    const only = Array.from(tiers)[0];
    if (only === "verified_complete") return "【参考公版古籍全本原文（可追溯出处）】";
    if (only === "verified_partial_tables") return "【参考公版古籍原文（卷目齐全·附表已标缺，可追溯出处）】";
    if (only === "verified_partial") return "【参考公版古籍部分卷目原文（已标缺·可追溯出处）】";
    if (only === "unverified_edition") return "【参考公版古籍汇辑整理本（版本待校·非完整原编）】";
  }
  return "【参考公版古籍原文与整理本（已逐条标注完整度与版本边界）】";
}

export interface FullBookExcerpt {
  id: string;
  bookId: string;
  bookTitle: string;
  author: string;
  chapterTitle: string;
  matchedTerm: string;
  excerpt: string;
  /** V5-S6-B/B.1: 公版底本定位 URL、修订号、版本分级与逐字可核匹配依据 */
  sourceUrl?: string;
  sourceRevid?: number | null;
  edition?: string;
  completeness?: FullBookCompleteness;
  partialKind?: FullBookPartialKind;
  provenanceTier?: FullBookProvenanceTier;
  provenanceTag?: string;
  matchReason?: string;
  verifiedChartTerms?: string[];
  verifiedQuestionTerms?: string[];
}

export interface ProjectRuleNote {
  id: string;
  skill_id: string;
  method?: ClassicMethodTag;
  dimension?: string;
  title: string;
  source_type: "project_compiled_rule";
  source_label: string;
  summary: string;
  rule_points: string[];
  disclaimer: string;
  matched_reason?: string;
}

export interface DualCitationResult {
  classics: ClassicEntry[];
  skillQuotes: KnowledgeEntry[];
  fullBookExcerpts: FullBookExcerpt[];
  projectRules: ProjectRuleNote[];
}

export interface FullBookPayload extends FullBookCatalogItem {
  chapters: FullBookChapter[];
}

let cachedIndex: KnowledgeEntry[] | null = null;
let cachedClassics: ClassicEntry[] | null = null;
let cachedBookCatalog: FullBookCatalogItem[] | null = null;
const cachedBooks = new Map<string, FullBookPayload>();
let inflightIndex: Promise<KnowledgeEntry[]> | null = null;
let inflightClassics: Promise<ClassicEntry[]> | null = null;
let inflightBookCatalog: Promise<FullBookCatalogItem[]> | null = null;
const inflightBooks = new Map<string, Promise<FullBookPayload | null>>();

// V5-S6-B: 严格 1-to-1 单字符简繁与四库全书异体字归一化表（仅用于检索定位，保持索引等长，绝不篡改原典展示正文）
const CHAR_VARIANT_TO_CANON: Record<string, string> = {
  // 四库全书高频异体字
  "尅": "克", "剋": "克", "隂": "阴", "陰": "阴", "陽": "阳", "嵗": "岁", "歲": "岁",
  "㑹": "会", "會": "会", "徳": "德", "夘": "卯", "竒": "奇", "厯": "历", "曆": "历",
  "歷": "历", "㸔": "看", "葢": "盖", "蓋": "盖", "扵": "于", "於": "于", "為": "为",
  "爲": "为", "與": "与", "無": "无", "凢": "凡", "玅": "妙", "羣": "群", "兾": "冀",
  "夀": "寿", "壽": "寿", "眀": "明", "䘮": "丧", "喪": "丧", "頼": "赖", "賴": "赖",
  "逺": "远", "遠": "远", "冡": "冢", "録": "录", "錄": "录", "説": "说", "說": "说",
  "噐": "器", "畧": "略", "淂": "得", "眞": "真", "衝": "冲", "沖": "冲",
  // 术数高频繁体 -> 简体（严格 1-to-1 无重复键）
  "貴": "贵", "財": "财", "祿": "禄", "傷": "伤", "門": "门", "離": "离", "宮": "宫",
  "馬": "马", "驛": "驿", "華": "华", "經": "经", "傳": "传", "斷": "断", "靈": "灵",
  "運": "运", "飛": "飞", "數": "数", "動": "动", "變": "变", "龍": "龙", "騰": "腾",
  "將": "将", "書": "书", "擇": "择", "殺": "杀", "絕": "绝", "養": "养", "臨": "临",
  "時": "时", "節": "节", "氣": "气", "虛": "虚", "實": "实", "榮": "荣", "親": "亲",
  "壞": "坏", "業": "业", "鸞": "鸾", "敗": "败", "錯": "错", "開": "开", "驚": "惊",
  "輔": "辅", "盤": "盘", "儀": "仪", "體": "体", "剛": "刚", "調": "调", "論": "论",
  "賦": "赋", "訣": "诀", "總": "总", "雜": "杂", "極": "极", "觀": "观", "聲": "声",
  "韻": "韵", "藥": "药", "貧": "贫", "賤": "贱", "婦": "妇", "綬": "绶", "庫": "库",
  "長": "长", "應": "应", "辭": "辞", "課": "课", "陳": "陈", "滿": "满", "執": "执",
  "閉": "闭", "風": "风", "勢": "势", "權": "权", "羅": "罗", "鈴": "铃", "鉞": "钺",
  "來": "来", "從": "从", "進": "进", "順": "顺", "獨": "独", "歸": "归", "遊": "游",
  "衛": "卫", "護": "护", "敵": "敌", "戰": "战", "關": "关", "攔": "拦", "駕": "驾",
  "測": "测", "漢": "汉", "當": "当", "發": "发", "頭": "头", "雙": "双", "對": "对",
  "屬": "属", "專": "专", "學": "学", "問": "问", "點": "点", "顯": "显", "隱": "隐",
  "眾": "众", "奮": "奋", "鬱": "郁", "濁": "浊", "閒": "闲", "絆": "绊", "貞": "贞",
  "萬": "万", "機": "机", "緘": "缄", "佈": "布", "則": "则", "聾": "聋", "豈": "岂",
  "細": "细", "詳": "详", "禍": "祸", "災": "灾", "義": "义", "師": "师", "謙": "谦",
  "隨": "随", "蠱": "蛊", "賁": "贲", "剝": "剥", "復": "复", "頤": "颐", "過": "过",
  "習": "习", "壯": "壮", "晉": "晋", "損": "损", "漸": "渐", "豐": "丰", "渙": "涣",
  "濟": "济", "繫": "系", "兌": "兑", "恆": "恒", "紀": "纪", "辯": "辩", "圖": "图",
  "澤": "泽", "訟": "讼", "遯": "遁",
  "驗": "验", "醫": "医", "遷": "迁", "築": "筑", "納": "纳", "徵": "征", "尋": "寻",
  "據": "据", "網": "网", "鑑": "鉴", "鑒": "鉴", "評": "评", "註": "注", "統": "统",
  "綱": "纲", "領": "领", "單": "单", "兒": "儿", "孫": "孙",
};

export function normalizeForClassicMatch(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    out += CHAR_VARIANT_TO_CANON[ch] || ch;
  }
  return out;
}

export async function loadKnowledgeIndex(): Promise<KnowledgeEntry[]> {
  if (cachedIndex) return cachedIndex;
  if (inflightIndex) return inflightIndex;
  inflightIndex = (async () => {
    try {
      const resp = await fetch("./skills/knowledge_index.json");
      if (!resp.ok) return [];
      const data = await resp.json();
      cachedIndex = Array.isArray(data) ? data : [];
      return cachedIndex;
    } catch {
      return [];
    } finally {
      inflightIndex = null;
    }
  })();
  return inflightIndex;
}

// V4 冷门术数藏经阁已核验原典补充条文（严禁伪造《牙牌神数》125签古诗或未公开条文，仅收录公版可核查原文）
const V4_RARE_TREASURY_CLASSICS: ClassicEntry[] = [
  {
    id: "v4-xct-1",
    category: "xiaochengtu",
    book: "周易·说卦传",
    chapter: "第五章·后天八卦方位",
    edition: "通行十三经注疏本（霍斐然《周易小成图》地盘本源）",
    school: "霍斐然《周易小成图》洛书九宫派",
    original_text: "帝出乎震，齐乎巽，相见乎离，致役乎坤，说言乎兑，战乎乾，劳乎坎，成言乎艮。",
    explanation: "《周易小成图》以后天八卦配洛书九宫为地盘（坎一、坤二、震三、巽四、中五、乾六、兑七、艮八、离九），再以本卦、互卦、变卦落九宫为天盘，观四正四隅天地盘合参。",
    keywords: ["小成图", "九宫", "四正", "四隅", "中宫", "震", "巽", "离", "坤", "兑", "乾", "坎", "艮"],
  },
  {
    id: "v4-xct-2",
    category: "xiaochengtu",
    book: "周易·系辞上",
    chapter: "第十一章·阖户辟户",
    edition: "通行十三经注疏本（小成图「阖辟往来」四象本源）",
    school: "霍斐然《周易小成图》洛书九宫派",
    original_text: "是故阖户谓之坤，辟户谓之乾，一阖一辟谓之变，往来不穷谓之通。",
    explanation: "小成图以「阖、辟、往、来」四象统摄九宫动静开合：阖主收敛藏蓄，辟主开启发用，往主外行拓展，来主内归收束。",
    keywords: ["阖", "辟", "往", "来", "阖辟往来", "动爻", "变卦", "中宫"],
  },
  {
    id: "v4-hjjs-1",
    category: "huangji-jingshi",
    book: "皇极经世书",
    chapter: "观物内篇·观物篇第六十",
    edition: "四库全书子部术数类 / ctext 通行校本（北宋·邵雍著）",
    school: "邵雍先天象数派",
    original_text: "日经天之元，月经天之会，星经天之运，辰经天之世。元之元一，元之会十二，元之运三百六十，元之世四千三百二十。",
    explanation: "邵雍以元、会、运、世四级历法架构统摄天地大运（一元十二会、三百六十运、四千三百二十世），并去乾坤坎离四正卦，以先天六十卦依次配值会、运、世、年，专论宏观时代气候。",
    keywords: ["皇极经世", "元会运世", "午会", "值年卦", "世卦", "旬卦", "六十卦"],
  },
  {
    id: "v4-hjgc-1",
    category: "huangji-guice",
    book: "周易·系辞上",
    chapter: "第九章·大衍之数",
    edition: "通行十三经注疏本",
    school: "太玄大衍轨策数派",
    original_text: "乾之策二百一十有六，坤之策百四十有四，凡三百有六十，当期之日。二篇之策，万有一千五百二十，当万物之数也。",
    explanation: "大衍轨策以老阳爻 36 策、老阴爻 24 策推演卦策，结合扬雄《太玄经》干支太玄数（甲己子午九等）求四柱天数、地数与先天体用。",
    keywords: ["皇极轨策", "大衍", "策数", "轨数", "太玄数", "天数", "地数"],
  },
  {
    id: "v4-cz-1",
    category: "cezi",
    book: "测字秘牒",
    chapter: "卷一·测字十法·装头测法",
    edition: "清·程省原刊本 / 维基文库校本",
    school: "程省测字十法派",
    original_text: "字从太极出，各具首尾，各有结构。测字之法不离羲画之理，生生化化，变幻万端，因其所问之事而推之，据吾所触之几而断之，百不失一。",
    explanation: "清代程省《测字秘牒》立装头、接脚、穿心、包笼、破解、添笔、减笔、对关、摘字、观梅十法，强调须紧扣实际字形结构与当下所问之事活变拆解，切忌脱离实字妄测。",
    keywords: ["测字", "拆字", "十法", "装头", "接脚", "穿心", "包笼", "破解", "康熙笔画", "梅花字卦"],
  },
];

/**
 * 项目整理规则（非古籍原典）：
 * 无公版原书依据的现代操作规范严禁放入古籍列表，严禁伪造原文、版本或章节，
 * 必须在 UI、提示词、复制、内置 AI 与追问中与古籍引文严格区分。
 */
export const PROJECT_COMPILED_RULES: ReadonlyArray<ProjectRuleNote> = [
  {
    id: "v4-vedic-kp249-1",
    skill_id: "vedic-prashna",
    method: "kp249",
    title: "KP 1–249 报数定宫与子主星推演口径",
    source_type: "project_compiled_rule",
    source_label: "项目整理规则（非古籍原典）",
    summary: "本条为项目据 KP 1–249 现代恒星占星公开数理规则整理的操作说明，不含原书原文、版本或章节引文。",
    rule_points: [
      "1–249 报数按 27 星宿（每宿 13°20′00″）与 Vimshottari 不等比例子分区及星座边界（30° 整数倍）精确切分，以所落子分区起点度分秒作为第一宫报数上升，严禁将起盘时刻即时上升误作报数上升。",
      "断事以报数上升及所问宫位之星座主、宿主与子主星（Sub-Lord）象征关系为核心，并参短期月亮过境应期，仅限当次即时问事范围。",
      "本地古籍库暂未收录 KP 原著授权原文，故本模式不输出古籍原典引文；严禁将本规则说明改写或伪装为原书引文。",
    ],
    disclaimer: "非古籍原文 · 无原书章节与版本出处，不可作为古籍引文引用。",
  },
];

const COMPILED_DIGEST_CATEGORIES = new Set([
  "tarot",
  "lenormand",
  "runes",
  "geomancy",
  "numerology",
  "mayan",
  "humandesign",
  "western",
  "vedic",
]);

const COMPILED_ENTRY_ID_PREFIXES = [
  "qimen-c-",
  "jk_gen_",
  "fs_star_",
  "lq_hex_",
  "xy_rel_",
  "zr_rule_",
];

const COMPILED_EXACT_IDS = new Set([
  "heluo_01",
  "heluo_02",
  "hl_rule_2",
  "hl_rule_3",
  "hl_rule_4",
  "hl_rule_5",
  "hl_rule_6",
  "xiuyao_01",
  "xiuyao_02",
  "lingqijing_01",
  "lingqijing_02",
  "jinkoujue_02",
  "zeri_02",
]);

const VERIFIED_V4_IDS = new Set(V4_RARE_TREASURY_CLASSICS.map((c) => c.id));

/**
 * P1-3 + V5-S6-B: 诚实标注每条词条的来源层级（严禁篡改 public/classics/classics_db.json 原文）：
 * - verified_primary_original: 经核验中文公版原典原句或传统歌诀摘录
 * - compiled_reference_digest: 现代中文整理词条/译介提要/辑要/全解（含外文体系译介、奇门/金口诀/玄空/灵棋/宿曜/择日/河洛白话整理项）
 */
export function classifyClassicProvenance(entry: ClassicEntry): {
  provenance_tier: ClassicProvenanceTier;
  provenance_label: string;
} {
  if (VERIFIED_V4_IDS.has(entry.id)) {
    return {
      provenance_tier: "verified_primary_original",
      provenance_label: "公版古籍核验原句",
    };
  }
  if (COMPILED_DIGEST_CATEGORIES.has(entry.category)) {
    return {
      provenance_tier: "compiled_reference_digest",
      provenance_label: "体系整理词条与译介释义（非原书逐字原文）",
    };
  }
  if (COMPILED_ENTRY_ID_PREFIXES.some((p) => entry.id.startsWith(p)) || COMPILED_EXACT_IDS.has(entry.id)) {
    return {
      provenance_tier: "compiled_reference_digest",
      provenance_label: "体系整理提要与释义（非原书逐字原文；逐字原文见公版全本）",
    };
  }
  if (/辑要|全解|深度百科|要义/.test(entry.book)) {
    return {
      provenance_tier: "compiled_reference_digest",
      provenance_label: "项目整理词条与释义（非原书逐字原文）",
    };
  }
  return {
    provenance_tier: "verified_primary_original",
    provenance_label: "古籍原典摘录（附释义）",
  };
}

function decorateClassicProvenance(entry: ClassicEntry): ClassicEntry {
  const { provenance_tier, provenance_label } = classifyClassicProvenance(entry);
  return {
    ...entry,
    provenance_tier,
    provenance_label,
  };
}

export async function loadClassicsDb(): Promise<ClassicEntry[]> {
  if (cachedClassics) return cachedClassics;
  if (inflightClassics) return inflightClassics;
  inflightClassics = (async () => {
    try {
      const resp = await fetch("./classics/classics_db.json");
      if (!resp.ok) {
        cachedClassics = V4_RARE_TREASURY_CLASSICS.map(decorateClassicProvenance);
        return cachedClassics;
      }
      const data = await resp.json();
      const base = Array.isArray(data) ? data : [];
      cachedClassics = [...base, ...V4_RARE_TREASURY_CLASSICS].map(decorateClassicProvenance);
      return cachedClassics;
    } catch {
      cachedClassics = V4_RARE_TREASURY_CLASSICS.map(decorateClassicProvenance);
      return cachedClassics;
    } finally {
      inflightClassics = null;
    }
  })();
  return inflightClassics;
}

export async function loadFullBookCatalog(): Promise<FullBookCatalogItem[]> {
  if (cachedBookCatalog) return cachedBookCatalog;
  if (inflightBookCatalog) return inflightBookCatalog;
  inflightBookCatalog = (async () => {
    try {
      const resp = await fetch("./books/catalog.json");
      if (!resp.ok) return [];
      const data = await resp.json();
      cachedBookCatalog = Array.isArray(data) ? data : [];
      return cachedBookCatalog;
    } catch {
      return [];
    } finally {
      inflightBookCatalog = null;
    }
  })();
  return inflightBookCatalog;
}

async function loadSingleBook(bookId: string): Promise<FullBookPayload | null> {
  if (cachedBooks.has(bookId)) return cachedBooks.get(bookId)!;
  const pending = inflightBooks.get(bookId);
  if (pending) return pending;
  const req = (async () => {
    try {
      const resp = await fetch(`./books/${bookId}.json`);
      if (!resp.ok) return null;
      const data = (await resp.json()) as FullBookPayload;
      if (data && Array.isArray(data.chapters)) {
        cachedBooks.set(bookId, data);
        return data;
      }
      return null;
    } catch {
      return null;
    } finally {
      inflightBooks.delete(bookId);
    }
  })();
  inflightBooks.set(bookId, req);
  return req;
}

export async function loadFullBookById(bookId: string): Promise<FullBookPayload | null> {
  return loadSingleBook(bookId);
}

export function mapSkillToClassicCategories(skillId: string): string[] {
  if (skillId === "bazi") return ["bazi"];
  if (skillId === "ziwei") return ["ziwei"];
  if (skillId === "bazi-ziwei" || skillId === "mingyu") return ["bazi", "ziwei"];
  if (skillId === "qizheng-siyu") return ["qizheng"];
  if (skillId === "western-astro") return ["western"];
  if (skillId === "tarot") return ["tarot"];
  if (skillId === "tenpai-kanxiang") return ["kanxiang"];
  if (skillId === "qimen-forecast") return ["qimen"];
  if (skillId === "liuyao-divination") return ["liuyao"];
  if (skillId === "meihua-yishu") return ["meihua"];
  if (skillId === "liuren-skill") return ["daliuren"];
  if (skillId === "xiaoliuren-divination") return ["xiaoliuren"];
  if (skillId === "taiyi-skill") return ["taiyi"];
  if (skillId === "dayan-yijing" || skillId === "lianshan-yi") return ["yijing"];
  if (skillId === "jinkoujue") return ["jinkoujue", "daliuren"];
  if (skillId === "xuankong-feixing") return ["fengshui"];
  if (skillId === "lingqijing") return ["lingqijing"];
  if (skillId === "heluo-lishu") return ["heluo", "yijing"];
  if (skillId === "xiuyao-hehun") return ["xiuyao"];
  if (skillId === "zeri-huangli") return ["zeri"];
  if (skillId === "lenormand") return ["lenormand"];
  if (skillId === "runes") return ["runes"];
  if (skillId === "geomancy") return ["geomancy"];
  if (skillId === "numerology") return ["numerology"];
  if (skillId === "mayan-tzolkin") return ["mayan"];
  if (skillId === "human-design") return ["humandesign"];
  if (skillId === "xiaochengtu") return ["xiaochengtu", "yijing"];
  if (skillId === "yapai-shenshu") return ["yapai-shenshu"]; // 暂无开源125签诗，不硬配无关古籍
  if (skillId === "huangji-jingshi") return ["huangji-jingshi"];
  if (skillId === "huangji-guice") return ["huangji-guice"];
  if (skillId === "yanqin") return ["yanqin"];
  if (skillId === "cezi") return ["cezi"];
  if (skillId.startsWith("vedic")) return ["vedic"];
  if (skillId === "cross-system") return ["bazi", "ziwei", "qizheng", "western", "vedic", "qimen", "liuyao"];
  return ["yijing"];
}

export function mapSkillToBookIds(skillId: string, catalog: FullBookCatalogItem[]): string[] {
  // 严格门当户对：无对应中文公版全本的印度/西方/世界体系返回空数组，绝不强行兜底挂《周易》；
  // 且严格排除标缺（completeness === "missing" 或 chapter_count === 0）书目（如《河洛理数》已诚实标缺）
  const explicit: Record<string, string[]> = {
    bazi: ["ditiansui", "qiongtongbaojian", "sanmingtonghui", "yuanhaiziping", "shenfengtongkao"],
    ziwei: ["ziweiquanshu"],
    "bazi-ziwei": ["ditiansui", "ziweiquanshu", "qiongtongbaojian", "sanmingtonghui", "yuanhaiziping"],
    mingyu: ["ditiansui", "ziweiquanshu"],
    "qimen-forecast": ["yanbodiaosou", "qimentongzong"],
    "xuankong-feixing": ["zangshu"],
    "liuyao-divination": ["zengshanbuyi", "zhouyi"],
    "meihua-yishu": ["meihuayishu", "zhouyi"],
    "liuren-skill": ["daliurenzhinan"],
    jinkoujue: ["daliurenzhinan"],
    "xiaoliuren-divination": ["yuxiaji"],
    "taiyi-skill": ["taiyijinjing"],
    "dayan-yijing": ["zhouyi"],
    "lianshan-yi": ["zhouyi"],
    // V5-S6-B: 《河洛理数》公版全本已诚实标缺（原错植《皇极经世书》已正名移出），仅对照《周易》卦爻原典
    "heluo-lishu": ["zhouyi"],
    lingqijing: ["lingqijing"],
    "zeri-huangli": ["xiejibianfang", "yuxiaji"],
    "qizheng-siyu": ["guolaoxingzong", "xiuyaojing"],
    "xiuyao-hehun": ["xiuyaojing"],
    "tenpai-kanxiang": ["bingjian"],
    // 人类图 64 闸门源自《周易》64 卦，可保留《周易》对照
    "human-design": ["zhouyi"],
    // 印度吠陀占星、西洋占星、塔罗、雷诺曼、卢恩、地占、灵数、玛雅历：暂无中文全本，只查本门整理词条，绝不乱挂《周易》
    "western-astro": [],
    tarot: [],
    lenormand: [],
    runes: [],
    geomancy: [],
    numerology: [],
    "mayan-tzolkin": [],
    xiaochengtu: ["zhouyi"],
    "yapai-shenshu": [],
    // V5-S6-B: 正名归位后的《皇极经世书 (四库全书本)》正式对接皇极经世模块
    "huangji-jingshi": ["huangjijingshi"],
    "huangji-guice": ["zhouyi"],
    yanqin: [],
    cezi: [],
  };

  if (skillId.startsWith("vedic")) return [];

  const available = new Set(
    catalog
      .filter((b) => b.completeness !== "missing" && b.chapter_count > 0)
      .map((b) => b.id)
  );
  if (skillId in explicit) {
    return explicit[skillId].filter((id) => available.has(id));
  }
  const cats = new Set(mapSkillToClassicCategories(skillId));
  return catalog
    .filter((b) => b.completeness !== "missing" && b.chapter_count > 0 && cats.has(b.category))
    .map((b) => b.id)
    .slice(0, 4);
}

export interface CitationSearchOptions {
  strict?: boolean;
  question?: string;
  contextJson?: Record<string, unknown>;
}

export type ChartGender = "male" | "female" | "unknown";

export function resolveChartGender(contextJson?: Record<string, unknown>): ChartGender {
  if (!contextJson || typeof contextJson !== "object") return "unknown";
  const c = contextJson as any;
  const rawList = [
    c?.bazi?.gender,
    c?.ziwei?.gender,
    c?.gender,
    c?.profile?.gender,
    c?.bazi?.pillars?.day?.shi_shen_gan,
  ];
  for (const raw of rawList) {
    const s = String(raw || "").trim().toLowerCase();
    if (!s) continue;
    if (s === "male" || s === "男" || s === "元男" || s === "乾造") return "male";
    if (s === "female" || s === "女" || s === "元女" || s === "坤造") return "female";
  }
  const sum = typeof c?.summary_zh === "string" ? c.summary_zh : "";
  if (sum) {
    const hasMale = /乾造|元男|男命/.test(sum);
    const hasFemale = /坤造|元女|女命/.test(sum);
    if (hasMale && !hasFemale) return "male";
    if (hasFemale && !hasMale) return "female";
  }
  return "unknown";
}

const FEMALE_EXCLUSIVE_CLASSIC_RE =
  /女命|坤造|妇人|阴命|论女|女格|女造|克夫|夫星|产厄|寡妇|贞洁|女流|女子命|崖泉女命/;
const MALE_EXCLUSIVE_CLASSIC_RE = /男命专|论男命|乾造专|克妻|纳妾/;

export function isGenderExcludedClassicText(
  text: string,
  gender: ChartGender,
  question?: string
): boolean {
  if (!text) return false;
  const norm = normalizeForClassicMatch(text);
  if (gender === "male") {
    return FEMALE_EXCLUSIVE_CLASSIC_RE.test(norm);
  }
  if (gender === "female") {
    return MALE_EXCLUSIVE_CLASSIC_RE.test(norm);
  }
  if (!/女命|女性|女方/.test(question || "") && /女命|坤造|论女命|崖泉女命/.test(norm)) {
    return true;
  }
  return false;
}

const SYSTEM_QUESTION_TOPIC_RULES: Record<string, ReadonlyArray<[RegExp, string[]]>> = {
  bazi: [
    [/工作|跳槽|事业|职场|升职|官运|求职|创业|仕途|晋升/, ["事业", "官禄", "功名", "仕途", "贵气", "正官", "官星", "印绶", "贵人", "爵禄"]],
    [/财|收入|投资|赚钱|副业|理财|求财|财富|发财/, ["财星", "财库", "富贵", "生财", "求财", "田产", "金宝", "偏财", "正财", "财源"]],
    [/子女|孩子|六亲|父母|兄弟|家庭/, ["六亲", "子息", "父母", "兄弟", "子女"]],
    [/健康|身体|疾病|睡眠/, ["疾病", "脏腑", "调候", "五行", "寿夭"]],
    [/学业|考试|升学|考公/, ["印绶", "科甲", "文昌", "功名"]],
  ],
  ziwei: [
    [/工作|跳槽|事业|职场|升职|创业|仕途/, ["官禄", "事业", "功名", "紫微", "太阳", "化权"]],
    [/财|收入|投资|赚钱|理财|求财/, ["财帛", "太阴", "武曲", "禄存", "化禄", "富贵"]],
    [/健康|身体|疾病/, ["疾厄", "天梁", "疾病"]],
  ],
  "liuyao-divination": [
    [/工作|面试|跳槽|事业|升职|考/, ["功名", "官鬼", "父母", "世应"]],
    [/财|收入|投资|赚钱|求财|生意/, ["求财", "妻财", "子孙"]],
    [/婚|感情|恋爱|伴侣/, ["婚姻", "妻财", "官鬼"]],
    [/健康|身体|疾病/, ["疾病", "子孙", "官鬼"]],
    [/出行|旅游|远行|行人/, ["出行", "行人", "驿马"]],
    [/家宅|搬家|买房|房产/, ["家宅", "父母"]],
  ],
  "qimen-forecast": [
    [/工作|面试|事业|合作|谈判|签约/, ["开门", "值符", "六合"]],
    [/财|投资|生意|求财/, ["生门", "求财", "甲子戊"]],
    [/婚|感情|恋爱/, ["六合", "乙奇", "庚"]],
    [/健康|疾病|身体/, ["天芮", "天心", "生门"]],
  ],
  "zeri-huangli": [
    [/婚|嫁娶|领证|订婚/, ["嫁娶", "纳采"]],
    [/开业|开市|签约|上任|求职/, ["开市", "立券", "赴任", "上官"]],
    [/搬家|入宅|装修|动土|建房/, ["移徙", "入宅", "修造", "动土"]],
    [/出行|旅游|远行/, ["出行"]],
  ],
  "xuankong-feixing": [
    [/家|房|风水|装修|布局|坐向/, ["生气", "风水", "山势", "水", "龙"]],
  ],
  "huangji-jingshi": [
    [/大势|宏观|周期|时代|行业|年运/, ["元会", "运世", "观物", "治乱", "太极"]],
  ],
};

const GENERAL_CHINESE_QUESTION_TOPICS: ReadonlyArray<[RegExp, string[]]> = [
  [/工作|跳槽|事业|职场|升职|求职|创业/, ["事业", "官", "禄"]],
  [/财|收入|投资|赚钱|理财|求财/, ["财", "禄"]],
  [/婚|感情|恋爱|伴侣|桃花/, ["婚姻", "夫妻", "和合"]],
  [/健康|身体|疾病/, ["疾病", "五行"]],
];

const NON_CHINESE_SKILLS = new Set([
  "western-astro",
  "tarot",
  "lenormand",
  "runes",
  "geomancy",
  "numerology",
  "mayan-tzolkin",
  "human-design",
]);

export function extractQuestionTerms(
  question?: string,
  skillId?: string,
  contextJson?: Record<string, unknown>
): string[] {
  if (!question || !question.trim()) return [];
  if (skillId === "vedic-prashna") return [];
  if (skillId && (skillId.startsWith("vedic") || NON_CHINESE_SKILLS.has(skillId))) {
    return [];
  }
  const gender = resolveChartGender(contextJson);
  // 暂缓的 mingyu 维持 S6-B 原有检索词逻辑，避免间接漂移
  if (skillId === "mingyu") {
    const legacyBaziZiwei: ReadonlyArray<[RegExp, string[]]> = [
      [/工作|跳槽|事业|职场|升职|官运|求职|创业/, ["正官", "七杀", "官星", "格局", "官禄", "紫微", "太阳", "化权"]],
      [/财|收入|投资|赚钱|副业|理财|求财/, ["正财", "偏财", "财星", "禄", "财帛", "太阴", "武曲", "禄存", "化禄"]],
      [/婚|感情|恋爱|伴侣|桃花|配偶|夫妻/, ["妻妾", "女命", "婚姻", "夫妻", "桃花", "贪狼"]],
      [/子女|孩子|六亲|父母|兄弟|家庭/, ["六亲", "子息", "父母", "兄弟"]],
      [/健康|身体|疾病|睡眠/, ["疾病", "脏腑", "调候", "五行", "疾厄", "天梁"]],
      [/学业|考试|升学|考公/, ["印绶", "科甲", "文昌"]],
    ];
    const out: string[] = [];
    for (const [re, words] of legacyBaziZiwei) {
      if (re.test(question)) out.push(...words);
    }
    return Array.from(new Set(out));
  }

  const rules =
    (skillId && SYSTEM_QUESTION_TOPIC_RULES[skillId]) ||
    (skillId === "bazi-ziwei"
      ? [...SYSTEM_QUESTION_TOPIC_RULES.bazi, ...SYSTEM_QUESTION_TOPIC_RULES.ziwei]
      : GENERAL_CHINESE_QUESTION_TOPICS);
  const out: string[] = [];
  for (const [re, words] of rules) {
    if (re.test(question)) out.push(...words);
  }
  // 男女命严格隔离的婚恋主题词
  if (/婚|感情|恋爱|伴侣|桃花|配偶|夫妻|结婚|情感/.test(question)) {
    if (skillId === "bazi" || skillId === "bazi-ziwei") {
      if (gender === "male") {
        out.push("婚姻", "夫妻", "妻财", "妻宫", "妻星", "配偶", "妻室", "婚配", "桃花");
      } else if (gender === "female") {
        out.push("婚姻", "夫妻", "夫星", "夫宫", "配偶", "女命", "官星", "婚配", "桃花");
      } else {
        out.push("婚姻", "夫妻", "配偶", "婚配", "桃花");
      }
    }
    if (skillId === "ziwei" || skillId === "bazi-ziwei") {
      if (gender === "female") out.push("夫妻", "女命", "桃花", "贪狼", "红鸾");
      else out.push("夫妻", "桃花", "贪狼", "红鸾", "配偶");
    }
  }
  return Array.from(new Set(out));
}

/**
 * 结构化古籍元数据表（按术数、用途、方法、盘面条件匹配；严禁篡改原典文本，禁止仅依赖关键词黑名单）
 */
const CLASSIC_STRUCTURED_META: Record<string, ClassicStructuredMeta> = {
  "vedic-c-1": {
    allowedSkills: ["vedic-core", "vedic-calculator", "vedic-career", "vedic-love", "vedic-rectifier", "vedic-reader"],
    purposes: ["natal_birth", "specialized", "rectification", "image_reading"],
    methods: ["vimshottari_dasha", "d9_navamsa"],
    requiresChartConditions: ["has_dasha"],
  },
  "vedic-c-2": {
    allowedSkills: ["vedic-prashna"],
    purposes: ["divination"],
    methods: ["classical_prashna"],
    requiresChartConditions: ["has_tajika"],
  },
  "vedic-c-3": {
    allowedSkills: ["vedic-core", "vedic-calculator", "vedic-career", "vedic-love", "vedic-synastry", "vedic-rectifier", "vedic-reader"],
    purposes: ["natal_birth", "specialized", "synastry", "rectification", "image_reading"],
    methods: ["general"],
  },
  "vedic-c-4": {
    allowedSkills: ["vedic-core", "vedic-calculator", "vedic-career", "vedic-reader"],
    purposes: ["natal_birth", "specialized", "image_reading"],
    methods: ["vimshottari_dasha"],
    requiresChartConditions: ["has_dasha"],
  },
  "vedic-c-5": {
    allowedSkills: ["vedic-core", "vedic-calculator", "vedic-career", "vedic-love", "vedic-rectifier", "vedic-reader"],
    purposes: ["natal_birth", "specialized", "rectification", "image_reading"],
    methods: ["general"],
  },
  "vedic-c-6": {
    allowedSkills: ["vedic-prashna"],
    purposes: ["divination"],
    methods: ["kp249"],
    // vedic-c-6 释义明确要求「大运许可」，无真实大运依据时严禁匹配
    requiresChartConditions: ["has_kp_number", "has_dasha"],
  },
  "vedic-c-7": {
    allowedSkills: ["vedic-core", "vedic-calculator", "vedic-career", "vedic-love", "vedic-rectifier", "vedic-reader"],
    purposes: ["natal_birth", "specialized", "rectification", "image_reading"],
    methods: ["vimshottari_dasha"],
    requiresChartConditions: ["has_dasha"],
  },
  "vedic-c-8": {
    allowedSkills: ["vedic-core", "vedic-calculator", "vedic-love", "vedic-synastry", "vedic-reader"],
    purposes: ["natal_birth", "specialized", "synastry", "image_reading"],
    methods: ["d9_navamsa"],
    requiresChartConditions: ["has_d9"],
  },
};

export interface StructuredMatchContext {
  skillId: string;
  purpose: SkillPurpose;
  method: ClassicMethodTag;
  conditions: Set<ChartConditionFlag>;
}

export function resolveStructuredMatchContext(
  skillId: string,
  contextJson?: Record<string, unknown>
): StructuredMatchContext {
  const purpose: SkillPurpose = SKILL_CAPABILITY_WHITELIST[skillId]?.purpose ?? "divination";
  const c = (contextJson && typeof contextJson === "object" ? contextJson : {}) as any;
  const conditions = new Set<ChartConditionFlag>();
  let method: ClassicMethodTag = "general";

  if (skillId === "vedic-prashna") {
    const summaryStr = typeof c?.summary_zh === "string" ? c.summary_zh : "";
    const hasKpNumber =
      Boolean(c?.kp_mapping && typeof c.kp_mapping === "object") ||
      (Number.isInteger(c?.kp_number) && c.kp_number >= 1 && c.kp_number <= 249) ||
      /报数编号[：:]\s*第\s*\d+\s*号/.test(summaryStr);
    const modeStr = typeof c?.prashna_mode === "string" ? c.prashna_mode : "";
    const isKpMode = hasKpNumber || /kp\s*1[-–]?249|报数/i.test(`${modeStr} ${summaryStr}`);
    const hasTajika = Boolean(c?.tajika_contact) || /古典|tajika|shatpanchasika|五十六颂/i.test(`${modeStr} ${summaryStr}`);

    if (isKpMode) {
      method = "kp249";
      if (hasKpNumber) conditions.add("has_kp_number");
    } else if (hasTajika) {
      method = "classical_prashna";
      conditions.add("has_tajika");
    } else {
      // 无明确模式与盘面依据时保持严格隔离，不赋予古典或 KP249 任意条件
      method = "general";
    }
    // 印度即时占卜仅在显式提供有效 prashna_dasha 时才视为具备大运依据
    if (Array.isArray(c?.prashna_dasha) && c.prashna_dasha.length > 0) {
      conditions.add("has_dasha");
    }
    return { skillId, purpose, method, conditions };
  }

  if (skillId.startsWith("vedic")) {
    const dashaArr = c?.chart_a?.vimshottari_dasha;
    const summaryStr = typeof c?.summary_zh === "string" ? c.summary_zh : "";
    if ((Array.isArray(dashaArr) && dashaArr.length > 0) || /大运周期[：:]\s*[^\n]*\(\d{4}/.test(summaryStr)) {
      conditions.add("has_dasha");
      method = "vimshottari_dasha";
    }
    if (c?.chart_a?.lagna_ascendant?.d9_navamsa || /九分盘/.test(summaryStr)) {
      conditions.add("has_d9");
    }
    if (c?.chart_b && typeof c.chart_b === "object") {
      conditions.add("has_synastry");
      method = "ashtakoota";
    }
    // 识图模式（无结构化经度）允许展示基础本命概论条目，不要求结构化大运数组
    if (skillId === "vedic-reader" && c?.source === "uploaded_chart_image") {
      conditions.add("has_dasha");
      conditions.add("has_d9");
    }
  }

  return { skillId, purpose, method, conditions };
}

function getClassicStructuredMeta(entry: ClassicEntry): ClassicStructuredMeta | null {
  if (CLASSIC_STRUCTURED_META[entry.id]) {
    return CLASSIC_STRUCTURED_META[entry.id];
  }
  if (entry.category === "vedic") {
    if (entry.id.startsWith("vedic_dasha_")) {
      return {
        allowedSkills: ["vedic-core", "vedic-calculator", "vedic-career", "vedic-love", "vedic-rectifier", "vedic-reader"],
        purposes: ["natal_birth", "specialized", "rectification", "image_reading"],
        methods: ["vimshottari_dasha"],
        requiresChartConditions: ["has_dasha"],
      };
    }
    if (entry.id.startsWith("vedic_nak_")) {
      return {
        allowedSkills: ["vedic-core", "vedic-calculator", "vedic-career", "vedic-love", "vedic-synastry", "vedic-rectifier", "vedic-reader"],
        purposes: ["natal_birth", "specialized", "synastry", "rectification", "image_reading"],
        methods: ["general"],
      };
    }
    return {
      allowedSkills: ["vedic-core", "vedic-calculator", "vedic-career", "vedic-love", "vedic-synastry", "vedic-rectifier", "vedic-reader"],
      purposes: ["natal_birth", "specialized", "synastry", "rectification", "image_reading"],
      methods: ["general"],
    };
  }
  return null;
}

/**
 * 按术数、用途、方法、盘面条件结构化判定古籍条目是否允许匹配，严禁篡改原典文本
 */
export function isClassicAllowedForSkill(
  skillId: string,
  entry: ClassicEntry,
  contextJson?: Record<string, unknown>
): boolean {
  const matchCtx = resolveStructuredMatchContext(skillId, contextJson);
  const meta = getClassicStructuredMeta(entry);
  if (!meta) return true;

  if (meta.allowedSkills && !meta.allowedSkills.includes(matchCtx.skillId)) {
    return false;
  }
  if (!meta.purposes.includes(matchCtx.purpose)) {
    return false;
  }
  if (meta.methods && meta.methods.length > 0 && !meta.methods.includes("general")) {
    if (matchCtx.skillId === "vedic-prashna") {
      if (!meta.methods.includes(matchCtx.method)) return false;
    } else if (contextJson && matchCtx.method !== "general" && !meta.methods.includes(matchCtx.method)) {
      // 允许本命盘同时命中 d9_navamsa 与 vimshottari_dasha，只要对应盘面条件满足
      const hasAnyMatchingCond =
        meta.requiresChartConditions?.every((cond) => matchCtx.conditions.has(cond)) ?? false;
      if (!hasAnyMatchingCond) return false;
    }
  }
  if (meta.requiresChartConditions && meta.requiresChartConditions.length > 0) {
    for (const cond of meta.requiresChartConditions) {
      if (!matchCtx.conditions.has(cond)) return false;
    }
  }

  return true;
}

export function hasValidRareChartData(
  skillId: string,
  contextJson?: Record<string, unknown>
): boolean {
  if (!isRareTreasurySkill(skillId)) return true;
  if (!contextJson || typeof contextJson !== "object" || Object.keys(contextJson).length === 0) {
    return false;
  }
  const c = contextJson as any;
  if (typeof c.system === "string" && c.system && c.system !== skillId) return false;
  const sum = typeof c.summary_zh === "string" ? c.summary_zh : "";
  if (skillId === "xiaochengtu") return (Array.isArray(c.palaces) && c.palaces.length > 0) || sum.includes("【周易小成图九宫】");
  if (skillId === "yapai-shenshu") return (Array.isArray(c.triads) && c.triads.length > 0) || sum.includes("【牙牌神数");
  if (skillId === "huangji-jingshi") return Boolean(c.year_gua || c.shi_gua) || sum.includes("【皇极经世】");
  if (skillId === "huangji-guice") return typeof c.ce_shu === "number" || sum.includes("【皇极轨策");
  if (skillId === "yanqin") return Boolean(c.day_mansion?.fullName || c.hour_mansion?.fullName) || sum.includes("【演禽");
  if (skillId === "cezi") return Boolean(c.characters && Array.isArray(c.char_details) && c.char_details.length > 0) || sum.includes("【传统测字");
  return false;
}

/**
 * 暂缓模块 mingyu 的 S6-B 冻结兼容检索路径（B.1 保持当前 B 版 mingyu 输出 100% 不变，不改 mingyu 代码）
 */
function searchFullBooksMingyuFrozen(
  books: FullBookPayload[],
  chartTerms: Array<{ orig: string; norm: string; rank: number }>,
  questionTerms: Array<{ orig: string; norm: string }>,
  topK: number
): FullBookExcerpt[] {
  interface FrozenCand {
    bookIdx: number;
    chapterIdx: number;
    book: FullBookPayload;
    ch: FullBookChapter;
    score: number;
    matchedTerm: string;
    matchedQuestionTerm?: string;
    hitIdx: number;
    hitLen: number;
    clean: string;
  }
  const candidates: FrozenCand[] = [];
  for (let bookIdx = 0; bookIdx < books.length; bookIdx += 1) {
    const book = books[bookIdx];
    for (let chapterIdx = 0; chapterIdx < book.chapters.length; chapterIdx += 1) {
      const ch = book.chapters[chapterIdx];
      const clean = ch.content.replace(/__TOC__|__NOTOC__/g, "").replace(/\s+/g, " ").trim();
      if (clean.length < 30) continue;
      const normTitle = normalizeForClassicMatch(ch.title);
      const normClean = normalizeForClassicMatch(clean);
      let chartScore = 0;
      let bestTerm = "";
      let bestHitIdx = -1;
      let bestHitLen = 0;
      let bestTermScore = -1;
      let distinctChartHits = 0;
      for (const ct of chartTerms) {
        const titleHit = normTitle.includes(ct.norm);
        const bodyIdx = normClean.indexOf(ct.norm);
        if (!titleHit && bodyIdx < 0) continue;
        distinctChartHits += 1;
        const priorityBonus = ct.rank < 3 ? 3 : ct.rank < 6 ? 1 : 0;
        const termScore = (titleHit ? 9 : 0) + (bodyIdx >= 0 ? 6 : 0) + priorityBonus;
        chartScore += termScore;
        if (bodyIdx >= 0 && termScore > bestTermScore) {
          bestTermScore = termScore;
          bestTerm = ct.orig;
          bestHitIdx = bodyIdx;
          bestHitLen = ct.norm.length;
        } else if (bestHitIdx < 0 && titleHit) {
          bestTerm = ct.orig;
          bestHitIdx = 0;
          bestHitLen = Math.min(20, clean.length);
        }
      }
      if (distinctChartHits === 0 || bestHitIdx < 0) continue;
      let questionScore = 0;
      let matchedQuestionTerm: string | undefined;
      let questionBodyIdx = -1;
      let questionBodyLen = 0;
      for (const qt of questionTerms) {
        const qTitleHit = normTitle.includes(qt.norm);
        const qBodyIdx = normClean.indexOf(qt.norm);
        if (qTitleHit || qBodyIdx >= 0) {
          questionScore += (qTitleHit ? 6 : 0) + (qBodyIdx >= 0 ? 3 : 0);
          if (!matchedQuestionTerm) {
            matchedQuestionTerm = qt.orig;
            if (qBodyIdx >= 0) {
              questionBodyIdx = qBodyIdx;
              questionBodyLen = qt.norm.length;
            }
          }
        }
      }
      let anchorIdx = bestHitIdx;
      let anchorLen = bestHitLen;
      if (questionBodyIdx >= 0 && Math.abs(questionBodyIdx - bestHitIdx) <= 140) {
        anchorIdx = Math.min(bestHitIdx, questionBodyIdx);
        anchorLen = Math.max(bestHitIdx + bestHitLen, questionBodyIdx + questionBodyLen) - anchorIdx;
      }
      const prefacePenalty = /提要|目錄|目录|原序|^序\s*·/.test(ch.title) ? -4 : 0;
      const totalScore = chartScore + Math.min(questionScore, 14) + Math.min(distinctChartHits, 4) * 2 + prefacePenalty;
      candidates.push({
        bookIdx,
        chapterIdx,
        book,
        ch,
        score: totalScore,
        matchedTerm: bestTerm,
        matchedQuestionTerm,
        hitIdx: anchorIdx,
        hitLen: anchorLen,
        clean,
      });
    }
  }
  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.bookIdx !== b.bookIdx) return a.bookIdx - b.bookIdx;
    return a.chapterIdx - b.chapterIdx;
  });
  const results: FullBookExcerpt[] = [];
  const seenKeys = new Set<string>();
  const perBookCount = new Map<string, number>();
  const maxPerBook = books.length > 1 ? 2 : topK;
  for (const cand of candidates) {
    if (results.length >= topK) break;
    const used = perBookCount.get(cand.book.id) || 0;
    if (used >= maxPerBook) continue;
    const dedupKey = `${cand.book.id}:${cand.ch.title}`;
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);
    perBookCount.set(cand.book.id, used + 1);
    const start = Math.max(0, cand.hitIdx - 45);
    const end = Math.min(cand.clean.length, cand.hitIdx + cand.hitLen + 145);
    const prefix = start > 0 ? "…" : "";
    const suffix = end < cand.clean.length ? "…" : "";
    const excerpt = `${prefix}${cand.clean.slice(start, end).trim()}${suffix}`;
    const matchReason = cand.matchedQuestionTerm
      ? `盘面要素「${cand.matchedTerm}」+ 所问主题「${cand.matchedQuestionTerm}」双命中`
      : `盘面要素「${cand.matchedTerm}」直接命中`;
    const provInfo = getFullBookProvenanceInfo(cand.book);
    results.push({
      id: `${cand.book.id}_${results.length}_${cand.hitIdx}`,
      bookId: cand.book.id,
      bookTitle: cand.book.title,
      author: cand.book.author,
      chapterTitle: cand.ch.title,
      matchedTerm: cand.matchedTerm,
      excerpt,
      sourceUrl: cand.ch.source_url || cand.book.source_url || undefined,
      sourceRevid: cand.ch.revid ?? cand.book.source_revid ?? undefined,
      edition: cand.book.edition,
      completeness: cand.book.completeness,
      provenanceTier: cand.book.provenance_tier,
      provenanceTag: provInfo.excerptTag,
      matchReason,
    });
  }
  return results.slice(0, topK);
}

function findAllOccurrences(haystack: string, needle: string, limit = 8): number[] {
  const out: number[] = [];
  if (!needle) return out;
  let pos = 0;
  while (out.length < limit) {
    const idx = haystack.indexOf(needle, pos);
    if (idx < 0) break;
    out.push(idx);
    pos = idx + needle.length;
  }
  return out;
}

function isLikelySectionHeading(line: string): boolean {
  const t = line.trim();
  if (!t || t.length > 34) return false;
  if (/^【[^】]+】$/.test(t)) return true;
  if (/^(?:[論论]|卷|第[一二三四五六七八九十百0-9]+|附|總論|总论)/.test(t)) return true;
  if (/(?:格|賦|赋|篇|歌|訣|诀|論|论|說|说)$/.test(t) && !/[。！？，、；：]/.test(t)) return true;
  return false;
}

export async function searchFullBooks(
  skillId: string,
  terms: string[],
  topK = 5,
  options?: CitationSearchOptions
): Promise<FullBookExcerpt[]> {
  if (isRareTreasurySkill(skillId) && options?.contextJson !== undefined && !hasValidRareChartData(skillId, options.contextJson)) {
    return [];
  }
  const catalog = await loadFullBookCatalog();
  if (catalog.length === 0) return [];

  const targetIds = mapSkillToBookIds(skillId, catalog);
  const books = (await Promise.all(targetIds.map((id) => loadSingleBook(id)))).filter(
    (b): b is FullBookPayload => b !== null && b.completeness !== "missing" && b.chapters.length > 0
  );
  if (books.length === 0) return [];

  // 区分真实盘面检索词（必选触发）与用户问题主题词（同段共现加权，绝不脱离实际摘录伪造双命中）
  const chartTerms = Array.from(
    new Set(
      terms
        .map((t) => t.trim())
        .filter((t) => t.length >= 2 && /[\u4e00-\u9fff]/.test(t))
    )
  )
    .slice(0, 12)
    .map((orig, rank) => ({
      orig,
      norm: normalizeForClassicMatch(orig),
      rank,
      isTitleMarker: orig.startsWith("· "),
      bodyNeedle: orig.startsWith("· ") ? normalizeForClassicMatch(orig.slice(2)) : normalizeForClassicMatch(orig),
      display: orig.startsWith("· ") ? orig.slice(2) : orig,
    }));

  if (chartTerms.length === 0) return [];

  const questionTerms = Array.from(
    new Set(
      extractQuestionTerms(options?.question, skillId, options?.contextJson)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2 && /[\u4e00-\u9fff]/.test(t))
    )
  ).map((orig) => ({
    orig,
    norm: normalizeForClassicMatch(orig),
  }));

  if (skillId === "mingyu") {
    return searchFullBooksMingyuFrozen(books, chartTerms, questionTerms, topK);
  }

  const chartGender = resolveChartGender(options?.contextJson);

  interface LocalScoredCandidate {
    bookIdx: number;
    chapterIdx: number;
    book: FullBookPayload;
    ch: FullBookChapter;
    score: number;
    matchedTerm: string;
    matchedQuestionTerm?: string;
    verifiedChartTerms: string[];
    verifiedQuestionTerms: string[];
    excerpt: string;
    offsetKey: number;
  }

  const candidates: LocalScoredCandidate[] = [];

  for (let bookIdx = 0; bookIdx < books.length; bookIdx += 1) {
    const book = books[bookIdx];
    for (let chapterIdx = 0; chapterIdx < book.chapters.length; chapterIdx += 1) {
      const ch = book.chapters[chapterIdx];
      // 1. 章节级男女命与条件隔离
      if (isGenderExcludedClassicText(ch.title, chartGender, options?.question)) continue;

      const rawContent = ch.content.replace(/__TOC__|__NOTOC__/g, "").trim();
      if (rawContent.length < 24) continue;

      const normTitle = normalizeForClassicMatch(ch.title);
      const normChapterAll = normalizeForClassicMatch(rawContent);

      // 快速章节预筛：先过滤出在本章正文实际出现过的盘面词（周易卦名标记需同时命中章题与正文）
      const activeChartTerms = chartTerms.filter((ct) => {
        if (ct.isTitleMarker) {
          return normTitle.includes(ct.norm) && normChapterAll.includes(ct.bodyNeedle);
        }
        return normChapterAll.includes(ct.bodyNeedle);
      });
      if (activeChartTerms.length === 0) continue;

      const activeQuestionTerms = questionTerms.filter((qt) => normChapterAll.includes(qt.norm));
      const prefacePenalty = /提要|目錄|目录|原序|^序\s*·/.test(ch.title) ? -12 : 0;

      // 2. 按真实段落（空行分段）与小节标题分段扫描，隔离章内子节（如大章内嵌套的「論女命」小节），同时保留《灵棋经》【卦码】/《烟波钓叟歌》诗诀整段
      const rawBlocks = rawContent.split(/\n{2,}/);
      const rawParagraphs: string[] = [];
      for (let bi = 0; bi < rawBlocks.length; bi += 1) {
        const blk = rawBlocks[bi].trim();
        if (!blk) continue;
        // 若块内多行且总长超过 500 字，按单行再细分以保留章内小节标题与精准段落边界
        if (blk.length > 500 && blk.includes("\n")) {
          const lines = blk.split(/\n+/);
          for (let li = 0; li < lines.length; li += 1) {
            const ln = lines[li].trim();
            if (!ln) continue;
            if (/^【[^】]+】$/.test(ln) && li + 1 < lines.length) {
              rawParagraphs.push(`${ln}\n${lines[li + 1].trim()}`);
              li += 1;
            } else {
              rawParagraphs.push(ln);
            }
          }
        } else if (/^【[^】]+】$/.test(blk) && bi + 1 < rawBlocks.length) {
          rawParagraphs.push(`${blk}\n${rawBlocks[bi + 1].trim()}`);
          bi += 1;
        } else {
          rawParagraphs.push(blk);
        }
      }
      let currentSectionHeading = "";
      let bestChapterCandidate: LocalScoredCandidate | null = null;
      let charCursor = 0;

      for (let pIdx = 0; pIdx < rawParagraphs.length; pIdx += 1) {
        const rawPara = rawParagraphs[pIdx];
        const paraOffset = charCursor;
        charCursor += rawPara.length + 1;

        const cleanPara = rawPara.replace(/\s+/g, " ").trim();
        if (!cleanPara) continue;
        if (isLikelySectionHeading(cleanPara)) {
          currentSectionHeading = cleanPara;
        }
        if (currentSectionHeading && isGenderExcludedClassicText(currentSectionHeading, chartGender, options?.question)) {
          continue;
        }
        if (cleanPara.length < 24) continue;
        if (isGenderExcludedClassicText(cleanPara, chartGender, options?.question)) continue;

        const normPara = normalizeForClassicMatch(cleanPara);
        const paraChartTerms = activeChartTerms.filter((ct) => normPara.includes(ct.bodyNeedle));
        if (paraChartTerms.length === 0) continue;

        const paraQuestionTerms = activeQuestionTerms.filter((qt) => normPara.includes(qt.norm));
        const normHeading = normalizeForClassicMatch(currentSectionHeading);

        // 3. 在段落内提取局部窗口（<= 220 字），优先聚焦「盘面词 + 所问主题词」近距同段共现窗口
        const windowSpans: Array<[number, number]> = [];
        if (cleanPara.length <= 240) {
          windowSpans.push([0, cleanPara.length]);
        } else {
          // 优先收集 (chartHit, questionHit) 同窗共现区间（距 <= 165 字）
          if (paraQuestionTerms.length > 0) {
            outer: for (const ct of paraChartTerms.slice(0, 4)) {
              const cPositions = findAllOccurrences(normPara, ct.bodyNeedle, 6);
              for (const qt of paraQuestionTerms.slice(0, 5)) {
                const qPositions = findAllOccurrences(normPara, qt.norm, 6);
                for (const ci of cPositions) {
                  for (const qi of qPositions) {
                    const spanStart = Math.min(ci, qi);
                    const spanEnd = Math.max(ci + ct.bodyNeedle.length, qi + qt.norm.length);
                    if (spanEnd - spanStart <= 175) {
                      const pad = Math.floor((215 - (spanEnd - spanStart)) / 2);
                      const ws = Math.max(0, spanStart - Math.max(20, pad));
                      const we = Math.min(cleanPara.length, spanEnd + Math.max(25, pad));
                      windowSpans.push([ws, we]);
                      if (windowSpans.length >= 6) break outer;
                    }
                  }
                }
              }
            }
          }
          // 若无同窗共现或补充纯盘面窗口，取最优先盘面词所在局部窗口（最多 2 处）
          if (windowSpans.length === 0) {
            for (const ct of paraChartTerms.slice(0, 2)) {
              const idx = normPara.indexOf(ct.bodyNeedle);
              if (idx >= 0) {
                const ws = Math.max(0, idx - 45);
                const we = Math.min(cleanPara.length, idx + ct.bodyNeedle.length + 150);
                windowSpans.push([ws, we]);
              }
            }
          }
        }

        // 4. 对每个局部窗口执行严格逐字后验核查：只承认真实出现在实际摘录中的词！
        for (const [ws, we] of windowSpans) {
          const coreSlice = cleanPara.slice(ws, we).trim();
          if (coreSlice.length < 24) continue;
          if (isGenderExcludedClassicText(coreSlice, chartGender, options?.question)) continue;

          const normSlice = normalizeForClassicMatch(coreSlice);
          const verifiedCharts = paraChartTerms.filter((ct) => normSlice.includes(ct.bodyNeedle));
          if (verifiedCharts.length === 0) continue;

          const verifiedQs = paraQuestionTerms.filter((qt) => normSlice.includes(qt.norm));

          const primaryChart = verifiedCharts[0];
          const primaryQ =
            verifiedQs.find((qt) => qt.norm !== primaryChart.bodyNeedle) ||
            verifiedQs[0];

          const priorityBonus = primaryChart.rank < 3 ? 4 : primaryChart.rank < 6 ? 2 : 0;
          const titleChartBonus =
            normTitle.includes(primaryChart.bodyNeedle) || normHeading.includes(primaryChart.bodyNeedle) ? 6 : 0;
          const chartScore = 10 + priorityBonus + titleChartBonus + Math.min(verifiedCharts.length - 1, 3) * 3;

          let questionCoOccurScore = 0;
          if (primaryQ) {
            const distinctTopicBonus = primaryQ.norm !== primaryChart.bodyNeedle ? 8 : 0;
            const headingTopicBonus =
              verifiedQs.some((qt) => normTitle.includes(qt.norm) || normHeading.includes(qt.norm)) ? 10 : 0;
            questionCoOccurScore =
              32 + distinctTopicBonus + headingTopicBonus + Math.min(verifiedQs.length - 1, 3) * 5;
          }

          const totalScore = chartScore + questionCoOccurScore + prefacePenalty;

          if (!bestChapterCandidate || totalScore > bestChapterCandidate.score) {
            const prefix = ws > 0 ? "…" : "";
            const suffix = we < cleanPara.length ? "…" : "";
            bestChapterCandidate = {
              bookIdx,
              chapterIdx,
              book,
              ch,
              score: totalScore,
              matchedTerm: primaryChart.display,
              matchedQuestionTerm: primaryQ?.orig,
              verifiedChartTerms: verifiedCharts.map((c) => c.display),
              verifiedQuestionTerms: verifiedQs.map((q) => q.orig),
              excerpt: `${prefix}${coreSlice}${suffix}`,
              offsetKey: paraOffset + ws,
            };
          }
        }
      }

      if (bestChapterCandidate) {
        candidates.push(bestChapterCandidate);
      }
    }
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.bookIdx !== b.bookIdx) return a.bookIdx - b.bookIdx;
    return a.chapterIdx - b.chapterIdx;
  });

  const results: FullBookExcerpt[] = [];
  const seenKeys = new Set<string>();
  const perBookCount = new Map<string, number>();
  const maxPerBook = books.length > 1 ? 2 : topK;

  for (const cand of candidates) {
    if (results.length >= topK) break;
    const used = perBookCount.get(cand.book.id) || 0;
    if (used >= maxPerBook) continue;
    const dedupKey = `${cand.book.id}:${cand.ch.title}`;
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);
    perBookCount.set(cand.book.id, used + 1);

    const provInfo = getFullBookProvenanceInfo(cand.book);
    const matchReason = cand.matchedQuestionTerm
      ? `盘面要素「${cand.matchedTerm}」+ 所问主题「${cand.matchedQuestionTerm}」同段双命中`
      : `盘面要素「${cand.matchedTerm}」同段命中`;

    results.push({
      id: `${cand.book.id}_${results.length}_${cand.offsetKey}`,
      bookId: cand.book.id,
      bookTitle: cand.book.title,
      author: cand.book.author,
      chapterTitle: cand.ch.title,
      matchedTerm: cand.matchedTerm,
      excerpt: cand.excerpt,
      sourceUrl: cand.ch.source_url || cand.book.source_url || undefined,
      sourceRevid: cand.ch.revid ?? cand.book.source_revid ?? undefined,
      edition: cand.book.edition,
      completeness: cand.book.completeness,
      partialKind: cand.book.partial_kind,
      provenanceTier: cand.book.provenance_tier,
      provenanceTag: provInfo.excerptTag,
      matchReason,
      verifiedChartTerms: cand.verifiedChartTerms,
      verifiedQuestionTerms: cand.verifiedQuestionTerms,
    });
  }

  // V5-S6-B/B.1: 无真实同段依据宁缺勿滥，绝不回退首章兜底
  return results.slice(0, topK);
}

export async function searchClassics(
  skillId: string,
  terms: string[],
  topK = 6,
  options?: CitationSearchOptions
): Promise<ClassicEntry[]> {
  if (isRareTreasurySkill(skillId) && options?.contextJson !== undefined && !hasValidRareChartData(skillId, options.contextJson)) {
    return [];
  }
  const db = await loadClassicsDb();
  const cats = new Set(mapSkillToClassicCategories(skillId));
  // V5-S6-B: 严格按本体系分类、用途、方法、盘面条件隔离，严禁跨体系回退全库 db！
  const chartGender = skillId === "mingyu" ? "unknown" : resolveChartGender(options?.contextJson);
  const target = db.filter(
    (c) =>
      cats.has(c.category) &&
      isClassicAllowedForSkill(skillId, c, options?.contextJson) &&
      (skillId === "mingyu" ||
        !isGenderExcludedClassicText(`${c.book} ${c.chapter} ${c.original_text} ${c.explanation}`, chartGender, options?.question))
  );
  if (target.length === 0) return [];

  const chartTerms = Array.from(
    new Set(
      terms
        .map((t) => normalizeForClassicMatch(t.trim()).toLowerCase())
        .filter((t) => t.length >= 1)
    )
  );
  if (chartTerms.length === 0) return [];

  const qTerms = Array.from(
    new Set(
      extractQuestionTerms(options?.question, skillId, options?.contextJson)
        .map((t) => normalizeForClassicMatch(t.trim()).toLowerCase())
        .filter((t) => t.length >= 1)
    )
  );

  const scored = target.map((entry) => {
    let chartScore = 0;
    let qScore = 0;
    const normKeywords = entry.keywords.map((k) => normalizeForClassicMatch(k).toLowerCase());
    const hay = normalizeForClassicMatch(
      `${entry.book} ${entry.chapter} ${entry.original_text} ${entry.explanation}`
    ).toLowerCase();

    for (const term of chartTerms) {
      if (normKeywords.some((k) => k.includes(term) || term.includes(k))) chartScore += 5;
      if (hay.includes(term)) chartScore += 2;
    }
    if (chartScore > 0) {
      for (const qt of qTerms) {
        if (normKeywords.some((k) => k.includes(qt) || qt.includes(k))) qScore += 3;
        if (hay.includes(qt)) qScore += 1;
      }
    }
    return { entry, score: chartScore > 0 ? chartScore + Math.min(qScore, 8) : 0 };
  });

  scored.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const hits: ClassicEntry[] = [];
  for (const s of scored) {
    if (s.score <= 0) break;
    const key = `${s.entry.book}|${s.entry.chapter}|${s.entry.original_text.slice(0, 32)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push(s.entry);
    if (hits.length >= topK) break;
  }
  // 无匹配词条时严禁塞入无关兜底条目
  return hits;
}

function chineseRatio(text: string): number {
  const zh = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  return text.length > 0 ? zh / text.length : 0;
}

export async function searchKnowledge(
  skillId: string,
  terms: string[],
  topK = 5,
  options?: CitationSearchOptions
): Promise<KnowledgeEntry[]> {
  const index = await loadKnowledgeIndex();
  const chartTerms = Array.from(
    new Set(
      terms
        .map((t) => normalizeForClassicMatch(t.trim()).toLowerCase())
        .filter((t) => t.length >= 2)
    )
  );
  // 严格限定本体系 skill_id，禁止回退全库 index 造成跨体系误引
  const targetPool = index.filter((e) => e.skill_id === skillId);
  if (targetPool.length === 0 || chartTerms.length === 0) return [];

  const qTerms = Array.from(
    new Set(
      extractQuestionTerms(options?.question, skillId)
        .map((t) => normalizeForClassicMatch(t.trim()).toLowerCase())
        .filter((t) => t.length >= 2)
    )
  );

  const zhPool = targetPool.filter((e) => chineseRatio(e.content) >= 0.18);
  const activePool = zhPool.length > 0 ? zhPool : targetPool;

  const scored = activePool.map((entry) => {
    let chartScore = 0;
    let qScore = 0;
    const titleLow = normalizeForClassicMatch(entry.section_title).toLowerCase();
    const contentLow = normalizeForClassicMatch(entry.content).toLowerCase();
    const fileLow = entry.source_file.toLowerCase();
    const kwLow = entry.keywords.map((k) => normalizeForClassicMatch(k).toLowerCase());
    for (const term of chartTerms) {
      if (titleLow.includes(term)) chartScore += 6;
      if (fileLow.includes(term)) chartScore += 3;
      if (kwLow.some((k) => k.includes(term) || term.includes(k))) chartScore += 4;
      if (contentLow.includes(term)) chartScore += 2;
    }
    if (chartScore > 0) {
      for (const qt of qTerms) {
        if (titleLow.includes(qt)) qScore += 3;
        if (kwLow.some((k) => k.includes(qt) || qt.includes(k))) qScore += 2;
      }
    }
    return { entry, score: chartScore > 0 ? chartScore + Math.min(qScore, 6) : 0 };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.filter((s) => s.score > 0).slice(0, topK).map((s) => s.entry);
}

export function searchProjectRules(
  skillId: string,
  contextJson?: Record<string, unknown>,
  options?: { question?: string; terms?: string[]; topK?: number }
): ProjectRuleNote[] {
  if (isRareTreasurySkill(skillId)) {
    return matchRareTreasuryKnowledge(skillId, contextJson, options);
  }
  const matchCtx = resolveStructuredMatchContext(skillId, contextJson);
  return PROJECT_COMPILED_RULES.filter((rule) => {
    if (rule.skill_id !== matchCtx.skillId) return false;
    if (rule.method && rule.method !== matchCtx.method) return false;
    if (rule.method === "kp249" && !matchCtx.conditions.has("has_kp_number")) return false;
    return true;
  });
}

export async function searchDualCitations(
  skillId: string,
  terms: string[],
  options?: CitationSearchOptions
): Promise<DualCitationResult> {
  // 保持盘面检索词 terms 与用户问题 options.question 分离，由各检索函数严格执行「盘面必选 + 问题加权」，杜绝仅凭泛问兜底
  const strictOpts: CitationSearchOptions = { ...options, strict: options?.strict ?? true };
  const [classics, skillQuotes, fullBookExcerpts] = await Promise.all([
    searchClassics(skillId, terms, 6, strictOpts),
    searchKnowledge(skillId, terms, 5, strictOpts),
    searchFullBooks(skillId, terms, 5, strictOpts),
  ]);
  const projectRules = searchProjectRules(skillId, options?.contextJson, {
    question: options?.question,
    terms,
  });
  return { classics, skillQuotes, fullBookExcerpts, projectRules };
}

export async function lookupCitation(
  citationRaw: string,
  fallbackSkillId = "bazi-ziwei",
  contextJson?: Record<string, unknown>
): Promise<DualCitationResult> {
  const cleaned = citationRaw
    .replace(/^\[?(?:古籍|知识库|出处|古籍原文)[:：]?\s*/i, "")
    .replace(/\]$/, "")
    .trim();
  const terms = cleaned.split(/[§/·\s《》]+/).map((s) => s.trim()).filter(Boolean);
  return searchDualCitations(fallbackSkillId, terms.length > 0 ? terms : [cleaned], {
    strict: true,
    contextJson,
  });
}

export function extractChartTerms(skillId: string, ctx: Record<string, unknown>): string[] {
  const terms: string[] = [];
  const anyCtx = ctx as any;

  if (anyCtx?.bazi) {
    const p = anyCtx.bazi.pillars || {};
    const dm = String(anyCtx.bazi.day_master || "");
    const dmWx: Record<string, string> = {
      甲: "木", 乙: "木", 丙: "火", 丁: "火", 戊: "土",
      己: "土", 庚: "金", 辛: "金", 壬: "水", 癸: "水",
    };
    if (dm) {
      if (dmWx[dm]) terms.push(`${dm}${dmWx[dm]}`);
      terms.push(dm);
    }
    ["year", "month", "day", "hour"].forEach((k) => {
      if (p[k]?.shi_shen_gan && p[k].shi_shen_gan !== "元男" && p[k].shi_shen_gan !== "元女") {
        terms.push(p[k].shi_shen_gan);
      }
      if (p[k]?.gan_zhi) terms.push(p[k].gan_zhi);
    });
    if (p.month?.zhi) terms.push(`${p.month.zhi}月`);
    if (Array.isArray(anyCtx.bazi.relations)) terms.push(...anyCtx.bazi.relations.slice(0, 4));
  }
  if (anyCtx?.ziwei) {
    if (anyCtx.ziwei.five_elements_class) terms.push(anyCtx.ziwei.five_elements_class);
    (anyCtx.ziwei.birth_mutagens || []).forEach((m: any) => {
      if (m.star) terms.push(m.star);
      if (m.mutagen) terms.push(m.mutagen);
    });
    if (Array.isArray(anyCtx.ziwei.palaces)) {
      const ming = anyCtx.ziwei.palaces.find((pal: any) => pal.name === "命宫" || pal.is_ming);
      if (ming && Array.isArray(ming.major_stars)) {
        ming.major_stars.slice(0, 3).forEach((st: any) => {
          const name = typeof st === "string" ? st : st?.name;
          if (name) terms.push(name);
        });
      }
    }
  }
  if (Array.isArray(anyCtx?.natal_planets)) {
    anyCtx.natal_planets.slice(0, 5).forEach((pl: any) => {
      if (pl.name) terms.push(pl.name);
      if (pl.sign) terms.push(pl.sign);
    });
  }
  if (Array.isArray(anyCtx?.eleven_bodies) && anyCtx.eleven_bodies.length > 0) {
    if (anyCtx.ming_mansion) terms.push(String(anyCtx.ming_mansion).slice(0, 2), String(anyCtx.ming_mansion));
    anyCtx.eleven_bodies.slice(0, 4).forEach((b: any) => {
      if (b?.name) terms.push(String(b.name));
      if (b?.palace) terms.push(String(b.palace));
    });
  }
  if (Array.isArray(anyCtx?.palaces) && skillId === "qimen-forecast") {
    const priorityMen = new Set(["开门", "休门", "生门", "死门", "惊门", "伤门", "杜门", "景门"]);
    const sortedPalaces = [...anyCtx.palaces].sort((a: any, b: any) => {
      const scoreOf = (p: any) =>
        (p?.shen === "值符" ? 4 : 0) + (["开门", "休门", "生门"].includes(p?.men) ? 2 : 0);
      return scoreOf(b) - scoreOf(a);
    });
    sortedPalaces.slice(0, 4).forEach((pal: any) => {
      if (pal.men && priorityMen.has(String(pal.men))) terms.push(pal.men);
      if (pal.xing) terms.push(pal.xing);
      if (pal.shen) terms.push(pal.shen);
    });
  }
  const pushHexTerms = (rawHex: unknown) => {
    const h = String(rawHex || "").trim();
    if (!h || h.includes("无动爻") || h.includes("静卦")) return;
    const base = h.replace(/卦$/, "");
    terms.push(base, h);
    // 映射三/四字俗称卦名到《周易》本经卦名（如「地泽临」->「· 临」、「火地晋」->「· 晋」、「天雷无妄」->「无妄」）
    const pureMatch = base.match(/^(乾|坤|坎|离|震|巽|艮|兑)为/);
    if (pureMatch) {
      terms.push(`· ${pureMatch[1]}`);
    } else if (/^[天地水火风雷山泽]{2}/.test(base) && base.length >= 3) {
      const core = base.slice(2);
      if (core.length === 1) terms.push(`· ${core}`);
      else if (core.length >= 2) terms.push(core);
    }
  };
  if (anyCtx?.original_hexagram) pushHexTerms(anyCtx.original_hexagram);
  if (anyCtx?.changed_hexagram) pushHexTerms(anyCtx.changed_hexagram);
  if (anyCtx?.original) pushHexTerms(anyCtx.original);
  if (anyCtx?.hexagram) pushHexTerms(anyCtx.hexagram);
  if (skillId === "meihua-yishu" && (anyCtx?.original || anyCtx?.ti_trigram || anyCtx?.relation)) {
    terms.push("体用", "梅花");
    if (anyCtx.ti_element) terms.push(`${anyCtx.ti_element}体`);
  }
  if (skillId === "liuren-skill" && (anyCtx?.ri_gan_zhi || (Array.isArray(anyCtx?.san_chuan) && anyCtx.san_chuan.length > 0))) {
    if (anyCtx.ri_gan_zhi) terms.push(String(anyCtx.ri_gan_zhi));
    terms.push("三传", "月将", "四课");
  }
  if (skillId === "taiyi-skill" && (typeof anyCtx?.ju_shu === "number" || anyCtx?.zhu_ke)) {
    terms.push("太乙", "主算", "客算", "主客");
  }
  if (anyCtx?.dun) {
    const dunStr = String(anyCtx.dun);
    terms.push(dunStr);
    if (dunStr.includes("阳遁")) terms.push("阳遁");
    if (dunStr.includes("阴遁")) terms.push("阴遁");
  }
  if (anyCtx?.final?.name) terms.push(anyCtx.final.name);
  if (Array.isArray(anyCtx?.cards)) {
    anyCtx.cards.slice(0, 5).forEach((c: any) => {
      const zh = String(c.name_zh || c.name || c.card || "").trim();
      if (zh) terms.push(zh);
      if (skillId === "tarot" && zh) {
        if (c.is_major) terms.push("大阿卡纳");
        else {
          for (const suit of ["权杖", "圣杯", "宝剑", "星币"]) {
            if (zh.startsWith(suit)) terms.push(suit);
          }
          if (/侍从|骑士|王后|国王/.test(zh)) terms.push("宫廷牌");
          else terms.push("数字牌");
        }
        if (c.orientation === "逆位") terms.push("逆位");
      }
    });
  }
  if (skillId === "vedic-prashna") {
    const isKp = Boolean(anyCtx?.kp_mapping) || (Number.isInteger(anyCtx?.kp_number) && anyCtx.kp_number >= 1 && anyCtx.kp_number <= 249);
    if (isKp) {
      terms.push("KP", "报数", "子主星", "249", "过境");
    } else if (anyCtx?.tajika_contact || /古典|tajika|五十六颂/i.test(String(anyCtx?.prashna_mode || ""))) {
      terms.push("印度卜卦", "提问盘", "入相", "出相", "过境");
    }
  }
  if (anyCtx?.chart_a?.lagna_ascendant?.sign) terms.push(anyCtx.chart_a.lagna_ascendant.sign);
  if (anyCtx?.chart_a?.planets?.moon?.nakshatra) terms.push(anyCtx.chart_a.planets.moon.nakshatra);
  if (anyCtx?.hex_name) {
    const cleanHex = String(anyCtx.hex_name).replace(/卦$/, "");
    if (skillId === "lingqijing" && anyCtx?.code) {
      const numZh = ["", "一", "二", "三", "四"];
      const codeMatch = String(anyCtx.code).match(/([0-4])上\s*([0-4])中\s*([0-4])下/);
      if (codeMatch) {
        const u = Number(codeMatch[1]);
        const m = Number(codeMatch[2]);
        const l = Number(codeMatch[3]);
        const label =
          u === 0 && m === 0 && l === 0
            ? "純陰"
            : `${u > 0 ? `${numZh[u]}上` : ""}${m > 0 ? `${numZh[m]}中` : ""}${l > 0 ? `${numZh[l]}下` : ""}`;
        terms.push(`【${label}】`, label);
      }
    }
    terms.push(cleanHex, String(anyCtx.hex_name));
  }
  if (anyCtx?.pre_hex?.name) terms.push(anyCtx.pre_hex.name.slice(0, 2), anyCtx.pre_hex.name);
  if (anyCtx?.pattern) terms.push(anyCtx.pattern.split("（")[0]);
  if (anyCtx?.relation?.type) terms.push(anyCtx.relation.type.slice(0, 2));
  if (anyCtx?.person_a?.mansion) terms.push(anyCtx.person_a.mansion);
  if (anyCtx?.event_type) terms.push(anyCtx.event_type);
  if (anyCtx?.kin_title) terms.push(anyCtx.kin_title);
  if (anyCtx?.seal?.name) terms.push(anyCtx.seal.name);
  if (anyCtx?.energy_type) terms.push(anyCtx.energy_type.split("（")[0]);
  if (anyCtx?.primary_title) terms.push(anyCtx.primary_title.split(" · ")[0]);
  if (Array.isArray(anyCtx?.runes)) {
    anyCtx.runes.slice(0, 5).forEach((r: any) => { if (r.zh) terms.push(r.zh); });
  }
  if (anyCtx?.shield?.judge?.zh) terms.push(anyCtx.shield.judge.zh.split("（")[0]);
  if (anyCtx?.shield?.reconciler?.zh) terms.push(anyCtx.shield.reconciler.zh.split("（")[0]);
  if (anyCtx?.shield?.right_witness?.zh) terms.push(anyCtx.shield.right_witness.zh.split("（")[0]);
  if (anyCtx?.shield?.left_witness?.zh) terms.push(anyCtx.shield.left_witness.zh.split("（")[0]);
  if (Array.isArray(anyCtx?.four_positions)) {
    anyCtx.four_positions.forEach((p: any) => {
      if (p.symbol) terms.push(String(p.symbol).split("（")[0]);
    });
  }
  // V4.1: 六个新增术数按真实引擎字段提取检索词（空盘不硬配）
  if (skillId === "xiaochengtu" && Array.isArray(anyCtx?.palaces) && anyCtx.palaces.length > 0) {
    terms.push("小成图", "九宫", "阖辟往来");
    const center = anyCtx.palaces.find((p: any) => p?.luoshu === 5);
    if (center?.heaven_trigram) terms.push(center.heaven_trigram, center.hepi);
    anyCtx.palaces.filter((p: any) => p?.is_moving_focus).slice(0, 3).forEach((p: any) => {
      if (p.heaven_trigram) terms.push(p.heaven_trigram);
      if (p.hepi) terms.push(p.hepi);
    });
  }
  if (skillId === "yapai-shenshu" && Array.isArray(anyCtx?.triads) && anyCtx.triads.length > 0) {
    terms.push("牙牌神数");
    if (anyCtx.overall_grade) terms.push(String(anyCtx.overall_grade).split("（")[0]);
    anyCtx.triads.forEach((t: any) => { if (t?.pattern) terms.push(String(t.pattern)); });
  }
  if (skillId === "huangji-jingshi" && (anyCtx?.year_gua || anyCtx?.shi_gua)) {
    terms.push("皇极经世", "元会运世", "观物");
    if (anyCtx.year_gua) terms.push(String(anyCtx.year_gua));
    if (anyCtx.shi_gua) terms.push(String(anyCtx.shi_gua));
    if (anyCtx.hui?.branch) terms.push(`${anyCtx.hui.branch}会`);
  }
  if (skillId === "xuankong-feixing" && (anyCtx?.period || anyCtx?.mountain || Array.isArray(anyCtx?.palaces))) {
    terms.push("玄空", "风水", "生气");
    if (anyCtx.mountain) terms.push(String(anyCtx.mountain));
    if (anyCtx.chart_type) terms.push(String(anyCtx.chart_type));
  }
  if (skillId === "zeri-huangli" && (anyCtx?.event_type || Array.isArray(anyCtx?.recommended_dates))) {
    if (anyCtx.event_type) terms.push(String(anyCtx.event_type));
    const firstRec = Array.isArray(anyCtx.recommended_dates) ? anyCtx.recommended_dates[0] : null;
    if (firstRec?.jian_chu) terms.push(String(firstRec.jian_chu));
    if (firstRec?.day_gz) terms.push(String(firstRec.day_gz));
    terms.push("黄道", "建除");
  }
  if (skillId === "huangji-guice" && typeof anyCtx?.ce_shu === "number") {
    terms.push("皇极轨策", "大衍", "策数", "太玄数");
    if (anyCtx.upper_gua?.name) terms.push(String(anyCtx.upper_gua.name));
    if (anyCtx.lower_gua?.name) terms.push(String(anyCtx.lower_gua.name));
  }
  if (skillId === "yanqin" && (anyCtx?.day_mansion?.fullName || anyCtx?.hour_mansion?.fullName)) {
    terms.push("演禽", "二十八宿");
    if (anyCtx.day_mansion?.fullName) terms.push(String(anyCtx.day_mansion.fullName));
    if (anyCtx.hour_mansion?.fullName) terms.push(String(anyCtx.hour_mansion.fullName));
    if (anyCtx.host_guest_relation) terms.push(String(anyCtx.host_guest_relation).split("（")[0]);
  }
  if (skillId === "cezi" && anyCtx?.characters && Array.isArray(anyCtx?.char_details) && anyCtx.char_details.length > 0) {
    terms.push("测字", "十法", "装头");
    if (anyCtx.all_strokes_verified === false) terms.push("生僻字", "缺字");
    else terms.push("康熙笔画", "梅花字卦");
  }

  return Array.from(new Set(terms.filter(Boolean))).slice(0, 12);
}
