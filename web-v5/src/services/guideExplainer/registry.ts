import {
  getFullBookProvenanceInfo,
  searchDualCitations,
  type FullBookExcerpt,
} from "../knowledgeIndex";
import type { PromptAttachedItem } from "../../types";
import {
  GUIDED_EXPLAINER_AVAILABLE_SKILL_IDS,
  S6_C1_PILOT_SKILL_IDS,
  type GuidedExplainerSkillId,
  type GuidedModuleSpec,
  type GuidedPilotFocus,
  type GuidedPilotFocusDetail,
  type GuidedPilotOverview,
  type S6C1PilotSkillId,
} from "./types";
import { detectPilotQuestionIntent, INTENT_LABELS } from "./shared";
import {
  extractBaziPilotFocuses,
  extractLiuyaoPilotFocuses,
  extractQimenPilotFocuses,
  extractTarotPilotFocuses,
  extractWesternAstroPilotFocuses,
  extractZiweiPilotFocuses,
} from "./extractors/pilots";
import {
  extractDayanYijingFocuses,
  extractJinkoujueFocuses,
  extractLianshanFocuses,
  extractLiurenFocuses,
  extractMeihuaFocuses,
  extractQizhengFocuses,
  extractTaiyiFocuses,
  extractXiaoliurenFocuses,
} from "./extractors/chineseDivination";
import {
  extractHeluoFocuses,
  extractLingqijingFocuses,
  extractXiuyaoHehunFocuses,
  extractXuankongFocuses,
  extractZeriFocuses,
} from "./extractors/easternSystems";
import {
  extractCeziFocuses,
  extractHuangjiGuiceFocuses,
  extractHuangjiJingshiFocuses,
  extractXiaochengtuFocuses,
  extractYanqinFocuses,
  extractYapaiFocuses,
} from "./extractors/rareTreasury";
import {
  extractVedicCalculatorFocuses,
  extractVedicCareerFocuses,
  extractVedicCoreFocuses,
  extractVedicLoveFocuses,
  extractVedicPrashnaFocuses,
  extractVedicReaderFocuses,
  extractVedicRectifierFocuses,
  extractVedicSynastryFocuses,
} from "./extractors/vedicSystems";
import {
  extractGeomancyFocuses,
  extractHumanDesignFocuses,
  extractKanxiangFocuses,
  extractLenormandFocuses,
  extractMayanFocuses,
  extractNumerologyFocuses,
  extractRunesFocuses,
} from "./extractors/worldAndVisual";

const PILOT_SET = new Set<string>(S6_C1_PILOT_SKILL_IDS);
const AVAILABLE_SET = new Set<string>(GUIDED_EXPLAINER_AVAILABLE_SKILL_IDS);

export function isS6C1PilotSkill(skillId: string): skillId is S6C1PilotSkillId {
  return PILOT_SET.has(skillId);
}

export function isGuidedExplainerSkill(skillId: string): skillId is GuidedExplainerSkillId {
  return AVAILABLE_SET.has(skillId);
}

const VERBATIM_BOOK_NOTE =
  "本模块优先定位本体系公版原文（完整度与待校边界逐条标注），并与整理释义严格分层；无可靠出处时诚实标缺。";
const DIGEST_ONLY_NOTE =
  "本模块本地仅提供本体系整理词条与译介释义（非原书逐字古籍原文），已与古籍原文严格分层，绝不冒充古文引文。";
const PROJECT_RULE_ONLY_NOTE =
  "本模块本地无公版古籍逐字原文（古籍层严格返回 0 条），仅展示字段触发的项目整理规则（非古籍原典），严禁伪造原书出处。";

export const GUIDED_MODULE_SPECS: Readonly<Record<GuidedExplainerSkillId, GuidedModuleSpec>> = {
  // ===== S6-C.1 六试点 =====
  bazi: {
    skillId: "bazi",
    stage: "S6-C.1",
    purpose: "个人本命长期特质与有效大运流年分析",
    uiEntry: "ChartFormScreen -> baziZiweiEngine.ts",
    engineSource: "src/engines/baziZiweiEngine.ts",
    fieldPaths: ["bazi.day_master", "bazi.pillars.{year,month,day,hour}", "bazi.relations"],
    glossaryKeys: ["日主", "月令", "正官", "七杀", "正财", "偏财", "地支六冲", "地支六合"],
    applicableConditions: "需合法天干日主、地支月令或合法十神/冲合关系；严格男女命隔离。",
    noDataHandling: "空壳、非法干支/十神或跨体系盘面返回 0 重点，不编造。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: VERBATIM_BOOK_NOTE,
    extract: extractBaziPilotFocuses,
  },
  ziwei: {
    skillId: "ziwei",
    stage: "S6-C.1",
    purpose: "个人本命十二宫格局与生年四化分析",
    uiEntry: "ChartFormScreen -> baziZiweiEngine.ts",
    engineSource: "src/engines/baziZiweiEngine.ts",
    fieldPaths: ["ziwei.palaces[].major_stars", "ziwei.birth_mutagens[]", "ziwei.five_elements_class"],
    glossaryKeys: ["命宫", "命无正曜", "官禄宫", "财帛宫", "夫妻宫", "生年四化", "三方四正", "五行局"],
    applicableConditions: "仅显式空数组 major_stars=[] 才判命无正曜；缺字段/脏项不伪造。",
    noDataHandling: "缺失或非法主星/四化/五行局跳过，保留原始数组索引。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: VERBATIM_BOOK_NOTE,
    extract: extractZiweiPilotFocuses,
  },
  "liuyao-divination": {
    skillId: "liuyao-divination",
    stage: "S6-C.1",
    purpose: "单一具体事件六爻问卜与动变取用",
    uiEntry: "CastScreen -> divinationEngine.ts",
    engineSource: "src/engines/divinationEngine.ts",
    fieldPaths: ["original_hexagram", "changed_hexagram", "moving_lines", "yao_rows[]", "sizhu", "xunkong"],
    glossaryKeys: ["本卦", "变卦", "动爻", "静卦", "世爻", "应爻", "用神", "旬空", "月建日辰"],
    applicableConditions: "仅显式 moving_lines=[] 才判静卦；不套用本命六领域与五年大运。",
    noDataHandling: "缺失 moving_lines 或全非法值不伪造静卦/动爻，不补缺失世应。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: VERBATIM_BOOK_NOTE,
    extract: extractLiuyaoPilotFocuses,
  },
  "qimen-forecast": {
    skillId: "qimen-forecast",
    stage: "S6-C.1",
    purpose: "时家奇门九宫八门九星八神单事筹谋",
    uiEntry: "CastScreen -> divinationEngine.ts",
    engineSource: "src/engines/divinationEngine.ts",
    fieldPaths: ["dun", "jieqi", "palaces[].{palace,men,xing,shen}"],
    glossaryKeys: ["阴阳遁", "值符", "开门", "生门", "六合", "天芮"],
    applicableConditions: "仅接收合法阴阳遁1–9局、24节气及合法门星神；按提问定位用神宫。",
    noDataHandling: "不编造宫名、值符宫或'-'占位，保留原始 palaces 索引。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: VERBATIM_BOOK_NOTE,
    extract: extractQimenPilotFocuses,
  },
  "western-astro": {
    skillId: "western-astro",
    stage: "S6-C.1",
    purpose: "回归黄道本命星盘与核心紧相位分析",
    uiEntry: "ChartFormScreen -> astroEngine.ts",
    engineSource: "src/engines/astroEngine.ts",
    fieldPaths: ["natal_planets[].{name,sign,degree,longitude,house}", "natal_aspects[]"],
    glossaryKeys: ["太阳", "月亮", "上升", "水星", "金星", "火星", "木星", "土星", "合相", "冲相", "刑相", "拱相"],
    applicableConditions: "保留合法 0.0° 与 orb=0；拒绝 NaN/越界宫位；不含中文公版古籍。",
    noDataHandling: "空壳或非法星座/相位跳过，保留原始数组索引。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: DIGEST_ONLY_NOTE,
    extract: extractWesternAstroPilotFocuses,
  },
  tarot: {
    skillId: "tarot",
    stage: "S6-C.1",
    purpose: "78 张离线韦特塔罗即时事件与心境脉络梳理",
    uiEntry: "TarotScreen -> tarotEngine.ts",
    engineSource: "src/engines/tarotEngine.ts",
    fieldPaths: ["cards[].{name_zh,orientation,position,is_major,suit}", "seed"],
    glossaryKeys: ["大阿卡纳", "小阿卡纳", "正位", "逆位", "权杖", "圣杯", "宝剑", "星币"],
    applicableConditions: "保留合法 seed=0；严禁虚构正逆位、牌位、牌组属性与锁定种子。",
    noDataHandling: "空牌/空白牌名跳过且保留后续有效牌原始索引。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: DIGEST_ONLY_NOTE,
    extract: extractTarotPilotFocuses,
  },

  // ===== S6-C.2 其余 34 个可用术数 =====
  "qizheng-siyu": {
    skillId: "qizheng-siyu",
    stage: "S6-C.2",
    purpose: "古典七政四余立命宫度与十一曜入宿本命分析",
    uiEntry: "ChartFormScreen -> qizhengEngine.ts",
    engineSource: "src/engines/qizhengEngine.ts",
    fieldPaths: ["ming_branch", "ming_mansion", "eleven_bodies[].{name,palace,mansion,longitude,retrograde}"],
    glossaryKeys: ["立命宫位", "二十八宿", "七政四余"],
    applicableConditions: "需合法地支立命宫、28宿或有效十一曜字段；不含通用十年大运。",
    noDataHandling: "非法宫位/星宿/越界黄经跳过，保留合法 0.0° 与原始索引。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: VERBATIM_BOOK_NOTE,
    extract: extractQizhengFocuses,
  },
  "dayan-yijing": {
    skillId: "dayan-yijing",
    stage: "S6-C.2",
    purpose: "《系辞》四营十八变古法起卦与卦爻辞参详",
    uiEntry: "CastScreen -> divinationEngine.ts",
    engineSource: "src/engines/divinationEngine.ts",
    fieldPaths: ["original_hexagram", "changed_hexagram", "moving_lines", "lines", "gan_zhi"],
    glossaryKeys: ["四营十八变", "本卦", "变卦", "动爻", "静卦"],
    applicableConditions: "仅显式 moving_lines=[] 判静卦；仅接收 6..9 合法爻值。",
    noDataHandling: "缺失或非法动爻不伪造静卦/动爻，不注入命理运限。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: VERBATIM_BOOK_NOTE,
    extract: extractDayanYijingFocuses,
  },
  "lianshan-yi": {
    skillId: "lianshan-yi",
    stage: "S6-C.2",
    purpose: "艮首古易象数止蓄与转折点参考",
    uiEntry: "CastScreen -> divinationEngine.ts",
    engineSource: "src/engines/divinationEngine.ts",
    fieldPaths: ["hexagram", "upper", "lower", "moving_line"],
    glossaryKeys: ["艮首古易", "本卦", "动爻"],
    applicableConditions: "诚实注明先秦《连山》原典散佚；仅接收合法八卦与 1..6 动爻。",
    noDataHandling: "缺卦名及非法上下卦返回 0 重点，绝不伪造先秦原典。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: "先秦《连山》原典已佚，本地仅对照公版《周易》卦象参考，严禁伪造先秦古文。",
    extract: extractLianshanFocuses,
  },
  "meihua-yishu": {
    skillId: "meihua-yishu",
    stage: "S6-C.2",
    purpose: "体用生克与本互变卦快速单事占断",
    uiEntry: "CastScreen -> divinationEngine.ts",
    engineSource: "src/engines/divinationEngine.ts",
    fieldPaths: ["original", "mutual_hu", "changed", "moving_line", "ti_trigram", "yong_trigram", "relation"],
    glossaryKeys: ["体用生克", "本卦", "互卦", "变卦", "动爻"],
    applicableConditions: "验证体用八卦与五行合法性；聚焦单次事件，不注入大运。",
    noDataHandling: "缺本卦与有效体用返回 0 重点，非法动爻不显示。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: VERBATIM_BOOK_NOTE,
    extract: extractMeihuaFocuses,
  },
  "xiaoliuren-divination": {
    skillId: "xiaoliuren-divination",
    stage: "S6-C.2",
    purpose: "六宫掌诀（大安至空亡）轻量即时速占",
    uiEntry: "CastScreen -> divinationEngine.ts",
    engineSource: "src/engines/divinationEngine.ts",
    fieldPaths: ["final.{name,element,nature,summary}", "steps[].name"],
    glossaryKeys: ["小六壬六宫"],
    applicableConditions: "仅接收合法六宫名；聚焦当下单次小事。",
    noDataHandling: "非法宫名或空壳跳过，保留原始 steps 索引。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: VERBATIM_BOOK_NOTE,
    extract: extractXiaoliurenFocuses,
  },
  "liuren-skill": {
    skillId: "liuren-skill",
    stage: "S6-C.2",
    purpose: "大六壬过中气月将加时与三传人事脉络推演",
    uiEntry: "CastScreen -> divinationEngine.ts",
    engineSource: "src/engines/divinationEngine.ts",
    fieldPaths: ["ri_gan_zhi", "yue_jiang", "shi_chen", "san_chuan[]", "sizhu"],
    glossaryKeys: ["三传", "月将加时"],
    applicableConditions: "仅接收合法干支与十二地支三传；聚焦单次事体演变。",
    noDataHandling: "非法地支/空壳跳过，保留原始三传索引。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: VERBATIM_BOOK_NOTE,
    extract: extractLiurenFocuses,
  },
  "taiyi-skill": {
    skillId: "taiyi-skill",
    stage: "S6-C.2",
    purpose: "太乙积年与主客算年度宏观大势推演",
    uiEntry: "CastScreen -> divinationEngine.ts",
    engineSource: "src/engines/divinationEngine.ts",
    fieldPaths: ["year", "ji_nian", "ju_shu", "zhu_suan", "ke_suan", "zhu_ke"],
    glossaryKeys: ["主客算", "太乙积年"],
    applicableConditions: "仅论宏观年份态势，不替代个人微观本命；保留合法主客算 0。",
    noDataHandling: "非法年份/越界局数不展示，绝不虚构个人运限。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: VERBATIM_BOOK_NOTE,
    extract: extractTaiyiFocuses,
  },
  jinkoujue: {
    skillId: "jinkoujue",
    stage: "S6-C.2",
    purpose: "大六壬金口诀四位立课与用爻单事速断",
    uiEntry: "NewSystemsScreen -> jinkoujueEngine.ts",
    engineSource: "src/engines/chinese/jinkoujueEngine.ts",
    fieldPaths: ["four_positions[].{position,symbol,element}", "yong_yao", "yue_jiang", "relations[]"],
    glossaryKeys: ["课体用爻", "四位立课"],
    applicableConditions: "仅接收合法四位（人元/贵神/将神/地分）与实有生克关系。",
    noDataHandling: "非法位名或空壳跳过，保留原始 four_positions 索引。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: VERBATIM_BOOK_NOTE,
    extract: extractJinkoujueFocuses,
  },
  "xuankong-feixing": {
    skillId: "xuankong-feixing",
    stage: "S6-C.2",
    purpose: "玄空飞星实测坐向、元运三盘与流年飞星环境分析",
    uiEntry: "NewSystemsScreen -> xuankongEngine.ts",
    engineSource: "src/engines/chinese/xuankongEngine.ts",
    fieldPaths: ["period", "sitting_mountain", "facing_mountain", "pattern", "year", "palaces[]"],
    glossaryKeys: ["三元九运", "飞星格局", "流年飞星"],
    applicableConditions: "须依实测元运与二十四山坐向，严禁默认九运午向；不混入个人本命。",
    noDataHandling: "非法元运/坐向/星数跳过，保留原始 palaces 索引。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: VERBATIM_BOOK_NOTE,
    extract: extractXuankongFocuses,
  },
  lingqijing: {
    skillId: "lingqijing",
    stage: "S6-C.2",
    purpose: "《灵棋经》十二棋三才 125 卦单事古占",
    uiEntry: "NewSystemsScreen -> lingqijingEngine.ts",
    engineSource: "src/engines/chinese/lingqijingEngine.ts",
    fieldPaths: ["hex_name", "hex_index", "grade", "code", "tiers[].{label,count}", "verse"],
    glossaryKeys: ["灵棋三才"],
    applicableConditions: "保留合法 0 枚棋子计数（如 0-0-0 纯阴潜藏卦）；聚焦单事。",
    noDataHandling: "非法序号/越界棋数跳过，保留原始 tiers 索引。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: VERBATIM_BOOK_NOTE,
    extract: extractLingqijingFocuses,
  },
  "heluo-lishu": {
    skillId: "heluo-lishu",
    stage: "S6-C.2",
    purpose: "河洛天地数先天/后天命卦与当年流年卦",
    uiEntry: "NewSystemsScreen -> heluoEngine.ts",
    engineSource: "src/engines/chinese/heluoEngine.ts",
    fieldPaths: ["pre_hex", "post_hex", "yuan_tang_yao", "tian_sum", "di_sum", "annual_hex", "target_year"],
    glossaryKeys: ["先天命卦", "元堂动爻", "后天命卦"],
    applicableConditions: "诚实标缺《河洛理数》公版全本，仅对照《周易》；不强开十年大运。",
    noDataHandling: "空壳或非法年份返回 0 重点，不以《皇极经世书》替代。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: "《河洛理数》公版全本已诚实标缺，本地仅对照公版《周易》卦爻原典与整理释义，绝不以他书冒充。",
    extract: extractHeluoFocuses,
  },
  "xiuyao-hehun": {
    skillId: "xiuyao-hehun",
    stage: "S6-C.2",
    purpose: "《宿曜经》双人二十七宿本命宿关系对照",
    uiEntry: "NewSystemsScreen -> xiuyaoHehunEngine.ts",
    engineSource: "src/engines/chinese/xiuyaoHehunEngine.ts",
    fieldPaths: ["person_a.mansion", "person_b.mansion", "relation.{type,distance,score,summary}"],
    glossaryKeys: ["宿曜六关系", "本命宿"],
    applicableConditions: "保留合法 0 分边界；专看双人关系，不输出个人六领域。",
    noDataHandling: "非法宿名或空壳返回 0 重点。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: VERBATIM_BOOK_NOTE,
    extract: extractXiuyaoHehunFocuses,
  },
  "zeri-huangli": {
    skillId: "zeri-huangli",
    stage: "S6-C.2",
    purpose: "建除黄黑道与二十八宿事项吉日筛选",
    uiEntry: "NewSystemsScreen -> zeriEngine.ts",
    engineSource: "src/engines/chinese/zeriEngine.ts",
    fieldPaths: ["event_type", "date_range", "top_days[].{date,zhixing,tianshen,chong_sha,score,grade}"],
    glossaryKeys: ["建除十二神", "黄黑道值神", "冲煞"],
    applicableConditions: "不将目标日期当出生时间；保留合法 0 分；注明《协纪辨方书》卷目齐缺排表。",
    noDataHandling: "非法日期跳过，保留原始 top_days 索引。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: "可对照本地《协纪辨方书》（公版原文·卷目齐全缺卷20–31逐日排表）与《玉匣记》全本原文。",
    extract: extractZeriFocuses,
  },
  xiaochengtu: {
    skillId: "xiaochengtu",
    stage: "S6-C.2",
    purpose: "霍斐然《周易小成图》洛书九宫与阖辟往来四象问事",
    uiEntry: "NewSystemsScreen -> xiaochengtuEngine.ts",
    engineSource: "src/engines/chinese/xiaochengtuEngine.ts",
    fieldPaths: ["palaces[].{luoshu,palace_name,heaven_trigram,hepi,wx_relation}", "ben_gua", "moving_lines"],
    glossaryKeys: ["洛书九宫", "阖辟往来", "本卦", "动爻", "静卦"],
    applicableConditions: "保留四象合法 0 计数；缺失 moving_lines 不伪造静卦。",
    noDataHandling: "非法洛书数/八卦/四象跳过，保留原始 palaces 索引。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: "公版原典仅引《周易·说卦传》《系辞上》核验原句，九宫四象细则严格标注为项目整理规则（非古籍原典）。",
    extract: extractXiaochengtuFocuses,
  },
  "yapai-shenshu": {
    skillId: "yapai-shenshu",
    stage: "S6-C.2",
    purpose: "32 扇天九骨牌上中下三副成副单事占测",
    uiEntry: "NewSystemsScreen -> yapaiEngine.ts",
    engineSource: "src/engines/chinese/yapaiEngine.ts",
    fieldPaths: ["formed_count", "overall_grade", "total_dots", "wen_count", "wu_count", "triads[]"],
    glossaryKeys: ["天九骨牌成副"],
    applicableConditions: "保留合法 0 成副 / 0 文牌 / 0 武牌；绝不伪造 125 签原诗。",
    noDataHandling: "越界数值或非法副格跳过，保留原始 triads 索引。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: PROJECT_RULE_ONLY_NOTE,
    extract: extractYapaiFocuses,
  },
  "huangji-jingshi": {
    skillId: "huangji-jingshi",
    stage: "S6-C.2",
    purpose: "邵雍《皇极经世书》元会运世与年度值年卦宏观周期",
    uiEntry: "NewSystemsScreen -> huangjiJingshiEngine.ts",
    engineSource: "src/engines/chinese/huangjiJingshiEngine.ts",
    fieldPaths: ["target_year", "year_gua", "shi_gua", "xun_gua", "hui", "epoch_meta.range_warning"],
    glossaryKeys: ["值年卦", "元会运世"],
    applicableConditions: "透传越界年份 range_warning；仅论宏观气候，不替代个人生辰。",
    noDataHandling: "空壳或非法年份返回 0 重点。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: VERBATIM_BOOK_NOTE,
    extract: extractHuangjiJingshiFocuses,
  },
  "huangji-guice": {
    skillId: "huangji-guice",
    stage: "S6-C.2",
    purpose: "太玄干支数与《系辞》大衍轨策数理推演",
    uiEntry: "NewSystemsScreen -> huangjiGuiceEngine.ts",
    engineSource: "src/engines/chinese/huangjiGuiceEngine.ts",
    fieldPaths: ["ce_shu", "gui_shu", "heaven_sum", "earth_sum", "yang_yao", "yin_yao", "upper_gua", "lower_gua"],
    glossaryKeys: ["大衍策数", "太玄数"],
    applicableConditions: "保留合法 yang_yao=0 / yin_yao=0；诚实标缺《声音唱和图》古音表。",
    noDataHandling: "越界策数/轨数或非法八卦返回 0 重点。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: "可对照公版《周易·系辞上》原文与项目整理规则，《声音唱和图》古音表已明确标缺。",
    extract: extractHuangjiGuiceFocuses,
  },
  yanqin: {
    skillId: "yanqin",
    stage: "S6-C.2",
    purpose: "二十八宿七曜值日宿日禽、时禽、翻禽与倒将主客生克",
    uiEntry: "NewSystemsScreen -> yanqinEngine.ts",
    engineSource: "src/engines/chinese/yanqinEngine.ts",
    fieldPaths: ["day_mansion", "hour_mansion", "fanqin_mansion", "daojiang_mansion", "host_guest_relation", "is_daytime"],
    glossaryKeys: ["日禽时禽", "二十八宿"],
    applicableConditions: "缺失 is_daytime 时绝不伪造昼占/夜占；仅接收合法 28 宿全名。",
    noDataHandling: "非法宿名或空壳返回 0 重点；古籍层固定返回 0 条。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: PROJECT_RULE_ONLY_NOTE,
    extract: extractYanqinFocuses,
  },
  cezi: {
    skillId: "cezi",
    stage: "S6-C.2",
    purpose: "1–4 汉字传统测字与程省十法、已核笔画梅花字卦",
    uiEntry: "NewSystemsScreen -> ceziEngine.ts",
    engineSource: "src/engines/chinese/ceziEngine.ts",
    fieldPaths: ["characters", "char_details[].{char,stroke_verified,kangxi_strokes}", "meihua_mapping"],
    glossaryKeys: ["程省十法", "体用生克"],
    applicableConditions: "未收录生僻字绝不猜测笔画或硬起梅花字卦。",
    noDataHandling: "非汉字/空壳跳过，保留原始 char_details 索引。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: "可对照《测字秘牒·卷一·装头测法》核验原句与 6 条项目整理规则，未收录生僻字绝不猜算笔画。",
    extract: extractCeziFocuses,
  },
  "vedic-calculator": {
    skillId: "vedic-calculator",
    stage: "S6-C.2",
    purpose: "吠陀恒星黄道 D1/D9 星盘与已核验大运计算导览",
    uiEntry: "ChartFormScreen -> vedicEngine.ts",
    engineSource: "src/engines/vedicEngine.ts",
    fieldPaths: ["chart_a.lagna_ascendant", "chart_a.planets", "chart_a.vimshottari_dasha[]"],
    glossaryKeys: ["恒星黄道", "上升点Lagna", "月亮星宿Nakshatra", "九分盘D9", "Vimshottari大运"],
    applicableConditions: "保留合法 0.0°；仅合法整数区间大运才展示，绝不编造缺档年份。",
    noDataHandling: "空壳、Prashna 盘或非法星座返回 0 重点。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: DIGEST_ONLY_NOTE,
    extract: extractVedicCalculatorFocuses,
  },
  "vedic-core": {
    skillId: "vedic-core",
    stage: "S6-C.2",
    purpose: "吠陀本命全盘性格、星宿与已核验主运导览",
    uiEntry: "ChartFormScreen -> vedicEngine.ts",
    engineSource: "src/engines/vedicEngine.ts",
    fieldPaths: ["chart_a.lagna_ascendant", "chart_a.planets", "chart_a.vimshottari_dasha[]"],
    glossaryKeys: ["恒星黄道", "上升点Lagna", "月亮星宿Nakshatra", "九分盘D9", "Vimshottari大运"],
    applicableConditions: "按提问意图提权对应主星；无有效大运不强推年份。",
    noDataHandling: "空壳、Prashna 盘或非法星座返回 0 重点。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: DIGEST_ONLY_NOTE,
    extract: extractVedicCoreFocuses,
  },
  "vedic-career": {
    skillId: "vedic-career",
    stage: "S6-C.2",
    purpose: "吠陀事业与财富专题聚焦（土星/木星/太阳与有效大运）",
    uiEntry: "ChartFormScreen -> vedicEngine.ts",
    engineSource: "src/engines/vedicEngine.ts",
    fieldPaths: ["chart_a.lagna_ascendant", "chart_a.planets.{saturn,jupiter,sun}", "chart_a.vimshottari_dasha[]"],
    glossaryKeys: ["恒星黄道", "上升点Lagna", "九分盘D9", "Vimshottari大运"],
    applicableConditions: "严格限定事业财富专题，不扩写无关感情/子女领域。",
    noDataHandling: "空壳或非法字段返回 0 重点。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: DIGEST_ONLY_NOTE,
    extract: extractVedicCareerFocuses,
  },
  "vedic-love": {
    skillId: "vedic-love",
    stage: "S6-C.2",
    purpose: "吠陀感情与婚姻专题聚焦（金星/木星/月亮与 D9 婚姻盘）",
    uiEntry: "ChartFormScreen -> vedicEngine.ts",
    engineSource: "src/engines/vedicEngine.ts",
    fieldPaths: ["chart_a.lagna_ascendant", "chart_a.planets.{venus,jupiter,moon}", "chart_a.vimshottari_dasha[]"],
    glossaryKeys: ["恒星黄道", "月亮星宿Nakshatra", "九分盘D9", "Vimshottari大运"],
    applicableConditions: "严格限定情感专题，不强行输出无关领域。",
    noDataHandling: "空壳或非法字段返回 0 重点。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: DIGEST_ONLY_NOTE,
    extract: extractVedicLoveFocuses,
  },
  "vedic-prashna": {
    skillId: "vedic-prashna",
    stage: "S6-C.2",
    purpose: "印度即时卜卦（古典 Tajika 与 KP 1–249 报数严格隔离）",
    uiEntry: "VedicPrashnaScreen -> prashnaEngine.ts & kp249Engine.ts",
    engineSource: "src/engines/vedic/prashnaEngine.ts",
    fieldPaths: ["kp_number", "kp_mapping", "instant_ascendant", "tajika_contact", "chart_a", "timing_7_days[]"],
    glossaryKeys: ["Tajika入相", "KP报数上升", "KP子主星", "上升点Lagna"],
    applicableConditions: "古典与 KP249 彻底隔离；报数上升与即时上升分列；绝不出现大运许可。",
    noDataHandling: "非 1..249 报数或空壳返回 0 重点。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: "古典模式匹配《五十六颂》整理词条；KP 1–249 仅展示项目整理规则（0 古籍引文），两者严格隔离。",
    extract: extractVedicPrashnaFocuses,
  },
  "vedic-synastry": {
    skillId: "vedic-synastry",
    stage: "S6-C.2",
    purpose: "双人恒星盘月亮星宿、上升与金星互动对照",
    uiEntry: "ChartFormScreen -> vedicEngine.ts",
    engineSource: "src/engines/vedicEngine.ts",
    fieldPaths: ["chart_a.{lagna_ascendant,planets}", "chart_b.{lagna_ascendant,planets}"],
    glossaryKeys: ["月亮星宿Nakshatra", "上升点Lagna", "恒星黄道", "九分盘D9"],
    applicableConditions: "必须同时具备合法 chart_a 与 chart_b，缺一方不编造伴侣数据。",
    noDataHandling: "单盘、空壳或非法字段返回 0 重点。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: DIGEST_ONLY_NOTE,
    extract: extractVedicSynastryFocuses,
  },
  "vedic-rectifier": {
    skillId: "vedic-rectifier",
    stage: "S6-C.2",
    purpose: "结合过往真实事件时间线反推与校准模糊出生时刻（BTR）",
    uiEntry: "ChartFormScreen -> vedicEngine.ts",
    engineSource: "src/engines/vedicEngine.ts",
    fieldPaths: ["life_events", "chart_a.lagna_ascendant", "chart_a.vimshottari_dasha[]"],
    glossaryKeys: ["生时校准BTR", "上升点Lagna", "九分盘D9", "Vimshottari大运"],
    applicableConditions: "侧重以已发生事件反核候补上升与大运，不做盲目未来预测。",
    noDataHandling: "无盘面且无事件线返回 0 重点。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: DIGEST_ONLY_NOTE,
    extract: extractVedicRectifierFocuses,
  },
  "vedic-reader": {
    skillId: "vedic-reader",
    stage: "S6-C.2",
    purpose: "外部吠陀星盘截图视觉识图核验边界说明",
    uiEntry: "ChartFormScreen -> analyzeVedicImageDirect",
    engineSource: "src/screens/ChartFormScreen.tsx",
    fieldPaths: ["source", "chart_a"],
    glossaryKeys: ["视觉识图边界", "上升点Lagna", "月亮星宿Nakshatra", "九分盘D9"],
    applicableConditions: "仅在真实 uploaded_chart_image 或结构化 chart_a 存在时展示核验清单，不臆造度数。",
    noDataHandling: "空壳或跨体系盘面返回 0 重点。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: DIGEST_ONLY_NOTE,
    extract: extractVedicReaderFocuses,
  },
  lenormand: {
    skillId: "lenormand",
    stage: "S6-C.2",
    purpose: "36 张古典雷诺曼牌相邻连读与现实事件梳理",
    uiEntry: "NewSystemsScreen -> lenormandEngine.ts",
    engineSource: "src/engines/world/lenormandEngine.ts",
    fieldPaths: ["cards[].{num,name,polarity,position,keywords}", "overall_mood"],
    glossaryKeys: ["雷诺曼连读"],
    applicableConditions: "严禁串入塔罗或东方古籍；不虚构牌位或吉凶。",
    noDataHandling: "空牌/空白牌名跳过，保留原始 cards 索引。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: DIGEST_ONLY_NOTE,
    extract: extractLenormandFocuses,
  },
  runes: {
    skillId: "runes",
    stage: "S6-C.2",
    purpose: "24 枚古弗萨克北欧卢恩符文当下指引",
    uiEntry: "NewSystemsScreen -> runesEngine.ts",
    engineSource: "src/engines/world/runesEngine.ts",
    fieldPaths: ["runes[].{zh,name,glyph,aett,position,orientation,meaning}"],
    glossaryKeys: ["古弗萨克符文", "正位", "逆位"],
    applicableConditions: "缺失正逆位时绝不自行补全；尊重对称无逆位符文。",
    noDataHandling: "空壳或空白符名跳过，保留原始 runes 索引。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: DIGEST_ONLY_NOTE,
    extract: extractRunesFocuses,
  },
  geomancy: {
    skillId: "geomancy",
    stage: "S6-C.2",
    purpose: "中世纪 15 位地占盾牌盘（两证人/法官/调解人）单事判断",
    uiEntry: "NewSystemsScreen -> geomancyEngine.ts",
    engineSource: "src/engines/world/geomancyEngine.ts",
    fieldPaths: ["shield.{judge,reconciler,right_witness,left_witness}"],
    glossaryKeys: ["法官与调解人", "地占盾牌盘"],
    applicableConditions: "聚焦单次事件裁决，不套用本命大运。",
    noDataHandling: "空盾牌或空壳符象返回 0 重点。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: DIGEST_ONLY_NOTE,
    extract: extractGeomancyFocuses,
  },
  numerology: {
    skillId: "numerology",
    stage: "S6-C.2",
    purpose: "毕达哥拉斯主命数、九宫格连线与单年个人流年数",
    uiEntry: "NewSystemsScreen -> numerologyEngine.ts",
    engineSource: "src/engines/world/numerologyEngine.ts",
    fieldPaths: ["life_path", "master_number", "talent_numbers", "personal_year", "active_lines[]", "missing_numbers[]"],
    glossaryKeys: ["主命数", "毕达哥拉斯九宫格"],
    applicableConditions: "仅接收 1..9 主命/流年数与 11/22/33 大师数；不推演十年大运。",
    noDataHandling: "越界数字/空壳跳过，保留原始 active_lines 索引。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: DIGEST_ONLY_NOTE,
    extract: extractNumerologyFocuses,
  },
  "mayan-tzolkin": {
    skillId: "mayan-tzolkin",
    stage: "S6-C.2",
    purpose: "玛雅 13 月亮历 260 Kin 星系印记、图腾调性与波符觉察",
    uiEntry: "NewSystemsScreen -> mayanTzolkinEngine.ts",
    engineSource: "src/engines/world/mayanTzolkinEngine.ts",
    fieldPaths: ["kin", "kin_title", "seal", "tone", "wavespell"],
    glossaryKeys: ["星系印记Kin", "波符"],
    applicableConditions: "明确现代 Dreamspell 体系口径；仅接收 1..260 Kin 与 1..13 调性。",
    noDataHandling: "越界 Kin 或空壳返回 0 重点。",
    hasLocalVerbatimBooks: false,
    provenanceScopeNote: DIGEST_ONLY_NOTE,
    extract: extractMayanFocuses,
  },
  "human-design": {
    skillId: "human-design",
    stage: "S6-C.2",
    purpose: "人类图能量类型、人生策略、内在权威与 88° 太阳弧闸门",
    uiEntry: "NewSystemsScreen -> humanDesignEngine.ts",
    engineSource: "src/engines/world/humanDesignEngine.ts",
    fieldPaths: ["energy_type", "strategy", "authority", "life_profile", "gates.personality_sun", "defined_centers[]"],
    glossaryKeys: ["人类图能量类型", "内在权威与中心"],
    applicableConditions: "保留合法 defined_centers=[]（反映者）；不含长程流年大运。",
    noDataHandling: "空壳返回 0 重点，缺失 defined_centers 不伪造反映者。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: "可对照公版《周易》64 卦对应闸门及现代人类图整理词条（能量类型与九中心为离线简化推演）。",
    extract: extractHumanDesignFocuses,
  },
  "tenpai-kanxiang": {
    skillId: "tenpai-kanxiang",
    stage: "S6-C.2",
    purpose: "端侧隐私看相（面/手/骨/体）静态视觉特征标注讲解",
    uiEntry: "KanxiangScreen -> analyzeKanxiangDirect + kanxiangCanvas.ts",
    engineSource: "src/screens/KanxiangScreen.tsx",
    fieldPaths: ["type", "features[].{label,x,y,note}"],
    glossaryKeys: ["相术视觉标注"],
    applicableConditions: "保留合法 0 坐标；原图阅后即焚不落盘；不套用生辰运限。",
    noDataHandling: "未知看相类型且无有效特征标注返回 0 重点，保留原始 features 索引。",
    hasLocalVerbatimBooks: true,
    provenanceScopeNote: VERBATIM_BOOK_NOTE,
    extract: extractKanxiangFocuses,
  },
};

export function getGuidedModuleSpec(skillId: string): GuidedModuleSpec | null {
  if (!isGuidedExplainerSkill(skillId)) return null;
  return GUIDED_MODULE_SPECS[skillId];
}

export function listGuidedModuleSpecs(): GuidedModuleSpec[] {
  return GUIDED_EXPLAINER_AVAILABLE_SKILL_IDS.map((id) => GUIDED_MODULE_SPECS[id]);
}

/**
 * V5-S6-C.1 + C.2 全部 40 个可用术数动态重点提取（mingyu 与未知模块严格返回 null）
 */
export function extractGuidedPilotOverview(
  skillId: string,
  contextJson: Record<string, unknown> | undefined | null,
  question?: string
): GuidedPilotOverview | null {
  const spec = getGuidedModuleSpec(skillId);
  if (!spec) return null;
  const intent = detectPilotQuestionIntent(question);
  const ctx =
    contextJson && typeof contextJson === "object" && !Array.isArray(contextJson)
      ? contextJson
      : {};

  const focuses = spec.extract(ctx, question || "", intent);
  focuses.sort((a, b) => b.priority - a.priority);
  const topFocuses = focuses.slice(0, 6);

  return {
    skillId: spec.skillId,
    questionIntent: intent,
    questionIntentLabel: INTENT_LABELS[intent],
    focuses: topFocuses,
    emptyChartNotice:
      topFocuses.length === 0
        ? "当前盘面缺少可识别的结构化字段，已按「无据不编」原则不生成虚拟重点，也不强行拼凑古籍引文。"
        : undefined,
    provenanceScopeNote: spec.provenanceScopeNote,
  };
}

/**
 * 为选定的导游重点解析关联古籍、整理词条与项目整理规则（严格分层，无匹配绝不凑数）
 */
export async function resolveGuidedPilotFocusDetail(
  focus: GuidedPilotFocus,
  contextJson: Record<string, unknown> | undefined | null,
  question?: string
): Promise<GuidedPilotFocusDetail> {
  const dual = await searchDualCitations(focus.skillId, focus.searchTerms, {
    strict: true,
    contextJson: contextJson || {},
    question,
  });

  const verifiedOriginals = dual.classics.filter((c) => c.provenance_tier !== "compiled_reference_digest");
  const compiledDigests = dual.classics.filter((c) => c.provenance_tier === "compiled_reference_digest");
  const hasVerbatimOriginal = dual.fullBookExcerpts.length > 0 || verifiedOriginals.length > 0;
  const hasCompiledDigest = compiledDigests.length > 0;
  const hasProjectRules = dual.projectRules.length > 0;
  const matched = hasVerbatimOriginal || hasCompiledDigest || hasProjectRules;
  const firstFull = dual.fullBookExcerpts[0];

  let noMatchNotice: string | undefined;
  if (!matched) {
    noMatchNotice =
      "本地本体系书库暂未检索到与该重点直接同段对应的可靠原文或整理词条；已按「无依据宁缺勿滥」原则不硬配其他体系或无关段落。";
  } else if (!hasVerbatimOriginal && !hasCompiledDigest && hasProjectRules) {
    noMatchNotice =
      "本重点本地暂无公版古籍逐字原文或原典引文，仅展示字段触发的项目整理规则（非古籍原典），严禁冒充古籍引文。";
  } else if (!hasVerbatimOriginal && hasCompiledDigest) {
    noMatchNotice =
      "本重点本地暂无原书逐字公版原文，仅展示本体系整理词条与译介释义（非逐字古籍原文），严禁将其冒充为古籍原典引文。";
  }

  return {
    focus,
    matched,
    hasVerbatimOriginal,
    hasCompiledDigest,
    hasProjectRules,
    fullBookExcerpts: dual.fullBookExcerpts,
    verifiedOriginals,
    compiledDigests,
    skillQuotes: dual.skillQuotes,
    projectRules: dual.projectRules,
    noMatchNotice,
    jumpTarget: firstFull
      ? {
          bookId: firstFull.bookId,
          bookTitle: firstFull.bookTitle,
          chapterTitle: firstFull.chapterTitle,
          query: firstFull.matchedTerm || focus.searchTerms[0] || focus.label,
        }
      : undefined,
  };
}

export function formatPilotExcerptAttachItem(ex: FullBookExcerpt): PromptAttachedItem {
  const prov = getFullBookProvenanceInfo(ex);
  return {
    id: `classic_full_${ex.id}`,
    kind: "classic_quote",
    label: `[${prov.shortBadge}] 《${ex.bookTitle}》·${ex.chapterTitle}`,
    detail: ex.excerpt,
    source: `${ex.bookTitle}·${ex.chapterTitle}（${prov.excerptTag} / ${ex.edition || ex.author}）`,
  };
}
