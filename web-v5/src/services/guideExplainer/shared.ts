import type {
  GuidedPilotFocus,
  PilotGlossaryTerm,
  PilotQuestionIntent,
} from "./types";

/**
 * 离线白话术语词典（覆盖全部 40 个可用术数核心术语，面向零基础用户，不依赖网络或外部 AI）
 */
export const PILOT_VERNACULAR_GLOSSARY: Record<string, string> = {
  // 八字
  日主: "出生日的天干，代表你本人的核心底色与承受力，其余七字都围绕它看生克关系。",
  月令: "出生月份的地支，代表你出生时的季节气候与外部大环境，决定五行冷暖旺衰。",
  正官: "代表规则、秩序、职务与责任感，通常关联稳定职场发展、管理规范与口碑。",
  七杀: "代表压力、挑战、果断行动力与竞争危机，化解得当可化为魄力与突破力。",
  正财: "代表可预期的劳动所得、稳健资产与务实经营；传统男命盘中也常用来观察配偶星。",
  偏财: "代表机会财、流动性收入、资源整合与人脉周转，波动幅度往往高于正财。",
  正印: "代表保护、学习吸收、贵人扶持、资质与思考沉淀，偏向温和滋养。",
  偏印: "代表独立思考、非传统洞察、冷门专长，但也容易思虑过多或行事疏离。",
  食神: "代表温和表达、专业手艺、持续输出与生活享受，偏向细水长流。",
  伤官: "代表锋芒、创意突破、口才表达与不喜束缚，容易挑战旧规则。",
  比肩: "代表同类助力、自我主见与同行竞争，既是伙伴也可能分摊资源。",
  劫财: "代表快速行动力、社交破局，但也伴随支出放大或资源争夺风险。",
  地支六冲: "两个相冲的地支同时出现在盘中，代表相关宫位气机容易变动、拉扯或触发转折。",
  地支六合: "两个地支相合，代表资源牵绊、合作凝聚或情绪粘连，需看合化后是否利于全局。",
  天干五合: "两个天干相合，代表外在人际合作、意向牵引或角色绑定。",
  大运: "每十年左右切换一次的阶段环境周期，需具备完整年份区间才可对照趋势。",
  // 紫微斗数
  命宫: "紫微十二宫的核心坐标，反映先天性格底色、行事习惯与面对外界的基本姿态。",
  命无正曜: "命宫里没有十四主星，传统上须借对面迁移宫主星参看，通常适应力较强但更受环境影响。",
  官禄宫: "专门观察工作模式、职业定位、事业舞台与做事风格的核心宫位。",
  财帛宫: "专门观察赚钱方式、资金流转习惯与风险偏好的核心宫位。",
  夫妻宫: "专门观察亲密关系相处模式、择偶偏好与互动张力的核心宫位。",
  疾厄宫: "观察身心负荷、压力出口与体质倾向的宫位，不能替代医学诊断。",
  生年四化: "出生年干引动的化禄、化权、化科、化忌四股能量，标出全盘最容易起起伏伏的焦点星曜。",
  化禄: "代表顺畅、资源、机缘与自我满足，往往是较容易打开局面的入口。",
  化权: "代表主导权、执行力、掌控欲与专业权威，但也容易显得强势。",
  化科: "代表名声、条理、学习力、贵人协调与缓冲保护。",
  化忌: "代表执着、卡点、反复操心或必须补课的短板，往往是最需要务实面对之处。",
  三方四正: "以某一宫位为中心，联动对面迁移/对宫及左右三合宫位，用来看整体配合而非孤立断事。",
  五行局: "决定紫微星落宫与起大限岁数的基础盘面参数。",
  // 六爻与周易通用
  本卦: "本次起卦得到的初始卦象，反映事情当下所处的基本局面与现状。",
  变卦: "由动爻阴阳变化后形成的新卦，提示事情后续演变的趋势落点。",
  互卦: "由本卦中间四爻交错抽出，反映事情从起点到终局之间的过渡过程与隐情。",
  动爻: "起卦中发生阴阳转化的关键爻位，是整个卦里最活跃的触发点与变数所在。",
  静卦: "本次六爻均无动爻，说明当前局势相对稳定，重点看本卦与时间节点生克。",
  世爻: "代表问卦人自己、己方立场或当下最直接的处境。",
  应爻: "代表对方、目标对象、合作方或外部环境条件。",
  用神: "根据你所问的具体事情选定的核心观察对象（如问工作看官鬼/父母，问求财看妻财）。",
  官鬼: "六爻中常用于观察工作、职位、面试考核、规则约束或压力源。",
  妻财: "六爻中常用于观察收入、报酬、预算、交易成败或传统男问感情对象。",
  父母: "六爻中常用于观察合同、文书、录用通知、考试成绩、长辈或房产载体。",
  子孙: "六爻中常用于观察创意、客户源、解忧缓冲，但会克制官鬼（求职时需辨清利弊）。",
  兄弟: "六爻中常用于观察同行竞争、同事协作或资金分流阻力。",
  旬空: "当日起卦干支对应的空亡地支，主对应事项暂时落空、延迟或待出空填实后再显象。",
  月建日辰: "起卦当月与当日的干支，是六爻衡量全卦旺相休囚、冲合与应期远近的总纲。",
  青龙: "六神之一，主吉庆、顺遂、喜悦、新机遇或正向推动。",
  朱雀: "六神之一，主口舌、消息、文书沟通、面试表达或情绪言辞。",
  勾陈: "六神之一，主牵绊、缓慢、旧事延续、不动产或团队固守。",
  螣蛇: "六神之一，主反复、顾虑、虚惊、信息模糊或心理纠结。",
  白虎: "六神之一，主果断、压力、紧急推进、竞争冲突或刚性约束。",
  玄武: "六神之一，主隐情、不确定、私下沟通、信息不透明或防失误。",
  // 奇门遁甲
  阴阳遁: "根据冬至/夏至精确交节确定的排局大方向，决定三奇六仪顺布还是逆布。",
  值符: "奇门八神之首，代表主事核心、大局势头、主导资源或权威方。",
  开门: "奇门八门之一，主开启、求职、开业、公开推进与事业机会。",
  休门: "主休养、调和、人际沟通与贵人缓冲，适合稳中求进。",
  生门: "主生发、利润、资金增长与项目落地，是求财与经营的核心参考门。",
  伤门: "主行动冲击、竞争博弈或磨损耗费，推进时需防范冲突与硬碰硬。",
  杜门: "主闭塞、保密、技术深耕或暂时受阻，不利高调扩张。",
  景门: "主信息、文案、展示、面试表现与外在名声，也提示情绪偏急。",
  死门: "主停滞、收束或需要彻底换思路，不宜勉强硬推旧方案。",
  惊门: "主口舌、顾虑、突发变数或心理焦虑，需先核实信息再做决定。",
  六合: "奇门八神之一，主合作、谈判、契约与感情联络。",
  天芮: "奇门九星之一，常用来观察问题病灶、短板隐患或需要检修的环节。",
  // 西方占星
  太阳: "代表核心自我认同、长期目标感与主要精力投放方向（回归黄道实算）。",
  月亮: "代表内在情绪需求、安全感来源与日常直觉反应。",
  上升: "出生时刻东方地平线所落星座，代表外在第一印象与面对陌生环境时的启动方式。",
  水星: "代表思考方式、信息处理、口头书面沟通与面试谈判风格。",
  金星: "代表审美偏好、亲密关系互动方式、人际吸引与价值感。",
  火星: "代表行动力、推进节奏、竞争斗志与冲突处理方式。",
  木星: "代表扩张机会、学习视野、信心来源与容易放大之处。",
  土星: "代表现实责任、长期积累、压力考验与必须稳扎稳打的课题。",
  合相: "两颗行星黄经接近（约 0°），能量高度融合放大，是盘中最集中的驱动力之一。",
  冲相: "两颗行星相对（约 180°），代表内外或人我之间的拉扯，需要寻找平衡点。",
  刑相: "两颗行星呈约 90° 夹角，代表张力与摩擦，常推动你在压力中做出调整。",
  拱相: "两颗行星呈约 120° 夹角，代表能量顺畅流动、较容易自然发挥的天赋通道。",
  六合相: "两颗行星呈约 60° 夹角，代表潜在协作机会，主动行动后容易见效。",
  // 塔罗
  大阿卡纳: "22 张主牌，通常指向阶段性的重要主题、核心心态或关键转折点。",
  小阿卡纳: "56 张副牌，分为权杖、圣杯、宝剑、星币四组，聚焦日常具体事件与行动细节。",
  正位: "牌面正向呈现，通常表示该牌主题能量以较直接、顺畅的方式展现。",
  逆位: "牌面倒置呈现，并非绝对凶兆，常提示能量内收、延迟、过度或存在卡点待疏通。",
  权杖: "对应火元素，关联行动力、热情、项目推进与自我表达。",
  圣杯: "对应水元素，关联情感体验、人际共鸣、直觉与关系氛围。",
  宝剑: "对应风元素，关联理性判断、沟通分歧、思虑焦虑与决断取舍。",
  星币: "对应土元素，关联现实回报、财务预算、工作落地与长期积累。",
  // S6-C.2 扩展：七政四余 / 周易诸法 / 三式 / 金口诀
  立命宫位: "七政四余以出生时刻上升所落地支宫为命宫，统领其余十一宫的亲疏与职司。",
  二十八宿: "古代沿着黄道赤道划分的二十八个星宿区间，用来标记星曜所落宿度与气性。",
  七政四余: "七政指日月与金木水火土五星，四余指罗睺、计都、紫气、月孛四颗虚星。",
  四营十八变: "《周易·系辞》古法揲蓍起卦仪轨，产生老阴(6)、少阳(7)、少阴(8)、老阳(9)非对称概率。",
  艮首古易: "连山易以艮山为首象征止蓄与转折；因先秦原典散佚，本模块仅作象数思路参考。",
  体用生克: "梅花易数把未动之卦定为体（代表自己），含动爻之卦定为用（代表对方或事态），以五行生克辨吉凶。",
  小六壬六宫: "大安、留连、速喜、赤口、小吉、空亡六宫循环，适合快速把握单件小事的顺滞节奏。",
  月将加时: "大六壬以太阳实算过中气后的月将落在起课时辰上，推演天地盘与事态来龙去脉。",
  三传: "大六壬的初传（起因发端）、中传（中间演化）、末传（结果归宿），勾勒事件完整过程。",
  太乙积年: "太乙神数依固定历元推算年份局数与主客算，偏重年度宏观态势而非个人微观细节。",
  主客算: "太乙神数对比主算（守正主导方）与客算（主动应变方）的数理强弱。",
  四位立课: "金口诀由人元、贵神、将神、地分四层组成，用最简四位直看事体表里与生克。",
  课体用爻: "金口诀按四位阴阳比例锁定核心落点（如三阴一阳以阳为用），作为断事主抓手。",
  // 玄空 / 灵棋 / 河洛 / 宿曜 / 择日
  三元九运: "玄空风水以每二十年为一运划分建筑落成周期，决定宅盘底层旺衰基准。",
  飞星格局: "对比当运旺星是否落到坐山与向首，据此区分旺山旺向、双星会向、上山下水等格局。",
  流年飞星: "每年按洛书飞布的年度气场星曜，常用来排查当年的旺位与需静养避动的方位。",
  灵棋三才: "灵棋经十二枚棋子分上（天时）、中（人和）、下（地利）三组投掷，合演 125 卦。",
  先天命卦: "河洛理数由出生四柱天数地数排出的基础命卦，传统用于观察人生前半程底色。",
  元堂动爻: "河洛理数定位的切换枢纽爻位，元堂爻变并上下易位后形成后天命卦。",
  后天命卦: "由先天命卦经元堂变爻易位而成，用于观察人生后半程或转折后的格局变化。",
  本命宿: "宿曜经依出生农历月日定位的二十七宿之一，用来观察个人底色与双人关系距离。",
  宿曜六关系: "荣亲、友衰、安坏、危成、业胎与命之星六类双人关系模型，用来拆解相处模式与磨合重点。",
  建除十二神: "建、除、满、平、定、执、破、危、成、收、开、闭十二值日神，反映当日行事的顺滞倾向。",
  黄黑道值神: "传统通书用来区分当日气场偏顺（黄道）或偏慎（黑道）的参考值神。",
  冲煞: "提示当日干支与哪个生肖方位相冲，提醒核心当事人注意避开冲克时段或方位。",
  // 冷门藏经阁六项
  洛书九宫: "以戴九履一、左三右七、中五为盘底，用来承载小成图的天盘卦与四象变化。",
  阖辟往来: "小成图四象：阖主收敛固守，辟主开启破局，往主外行拓展，来主内归承接。",
  天九骨牌成副: "牙牌神数以 32 扇骨牌分上中下三副，按不同、五子、合巧、分相、对副等成副规则看事态顺阻。",
  元会运世: "邵雍《皇极经世书》的四级宏观时间框架（元、会、运、世），用于观察大周期与值年卦势。",
  值年卦: "皇极经世依先天六十卦（去乾坤坎离）配值公历年份，观察该年整体宏观氛围。",
  太玄数: "扬雄《太玄经》干支数字映射，皇极轨策借此汇总四柱天数、地数并推算体用卦。",
  大衍策数: "依《系辞》老阳 36 策、老阴 24 策汇总六爻总策数（144–216），衡量卦气刚柔轻重。",
  日禽时禽: "演禽术以值日星宿为日禽、占时星宿为时禽（主方），再推翻禽（客方）与倒将（后势）看主客生克。",
  程省十法: "清代《测字秘牒》总结的装头、接脚、穿心、包笼等十种拆字观察法，重在紧扣实字结构。",
  // 印度吠陀占星八项
  恒星黄道: "吠陀占星扣除岁差（Lahiri）后的实际恒星背景黄道，星座位置通常较回归黄道回退约 24°。",
  上升点Lagna: "吠陀盘第一宫起点，决定十二宫整宫排布与人生舞台的主轴框架。",
  月亮星宿Nakshatra: "月亮所落的 27 星宿之一，是吠陀判断情绪底色、关系契合与大运起点的核心坐标。",
  九分盘D9: "吠陀最重要的辅助分盘（Navamsa），常用来看星曜真实承载力、婚姻互动与后劲。",
  Vimshottari大运: "基于出生月亮星宿起算的 120 年主运周期，仅在盘面含有效年份区间时才可对照阶段节奏。",
  Tajika入相: "印度古典即时卜卦中观察月亮与目标星是否正在接近成相（如 Ithasala），用来看事件推进助力。",
  KP报数上升: "KP 1–249 体系用报数对应的恒星子分区起点作为第一宫上升，与起盘时刻的即时上升严格区分。",
  KP子主星: "KP 体系把每宿按大运比例切分后最细层的主星（Sub-Lord），决定当次问事的最终落点倾向。",
  生时校准BTR: "通过核对过往重大人生事件年份来反推模糊出生时刻的方法，侧重验证而非盲目预测。",
  视觉识图边界: "外部截图识别依赖视觉模型且不含本地经度实算，核心星曜度数与宫位必须由用户回原软件核对。",
  // 世界神谕、蓝图与相术
  雷诺曼连读: "36 张古典雷诺曼牌重在把相邻牌面串联成具体句子，风格直白务实、聚焦现实事件。",
  古弗萨克符文: "24 枚北欧古典符文石（含 8 枚上下对称符文），用于提炼当下境遇与行动提醒。",
  地占盾牌盘: "欧洲中世纪地占术由四母经异或推导四女、四侄、两证人、法官与调解人的 15 位严密结构。",
  法官与调解人: "地占盾牌盘最底层的核心终断（法官）与补充转机提示（调解人）。",
  主命数: "生命灵数将出生年月日逐位相加归约到 1–9（或保留 11/22/33 大师数），反映核心天赋主轴。",
  毕达哥拉斯九宫格: "把生日与天赋数字填入 1–9 九宫格，通过连线看显性特长、空缺数看需要后天练习之处。",
  星系印记Kin: "玛雅 13 月亮历由 13 调性与 20 图腾组合出的 260 种每日印记，用于自我觉察与节奏对照。",
  波符: "玛雅历每 13 天一组的主题周期，象征潜意识里的底层驱动方向。",
  人类图能量类型: "生产者、显示生产者、投射者、显示者、反映者五大分类，各自对应不同的行动策略与非自己提醒。",
  内在权威与中心: "人类图用于说明你在做重要决定时更适合依赖哪种内在信号，以及哪些中心能量稳定或易受外界影响。",
  相术视觉标注: "基于当前单次上传照片的静态特征观察与本地画布引线标注，原图阅后即焚不落盘，不能替代医学判断。",
};

export const INTENT_LABELS: Record<PilotQuestionIntent, string> = {
  career: "事业 / 职场 / 面试",
  wealth: "财运 / 收入 / 资金",
  relationship: "感情 / 婚姻 / 人际关系",
  health: "身心状态 / 健康节律",
  timing_event: "近期具体事件 / 节点推进",
  general: "综合盘面重点",
};

export function detectPilotQuestionIntent(question?: string): PilotQuestionIntent {
  const q = (question || "").trim();
  if (!q) return "general";
  if (/婚|感情|恋爱|伴侣|桃花|配偶|夫妻|分手|复合|对象|暧昧|关系/.test(q)) return "relationship";
  if (/财|收入|投资|赚钱|理财|副业|薪资|报价|回款|资金|发财|求财/.test(q)) return "wealth";
  if (/工作|面试|跳槽|事业|职场|升职|求职|创业|仕途|晋升|项目|岗位|offer|竞标|合作|谈判/i.test(q)) {
    return "career";
  }
  if (/健康|身体|睡眠|精力|焦虑|疲劳|疾病/.test(q)) return "health";
  if (/下周|明天|近期|这次|能否|会不会|签约|出行|结果|进展/.test(q)) return "timing_event";
  return "general";
}

export function buildGlossaryTerms(keys: string[]): PilotGlossaryTerm[] {
  const seen = new Set<string>();
  const out: PilotGlossaryTerm[] = [];
  for (const k of keys) {
    const clean = k.trim();
    if (!clean || seen.has(clean)) continue;
    const meaning = PILOT_VERNACULAR_GLOSSARY[clean];
    if (meaning) {
      seen.add(clean);
      out.push({ term: clean, plainMeaning: meaning });
    }
  }
  return out;
}

export const STEM_WX: Record<string, string> = {
  甲: "木", 乙: "木", 丙: "火", 丁: "火", 戊: "土",
  己: "土", 庚: "金", 辛: "金", 壬: "水", 癸: "水",
};

export const VALID_STEMS = new Set(["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"]);
export const VALID_BRANCHES = new Set(["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"]);
export const VALID_WX = new Set(["木", "火", "土", "金", "水"]);
export const VALID_TRIGRAMS = new Set(["乾", "兑", "离", "震", "巽", "坎", "艮", "坤"]);
export const VALID_TEN_GODS = new Set([
  "正官", "七杀", "正财", "偏财", "正印", "偏印", "食神", "伤官", "比肩", "劫财",
]);
export const VALID_ZIWEI_MUTAGENS = new Set(["化禄", "化权", "化科", "化忌"]);
export const VALID_ZIWEI_WUXING_JU = new Set(["水二局", "木三局", "金四局", "土五局", "火六局"]);
export const VALID_ZIWEI_MAJOR_STARS = new Set([
  "紫微", "天机", "太阳", "武曲", "天同", "廉贞", "天府",
  "太阴", "贪狼", "巨门", "天相", "天梁", "七杀", "破军",
]);
export const VALID_LIUSHEN = new Set(["青龙", "朱雀", "勾陈", "螣蛇", "白虎", "玄武"]);
export const VALID_LIUQIN = new Set(["官鬼", "妻财", "父母", "子孙", "兄弟"]);
export const VALID_LIUYAO_POS_NAMES = new Set(["初爻", "二爻", "三爻", "四爻", "五爻", "上爻"]);
export const VALID_QIMEN_MEN = new Set(["开门", "休门", "生门", "伤门", "杜门", "景门", "死门", "惊门"]);
export const VALID_QIMEN_XING_PREFIXES = ["天蓬", "天任", "天冲", "天辅", "天英", "天芮", "天柱", "天心", "天禽"];
export const VALID_QIMEN_SHEN = new Set(["值符", "螣蛇", "腾蛇", "太阴", "六合", "白虎", "玄武", "九地", "九天"]);
export const VALID_JIEQI = new Set([
  "立春", "雨水", "惊蛰", "春分", "清明", "谷雨",
  "立夏", "小满", "芒种", "夏至", "小暑", "大暑",
  "立秋", "处暑", "白露", "秋分", "寒露", "霜降",
  "立冬", "小雪", "大雪", "冬至", "小寒", "大寒",
]);
export const VALID_ZODIAC_SIGNS = new Set([
  "白羊座", "金牛座", "双子座", "巨蟹座", "狮子座", "处女座",
  "天秤座", "天蝎座", "射手座", "摩羯座", "水瓶座", "双鱼座",
  "白羊", "金牛", "双子", "巨蟹", "狮子", "处女",
  "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼",
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
]);
export const VALID_ASTRO_ASPECTS = [
  "合相", "冲相", "刑相", "拱相", "六合", "半刑", "梅花",
  "Conjunction", "Opposition", "Square", "Trine", "Sextile",
];
export const VALID_TAROT_SUITS = ["权杖", "圣杯", "宝剑", "星币"] as const;
export const VALID_TAROT_ORIENTATIONS = new Set(["正位", "逆位"]);

export const VALID_24_MOUNTAINS = new Set([
  "壬", "子", "癸", "丑", "艮", "寅", "甲", "卯", "乙", "辰", "巽", "巳",
  "丙", "午", "丁", "未", "坤", "申", "庚", "酉", "辛", "戌", "乾", "亥",
]);

export const VALID_28_MANSIONS_FULL = new Set([
  "角木蛟", "亢金龙", "氐土貉", "房日兔", "心月狐", "尾火虎", "箕水豹",
  "斗木獬", "牛金牛", "女土蝠", "虚日鼠", "危月燕", "室火猪", "壁水貐",
  "奎木狼", "娄金狗", "胃土雉", "昴日鸡", "毕月乌", "觜火猴", "参水猿",
  "井木犴", "鬼金羊", "柳土獐", "星日马", "张月鹿", "翼火蛇", "轸水蚓",
]);

export const VALID_27_MANSIONS_SHORT = new Set([
  "角", "亢", "氐", "房", "心", "尾", "箕",
  "斗", "女", "虚", "危", "室", "壁",
  "奎", "娄", "胃", "昴", "毕", "觜", "参",
  "井", "鬼", "柳", "星", "张", "翼", "轸",
]);

export const VALID_VEDIC_SIGN_PREFIXES = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
  "白羊", "金牛", "双子", "巨蟹", "狮子", "处女",
  "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼",
];

export const VALID_NAKSHATRAS = new Set([
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra",
  "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni",
  "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha",
  "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta",
  "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati",
]);

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

export function nonEmptyString(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

export function nonEmptyScalar(v: unknown): string {
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}

export function parseFiniteNumber(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function parseStrictIntInRange(v: unknown, min: number, max: number): number | null {
  if (typeof v !== "number" || !Number.isInteger(v)) return null;
  if (v < min || v > max) return null;
  return v;
}

export function parseStrictIsoDateString(v: unknown): string {
  const s = nonEmptyString(v);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
  const [y, m, d] = s.split("-").map(Number);
  if (y < 1800 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return "";
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== m || dt.getUTCDate() !== d) return "";
  return s;
}

export function isValidGanZhi(s: string): boolean {
  return s.length === 2 && VALID_STEMS.has(s[0]) && VALID_BRANCHES.has(s[1]);
}

export function extractValidSizhu(raw: unknown): string {
  const s = nonEmptyString(raw);
  if (!s) return "";
  const tokens = s.split(/\s+/).filter(Boolean);
  const valid = tokens.filter((t) => isValidGanZhi(t));
  return valid.length >= 2 ? valid.join(" ") : "";
}

export function isValidBaziRelation(s: string): boolean {
  return /[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥]/.test(s) && /[冲合刑害破穿]/.test(s);
}

export function isValidQimenDun(s: string): boolean {
  return /^[阴阳]遁[一二三四五六七八九1-9]局?$/.test(s);
}

export function isValidQimenXing(s: string): boolean {
  return VALID_QIMEN_XING_PREFIXES.some((p) => s === p || s === `${p}星`);
}

export function isValidAstroAspect(s: string): boolean {
  return VALID_ASTRO_ASPECTS.some((a) => s === a || s.startsWith(`${a}（`) || s.startsWith(`${a}(`));
}

export function isValidVedicSign(s: string): boolean {
  return Boolean(s) && VALID_VEDIC_SIGN_PREFIXES.some((p) => s.startsWith(p));
}

export function parseValidHouse(v: unknown): number | null {
  if (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 12) return v;
  return null;
}

export function parseFiniteDegree(pl: Record<string, unknown>): number | null {
  const rawDeg =
    typeof pl.degree_in_sign === "number"
      ? pl.degree_in_sign
      : typeof pl.degree === "number"
      ? pl.degree
      : null;
  if (rawDeg !== null && Number.isFinite(rawDeg) && rawDeg >= 0 && rawDeg < 30) {
    return rawDeg;
  }
  const rawLon =
    typeof pl.longitude === "number"
      ? pl.longitude
      : typeof pl.lon === "number"
      ? pl.lon
      : null;
  if (rawLon !== null && Number.isFinite(rawLon) && rawLon >= 0 && rawLon <= 360) {
    return ((rawLon % 30) + 30) % 30;
  }
  return null;
}

export function parseValidLiuyaoMoving(item: unknown): { num: number | null; label: string } | null {
  if (typeof item === "number" && Number.isInteger(item) && item >= 1 && item <= 6) {
    return { num: item, label: `第${item}爻` };
  }
  if (typeof item === "string") {
    const s = item.trim();
    if (!s) return null;
    if (/^[1-6]$/.test(s)) {
      const n = Number(s);
      return { num: n, label: `第${n}爻` };
    }
    if (VALID_LIUYAO_POS_NAMES.has(s)) {
      const idx = ["初爻", "二爻", "三爻", "四爻", "五爻", "上爻"].indexOf(s) + 1;
      return { num: idx, label: s };
    }
    const m = /^第([1-6])爻$/.exec(s);
    if (m) {
      return { num: Number(m[1]), label: s };
    }
  }
  return null;
}

export function parseValidXunkong(v: unknown): string {
  const s = nonEmptyString(v);
  if (!s) return "";
  const branches = Array.from(s).filter((ch) => VALID_BRANCHES.has(ch));
  if (branches.length >= 2 && s.replace(/[子丑寅卯辰巳午未申酉戌亥、，,\s]/g, "") === "") {
    return s;
  }
  return "";
}

/**
 * 校验 ctx.school / ctx.system 防跨体系误入：
 * - 若传入的 school 或 system 非空，则必须匹配允许列表之一（精确匹配或白名单前缀/关键词匹配）
 */
export function hasConflictingSystemTag(
  ctx: Record<string, unknown>,
  allowedTags: ReadonlyArray<string>
): boolean {
  const school = nonEmptyString(ctx.school);
  const system = nonEmptyString(ctx.system);
  const matches = (tag: string) =>
    allowedTags.some((a) => tag === a || tag.includes(a));
  if (school && !matches(school)) return true;
  if (system && !matches(system)) return true;
  return false;
}

export function makeFocus(
  params: Omit<GuidedPilotFocus, "attachPayload">
): GuidedPilotFocus {
  const basisBrief = params.actualBasis.map((b) => `${b.label}=${b.value}`).join("；");
  return {
    ...params,
    attachPayload: {
      id: `pilot_focus_${params.id}`,
      kind: "chart_factor",
      label: `[${params.category}] ${params.label}`,
      detail: `${params.vernacularSummary}${basisBrief ? `（盘面依据：${basisBrief}）` : ""}`,
      moduleId: params.skillId,
    },
  };
}
