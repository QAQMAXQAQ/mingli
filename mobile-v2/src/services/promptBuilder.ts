import { computeDailyTransitInfo, type TransitScope } from "../components/DailyTransitBar";
import {
  extractChartTerms,
  searchDualCitations,
  type ClassicEntry,
  type KnowledgeEntry,
} from "./knowledgeIndex";
import { loadSkillSystemPrompt } from "./skillLoader";
import { loadSettings } from "../storage";
import type { ChatMessage, ToneMode } from "../types";
import { formatByLocale } from "../utils/i18nScript";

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
}

export interface BuiltPromptResult {
  systemPrompt: string;
  userPrompt: string;
  fullStandalonePrompt: string;
  classics: ClassicEntry[];
  matchedEntries: KnowledgeEntry[];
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
      "1. 八字格局与技法解读（日主旺衰、月令调候、喜用忌神与干支刑冲合害）",
      "2. 命盘分项解读（事业、财运、婚恋、子女、六亲、健康）",
      "3. 大运流年距今前后 5 年走势与关键节点",
      "4. 核心建议与风险规避（行业/方位方向、人际适配与防范要点）",
    ],
  },
  ziwei: {
    role: "你是精通紫微斗数三合派与飞星四化派的资深分析师，熟读《紫微斗数全书》《骨髓赋》《太微赋》《诸星问答论》，专精十二宫主星庙旺、三方四正会照、生年四化、宫干飞星与本命/大限/流年叠宫推演。",
    format: [
      "1. 紫微命格与核心星曜解读（命宫与三方四正主星组合、生年四化与六吉六煞）",
      "2. 十二宫分项细断（官禄事业、财帛田宅、夫妻感情、迁移人际、福德心性、疾厄健康）",
      "3. 当前大限与前后 5 年流年叠宫走势（关键吉凶年份与触发机制）",
      "4. 核心行动建议与避坑指南",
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
      "1. 本卦变卦与用神定性（取用依据、月建日辰旺衰与旬空状态）",
      "2. 动爻、六神与原忌神生克推演（事情发展的核心因果链）",
      "3. 吉凶成败判断与具体应期节点",
      "4. 现实应对建议与注意事项",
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

function buildRoleAndFormatHeader(skillId: string, skillName: string, tone: ToneMode): string {
  if (skillId === "cross-system") {
    return [
      "# 角色",
      "你是精通国学易经术数与东西方星象体系的资深综合命理分析师，擅长将本次选中的多套术数盘面信息交叉印证、去伪存真。",
      "",
      "## 分析要求",
      "- 严格以提供的固定多盘数据为准，不篡改盘面、不编造未给出的古籍原句，全程仅用简体中文直接输出正式结论，不要夹杂英文或内部思考过程。",
      "- 论断须由各盘特征与古籍理法自然推导出结论，给出明确的时间范围、吉凶属性与影响程度。",
      getStyleLine(tone),
      "",
      "## 输出格式",
      "1. 一段连贯汇总总话（置顶，不分碎标题，将本次联动的多盘核心结论融会贯通）",
      "2. 多体系共振要点（多个盘面共同指向的高确定性事件与趋势）",
      "3. 体系分歧与权重裁决（指出差异并说明以何盘为主）",
      "4. 近期流日节点与落地行动建议",
    ].join("\n");
  }

  let profile = SKILL_ROLE_CONFIG[skillId];
  if (!profile && skillId.startsWith("vedic")) {
    profile =
      skillId === "vedic-prashna"
        ? {
            role: "你是精通印度古典占卜（提问盘与子主星系统）的资深占星师，熟读《五十六颂》《提问之道》，专精提问上升点、月亮力量、入相/出相接触与月亮过境应期推演。",
            format: [
              "1. 提问盘核心定性（上升点、月亮状态与相位接触判断成败）",
              "2. 所问事项的关键阻力与突破条件",
              "3. 未来 7–30 日月亮过境应期窗口",
              "4. 现实行动建议与风险规避",
            ],
          }
        : {
            role: "你是精通印度吠陀恒星黄道占星学（乔蒂什）的资深占星师，熟读《帕拉沙罗大星占书》，专精恒星黄道本命盘、九分盘、二十七星宿与一百二十年大运周期推演。",
            format: [
              "1. 吠陀本命格局与星宿底色（上升点、月亮星宿与九分盘后劲）",
              "2. 重点领域解析（事业财富、情感婚姻、人际与个人成长）",
              "3. 当前主次大运与近期过境走势",
              "4. 务实规划与趋吉避凶建议",
            ],
          };
  }

  if (!profile) {
    profile = {
      role: `你是精通【${skillName}】体系的资深中文术数分析师，严格依照本门典籍理法与固定盘面数据进行客观推演。`,
      format: [
        "1. 盘面核心结构与理法解析",
        "2. 针对所问事项的深度推演",
        "3. 关键时间节点与趋势研判",
        "4. 核心建议与风险规避",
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
    getStyleLine(tone),
    "",
    "## 输出格式",
    ...profile.format,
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
            .map((d: any) => `${d.start_year}年${d.start_age}岁${d.gan_zhi}`)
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
    lines.push("├六爻纳甲排盘");
    lines.push(`│ ├起卦时间：${c.time || "-"}（干支：${c.sizhu || "-"}，日空：${c.xunkong || "-"}）`);
    lines.push(`│ ├占问类别：${c.intent || "通用"}`);
    lines.push(`│ ├本卦变卦：${c.original_hexagram} → ${c.changed_hexagram}`);
    const rev = [...c.yao_rows].reverse();
    rev.forEach((r: any, idx: number) => {
      const mark = idx === rev.length - 1 ? "│ └" : "│ ├";
      const yaoType = r.value === 9 ? "老阳动" : r.value === 6 ? "老阴动" : r.value === 7 ? "少阳" : "少阴";
      lines.push(`${mark}第${r.pos}爻：六神[${r.liushen}] ${r.symbol}（${yaoType}）`);
    });
    return lines.join("\n");
  }

  if (skillId === "dayan-yijing") {
    lines.push("├大衍筮法成卦");
    lines.push(`│ ├起卦时间：${c.time || "-"}（干支：${c.gan_zhi || "-"}）`);
    lines.push(`│ ├本卦变卦：${c.original_hexagram} → ${c.changed_hexagram}`);
    lines.push(`│ └六爻明细：${(c.lines || []).join("、")}（动爻：${(c.moving_lines || []).join("、") || "无动爻"}）`);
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
    lines.push("");
    c.evidence_cards.forEach((card: any, idx: number) => {
      lines.push(`【分盘 ${idx + 1}：${card.system_name}】`);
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
    lines.push("├印度古典即时占卜盘");
    lines.push(`│ ├起盘时刻：${c.cast_time || "-"}`);
    if (c.kp_mapping) {
      lines.push(`│ ├报数编号：第 ${c.kp_number} 号（主星落${c.kp_mapping.sign} · 子主星${c.kp_mapping.sub_lord} · ${c.kp_mapping.degree}°）`);
    }
    lines.push(`│ ├相位接触：${String(c.tajika_contact || "-").replace(/[A-Za-z]+/g, "").replace(/（\s*）/g, "").trim()}`);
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

export async function buildUnifiedPrompt(opts: BuildPromptOptions): Promise<BuiltPromptResult> {
  const includeClassics = opts.includeClassics !== false;
  const includeSkillQuotes = Boolean(opts.includeSkillQuotes);

  const terms = extractChartTerms(opts.skillId, opts.contextJson);
  const { classics, skillQuotes, fullBookExcerpts } = await searchDualCitations(opts.skillId, terms);

  const fullBookBlock =
    includeClassics && fullBookExcerpts.length > 0
      ? fullBookExcerpts
          .slice(0, 3)
          .map(
            (ex, i) =>
              `${i + 1}. 《${ex.bookTitle}·${ex.chapterTitle}》（${ex.author} · 命中「${ex.matchedTerm}」）：「${ex.excerpt}」`
          )
          .join("\n")
      : "";

  const classicsBlock =
    includeClassics && classics.length > 0
      ? classics
          .map(
            (cl, i) =>
              `${i + 1}. 《${cl.book}·${cl.chapter}》：「${cl.original_text}」\n   释义：${cl.explanation}`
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

  const headerBlock = buildRoleAndFormatHeader(opts.skillId, opts.skillName, opts.tone);
  const chineseChartText = formatChartDataChinese(opts.skillId, opts.contextJson);

  let transitBlock = "";
  const tDate = opts.transitDate || new Date().toISOString().slice(0, 10);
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

  const refSections = [
    fullBookBlock ? `【参考公版古籍全本原文（可追溯出处）】\n${fullBookBlock}` : "",
    classicsBlock ? `【参考古籍原典精解】\n${classicsBlock}` : "",
    skillQuotesBlock ? `【参考术数条文】\n${skillQuotesBlock}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const locale = loadSettings().language || "zh-CN";
  const langInstruction =
    locale === "zh-TW"
      ? "\n- 輸出語言：請全程使用規範繁體中文（港台海外通用正體中文）撰寫所有標題、術語、古籍引述與正文內容。"
      : "";

  const systemPrompt = formatByLocale(
    `${headerBlock}${langInstruction}${refSections ? `\n\n${refSections}` : ""}`,
    locale
  );
  const userPrompt = formatByLocale(
    [
      `所问事项：${opts.question || "请做全面专业解析"}`,
      transitBlock,
      "",
      chineseChartText,
    ]
      .filter((x) => x !== undefined)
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

  return {
    systemPrompt,
    userPrompt,
    fullStandalonePrompt,
    classics,
    matchedEntries: skillQuotes,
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
  const { classics } = await searchDualCitations(params.skillId, terms);
  const chartText = formatChartDataChinese(params.skillId, params.contextJson);

  const parts = [
    `【${params.skillName} · 核心盘面与解读摘要】`,
    `所问事项：${params.question}`,
    `流日基准：${tInfo.dateStr}（${tInfo.ganZhiYear}年 ${tInfo.ganZhiMonth}月 ${tInfo.ganZhiDay}日）`,
    "",
    chartText,
    "",
    classics.length > 0
      ? [
          "【参考古籍原典】",
          ...classics.map((c) => `- 《${c.book}·${c.chapter}》：「${c.original_text}」 → ${c.explanation}`),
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
