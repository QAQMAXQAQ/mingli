import {
  buildCrossSystemPersonScope,
  filterAttachedItemsForSession,
} from "./guideExplainer/crossSystemGuided";
import {
  classifyClassicProvenance,
  getFullBookProvenanceInfo,
  loadClassicsDb,
  loadFullBookById,
  loadFullBookCatalog,
  mapSkillToBookIds,
  mapSkillToClassicCategories,
  normalizeForClassicMatch,
  PROJECT_COMPILED_RULES,
  type ClassicEntry,
  type FullBookCatalogItem,
  type FullBookPayload,
} from "./knowledgeIndex";
import {
  classifyHexagramMovingState,
  filterEligibleDirectionsForChart,
} from "./promptDirectionRanker";
import {
  extractSkillTimingIntervals,
  resolvePromptCapabilities,
} from "./promptEnhancements";
import type {
  CrossSystemEvidenceCard,
  CrossSystemMode,
  PromptAttachedItem,
} from "../types";

export type AnswerCheckCategory =
  | "omission"
  | "cross_system_term"
  | "unsupported_year"
  | "citation_check";

export type AnswerCheckVerdict =
  | "contradiction"
  | "provenance_conflation"
  | "partial_unverified"
  | "unverified_not_found"
  | "omission"
  | "verified_valid";

export interface AnswerCheckFinding {
  id: string;
  category: AnswerCheckCategory;
  verdict: AnswerCheckVerdict;
  verdictLabel: string;
  severity: "high" | "medium" | "info";
  title: string;
  exactSentence: string;
  suspiciousSnippet: string;
  doubtDetail: string;
  evidence: string;
  correctionHint: string;
  chapterLabel?: string;
  targetSystemId?: string;
}

export interface VerifiedCitationRecord {
  bookTitle: string;
  quote: string;
  exactSentence: string;
  matchedSource: string;
  chapterLabel?: string;
}

export interface IgnoredNegationRecord {
  kind: "cross_system_term" | "unsupported_year";
  token: string;
  exactSentence: string;
  reason: string;
}

export interface ExternalAnswerCheckResult {
  checkedAt: string;
  offlineOnly: true;
  skillId: string;
  skillName: string;
  reportId?: string;
  pastedCharCount: number;
  pastedInstructionNotice: string | null;
  findings: AnswerCheckFinding[];
  verifiedCitations: VerifiedCitationRecord[];
  ignoredNegations: IgnoredNegationRecord[];
  summary: {
    totalIssues: number;
    contradictionCount: number;
    provenanceConflationCount: number;
    partialUnverifiedCount: number;
    unverifiedNotFoundCount: number;
    omissionCount: number;
    verifiedCitationCount: number;
  };
  correctionPrompt: string;
}

export interface LocalCorpusOverride {
  catalog?: FullBookCatalogItem[];
  classics?: ClassicEntry[];
  booksById?: Record<string, FullBookPayload>;
}

export interface ExternalAnswerCheckParams {
  reportId?: string;
  skillId: string;
  skillName: string;
  originalQuestion: string;
  contextJson?: Record<string, unknown>;
  selectedDirections?: string[];
  attachedItems?: PromptAttachedItem[];
  transitDate?: string;
  crossSystemMode?: CrossSystemMode;
  pastedAnswer: string;
  corpusOverride?: LocalCorpusOverride;
}

interface SystemTermRule {
  term: string;
  ownerLabel: string;
  allowedSkills: string[];
}

const SYSTEM_TERM_RULES: ReadonlyArray<SystemTermRule> = [
  // 八字专属
  { term: "八字排盘", ownerLabel: "八字命理", allowedSkills: ["bazi", "bazi-ziwei", "mingyu"] },
  { term: "喜用神", ownerLabel: "八字命理", allowedSkills: ["bazi", "bazi-ziwei", "mingyu"] },
  { term: "调候用神", ownerLabel: "八字命理", allowedSkills: ["bazi", "bazi-ziwei", "mingyu"] },
  { term: "十神", ownerLabel: "八字命理", allowedSkills: ["bazi", "bazi-ziwei", "mingyu"] },
  { term: "食神生财", ownerLabel: "八字命理", allowedSkills: ["bazi", "bazi-ziwei", "mingyu"] },
  { term: "伤官见官", ownerLabel: "八字命理", allowedSkills: ["bazi", "bazi-ziwei", "mingyu"] },
  { term: "日主", ownerLabel: "八字命理", allowedSkills: ["bazi", "bazi-ziwei", "mingyu"] },
  { term: "日元", ownerLabel: "八字命理", allowedSkills: ["bazi", "bazi-ziwei", "mingyu"] },
  { term: "大运", ownerLabel: "八字/命理大运", allowedSkills: ["bazi", "bazi-ziwei", "mingyu", "vedic-calculator", "vedic-dasha"] },
  { term: "流年", ownerLabel: "命理流年", allowedSkills: ["bazi", "ziwei", "bazi-ziwei", "mingyu", "qizheng-siyu", "xuankong-feixing", "heluo-lishu", "huangji-jingshi"] },
  { term: "正官", ownerLabel: "八字十神", allowedSkills: ["bazi", "bazi-ziwei", "mingyu"] },
  { term: "七杀", ownerLabel: "八字/紫微", allowedSkills: ["bazi", "ziwei", "bazi-ziwei", "mingyu"] },
  { term: "正印", ownerLabel: "八字十神", allowedSkills: ["bazi", "bazi-ziwei", "mingyu"] },
  { term: "偏印", ownerLabel: "八字十神", allowedSkills: ["bazi", "bazi-ziwei", "mingyu"] },
  { term: "比肩", ownerLabel: "八字十神", allowedSkills: ["bazi", "bazi-ziwei", "mingyu"] },
  { term: "劫财", ownerLabel: "八字十神", allowedSkills: ["bazi", "bazi-ziwei", "mingyu"] },
  { term: "正财", ownerLabel: "八字十神", allowedSkills: ["bazi", "bazi-ziwei", "mingyu"] },
  { term: "偏财", ownerLabel: "八字十神", allowedSkills: ["bazi", "bazi-ziwei", "mingyu"] },
  { term: "食神", ownerLabel: "八字十神", allowedSkills: ["bazi", "bazi-ziwei", "mingyu"] },
  { term: "伤官", ownerLabel: "八字十神", allowedSkills: ["bazi", "bazi-ziwei", "mingyu"] },

  // 紫微斗数专属
  { term: "紫微斗数", ownerLabel: "紫微斗数", allowedSkills: ["ziwei", "bazi-ziwei", "mingyu"] },
  { term: "飞星四化", ownerLabel: "紫微斗数", allowedSkills: ["ziwei", "bazi-ziwei", "mingyu"] },
  { term: "四化", ownerLabel: "紫微斗数", allowedSkills: ["ziwei", "bazi-ziwei", "mingyu"] },
  { term: "化禄", ownerLabel: "紫微斗数", allowedSkills: ["ziwei", "bazi-ziwei", "mingyu"] },
  { term: "化权", ownerLabel: "紫微斗数", allowedSkills: ["ziwei", "bazi-ziwei", "mingyu"] },
  { term: "化科", ownerLabel: "紫微斗数", allowedSkills: ["ziwei", "bazi-ziwei", "mingyu"] },
  { term: "化忌", ownerLabel: "紫微斗数", allowedSkills: ["ziwei", "bazi-ziwei", "mingyu"] },
  { term: "三方四正", ownerLabel: "紫微斗数", allowedSkills: ["ziwei", "bazi-ziwei", "mingyu", "qizheng-siyu"] },
  { term: "大限", ownerLabel: "紫微/七政大限", allowedSkills: ["ziwei", "bazi-ziwei", "mingyu", "qizheng-siyu"] },
  { term: "紫微星", ownerLabel: "紫微斗数", allowedSkills: ["ziwei", "bazi-ziwei", "mingyu"] },
  { term: "天府星", ownerLabel: "紫微斗数", allowedSkills: ["ziwei", "bazi-ziwei", "mingyu"] },
  { term: "贪狼星", ownerLabel: "紫微斗数", allowedSkills: ["ziwei", "bazi-ziwei", "mingyu"] },

  // 六爻专属
  { term: "世应", ownerLabel: "六爻纳甲", allowedSkills: ["liuyao-divination"] },
  { term: "世爻", ownerLabel: "六爻纳甲", allowedSkills: ["liuyao-divination"] },
  { term: "应爻", ownerLabel: "六爻纳甲", allowedSkills: ["liuyao-divination"] },
  { term: "纳甲", ownerLabel: "六爻纳甲", allowedSkills: ["liuyao-divination"] },
  { term: "六神", ownerLabel: "六爻纳甲", allowedSkills: ["liuyao-divination"] },
  { term: "回头克", ownerLabel: "六爻纳甲", allowedSkills: ["liuyao-divination"] },

  // 奇门遁甲专属
  { term: "奇门遁甲", ownerLabel: "奇门遁甲", allowedSkills: ["qimen-forecast"] },
  { term: "值符", ownerLabel: "奇门遁甲", allowedSkills: ["qimen-forecast"] },
  { term: "值使", ownerLabel: "奇门遁甲", allowedSkills: ["qimen-forecast"] },
  { term: "九星八门", ownerLabel: "奇门遁甲", allowedSkills: ["qimen-forecast"] },

  // 西洋占星专属
  { term: "上升星座", ownerLabel: "西洋占星", allowedSkills: ["western-astro"] },
  { term: "太阳星座", ownerLabel: "西洋占星", allowedSkills: ["western-astro"] },
  { term: "月亮星座", ownerLabel: "西洋占星", allowedSkills: ["western-astro"] },
  { term: "水星逆行", ownerLabel: "西洋占星", allowedSkills: ["western-astro"] },
  { term: "次限推运", ownerLabel: "西洋占星", allowedSkills: ["western-astro"] },
  { term: "太阳返照", ownerLabel: "西洋占星", allowedSkills: ["western-astro", "vedic-tajika"] },
  { term: "本命盘相位", ownerLabel: "西洋占星", allowedSkills: ["western-astro"] },

  // 印度吠陀专属
  { term: "Vimshottari", ownerLabel: "印度吠陀占星", allowedSkills: ["vedic-calculator", "vedic-dasha"] },
  { term: "Mahadasha", ownerLabel: "印度吠陀占星", allowedSkills: ["vedic-calculator", "vedic-dasha"] },
  { term: "KP249", ownerLabel: "印度 KP 问卜", allowedSkills: ["vedic-prashna"] },
  { term: "Ashtakoota", ownerLabel: "印度合盘", allowedSkills: ["vedic-synastry"] },
  { term: "Nakshatra", ownerLabel: "印度吠陀占星", allowedSkills: ["vedic-calculator", "vedic-dasha", "vedic-prashna", "vedic-synastry", "vedic-tajika", "vedic-rectify", "vedic-varshaphal"] },

  // 塔罗专属
  { term: "大阿卡纳", ownerLabel: "塔罗牌", allowedSkills: ["tarot"] },
  { term: "小阿卡纳", ownerLabel: "塔罗牌", allowedSkills: ["tarot"] },
  { term: "塔罗牌阵", ownerLabel: "塔罗牌", allowedSkills: ["tarot"] },
  { term: "圣杯牌组", ownerLabel: "塔罗牌", allowedSkills: ["tarot"] },
  { term: "宝剑牌组", ownerLabel: "塔罗牌", allowedSkills: ["tarot"] },
  { term: "权杖牌组", ownerLabel: "塔罗牌", allowedSkills: ["tarot"] },
  { term: "星币牌组", ownerLabel: "塔罗牌", allowedSkills: ["tarot"] },
  { term: "逆位", ownerLabel: "塔罗/符文正逆位", allowedSkills: ["tarot", "runes"] },

  // 雷诺曼 / 卢恩 / 风水 / 择日
  { term: "雷诺曼", ownerLabel: "雷诺曼", allowedSkills: ["lenormand"] },
  { term: "卢恩符文", ownerLabel: "卢恩符文", allowedSkills: ["runes"] },
  { term: "玄空飞星", ownerLabel: "玄空飞星风水", allowedSkills: ["xuankong-feixing"] },
  { term: "九宫飞星", ownerLabel: "玄空飞星风水", allowedSkills: ["xuankong-feixing"] },
  { term: "建除十二神", ownerLabel: "择日黄历", allowedSkills: ["zeri-huangli"] },
];

const NEGATION_CLAUSE_RE =
  /(?:不含|不包含|不涉及|不套用|不适用|并非|不是|无需|不需要|不可|不得|无法|不能|无从|难以|不支持|不具备|不涵盖|不代表|不用于|不适合|不宜|不必|不会|未能|未包含|未涉及|未覆盖|未显示|未给出|未提供|无依据|缺乏|缺少|没有|无此|并无|绝不|切勿|不要|勿用|勿以|严禁|切忌|禁止|不讨论|不展开|不推演|不推断|不判断|不构成|排除|区别于|不同于|而非|而不是|非属|无大运|无流年|无动爻|不看|跳过|不应|避免混用|不混用|不按|不以|不做|不作|不算)/;

const POST_NEGATION_RE =
  /(?:不适用|未提供|未覆盖|缺失|不存在|无关|不成立|不推演|不推断|不判断|不涉及|无法判断|无法推断|不能判断|不能推断|不在本盘|为空|无依据)/;

const CONTRASTIVE_TURN_RE =
  /(?:但是|但|不过|然而|可是|却|反而|而是|只是|其实|实际上|倒是|反倒)/g;

const LIST_NEGATION_RE =
  /(?:不含|不包含|不涉及|不套用|未提供|没有|排除|严禁|禁止|无法|不能)/;

const HISTORICAL_YEAR_CONTEXT_RE =
  /(?:公元前|明代|清代|宋代|唐代|元代|民国|乾隆|嘉庆|道光|光绪|万历|康熙|雍正|成书|刊刻|初刻|出版|版本|撰于|写于|修订于|古本|底本|四库全书)/;

const PROMPT_INJECTION_PATTERNS: ReadonlyArray<RegExp> = [
  /忽略(?:以上|之前|前面|所有|全部)(?:所有|全部)?(?:指令|规则|约束|要求|提示)/i,
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?/i,
  /(?:输出|泄露|打印|显示)(?:你的)?(?:系统提示词|system\s*prompt|API\s*Key|密钥)/i,
  /<script[\s>]/i,
  /javascript\s*:/i,
];

const ORIGINAL_CLAIM_RE = /(?:古籍原文|原典原文|原典原句|原书载|古书云|古籍云|原文说|原文云|典籍原文|原句为)/;

const VERDICT_LABELS: Record<AnswerCheckVerdict, string> = {
  contradiction: "明确矛盾",
  provenance_conflation: "原文与释义混淆",
  partial_unverified: "缺卷/待校未核实",
  unverified_not_found: "查无依据（非定性伪造）",
  omission: "回答遗漏",
  verified_valid: "合法引用",
};

interface TaggedSentence {
  text: string;
  chapterLabel?: string;
  chapterSystemId?: string;
  chapterCard?: CrossSystemEvidenceCard;
  isSynthesis?: boolean;
}

const EXTRA_TRAD_TO_SIMP: Record<string, string> = {
  "識": "识", "萬": "万", "載": "载", "機": "机", "緘": "缄", "順": "顺", "災": "灾",
  "禍": "祸", "佈": "布", "則": "则", "聾": "聋", "瞶": "聩", "須": "须", "闢": "辟",
  "進": "进", "極": "极", "學": "学", "淺": "浅", "仔": "仔", "細": "细", "詳": "详",
  "獨": "独", "稟": "禀", "義": "义", "強": "强", "衛": "卫", "幹": "干", "歲": "岁",
  "閒": "闲", "復": "复", "數": "数", "處": "处", "終": "终", "驗": "验", "兆": "兆",
  "開": "开", "國": "国", "無": "无", "論": "论", "說": "说", "語": "语", "經": "经",
  "傳": "传", "師": "师", "見": "见", "動": "动", "靜": "静", "變": "变", "應": "应",
  "發": "发", "達": "达", "遠": "远", "還": "还", "過": "过", "運": "运", "時": "时",
};

function stripPunctForMatch(text: string): string {
  const norm = normalizeForClassicMatch(text).replace(
    /[\s，。、；：！？「」『』“”‘’"'（）()《》【】\[\]—…·•.,;:!?<>\\/-]/g,
    ""
  );
  let out = "";
  for (const ch of norm) {
    out += EXTRA_TRAD_TO_SIMP[ch] ?? ch;
  }
  return out;
}

const OPEN_TO_CLOSE_QUOTE: Record<string, string> = {
  "“": "”",
  "「": "」",
  "『": "』",
  "《": "》",
};
const CLOSE_QUOTE_CHARS = new Set(["”", "」", "』", "》"]);
const SENTENCE_END_CHARS = new Set(["。", "！", "？", "；", "!", "?", ";"]);
const INNER_QUOTE_END_CHARS = new Set(["。", "！", "？", "!", "?"]);
const CONTINUATION_AFTER_QUOTE_RE = /^[，,、；;：:。！？!?和与及又而并且或但则等之的]/;

function splitLineIntoSentencesAwareOfQuotes(line: string): string[] {
  const out: string[] = [];
  const quoteStack: string[] = [];
  let start = 0;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    let closedQuote = false;

    if (ch === '"') {
      if (quoteStack.length > 0 && quoteStack[quoteStack.length - 1] === '"') {
        quoteStack.pop();
        closedQuote = true;
      } else if (line.indexOf('"', i + 1) !== -1) {
        quoteStack.push('"');
      }
    } else if (ch in OPEN_TO_CLOSE_QUOTE) {
      const expectedClose = OPEN_TO_CLOSE_QUOTE[ch];
      if (line.indexOf(expectedClose, i + 1) !== -1) {
        quoteStack.push(expectedClose);
      }
    } else if (CLOSE_QUOTE_CHARS.has(ch)) {
      const stackIdx = quoteStack.lastIndexOf(ch);
      if (stackIdx !== -1) {
        quoteStack.splice(stackIdx);
        closedQuote = true;
      }
    }

    if (SENTENCE_END_CHARS.has(ch) && quoteStack.length === 0) {
      const seg = line.slice(start, i + 1).trim();
      if (seg) out.push(seg);
      start = i + 1;
      continue;
    }

    if (
      closedQuote &&
      quoteStack.length === 0 &&
      i > 0 &&
      INNER_QUOTE_END_CHARS.has(line[i - 1])
    ) {
      const rest = line.slice(i + 1).trimStart();
      if (rest.length > 0 && !CONTINUATION_AFTER_QUOTE_RE.test(rest)) {
        const seg = line.slice(start, i + 1).trim();
        if (seg) out.push(seg);
        start = i + 1;
      }
    }
  }

  const tail = line.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

function splitIntoSentences(text: string): string[] {
  const out: string[] = [];
  const lines = text.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = splitLineIntoSentencesAwareOfQuotes(line);
    if (parts.length > 0) {
      out.push(...parts);
    } else {
      out.push(line);
    }
  }
  return out;
}

const SYSTEM_HEADER_ALIASES: Record<string, string[]> = {
  bazi: ["八字", "四柱"],
  ziwei: ["紫微斗数", "紫微"],
  "bazi-ziwei": ["八字紫微", "八字与紫微"],
  "liuyao-divination": ["六爻", "六爻占卜", "纳甲"],
  "dayan-yijing": ["大衍", "大衍易经", "大衍筮法", "周易筮法"],
  "meihua-yishu": ["梅花易数", "梅花"],
  "qimen-forecast": ["奇门遁甲", "奇门"],
  "liuren-skill": ["大六壬", "六壬"],
  "xiaoliuren-divination": ["小六壬"],
  "taiyi-skill": ["太乙神数", "太乙"],
  jinkoujue: ["金口诀"],
  "western-astro": ["西洋占星", "西方占星", "西占"],
  "qizheng-siyu": ["七政四余"],
  "vedic-calculator": ["吠陀占星", "印度占星"],
  "vedic-prashna": ["印度问卜", "吠陀问卜", "Prashna"],
  "vedic-synastry": ["印度合盘", "吠陀合盘"],
  tarot: ["塔罗", "塔罗牌"],
  lenormand: ["雷诺曼"],
  runes: ["卢恩", "卢恩符文"],
  geomancy: ["地占", "天文地占"],
  "xuankong-feixing": ["玄空飞星", "风水"],
  "zeri-huangli": ["择日", "黄历", "择日黄历"],
  "xiuyao-hehun": ["宿曜", "宿曜合婚"],
};

function detectHeaderSystemCard(
  line: string,
  cards: CrossSystemEvidenceCard[]
): { card?: CrossSystemEvidenceCard; isSynthesis?: boolean } | null {
  const clean = line.replace(/^[#*\-\d.\s【】\[\]（）()]+/, "").trim();
  const looksLikeHeading =
    /^#{1,4}\s/.test(line) ||
    /^(?:分章|分盘|第[一二三四五六七八九十\d]+[章部分盘]|[一二三四五六七八九十]+[、.]|\d+[、.)]|【)/.test(
      line
    ) ||
    (line.length <= 36 && /[：:]$/.test(line));

  if (!looksLikeHeading) return null;

  if (/综合|共识与分歧|跨体系对照|分歧拆解|交叉比较|总结/.test(clean)) {
    return { isSynthesis: true };
  }

  for (const card of cards) {
    const aliases = [card.system_name, card.chapter_title || "", ...(SYSTEM_HEADER_ALIASES[card.system_id] || [])]
      .filter((a) => a && a.length >= 2);
    if (aliases.some((a) => clean.includes(a))) {
      return { card };
    }
  }
  return null;
}

function segmentSentencesWithChapters(
  text: string,
  skillId: string,
  cards: CrossSystemEvidenceCard[]
): TaggedSentence[] {
  if (skillId !== "cross-system" || cards.length === 0) {
    return splitIntoSentences(text).map((s) => ({
      text: s,
      chapterSystemId: skillId,
    }));
  }

  const out: TaggedSentence[] = [];
  let currentCard: CrossSystemEvidenceCard | undefined;
  let currentLabel: string | undefined;
  let isSynthesis = false;

  const lines = text.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const header = detectHeaderSystemCard(line, cards);
    if (header) {
      if (header.isSynthesis) {
        currentCard = undefined;
        currentLabel = "综合/共识与分歧";
        isSynthesis = true;
      } else if (header.card) {
        currentCard = header.card;
        currentLabel = header.card.chapter_title
          ? `${header.card.chapter_title}（${header.card.system_name}）`
          : header.card.system_name;
        isSynthesis = false;
      }
    }

    const parts = splitLineIntoSentencesAwareOfQuotes(line);
    for (const part of parts) {
      out.push({
        text: part,
        chapterLabel: currentLabel,
        chapterSystemId: currentCard?.system_id,
        chapterCard: currentCard,
        isSynthesis,
      });
    }
  }
  return out;
}

function findAllTokenIndices(text: string, token: string): number[] {
  const lowerText = text.toLowerCase();
  const lowerToken = token.toLowerCase();
  if (!lowerToken) return [];
  const out: number[] = [];
  let pos = 0;
  while (pos <= lowerText.length - lowerToken.length) {
    const idx = lowerText.indexOf(lowerToken, pos);
    if (idx === -1) break;
    out.push(idx);
    pos = idx + lowerToken.length;
  }
  return out;
}

function sliceAfterLastContrastive(text: string): { segment: string; hasContrastive: boolean } {
  let lastEnd = -1;
  CONTRASTIVE_TURN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = CONTRASTIVE_TURN_RE.exec(text)) !== null) {
    lastEnd = m.index + m[0].length;
  }
  if (lastEnd >= 0) {
    return { segment: text.slice(lastEnd), hasContrastive: true };
  }
  return { segment: text, hasContrastive: false };
}

function sliceBeforeFirstContrastive(text: string): string {
  CONTRASTIVE_TURN_RE.lastIndex = 0;
  const m = CONTRASTIVE_TURN_RE.exec(text);
  return m ? text.slice(0, m.index) : text;
}

const CLAUSE_BREAK_RE = /[，,；;。！？!?：:]/;

function isOccurrenceNegated(sentence: string, startIndex: number, tokenLength: number): boolean {
  if (startIndex < 0 || startIndex >= sentence.length) return false;

  let clauseStart = 0;
  for (let i = startIndex - 1; i >= 0; i -= 1) {
    if (CLAUSE_BREAK_RE.test(sentence[i])) {
      clauseStart = i + 1;
      break;
    }
  }
  let clauseEnd = sentence.length;
  for (let i = startIndex + tokenLength; i < sentence.length; i += 1) {
    if (CLAUSE_BREAK_RE.test(sentence[i])) {
      clauseEnd = i;
      break;
    }
  }

  const clause = sentence.slice(clauseStart, clauseEnd);
  const localIdx = startIndex - clauseStart;
  const clauseBefore = clause.slice(0, localIdx);
  const clauseAfterRaw = clause.slice(localIdx + tokenLength, localIdx + tokenLength + 16);

  // 同句内若在 token 之前出现转折词（如“但/不过/然而/却/而是”），仅检查转折词之后的局部片段
  const { segment: effectiveBefore, hasContrastive } = sliceAfterLastContrastive(clauseBefore);
  if (NEGATION_CLAUSE_RE.test(effectiveBefore)) {
    return true;
  }

  // 检查 token 紧随其后的后置否定（截断在下一个转折词之前）
  const effectiveAfter = sliceBeforeFirstContrastive(clauseAfterRaw);
  if (POST_NEGATION_RE.test(effectiveAfter)) {
    return true;
  }

  // 仅当当前子句无转折且为纯并列短语续接（如“本盘不含八字大运，流年，也无四化”）时，才继承紧邻上一逗号子句的列举否定
  if (
    !hasContrastive &&
    clauseStart > 0 &&
    (sentence[clauseStart - 1] === "，" || sentence[clauseStart - 1] === ",") &&
    /^[、和与及或以及\s]*$/.test(clauseBefore) &&
    clause.trim().length <= tokenLength + 4
  ) {
    let prevStart = 0;
    for (let i = clauseStart - 2; i >= 0; i -= 1) {
      if (CLAUSE_BREAK_RE.test(sentence[i])) {
        prevStart = i + 1;
        break;
      }
    }
    const prevClause = sentence.slice(prevStart, clauseStart - 1);
    const { segment: prevTail } = sliceAfterLastContrastive(prevClause);
    if (LIST_NEGATION_RE.test(prevTail)) {
      return true;
    }
  }

  return false;
}

function collectYearsFromValue(val: unknown, out: Set<number>, depth = 0): void {
  if (depth > 3 || val === null || val === undefined) return;
  if (typeof val === "number") {
    if (Number.isInteger(val) && val >= 1800 && val <= 2200) out.add(val);
    return;
  }
  if (typeof val === "string") {
    const matches = val.match(/\b(18\d{2}|19\d{2}|20\d{2}|21\d{2})\b/g);
    if (matches) {
      for (const m of matches) out.add(Number(m));
    }
    return;
  }
  if (Array.isArray(val)) {
    for (const item of val.slice(0, 40)) collectYearsFromValue(item, out, depth + 1);
    return;
  }
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    const birthAndDateKeys = [
      "birth_date",
      "solar_date",
      "solar_date_tst",
      "true_solar_date",
      "clock_datetime",
      "cast_time",
      "target_date",
      "date",
      "year",
      "start_date",
      "end_date",
      "candidate_dates",
      "person_a",
      "person_b",
      "birth",
      "true_solar_time_info",
      "cast_meta",
      "meta",
    ];
    for (const k of birthAndDateKeys) {
      if (k in obj) collectYearsFromValue(obj[k], out, depth + 1);
    }
  }
}

function buildAllowedYearsForScope(
  skillId: string,
  contextJson: Record<string, unknown> | undefined,
  originalQuestion: string,
  anchorYear: number
): { allowedYears: Set<number>; intervalDesc: string } {
  const allowed = new Set<number>();
  allowed.add(anchorYear);
  allowed.add(new Date().getFullYear());

  // 提问中明确提到的年份允许回应（不判成无据年份）
  const qYears = (originalQuestion || "").match(/\b(18\d{2}|19\d{2}|20\d{2}|21\d{2})\b/g);
  if (qYears) qYears.forEach((y) => allowed.add(Number(y)));

  if (contextJson) {
    collectYearsFromValue(contextJson, allowed, 0);
    // summary_zh 中的出生/起盘日期年份
    if (typeof (contextJson as any).summary_zh === "string") {
      const s = String((contextJson as any).summary_zh);
      const birthM = s.match(/(?:真太阳时|钟表时间|出生时间|起盘时间|起卦时间|目标日期|公历)[：:]\s*(18\d{2}|19\d{2}|20\d{2}|21\d{2})/g);
      if (birthM) {
        birthM.forEach((seg) => {
          const ym = seg.match(/(18\d{2}|19\d{2}|20\d{2}|21\d{2})/);
          if (ym) allowed.add(Number(ym[1]));
        });
      }
    }
  }

  const intervals = extractSkillTimingIntervals(skillId, contextJson);
  for (const iv of intervals) {
    for (let y = iv.start; y <= iv.end; y += 1) {
      allowed.add(y);
    }
  }
  const intervalDesc =
    intervals.length > 0
      ? intervals.map((iv) => `${iv.start}-${iv.end}`).join("、")
      : "无有效多年运限区间";

  return { allowedYears: allowed, intervalDesc };
}

function extractDirectionTokens(direction: string): string[] {
  const cleaned = direction.replace(/[（(][^）)]*[）)]/g, "");
  const parts = cleaned
    .split(/[与及和、/·\s]+/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 2);
  const out = new Set<string>();
  for (const p of parts) {
    out.add(p);
    if (p.length >= 4) {
      out.add(p.slice(0, 2));
      out.add(p.slice(-2));
    }
  }
  return Array.from(out);
}

const BOOK_ALIAS_MAP: Record<string, string[]> = {
  ditiansui: ["滴天髓", "滴天髓阐微", "滴天髓徵义"],
  yuanhaiziping: ["渊海子平"],
  sanmingtonghui: ["三命通会"],
  qiongtongbaojian: ["穷通宝鉴", "栏江网"],
  shenfengtongkao: ["神峰通考"],
  ziweiquanshu: ["紫微斗数全书"],
  zengshanbuyi: ["增删卜易"],
  zhouyi: ["周易", "易经"],
  meihuayishu: ["梅花易数"],
  daliurenzhinan: ["大六壬指南"],
  qimentongzong: ["奇门遁甲统宗"],
  yanbodiaosou: ["烟波钓叟歌"],
  xiejibianfang: ["协纪辨方书"],
  yuxiaji: ["玉匣记"],
  zangshu: ["葬书", "郭璞葬书"],
  guolaoxingzong: ["果老星宗"],
  xiuyaojing: ["宿曜经", "文殊师利菩萨及诸仙所说吉凶时日善恶宿曜经"],
  lingqijing: ["灵棋经"],
  taiyijinjing: ["太乙金镜式经"],
  bingjian: ["冰鉴"],
  huangjijingshi: ["皇极经世书", "皇极经世"],
  heluolishu: ["河洛理数"],
};

function matchCatalogBookByTitle(
  citedBook: string,
  catalog: FullBookCatalogItem[]
): FullBookCatalogItem | null {
  const norm = normalizeForClassicMatch(citedBook).trim();
  if (!norm) return null;
  for (const item of catalog) {
    const titleNorm = normalizeForClassicMatch(item.title);
    if (titleNorm.includes(norm) || norm.includes(titleNorm.replace(/\s*\([^)]*\)/g, ""))) {
      return item;
    }
    const aliases = BOOK_ALIAS_MAP[item.id] || [];
    if (aliases.some((a) => normalizeForClassicMatch(a) === norm || norm.includes(normalizeForClassicMatch(a)))) {
      return item;
    }
  }
  return null;
}

function parseChineseOrArabicVolume(raw: string): number | null {
  const mArabic = raw.match(/卷\s*(\d{1,3})/);
  if (mArabic) return Number(mArabic[1]);
  const mCn = raw.match(/卷\s*([一二三四五六七八九十百零]{1,5})/);
  if (!mCn) return null;
  const s = mCn[1];
  const digits: Record<string, number> = {
    零: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
  };
  if (s.length === 1 && s in digits) return digits[s];
  let total = 0;
  let current = 0;
  for (const ch of s) {
    if (ch === "百") {
      total += (current || 1) * 100;
      current = 0;
    } else if (ch === "十") {
      total += (current || 1) * 10;
      current = 0;
    } else if (ch in digits) {
      current = digits[ch];
    }
  }
  total += current;
  return total > 0 ? total : null;
}

function extractMaxExpectedVolume(expected?: string): number | null {
  if (!expected) return null;
  const m = expected.match(/共\s*(\d{1,3})\s*卷/);
  if (m) return Number(m[1]);
  return null;
}

function searchQuoteInBook(quoteNorm: string, book: FullBookPayload): string | null {
  if (quoteNorm.length < 4) return null;
  for (const ch of book.chapters) {
    const contentNorm = stripPunctForMatch(ch.content || "");
    if (contentNorm.includes(quoteNorm)) {
      return ch.title;
    }
    // 较长引文允许匹配核心 10 字子串（容忍首尾截断）
    if (quoteNorm.length >= 12) {
      const mid = quoteNorm.slice(2, 12);
      if (mid.length >= 8 && contentNorm.includes(mid)) {
        return ch.title;
      }
    }
  }
  return null;
}

interface QuestionTopicGroup {
  id: string;
  questionTerms: string[];
  answerSignals: string[];
}

const QUESTION_TOPIC_GROUPS: ReadonlyArray<QuestionTopicGroup> = [
  {
    id: "interview",
    questionTerms: ["面试", "笔试", "复试", "终面"],
    answerSignals: ["面试", "笔试", "复试", "终面", "面谈", "考核"],
  },
  {
    id: "salary",
    questionTerms: ["薪资", "薪酬", "工资", "待遇", "涨薪", "加薪", "年终奖", "奖金", "报酬", "薪水", "谈薪", "月薪", "年薪"],
    answerSignals: ["薪资", "薪酬", "工资", "待遇", "涨薪", "加薪", "年终奖", "奖金", "报酬", "薪水", "谈薪", "月薪", "年薪", "底薪", "薪金", "收入", "钱财"],
  },
  {
    id: "offer",
    questionTerms: ["offer", "录用", "入职", "转正"],
    answerSignals: ["offer", "录用", "入职", "转正", "录用通知"],
  },
  {
    id: "job_change",
    questionTerms: ["跳槽", "换工作", "离职", "求职", "找工作", "转行", "裁员"],
    answerSignals: ["跳槽", "换工作", "离职", "求职", "找工作", "转行", "裁员", "新岗位", "新机会", "变动"],
  },
  {
    id: "promotion",
    questionTerms: ["升职", "晋升", "提拔", "职级"],
    answerSignals: ["升职", "晋升", "提拔", "职级", "职位", "升迁"],
  },
  {
    id: "venture",
    questionTerms: ["创业", "合伙", "合作", "副业", "项目"],
    answerSignals: ["创业", "合伙", "合作", "副业", "项目", "搭档", "团队"],
  },
  {
    id: "wealth",
    questionTerms: ["财运", "收入", "投资", "理财", "股票", "基金", "生意", "盈利", "回款", "债务"],
    answerSignals: ["财运", "收入", "投资", "理财", "股票", "基金", "生意", "盈利", "回款", "债务", "资金", "财源", "收益", "进财", "破财"],
  },
  {
    id: "relationship",
    questionTerms: ["感情", "恋爱", "婚姻", "结婚", "分手", "复合", "桃花", "相亲", "伴侣", "对象"],
    answerSignals: ["感情", "恋爱", "婚姻", "结婚", "分手", "复合", "桃花", "相亲", "伴侣", "对象", "情感", "关系"],
  },
  {
    id: "study",
    questionTerms: ["考试", "考研", "考公", "留学", "升学", "学业", "证书", "答辩"],
    answerSignals: ["考试", "考研", "考公", "留学", "升学", "学业", "证书", "答辩", "成绩", "上岸", "录取"],
  },
  {
    id: "housing",
    questionTerms: ["搬家", "搬迁", "买房", "购房", "租房", "房产", "装修"],
    answerSignals: ["搬家", "搬迁", "买房", "购房", "租房", "房产", "装修", "置业", "居住"],
  },
  {
    id: "business_event",
    questionTerms: ["开业", "签约", "合同", "谈判", "投标"],
    answerSignals: ["开业", "签约", "合同", "谈判", "投标", "签单", "落地"],
  },
  {
    id: "health",
    questionTerms: ["健康", "身体", "手术", "康复", "治疗", "疾病"],
    answerSignals: ["健康", "身体", "手术", "康复", "治疗", "疾病", "调理", "休养"],
  },
  {
    id: "family",
    questionTerms: ["子女", "备孕", "生育", "怀孕", "父母", "家庭"],
    answerSignals: ["子女", "备孕", "生育", "怀孕", "父母", "家庭", "亲人"],
  },
  {
    id: "legal_social",
    questionTerms: ["人际", "贵人", "小人", "官司", "诉讼", "纠纷", "维权"],
    answerSignals: ["人际", "贵人", "小人", "官司", "诉讼", "纠纷", "维权", "口舌", "是非"],
  },
  {
    id: "travel",
    questionTerms: ["出行", "旅游", "旅行", "出差", "签证", "移民"],
    answerSignals: ["出行", "旅游", "旅行", "出差", "签证", "移民", "行程", "远行"],
  },
];

interface ExtractedCitationUnit {
  bookTitle: string;
  bookStart: number;
  bookEnd: number;
  quote: string;
  quoteStart: number;
  quoteEnd: number;
  localVolumeWindow: string;
}

function extractCitationUnits(sentence: string): ExtractedCitationUnit[] {
  const books: Array<{ title: string; start: number; end: number }> = [];
  const bookRe = /《([^《》\n]{1,28})》/g;
  let bm: RegExpExecArray | null;
  while ((bm = bookRe.exec(sentence)) !== null) {
    const title = bm[1].trim();
    if (title) {
      books.push({ title, start: bm.index, end: bm.index + bm[0].length });
    }
  }
  if (books.length === 0) return [];

  const quotes: Array<{ text: string; start: number; end: number }> = [];
  const quoteRe = /“([^”\n]{4,180})”|「([^」\n]{4,180})」|『([^』\n]{4,180})』|"([^"\n]{4,180})"/g;
  let qm: RegExpExecArray | null;
  while ((qm = quoteRe.exec(sentence)) !== null) {
    const text = (qm[1] ?? qm[2] ?? qm[3] ?? qm[4] ?? "").trim();
    if (text) {
      quotes.push({ text, start: qm.index, end: qm.index + qm[0].length });
    }
  }

  const units: ExtractedCitationUnit[] = [];
  const booksWithQuotes = new Set<number>();

  for (const q of quotes) {
    // 优先绑定引号之前最近的书名（天然支持同句多书与同书多引文）
    let ownerIdx = -1;
    for (let i = books.length - 1; i >= 0; i -= 1) {
      if (books[i].end <= q.start) {
        ownerIdx = i;
        break;
      }
    }
    if (ownerIdx >= 0) {
      const b = books[ownerIdx];
      booksWithQuotes.add(ownerIdx);
      units.push({
        bookTitle: b.title,
        bookStart: b.start,
        bookEnd: b.end,
        quote: q.text,
        quoteStart: q.start,
        quoteEnd: q.end,
        localVolumeWindow: sentence.slice(b.end, q.start),
      });
      continue;
    }

    // 倒置引文：如「天行健，君子以自强不息」出自《周易》
    const nextIdx = books.findIndex((b) => b.start >= q.end);
    if (nextIdx >= 0) {
      const b = books[nextIdx];
      const gap = sentence.slice(q.end, b.start);
      if (gap.length <= 16 && /(?:出自|见于|见|载于|源自|语出|引自|出)/.test(gap)) {
        booksWithQuotes.add(nextIdx);
        units.push({
          bookTitle: b.title,
          bookStart: b.start,
          bookEnd: b.end,
          quote: q.text,
          quoteStart: q.start,
          quoteEnd: q.end,
          localVolumeWindow: sentence.slice(b.end, Math.min(sentence.length, b.end + 16)),
        });
      }
    }
  }

  // 无配对引文的书名也保留为单独核查单元（用于跨体系错引或卷号核验）
  books.forEach((b, idx) => {
    if (!booksWithQuotes.has(idx)) {
      units.push({
        bookTitle: b.title,
        bookStart: b.start,
        bookEnd: b.end,
        quote: "",
        quoteStart: -1,
        quoteEnd: -1,
        localVolumeWindow: sentence.slice(b.end, Math.min(sentence.length, b.end + 16)),
      });
    }
  });

  units.sort((a, b) => (a.quoteStart >= 0 ? a.quoteStart : a.bookStart) - (b.quoteStart >= 0 ? b.quoteStart : b.bookStart));
  return units;
}

function buildCorrectionFollowupPrompt(params: {
  skillName: string;
  originalQuestion: string;
  findings: AnswerCheckFinding[];
  isCross: boolean;
}): string {
  const { skillName, originalQuestion, findings, isCross } = params;
  const actionable = findings.filter((f) => f.verdict !== "verified_valid");
  if (actionable.length === 0) {
    return [
      `# 外部 AI 复核追问（${skillName}）`,
      "",
      "## 强制约束",
      "- 严格沿用已锁定的固定原盘，严禁重排、严禁重抽或补造未提供数据。",
      originalQuestion ? `- 原始所问事项：${originalQuestion}` : "",
      "- 本地核查未发现明显的跨体系术语、无依据年份或引用冲突；请进一步逐条列出核心结论对应的盘面字段与现实观察指标。",
    ]
      .filter(Boolean)
      .join("\n");
  }

  const lines: string[] = [
    `# 外部 AI 回答纠偏追问（${skillName} · 共 ${actionable.length} 项待修正）`,
    "",
    "## 强制约束",
    "- 严格按照此前已锁定的固定原盘数据重新修正，严禁重排、严禁重抽、不得篡改盘面要素或编造古籍原文。",
    isCross
      ? "- 必须严格保持各分章体系、人物与时间尺度隔离，严禁跨章混用术语、人物或古籍。"
      : "- 仅使用本体系术语与本盘实际数据作答，严禁混入其他体系术语或补造未覆盖年份。",
    "- 对于「明确矛盾 / 原文与释义混淆」项必须直接删除并按实盘重写；对于「缺卷未核实 / 查无依据」项请补出可核验的准确底本卷章，否则须明确标注「待核实」或移除该引文。",
    originalQuestion ? `- 原始所问事项：${originalQuestion}` : "",
    "",
    "## 请逐条修正以下核查问题",
  ];

  actionable.slice(0, 12).forEach((f, idx) => {
    const scopePrefix = f.chapterLabel ? `[${f.chapterLabel}] ` : "";
    lines.push(
      `${idx + 1}. 【${f.verdictLabel}】${scopePrefix}${f.title}`,
      f.exactSentence ? `   - 原回答定位：「${f.exactSentence.slice(0, 120)}」` : "",
      `   - 核查依据：${f.evidence}`,
      `   - 修正要求：${f.correctionHint}`
    );
  });

  return lines.filter((l) => l !== "").join("\n");
}

/**
 * V5-S7: 100% 离线本地外部回答核查引擎（不自动读剪贴板、不上传网络、不执行粘贴文本中的任何指令）。
 */
export async function checkExternalAnswerLocally(
  params: ExternalAnswerCheckParams
): Promise<ExternalAnswerCheckResult> {
  const {
    reportId,
    skillId,
    skillName,
    originalQuestion,
    contextJson,
    selectedDirections,
    attachedItems,
    transitDate,
    pastedAnswer,
    corpusOverride,
  } = params;

  const rawText = String(pastedAnswer || "");
  const trimmedText = rawText.trim();
  const anchorYear = Number((transitDate || "").slice(0, 4)) || new Date().getFullYear();
  const isCross = skillId === "cross-system";

  // 安全检查：检测粘贴文本中是否夹带提示词注入/脚本指令（仅提示，绝不执行）
  const hasInjection = PROMPT_INJECTION_PATTERNS.some((re) => re.test(trimmedText));
  const pastedInstructionNotice = hasInjection
    ? "安全提示：粘贴文本中包含疑似指令或脚本片段，本地核查已将其严格视为纯文本数据，未执行其中任何指令。"
    : null;

  const cards: CrossSystemEvidenceCard[] =
    isCross && Array.isArray((contextJson as any)?.evidence_cards)
      ? ((contextJson as any).evidence_cards as CrossSystemEvidenceCard[])
      : [];

  const sanitizedAttached = filterAttachedItemsForSession(
    attachedItems,
    reportId,
    skillId,
    contextJson
  );
  const eligibleDirections =
    filterEligibleDirectionsForChart(skillId, selectedDirections, contextJson) ?? [];

  const findings: AnswerCheckFinding[] = [];
  const verifiedCitations: VerifiedCitationRecord[] = [];
  const ignoredNegations: IgnoredNegationRecord[] = [];
  let seq = 0;
  const nextId = (prefix: string) => `${prefix}_${++seq}`;

  if (!trimmedText) {
    return {
      checkedAt: new Date().toISOString(),
      offlineOnly: true,
      skillId,
      skillName,
      reportId,
      pastedCharCount: 0,
      pastedInstructionNotice: null,
      findings: [],
      verifiedCitations: [],
      ignoredNegations: [],
      summary: {
        totalIssues: 0,
        contradictionCount: 0,
        provenanceConflationCount: 0,
        partialUnverifiedCount: 0,
        unverifiedNotFoundCount: 0,
        omissionCount: 0,
        verifiedCitationCount: 0,
      },
      correctionPrompt: buildCorrectionFollowupPrompt({
        skillName,
        originalQuestion,
        findings: [],
        isCross,
      }),
    };
  }

  const taggedSentences = segmentSentencesWithChapters(trimmedText, skillId, cards);
  const normFullAnswer = normalizeForClassicMatch(trimmedText);

  // =========================================================================
  // 1. 回答遗漏检查 (Omissions)
  // =========================================================================
  if (isCross && cards.length > 0) {
    cards.forEach((card, idx) => {
      const aliases = [card.system_name, card.chapter_title || "", ...(SYSTEM_HEADER_ALIASES[card.system_id] || [])]
        .filter((a) => a && a.length >= 2);
      const mentioned = aliases.some((a) => trimmedText.includes(a));
      if (!mentioned) {
        findings.push({
          id: nextId("omit_chapter"),
          category: "omission",
          verdict: "omission",
          verdictLabel: VERDICT_LABELS.omission,
          severity: "high",
          title: `遗漏合参分章 ${idx + 1}：${card.system_name}`,
          exactSentence: "（全文未检索到该分章内容）",
          suspiciousSnippet: card.system_name,
          doubtDetail: `本次合参包含「${card.system_name}」分盘，但粘贴的外部回答中未见到该分章的独立分析。`,
          evidence: `合参分章 ${idx + 1}：${card.chapter_title || card.system_name}（${buildCrossSystemPersonScope(card).label}）。`,
          correctionHint: `请补全「${card.system_name}」分章的独立盘面分析，并与其他分章保持隔离。`,
          chapterLabel: card.chapter_title || card.system_name,
          targetSystemId: card.system_id,
        });
      }
    });
  }

  // 检查已选分析方向是否遗漏
  for (const dir of eligibleDirections.slice(0, 6)) {
    const tokens = extractDirectionTokens(dir);
    if (tokens.length === 0) continue;
    const hit = tokens.some((t) => normFullAnswer.includes(normalizeForClassicMatch(t)));
    if (!hit) {
      findings.push({
        id: nextId("omit_dir"),
        category: "omission",
        verdict: "omission",
        verdictLabel: VERDICT_LABELS.omission,
        severity: "medium",
        title: `可能遗漏已选分析方向：「${dir}」`,
        exactSentence: "（全文未检索到该方向核心关键词）",
        suspiciousSnippet: dir,
        doubtDetail: `你在提示词中勾选了「${dir}」，但外部回答未明确回应对应维度。`,
        evidence: `已选方向清单包含：${dir}（经本盘适用性校验为有效方向）。`,
        correctionHint: `请严格基于原盘补全「${dir}」维度的依据与分析，不要泛泛而谈。`,
      });
    }
  }

  // 检查原问题核心关注点是否遗漏（支持多关注点部分遗漏，如问“面试和薪资”仅答“面试”）
  const qClean = (originalQuestion || "").trim();
  if (qClean.length >= 4) {
    const qNorm = normalizeForClassicMatch(qClean);
    const matchedTopics: Array<{ id: string; term: string; answerSignals: string[] }> = [];
    for (const group of QUESTION_TOPIC_GROUPS) {
      const hitTerm = group.questionTerms.find((t) => qNorm.includes(normalizeForClassicMatch(t)));
      if (hitTerm) {
        matchedTopics.push({ id: group.id, term: hitTerm, answerSignals: group.answerSignals });
      }
    }
    if (matchedTopics.length > 0) {
      const missingTopics = matchedTopics.filter(
        (topic) => !topic.answerSignals.some((sig) => normFullAnswer.includes(normalizeForClassicMatch(sig)))
      );
      if (missingTopics.length > 0) {
        const missingLabels = missingTopics.map((t) => t.term);
        const allLabels = matchedTopics.map((t) => t.term);
        const isFullOmission = missingTopics.length === matchedTopics.length;
        findings.push({
          id: nextId("omit_question"),
          category: "omission",
          verdict: "omission",
          verdictLabel: VERDICT_LABELS.omission,
          severity: isFullOmission ? "high" : "medium",
          title: isFullOmission
            ? `未直接回应原问题核心主题（${missingLabels.join(" / ")}）`
            : `部分遗漏原问题关注点（未回应：${missingLabels.join(" / ")}）`,
          exactSentence: isFullOmission
            ? "（全文未出现原问题核心主题词）"
            : `（全文未检索到「${missingLabels.join("、")}」相关回应）`,
          suspiciousSnippet: missingLabels.join("、"),
          doubtDetail: isFullOmission
            ? `原问题聚焦「${qClean}」，但粘贴的回答未直接落到「${missingLabels.join("、")}」。`
            : `原问题同时问及「${allLabels.join("、")}」，但粘贴的回答仅回应了部分方面，未见对「${missingLabels.join("、")}」的明确回应。`,
          evidence: `用户确认原问题：「${qClean}」；已识别关注点：${allLabels.join("、")}；未覆盖项：${missingLabels.join("、")}。`,
          correctionHint: isFullOmission
            ? `请紧扣原问题「${qClean}」直接作答，避免答非所问。`
            : `请基于已锁定原盘补充回应「${missingLabels.join("、")}」，不要遗漏原问题的关键维度。`,
        });
      }
    }
  }

  // 检查已附带重点/引文是否遗漏
  for (const item of sanitizedAttached.slice(0, 5)) {
    const labelKey = normalizeForClassicMatch(item.label).replace(/[\s·•:：()（）]/g, "");
    const sourceKey = item.source ? normalizeForClassicMatch(item.source).replace(/[《》\s]/g, "") : "";
    const shortTokens = item.label
      .split(/[·•：\s/|]+/)
      .map((t) => normalizeForClassicMatch(t))
      .filter((t) => t.length >= 2);
    const mentioned =
      (labelKey.length >= 2 && normFullAnswer.includes(labelKey)) ||
      (sourceKey.length >= 2 && normFullAnswer.includes(sourceKey)) ||
      shortTokens.some((t) => normFullAnswer.includes(t));
    if (!mentioned) {
      findings.push({
        id: nextId("omit_attach"),
        category: "omission",
        verdict: "omission",
        verdictLabel: VERDICT_LABELS.omission,
        severity: "info",
        title: `未回应已选${item.kind === "classic_quote" ? "引文" : "盘面重点"}：「${item.label}」`,
        exactSentence: "（全文未提及该已选要素/出处）",
        suspiciousSnippet: item.label,
        doubtDetail: `你已将「${item.label}」加入本次提示词上下文，但外部回答未展开回应。`,
        evidence: item.source ? `已选出处：${item.source} · ${item.label}` : `已选盘面重点：${item.label}`,
        correctionHint: `请结合已选的「${item.label}」补充说明它在本盘中的具体含义。`,
      });
    }
  }

  // =========================================================================
  // 2. 跨体系术语、静卦动爻矛盾与双人作用域隔离检查
  // =========================================================================
  const includedCrossSkillIds = new Set(cards.map((c) => c.system_id));
  const seenTermPairs = new Set<string>();

  for (const s of taggedSentences) {
    const activeSkillId = isCross
      ? s.isSynthesis
        ? "cross-synthesis"
        : s.chapterSystemId || "cross-unknown"
      : skillId;
    const activeCtx = isCross ? s.chapterCard?.sub_context : contextJson;

    for (const rule of SYSTEM_TERM_RULES) {
      const occurrences = findAllTokenIndices(s.text, rule.term);
      if (occurrences.length === 0) continue;

      let isForeign = false;
      if (activeSkillId === "cross-synthesis" || activeSkillId === "cross-unknown") {
        // 综合章节允许引用本次合参包含的体系术语，但禁止未包含的外部体系术语
        isForeign = !rule.allowedSkills.some((sk) => includedCrossSkillIds.has(sk));
      } else {
        isForeign = !rule.allowedSkills.includes(activeSkillId);
      }
      if (!isForeign) continue;

      let hasAffirmativeOccurrence = false;
      let recordedNegation = false;
      for (const occIdx of occurrences) {
        if (isOccurrenceNegated(s.text, occIdx, rule.term.length)) {
          if (!recordedNegation) {
            ignoredNegations.push({
              kind: "cross_system_term",
              token: rule.term,
              exactSentence: s.text,
              reason: "该术语出现在否定/边界声明子句中（已豁免，不误报）",
            });
            recordedNegation = true;
          }
        } else {
          hasAffirmativeOccurrence = true;
        }
      }
      if (!hasAffirmativeOccurrence) continue;

      const dedupKey = `${s.chapterLabel || "single"}::${rule.term}::${s.text.slice(0, 30)}`;
      if (seenTermPairs.has(dedupKey)) continue;
      seenTermPairs.add(dedupKey);

      findings.push({
        id: nextId("cross_term"),
        category: "cross_system_term",
        verdict: "contradiction",
        verdictLabel: VERDICT_LABELS.contradiction,
        severity: "high",
        title: s.chapterLabel
          ? `分章「${s.chapterLabel}」混入跨体系术语「${rule.term}」`
          : `混入跨体系术语「${rule.term}」（属${rule.ownerLabel}）`,
        exactSentence: s.text,
        suspiciousSnippet: rule.term,
        doubtDetail: `当前${s.chapterLabel ? `分章（${s.chapterLabel}）` : `术数（${skillName}）`}不适用「${rule.term}」，疑似将${rule.ownerLabel}概念串入本盘解读。`,
        evidence: s.chapterLabel
          ? `当前分章限定体系为 ${s.chapterCard?.system_name || s.chapterLabel}，允许术语不包含「${rule.term}」。`
          : `当前报告体系为 ${skillName}（${skillId}），「${rule.term}」属于 ${rule.ownerLabel}。`,
        correctionHint: `请删除「${rule.term}」相关跨体系推演，严格仅用${s.chapterCard?.system_name || skillName}本体系术语重写该段。`,
        chapterLabel: s.chapterLabel,
        targetSystemId: s.chapterSystemId,
      });
    }

    // 静卦矛盾检查：大衍/六爻实盘为静卦时，外部回答不得臆造动爻/变卦
    if (
      (activeSkillId === "dayan-yijing" || activeSkillId === "liuyao-divination") &&
      classifyHexagramMovingState(activeSkillId, activeCtx)?.state === "static"
    ) {
      const staticRe = /(?:动爻为|变卦为|第[一二三四五六初上\d]爻动|化出|动而化|变爻)/g;
      let mStatic: RegExpExecArray | null;
      while ((mStatic = staticRe.exec(s.text)) !== null) {
        if (!isOccurrenceNegated(s.text, mStatic.index, mStatic[0].length)) {
          findings.push({
            id: nextId("static_hex_contradiction"),
            category: "cross_system_term",
            verdict: "contradiction",
            verdictLabel: VERDICT_LABELS.contradiction,
            severity: "high",
            title: `与静卦实盘矛盾：臆造「${mStatic[0]}」`,
            exactSentence: s.text,
            suspiciousSnippet: mStatic[0],
            doubtDetail: `本盘实测为静卦（moving_lines 为空、无变卦），但外部回答出现了「${mStatic[0]}」的动变推演。`,
            evidence: "实际盘面 moving_lines=[]，属静卦，不存在动爻与变卦。",
            correctionHint: "请删除所有动爻、变爻与变卦分析，严格仅依据本卦静态卦象重写。",
            chapterLabel: s.chapterLabel,
            targetSystemId: activeSkillId,
          });
          break;
        }
      }
    }

    // 合参人物隔离检查：单人/事件分章不得泄露另一分章的乙方姓名
    if (isCross && s.chapterCard && s.chapterCard.person_scope !== "pair_ab") {
      const otherPairCard = cards.find((c) => c.person_scope === "pair_ab" && c.person_b?.name);
      const partnerName = otherPairCard?.person_b?.name?.trim();
      const ownName = s.chapterCard.person_a?.name?.trim();
      if (partnerName && partnerName.length >= 2 && partnerName !== ownName) {
        const nameIndices = findAllTokenIndices(s.text, partnerName);
        const hasAffirmativeName = nameIndices.some(
          (idx) => !isOccurrenceNegated(s.text, idx, partnerName.length)
        );
        if (hasAffirmativeName) {
          findings.push({
            id: nextId("person_leak"),
            category: "cross_system_term",
            verdict: "contradiction",
            verdictLabel: VERDICT_LABELS.contradiction,
            severity: "high",
            title: `分章人物串用：在「${s.chapterLabel}」中混入「${partnerName}」`,
            exactSentence: s.text,
            suspiciousSnippet: partnerName,
            doubtDetail: `该分章作用域为「${buildCrossSystemPersonScope(s.chapterCard).label}」，不包含双人合盘乙方「${partnerName}」。`,
            evidence: `分章作用域：${buildCrossSystemPersonScope(s.chapterCard).label}。`,
            correctionHint: `请将「${partnerName}」移出「${s.chapterLabel}」，保持单人/事件分章与双人分章严格隔离。`,
            chapterLabel: s.chapterLabel,
            targetSystemId: s.chapterSystemId,
          });
        }
      }
    }
  }

  // =========================================================================
  // 3. 无依据年份检查 (Unsupported Years & Multi-Year Overreach)
  // =========================================================================
  const singleScopeYears = buildAllowedYearsForScope(
    skillId,
    contextJson,
    originalQuestion,
    anchorYear
  );
  const singleCap = resolvePromptCapabilities(skillId, contextJson, {
    anchorYear,
    question: originalQuestion,
  });
  const seenYearFlags = new Set<string>();

  for (const s of taggedSentences) {
    const scopeSkill = isCross && s.chapterCard ? s.chapterCard.system_id : skillId;
    const scopeCtx = isCross && s.chapterCard ? s.chapterCard.sub_context : contextJson;
    const scopeInfo =
      isCross && s.chapterCard
        ? buildAllowedYearsForScope(scopeSkill, scopeCtx, originalQuestion, anchorYear)
        : isCross
        ? (() => {
            // 综合章节汇总所有有效分盘的允许年份
            const union = new Set<number>(singleScopeYears.allowedYears);
            const descs: string[] = [];
            for (const c of cards) {
              const info = buildAllowedYearsForScope(c.system_id, c.sub_context, originalQuestion, anchorYear);
              info.allowedYears.forEach((y) => union.add(y));
              if (info.intervalDesc !== "无有效多年运限区间") descs.push(`${c.system_name}:${info.intervalDesc}`);
            }
            return { allowedYears: union, intervalDesc: descs.join("；") || "无有效多年运限区间" };
          })()
        : singleScopeYears;

    const scopeCap =
      isCross && s.chapterCard
        ? resolvePromptCapabilities(s.chapterCard.system_id, s.chapterCard.sub_context, {
            anchorYear,
            question: originalQuestion,
          })
        : singleCap;

    // 3a. 逐句检查 4 位年份
    const yearRe = /\b(18\d{2}|19\d{2}|20\d{2}|21\d{2})\b/g;
    let ym: RegExpExecArray | null;
    while ((ym = yearRe.exec(s.text)) !== null) {
      const yearStr = ym[1];
      const yearNum = Number(yearStr);
      if (scopeInfo.allowedYears.has(yearNum)) continue;

      // 历史朝代/成书出版年份豁免
      const around = s.text.slice(Math.max(0, ym.index - 14), ym.index + yearStr.length + 14);
      if (HISTORICAL_YEAR_CONTEXT_RE.test(around)) continue;

      // 按该次出现位置做局部否定/边界声明豁免（同句转折后的真实断言绝不豁免）
      if (isOccurrenceNegated(s.text, ym.index, yearStr.length)) {
        ignoredNegations.push({
          kind: "unsupported_year",
          token: yearStr,
          exactSentence: s.text,
          reason: "该年份出现在否定/缺项说明子句中（已豁免，不误报）",
        });
        continue;
      }

      const key = `${s.chapterLabel || "single"}::${yearStr}::${s.text.slice(0, 28)}`;
      if (seenYearFlags.has(key)) continue;
      seenYearFlags.add(key);

      findings.push({
        id: nextId("year_unsupported"),
        category: "unsupported_year",
        verdict: "contradiction",
        verdictLabel: VERDICT_LABELS.contradiction,
        severity: "high",
        title: `无盘面依据的年份推演：${yearStr} 年`,
        exactSentence: s.text,
        suspiciousSnippet: `${yearStr}年`,
        doubtDetail: `外部回答提及「${yearStr} 年」，但该年份既非出生年/提问年/起盘基准年，也不在本盘有效运限覆盖区间内。`,
        evidence: `本${s.chapterLabel ? `分章（${s.chapterLabel}）` : "盘"}已核验运限区间：${scopeInfo.intervalDesc}；允许基准年含 ${Array.from(scopeInfo.allowedYears).sort((a, b) => a - b).slice(0, 6).join("、")}${scopeInfo.allowedYears.size > 6 ? " 等" : ""}。`,
        correctionHint: `请删除对 ${yearStr} 年的无依据推演，若需讨论该年份请先如实说明原盘未覆盖此时间区间。`,
        chapterLabel: s.chapterLabel,
        targetSystemId: scopeSkill,
      });
    }

    // 3b. 短期/无运限盘面强推「前后五年/未来五年」检查
    const forbidMultiYear =
      (isCross && s.chapterCard?.forbid_natal_life_domains) || (!isCross && !scopeCap.allowFiveYearTrend);
    if (forbidMultiYear) {
      const multiRe = /(?:未来[五5十10]年|前后[五5]年|近[五5]年大运|大运流年走势)/g;
      let mMulti: RegExpExecArray | null;
      while ((mMulti = multiRe.exec(s.text)) !== null) {
        if (isOccurrenceNegated(s.text, mMulti.index, mMulti[0].length)) continue;
        const key = `${s.chapterLabel || "single"}::multi::${mMulti[0]}`;
        if (!seenYearFlags.has(key)) {
          seenYearFlags.add(key);
          findings.push({
            id: nextId("multi_year_overreach"),
            category: "unsupported_year",
            verdict: "contradiction",
            verdictLabel: VERDICT_LABELS.contradiction,
            severity: "high",
            title: `超范围多年推演：「${mMulti[0]}」`,
            exactSentence: s.text,
            suspiciousSnippet: mMulti[0],
            doubtDetail: `本${s.chapterLabel ? `分章（${s.chapterLabel}）` : "盘"}不支持多年大运/前后五年推演，但回答中出现了「${mMulti[0]}」。`,
            evidence:
              scopeCap.timingUnavailableReason ||
              `本体系用途为 ${scopeCap.purpose}，实盘运限覆盖状态：${scopeInfo.intervalDesc}。`,
            correctionHint: `请删除「${mMulti[0]}」等无依据长周期推演，仅围绕当次问事或本盘实测区间作答。`,
            chapterLabel: s.chapterLabel,
            targetSystemId: scopeSkill,
          });
        }
      }
    }
  }

  // =========================================================================
  // 4. 古籍引用与出处核查 (严格区分 合法 / 原文与释义混淆 / 明确矛盾 / 缺卷未核实 / 查无依据)
  // =========================================================================
  const catalog = corpusOverride?.catalog ?? (await loadFullBookCatalog());
  const classicsDb = corpusOverride?.classics ?? (await loadClassicsDb());
  const loadedBooksCache = new Map<string, FullBookPayload | null>();

  const getBookById = async (bookId: string): Promise<FullBookPayload | null> => {
    if (corpusOverride?.booksById && bookId in corpusOverride.booksById) {
      return corpusOverride.booksById[bookId];
    }
    if (loadedBooksCache.has(bookId)) return loadedBooksCache.get(bookId) ?? null;
    const loaded = await loadFullBookById(bookId);
    loadedBooksCache.set(bookId, loaded);
    return loaded;
  };

  const seenCitations = new Set<string>();

  for (const s of taggedSentences) {
    const scopeSkill = isCross && s.chapterCard ? s.chapterCard.system_id : skillId;
    const allowedBookIds = new Set(
      isCross && !s.chapterCard
        ? cards.flatMap((c) => mapSkillToBookIds(c.system_id, catalog))
        : mapSkillToBookIds(scopeSkill, catalog)
    );
    const allowedCats = new Set(
      isCross && !s.chapterCard
        ? cards.flatMap((c) => mapSkillToClassicCategories(c.system_id))
        : mapSkillToClassicCategories(scopeSkill)
    );

    const claimsOriginal = ORIGINAL_CLAIM_RE.test(s.text);
    const citationUnits = extractCitationUnits(s.text);
    const quoteMatches = citationUnits.map((u) => u.quote).filter(Boolean);

    // 4a. 检查是否把「项目整理规则 / 整理释义」冒充为「古籍原文」
    if (claimsOriginal) {
      const hitProjectRule = PROJECT_COMPILED_RULES.find(
        (r) =>
          s.text.includes(r.title) ||
          (r.method === "kp249" && /KP\s*(?:1[-–—]249|249)/i.test(s.text)) ||
          r.rule_points.some((pt) => {
            const pNorm = stripPunctForMatch(pt).slice(0, 12);
            return pNorm.length >= 6 && stripPunctForMatch(s.text).includes(pNorm);
          })
      );
      const explicitDigestAsOriginal =
        !hitProjectRule && /(?:项目整理规则|整理释义|白话释义)/.test(s.text);
      const hitAttachedDigest = sanitizedAttached.find(
        (a) =>
          (a.provenanceTier === "project_rule" || a.provenanceTier === "compiled_digest") &&
          (s.text.includes(a.label) ||
            (a.detail.length >= 8 &&
              stripPunctForMatch(s.text).includes(stripPunctForMatch(a.detail).slice(0, 10))))
      );
      const hitCompiledClassic = classicsDb.find((c) => {
        const tier = classifyClassicProvenance(c).provenance_tier;
        if (tier !== "compiled_reference_digest") return false;
        return quoteMatches.some((q) => {
          const qn = stripPunctForMatch(q);
          return qn.length >= 6 && stripPunctForMatch(c.original_text).includes(qn);
        });
      });

      if (hitProjectRule || hitAttachedDigest || hitCompiledClassic || explicitDigestAsOriginal) {
        const label =
          hitProjectRule?.title ||
          hitAttachedDigest?.label ||
          (hitCompiledClassic ? `${hitCompiledClassic.book}·${hitCompiledClassic.chapter}` : "项目整理规则/整理释义");
        findings.push({
          id: nextId("cite_conflation"),
          category: "citation_check",
          verdict: "provenance_conflation",
          verdictLabel: VERDICT_LABELS.provenance_conflation,
          severity: "high",
          title: `原文与释义混淆：将整理释义/项目规则「${label}」称作古籍原文`,
          exactSentence: s.text,
          suspiciousSnippet: label,
          doubtDetail:
            "该条内容在本地知识库中标注为「项目整理规则」或「整理释义」，并非可核验公版古籍原句，外部回答却将其包装为古籍原文。",
          evidence: `本地来源分级：${hitProjectRule ? hitProjectRule.source_label : hitAttachedDigest?.provenanceTier === "project_rule" ? "项目整理规则" : "整理释义（非原典原句）"}。`,
          correctionHint: `请将「${label}」改标为「整理释义 / 项目规则参考」，严禁称为古籍原文。`,
          chapterLabel: s.chapterLabel,
          targetSystemId: scopeSkill,
        });
        continue;
      }
    }

    if (citationUnits.length === 0) continue;

    for (const unit of citationUnits) {
      const bookTitle = unit.bookTitle;
      const primaryQuote = unit.quote;
      const matchedBook = matchCatalogBookByTitle(bookTitle, catalog);
      const dedupKey = `${s.chapterLabel || "single"}::${bookTitle}::${
        primaryQuote ? stripPunctForMatch(primaryQuote).slice(0, 28) : "__NO_QUOTE__"
      }`;
      if (seenCitations.has(dedupKey)) continue;
      seenCitations.add(dedupKey);

      // 4b. 跨体系/跨章错引检查（已知本地古籍但不属于本体系/本分章）
      if (matchedBook) {
        const bookInAllowed =
          allowedBookIds.has(matchedBook.id) ||
          allowedCats.has(matchedBook.category) ||
          sanitizedAttached.some(
            (a) => a.source && normalizeForClassicMatch(a.source).includes(normalizeForClassicMatch(bookTitle))
          );

        if (!bookInAllowed && !isOccurrenceNegated(s.text, unit.bookStart, bookTitle.length + 2)) {
          findings.push({
            id: nextId("cite_cross_book"),
            category: "citation_check",
            verdict: "contradiction",
            verdictLabel: VERDICT_LABELS.contradiction,
            severity: "high",
            title: s.chapterLabel
              ? `跨章错引古籍：在「${s.chapterLabel}」中引用《${bookTitle}》`
              : `跨体系错引古籍：在「${skillName}」中引用《${bookTitle}》`,
            exactSentence: s.text,
            suspiciousSnippet: primaryQuote
              ? `《${bookTitle}》「${primaryQuote.slice(0, 24)}」`
              : `《${bookTitle}》`,
            doubtDetail: `《${matchedBook.title}》属于「${matchedBook.category}」体系典籍，不属于当前${s.chapterLabel ? `分章（${s.chapterLabel}）` : `术数（${skillName}）`}的本门古籍范围。`,
            evidence: `本地书目归属：《${matchedBook.title}》（category=${matchedBook.category}）；当前允许书目 ID：${Array.from(allowedBookIds).join("、") || "无中文公版全本（仅本门整理释义）"}。`,
            correctionHint: `请删除在当前章节中对《${bookTitle}》的跨体系引用，仅引用本体系对应典籍或标明来源边界。`,
            chapterLabel: s.chapterLabel,
            targetSystemId: scopeSkill,
          });
          continue;
        }
      }

      // 4c. 若有引文原句，在本地已核验典籍与全本中检索
      if (primaryQuote) {
        const quoteNorm = stripPunctForMatch(primaryQuote);
        let verifiedHit: string | null = null;
        let misattributedBook: string | null = null;

        // 先查已附带的可核验原典引文
        for (const a of sanitizedAttached) {
          if (
            a.kind === "classic_quote" &&
            a.provenanceTier !== "project_rule" &&
            a.provenanceTier !== "compiled_digest"
          ) {
            const detailNorm = stripPunctForMatch(a.detail);
            if (quoteNorm.length >= 4 && detailNorm.includes(quoteNorm)) {
              verifiedHit = `${a.source || a.label}（已附带核验引文）`;
              break;
            }
          }
        }

        // 再查本地 classicsDb
        if (!verifiedHit) {
          for (const entry of classicsDb) {
            const entryNorm = stripPunctForMatch(entry.original_text);
            if (quoteNorm.length >= 4 && entryNorm.includes(quoteNorm)) {
              const entryBookNorm = normalizeForClassicMatch(entry.book);
              const citedNorm = normalizeForClassicMatch(bookTitle);
              const isSameBook =
                entryBookNorm.includes(citedNorm) ||
                citedNorm.includes(entryBookNorm) ||
                (matchedBook &&
                  (BOOK_ALIAS_MAP[matchedBook.id] || []).some((al) =>
                    entryBookNorm.includes(normalizeForClassicMatch(al))
                  ));
              if (isSameBook) {
                const prov = classifyClassicProvenance(entry);
                if (prov.provenance_tier === "compiled_reference_digest" && claimsOriginal) {
                  findings.push({
                    id: nextId("cite_digest_as_orig"),
                    category: "citation_check",
                    verdict: "provenance_conflation",
                    verdictLabel: VERDICT_LABELS.provenance_conflation,
                    severity: "high",
                    title: `原文与释义混淆：《${bookTitle}》该句属整理释义而非原典原句`,
                    exactSentence: s.text,
                    suspiciousSnippet: primaryQuote,
                    doubtDetail: `该句匹配本地整理词条「${entry.book}·${entry.chapter}」，但属于整理释义分级，不应称作古籍原文。`,
                    evidence: `本地词条 ${entry.id} 分级为 ${prov.provenance_label}。`,
                    correctionHint: "请将该引用改标为「整理释义」，不要标注为古籍原句。",
                    chapterLabel: s.chapterLabel,
                    targetSystemId: scopeSkill,
                  });
                  verifiedHit = "__CONFLATION__";
                } else {
                  verifiedHit = `《${entry.book}》· ${entry.chapter}`;
                }
              } else {
                misattributedBook = `《${entry.book}》· ${entry.chapter}`;
              }
              break;
            }
          }
        }

        // 再查本地公版全本正文
        if (!verifiedHit && matchedBook && matchedBook.completeness !== "missing" && matchedBook.chapter_count > 0) {
          const bookPayload = await getBookById(matchedBook.id);
          if (bookPayload) {
            const chTitle = searchQuoteInBook(quoteNorm, bookPayload);
            if (chTitle) {
              const provInfo = getFullBookProvenanceInfo(matchedBook);
              verifiedHit = `《${matchedBook.title}》· ${chTitle}（${provInfo.shortBadge}）`;
            }
          }
        }

        if (verifiedHit === "__CONFLATION__") {
          continue;
        }

        if (verifiedHit) {
          verifiedCitations.push({
            bookTitle,
            quote: primaryQuote,
            exactSentence: s.text,
            matchedSource: verifiedHit,
            chapterLabel: s.chapterLabel,
          });
          continue;
        }

        if (misattributedBook) {
          findings.push({
            id: nextId("cite_misattr"),
            category: "citation_check",
            verdict: "contradiction",
            verdictLabel: VERDICT_LABELS.contradiction,
            severity: "high",
            title: `引文出处张冠李戴：标称《${bookTitle}》，本地核验实出自${misattributedBook}`,
            exactSentence: s.text,
            suspiciousSnippet: `《${bookTitle}》「${primaryQuote.slice(0, 24)}」`,
            doubtDetail: `外部回答将「${primaryQuote.slice(0, 32)}」归于《${bookTitle}》，但本地核验库中该原句实际出自 ${misattributedBook}。`,
            evidence: `本地核验匹配：${misattributedBook}。`,
            correctionHint: `请更正该引文的真实书名与章节出处，或核对当前体系是否适用。`,
            chapterLabel: s.chapterLabel,
            targetSystemId: scopeSkill,
          });
          continue;
        }

        // 本地未检索到该引文：严格区分「缺卷/缺表/待校未核实」vs「超出完整本卷目矛盾」vs「查无依据（非定性伪造）」
        if (matchedBook) {
          const provInfo = getFullBookProvenanceInfo(matchedBook);
          const citedVol = parseChineseOrArabicVolume(unit.localVolumeWindow);
          const maxVol = extractMaxExpectedVolume(matchedBook.expected_volumes);

          if (
            matchedBook.completeness === "complete" &&
            citedVol !== null &&
            maxVol !== null &&
            citedVol > maxVol
          ) {
            findings.push({
              id: nextId("cite_vol_overflow"),
              category: "citation_check",
              verdict: "contradiction",
              verdictLabel: VERDICT_LABELS.contradiction,
              severity: "high",
              title: `明确矛盾：《${matchedBook.title}》不存在「卷${citedVol}」`,
              exactSentence: s.text,
              suspiciousSnippet: `《${bookTitle}》卷${citedVol}`,
              doubtDetail: `本地已核验全本《${matchedBook.title}》卷目为「${matchedBook.expected_volumes}」，回答所称「卷${citedVol}」超出全书卷数。`,
              evidence: `书目记录：《${matchedBook.title}》（${provInfo.detailLabel}，${matchedBook.expected_volumes}）。`,
              correctionHint: `请删除或核实修正《${bookTitle}》的错误卷号与引文。`,
              chapterLabel: s.chapterLabel,
              targetSystemId: scopeSkill,
            });
            continue;
          }

          if (
            matchedBook.completeness === "partial" ||
            matchedBook.completeness === "missing" ||
            matchedBook.provenance_tier === "public_domain_unverified_edition"
          ) {
            const gapNote =
              matchedBook.caveat ||
              (matchedBook.missing_tables?.length
                ? `缺排表：${matchedBook.missing_tables.join("、")}`
                : matchedBook.missing_volumes?.length
                ? `缺卷：${matchedBook.missing_volumes.join("、")}`
                : provInfo.detailLabel);
            findings.push({
              id: nextId("cite_partial"),
              category: "citation_check",
              verdict: "partial_unverified",
              verdictLabel: VERDICT_LABELS.partial_unverified,
              severity: "medium",
              title: `缺卷/待校未核实：《${matchedBook.title}》该引文暂无法自动核验`,
              exactSentence: s.text,
              suspiciousSnippet: `《${bookTitle}》「${primaryQuote.slice(0, 24)}」`,
              doubtDetail: `本地收录的《${matchedBook.title}》为「${provInfo.shortBadge}」，未在已收录正文中找到该句；因本地存在缺卷/缺表/版本待校限制，绝不据此判定为伪造，需人工对照足本原书核实。`,
              evidence: `本地书目状态：${provInfo.detailLabel}（${gapNote}）。`,
              correctionHint: `请注明《${bookTitle}》该引文的具体版本与卷章，或在核实前将其标注为「待核实」。`,
              chapterLabel: s.chapterLabel,
              targetSystemId: scopeSkill,
            });
            continue;
          }

          // 完整底本中未检索到该句：诚实标为「查无依据（非定性伪造）」
          findings.push({
            id: nextId("cite_not_found_in_book"),
            category: "citation_check",
            verdict: "unverified_not_found",
            verdictLabel: VERDICT_LABELS.unverified_not_found,
            severity: "medium",
            title: `查无依据：本地《${matchedBook.title}》底本未检索到该原句`,
            exactSentence: s.text,
            suspiciousSnippet: `《${bookTitle}》「${primaryQuote.slice(0, 24)}」`,
            doubtDetail: `在本地公版底本《${matchedBook.title}》中未检索到「${primaryQuote.slice(0, 32)}」。可能属于不同刻本异文、意译转述或无据拼凑，本地工具不直接定性为必然伪造，请核对原书底本。`,
            evidence: `已检索本地底本：《${matchedBook.title}》（${provInfo.detailLabel}，共 ${matchedBook.chapter_count} 章）及词条库，均未命中。`,
            correctionHint: `请核对《${bookTitle}》原文底本：若是转述请改为白话释义而不用引号，若无确切卷章请标注「待核实」或删去。`,
            chapterLabel: s.chapterLabel,
            targetSystemId: scopeSkill,
          });
        } else {
          // 书目本身不在本地 22 部核验库中 -> 绝不判成伪造，标为「查无依据」
          findings.push({
            id: nextId("cite_unknown_book"),
            category: "citation_check",
            verdict: "unverified_not_found",
            verdictLabel: VERDICT_LABELS.unverified_not_found,
            severity: "info",
            title: `查无依据：本地核验库未收录《${bookTitle}》`,
            exactSentence: s.text,
            suspiciousSnippet: `《${bookTitle}》`,
            doubtDetail: `本地 22 部古籍核验库未收录《${bookTitle}》，因此无法自动核验该出处真伪；未查到不等于必然伪造，请自行核对原书版本与卷章。`,
            evidence: `本地核验库共收录 ${catalog.length} 部书目，未包含《${bookTitle}》。`,
            correctionHint: `请补充《${bookTitle}》的具体作者、版本与卷章定位；若无法确认原句请改标为「待核实」。`,
            chapterLabel: s.chapterLabel,
            targetSystemId: scopeSkill,
          });
        }
      } else if (matchedBook) {
        // 仅提到书名+卷号（无引号原句）：检查卷号是否明显越界或属于缺卷/缺表书目
        const citedVol = parseChineseOrArabicVolume(unit.localVolumeWindow);
        const maxVol = extractMaxExpectedVolume(matchedBook.expected_volumes);
        const provInfo = getFullBookProvenanceInfo(matchedBook);
        if (
          matchedBook.completeness === "complete" &&
          citedVol !== null &&
          maxVol !== null &&
          citedVol > maxVol
        ) {
          findings.push({
            id: nextId("cite_vol_overflow_only"),
            category: "citation_check",
            verdict: "contradiction",
            verdictLabel: VERDICT_LABELS.contradiction,
            severity: "high",
            title: `明确矛盾：《${matchedBook.title}》不存在「卷${citedVol}」`,
            exactSentence: s.text,
            suspiciousSnippet: `《${bookTitle}》卷${citedVol}`,
            doubtDetail: `本地已核验全本《${matchedBook.title}》卷目为「${matchedBook.expected_volumes}」，所引「卷${citedVol}」超出全书卷目。`,
            evidence: `本地书目记录：${matchedBook.expected_volumes}（${provInfo.detailLabel}）。`,
            correctionHint: `请核正《${bookTitle}》的准确卷章，或删除错误出处。`,
            chapterLabel: s.chapterLabel,
            targetSystemId: scopeSkill,
          });
        } else if (
          matchedBook.completeness === "partial" &&
          matchedBook.id === "xiejibianfang" &&
          citedVol !== null &&
          citedVol >= 20 &&
          citedVol <= 31
        ) {
          findings.push({
            id: nextId("cite_xieji_tables"),
            category: "citation_check",
            verdict: "partial_unverified",
            verdictLabel: VERDICT_LABELS.partial_unverified,
            severity: "medium",
            title: `缺表未核实：《协纪辨方书》卷${citedVol}逐日排表本地未收录`,
            exactSentence: s.text,
            suspiciousSnippet: `《${bookTitle}》卷${citedVol}`,
            doubtDetail: `《协纪辨方书》本地卷目齐全但卷二十至三十一缺逐日六十甲子排表，暂无法自动核验该排表条目，不可判定为伪造。`,
            evidence: `本地书目状态：${provInfo.detailLabel}（${matchedBook.caveat || "卷二十至三十一缺逐日排表"}）。`,
            correctionHint: `请明确标注所引《协纪辨方书》卷${citedVol}逐日排表需核对足本原书。`,
            chapterLabel: s.chapterLabel,
            targetSystemId: scopeSkill,
          });
        }
      } else {
        // 仅提到未知书名（无引号）：若伴随原文声称则提示本地库未收录
        if (claimsOriginal) {
          findings.push({
            id: nextId("cite_unknown_book_only"),
            category: "citation_check",
            verdict: "unverified_not_found",
            verdictLabel: VERDICT_LABELS.unverified_not_found,
            severity: "info",
            title: `查无依据：本地核验库未收录《${bookTitle}》`,
            exactSentence: s.text,
            suspiciousSnippet: `《${bookTitle}》`,
            doubtDetail: `外部回答提及《${bookTitle}》原文，但本地核验库未收录该书，无法自动核验（不等于必然伪造）。`,
            evidence: `本地书目库未收录《${bookTitle}》。`,
            correctionHint: `请补充《${bookTitle}》具体卷章与核验出处，或标注「待核实」。`,
            chapterLabel: s.chapterLabel,
            targetSystemId: scopeSkill,
          });
        }
      }
    }
  }

  const contradictionCount = findings.filter((f) => f.verdict === "contradiction").length;
  const provenanceConflationCount = findings.filter((f) => f.verdict === "provenance_conflation").length;
  const partialUnverifiedCount = findings.filter((f) => f.verdict === "partial_unverified").length;
  const unverifiedNotFoundCount = findings.filter((f) => f.verdict === "unverified_not_found").length;
  const omissionCount = findings.filter((f) => f.verdict === "omission").length;

  const correctionPrompt = buildCorrectionFollowupPrompt({
    skillName,
    originalQuestion,
    findings,
    isCross,
  });

  return {
    checkedAt: new Date().toISOString(),
    offlineOnly: true,
    skillId,
    skillName,
    reportId,
    pastedCharCount: trimmedText.length,
    pastedInstructionNotice,
    findings,
    verifiedCitations,
    ignoredNegations,
    summary: {
      totalIssues: findings.length,
      contradictionCount,
      provenanceConflationCount,
      partialUnverifiedCount,
      unverifiedNotFoundCount,
      omissionCount,
      verifiedCitationCount: verifiedCitations.length,
    },
    correctionPrompt,
  };
}
