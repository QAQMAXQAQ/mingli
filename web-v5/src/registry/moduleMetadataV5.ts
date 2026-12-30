import type { GuideQuestionCategoryId } from "../types";

export type PurposeGroupId =
  | "natal_long"
  | "event_divination"
  | "relationship"
  | "date_env"
  | "macro_rare"
  | "specialized_visual";

export type EvidenceTier =
  | "independent_external_benchmark"
  | "rule_check"
  | "visual_mock"
  | "pending_verification";

export type RecommendationStatus = "adapted" | "unadapted";

export interface ModuleV5Metadata {
  id: string;
  purpose: string;
  purposeGroup: PurposeGroupId;
  requiredInputs: string[];
  supportedTimeRange: string;
  knowledgeSource: string;
  evidenceTier: EvidenceTier;
  evidenceNote: string;
  scopeAndLimits: string;
  knownGaps: string;
  /** S3: 明确标记是否已适配离线自动推荐；未适配模块绝不自动推荐，但可在探索页查询与手动使用 */
  recommendationStatus?: RecommendationStatus;
  unadaptedReason?: string;
}

export interface GuideQuestionCategory {
  id: GuideQuestionCategoryId;
  label: string;
  shortDesc: string;
  sealChar: string;
  sampleQuestion: string;
  manualHint: string;
}

export const GUIDE_QUESTION_CATEGORIES: readonly GuideQuestionCategory[] = [
  {
    id: "love",
    label: "感情关系",
    shortDesc: "伴侣相处、关系契合与情感节点",
    sealChar: "缘",
    sampleQuestion: "我们最近在沟通节奏上有些分歧，想了解双方相处差异和接下来的磨合方向。",
    manualHint: "可手动前往探索页查看「关系合盘」或「事件问卜」类术数。",
  },
  {
    id: "career",
    label: "事业发展",
    shortDesc: "求职面试、岗位抉择与长期职业方向",
    sealChar: "业",
    sampleQuestion: "最近工作遇到瓶颈，想厘清近期变动机会以及未来几年的职业发展重心。",
    manualHint: "短期单一面试可手选占卜类术数，长期方向可手选本命类术数。",
  },
  {
    id: "immediate",
    label: "眼前事件",
    shortDesc: "具体事情的进展、时机与行动准备",
    sealChar: "机",
    sampleQuestion: "下周有一场重要沟通与签约，想了解当下的关键变量及可以提前做的准备。",
    manualHint: "可手选六爻、梅花易数、塔罗、奇门或吠陀卜卦等即时问事术数。",
  },
  {
    id: "self",
    label: "了解自己",
    shortDesc: "性格底色、优势盲区与长期节律",
    sealChar: "己",
    sampleQuestion: "想系统了解自己的性格优势、处事盲区以及目前所处的长期阶段特征。",
    manualHint: "需要准确出生信息时，可手选八字、紫微、西洋占星、吠陀本命或人类图。",
  },
  {
    id: "social",
    label: "人际相处",
    shortDesc: "合伙搭档、团队协作与人际磨合",
    sealChar: "和",
    sampleQuestion: "和团队搭档在分工和推进节奏上容易起冲突，想看彼此互动特点与协作建议。",
    manualHint: "若有双方出生资料可手选合盘类术数；若问单次合作事件可手选占卜类。",
  },
  {
    id: "date",
    label: "日期选择",
    shortDesc: "开业、签约、搬迁与出行备选日期",
    sealChar: "择",
    sampleQuestion: "打算近期安排签约和搬迁，想对照几个备选日期的宜忌与冲煞情况。",
    manualHint: "可手选「传统择日（黄道吉日扫描）」或奇门/飞星类工具。",
  },
];

export const HOME_COMMON_SHORTCUTS: ReadonlyArray<{
  skillId: string;
  shortTitle: string;
  tag: string;
  subtitle: string;
  sealChar: string;
}> = [
  {
    skillId: "bazi",
    shortTitle: "八字命理",
    tag: "个人长期",
    subtitle: "四柱干支 · 大运流年",
    sealChar: "乾",
  },
  {
    skillId: "xiuyao-hehun",
    shortTitle: "关系合盘",
    tag: "双人相处",
    subtitle: "宿曜合婚 · 关系对照",
    sealChar: "合",
  },
  {
    skillId: "liuyao-divination",
    shortTitle: "六爻占卜",
    tag: "眼前事件",
    subtitle: "三币起卦 · 世应动爻",
    sealChar: "爻",
  },
  {
    skillId: "tarot",
    shortTitle: "塔罗牌阵",
    tag: "即时脉络",
    subtitle: "78 张离线 · 牌阵觉察",
    sealChar: "星",
  },
];

export const PURPOSE_GROUPS: ReadonlyArray<{ id: PurposeGroupId | "all"; label: string }> = [
  { id: "all", label: "全部 41 项" },
  { id: "natal_long", label: "本命与长期" },
  { id: "event_divination", label: "事件问卜" },
  { id: "relationship", label: "关系合盘" },
  { id: "date_env", label: "择日与环境" },
  { id: "macro_rare", label: "历数与冷门" },
  { id: "specialized_visual", label: "校时与视觉" },
];

export const EVIDENCE_TIER_LABELS: Record<EvidenceTier, string> = {
  independent_external_benchmark: "外部独立标准对照",
  rule_check: "规则与数学校验",
  visual_mock: "视觉接口模拟",
  pending_verification: "待外部核实",
};

export const MODULE_V5_METADATA: Record<string, ModuleV5Metadata> = {
  bazi: {
    id: "bazi",
    purpose: "个人本命长期特质、大运与流年走势分析",
    purposeGroup: "natal_long",
    requiredInputs: ["公历出生日期", "出生时刻", "出生地点（真太阳时）", "性别"],
    supportedTimeRange: "公历 1900–2100 年（需有效连续大运区间方可开启前后 5 年走势）",
    knowledgeSource: "公版古籍《滴天髓》《渊海子平》《穷通宝鉴》《三命通会》+ 离线结构化规则",
    evidenceTier: "independent_external_benchmark",
    evidenceNote: "基于 lunar-javascript 核对真太阳时、23:00 换日与四柱大运流年样本",
    scopeAndLimits: "依赖准确出生时刻与性别；无准确出生时间时不擅自填入正午，缺有效连续大运区间时不强行展开前后 5 年。",
    knownGaps: "不同派别对晚子时换日口径存在流派差异（已严格拦截非整数年份脏数据并保留合法日期精度）。",
  },
  ziwei: {
    id: "ziwei",
    purpose: "个人本命十二宫格局、四化飞星与大限走势分析",
    purposeGroup: "natal_long",
    requiredInputs: ["公历出生日期", "出生时刻", "出生地点", "性别"],
    supportedTimeRange: "公历 1900–2100 年（需含有效连续年份区间的大限数据）",
    knowledgeSource: "公版古籍《紫微斗数全书》+ 离线星曜宫位结构规则",
    evidenceTier: "independent_external_benchmark",
    evidenceNote: "基于 iztro 核对十二宫主星庙旺、生年四化与三方四正联动样本",
    scopeAndLimits: "依赖准确出生时辰；仅含年龄段而缺明确公历年份区间的大限不开启前后 5 年。",
    knownGaps: "不同紫微流派在闰月取法与四化表存在局部差异，当前采用内置 iztro 通行口径。",
  },
  "qizheng-siyu": {
    id: "qizheng-siyu",
    purpose: "古典七政四余星曜入宿、立命宫度与本命结构分析",
    purposeGroup: "natal_long",
    requiredInputs: ["公历出生日期", "出生时刻", "出生地点", "性别"],
    supportedTimeRange: "公历 1900–2100 年（本命盘及当日行度参考，不含通用五年大运数据）",
    knowledgeSource: "公版古籍《果老星宗》《宿曜经》+ 离线星宿规则",
    evidenceTier: "independent_external_benchmark",
    evidenceNote: "核对十一曜黄经入宿、二十八宿宿度与立命宫度算法基准",
    scopeAndLimits: "不含标准连续十年运限数组，不强制生成前后 5 年走势。",
    knownGaps: "四余（紫气/月孛/罗睺/计都）推算流派略有差异，当前固定采用内置星历口径。",
  },
  "western-astro": {
    id: "western-astro",
    purpose: "回归黄道本命星盘、相位结构与当下行运参考",
    purposeGroup: "natal_long",
    requiredInputs: ["公历出生日期", "出生时刻", "出生地点"],
    supportedTimeRange: "公历 1900–2100 年（本命 + 单日行运，不含长程运限数组）",
    knowledgeSource: "托勒密《四书》等古典译介词条 + 离线相位与四元素规则",
    evidenceTier: "independent_external_benchmark",
    evidenceNote: "核对回归黄道行星经度与托勒密主要相位容许度",
    scopeAndLimits: "依赖准确出生时刻与经纬度定位上升与宫头；不含连续长程流运数据，不自动开启前后 5 年。",
    knownGaps: "未内置专业高精度瑞士星历表（Swiss Ephemeris），极高纬度宫位精度有限。",
  },
  mingyu: {
    id: "mingyu",
    purpose: "跨体系综合概览入口（可按子项侧重本命与专题）",
    purposeGroup: "natal_long",
    requiredInputs: ["公历出生日期", "出生时刻", "出生地点", "性别", "子体系选择"],
    supportedTimeRange: "公历 1900–2100 年（依底层实际运限数据决定是否启用五年）",
    knowledgeSource: "对应本体系公版古籍摘要 + 结构化提示词模板",
    evidenceTier: "rule_check",
    evidenceNote: "已完成引擎调用与提示词能力白名单、无重复章节校验",
    scopeAndLimits: "适合总览定位，深度排盘建议直接使用对应独立术数模块。",
    knownGaps: "复用底层基础历法与盘面字段，尚无独立跨体系外部真值表。",
  },
  "liuyao-divination": {
    id: "liuyao-divination",
    purpose: "单一具体事件的成败趋势、用神生克与近期应期问卜",
    purposeGroup: "event_divination",
    requiredInputs: ["具体问题", "占类（可选）", "摇卦或手动爻象"],
    supportedTimeRange: "当次起卦（即时事件问卜，不适用本命六领域与前后 5 年大运）",
    knowledgeSource: "公版古籍《增删卜易》《周易》+ 离线纳甲六亲六神规则",
    evidenceTier: "rule_check",
    evidenceNote: "通过三币起卦、世应动变卦、六神排布与空亡规则自动化校验",
    scopeAndLimits: "仅面向单一明确问题；自动屏蔽人生六领域与前后 5 年大运。",
    knownGaps: "依赖 AI 结合用户问题取用神，复杂连占或一卦多断需人工甄别。",
  },
  "dayan-yijing": {
    id: "dayan-yijing",
    purpose: "依《系辞》四营十八变古法起卦，推演周易卦爻辞义",
    purposeGroup: "event_divination",
    requiredInputs: ["具体问题", "古法起卦或手动输入"],
    supportedTimeRange: "当次起卦（即时事态与决策参详）",
    knowledgeSource: "公版古籍《周易》（含卦辞、爻辞、彖传、象传）",
    evidenceTier: "rule_check",
    evidenceNote: "校验四营十八变非对称概率（1/16, 5/16, 7/16, 3/16）与变卦规则",
    scopeAndLimits: "仅用于单次事件/决策思考，不套用本命长程运限。",
    knownGaps: "多变爻取断遵循朱熹《易学启蒙》常见口诀，古今易学各家另有别解。",
  },
  "lianshan-yi": {
    id: "lianshan-yi",
    purpose: "艮首古易起卦参考，侧重停顿蓄势与转折节点",
    purposeGroup: "event_divination",
    requiredInputs: ["具体问题", "起卦或手动输入"],
    supportedTimeRange: "当次起卦（事件阶段与转折参详）",
    knowledgeSource: "公版《周易》参照 + 项目整理古易结构规则",
    evidenceTier: "rule_check",
    evidenceNote: "完成离线起卦结构与提示词卫生校验",
    scopeAndLimits: "先秦《连山》原典早已散佚，本模块为现代易学结构化推演参考。",
    knownGaps: "无传世先秦《连山》全文原典，仅能作象数思路参考。",
  },
  "meihua-yishu": {
    id: "meihua-yishu",
    purpose: "时间、报数、汉字快速起卦，以体用生克断单事吉凶",
    purposeGroup: "event_divination",
    requiredInputs: ["具体问题", "起卦方式（随机/时间/报数/文字）"],
    supportedTimeRange: "当次起卦（短期具体事件为主）",
    knowledgeSource: "公版古籍《梅花易数》《周易》",
    evidenceTier: "rule_check",
    evidenceNote: "校验本卦、互卦、变卦与体用五行生克规则",
    scopeAndLimits: "聚焦单一具体问题，不引入无关本命长程大运。",
    knownGaps: "汉字起卦依常用笔画表，复杂外应仍需结合现场实情。",
  },
  "xiaoliuren-divination": {
    id: "xiaoliuren-divination",
    purpose: "六宫掌诀（大安/留连/速喜/赤口/小吉/空亡）极速问事",
    purposeGroup: "event_divination",
    requiredInputs: ["具体问题", "三数随机或当前农历时辰"],
    supportedTimeRange: "当次速占（即时短期小事）",
    knowledgeSource: "传统六宫口诀与项目整理速占规则",
    evidenceTier: "rule_check",
    evidenceNote: "校验六宫顺序落宫与农历月日时顺推算法",
    scopeAndLimits: "仅适合轻量快速参考，不宜替代长程复杂规划。",
    knownGaps: "民间小六壬存在六宫与九宫（道家小六壬）多种流派，当前采用通行六宫。",
  },
  "qimen-forecast": {
    id: "qimen-forecast",
    purpose: "时家奇门九宫八门九星八神，研判博弈、合作与时机",
    purposeGroup: "event_divination",
    requiredInputs: ["具体问题", "事类（可选）", "活时/报数/正时起局"],
    supportedTimeRange: "当次起局（单事筹谋与近期时机）",
    knowledgeSource: "公版古籍《烟波钓叟歌》《奇门遁甲统宗》",
    evidenceTier: "rule_check",
    evidenceNote: "校验阴阳遁定局、值符值使、九宫八门九星八神排布",
    scopeAndLimits: "聚焦单次事项局势，不展开无关本命六领域与前后五年。",
    knownGaps: "拆补法、置闰法与茅山法在节气交界附近定局略有差异，当前固定采用内置定局规则。",
  },
  "liuren-skill": {
    id: "liuren-skill",
    purpose: "大六壬天地盘、四课、三传推演事体来龙去脉与人际细节",
    purposeGroup: "event_divination",
    requiredInputs: ["具体问题", "活时/报数/正时起课"],
    supportedTimeRange: "当次起课（具体人事脉络推演）",
    knowledgeSource: "公版古籍《大六壬指南》",
    evidenceTier: "rule_check",
    evidenceNote: "校验月将加时、四课立课、九宗门发三传与十二天将",
    scopeAndLimits: "聚焦单次事体演变，不生成通用本命六领域报告。",
    knownGaps: "涉害课与昼夜贵人起法在古籍各派中有细微差异，当前采用通行口径。",
  },
  "taiyi-skill": {
    id: "taiyi-skill",
    purpose: "太乙积年、十六神将与主客算，宏观趋势与大局推演",
    purposeGroup: "macro_rare",
    requiredInputs: ["具体问题", "目标年份"],
    supportedTimeRange: "年份级宏观推演（不替代个人微观本命盘）",
    knowledgeSource: "公版古籍《太乙金镜式经》",
    evidenceTier: "rule_check",
    evidenceNote: "校验太乙积年、主算客算与十六神将排布规则",
    scopeAndLimits: "偏重宏观格局与主客态势，不自动输出个人六领域。",
    knownGaps: "太乙古法流派众多（统宗宝鉴/金镜式经等），部分计神步法存在师承差异。",
  },
  "vedic-calculator": {
    id: "vedic-calculator",
    purpose: "印度吠陀恒星黄道（Lahiri）D1/D9 星盘与 Vimshottari 大运计算",
    purposeGroup: "natal_long",
    requiredInputs: ["公历出生日期", "出生时刻", "出生地点/经纬度/时区"],
    supportedTimeRange: "公历 1900–2100 年（含 Vimshottari 大运周期）",
    knowledgeSource: "吠陀占星经典译介词条（BPHS 等）+ 离线恒星排盘规则",
    evidenceTier: "independent_external_benchmark",
    evidenceNote: "核对 Lahiri 岁差、27 星宿与 Vimshottari 120 年大运基准",
    scopeAndLimits: "需准确出生时刻与经纬度以定位上升与分盘；大运区间不完整时关闭五年走势。",
    knownGaps: "未涵盖全部 16 分盘（Shodashvarga），当前核心提供 D1/D9 与星宿大运。",
  },
  "vedic-reader": {
    id: "vedic-reader",
    purpose: "上传外部软件导出的吠陀星盘截图，由视觉模型辅助识图解读",
    purposeGroup: "specialized_visual",
    requiredInputs: ["星盘截图", "具体问题", "用户自配支持视觉能力的 API Key"],
    supportedTimeRange: "取决于截图实际内容（无离线识图模型）",
    knowledgeSource: "吠陀占星基础规则 + 视觉接口识别结果",
    evidenceTier: "visual_mock",
    evidenceNote: "离线测试使用模拟视觉响应与迟到响应拦截校验，未连真实付费视觉 API",
    scopeAndLimits: "纯网页离线模式下不可自动识图，必须由用户自行配置支持视觉能力的模型 Key。",
    knownGaps: "不同软件导出盘面格式差异大，模型识图可能出现度数误读，需人工核对。",
  },
  "vedic-core": {
    id: "vedic-core",
    purpose: "吠陀本命全盘性格、星宿特质与 Vimshottari 人生主线分析",
    purposeGroup: "natal_long",
    requiredInputs: ["公历出生日期", "出生时刻", "出生地点/经纬度/时区"],
    supportedTimeRange: "公历 1900–2100 年（含 Vimshottari 大运）",
    knowledgeSource: "吠陀占星经典译介词条 + 离线恒星排盘规则",
    evidenceTier: "independent_external_benchmark",
    evidenceNote: "基于经核验的 Lahiri 岁差与 27 星宿/大运基准排盘",
    scopeAndLimits: "需准确出生时刻；大运时间跨度缺失或短期问事时关闭默认五年走势。",
    knownGaps: "缺少开源全本梵文原典对照，仅保留已整理经典词条与盘面规则。",
  },
  "vedic-career": {
    id: "vedic-career",
    purpose: "聚焦第 10 宫、财帛宫与当前主次大运的事业财富专题",
    purposeGroup: "natal_long",
    requiredInputs: ["公历出生日期", "出生时刻", "出生地点/经纬度/时区"],
    supportedTimeRange: "公历 1900–2100 年（专题聚焦，不泛化为全盘六领域）",
    knowledgeSource: "吠陀事业专题词条 + 离线恒星盘规则",
    evidenceTier: "rule_check",
    evidenceNote: "复用恒星排盘引擎，通过专题提示词隔离与能力白名单校验",
    scopeAndLimits: "专注职业与财富，不自动扩写婚恋/子女/健康等无关领域。",
    knownGaps: "未单独计算 D10 事业分盘全部细项，主要基于 D1/D9 与大运推演。",
  },
  "vedic-love": {
    id: "vedic-love",
    purpose: "聚焦第 7 宫、金星/木星与 D9 婚姻盘的情感关系专题",
    purposeGroup: "natal_long",
    requiredInputs: ["公历出生日期", "出生时刻", "出生地点/经纬度/时区"],
    supportedTimeRange: "公历 1900–2100 年（情感专题，不泛化为全盘六领域）",
    knowledgeSource: "吠陀感情专题词条 + 离线恒星盘规则",
    evidenceTier: "rule_check",
    evidenceNote: "复用恒星排盘引擎，通过情感专题隔离校验",
    scopeAndLimits: "专注伴侣与感情议题，不强行输出无关领域。",
    knownGaps: "单人感情专题不能替代双人完整合盘（双人请选吠陀双人合盘或宿曜合婚）。",
  },
  "vedic-prashna": {
    id: "vedic-prashna",
    purpose: "印度即时卜卦（古典 Tajika 与 KP 1–249 报数双模式严格隔离）",
    purposeGroup: "event_divination",
    requiredInputs: ["具体问题", "模式（古典即时盘或 KP 1–249 报数）", "起盘地点"],
    supportedTimeRange: "当次起问（即时事件问卜，不含本命大运）",
    knowledgeSource: "古典模式匹配《五十六颂》词条；KP 249 仅提供项目整理规则（0 古籍原典，不伪造引文）",
    evidenceTier: "independent_external_benchmark",
    evidenceNote: "KP 1–249 引擎经纯整数角秒全 249 号自检，并对照 The Times Horary Astrology p.184 关键锚点（含 #42）与 KP Stellar 表",
    scopeAndLimits: "古典与 KP 249 严格隔离；KP 报数上升与起盘时刻即时上升分列；无大运数据时绝不引用「大运许可」。",
    knownGaps: "无开源授权版《KP Reader》原著全文，KP 249 仅展示项目整理规则；古典与 KP 249 提示词与追问口径已严格隔离。",
  },
  "vedic-rectifier": {
    id: "vedic-rectifier",
    purpose: "结合过往重大人生事件时间线反推与校准模糊出生时刻（BTR）",
    purposeGroup: "specialized_visual",
    requiredInputs: ["公历出生日期", "大致出生时间段", "出生地点", "过往重大事件及年份"],
    supportedTimeRange: "依用户提供的过往事件时间线（不做盲目未来预测）",
    knowledgeSource: "吠陀生时校准方法规则",
    evidenceTier: "rule_check",
    evidenceNote: "校验事件时间线注入与禁止生成泛化人生六领域报告",
    scopeAndLimits: "辅助排查时辰候选，无法在缺乏明确过往事件时精确锁定分钟级生时。",
    knownGaps: "属于交互式校时辅助工具，尚未接入自动多候选星盘穷举打分引擎。",
  },
  "vedic-synastry": {
    id: "vedic-synastry",
    purpose: "双人恒星黄道盘对照、月亮星宿与互动相位关系评估",
    purposeGroup: "relationship",
    requiredInputs: ["双方出生日期与时刻", "双方出生地点", "关系问题"],
    supportedTimeRange: "双方本命结构对照（自动拦截本人与本人合盘）",
    knowledgeSource: "吠陀合盘规则与星宿匹配词条",
    evidenceTier: "rule_check",
    evidenceNote: "校验双人独立排盘、防自合拦截与禁止泛化六领域",
    scopeAndLimits: "聚焦双方互动契合与差异，不会为双方各生成一份无关六领域报告。",
    knownGaps: "Ashtakoota 36 分细则尚为规则摘要，不含全部地方派别例外条款。",
  },
  tarot: {
    id: "tarot",
    purpose: "78 张离线韦特塔罗抽牌与多种牌阵，梳理当下处境与心境脉络",
    purposeGroup: "event_divination",
    requiredInputs: ["具体问题", "牌阵选择", "抽牌或洗牌自选"],
    supportedTimeRange: "当次抽牌（即时事件与近期脉络，AI 失败重试锁定原牌面）",
    knowledgeSource: "韦特塔罗牌义结构化词条库（78 张全离线图片）",
    evidenceTier: "rule_check",
    evidenceNote: "校验 78 张无偏洗牌、SHA-256 校验、重试锁定牌面与明示重抽",
    scopeAndLimits: "适合梳理现状、心理动因与行动选项；不套用本命大运或长期宿命结论。",
    knownGaps: "塔罗解读受提问清晰度影响较大，开放式模糊提问易发散。",
  },
  "tenpai-kanxiang": {
    id: "tenpai-kanxiang",
    purpose: "AI 视觉辅助看相（面相/手相/骨相/体相），端侧压缩阅后即焚",
    purposeGroup: "specialized_visual",
    requiredInputs: ["照片上传", "看相类型", "用户自配支持视觉能力的 API Key"],
    supportedTimeRange: "当次静态图像特征观察（隐私原图不写入历史存储）",
    knowledgeSource: "公版古籍《冰鉴》摘录 + 视觉模型坐标识别",
    evidenceTier: "visual_mock",
    evidenceNote: "离线测试以模拟视觉 JSON 验证坐标防重叠画布与隐私零落盘",
    scopeAndLimits: "无离线视觉模型，必须由用户配置视觉 API Key；照片仅内存处理不存本地。",
    knownGaps: "受光线、角度与外部视觉模型识别稳定性影响，结果仅供文化参考。",
  },
  jinkoujue: {
    id: "jinkoujue",
    purpose: "大六壬金口诀四位立课（人元/贵神/将神/地分），快速断事核心",
    purposeGroup: "event_divination",
    requiredInputs: ["具体问题", "活时/正时/报数方式"],
    supportedTimeRange: "当次立课（单一事件速断）",
    knowledgeSource: "金口诀结构化课式规则与生克口诀",
    evidenceTier: "rule_check",
    evidenceNote: "校验四位立课、五动与三动关系算法",
    scopeAndLimits: "面向单次具体事体，不开启本命六领域与前后五年。",
    knownGaps: "尚未收录公版完整《金口诀》全本电子书，仅使用结构化规则。",
  },
  "xuankong-feixing": {
    id: "xuankong-feixing",
    purpose: "玄空飞星二十四山坐向与元运三盘叠加流年飞星，分析居所/办公环境",
    purposeGroup: "date_env",
    requiredInputs: ["元运（1–9运）", "二十四山坐向", "参考年份", "环境问题"],
    supportedTimeRange: "依所选元运与流年飞星（环境气场分析，非个人本命）",
    knowledgeSource: "公版古籍《葬书》参照 + 玄空飞星洛书顺逆飞规则",
    evidenceTier: "rule_check",
    evidenceNote: "校验运盘/山盘/向盘顺逆飞布与旺山旺向/上山下水定性",
    scopeAndLimits: "需用户自行准确测量房屋坐向度数与建筑落成元运。",
    knownGaps: "未覆盖全部兼向替卦复杂变例，当前以正向下卦排盘为准。",
  },
  lingqijing: {
    id: "lingqijing",
    purpose: "汉代东方朔传世古占，12 枚上中下灵棋抛掷演 125 卦象与签诗",
    purposeGroup: "macro_rare",
    requiredInputs: ["具体问题", "真随机抛棋"],
    supportedTimeRange: "当次起卦（单事古占参详）",
    knowledgeSource: "公版古籍《灵棋经》全本 125 卦原文与注疏",
    evidenceTier: "rule_check",
    evidenceNote: "校验 125 卦组合映射与公版《灵棋经》原文检索",
    scopeAndLimits: "仅面向单次具体问事，不生成本命长程分析。",
    knownGaps: "古韵卦辞凝练，需结合当前具体语境理解。",
  },
  "heluo-lishu": {
    id: "heluo-lishu",
    purpose: "由生辰四柱转河洛天地数，推演先天命卦、元堂动爻与后天命卦",
    purposeGroup: "natal_long",
    requiredInputs: ["公历出生日期", "出生时刻", "性别", "目标年份"],
    supportedTimeRange: "公历 1900–2100 年（本命前后天卦与单年流年卦）",
    knowledgeSource: "公版古籍《河洛理数》《周易》",
    evidenceTier: "independent_external_benchmark",
    evidenceNote: "核对四柱天数地数起卦、元堂爻定位与后天换卦规则",
    scopeAndLimits: "依赖准确生辰四柱；流年按单年卦起算，不默认输出十年大运走势。",
    knownGaps: "大运九年/六年分爻细目在各注本间有别解，当前聚焦先天/后天/元堂与当年流年卦。",
  },
  "xiuyao-hehun": {
    id: "xiuyao-hehun",
    purpose: "依双方农历生日定二十七宿本命宿，推演荣亲/友衰/安坏/危成/业胎关系",
    purposeGroup: "relationship",
    requiredInputs: ["双方公历或农历出生日期", "关系问题"],
    supportedTimeRange: "双人静态本命宿关系对照（无需精确到分钟）",
    knowledgeSource: "公版古籍《宿曜经》二十七宿查表与六大关系法",
    evidenceTier: "independent_external_benchmark",
    evidenceNote: "独立核对《宿曜经》农历月日查宿表与距离关系（近/中/远）",
    scopeAndLimits: "仅评估双方宿曜互动关系，不生成各自六领域个人命书。",
    knownGaps: "未包含值日宿流日交互叠加，聚焦本命宿双人关系。",
  },
  "zeri-huangli": {
    id: "zeri-huangli",
    purpose: "结合建除十二神、黄黑道值神、二十八宿与通书宜忌扫描未来 30 天吉日",
    purposeGroup: "date_env",
    requiredInputs: ["事项类型（嫁娶/开业/签约等）", "起始公历日期"],
    supportedTimeRange: "公历 1900–2100 年内连续 30 天扫描（不将目标日期当作出生时间）",
    knowledgeSource: "公版古籍《协纪辨方书》《玉匣记》+ 离线通书历法规则",
    evidenceTier: "independent_external_benchmark",
    evidenceNote: "基于 lunar-javascript 核对建除十二神、黄黑道与当日冲煞",
    scopeAndLimits: "属通用通书吉日初筛，未结合所有参与人的完整个人命盘避煞。",
    knownGaps: "不同通书版本在细枝神煞宜忌上存在局部差异。",
  },
  lenormand: {
    id: "lenormand",
    purpose: "36 张古典雷诺曼牌（三牌/五牌/九宫格）直白连读具体事态",
    purposeGroup: "event_divination",
    requiredInputs: ["具体问题", "牌阵（3/5/9牌）"],
    supportedTimeRange: "当次抽牌（具体现实事件，AI 失败重试锁定原牌面）",
    knowledgeSource: "雷诺曼 36 牌结构化词条（严禁串入中文古籍）",
    evidenceTier: "rule_check",
    evidenceNote: "校验 36 牌无重复抽牌、重试锁定与跨体系隔离",
    scopeAndLimits: "偏重具体现实事件脉络，不引入命理大运与无关东方古籍。",
    knownGaps: "暂未支持 36 牌全铺大牌阵（Grand Tableau）。",
  },
  runes: {
    id: "runes",
    purpose: "24 枚古弗萨克北欧卢恩符文（单符/三女神/奥丁五符）指引当下行动",
    purposeGroup: "event_divination",
    requiredInputs: ["具体问题", "符文阵选择"],
    supportedTimeRange: "当次抽取（当下境遇与行动提示）",
    knowledgeSource: "24 古弗萨克符文词条库（含 9 枚无逆位对称符文）",
    evidenceTier: "rule_check",
    evidenceNote: "校验 24 符文及 9 枚对称符文不出现逆位规则",
    scopeAndLimits: "聚焦当下课题与心态，不生成长程命理大运。",
    knownGaps: "不同现代卢恩解读流派对空白符文（Wyrd）取舍不同，当前仅用古典 24 符。",
  },
  geomancy: {
    id: "geomancy",
    purpose: "欧洲中世纪 16 符地占术（15 位盾牌盘），以严格异或推演法官与调解人",
    purposeGroup: "event_divination",
    requiredInputs: ["具体问题", "随机生成四母符"],
    supportedTimeRange: "当次起盘（具体事件判断）",
    knowledgeSource: "中世纪地占 16 符与盾牌盘推导规则",
    evidenceTier: "rule_check",
    evidenceNote: "校验四母→四女→四侄→两证人→法官→调解人严格奇偶异或推导",
    scopeAndLimits: "面向单事成败与结果判断，不适用人生六领域。",
    knownGaps: "暂未展开十二宫星盘式地占房屋盘（House Chart），以 15 位盾牌盘为主。",
  },
  numerology: {
    id: "numerology",
    purpose: "毕达哥拉斯生命灵数、大师数（11/22/33）与 3×3 九宫格天赋连线",
    purposeGroup: "natal_long",
    requiredInputs: ["公历出生日期", "参考年份"],
    supportedTimeRange: "本命静态数理 + 当年个人流年数（无需精确出生时刻）",
    knowledgeSource: "毕达哥拉斯生命灵数结构化规则",
    evidenceTier: "independent_external_benchmark",
    evidenceNote: "核对逐位归约算法、大师数保留与九宫格连线/空缺数计算",
    scopeAndLimits: "仅需出生年月日，适合性格与年度主题概览，不提供精确五年大运。",
    knownGaps: "欧美灵数存在多种流年与姓名数分支，当前聚焦生日九宫格与核心数。",
  },
  "mayan-tzolkin": {
    id: "mayan-tzolkin",
    purpose: "玛雅 13 月亮历 260 Kin 星系印记、图腾调性与波符觉察",
    purposeGroup: "natal_long",
    requiredInputs: ["公历出生日期"],
    supportedTimeRange: "公历日期转 260 Kin 周期（无需出生时刻）",
    knowledgeSource: "13 月亮历（Dreamspell）260 Kin 周期与 20 图腾规则",
    evidenceTier: "independent_external_benchmark",
    evidenceNote: "核对 260 Kin 基准日偏移、图腾、银河调性与波符映射",
    scopeAndLimits: "采用现代 13 月亮历体系（非考古古典玛雅长纪年法），适合自我觉察。",
    knownGaps: "闰日（2月29日）在 13 月亮历中按无时间日惯例处理，与考古历法口径不同。",
  },
  "human-design": {
    id: "human-design",
    purpose: "人类图能量类型、人生角色、内在权威与 9 能量中心/64 闸门映射",
    purposeGroup: "natal_long",
    requiredInputs: ["公历出生日期", "出生时刻", "出生地点/时区"],
    supportedTimeRange: "本命静态能量结构（不含长程流年运限）",
    knowledgeSource: "人类图 64 易经闸门与 9 中心通道结构规则",
    evidenceTier: "independent_external_benchmark",
    evidenceNote: "核对出生时刻太阳经度与 88° 设计太阳弧闸门爻线映射",
    scopeAndLimits: "高度依赖准确出生时刻以确定内在权威与定义中心。",
    knownGaps: "未接入高精度瑞士星历表全行星节点微调，闸门交界分钟级误差请以专业星历复核。",
  },
  xiaochengtu: {
    id: "xiaochengtu",
    purpose: "霍斐然《周易小成图》洛书九宫排布与阖辟往来四象问事",
    purposeGroup: "macro_rare",
    requiredInputs: ["具体问题", "起卦方式（随机/时间/手动六爻）"],
    supportedTimeRange: "当次起卦（单事与局势象数推演）",
    knowledgeSource: "公版《周易·说卦传》《系辞上》+ 9 条字段触发项目整理规则",
    evidenceTier: "rule_check",
    evidenceNote: "校验洛书九宫 [4,9,2,3,5,7,8,1,6]、天盘地盘落宫、动爻与 9 条字段触发规则",
    scopeAndLimits: "霍斐然现代专著受著作权保护未收录原文，仅引公版《周易》与项目整理规则。",
    knownGaps: "不同师承对中宫归藏与四象推演细节略有差异，当前固定采用通行霍氏排布。",
  },
  "yapai-shenshu": {
    id: "yapai-shenshu",
    purpose: "传统 32 扇天九骨牌三副抽牌与成副推演（不同/五子/合巧/分相/对副/二三靠）",
    purposeGroup: "macro_rare",
    requiredInputs: ["具体问题", "随机抽牌"],
    supportedTimeRange: "当次抽牌（单事占测）",
    knowledgeSource: "8 条字段触发项目整理规则（0 条古籍原典，严禁伪造 125 签诗）",
    evidenceTier: "rule_check",
    evidenceNote: "校验 32 扇完整牌组（22 文牌 + 10 武牌）、三副成副判定与点数统计",
    scopeAndLimits: "无开源公版《牙牌神数》125 签古诗全本，已诚实标缺且古籍层固定返回 0 条。",
    knownGaps: "缺少公版 125 签原诗库，仅基于真实牌型成副结构与点数给出项目整理释义。",
  },
  "huangji-jingshi": {
    id: "huangji-jingshi",
    purpose: "邵雍《皇极经世书》元会运世历法，推演会卦、大世卦、旬卦与值年卦势",
    purposeGroup: "macro_rare",
    requiredInputs: ["目标公历年份", "关注主题（可选）"],
    supportedTimeRange: "可靠支持公元 1–3000 年（午会区间）；越界年份给出明确告警",
    knowledgeSource: "公版《皇极经世书·观物篇第六十》核验原句 + 6 条字段触发项目整理规则",
    evidenceTier: "independent_external_benchmark",
    evidenceNote: "以 1984 甲子入火风鼎为历元基准，独立核对 1984=鼎、2024=丰、2025=革、2026=同人",
    scopeAndLimits: "面向年度宏观时代气运参考，不替代个人生辰盘；公元前或远未来年份标明越界限制。",
    knownGaps: "十年旬卦采用先天六十卦顺推口径，与六爻动变派存在差异，已在盘面摘要注明。",
  },
  "huangji-guice": {
    id: "huangji-guice",
    purpose: "依扬雄太玄干支数与《系辞》大衍策数推演四柱天数地数、体用卦与轨策数",
    purposeGroup: "macro_rare",
    requiredInputs: ["公历出生日期", "出生时刻", "性别"],
    supportedTimeRange: "公历 1900–2100 年（生辰四柱数理推演）",
    knowledgeSource: "公版《周易·系辞上》核验原句 + 6 条字段触发项目整理规则",
    evidenceTier: "rule_check",
    evidenceNote: "校验太玄干支数与大衍策数 ce_shu = 36*阳 + 24*阴 (144..216) 数学闭环",
    scopeAndLimits: "依赖准确生辰四柱；不含完整古音反切唱和推算。",
    knownGaps: "明清《声音唱和图》古音三十六字母反切全表无结构化公版数据，已明确标缺。",
  },
  yanqin: {
    id: "yanqin",
    purpose: "依二十八宿七曜值日宿推演日禽、时禽（主）、翻禽（客）与倒将主客生克",
    purposeGroup: "macro_rare",
    requiredInputs: ["具体问题", "占时日期与时刻"],
    supportedTimeRange: "公历日期时刻值日宿推演（单事竞争/博弈/出行为主）",
    knowledgeSource: "8 条字段触发项目整理规则（0 条古籍原典，已移除未逐句核验旧条目）",
    evidenceTier: "independent_external_benchmark",
    evidenceNote: "独立核对《协纪辨方书》/通行通书二十八宿七曜值日宿历法周期（2000-01-01 胃土雉 / 01-02 昴日鸡 / 01-03 毕月乌，与 lunar-javascript getXiu() 严格一致）",
    scopeAndLimits: "暂无可逐句校对的《禽星易见》公版电子底本，古籍层返回 0 条，由项目整理规则承接。",
    knownGaps: "各派演禽在活曜与翻禽步法上略有分歧，当前固定采用通行值日宿+时禽+翻禽倒将算法。",
  },
  cezi: {
    id: "cezi",
    purpose: "支持 1–4 汉字传统测字，结合高频康熙笔画五行、梅花字卦与程省十法",
    purposeGroup: "macro_rare",
    requiredInputs: ["1–4 个汉字", "具体问题"],
    supportedTimeRange: "当次起测（即时单事测字）",
    knowledgeSource: "公版《测字秘牒·卷一·装头测法》核验原句 + 6 条字段触发项目整理规则",
    evidenceTier: "independent_external_benchmark",
    evidenceNote: "独立核验《康熙字典》高频字笔画（明=8、吉=6、水=4）及未收录生僻字诚实拒猜",
    scopeAndLimits: "仅内置高频字康熙笔画表；遇到未收录生僻字诚实跳过起卦、不猜测笔画。",
    knownGaps: "未包含八万字全量《康熙字典》部首拆解数据库。",
  },
};

/**
 * S3 明确配置：未适配自动推荐的模块及透明原因（共 22 项，始终可在探索页查询与手动进入，但离线推荐引擎绝不自动推荐）
 */
export const S3_UNADAPTED_MODULE_REASONS: Readonly<Record<string, string>> = {
  "tenpai-kanxiang": "依赖照片上传与外部视觉 API Key，无离线识图模型，不纳入离线自动推荐。",
  "vedic-reader": "依赖外部星盘截图上传与视觉 API Key，不纳入离线自动推荐。",
  "vedic-rectifier": "属于需要多条过往重大事件年表人工校验的生时校准辅助工具，暂未适配自动推荐。",
  mingyu: "属于多子体系综合汇总入口，智能推荐优先指向职责单一的独立术数模块。",
  "vedic-calculator": "属于专业恒星黄道参数计算器，智能推荐统一由吠陀本命模块承接。",
  "lianshan-yi": "先秦《连山》原典早已散佚，仅保留在探索页供象数思路研习，不自动推荐。",
  "taiyi-skill": "属于年份级宏观大势历数模型，不适用于日常个人或具体事件自动推荐。",
  lingqijing: "属于古占藏经阁专题，保留探索页手动体验，不纳入首轮自动推荐。",
  "heluo-lishu": "属于河洛易数专题且各注本大运分爻有别，保留探索页手动选用，不自动推荐。",
  "qizheng-siyu": "古典星宿体系理解门槛较高，保留探索页手动选用，不自动推荐。",
  jinkoujue: "属于金口诀专业课式专题，保留探索页手动选用，不自动推荐。",
  "dayan-yijing": "属于古法四营十八变仪轨专题，保留探索页手动选用，不自动推荐。",
  "xiaoliuren-divination": "属于轻量掌诀速占专题，保留探索页手动选用，不自动推荐。",
  "liuren-skill": "古典大六壬四课三传门槛较高，保留探索页手动选用，不自动推荐。",
  runes: "属于北欧符文神谕专题，保留探索页手动选用，不自动推荐。",
  geomancy: "属于中世纪地占盾牌盘专题，保留探索页手动选用，不自动推荐。",
  xiaochengtu: "属于冷门术数藏经阁九宫专题，保留探索页手动选用，不自动推荐。",
  "yapai-shenshu": "本地缺少公版《牙牌神数》125 签原诗，仅保留探索页手动体验，不自动推荐。",
  "huangji-jingshi": "属于宏观时代气候元会历法，不替代个人问事，不自动推荐。",
  "huangji-guice": "缺少《声音唱和图》古音反切表，仅保留探索页手动体验，不自动推荐。",
  yanqin: "暂无可逐句校对的《禽星易见》公版电子底本，仅保留探索页手动体验，不自动推荐。",
  cezi: "需要现场手写或指定 1–4 汉字，仅保留探索页手动体验，不自动推荐。",
};

export const ADAPTED_RECOMMENDATION_MODULE_IDS: ReadonlySet<string> = new Set(
  Object.keys(MODULE_V5_METADATA).filter((id) => !(id in S3_UNADAPTED_MODULE_REASONS))
);

export const UNADAPTED_RECOMMENDATION_MODULE_IDS: ReadonlySet<string> = new Set(
  Object.keys(S3_UNADAPTED_MODULE_REASONS)
);

export function getModuleV5Meta(skillId: string): ModuleV5Metadata & {
  recommendationStatus: RecommendationStatus;
  unadaptedReason?: string;
} {
  const unadaptedReason = S3_UNADAPTED_MODULE_REASONS[skillId];
  const recommendationStatus: RecommendationStatus = unadaptedReason ? "unadapted" : "adapted";
  const base = MODULE_V5_METADATA[skillId];
  if (base) {
    return {
      ...base,
      recommendationStatus,
      ...(unadaptedReason ? { unadaptedReason } : {}),
    };
  }
  return {
    id: skillId,
    purpose: "传统术数离线推演",
    purposeGroup: "event_divination",
    requiredInputs: ["具体问题"],
    supportedTimeRange: "当次排盘/起卦",
    knowledgeSource: "项目整理规则",
    evidenceTier: "pending_verification",
    evidenceNote: "待补充外部核验",
    scopeAndLimits: "请结合实际问题与手头资料谨慎参考。",
    knownGaps: "待补充详细元信息。",
    recommendationStatus: "unadapted",
    unadaptedReason: "模块尚未完成 V5 智能适配验证，仅支持探索页手动选用。",
  };
}
