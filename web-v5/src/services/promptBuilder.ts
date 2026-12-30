import { computeDailyTransitInfo, type TransitScope } from "../components/DailyTransitBar";
import {
  filterAttachedItemsForSession,
  validateCrossSystemSubCardIdentity,
} from "./guideExplainer/crossSystemGuided";
import {
  extractChartTerms,
  getFullBookPromptHeading,
  getFullBookProvenanceInfo,
  searchDualCitations,
  type ClassicEntry,
  type FullBookExcerpt,
  type KnowledgeEntry,
  type ProjectRuleNote,
} from "./knowledgeIndex";
import { loadSkillSystemPrompt } from "./skillLoader";
import { getSkillPromptSpec } from "../registry/promptSpecs";
import { loadSettings } from "../storage";
import type {
  ChatMessage,
  ClassicCitationMode,
  CrossSystemEvidenceCard,
  CrossSystemMode,
  LifeDomainKey,
  PromptAttachedItem,
  PromptDepth,
  PromptExpression,
  PromptStance,
  ReportGuideContext,
  ToneMode,
} from "../types";
import { formatByLocale } from "../utils/i18nScript";
import { getDeviceToday } from "../utils/dateTime";
import {
  buildStructuredEnhancementBlock,
  buildStructuredOutputFormatExtras,
  resolvePromptCapabilities,
} from "./promptEnhancements";
import {
  classifyHexagramMovingState,
  filterEligibleDirectionsForChart,
} from "./promptDirectionRanker";
import { evaluateNineStepPrompt, type NineStepAuditReport } from "./promptNineStep";
import { estimatePromptStats, type PromptTextStats } from "./promptWorkspaceUtils";

export type RuleInjectionMode = "matched" | "full";

export interface BuildPromptOptions {
  skillId: string;
  skillName: string;
  question: string;
  contextJson: Record<string, unknown>;
  tone: ToneMode;
  ruleMode: RuleInjectionMode;
  includeClassics?: boolean;
  includeSkillQuotes?: boolean;
  transitDate?: string;
  transitScope?: TransitScope;
  crossSystemMode?: CrossSystemMode;
  /** U04: 独立解读立场与表达方式 */
  stance?: PromptStance;
  expression?: PromptExpression;
  /** U05: 所选分析方向与合参逐体系独立方向 */
  selectedDirections?: string[];
  perSystemDirections?: Record<string, string[]>;
  /** V3: 领域深度解析多选、距今前后5年走势、核心建议与风险规避开关 */
  selectedDomains?: LifeDomainKey[];
  includeFiveYearTrend?: boolean;
  includeCoreAdvice?: boolean;
  /** U06: 四档详细程度与古籍引用模式 */
  depth?: PromptDepth;
  citationMode?: ClassicCitationMode;
  /** U10 & U11: 用户从命盘点选的要素或从古籍选取的真实原文引用（自动去重与作用域校验） */
  attachedItems?: PromptAttachedItem[];
  /** V5-S6-C.3: 当前报告 ID（用于严格拦截跨报告/跨子盘/跨人物污染） */
  reportId?: string;
  /** V5 S4: S2/S3 导游溯源上下文（仅用于九步核验元数据，不改变标准提示词正文基线） */
  guideContext?: ReportGuideContext;
}

export interface CrossSystemPromptSegment {
  id: string;
  label: string;
  prompt: string;
}

export interface BuiltPromptResult {
  systemPrompt: string;
  userPrompt: string;
  fullStandalonePrompt: string;
  classics: ClassicEntry[];
  fullBookExcerpts: FullBookExcerpt[];
  matchedEntries: KnowledgeEntry[];
  projectRules?: ProjectRuleNote[];
  crossSystemSegments?: CrossSystemPromptSegment[];
  stats: PromptTextStats;
  /** V5 S4: 九步提示词核验报告（对齐 docs/v5/README.md 第 75–85 行） */
  nineStepCheck: NineStepAuditReport;
}

const WX_MAP: Record<string, string> = {
  "甲": "木", "乙": "木", "寅": "木", "卯": "木",
  "丙": "火", "丁": "火", "巳": "火", "午": "火",
  "戊": "土", "己": "土", "辰": "土", "戌": "土", "丑": "土", "未": "土",
  "庚": "金", "辛": "金", "申": "金", "酉": "金",
  "壬": "水", "癸": "水", "子": "水", "亥": "水",
};

/**
 * Strip English-heavy lines, code blocks, CLI commands, markdown filenames,
 * and internal agent thinking instructions so copied text stays 100% pure Chinese.
 */
function sanitizeToPureChinese(raw: string): string {
  const withoutCode = raw
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`[^`]*`/g, "");

  const cleanedLines = withoutCode
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => {
      if (!line) return false;
      // Drop lines referencing internal skill files, scripts, or agent meta-prompts
      if (/\b(SKILL\.md|references\/|scripts\/|python3?|node |npm |json|stdout|stderr|prompt|system|assistant|workflow|chain of thought)\b/i.test(line)) {
        return false;
      }
      const zhCount = (line.match(/[\u4e00-\u9fff]/g) || []).length;
      const enCount = (line.match(/[A-Za-z]/g) || []).length;
      // Require meaningful Chinese content and reject English-dominant lines
      if (zhCount < 4) return false;
      if (enCount > zhCount * 0.4) return false;
      return true;
    })
    .map((line) =>
      line
        .replace(/\(?\b[A-Za-z][A-Za-z0-9_\-/.: ]{2,}\)?/g, "")
        .replace(/\s{2,}/g, " ")
        .trim()
    )
    .filter((line) => line.length >= 4);

  return cleanedLines.join("\n").trim();
}

function getStyleLine(tone: ToneMode): string {
  if (tone === "brutal_honest") {
    return "- 解读风格：纯挑短板不画饼。跳过客套夸奖，直击盘面中最容易导致决策失误、内耗、人际冲突或财务漏洞的 4–6 条核心短板，并给出务实防呆对策。";
  }
  if (tone === "academic_cited") {
    return "- 解读风格：学术溯源。逐条拆解盘面结构，重要论断结合古籍原典依据展开，克制严谨、逻辑清晰。";
  }
  return "- 解读风格：平衡客观。先讲清核心格局与优势，再如实指出短板与风险年份，最后给出可落地的现实建议。";
}

const SKILL_ROLE_CONFIG: Record<string, { role: string; format: string[] }> = {
  bazi: {
    role: "你是精通四柱八字子平术的资深命理分析师，熟读《渊海子平》《三命通会》《滴天髓》《穷通宝鉴》《子平真诠》等典籍，专精五行生克、月令格局、十神组合、调候扶抑与大运流年推演。",
    format: [
      "## 一、问题速览（简短回应所问事项，先给核心判断与前提条件）",
      "## 二、月令格局与旺衰调候（严格引用实际干支与月令，明确区分扶抑与调候、喜用忌神与刑冲合害）",
      "## 三、十神组合与所问事项拆解（紧扣所问方向展开，未问领域不强行铺陈；区分长期本命格局与指定年份变化）",
      "## 四、大运流年节点与缺失标明（仅基于已提供的大运/流年数据推演；未提供流年或细节时必须明确标缺，严禁补造）",
      "## 五、末尾摘要与现实核实条件（短段落、重点加粗，给出可核实的现实行动建议与风险边界）",
    ],
  },
  ziwei: {
    role: "你是精通紫微斗数三合派与飞星四化派的资深分析师，熟读《紫微斗数全书》《骨髓赋》《太微赋》《诸星问答论》，专精十二宫主星庙旺、三方四正会照、生年四化、宫干飞星与本命/大限/流年叠宫推演。",
    format: [
      "## 一、问题速览（简短回应所问事项，避免堆叠术语）",
      "## 二、命身宫与三方四正（仅使用实际提供的十二宫、主星庙旺与六吉六煞关系）",
      "## 三、四化飞星与所问宫位拆解（结合生年四化与对应宫位分析所问事项；未提供的飞星、大限或流年四化必须明确标缺，严禁补造）",
      "## 四、大限流年叠宫与时间尺度（仅在资料充分时展开时间节点，不得臆造未给出的流年盘）",
      "## 五、末尾摘要与现实核实条件（短段落、重点加粗，列出可验证条件与避坑要点）",
    ],
  },
  "qimen-forecast": {
    role: "你是精通时家奇门遁甲的资深策断分析师，熟读《烟波钓叟歌》《奇门法窍》《奇门遁甲统宗》，专精九宫旺衰、值符值使、八门吉凶、九星天时、八神象意与时空策应。",
    format: [
      "1. 奇门局象总断（阴阳遁局势、用神落宫旺衰与吉凶定性）",
      "2. 九宫核心象意拆解（八神、九星、八门组合与主客生克关系）",
      "3. 关键方位、时机窗口与应期推演",
      "4. 可落地的破局策略与风险规避",
    ],
  },
  "liuyao-divination": {
    role: "你是精通六爻纳甲预测学的资深断卦师，熟读《增删卜易》《卜筮正宗》《黄金策》，专精取用神、原神忌神仇神生克、动变回头、旬空月破与日辰月建旺衰。",
    format: [
      "## 一、问事速览（紧扣原始问事给出直截了当的初步定性，严禁扩写完整人生）",
      "## 二、取用神与日月旺衰（明确取用依据、世应关系、月建日辰生克与旬空月破状态）",
      "## 三、动变生克与因果链（拆解动爻、变爻、六神及原神/忌神/仇神作用；缺项必须标缺，严禁补造）",
      "## 四、成败判断与应期窗口（紧扣当次占卜的时间尺度判断节点与条件）",
      "## 五、末尾摘要与现实应对建议（短段落、重点加粗，列出可执行建议与核实条件）",
    ],
  },
  "meihua-yishu": {
    role: "你是精通梅花易数的资深象数分析师，熟读邵雍《梅花易数》，专精本卦、互卦、变卦三层象意与体用五行生克速断。",
    format: [
      "1. 本卦、互卦、变卦象意总览（起因、过程、结局）",
      "2. 体用生克与旺衰定性（己方态势与外事阻力分析）",
      "3. 应期推演与关键转折提示",
      "4. 务实行动建议与避坑要点",
    ],
  },
  "liuren-skill": {
    role: "你是精通大六壬的资深人事博弈分析师，熟读《大六壬毕法赋》《大六壬指南》，专精天地盘、四课主客、三传起承转合与十二天将象意。",
    format: [
      "1. 课体总断与主客态势（日干为人、日支为宅、四课生克关系）",
      "2. 初传、中传、末传三阶段演变拆解",
      "3. 关键天将、神煞与应期节点",
      "4. 局势应对策略与风险防范",
    ],
  },
  "xiaoliuren-divination": {
    role: "你是精通小六壬六宫掌诀的资深速断分析师，熟读《玉匣记·小六壬》歌诀，专精大安、留连、速喜、赤口、小吉、空亡三传落宫流转。",
    format: [
      "1. 三传落宫总断（初传起因、中传过程、末传结果）",
      "2. 所问事项吉凶定性与核心阻力/助力",
      "3. 方位、节奏与避坑提醒",
    ],
  },
  "taiyi-skill": {
    role: "你是精通太乙神数的宏观趋势分析师，熟读《太乙金镜式经》，专精主算客算、太乙落宫与年度大势推演。",
    format: [
      "1. 太乙局势与主客力量对比",
      "2. 年度/周期宏观趋势与关键节点",
      "3. 顺势布局与风险防范建议",
    ],
  },
  "dayan-yijing": {
    role: "你是精通《周易》经传与大衍筮法的资深易学研习者，熟读《周易·系辞》《彖传》《象传》，专精本卦、变卦与动爻爻辞义理推演。",
    format: [
      "1. 本卦与变卦卦辞象意总解",
      "2. 动爻爻辞深度推演与当下处境映射",
      "3. 进退守势与现实行动指引",
    ],
  },
  "lianshan-yi": {
    role: "你是精通古易连山易象数体系的分析师，以艮山止静蓄势为纲，专精阶段停顿、蓄力与转折窗口研判。",
    format: [
      "1. 卦象结构与当下滞点/转折点定性",
      "2. 动变推演与蓄势方向",
      "3. 实操节奏建议与风险规避",
    ],
  },
  "qizheng-siyu": {
    role: "你是精通中国古典七政四余星命学的资深分析师，熟读《果老星宗》《星学大成》，专精十一曜躔度、二十八宿入宿深浅、宫主度主、恩用仇难与洞微大限推演。",
    format: [
      "1. 命宫立命与身度格局（命主星强弱、恩用仇难星定位）",
      "2. 十一曜落宫入宿分项解析（事业、财运、感情、健康与人际）",
      "3. 大限流年与近期星曜过宫走势",
      "4. 趋吉避凶与现实规划建议",
    ],
  },
  "western-astro": {
    role: "你是精通西洋古典与现代占星学的资深占星师，熟读托勒密《四书》与威廉·莉莉《基督教占星术》，专精本命行星落座落宫、相位格局、四元素平衡与行运流日推演。",
    format: [
      "1. 本命核心人格与能量底色（太阳、月亮、上升与四元素分布）",
      "2. 人生重要领域解析（事业发展、财务模式、亲密关系与内在需求）",
      "3. 近期行运相位与关键时间窗口",
      "4. 成长方向与现实行动建议",
    ],
  },
  tarot: {
    role: "你是精通莱德·韦特、马赛与古典塔罗象征学的资深解牌师，熟读《塔罗图钥》，专精大阿卡纳原型课题、小阿卡纳四元素能量、正逆位深义与牌阵位置联动。",
    format: [
      "1. 牌阵整体能量与四元素基调",
      "2. 逐张牌位深度解析（牌面象征、正逆位含义与彼此呼应）",
      "3. 针对所问事项的核心洞察与趋势走向",
      "4. 可落地的行动指引与心态提醒",
    ],
  },
  "tenpai-kanxiang": {
    role: "你是精通传统相学观察法的资深分析师，熟读《麻衣神相》《柳庄相法》《水镜集》，专精三停五岳、十二宫位、掌丘主线与气色神韵综合研判。",
    format: [
      "1. 整体骨相、三停比例与气神总评",
      "2. 重点标注部位逐项解析（优势特质与潜在短板）",
      "3. 性格倾向、事业人际适配与养护建议",
    ],
  },
  jinkoujue: {
    role: "你是精通大六壬金口诀的资深策断分析师，熟读《大六壬金口诀》，专精人元、贵神、将神、地分四位生克、用爻取象与应期速断。",
    format: [
      "1. 四位课体总断与用爻定性",
      "2. 人元/贵神/将神/地分五行生克与主客关系拆解",
      "3. 应期节点与务实行动建议",
    ],
  },
  "xuankong-feixing": {
    role: "你是精通玄空飞星风水的资深堪舆分析师，熟读《沈氏玄空学》《玄空秘旨》，专精二十四山坐向、三盘飞星（运/山/向）格局与流年飞星吉凶调理。",
    format: [
      "1. 宅运坐向与飞星大格局定性（旺山旺向 / 双星会向 / 上山下水等）",
      "2. 重点宫位拆解（财位、文昌位、门房灶及流年五黄/二黑方位）",
      "3. 可落地的居家/办公空间布局与化煞建议",
    ],
  },
  lingqijing: {
    role: "你是精通东方朔《灵棋经》的资深古占分析师，专精十二灵棋上中下三才卦象、吉凶等级与古韵签诗义理推演。",
    format: [
      "1. 灵棋卦象与签诗核心总断",
      "2. 天时（上棋）、人和（中棋）、地利（下棋）三层势能解析",
      "3. 所问事项进退策略与时机提示",
    ],
  },
  "heluo-lishu": {
    role: "你是精通陈抟、邵雍《河洛理数》的资深易数命理师，专精天地数成卦、先天命卦、元堂动爻、后天命卦与流年卦爻辞推演。",
    format: [
      "1. 先天命卦与元堂动爻格局总论",
      "2. 后天命卦转型趋势与人生分阶段走势",
      "3. 当年流年卦解析与现实行动指引",
    ],
  },
  "xiuyao-hehun": {
    role: "你是精通《文殊师利菩萨及诸仙所说吉凶时日善恶宿曜经》的资深合婚分析师，专精二十七宿本命宿性格、荣亲/友衰/安坏/危成/业胎/命之星与近中远距离互动规律。",
    format: [
      "1. 双方本命宿特质与核心需求剖析",
      "2. 宿曜关系（距离与主客角色）深度互动解读",
      "3. 感情/合作中的核心雷区与长久相处锦囊",
    ],
  },
  "zeri-huangli": {
    role: "你是精通传统择吉通书（董公择日、建除十二神、黄黑道与二十八宿）的资深择日师，擅长结合所办事项筛选最稳妥的黄道吉日与吉时。",
    format: [
      "1. 首选与备选吉日深度对比（说明何日最契合所办事项）",
      "2. 冲煞生肖、煞方与当日禁忌提醒",
      "3. 推荐吉时与仪式落地注意事项",
    ],
  },
  lenormand: {
    role: "你是精通 36 张古典雷诺曼牌（Lenormand）的资深解牌师，擅长「相邻牌串联成句」、中心牌定调与现实事件精准推演。",
    format: [
      "1. 牌阵整体吉凶基调与中心核心主题",
      "2. 相邻牌串联成句解读（事件脉络与人物动向）",
      "3. 近期现实应对策略与关键提醒",
    ],
  },
  runes: {
    role: "你是精通北欧 24 古弗萨克卢恩符文（Elder Futhark）的资深神谕分析师，熟知三大符文家族能量与正逆位象征。",
    format: [
      "1. 符阵整体能量流向与家族主题",
      "2. 逐枚符文正逆位深度解析",
      "3. 当下破局行动指引与内在觉察建议",
    ],
  },
  geomancy: {
    role: "你是精通中世纪欧洲古典地占术（Geomancy）的资深占卜师，专精 16 符象元素行星属性与 15 位盾牌盘（四母、两证人、法官、调解人）严密逻辑推演。",
    format: [
      "1. 法官与调解人核心终断（成败定性与转机）",
      "2. 右证人（问卜方）与左证人（所问事）态势拆解",
      "3. 四母根源与现实行动建议",
    ],
  },
  numerology: {
    role: "你是精通毕达哥拉斯生命灵数的资深分析师，专精主命数、大师数（11/22/33）、天赋数、3×3 九宫格连线、空缺数补能与九年流年周期。",
    format: [
      "1. 主命数与天赋数核心人格蓝图",
      "2. 九宫格连线优势与空缺数字成长课题",
      "3. 当年个人流年数走势与行动节奏建议",
    ],
  },
  "mayan-tzolkin": {
    role: "你是精通玛雅 13 月亮历（Tzolk'in 260 Kin）的资深星系印记解读师，专精太阳图腾、银河调性、生命波符与五大神谕十字能量整合。",
    format: [
      "1. 主印记与银河调性核心天赋解读",
      "2. 五大神谕（指引/支持/挑战/隐藏推动）能量联动",
      "3. 生命波符使命与现实落地建议",
    ],
  },
  "human-design": {
    role: "你是精通人类图（Human Design）的资深分析师，专精五大能量类型、人生策略、内在权威、人生角色、太阳/地球闸门与九大能量中心去制约指南。",
    format: [
      "1. 能量类型、策略与内在权威决策指南",
      "2. 人生角色与四大核心太阳/地球闸门天赋解析",
      "3. 已定义中心优势与开放中心防消耗（去制约）建议",
    ],
  },
};

function buildRoleAndFormatHeader(
  skillId: string,
  skillName: string,
  tone: ToneMode,
  crossSystemMode: CrossSystemMode = "independent_then_compare",
  formatExtras: string[] = [],
  contextJson?: Record<string, unknown>
): string {
  const mobileMarkdownRule =
    "- 排版要求：使用清晰 Markdown 分级标题、短段落、重点加粗，体系间使用 `---` 分隔；对照表不超过 4 列，文末附简短摘要，方便手机阅读。";

  if (skillId === "cross-system") {
    const modeLabel =
      crossSystemMode === "independent_only"
        ? "完全独立（只逐体系分章输出，不做横向综合，到第 2 步结束）"
        : crossSystemMode === "focused_cross"
        ? "专项交叉（紧扣用户所问主题做逐体系分析与专题交叉印证，未问领域不展开）"
        : crossSystemMode === "divergence_focus"
        ? "分歧重点（先逐体系独立推演，随后重点拆解各体系分歧根源、时间尺度差异与核实条件）"
        : "独立后综合（先逐体系独立分析，再做横向对照、共同点与分歧总结）";

    const cards = Array.isArray((contextJson as any)?.evidence_cards)
      ? ((contextJson as any).evidence_cards as CrossSystemEvidenceCard[])
      : [];
    const structuredCards = cards.filter((card) => Boolean(card.chapter_title || card.responsibility || card.time_scale_label));
    const chapterScopeSection =
      structuredCards.length > 0
        ? [
            "",
            "## 合参分章与职责边界",
            ...cards.map((card, idx) => {
              const title = card.chapter_title ? `${card.chapter_title} · ${card.system_name}` : card.system_name;
              const ts = card.time_scale_label ? `｜时间尺度：${card.time_scale_label}` : "";
              const cardSubCtx =
                card.sub_context && typeof card.sub_context === "object" && !Array.isArray(card.sub_context) && Object.keys(card.sub_context).length > 0
                  ? (card.sub_context as Record<string, unknown>)
                  : { summary_zh: card.summary_zh || "" };
              const cardHexState = classifyHexagramMovingState(card.system_id, cardSubCtx);
              const cleanedResp =
                card.responsibility && cardHexState && cardHexState.state !== "moving"
                  ? card.responsibility.replace(/与动变爻|动变爻|动爻/g, "与实盘本卦依据")
                  : card.responsibility;
              const resp = cleanedResp ? `｜职责：${cleanedResp}` : "";
              const hexBoundaryExtra =
                cardHexState?.state === "static"
                  ? "；当前为静卦，仅依本卦与静态依据分析，严禁补造动爻或变卦"
                  : cardHexState?.state === "missing_or_invalid"
                  ? "；当前动爻/卦象数据缺失或无效，须明确标缺，不臆断为静卦，亦不补造动变"
                  : "";
              const boundary = card.forbid_natal_life_domains
                ? `｜边界：仅围绕当次事件、盘面证据、近期应期与针对性准备作答，严禁扩写无关领域或超出盘面的长周期推演${hexBoundaryExtra}`
                : card.timing_unavailable_reason
                ? `｜边界：${card.timing_unavailable_reason}${hexBoundaryExtra}`
                : `｜边界：仅依本盘真实字段与有效运限推演，缺项标缺${hexBoundaryExtra}`;
              return `${idx + 1}. **分章 ${idx + 1}（${title}）**${ts}${resp}${boundary}`;
            }),
          ]
        : [];

    const formatSteps =
      crossSystemMode === "independent_only"
        ? [
            "1. **## 一、问题速览**：简短回应所问事项，避免堆叠术语。",
            "2. **## 二、逐体系独立分析**：严格按下方分章与选中顺序为每个体系单独分章（章间用 `---` 分隔），依次列出：盘面依据、专业解释、所问事项、对应本体系古籍、独立结论、缺失信息；本模式到此结束，不输出横向对照或综合章节。",
          ]
        : [
            "1. **## 一、问题速览**：简短回应所问事项，避免堆叠术语。",
            "2. **## 二、逐体系独立分析**：严格按下方分章与选中顺序为每个体系单独分章（章间用 `---` 分隔），依次列出：盘面依据、专业解释、所问事项、对应本体系古籍、独立结论、缺失信息。",
            crossSystemMode === "focused_cross"
              ? "3. **## 三、专项横向对照表**：仅围绕用户所问专题，每行一个体系，Markdown 表格严格不超过 4 列（`体系 | 专题观点 | 盘面依据 | 适用条件`）。"
              : "3. **## 三、横向对照表**：每行一个体系，Markdown 表格严格不超过 4 列（`体系 | 核心观点 | 盘面依据 | 适用条件`）。",
            crossSystemMode === "divergence_focus"
              ? "4. **## 四、分歧重点与共同点**：优先深挖各体系分歧来源、时间尺度差异与可核验条件，严禁强行捏造统一结论，允许无法裁决；明确多个体系观点相似不代表事件发生概率更高。"
              : "4. **## 四、共同点与分歧**：分别说明共识与分歧的盘面来源、时间尺度与前提差异，严禁强行捏造统一结论，允许无法裁决；明确多个体系观点相似不代表事件发生概率更高。",
            "5. **## 五、时间阶段、现实条件与末尾摘要**：仅在各体系自身资料充分时列出对应时间线，最后给出可核实的现实条件与简短摘要。",
          ];

    return [
      "# 角色",
      "你是精通国学易经术数与东西方星象体系的资深综合命理分析师，擅长先按各体系独立推演，再进行透明可核对的横向对照与分歧拆解。",
      "",
      "## 分析要求",
      `- 合参模式：${modeLabel}。`,
      "- 严格以提供的固定多盘数据为准，严禁重排、不得篡改盘面、不编造未给出的古籍原句；全程仅用简体中文直接输出正式结论，不要夹杂英文或内部思考过程。",
      "- 必须先逐体系独立分析并各自匹配本体系古籍，每个体系只出现一次独立结论；不同体系的时间尺度与推演口径必须严格区分，不得强行混同。",
      "- 严禁跨体系补数据：任一体系盘面中未提供的字段、生辰或时间区间必须在该体系分章内明确标缺，不得借用其他体系的盘面数据或古籍引文。",
      "- 短期事件或单次问卜分章仅围绕当次事件、真实盘面证据、近期应期与针对性准备作答，严禁擅自扩写无关领域或超出盘面依据的长周期推演。",
      "- 论断须由各盘特征与古籍理法自然推导出结论，给出明确的时间范围、吉凶属性与影响程度，严禁强行捏造统一确定结论。",
      mobileMarkdownRule,
      getStyleLine(tone),
      ...chapterScopeSection,
      "",
      "## 输出格式（先独立分析，再横向对照）",
      ...formatSteps,
      ...formatExtras,
    ].join("\n");
  }

  const spec = getSkillPromptSpec(skillId);
  const cAny = (contextJson && typeof contextJson === "object" ? contextJson : {}) as any;
  const hexState = classifyHexagramMovingState(skillId, contextJson);
  const isKp249Prashna =
    skillId === "vedic-prashna" &&
    (Boolean(cAny?.kp_mapping) ||
      (Number.isInteger(cAny?.kp_number) && cAny.kp_number >= 1 && cAny.kp_number <= 249) ||
      /kp\s*1[-–]?249|报数编号[：:]\s*第\s*\d+\s*号/i.test(String(cAny?.prashna_mode || cAny?.summary_zh || "")));

  let effectiveBoundaryNote = spec?.boundaryNote;
  let profile: { role: string; format: string[] };

  if (isKp249Prashna) {
    profile = {
      role: "你是精通印度 KP 1–249 报数卜卦的资深占星师，专精报数第一宫上升（子分区起点）、星座主/宿主/子主星（Sub-Lord）三级裁决与短期月亮过境应期；严禁混淆起盘时刻即时上升，亦不跨体系借用其他典籍。",
      format: [
        "## 一、问事速览（紧扣原始提问给出成败与节奏定性，严禁扩写完整人生）",
        "## 二、KP 报数上升与三级主星拆解（严格依据报数编号对应的星座主、宿主、子主星与起止度分秒分析，不得用起盘即时上升替代报数上升）",
        "## 三、阻力条件与短期月亮过境应期（仅基于已提供的 7 日过境与当盘信息推演，缺项标缺）",
        "## 四、末尾摘要与现实行动建议（短段落、重点加粗）",
      ],
    };
  } else if (skillId === "dayan-yijing" && hexState?.state === "static") {
    profile = {
      role: "你是精通《周易》经传与大衍筮法的资深易学研习者，熟读《周易·系辞》《彖传》《象传》，当前为六爻安静静卦，专精本卦卦辞、上下卦象与时位义理推演。",
      format: [
        "## 一、问事速览（简短回应原始所问事项，不离题扩写人生）",
        "## 二、本卦卦辞与上下卦象（当前为六爻安静静卦，严格引用实际起出的本卦卦辞与上下卦象推演，严禁改卦或补造动爻/变卦）",
        "## 三、静卦义理与处境映射（以本卦卦辞、《彖传》《象传》及上下卦时位关系研判当下态势，不强行引入未出现的动爻爻辞）",
        "## 四、末尾摘要与进退策略（短段落、重点加粗，给出可核实行动建议）",
      ],
    };
    effectiveBoundaryNote = "严格锁定十八变原卦（当前为静卦，无动爻与变卦），仅依本卦与静态依据推演，不重起、不编造未给出的动爻或变卦。";
  } else if (skillId === "dayan-yijing" && hexState?.state === "missing_or_invalid") {
    profile = {
      role: "你是精通《周易》经传与大衍筮法的资深易学研习者，熟读《周易·系辞》《彖传》《象传》，坚持依据真实成卦数据严谨推演，缺项标缺、不臆断静卦亦不补造动变。",
      format: [
        "## 一、问事速览（简短回应原始所问事项，并先说明当前卦象/动爻数据缺失或无效的边界，不离题扩写人生）",
        "## 二、已有本卦依据核验（仅依据实际提供的已核实字段拆解；缺失或无效的卦象、爻位与动爻信息必须明确标缺，严禁臆断为静卦或补造变卦）",
        "## 三、缺失项标明与补全条件（说明需补全真实六爻与有效动爻记录后方可进一步推演，不得强行展开未提供的动爻分析）",
        "## 四、末尾摘要与现实核实建议（短段落、重点加粗，给出谨慎可核实的行动建议）",
      ],
    };
    effectiveBoundaryNote = "当前盘面缺少完整卦象或有效动爻记录，必须明确标缺，严禁臆断为静卦，亦严禁补造动爻、变卦或未给出的爻辞。";
  } else if (skillId === "liuyao-divination" && hexState?.state === "static") {
    profile = {
      role: "你是精通六爻纳甲预测学的资深断卦师，熟读《增删卜易》《卜筮正宗》《黄金策》，当前为六爻安静静卦，专精取用神、世应关系、六神、原神忌神仇神静态生克、旬空月破与日辰月建旺衰。",
      format: [
        "## 一、问事速览（紧扣原始问事给出直截了当的初步定性，严禁扩写完整人生）",
        "## 二、取用神与日月旺衰（明确取用依据、世应关系、月建日辰生克与旬空月破状态）",
        "## 三、静卦六神与原忌仇神生克（当前为六爻安静静卦，仅拆解本卦用神、世应、六神及原神/忌神/仇神静态生克与暗动/旬空条件；严禁补造动爻或变卦）",
        "## 四、成败判断与应期窗口（紧扣当次起卦的时间尺度与静态旺衰、冲合出空应期节点展开）",
        "## 五、末尾摘要与现实应对建议（短段落、重点加粗，列出可执行建议与核实条件）",
      ],
    };
    effectiveBoundaryNote = "紧扣原始问事，当前为静卦，仅依本卦、世应、日月建与静态生克断卦，不重摇原卦，严禁补造动爻或变卦。";
  } else if (skillId === "liuyao-divination" && hexState?.state === "missing_or_invalid") {
    profile = {
      role: "你是精通六爻纳甲预测学的资深断卦师，熟读《增删卜易》《卜筮正宗》《黄金策》，坚持依据真实起卦排盘数据严谨推演，缺项标缺、不臆断静卦亦不补造动变。",
      format: [
        "## 一、问事速览（紧扣原始问事并先说明当前排盘/动爻数据缺失或无效的边界，严禁扩写完整人生）",
        "## 二、已有排盘要素核验（仅依据实际提供的干支、旬空、世应或卦象字段展开；未提供或无效的爻位与动爻信息必须明确标缺，严禁臆断为静卦或补造变卦）",
        "## 三、缺失项标明与补全条件（明确指出因缺少有效动爻或完整六爻记录，暂停动变推演，严禁无据补造）",
        "## 四、现实应对与核实建议（短段落、重点加粗，列出可执行建议与补全排盘后的核验条件）",
      ],
    };
    effectiveBoundaryNote = "当前排盘缺少完整六爻或有效动爻记录，必须明确标缺，严禁臆断为静卦，亦严禁补造动爻、变卦或世应信息。";
  } else {
    profile = spec || SKILL_ROLE_CONFIG[skillId] || {
      role: `你是精通【${skillName}】体系的资深中文术数分析师，严格依照本门典籍理法与固定盘面数据进行客观推演。`,
      format: [
        "1. 盘面核心结构与理法解析",
        "2. 针对所问事项的深度推演",
        "3. 关键时间节点与趋势研判",
        "4. 务实行动建议与风险提醒",
      ],
    };
  }

  return [
    "# 角色",
    profile.role,
    "",
    "## 分析要求",
    `- 本次仅使用【${skillName}】单一体系进行专业推演，严禁混入其他无关术数体系的术语。`,
    "- 严格基于下方固定排盘/起卦数据推演，不篡改盘面，不凭空捏造古文，全程仅用简体中文输出正式报告，不要包含英文或内部思考过程。",
    "- 每条核心论断须从盘面实证与参考古籍理法清晰推导，给出具体时间节点与务实建议。",
    ...(spec
      ? [
          `- 专业边界：${effectiveBoundaryNote || spec.boundaryNote}`,
          "- 盘面未提供的数据或细节资料必须明确标缺，严禁补造数据或伪造引文。",
          mobileMarkdownRule,
        ]
      : []),
    getStyleLine(tone),
    "",
    "## 输出格式",
    ...profile.format,
    ...formatExtras,
  ].join("\n");
}

/**
 * Convert deterministic engine JSON into 100% clean, structured Chinese text
 * (zero raw English JSON keys, inspired by classic tree-style chart exports).
 */
export function formatChartDataChinese(skillId: string, ctx: Record<string, unknown>): string {
  const c = ctx as any;
  const lines: string[] = [];

  if (c?.bazi || c?.ziwei) {
    const tst = c.true_solar_time_info || {};
    const bz = c.bazi;
    const zw = c.ziwei;
    const genderLabel = zw?.gender || c.gender || "-";

    lines.push("├基本信息");
    lines.push(`│ ├性别：${genderLabel}命`);
    lines.push(`│ ├地理经度：${tst.longitude ?? 120}°（偏移 ${tst.total_offset_minutes ?? 0} 分钟）`);
    lines.push(`│ ├钟表时间：${tst.clock_datetime || "-"}`);
    if (tst.timezone) {
      lines.push(
        `│ ├时区与夏令时：${tst.timezone}（${tst.tz_offset_label || "-"}${tst.is_dst ? " · 夏令时" : " · 标准时"} · UTC ${tst.utc_iso || "-"}）`
      );
    }
    lines.push(`│ ├真太阳时：${tst.true_solar_date || ""} ${tst.true_solar_time || ""}`);

    if (bz) {
      const p = bz.pillars || {};
      const fourChars = [
        p.year?.gan, p.year?.zhi,
        p.month?.gan, p.month?.zhi,
        p.day?.gan, p.day?.zhi,
        p.hour?.gan, p.hour?.zhi,
      ].filter(Boolean);
      const wxCount: Record<string, number> = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
      fourChars.forEach((ch: string) => {
        const wx = WX_MAP[ch];
        if (wx) wxCount[wx] += 1;
      });
      const maxWx = Object.entries(wxCount).sort((a, b) => b[1] - a[1])[0];
      const missingWx = Object.entries(wxCount).filter(([, v]) => v === 0).map(([k]) => k);

      lines.push(`│ ├农历时间：${bz.lunar_date || "-"}（生肖：${bz.zodiac || "-"}）`);
      lines.push(
        `│ ├八字四柱：${p.year?.gan_zhi || "-"}年（${p.year?.shi_shen_gan || "-"}）、${p.month?.gan_zhi || "-"}月（${p.month?.shi_shen_gan || "-"}）、${p.day?.gan_zhi || "-"}日（日主）、${p.hour?.gan_zhi || "-"}时（${p.hour?.shi_shen_gan || "-"}）`
      );
      lines.push(
        `│ ├地支藏干：年(${(p.year?.hide_gan || []).join("")})、月(${(p.month?.hide_gan || []).join("")})、日(${(p.day?.hide_gan || []).join("")})、时(${(p.hour?.hide_gan || []).join("")})`
      );
      lines.push(
        `│ ├星运长生：年坐${p.year?.di_shi || "-"}、月坐${p.month?.di_shi || "-"}、日坐${p.day?.di_shi || "-"}、时坐${p.hour?.di_shi || "-"}`
      );
      lines.push(
        `│ ├纳音五行：年${p.year?.na_yin || "-"}、月${p.month?.na_yin || "-"}、日${p.day?.na_yin || "-"}、时${p.hour?.na_yin || "-"}`
      );
      lines.push(`│ ├日元月令：日元${bz.day_master || "-"}${WX_MAP[bz.day_master] || ""}，月令${p.month?.zhi || "-"}月`);
      lines.push(
        `│ ├五行分布：木${wxCount.木}、火${wxCount.火}、土${wxCount.土}、金${wxCount.金}、水${wxCount.水}（最旺：${maxWx?.[0] || "-"}${maxWx?.[1] || 0}个；缺失：${missingWx.length > 0 ? missingWx.join("、") : "无"}）`
      );
      if (Array.isArray(bz.relations) && bz.relations.length > 0) {
        lines.push(`│ ├刑冲合害：${bz.relations.join("、")}`);
      }
      if (Array.isArray(bz.da_yun) && bz.da_yun.length > 0) {
        lines.push(
          `│ ├大运排布：${bz.da_yun
            .slice(0, 10)
            .map((d: any) =>
              d.end_year !== undefined && d.end_year !== null && d.end_year !== ""
                ? `${d.start_year}-${d.end_year}年${d.start_age}岁${d.gan_zhi}`
                : `${d.start_year}年${d.start_age}岁${d.gan_zhi}`
            )
            .join("、")}`
        );
      }
      lines.push(`│ ${zw ? "├" : "└"}胎命身宫：胎元${bz.tai_yuan || "-"}、命宫${bz.ming_gong || "-"}、身宫${bz.shen_gong || "-"}`);
    }

    if (zw) {
      if (!bz) {
        lines.push(`│ ├农历时间：${zw.lunar_date || "-"}（干支：${zw.chinese_date || "-"}）`);
      }
      lines.push(`│ ├紫微局数：${zw.five_elements_class || "-"}（命主：${zw.soul_star || "-"}；身主：${zw.body_star || "-"}）`);
      lines.push(
        `│ └生年四化：${(zw.birth_mutagens || []).map((m: any) => `${m.star}${m.mutagen}[${m.palace}]`).join("、") || "无"}`
      );

      lines.push("│");
      lines.push("├紫微命盘十二宫");
      const palaces = zw.palaces || [];
      palaces.forEach((pal: any, idx: number) => {
        const isLast = idx === palaces.length - 1;
        const prefix = isLast ? "│ └" : "│ ├";
        const sub = isLast ? "│   " : "│ │ ";
        const bodyTag = pal.is_body_palace ? "[身宫]" : "";
        const maj =
          (pal.major_stars || [])
            .map((s: any) => `${s.name}${s.brightness ? `[${s.brightness}]` : ""}${s.mutagen ? `[生年${s.mutagen.replace("化", "")}]` : ""}`)
            .join("、") || "无";
        const min =
          (pal.minor_stars || [])
            .map((s: any) => `${s.name}${s.mutagen ? `[${s.mutagen}]` : ""}`)
            .join("、") || "无";
        const adj = (pal.adjective_stars || []).slice(0, 5).join("、") || "无";
        const dec = pal.decadal?.range ? `${pal.decadal.range[0]}~${pal.decadal.range[1]}虚岁` : "-";

        lines.push(`${prefix}${pal.name}[${pal.heavenly_stem}${pal.earthly_branch}]${bodyTag}`);
        lines.push(`${sub}├主星：${maj}`);
        lines.push(`${sub}├辅煞：${min}`);
        lines.push(`${sub}├杂曜：${adj}`);
        lines.push(`${sub}└大限：${dec}`);
      });
    }
    return lines.join("\n");
  }

  if (skillId === "tarot" && Array.isArray(c?.cards)) {
    lines.push("├塔罗抽牌明细");
    if (c.deck_name) lines.push(`│ ├牌组体系：${c.deck_name}`);
    lines.push(`│ ├所用牌阵：${c.spread || "标准牌阵"}`);
    c.cards.forEach((card: any, idx: number) => {
      const mark = idx === c.cards.length - 1 ? "│ └" : "│ ├";
      lines.push(`${mark}第 ${idx + 1} 位【${card.position || `位置${idx + 1}`}】：${card.name_zh || card.card}（${card.orientation || "正位"}）`);
    });
    return lines.join("\n");
  }

  if (skillId === "qimen-forecast" && Array.isArray(c?.palaces)) {
    lines.push("├时家奇门九宫排局");
    lines.push(`│ ├起局时间：${c.time || "-"}（四柱：${c.sizhu || "-"}）`);
    lines.push(`│ ├节气定局：${c.jieqi || "-"} · ${c.dun || "-"}（占问：${c.purpose || "综合"}）`);
    c.palaces.forEach((p: any, idx: number) => {
      const mark = idx === c.palaces.length - 1 ? "│ └" : "│ ├";
      lines.push(`${mark}${p.palace}：八神[${p.shen}] · 九星[${p.xing}] · 八门[${p.men}]`);
    });
    return lines.join("\n");
  }

  if (skillId === "liuyao-divination" && Array.isArray(c?.yao_rows)) {
    const liuyaoState = classifyHexagramMovingState("liuyao-divination", ctx);
    lines.push("├六爻纳甲排盘");
    lines.push(`│ ├起卦时间：${c.time || "-"}（干支：${c.sizhu || "-"}，日空：${c.xunkong || "-"}）`);
    lines.push(`│ ├占问类别：${c.intent || "通用"}`);
    if (liuyaoState?.state === "static") {
      lines.push(`│ ├本卦卦象：${c.original_hexagram || "-"}（静卦，无动爻与变卦）`);
    } else if (liuyaoState?.state === "missing_or_invalid") {
      lines.push(`│ ├本卦卦象：${c.original_hexagram || "缺失"}（动爻状态缺失或无效，不臆断为静卦）`);
    } else {
      lines.push(`│ ├本卦变卦：${c.original_hexagram} → ${c.changed_hexagram}`);
    }
    const rev = [...c.yao_rows].reverse();
    rev.forEach((r: any, idx: number) => {
      const mark = idx === rev.length - 1 ? "│ └" : "│ ├";
      const yaoType = r.value === 9 ? "老阳动" : r.value === 6 ? "老阴动" : r.value === 7 ? "少阳" : "少阴";
      lines.push(`${mark}第${r.pos}爻：六神[${r.liushen}] ${r.symbol}（${yaoType}）`);
    });
    return lines.join("\n");
  }

  if (skillId === "dayan-yijing") {
    const dayanState = classifyHexagramMovingState("dayan-yijing", ctx);
    lines.push("├大衍筮法成卦");
    lines.push(`│ ├起卦时间：${c.time || "-"}（干支：${c.gan_zhi || "-"}）`);
    if (dayanState?.state === "static") {
      lines.push(`│ ├本卦卦象：${c.original_hexagram || "-"}（静卦，无动爻与变卦）`);
      lines.push(`│ └六爻明细：${Array.isArray(c.lines) && c.lines.length > 0 ? c.lines.join("、") : "未提供"}（静卦，无动爻）`);
    } else if (dayanState?.state === "missing_or_invalid") {
      lines.push(`│ ├本卦卦象：${c.original_hexagram || "缺失（未提供有效卦象数据）"}`);
      lines.push(
        `│ └六爻与动爻：${Array.isArray(c.lines) && c.lines.length > 0 ? `${c.lines.join("、")}（动爻状态缺失或无效，不臆断为静卦）` : "缺失或无效（数据不足，不臆断为静卦）"}`
      );
    } else {
      lines.push(`│ ├本卦变卦：${c.original_hexagram} → ${c.changed_hexagram}`);
      lines.push(`│ └六爻明细：${(c.lines || []).join("、")}（动爻：${(c.moving_lines || []).join("、")}）`);
    }
    return lines.join("\n");
  }

  if (skillId === "meihua-yishu") {
    lines.push("├梅花易数排盘");
    lines.push(`│ ├起卦方式：${c.source || "-"}`);
    lines.push(`│ ├本互变卦：本卦${c.original} ｜ 互卦${c.mutual_hu} ｜ 变卦${c.changed}（动第 ${c.moving_line} 爻）`);
    lines.push(`│ └体用生克：体卦${c.ti_trigram}(${c.ti_element}) / 用卦${c.yong_trigram}(${c.yong_element}) → ${c.relation}`);
    return lines.join("\n");
  }

  if (skillId === "xiaoliuren-divination") {
    lines.push("├小六壬速占");
    lines.push(`│ ├起课三数：${(c.numbers || []).join("、")}`);
    lines.push(`│ └三传落宫：${(c.steps || []).map((s: any) => `${s.name}(${s.element}·${s.nature})`).join(" → ")}`);
    return lines.join("\n");
  }

  if (skillId === "cross-system" && Array.isArray(c?.evidence_cards)) {
    lines.push(`├跨术数多盘合参数据（锁定流日：${c.target_date || "-"}）`);
    if (c.smart_cross_plan?.title) {
      lines.push(`│ └合参方案：${c.smart_cross_plan.title}`);
    }
    lines.push("");
    c.evidence_cards.forEach((card: CrossSystemEvidenceCard, idx: number) => {
      const heading = card.chapter_title
        ? `【分章 ${idx + 1}：${card.chapter_title} · ${card.system_name}】`
        : `【分盘 ${idx + 1}：${card.system_name}】`;
      lines.push(heading);
      const cardSubCtx =
        card.sub_context &&
        typeof card.sub_context === "object" &&
        !Array.isArray(card.sub_context) &&
        Object.keys(card.sub_context).length > 0
          ? (card.sub_context as Record<string, unknown>)
          : { summary_zh: card.summary_zh || "" };
      const cardHexState = classifyHexagramMovingState(card.system_id, cardSubCtx);
      const cleanedResp =
        card.responsibility && cardHexState && cardHexState.state !== "moving"
          ? card.responsibility.replace(/与动变爻|动变爻|动爻/g, "与实盘本卦依据")
          : card.responsibility;
      if (cleanedResp) lines.push(`├分章职责：${cleanedResp}`);
      if (card.time_scale_label) lines.push(`├时间尺度：${card.time_scale_label}`);
      if (Array.isArray(card.required_inputs) && card.required_inputs.length > 0) {
        lines.push(`├所需输入：${card.required_inputs.join("、")}`);
      }
      if (card.forbid_natal_life_domains) {
        lines.push("├分章边界：仅依本盘证据与近期应期作答，严禁扩写无关领域或跨体系补数据");
      } else if (card.timing_unavailable_reason) {
        lines.push(`├运限边界：${card.timing_unavailable_reason}`);
      }
      lines.push(card.summary_zh || "");
      lines.push("");
    });
    return lines.join("\n");
  }

  if (skillId === "qizheng-siyu" && Array.isArray(c?.eleven_bodies)) {
    lines.push("├七政四余星盘（果老星宗）");
    lines.push(`│ ├出生时间：${c.birth?.solar_date || "-"} ${c.birth?.time_str || "-"}`);
    lines.push(`│ ├立命宫度：${c.ming_branch}宫（命度：${c.ming_mansion}）`);
    c.eleven_bodies.forEach((b: any, idx: number) => {
      const mark = idx === c.eleven_bodies.length - 1 ? "│ └" : "│ ├";
      lines.push(`${mark}${b.name}：落${b.palace}（${b.branch}宫 · 入${b.mansion} · ${b.longitude}°）`);
    });
    return lines.join("\n");
  }

  if (skillId === "vedic-prashna" && c?.chart_a) {
    if (c.kp_mapping) {
      const kp = c.kp_mapping;
      lines.push("├印度 KP 1–249 报数卜卦盘");
      lines.push(`│ ├起盘时刻：${c.cast_time || "-"}`);
      lines.push(`│ ├报数编号：第 ${c.kp_number} 号`);
      lines.push(
        `│ ├报数上升（第一宫起点）：${kp.sign_zh || kp.sign} ${kp.start_dms || `${kp.degree ?? "-"}°`}（取值：${kp.chosen_rule || "子分区起点"}）`
      );
      if (kp.start_dms && kp.end_dms) {
        lines.push(
          `│ ├子分区范围：${kp.sign_zh || kp.sign} ${kp.start_dms} 至 ${kp.end_dms}${kp.abs_start_dms && kp.abs_end_dms ? `（黄道 ${kp.abs_start_dms}–${kp.abs_end_dms}）` : ""}`
        );
      }
      lines.push(
        `│ ├三级主星：星座主 ${kp.sign_lord || "-"} ｜ 宿主 ${kp.star_lord || "-"}（${kp.nakshatra || "-"}） ｜ 子主 ${kp.sub_lord || "-"}`
      );
      if (c.instant_ascendant?.sign) {
        lines.push(
          `│ ├起盘时刻即时上升（仅作时刻参考，非 KP 报数上升）：${c.instant_ascendant.sign} ${c.instant_ascendant.degree_in_sign ?? "-"}°（星宿：${c.instant_ascendant.nakshatra || "-"}）`
        );
      }
      lines.push(`│ ├月亮状态：${c.chart_a.planets?.moon?.sign}（星宿：${c.chart_a.planets?.moon?.nakshatra}）`);
      if (Array.isArray(c.timing_7_days)) {
        lines.push(`│ └未来 7 日月亮过境：${c.timing_7_days.map((t: any) => `${t.date}(${t.moon_sign}·${t.hint})`).join(" → ")}`);
      }
      return lines.join("\n");
    }

    lines.push("├印度古典即时占卜盘");
    lines.push(`│ ├起盘时刻：${c.cast_time || "-"}`);
    if (c.tajika_contact) {
      lines.push(`│ ├相位接触：${String(c.tajika_contact).replace(/[A-Za-z]+/g, "").replace(/（\s*）/g, "").trim()}`);
    }
    lines.push(`│ ├提问上升：${c.chart_a.lagna_ascendant?.sign}（星宿：${c.chart_a.lagna_ascendant?.nakshatra}）`);
    lines.push(`│ ├月亮状态：${c.chart_a.planets?.moon?.sign}（星宿：${c.chart_a.planets?.moon?.nakshatra}）`);
    if (Array.isArray(c.timing_7_days)) {
      lines.push(`│ └未来 7 日月亮过境：${c.timing_7_days.map((t: any) => `${t.date}(${t.moon_sign}·${t.hint})`).join(" → ")}`);
    }
    return lines.join("\n");
  }

  if (c?.chart_a) {
    const ch = c.chart_a;
    const pl = ch.planets || {};
    lines.push("├印度吠陀恒星黄道星盘");
    lines.push(`│ ├岁差基准：拉希里恒星黄道（${ch.ayanamsa_lahiri_deg}°）`);
    lines.push(`│ ├上升宫位：${ch.lagna_ascendant?.sign} ${ch.lagna_ascendant?.degree_in_sign}°（星宿：${ch.lagna_ascendant?.nakshatra}，九分盘：${ch.lagna_ascendant?.d9_navamsa}）`);
    lines.push(`│ ├日月落座：太阳${pl.sun?.sign} ${pl.sun?.degree_in_sign}° ｜ 月亮${pl.moon?.sign} ${pl.moon?.degree_in_sign}°（星宿：${pl.moon?.nakshatra}）`);
    lines.push(`│ ├行星落座：火星${pl.mars?.sign} ｜ 水星${pl.mercury?.sign} ｜ 木星${pl.jupiter?.sign} ｜ 金星${pl.venus?.sign} ｜ 土星${pl.saturn?.sign} ｜ 罗睺${pl.rahu?.sign}`);
    if (Array.isArray(ch.vimshottari_dasha)) {
      lines.push(`│ └大运周期：${ch.vimshottari_dasha.slice(0, 6).map((d: any) => `${d.lord}(${d.start_year}-${d.end_year})`).join(" → ")}`);
    }
    return lines.join("\n");
  }

  if (skillId === "western-astro" && Array.isArray(c?.natal_planets)) {
    lines.push("├西洋占星本命与行运星盘");
    lines.push(`│ ├出生时间：${c.birth?.solar_date || "-"} ${c.birth?.time_str || "-"}（经度 ${c.birth?.longitude ?? 120}°）`);
    lines.push(`│ ├流日基准：${c.transit_date || "-"}`);
    c.natal_planets.forEach((p: any, idx: number) => {
      const mark = idx === c.natal_planets.length - 1 && (!c.transit_aspects || c.transit_aspects.length === 0) ? "│ └" : "│ ├";
      lines.push(`${mark}${p.name}：${p.sign} ${p.degree}°（第 ${p.house} 宫 · ${p.element}象）`);
    });
    if (Array.isArray(c.transit_aspects) && c.transit_aspects.length > 0) {
      lines.push(
        `│ └流日相位：${c.transit_aspects
          .slice(0, 6)
          .map((a: any) => `行运${a.p1}${a.type}本命${a.p2}(容许度${a.orb}°)`)
          .join("；")}`
      );
    }
    return lines.join("\n");
  }

  if (skillId === "jinkoujue" && Array.isArray(c?.four_positions)) {
    lines.push("├大六壬金口诀立课");
    lines.push(`│ ├起课信息：${c.time || "-"}（四柱：${c.sizhu || "-"} · ${c.source || "-"}）`);
    lines.push(`│ ├月将贵人：${c.yue_jiang || "-"} · ${c.gui_ren_mode || "-"}`);
    lines.push(`│ ├课体用爻：${c.yong_yao || "-"}`);
    c.four_positions.forEach((p: any) => {
      lines.push(`│ ├${p.position}：${p.symbol}（${p.element} · ${p.role}）`);
    });
    if (Array.isArray(c.relations)) {
      lines.push(`│ └四位生克：${c.relations.join("；")}`);
    }
    return lines.join("\n");
  }

  if (skillId === "xuankong-feixing" && Array.isArray(c?.palaces)) {
    lines.push("├玄空飞星九宫排盘");
    lines.push(`│ ├宅运坐向：${c.chart_title || "-"}（${c.sitting_mountain || ""} / ${c.facing_mountain || ""}）`);
    lines.push(`│ ├飞星格局：${c.pattern || "-"}（${c.year || ""}流年：${c.annual_center || ""}）`);
    c.palaces.forEach((p: any, idx: number) => {
      const mark = idx === c.palaces.length - 1 ? "│ └" : "│ ├";
      lines.push(`${mark}${p.palace}(${p.direction})：山星${p.mountain_star} / 向星${p.facing_star} / 运星${p.base_star} / 流年${p.annual_name}`);
    });
    return lines.join("\n");
  }

  if (skillId === "lingqijing" && c?.hex_name) {
    lines.push("├东方朔《灵棋经》投棋结果");
    lines.push(`│ ├所获卦象：第 ${c.hex_index} 象 · ${c.hex_name}（${c.grade} · ${c.code}）`);
    lines.push(`│ ├古韵签诗：${c.verse || "-"}`);
    lines.push(`│ └象意简断：${c.meaning || "-"}`);
    return lines.join("\n");
  }

  if (skillId === "heluo-lishu" && c?.pre_hex) {
    lines.push("├河洛理数命卦");
    lines.push(`│ ├命主四柱：${c.profile_name}（${c.gender} · ${c.sizhu}）`);
    lines.push(`│ ├天地之数：天数 ${c.tian_sum} ｜ 地数 ${c.di_sum}`);
    lines.push(`│ ├先天命卦：${c.pre_hex.name}（管运 ${c.pre_hex.total_years} 岁 · 元堂：${c.yuan_tang_yao}）`);
    lines.push(`│ ├后天命卦：${c.post_hex.name}`);
    lines.push(`│ └${c.target_year}流年卦：${c.annual_hex.name}（虚岁 ${c.nominal_age} · ${c.active_stage}）`);
    return lines.join("\n");
  }

  if (skillId === "xiuyao-hehun" && c?.relation) {
    lines.push("├二十八宿宿曜合婚");
    lines.push(`│ ├甲方：${c.person_a.name}（农历${c.person_a.lunar_date} · ${c.person_a.mansion}）`);
    lines.push(`│ ├乙方：${c.person_b.name}（农历${c.person_b.lunar_date} · ${c.person_b.mansion}）`);
    lines.push(`│ ├宿曜关系：${c.relation.type}（${c.relation.distance} · 契合度 ${c.relation.score}/100）`);
    lines.push(`│ └关系总断：${c.relation.summary}`);
    return lines.join("\n");
  }

  if (skillId === "zeri-huangli" && Array.isArray(c?.top_days)) {
    lines.push(`├传统择日（${c.event_type} · ${c.date_range}）`);
    c.top_days.forEach((d: any, idx: number) => {
      const mark = idx === c.top_days.length - 1 ? "│ └" : "│ ├";
      lines.push(`${mark}${d.date}(${d.weekday} · 农历${d.lunar})：${d.zhixing} · ${d.tianshen}(${d.tianshen_type}) · ${d.xiu} · ${d.chong_sha} · 评分${d.score}`);
    });
    return lines.join("\n");
  }

  if (skillId === "lenormand" && Array.isArray(c?.cards)) {
    lines.push(`├雷诺曼牌（${c.spread}）`);
    lines.push(`│ ├整体基调：${c.overall_mood}`);
    c.cards.forEach((card: any, idx: number) => {
      const mark = idx === c.cards.length - 1 ? "│ └" : "│ ├";
      lines.push(`${mark}${card.position}：${card.num}.${card.name}（${card.polarity} · ${card.keywords}）`);
    });
    return lines.join("\n");
  }

  if (skillId === "runes" && Array.isArray(c?.runes)) {
    lines.push(`├北欧卢恩符文（${c.spread}）`);
    c.runes.forEach((r: any, idx: number) => {
      const mark = idx === c.runes.length - 1 ? "│ └" : "│ ├";
      lines.push(`${mark}${r.position}：${r.glyph} ${r.zh}（${r.orientation} · ${r.meaning}）`);
    });
    return lines.join("\n");
  }

  if (skillId === "geomancy" && c?.shield) {
    const s = c.shield;
    lines.push("├中世纪地占术（15 位盾牌盘）");
    lines.push(`│ ├右证人：${s.right_witness.zh}（${s.right_witness.polarity} · ${s.right_witness.meaning}）`);
    lines.push(`│ ├左证人：${s.left_witness.zh}（${s.left_witness.polarity} · ${s.left_witness.meaning}）`);
    lines.push(`│ ├法官终断：${s.judge.zh}（${s.judge.polarity} · ${s.judge.meaning}）`);
    lines.push(`│ └调解人：${s.reconciler.zh}（${s.reconciler.polarity} · ${s.reconciler.meaning}）`);
    return lines.join("\n");
  }

  if (skillId === "numerology" && c?.primary_title) {
    lines.push("├生命灵数（毕达哥拉斯九宫格）");
    lines.push(`│ ├主命数：${c.primary_title}（天赋数：${c.talent_numbers}）`);
    lines.push(`│ ├九宫连线：${(c.active_lines || []).map((l: any) => l.name).join("、") || "无完整连线"}`);
    lines.push(`│ ├空缺数字：${(c.missing_numbers || []).join("、") || "无"}`);
    lines.push(`│ └${c.target_year}流年：${c.personal_year_theme}`);
    return lines.join("\n");
  }

  if (skillId === "mayan-tzolkin" && c?.oracle) {
    const o = c.oracle;
    lines.push("├玛雅 13 月亮历（260 Kin）");
    lines.push(`│ ├星系印记：${c.kin_title}（${c.wavespell}）`);
    lines.push(`│ ├指引/支持：${o.guide.label} / ${o.support.label}`);
    lines.push(`│ └挑战/隐藏：${o.challenge.label} / ${o.hidden.label}`);
    return lines.join("\n");
  }

  if (skillId === "human-design" && c?.gates) {
    lines.push("├人类图（Human Design）");
    lines.push(`│ ├类型与策略：${c.energy_type} · ${c.strategy} · ${c.authority}`);
    lines.push(`│ ├人生角色：${c.life_profile} · ${c.incarnation_cross}`);
    lines.push(`│ ├四大核心闸门：意识太阳${c.gates.personality_sun.code} / 意识地球${c.gates.personality_earth.code} / 设计太阳${c.gates.design_sun.code} / 设计地球${c.gates.design_earth.code}`);
    lines.push(`│ └已定义中心：${(c.defined_centers || []).join("、") || "全部开放"}`);
    return lines.join("\n");
  }

  // Fallback pure-Chinese key/value formatting
  return Object.entries(ctx)
    .map(([k, v]) => `- ${k}：${typeof v === "string" ? v : JSON.stringify(v)}`)
    .join("\n")
    .slice(0, 4000);
}

function extractTermsFromSummaryText(summaryZh: string, skillId?: string): string[] {
  const matches = summaryZh.match(/[\u4e00-\u9fff]{2,4}/g) || [];
  const stop = new Set([
    "基本信息", "钟表时间", "真太阳时", "地理经度", "偏移", "四柱八字", "紫微斗数", "六爻纳甲",
    "分钟", "出生参数", "排盘基准", "时区", "纬度", "经度", "公历", "农历", "起课", "时间",
    "问题", "所问", "事项", "甲方", "乙方", "性别", "城市", "坐标", "标准", "实测", "落成",
    "年份", "对应", "罗盘", "度数", "固定", "盘面", "数据", "摘要",
  ]);
  const filtered = matches.filter((w) => !stop.has(w) && !/^(?:甲方|乙方|出生|公历|农历|时区)/.test(w));
  if (skillId === "vedic-prashna" && /报数编号|KP/i.test(summaryZh)) {
    return Array.from(new Set(["KP", "报数", "子主星", ...filtered])).slice(0, 12);
  }
  return Array.from(new Set(filtered)).slice(0, 12);
}

function buildPersonalizationLines(opts: {
  tone: ToneMode;
  stance?: PromptStance;
  expression?: PromptExpression;
  depth?: PromptDepth;
  citationMode?: ClassicCitationMode;
  selectedDirections?: string[];
  perSystemDirections?: Record<string, string[]>;
  allowLifeDomains?: boolean;
}): string[] {
  const lines: string[] = [];

  if (opts.stance) {
    const stanceMap: Record<PromptStance, string> = {
      positive: "- 解读立场：理想积极。优先发掘盘面优势、成长潜力与破局机会，同时对风险保持客观提醒、不夸大焦虑。",
      objective: "- 解读立场：客观全面。兼顾格局优势、核心短板与适用前提，不偏颇、不夸大。",
      critique_only: "- 解读立场：只讲缺点。仅展开盘面中有明确依据的短板、阻力与风险漏洞，严禁为迎合风格凭空编造风险。",
    };
    lines.push(stanceMap[opts.stance]);
  } else {
    lines.push(getStyleLine(opts.tone));
  }

  if (opts.expression) {
    const exprMap: Record<PromptExpression, string> = {
      academic: "- 表达方式：专业学术。按术数理法术语与推导链条严谨论证，逻辑克制清晰。",
      plain: "- 表达方式：通俗白话。把专业术语翻译为日常可理解的现实场景与大白话建议，避免晦涩堆砌。",
      classic_cited: "- 表达方式：古籍溯源。关键论断须结合本体系可核验古籍依据展开；缺少原文时明确标缺，严禁编造古文。",
      direct_conclusion: "- 表达方式：直接结论。先给直截了当的判断与核心条件，再补充简明盘面依据，减少铺垫。",
      deep_research: "- 表达方式：深度研究。分维度对比前提条件、成立边界与反例情景，逐层拆解因果机制。",
    };
    lines.push(exprMap[opts.expression]);
  }

  if (opts.depth) {
    const depthMap: Record<PromptDepth, string> = {
      brief: "- 详细程度：精简。聚焦核心结论与 3–4 条关键要点，控制在精炼篇幅内，避免冗长。",
      standard: "- 详细程度：标准。结构完整、适度展开，兼顾盘面依据与现实可执行建议。",
      pro: "- 详细程度：专业。逐层展开专业技法推演、关键触发条件与风险边界。",
      deep_research: "- 详细程度：深度研究。按多维专题充分展开推理过程、边界条件、分歧核验与阶段观察清单。",
    };
    lines.push(depthMap[opts.depth]);
  }

  if (opts.citationMode) {
    const citeMap: Record<ClassicCitationMode, string> = {
      none: "- 古籍引用策略：不引用古籍原文，直接基于盘面结构与理法推演。",
      moderate: "- 古籍引用策略：适当引用下方已提供的本体系古籍依据，点到为止。",
      strict_cited: "- 古籍引用策略：重要论断必须逐条引用下方已提供的可核验原文出处；若某点缺少对应原文，必须明确说明缺口，严禁伪造引文。",
    };
    lines.push(citeMap[opts.citationMode]);
  }

  if (opts.selectedDirections && opts.selectedDirections.length > 0) {
    lines.push(
      opts.allowLifeDomains
        ? `- 选定分析方向（结合下方已选领域重点展开，未选领域不得擅自扩写长章节）：${opts.selectedDirections.join("、")}。`
        : `- 选定分析方向（紧扣以下方向展开，未选领域不得擅自扩写长章节）：${opts.selectedDirections.join("、")}。`
    );
  }

  if (opts.perSystemDirections) {
    const entries = Object.entries(opts.perSystemDirections).filter(([, dirs]) => dirs.length > 0);
    if (entries.length > 0) {
      lines.push(
        `- 各体系独立分析重点：${entries.map(([sid, dirs]) => `${sid}（${dirs.join("、")}）`).join("；")}。`
      );
    }
  }

  return lines;
}

export async function buildUnifiedPrompt(opts: BuildPromptOptions): Promise<BuiltPromptResult> {
  const effectiveCitationMode: ClassicCitationMode =
    opts.citationMode ?? (opts.includeClassics === false ? "none" : "moderate");
  const includeClassics = effectiveCitationMode !== "none";
  const includeSkillQuotes = Boolean(opts.includeSkillQuotes);
  const crossMode: CrossSystemMode = opts.crossSystemMode ?? "independent_then_compare";
  const hasRegisteredSpec = Boolean(getSkillPromptSpec(opts.skillId));

  let classics: ClassicEntry[] = [];
  let fullBookExcerptsAll: FullBookExcerpt[] = [];
  let skillQuotes: KnowledgeEntry[] = [];
  let projectRules: ProjectRuleNote[] = [];
  let refSections = "";
  const perCardRefMap = new Map<string, string>();

  const evidenceCards =
    opts.skillId === "cross-system" && Array.isArray((opts.contextJson as any)?.evidence_cards)
      ? ((opts.contextJson as any).evidence_cards as CrossSystemEvidenceCard[])
      : null;

  if (evidenceCards && evidenceCards.length > 0) {
    // U07 + U02: 多盘合参按体系严格隔离检索各自古籍，绝不跨体系串用
    const perSystemBlocks: string[] = [];
    const allClassics: ClassicEntry[] = [];
    const allQuotes: KnowledgeEntry[] = [];
    const seenClassicIds = new Set<string>();
    const seenQuoteIds = new Set<string>();

    for (const card of evidenceCards) {
      // V5-S6-C.3+: 显式空/无效 sub_context 或不完整甲乙身份时禁用本分盘古籍引用，保持与导游/智能讲解一致
      const hasInvalidStructuredSubCtx =
        card.sub_context !== undefined &&
        (!card.sub_context ||
          typeof card.sub_context !== "object" ||
          Array.isArray(card.sub_context) ||
          Object.keys(card.sub_context).length === 0);
      const hasInvalidIdentity =
        card.person_scope !== undefined && !validateCrossSystemSubCardIdentity(card).valid;
      if (hasInvalidStructuredSubCtx || hasInvalidIdentity) {
        continue;
      }
      const cardTerms =
        Array.isArray(card.chart_terms) && card.chart_terms.length > 0
          ? card.chart_terms
          : extractTermsFromSummaryText(card.summary_zh || "", card.system_id);
      const res = await searchDualCitations(card.system_id, cardTerms, {
        strict: true,
        question: opts.question,
        contextJson: { summary_zh: card.summary_zh || "" },
      });

      for (const cl of res.classics) {
        if (!seenClassicIds.has(cl.id)) {
          seenClassicIds.add(cl.id);
          allClassics.push(cl);
        }
      }
      for (const ex of res.fullBookExcerpts) {
        if (!fullBookExcerptsAll.some((x) => x.id === ex.id)) {
          fullBookExcerptsAll.push(ex);
        }
      }
      for (const q of res.skillQuotes) {
        if (!seenQuoteIds.has(q.id)) {
          seenQuoteIds.add(q.id);
          allQuotes.push(q);
        }
      }

      if (!includeClassics && !includeSkillQuotes) continue;

      const subParts: string[] = [];
      const cardOriginals = res.classics.filter((c) => c.provenance_tier !== "compiled_reference_digest");
      const cardDigests = res.classics.filter((c) => c.provenance_tier === "compiled_reference_digest");
      if (includeClassics && res.fullBookExcerpts.length > 0) {
        subParts.push(
          res.fullBookExcerpts
            .slice(0, 2)
            .map((ex, i) => {
              const provTag = ex.provenanceTag || getFullBookProvenanceInfo(ex).excerptTag;
              return `${i + 1}. [${provTag}] 《${ex.bookTitle}·${ex.chapterTitle}》（${ex.author} · ${ex.matchReason || `命中「${ex.matchedTerm}」`}）：「${ex.excerpt}」`;
            })
            .join("\n")
        );
      }
      if (includeClassics && cardOriginals.length > 0) {
        subParts.push(
          cardOriginals
            .slice(0, 3)
            .map((cl, i) => `${i + 1}. [古籍原典] 《${cl.book}·${cl.chapter}》：「${cl.original_text}」\n   释义：${cl.explanation}`)
            .join("\n")
        );
      }
      if (includeClassics && cardDigests.length > 0) {
        subParts.push(
          cardDigests
            .slice(0, 3)
            .map(
              (cl, i) =>
                `${i + 1}. [体系整理释义·非原书逐字原文] ${cl.book}·${cl.chapter}：${cl.original_text}\n   释义：${cl.explanation}`
            )
            .join("\n")
        );
      }
      if (includeSkillQuotes && res.skillQuotes.length > 0) {
        const sanitizedList = res.skillQuotes
          .slice(0, 2)
          .map((e) => {
            const clean = sanitizeToPureChinese(e.content);
            return clean ? `- ${clean.slice(0, 320)}` : "";
          })
          .filter(Boolean);
        if (sanitizedList.length > 0) subParts.push(sanitizedList.join("\n"));
      }

      const cardTitle = card.chapter_title
        ? `${card.chapter_title} · ${card.system_name}`
        : card.system_name;
      const block =
        subParts.length > 0
          ? `### 【${cardTitle}】专属参考古籍与整理释义（仅限本体系使用，原文与整理释义已分层）\n${subParts.join("\n")}`
          : `### 【${cardTitle}】专属参考古籍\n（当前盘面与所问主题暂未检索到直接匹配的本体系古籍原文，严禁编造或借用其他体系引文）`;
      const ruleNoteBlock =
        res.projectRules.length > 0
          ? `\n#### 【${cardTitle}】项目整理规则说明（非古籍原典，严禁当作古籍引文引用）\n${res.projectRules
              .map(
                (r, i) =>
                  `${i + 1}. [${r.source_label}] ${r.title}${r.matched_reason ? `\n   命中依据：${r.matched_reason}` : ""}\n   ${r.rule_points.join("；")}\n   （${r.disclaimer}）`
              )
              .join("\n")}`
          : "";
      for (const pr of res.projectRules) {
        if (!projectRules.some((x) => x.id === pr.id)) projectRules.push(pr);
      }
      perCardRefMap.set(card.system_id, `${block}${ruleNoteBlock}`);
      perSystemBlocks.push(`${block}${ruleNoteBlock}`);
    }

    classics = allClassics;
    skillQuotes = allQuotes;
    refSections =
      perSystemBlocks.length > 0
        ? `【分体系专属参考古籍与条文（按体系隔离，禁止串用）】\n${perSystemBlocks.join("\n\n")}`
        : "";
  } else {
    const terms = extractChartTerms(opts.skillId, opts.contextJson);
    const res = await searchDualCitations(opts.skillId, terms, {
      strict: hasRegisteredSpec,
      question: opts.question,
      contextJson: opts.contextJson,
    });
    classics = res.classics;
    skillQuotes = res.skillQuotes;
    projectRules = res.projectRules;
    const fullBookExcerpts = res.fullBookExcerpts;
    fullBookExcerptsAll = fullBookExcerpts;

    const verifiedOriginals = classics.filter((c) => c.provenance_tier !== "compiled_reference_digest");
    const compiledDigests = classics.filter((c) => c.provenance_tier === "compiled_reference_digest");

    const isFrozenMingyu = opts.skillId === "mingyu";
    const slicedFullExcerpts = fullBookExcerpts.slice(0, 3);
    const fullBookBlock =
      includeClassics && slicedFullExcerpts.length > 0
        ? slicedFullExcerpts
            .map((ex, i) => {
              if (isFrozenMingyu) {
                return `${i + 1}. 《${ex.bookTitle}·${ex.chapterTitle}》（${ex.author} · ${ex.matchReason || `命中「${ex.matchedTerm}」`}）：「${ex.excerpt}」`;
              }
              const provTag = ex.provenanceTag || getFullBookProvenanceInfo(ex).excerptTag;
              return `${i + 1}. [${provTag}] 《${ex.bookTitle}·${ex.chapterTitle}》（${ex.author} · ${ex.matchReason || `命中「${ex.matchedTerm}」`}）：「${ex.excerpt}」`;
            })
            .join("\n")
        : "";
    const fullBookHeading = isFrozenMingyu
      ? "【参考公版古籍全本原文（可追溯出处）】"
      : getFullBookPromptHeading(slicedFullExcerpts);

    const classicsBlock =
      includeClassics && verifiedOriginals.length > 0
        ? verifiedOriginals
            .map(
              (cl, i) =>
                `${i + 1}. 《${cl.book}·${cl.chapter}》：「${cl.original_text}」\n   释义：${cl.explanation}`
            )
            .join("\n")
        : "";

    const compiledDigestsBlock =
      includeClassics && compiledDigests.length > 0
        ? compiledDigests
            .map(
              (cl, i) =>
                `${i + 1}. [${cl.provenance_label || "体系整理词条（非原书逐字原文）"}] ${cl.book}·${cl.chapter}\n   要点：${cl.original_text}\n   释义：${cl.explanation}`
            )
            .join("\n")
        : "";

    let skillQuotesBlock = "";
    if (includeSkillQuotes) {
      if (opts.ruleMode === "full") {
        skillQuotesBlock = sanitizeToPureChinese(await loadSkillSystemPrompt(opts.skillId, opts.tone)).slice(0, 3500);
      } else if (skillQuotes.length > 0) {
        const sanitizedList = skillQuotes
          .map((e) => {
            const clean = sanitizeToPureChinese(e.content);
            return clean ? `- ${clean.slice(0, 320)}` : "";
          })
          .filter(Boolean);
        skillQuotesBlock = sanitizedList.join("\n");
      }
    }

    const noClassicGapNote =
      hasRegisteredSpec && includeClassics && !fullBookBlock && !classicsBlock
        ? compiledDigestsBlock
          ? "【古籍原文边界说明】本体系本地暂未收录原书逐字古籍原文，下方仅提供体系整理词条与释义，严禁将其伪装或改写为古籍原典引文。"
          : "【古籍匹配说明】当前盘面与所问主题暂未检索到直接匹配的本门古籍原文，严禁编造或跨体系借用引文。"
        : "";

    const projectRulesBlock =
      projectRules.length > 0
        ? projectRules
            .map(
              (r, i) =>
                `${i + 1}. [${r.source_label}] ${r.title}${r.matched_reason ? `\n   命中依据：${r.matched_reason}` : ""}\n   说明：${r.summary}\n${r.rule_points.map((pt) => `   - ${pt}`).join("\n")}\n   注意：${r.disclaimer}`
            )
            .join("\n")
        : "";

    refSections = [
      fullBookBlock ? `${fullBookHeading}\n${fullBookBlock}` : "",
      classicsBlock ? `【参考古籍原典精解】\n${classicsBlock}` : "",
      noClassicGapNote,
      compiledDigestsBlock
        ? `【参考体系整理词条与释义（非原书逐字原文，严禁当作古籍原典引文）】\n${compiledDigestsBlock}`
        : "",
      projectRulesBlock ? `【项目整理规则说明（非古籍原典，严禁当作古籍引文引用）】\n${projectRulesBlock}` : "",
      skillQuotesBlock ? `【参考术数条文】\n${skillQuotesBlock}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  const tDate = opts.transitDate || getDeviceToday();
  const anchorYear = Number(tDate.slice(0, 4)) || new Date().getFullYear();
  const cap = resolvePromptCapabilities(opts.skillId, opts.contextJson, {
    anchorYear,
    question: opts.question,
  });
  const sanitizedSelectedDirections = filterEligibleDirectionsForChart(
    opts.skillId,
    opts.selectedDirections,
    opts.contextJson
  );
  const sanitizedPerSystemDirections = opts.perSystemDirections
    ? Object.fromEntries(
        Object.entries(opts.perSystemDirections).map(([sid, dirs]) => {
          const matchedCard = evidenceCards?.find((c) => c.system_id === sid);
          const cardCtx =
            matchedCard?.sub_context &&
            typeof matchedCard.sub_context === "object" &&
            !Array.isArray(matchedCard.sub_context) &&
            Object.keys(matchedCard.sub_context).length > 0
              ? (matchedCard.sub_context as Record<string, unknown>)
              : matchedCard
              ? { summary_zh: matchedCard.summary_zh || "" }
              : undefined;
          return [sid, filterEligibleDirectionsForChart(sid, dirs, cardCtx) ?? []];
        })
      )
    : undefined;
  const enhancementArgs = {
    skillId: opts.skillId,
    question: opts.question,
    contextJson: opts.contextJson,
    selectedDirections: sanitizedSelectedDirections,
    selectedDomains: opts.selectedDomains,
    includeFiveYearTrend: opts.includeFiveYearTrend,
    includeCoreAdvice: opts.includeCoreAdvice,
    anchorYear,
  };
  const formatExtras = buildStructuredOutputFormatExtras(enhancementArgs);
  const baseHeaderBlock = buildRoleAndFormatHeader(
    opts.skillId,
    opts.skillName,
    opts.tone,
    crossMode,
    formatExtras,
    opts.contextJson
  );
  const enhancementBlock = buildStructuredEnhancementBlock(enhancementArgs);
  const personalizationLines = buildPersonalizationLines({
    ...opts,
    selectedDirections: sanitizedSelectedDirections,
    perSystemDirections: sanitizedPerSystemDirections,
    allowLifeDomains: cap.allowLifeDomains,
  });
  const headerWithPersonalization =
    opts.stance ||
    opts.expression ||
    opts.depth ||
    opts.citationMode ||
    (sanitizedSelectedDirections && sanitizedSelectedDirections.length > 0) ||
    (sanitizedPerSystemDirections &&
      Object.values(sanitizedPerSystemDirections).some((dirs) => dirs.length > 0))
      ? `${baseHeaderBlock}\n\n## 个性化分析配置\n${personalizationLines.join("\n")}`
      : baseHeaderBlock;
  const headerBlock = `${headerWithPersonalization}\n\n${enhancementBlock}`;
  const chineseChartText = formatChartDataChinese(opts.skillId, opts.contextJson);

  let transitBlock = "";
  const tScope = opts.transitScope || "single_day";
  if (tScope !== "natal_only") {
    const tInfo = computeDailyTransitInfo(tDate);
    if (tScope === "next_7_days") {
      transitBlock = [
        "【近期流日基准（未来 7 日）】",
        `起始日：${tInfo.dateStr}（${tInfo.ganZhiYear}年 ${tInfo.ganZhiMonth}月 ${tInfo.ganZhiDay}日 · 农历${tInfo.lunarLabel}）`,
        `未来 7 日干支：${tInfo.next7Days.map((d) => `${d.date}(${d.ganZhiDay}日)`).join("、")}`,
      ].join("\n");
    } else {
      transitBlock = `【当日流日基准】${tInfo.dateStr}（${tInfo.ganZhiYear}年 ${tInfo.ganZhiMonth}月 ${tInfo.ganZhiDay}日 · 农历${tInfo.lunarLabel}）`;
    }
  }

  const locale = loadSettings().language || "zh-CN";
  const langInstruction =
    locale === "zh-TW"
      ? "\n- 輸出語言：請全程使用規範繁體中文（港台海外通用正體中文）撰寫所有標題、術語、古籍引述與正文內容。"
      : "";

  const systemPrompt = formatByLocale(
    `${headerBlock}${langInstruction}${refSections ? `\n\n${refSections}` : ""}`,
    locale
  );
  const dedupAttached = filterAttachedItemsForSession(
    opts.attachedItems,
    opts.reportId,
    opts.skillId,
    opts.contextJson
  );
  const chartFactorItems = dedupAttached.filter(
    (i) => i.kind === "chart_factor" || i.provenanceTier === "project_rule" || i.provenanceTier === "compiled_digest"
  );
  const verbatimQuoteItems = dedupAttached.filter(
    (i) =>
      i.kind === "classic_quote" &&
      i.provenanceTier !== "project_rule" &&
      i.provenanceTier !== "compiled_digest"
  );
  const formatScopeTag = (i: PromptAttachedItem): string => {
    if (opts.skillId !== "cross-system") return "";
    const parts = [
      i.chapterTitle && !i.label.includes(i.chapterTitle) ? i.chapterTitle : "",
      i.systemName && !i.label.includes(i.systemName) ? i.systemName : "",
      i.personScopeLabel && !i.label.includes("甲方") && !i.label.includes("双人") ? i.personScopeLabel : "",
    ].filter(Boolean);
    return parts.length > 0 ? `[${parts.join(" · ")}] ` : "";
  };
  const chartFactorBlock = chartFactorItems.length > 0
    ? [
        "【用户点选的盘面分析重点（含整理释义/项目规则，非古籍原文，请优先结合以下要素展开）】",
        ...chartFactorItems.map((i, idx) => `${idx + 1}. ${formatScopeTag(i)}${i.label}：${i.detail}`),
      ].join("\n")
    : "";
  const classicQuoteBlock = verbatimQuoteItems.length > 0
    ? [
        "【用户自选附带的古籍原文（带真实出处，请结合核验）】",
        ...verbatimQuoteItems.map(
          (i, idx) => `${idx + 1}. ${formatScopeTag(i)}${i.source ? `[${i.source}] ` : ""}${i.label}：「${i.detail}」`
        ),
      ].join("\n")
    : "";

  const userPrompt = formatByLocale(
    [
      `所问事项：${opts.question || "请做全面专业解析"}`,
      transitBlock,
      chartFactorBlock,
      classicQuoteBlock,
      "",
      chineseChartText,
    ]
      .filter((x) => x !== undefined && x !== "")
      .join("\n"),
    locale
  );

  const fullStandalonePrompt = formatByLocale(
    [
      `你是一位资深中文命理与术数分析师，现在请你根据以下固定盘面数据，对我作出专业的【${opts.skillName}】分析。`,
      "",
      `${headerBlock}${langInstruction}`,
      "",
      "---",
      userPrompt,
      refSections ? `\n---\n${refSections}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    locale
  );

  let crossSystemSegments: CrossSystemPromptSegment[] | undefined;
  if (evidenceCards && evidenceCards.length > 0) {
    crossSystemSegments = evidenceCards.map((card) => {
      const forbidNatal = Boolean(card.forbid_natal_life_domains);
      const cardCtx: Record<string, unknown> =
        card.sub_context &&
        typeof card.sub_context === "object" &&
        !Array.isArray(card.sub_context) &&
        Object.keys(card.sub_context).length > 0
          ? (card.sub_context as Record<string, unknown>)
          : { summary_zh: card.summary_zh || "" };
      const subDirs = filterEligibleDirectionsForChart(
        card.system_id,
        sanitizedPerSystemDirections?.[card.system_id] ?? sanitizedSelectedDirections,
        cardCtx
      );
      const subEnhArgs = {
        skillId: card.system_id,
        question: opts.question,
        contextJson: cardCtx,
        selectedDirections: subDirs,
        selectedDomains: forbidNatal ? undefined : opts.selectedDomains,
        includeFiveYearTrend: forbidNatal
          ? false
          : opts.includeFiveYearTrend !== undefined
          ? opts.includeFiveYearTrend
          : card.time_scale === "long_multi_year" && card.allow_five_year_trend
          ? true
          : undefined,
        includeCoreAdvice: forbidNatal ? false : opts.includeCoreAdvice,
        anchorYear,
      };
      const subFormatExtras = buildStructuredOutputFormatExtras(subEnhArgs);
      const subHeader = buildRoleAndFormatHeader(
        card.system_id,
        card.system_name,
        opts.tone,
        "independent_then_compare",
        subFormatExtras,
        cardCtx
      );
      const subEnhancement = buildStructuredEnhancementBlock(subEnhArgs);
      const subRef = perCardRefMap.get(card.system_id) || "";
      const cardHexState = classifyHexagramMovingState(card.system_id, cardCtx);
      const cleanedResp =
        card.responsibility && cardHexState && cardHexState.state !== "moving"
          ? card.responsibility.replace(/与动变爻|动变爻|动爻/g, "与实盘本卦依据")
          : card.responsibility;
      const roleLines = [
        card.chapter_title ? `【本分章主题】${card.chapter_title}` : "",
        cleanedResp ? `【本分章职责】${cleanedResp}` : "",
        card.time_scale_label ? `【时间尺度】${card.time_scale_label}` : "",
      ].filter(Boolean);
      const subPrompt = formatByLocale(
        [
          `你是一位资深中文命理与术数分析师，现在请你仅基于以下【${card.system_name}】固定盘面数据独立分析，严禁混入其他体系或跨体系补数据。`,
          "",
          `${subHeader}\n\n${subEnhancement}${langInstruction}`,
          "",
          "---",
          ...roleLines,
          `所问事项：${opts.question || "请做全面专业解析"}`,
          transitBlock,
          "",
          card.summary_zh,
          subRef ? `\n---\n${subRef}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        locale
      );
      return {
        id: card.system_id,
        label: card.chapter_title
          ? `仅复制：${card.chapter_title}（${card.system_name}）`
          : `仅复制${card.system_name}`,
        prompt: subPrompt,
      };
    });

    if (crossMode !== "independent_only") {
      const synthesisPrompt = formatByLocale(
        [
          "请基于我上方已分别完成的各体系独立结论，执行【横向对照与分歧综合任务】（严禁重排原盘、严禁跨体系补数据、严禁强行捏造统一结论）：",
          `所问事项：${opts.question || "请做全面专业解析"}`,
          "1. **## 一、横向对照表**：每行一个体系，Markdown 表格严格不超过 4 列（`体系 | 核心观点 | 盘面依据 | 适用条件`）。",
          "2. **## 二、共同点与分歧**：分别说明共识与分歧的盘面来源、时间尺度与前提差异，允许无法裁决；明确多个体系观点相似不代表事件发生概率更高。",
          "3. **## 三、时间阶段、现实条件与末尾摘要**：仅在各体系自身资料充分时展开时间线，给出可核实的现实条件与简短摘要。",
        ].join("\n"),
        locale
      );
      crossSystemSegments.push({ id: "cross-synthesis", label: "仅复制综合对照任务", prompt: synthesisPrompt });
    }
  }

  const nineStepCheck = evaluateNineStepPrompt({
    skillId: opts.skillId,
    skillName: opts.skillName,
    question: opts.question,
    contextJson: opts.contextJson,
    fullStandalonePrompt,
    anchorYear,
    selectedDirections: sanitizedSelectedDirections,
    crossSystemMode: crossMode,
    classics,
    fullBookExcerpts: fullBookExcerptsAll,
    projectRules,
    guideContext: opts.guideContext,
  });

  return {
    systemPrompt,
    userPrompt,
    fullStandalonePrompt,
    classics,
    fullBookExcerpts: fullBookExcerptsAll,
    matchedEntries: skillQuotes,
    projectRules,
    crossSystemSegments,
    stats: estimatePromptStats(fullStandalonePrompt),
    nineStepCheck,
  };
}

/**
 * 1-click copy package of the report's main content (pure Chinese chart + transit + classics + reading + Q&A).
 */
export async function buildOneClickSummaryCopy(params: {
  skillId: string;
  skillName: string;
  question: string;
  contextJson: Record<string, unknown>;
  readingMarkdown: string;
  history: ChatMessage[];
  transitDate: string;
}): Promise<string> {
  const tInfo = computeDailyTransitInfo(params.transitDate);
  const terms = extractChartTerms(params.skillId, params.contextJson);
  const { classics, fullBookExcerpts, projectRules } = await searchDualCitations(params.skillId, terms, {
    strict: true,
    question: params.question,
    contextJson: params.contextJson,
  });
  const verifiedOriginals = classics.filter((c) => c.provenance_tier !== "compiled_reference_digest");
  const compiledDigests = classics.filter((c) => c.provenance_tier === "compiled_reference_digest");
  const chartText = formatChartDataChinese(params.skillId, params.contextJson);

  const parts = [
    `【${params.skillName} · 核心盘面与解读摘要】`,
    `所问事项：${params.question}`,
    `流日基准：${tInfo.dateStr}（${tInfo.ganZhiYear}年 ${tInfo.ganZhiMonth}月 ${tInfo.ganZhiDay}日）`,
    "",
    chartText,
    "",
    fullBookExcerpts.length > 0
      ? [
          getFullBookPromptHeading(fullBookExcerpts.slice(0, 3)),
          ...fullBookExcerpts.slice(0, 3).map((ex) => {
            const provTag = ex.provenanceTag || getFullBookProvenanceInfo(ex).excerptTag;
            return `- [${provTag}] 《${ex.bookTitle}·${ex.chapterTitle}》（${ex.author}）：「${ex.excerpt}」`;
          }),
        ].join("\n")
      : "",
    verifiedOriginals.length > 0
      ? [
          "【参考古籍原典】",
          ...verifiedOriginals.map((c) => `- 《${c.book}·${c.chapter}》：「${c.original_text}」 → ${c.explanation}`),
        ].join("\n")
      : "",
    compiledDigests.length > 0
      ? [
          "【参考体系整理词条与释义（非原书逐字原文，不作古籍引文）】",
          ...compiledDigests.map((c) => `- [${c.book}·${c.chapter}] ${c.original_text} → ${c.explanation}`),
        ].join("\n")
      : "",
    projectRules.length > 0
      ? [
          "【项目整理规则（非古籍原典，不作古籍引文）】",
          ...projectRules.map(
            (r) =>
              `- [${r.source_label}] ${r.title}${r.matched_reason ? `（命中依据：${r.matched_reason}）` : ""}：${r.summary}（${r.disclaimer}）`
          ),
        ].join("\n")
      : "",
    "",
    "【核心解读结论】",
    params.readingMarkdown.trim(),
  ];

  if (params.history.length > 0) {
    parts.push(
      "",
      "【多轮追问记录】",
      ...params.history.map((m) => `${m.role === "user" ? "问" : "答"}：${m.content.trim()}`)
    );
  }

  const locale = loadSettings().language || "zh-CN";
  return formatByLocale(parts.filter(Boolean).join("\n"), locale);
}
