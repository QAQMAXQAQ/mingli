export interface KnowledgeEntry {
  id: string;
  skill_id: string;
  source_file: string;
  section_title: string;
  keywords: string[];
  summary: string;
  content: string;
}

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

export interface DualCitationResult {
  classics: ClassicEntry[];
  skillQuotes: KnowledgeEntry[];
  fullBookExcerpts: FullBookExcerpt[];
}

interface FullBookPayload extends FullBookCatalogItem {
  chapters: Array<{ title: string; content: string }>;
}

let cachedIndex: KnowledgeEntry[] | null = null;
let cachedClassics: ClassicEntry[] | null = null;
let cachedBookCatalog: FullBookCatalogItem[] | null = null;
const cachedBooks = new Map<string, FullBookPayload>();

// 常用术数简繁对照表，用于让简体盘面关键词精准命中维基文库繁体古籍原文
const SIMP_TO_TRAD: Record<string, string> = {
  贵: "貴", 财: "財", 禄: "祿", 伤: "傷", 阳: "陽", 阴: "陰", 门: "門",
  离: "離", 宫: "宮", 马: "馬", 驿: "驛", 华: "華", 盖: "蓋", 经: "經",
  传: "傳", 断: "斷", 灵: "靈", 运: "運", 飞: "飛", 数: "數", 动: "動",
  变: "變", 冲: "沖", 龙: "龍", 腾: "騰", 将: "將", 书: "書", 历: "曆",
  择: "擇", 杀: "殺", 煞: "煞", 绝: "絕", 养: "養", 临: "臨", 岁: "歲",
  时: "時", 节: "節", 气: "氣", 虚: "虛", 实: "實", 荣: "榮", 亲: "親",
  坏: "壞", 业: "業", 鸾: "鸞", 孤: "孤", 寡: "寡", 败: "敗", 错: "錯",
  开: "開", 惊: "驚", 伤官: "傷官", 偏财: "偏財", 正财: "正財", 劫财: "劫財",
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
  try {
    const resp = await fetch("./skills/knowledge_index.json");
    if (!resp.ok) return [];
    const data = await resp.json();
    cachedIndex = Array.isArray(data) ? data : [];
    return cachedIndex;
  } catch {
    return [];
  }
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
    chapter: "观物内篇·元会运世",
    edition: "四库全书子部术数类（邵雍著）",
    school: "邵雍先天象数派",
    original_text: "日经天之元，月纬地之会，星经天之运，辰纬地之世。一元统十二会，三百六十运，四千三百二十世，十二万九千六百年。",
    explanation: "邵雍以元、会、运、世四级历法架构统摄天地大运，并去乾坤坎离四正卦，以先天六十卦依次配值会、运、世、年，专论宏观时代气候。",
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
    id: "v4-yq-1",
    category: "yanqin",
    book: "禽星易见",
    chapter: "二十八宿值日演禽总纲",
    edition: "清代通行术数丛书本",
    school: "二十八宿七曜演禽派",
    original_text: "二十八宿分属七曜，日曜房虚昴星，月曜心危毕张，火曜尾室觜翼，水曜箕壁参轸，木曜角斗奎井，金曜亢牛娄鬼，土曜氐女胃柳。",
    explanation: "演禽术以七曜值日宿为日禽，顺演时禽为我方主禽，再翻客禽（翻禽）与倒将后势，参昼夜栖息喜忌与五行生克断彼我强弱。",
    keywords: ["演禽", "二十八宿", "日禽", "时禽", "翻禽", "倒将", "角木蛟", "房日兔", "虚日鼠", "昴日鸡", "星日马"],
  },
  {
    id: "v4-cz-1",
    category: "cezi",
    book: "测字秘牒",
    chapter: "测字十法总论（程省）",
    edition: "清·程省原刊本",
    school: "程省测字十法派",
    original_text: "字有装头、接脚、穿心、包笼、破解、添笔、减笔、对关、摘字、观梅十法，须随所问之人、所占之时、所写之势活变断之。",
    explanation: "程省《测字秘牒》总结拆字十法，强调须紧扣实际字形偏旁笔画与当下问事干支外应，切忌脱离实字妄测。",
    keywords: ["测字", "拆字", "十法", "装头", "接脚", "穿心", "包笼", "破解", "康熙笔画", "梅花字卦"],
  },
];

export async function loadClassicsDb(): Promise<ClassicEntry[]> {
  if (cachedClassics) return cachedClassics;
  try {
    const resp = await fetch("./classics/classics_db.json");
    if (!resp.ok) {
      cachedClassics = [...V4_RARE_TREASURY_CLASSICS];
      return cachedClassics;
    }
    const data = await resp.json();
    const base = Array.isArray(data) ? data : [];
    cachedClassics = [...base, ...V4_RARE_TREASURY_CLASSICS];
    return cachedClassics;
  } catch {
    cachedClassics = [...V4_RARE_TREASURY_CLASSICS];
    return cachedClassics;
  }
}

export async function loadFullBookCatalog(): Promise<FullBookCatalogItem[]> {
  if (cachedBookCatalog) return cachedBookCatalog;
  try {
    const resp = await fetch("./books/catalog.json");
    if (!resp.ok) return [];
    const data = await resp.json();
    cachedBookCatalog = Array.isArray(data) ? data : [];
    return cachedBookCatalog;
  } catch {
    return [];
  }
}

async function loadSingleBook(bookId: string): Promise<FullBookPayload | null> {
  if (cachedBooks.has(bookId)) return cachedBooks.get(bookId)!;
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
  }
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
 * 按模块用途筛选古籍条目，拒绝用途错配（如印度问卜混入本命大运事业跃升），严禁篡改原文
 */
export function isClassicAllowedForSkill(skillId: string, entry: ClassicEntry): boolean {
  const text = `${entry.book} ${entry.chapter} ${entry.original_text} ${entry.explanation}`;

  if (skillId === "vedic-prashna") {
    if (/120年大运|一百二十年大运|大运引动|事业跃升|王权格|早年大运|伴侣契合|婚恋添丁|一生反复/.test(text)) {
      return false;
    }
    return /五十六颂|提问之道|卜卦|子主星|入相|出相|过境/.test(text);
  }

  if (skillId === "vedic-career") {
    if (/五十六颂|提问之道|印度卜卦|报数定宫|伴侣契合|婚恋添丁/.test(text)) return false;
    return true;
  }

  if (skillId === "vedic-love" || skillId === "vedic-synastry") {
    if (/五十六颂|提问之道|印度卜卦|报数定宫|王权格与财富格|事业跃升/.test(text)) return false;
    return true;
  }

  if (
    skillId === "vedic-core" ||
    skillId === "vedic-calculator" ||
    skillId === "vedic-reader" ||
    skillId === "vedic-rectifier"
  ) {
    if (/五十六颂|提问之道|印度卜卦|报数定宫/.test(text)) return false;
    return true;
  }

  return true;
}

export async function searchFullBooks(
  skillId: string,
  terms: string[],
  topK = 5,
  options?: CitationSearchOptions
): Promise<FullBookExcerpt[]> {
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
  const db = await loadClassicsDb();
  const cats = new Set(mapSkillToClassicCategories(skillId));
  const pool = db.filter((c) => cats.has(c.category) && isClassicAllowedForSkill(skillId, c));
  // U07 strict mode: strictly isolate by system category and module purpose, never leak other systems or mismatched purpose
  const target = options?.strict ? pool : pool.length > 0 ? pool : db.filter((c) => isClassicAllowedForSkill(skillId, c));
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
  return { classics, skillQuotes, fullBookExcerpts };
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
    anyCtx.palaces.slice(0, 4).forEach((pal: any) => {
      if (pal.men) terms.push(pal.men);
      if (pal.xing) terms.push(pal.xing);
      if (pal.shen) terms.push(pal.shen);
    });
  }
  if (anyCtx?.original_hexagram) terms.push(anyCtx.original_hexagram.replace(/卦$/, ""), anyCtx.original_hexagram);
  if (anyCtx?.changed_hexagram) terms.push(anyCtx.changed_hexagram.replace(/卦$/, ""));
  if (anyCtx?.original) terms.push(anyCtx.original);
  if (anyCtx?.dun) terms.push(anyCtx.dun);
  if (anyCtx?.final?.name) terms.push(anyCtx.final.name);
  if (Array.isArray(anyCtx?.cards)) {
    anyCtx.cards.slice(0, 5).forEach((c: any) => {
      if (c.name_zh) terms.push(c.name_zh);
      if (c.name) terms.push(c.name);
      if (c.card) terms.push(c.card);
    });
  }
  if (skillId === "vedic-prashna") {
    terms.push("卜卦", "提问", "子主星", "过境");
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
  if (Array.isArray(anyCtx?.four_positions)) {
    anyCtx.four_positions.forEach((p: any) => {
      if (p.symbol) terms.push(String(p.symbol).split("（")[0]);
    });
  }

  if (terms.length === 0) terms.push(skillId);
  return Array.from(new Set(terms.filter(Boolean))).slice(0, 12);
}
