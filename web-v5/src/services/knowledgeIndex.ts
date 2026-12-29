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

export interface FullBookCatalogItem {
  id: string;
  title: string;
  category: string;
  author: string;
  description: string;
  chapter_count: number;
  total_chars: number;
}

export interface FullBookExcerpt {
  id: string;
  bookId: string;
  bookTitle: string;
  author: string;
  chapterTitle: string;
  matchedTerm: string;
  excerpt: string;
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

interface FullBookPayload extends FullBookCatalogItem {
  chapters: Array<{ title: string; content: string }>;
}

let cachedIndex: KnowledgeEntry[] | null = null;
let cachedClassics: ClassicEntry[] | null = null;
let cachedBookCatalog: FullBookCatalogItem[] | null = null;
const cachedBooks = new Map<string, FullBookPayload>();
let inflightIndex: Promise<KnowledgeEntry[]> | null = null;
let inflightClassics: Promise<ClassicEntry[]> | null = null;
let inflightBookCatalog: Promise<FullBookCatalogItem[]> | null = null;
const inflightBooks = new Map<string, Promise<FullBookPayload | null>>();

// 常用术数简繁对照表，用于让简体盘面关键词精准命中维基文库繁体古籍原文
const SIMP_TO_TRAD: Record<string, string> = {
  贵: "貴", 财: "財", 禄: "祿", 伤: "傷", 阳: "陽", 阴: "陰", 门: "門",
  离: "離", 宫: "宮", 马: "馬", 驿: "驛", 华: "華", 盖: "蓋", 经: "經",
  传: "傳", 断: "斷", 灵: "靈", 运: "運", 飞: "飛", 数: "數", 动: "動",
  变: "變", 冲: "沖", 龙: "龍", 腾: "騰", 将: "將", 书: "書", 历: "曆",
  择: "擇", 杀: "殺", 煞: "煞", 绝: "絕", 养: "養", 临: "臨", 岁: "歲",
  时: "時", 节: "節", 气: "氣", 虚: "虛", 实: "實", 荣: "榮", 亲: "親",
  坏: "壞", 业: "業", 鸾: "鸞", 孤: "孤", 寡: "寡", 败: "敗", 错: "錯",
  开: "開", 惊: "驚", 辅: "輔", 盘: "盤", 仪: "儀", 伤官: "傷官", 偏财: "偏財", 正财: "正財", 劫财: "劫財",
  食神: "食神", 偏印: "偏印", 正印: "正印", 七杀: "七殺", 正官: "正官",
};

function toTraditionalVariant(term: string): string {
  if (SIMP_TO_TRAD[term]) return SIMP_TO_TRAD[term];
  return term
    .split("")
    .map((ch) => SIMP_TO_TRAD[ch] || ch)
    .join("");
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
]);

const VERIFIED_V4_IDS = new Set(V4_RARE_TREASURY_CLASSICS.map((c) => c.id));

/**
 * P1-3: 诚实标注每条词条的来源层级（严禁篡改 public/classics/classics_db.json 原文）：
 * - verified_primary_original: 经核验公版原典原句（含 V4 核验原典及传统中文典籍原文摘录）
 * - compiled_reference_digest: 现代中文整理词条/辑要/全解/译介释义（含奇门 classics_db 提要、塔罗/雷诺曼/卢恩/地占等无本地原书逐字本词条）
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
  if (entry.category === "qimen" && entry.id.startsWith("qimen-c-")) {
    return {
      provenance_tier: "compiled_reference_digest",
      provenance_label: "奇门典籍整理提要与释义（非全本逐字原文；逐字原文见公版全本）",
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

function mapSkillToClassicCategories(skillId: string): string[] {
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

function mapSkillToBookIds(skillId: string, catalog: FullBookCatalogItem[]): string[] {
  // 严格门当户对：无对应中文公版全本的印度/西方/世界体系返回空数组，绝不强行兜底挂《周易》
  const explicit: Record<string, string[]> = {
    bazi: ["ditiansui", "qiongtongbaojian", "sanmingtonghui", "yuanhaiziping", "shenfengtongkao"],
    ziwei: ["ziweiquanshu"],
    "bazi-ziwei": ["ditiansui", "ziweiquanshu", "qiongtongbaojian"],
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
    "heluo-lishu": ["heluolishu", "zhouyi"],
    lingqijing: ["lingqijing"],
    "zeri-huangli": ["xiejibianfang", "yuxiaji"],
    "qizheng-siyu": ["guolaoxingzong", "xiuyaojing"],
    "xiuyao-hehun": ["xiuyaojing"],
    "tenpai-kanxiang": ["bingjian"],
    // 人类图 64 闸门源自《周易》64 卦，可保留《周易》对照
    "human-design": ["zhouyi"],
    // 印度吠陀占星、西洋占星、塔罗、雷诺曼、卢恩、地占、灵数、玛雅历：暂无中文全本，只查本门原典精解，绝不乱挂《周易》
    "western-astro": [],
    tarot: [],
    lenormand: [],
    runes: [],
    geomancy: [],
    numerology: [],
    "mayan-tzolkin": [],
    xiaochengtu: ["zhouyi"],
    "yapai-shenshu": [],
    "huangji-jingshi": [],
    "huangji-guice": ["zhouyi"],
    yanqin: [],
    cezi: [],
  };

  if (skillId.startsWith("vedic")) return [];

  const available = new Set(catalog.map((b) => b.id));
  if (skillId in explicit) {
    return explicit[skillId].filter((id) => available.has(id)).slice(0, 3);
  }
  const cats = new Set(mapSkillToClassicCategories(skillId));
  return catalog
    .filter((b) => cats.has(b.category))
    .map((b) => b.id)
    .slice(0, 3);
}

export interface CitationSearchOptions {
  strict?: boolean;
  question?: string;
  contextJson?: Record<string, unknown>;
}

const QUESTION_TOPIC_TERMS: ReadonlyArray<[RegExp, string[]]> = [
  [/工作|跳槽|事业|职场|升职|官运|求职|创业/, ["事业", "官禄", "正官", "七杀", "官鬼", "用神"]],
  [/财|收入|投资|赚钱|副业|理财|求财/, ["财运", "正财", "偏财", "财帛", "妻财", "禄"]],
  [/婚|感情|恋爱|伴侣|桃花|配偶/, ["婚姻", "夫妻", "桃花", "妻财", "官鬼"]],
  [/健康|身体|疾病|睡眠/, ["健康", "疾厄", "调候", "五行"]],
  [/学业|考试|升学|考公/, ["学业", "印", "文昌", "父母"]],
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

export function extractQuestionTerms(question?: string, skillId?: string): string[] {
  if (!question) return [];
  if (skillId === "vedic-prashna") return [];
  if (skillId && (skillId.startsWith("vedic") || NON_CHINESE_SKILLS.has(skillId))) {
    return [];
  }
  const out: string[] = [];
  for (const [re, words] of QUESTION_TOPIC_TERMS) {
    if (re.test(question)) out.push(...words);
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
    (b): b is FullBookPayload => Boolean(b)
  );
  if (books.length === 0) return [];

  // Build search term pairs: original + traditional variant
  const termPairs = Array.from(
    new Set(
      terms
        .map((t) => t.trim())
        .filter((t) => t.length >= 2 && /[\u4e00-\u9fff]/.test(t))
    )
  )
    .slice(0, 10)
    .map((orig) => ({
      orig,
      variants: Array.from(new Set([orig, toTraditionalVariant(orig)])),
    }));

  const results: FullBookExcerpt[] = [];
  const seenKeys = new Set<string>();

  for (const book of books) {
    let bookHits = 0;
    for (const ch of book.chapters) {
      if (results.length >= topK || bookHits >= 2) break;
      const clean = ch.content.replace(/__TOC__|__NOTOC__/g, "").replace(/\s+/g, " ").trim();
      if (clean.length < 30) continue;

      for (const tp of termPairs) {
        let hitIdx = -1;
        let hitStr = tp.orig;
        for (const v of tp.variants) {
          const idx = clean.indexOf(v);
          if (idx >= 0) {
            hitIdx = idx;
            hitStr = v;
            break;
          }
        }
        if (hitIdx >= 0) {
          const dedupKey = `${book.id}:${ch.title}:${tp.orig}`;
          if (seenKeys.has(dedupKey)) continue;
          seenKeys.add(dedupKey);

          const start = Math.max(0, hitIdx - 45);
          const end = Math.min(clean.length, hitIdx + hitStr.length + 145);
          const prefix = start > 0 ? "…" : "";
          const suffix = end < clean.length ? "…" : "";
          results.push({
            id: `${book.id}_${results.length}_${hitIdx}`,
            bookId: book.id,
            bookTitle: book.title,
            author: book.author,
            chapterTitle: ch.title,
            matchedTerm: tp.orig,
            excerpt: `${prefix}${clean.slice(start, end).trim()}${suffix}`,
          });
          bookHits += 1;
          break;
        }
      }
    }
  }

  // If no exact keyword hit: in strict U07 mode NEVER fabricate a fallback excerpt
  if (!options?.strict && results.length === 0 && books[0]?.chapters[0]) {
    const b = books[0];
    const ch = b.chapters[0];
    const clean = ch.content.replace(/__TOC__|__NOTOC__/g, "").replace(/\s+/g, " ").trim();
    results.push({
      id: `${b.id}_lead`,
      bookId: b.id,
      bookTitle: b.title,
      author: b.author,
      chapterTitle: ch.title,
      matchedTerm: "本门母本原典",
      excerpt: `${clean.slice(0, 200).trim()}…`,
    });
  }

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
  const pool = db.filter((c) => cats.has(c.category) && isClassicAllowedForSkill(skillId, c, options?.contextJson));
  // U07 strict mode: strictly isolate by system category, purpose, method, and chart conditions
  const target = options?.strict
    ? pool
    : pool.length > 0
    ? pool
    : db.filter((c) => isClassicAllowedForSkill(skillId, c, options?.contextJson));
  if (target.length === 0) return [];

  const qTerms = extractQuestionTerms(options?.question, skillId);
  const cleanTerms = Array.from(
    new Set(
      [...terms, ...qTerms]
        .map((t) => t.trim().toLowerCase())
        .filter((t) => t.length >= 1)
    )
  );

  if (cleanTerms.length === 0) {
    return options?.strict ? [] : target.slice(0, topK);
  }

  const scored = target.map((entry) => {
    let score = 0;
    const hay = `${entry.book} ${entry.chapter} ${entry.original_text} ${entry.explanation}`.toLowerCase();
    for (const term of cleanTerms) {
      if (entry.keywords.some((k) => k.toLowerCase().includes(term) || term.includes(k.toLowerCase()))) score += 5;
      if (hay.includes(term)) score += 2;
    }
    return { entry, score };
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
  if (hits.length > 0) return hits;
  return options?.strict ? [] : target.slice(0, Math.min(3, topK));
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
  const qTerms = extractQuestionTerms(options?.question, skillId);
  const cleanTerms = Array.from(
    new Set(
      [...terms, ...qTerms]
        .map((t) => t.trim().toLowerCase())
        .filter((t) => t.length >= 2)
    )
  );
  const pool = index.filter((e) => e.skill_id === skillId);
  const targetPool = options?.strict ? pool : pool.length > 0 ? pool : index;
  if (targetPool.length === 0) return [];

  const zhPool = targetPool.filter((e) => chineseRatio(e.content) >= 0.18);
  const activePool = zhPool.length > 0 ? zhPool : targetPool;

  if (cleanTerms.length === 0) {
    return options?.strict ? [] : activePool.slice(0, topK);
  }

  const scored = activePool.map((entry) => {
    let score = 0;
    const titleLow = entry.section_title.toLowerCase();
    const contentLow = entry.content.toLowerCase();
    const fileLow = entry.source_file.toLowerCase();
    for (const term of cleanTerms) {
      if (titleLow.includes(term)) score += 6;
      if (fileLow.includes(term)) score += 3;
      if (entry.keywords.some((k) => k.includes(term) || term.includes(k))) score += 4;
      if (contentLow.includes(term)) score += 2;
    }
    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const hits = scored.filter((s) => s.score > 0).slice(0, topK).map((s) => s.entry);
  if (hits.length > 0) return hits;
  return options?.strict ? [] : activePool.slice(0, Math.min(3, topK));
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
  const combinedTerms = options?.question
    ? Array.from(new Set([...terms, ...extractQuestionTerms(options.question, skillId)]))
    : terms;
  const [classics, skillQuotes, fullBookExcerpts] = await Promise.all([
    searchClassics(skillId, combinedTerms, 6, options),
    searchKnowledge(skillId, combinedTerms, 5, options),
    searchFullBooks(skillId, combinedTerms, 5, options),
  ]);
  const projectRules = searchProjectRules(skillId, options?.contextJson, {
    question: options?.question,
    terms: combinedTerms,
  });
  return { classics, skillQuotes, fullBookExcerpts, projectRules };
}

export async function lookupCitation(
  citationRaw: string,
  fallbackSkillId = "bazi-ziwei"
): Promise<DualCitationResult> {
  const cleaned = citationRaw
    .replace(/^\[?(?:古籍|知识库|出处|古籍原文)[:：]?\s*/i, "")
    .replace(/\]$/, "")
    .trim();
  const terms = cleaned.split(/[§/·\s]+/).map((s) => s.trim()).filter(Boolean);
  return searchDualCitations(fallbackSkillId, terms.length > 0 ? terms : [cleaned]);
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
  if (anyCtx?.original_hexagram) terms.push(anyCtx.original_hexagram.replace(/卦$/, ""), anyCtx.original_hexagram);
  if (anyCtx?.changed_hexagram) terms.push(anyCtx.changed_hexagram.replace(/卦$/, ""));
  if (anyCtx?.original) terms.push(anyCtx.original);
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
  if (anyCtx?.hex_name) terms.push(anyCtx.hex_name.replace(/卦$/, ""), anyCtx.hex_name);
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
    terms.push("皇极经世", "元会运世");
    if (anyCtx.year_gua) terms.push(String(anyCtx.year_gua));
    if (anyCtx.shi_gua) terms.push(String(anyCtx.shi_gua));
    if (anyCtx.hui?.branch) terms.push(`${anyCtx.hui.branch}会`);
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

  if (terms.length === 0) terms.push(skillId);
  return Array.from(new Set(terms.filter(Boolean))).slice(0, 12);
}
