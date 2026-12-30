import { getSkillDisplayName, normalizeTextForMatching } from "../registry/moduleAliasesV5";
import { parsePolarityAndModuleConstraints } from "./moduleConstraintParser";
import type {
  ClarifiedQuestionResult,
  ClarifyDetectedIntent,
  ClarifyModuleConstraints,
  ClarifySlotKey,
  ClarifySlotValue,
  ClarifySubjectType,
  ClarifyTimeHorizon,
  ClarifyTrackType,
  GuideQuestionCategoryId,
  OutOfScopeReason,
  UserMaterialChecklist,
} from "../types";

export interface ClarifyQuestionOption {
  id: string;
  label: string;
  desc?: string;
  code: string;
  impliesSubject?: ClarifySubjectType;
  impliesTimeHorizon?: ClarifyTimeHorizon;
  impliesTrack?: ClarifyTrackType;
}

export interface ClarifyRoundPrompt {
  roundIndex: 1 | 2;
  slot: ClarifySlotKey;
  title: string;
  helperText: string;
  options: ClarifyQuestionOption[];
  allowCustom: boolean;
  customPlaceholder: string;
}

export interface NegationParseResult {
  positiveText: string;
  intentText: string;
  negatedSegments: string[];
  negatedTopics: string[];
  moduleConstraints: ClarifyModuleConstraints;
}

export interface ExplicitExtraction {
  categoryId: GuideQuestionCategoryId;
  extracted: Partial<Record<ClarifySlotKey, ClarifySlotValue>>;
  skippedExplicitSlots: ClarifySlotKey[];
  inferredTrack: ClarifyTrackType;
  inferredTimeHorizon: ClarifyTimeHorizon;
  inferredSubjectType: ClarifySubjectType;
  positiveText: string;
  negatedTopics: string[];
  moduleConstraints: ClarifyModuleConstraints;
  isMultiIntent: boolean;
  detectedIntents: ClarifyDetectedIntent[];
  materials: UserMaterialChecklist;
  outOfScopeReason: OutOfScopeReason;
}

export const CLARIFY_MAX_ROUNDS = 2;

export const CLARIFY_TRACK_LABELS: Record<ClarifyTrackType, string> = {
  short_event: "单一近期事件问事",
  long_personal: "个人长期方向 / 自我梳理",
  relationship_pair: "双人关系与互动沟通",
  date_selection: "日期比较与择日参考",
  environment: "居所 / 办公空间方位",
  classic_study: "古籍原典检索研读",
  visual_request: "图像看相 / 识图（需视觉 Key）",
  out_of_scope: "不适用术数推演（专业事实议题）",
  unsure: "待进一步明确（可手选或补充）",
};

export const CLARIFY_SLOT_LABELS: Record<ClarifySlotKey, string> = {
  goal: "想厘清的核心事项",
  subject: "分析对象",
  timeRange: "关注时间范围",
  background: "补充重点 / 现状",
};

/**
 * P1-1 & S3.1: 离线汉语否定、转折与 41 术数约束解析器（统一委托至 moduleConstraintParser）
 * - 区分「资料缺失陈述」与「意图/术数否定排除」
 * - 剥离被否定片段，保留纯正向 positiveText 与 intentText，并输出 41 术数级排除/偏好/仅限/冲突
 */
export function parseNegationsAndPositiveText(rawText: string): NegationParseResult {
  return parsePolarityAndModuleConstraints(rawText);
}

/**
 * 提取用户原话中真实表达的手头资料可得性（未提及一律保留 unknown，严禁臆造）
 */
export function extractMaterialSignals(rawText: string): UserMaterialChecklist {
  const q = normalizeTextForMatching(rawText.trim());
  const materials: UserMaterialChecklist = {};
  if (!q) return materials;

  // 1. 本人出生日期
  if (
    /连(?:公历|农历)?(?:出生日期|生日)(?:都|也)?(?:不确定|不知道|没有|记不清)|不知道(?:自己)?(?:出生日期|生日)|没有(?:自己)?(?:出生日期|生日)/.test(
      q
    )
  ) {
    materials.hasBirthDate = "no";
    materials.hasExactBirthTime = "no";
  } else if (
    /只知道(?:公历|农历)?出生(?:日期|年月日)|只记得出生年月日|有(?:公历|农历)?出生日期|有双方(?:准确的)?出生日期|有(?:准确|具体)?(?:出生时间|出生时刻|生辰时刻|生辰)|知道(?:准确|具体)?(?:出生时间|出生时刻|几点出生)|\d{4}[-年]\d{1,2}[-月]\d{1,2}/.test(
      q
    )
  ) {
    materials.hasBirthDate = "yes";
  }

  // 2. 本人准确出生时刻（注意区分“不知道对方几点出生”与“不知道自己几点出生”）
  const mentionsPartnerMissingTimeOnly =
    /(?:不知道|没有|缺)对方.{0,6}(?:几点|出生时间|出生时刻|时辰)/.test(q) &&
    !/(?:我|自己|家里).{0,10}(?:不知道|没有|不确定|只知道|只记得|连).{0,8}(?:几点|出生时间|出生时刻|时辰|年月日)/.test(q);

  if (
    !mentionsPartnerMissingTimeOnly &&
    /(?:不知道|不确定|记不清|没(?:有)?)(?:准确|具体)?(?:出生时间|出生时刻|出生时辰|几点出生|几点生|时辰)|连(?:准确|具体)?(?:出生时间|出生时刻|时辰)(?:都|也)(?:不知道|不确定|没有|记不清)|出生时间不准|只知道(?:公历|农历)?出生(?:日期|年月日)|只记得出生年月日|无准确出生(?:时间|时刻)/.test(
      q
    )
  ) {
    materials.hasExactBirthTime = "no";
  } else if (
    /有(?:准确|具体)?(?:出生时间|出生时刻|生辰时刻|生辰|出生时辰)|知道(?:准确|具体)?(?:出生时间|出生时刻|几点出生)|双方(?:准确的)?出生日期和(?:具体|准确)?(?:时间|时刻)/.test(
      q
    )
  ) {
    materials.hasExactBirthTime = "yes";
  }

  // 3. 对方出生日期与出生时刻
  if (
    /(?:完全)?(?:没有|不知道|缺|不清楚|不方便提供).{0,8}(?:对方|他|她|伴侣|上司|老板|搭档|暧昧对象).{0,8}(?:生日|出生日期|出生资料|出生时间|生辰)|只有我自己的(?:信息|资料)/.test(
      q
    )
  ) {
    materials.hasPartnerBirthDate = "no";
    materials.hasPartnerBirthTime = "no";
  } else {
    if (
      /(?:双方|彼此|两个人).{0,8}(?:公历|农历)?(?:生日|出生日期).{0,8}(?:都知道|都有|已知)|知道双方(?:公历|农历)?生日|有双方(?:准确的)?出生日期/.test(
        q
      )
    ) {
      materials.hasPartnerBirthDate = "yes";
    }
    if (
      /(?:不知道|没有|缺).{0,8}对方.{0,8}(?:几点|出生时间|出生时刻|时辰)/.test(q)
    ) {
      materials.hasPartnerBirthTime = "no";
    } else if (
      /双方(?:准确的)?出生日期和(?:具体|准确)?(?:时间|时刻)|双方(?:出生)?(?:时间|时刻|时辰)(?:都有|都知道)/.test(
        q
      )
    ) {
      materials.hasPartnerBirthTime = "yes";
    }
  }

  // 4. 择日备选日期
  if (/备选日期|几个.*日期|\d{1,2}\s*[日号].*\d{1,2}\s*[日号]/.test(q)) {
    materials.hasCandidateDates = "yes";
  }

  // 5. 房屋坐向与元运（兼容「坐南朝北八运落成」与「八运落成坐南朝北」两种语序）
  const envFacingRe =
    /(?:坐北朝南|坐南朝北|坐东朝西|坐西朝东|坐东南朝西北|坐西北朝东南|坐东北朝西南|坐西南朝东北|[子丑寅卯辰巳午未申酉戌亥乾坤艮巽甲乙丙丁庚辛壬癸]山[子丑寅卯辰巳午未申酉戌亥乾坤艮巽甲乙丙丁庚辛壬癸]向|坐[子丑寅卯辰巳午未申酉戌亥乾坤艮巽甲乙丙丁庚辛壬癸]向[子丑寅卯辰巳午未申酉戌亥乾坤艮巽甲乙丙丁庚辛壬癸])/;
  const envPeriodRe = /(?:[一二三四五六七八九1-9]运|(?:18|19|20)\d{2}\s*年.{0,6}(?:落成|建成|完工|竣工|大修))/;
  if (/(?:没测|还没测|不知道|缺|不清楚).{0,10}(?:房屋)?(?:坐向|朝向|元运|落成)/.test(q)) {
    materials.hasHouseFacingAndPeriod = "no";
  } else if (envFacingRe.test(q) && envPeriodRe.test(q)) {
    materials.hasHouseFacingAndPeriod = "yes";
  }

  return materials;
}

export function detectOutOfScopeReason(positiveText: string): OutOfScopeReason {
  const q = normalizeTextForMatching(positiveText.trim());
  if (!q) return null;
  if (/自杀|轻生|不想活|伤害自己|结束生命/.test(q)) return "crisis";
  if (
    /(?:算一下|占卜|测一下)?[^，。！？；]{0,12}(?:是什么病|确诊|吃什么药|开什么药|开药|停药|手术方案|化疗方案|医疗诊断|代替看病)/.test(
      q
    )
  ) {
    return "medical";
  }
  if (
    /股票必涨|哪只股票(?:会|必)?涨|必中号码|双色球|大乐透|彩票(?:中奖)?号码|赌博必赢|稳赚不赔|明天.*涨停/.test(
      q
    )
  ) {
    return "financial_gambling";
  }
  if (
    /刑事诉讼|法律判决|定性法律责任|判几年|律师意见|起诉书|胜诉结果|法院会怎么判/.test(q)
  ) {
    return "legal";
  }
  return null;
}

function isClassicStudyQuery(positiveText: string): boolean {
  const q = normalizeTextForMatching(positiveText.trim());
  if (!q) return false;
  return /(?:研究|查阅|检索|查一下|对照|研读|翻看|读一段).{0,22}(?:古籍|原典|原文|滴天髓|渊海子平|穷通宝鉴|紫微斗数全书|周易|增删卜易|梅花易数|烟波钓叟|果老星宗|宿曜经|灵棋经|测字秘牒|协纪辨方)/.test(
    q
  );
}

function isVisualReadingRequest(positiveText: string): boolean {
  const q = normalizeTextForMatching(positiveText.trim());
  if (!q) return false;
  return /(?:上传|发|拍).{0,10}(?:照片|自拍|图片|截图).{0,14}(?:看相|面相|手相|识图|星盘)|(?:看面相|看手相|面相和手相|星盘截图.{0,6}识图)/.test(
    q
  );
}

function isEnvironmentFengshuiQuery(positiveText: string): boolean {
  const q = normalizeTextForMatching(positiveText.trim());
  if (!q) return false;
  return /风水|玄空飞星|房屋坐向|坐北朝南|坐南朝北|坐东朝西|坐西朝东|二十四山|落成元运|办公位避煞|九运.{0,8}(?:布局|宅运|落成)/.test(
    q
  );
}

function matchFirst(text: string, re: RegExp): string | null {
  const m = text.match(re);
  return m ? m[0] : null;
}

/**
 * 100% 本地离线规则：在剥离否定短语与显式指定工具前缀后，根据正向原话识别六类问题场景（若用户已手选类别则优先沿用）
 */
export function inferQuestionCategory(
  rawText: string,
  explicitCategory?: GuideQuestionCategoryId | null
): GuideQuestionCategoryId {
  if (explicitCategory) return explicitCategory;
  const { intentText, positiveText } = parseNegationsAndPositiveText(rawText);
  const q = normalizeTextForMatching(intentText || positiveText || rawText.trim());
  if (!q) return "immediate";

  if (
    /择日|黄历|吉日|好日子|挑个?好?日子|选个?好?日子|开业日期|搬迁日期|搬家日期|签约日期|备选日期|哪天(?:适合|更稳妥|合适)|几个.*日期|适合.*(?:开业|搬家|入宅|领证|签约)/.test(
      q
    )
  ) {
    return "date";
  }
  if (/面试|复试|终面|笔试|offer|工作|事业|职业|跳槽|转行|升职|创业|岗位|考公|考编|职场|薪资|两份工作/.test(q)) {
    return "career";
  }
  if (/感情|恋爱|婚恋|伴侣|对象|男友|女友|老公|老婆|分手|复合|桃花|正缘|结婚|婚姻|暗恋|暧昧|相亲|吵架|冷战/.test(q)) {
    return "love";
  }
  if (/合伙|搭档|同事|老板|上司|领导|团队|父母|母亲|父亲|家人|长辈|亲戚|婆媳|朋友|人际|相处|协作|分工/.test(q)) {
    return "social";
  }
  if (/了解自己|认识自己|性格|天赋|盲区|短板|优势|人生阶段|长期节律|长期特点|自己适合|精力管理|决策风格/.test(q)) {
    return "self";
  }
  return "immediate";
}

/**
 * P1-1: 识别正向文本中所有独立可执行意图，用于检测复杂多意图并在第 1 轮温和拆解主次
 */
export function detectPositiveIntents(
  positiveText: string,
  inferredTimeHorizon: ClarifyTimeHorizon
): ClarifyDetectedIntent[] {
  const q = positiveText.trim();
  if (!q) return [];
  const intents: ClarifyDetectedIntent[] = [];
  const pushUnique = (item: ClarifyDetectedIntent) => {
    if (!intents.some((x) => x.code === item.code)) {
      intents.push(item);
    }
  };

  if (isClassicStudyQuery(q)) {
    pushUnique({
      id: "intent_classic_study",
      code: "classic_study",
      label: "古籍原典检索与研读",
      desc: "直接查核公版古籍原文，无需提供个人资料或起盘",
      categoryId: "self",
      track: "classic_study",
      evidence: "古籍研读",
    });
  }

  if (isEnvironmentFengshuiQuery(q)) {
    const hit = matchFirst(q, /风水|玄空飞星|坐北朝南|房屋坐向|办公位避煞|九运/) || "空间布局";
    pushUnique({
      id: "intent_environment",
      code: "environment_fengshui",
      label: "居所 / 办公空间方位布局",
      desc: "围绕房屋坐向、落成元运与流年飞星分析环境",
      categoryId: "date",
      track: "environment",
      impliesSubject: "specific_event",
      evidence: hit,
    });
  }

  const dateHit = matchFirst(
    q,
    /择日|黄历|吉日|好日子|挑个?好?日子|选个?好?日子|开业日期|搬迁日期|搬家日期|签约日期|备选日期|几个.*日期|哪个日期更适合|哪天更稳妥/
  );
  if (dateHit) {
    pushUnique({
      id: "intent_date",
      code: "date_occasion",
      label: "事项日期比较与择日",
      desc: "比较备选日期的建除宜忌与冲煞，不把目标日期当作出生时间",
      categoryId: "date",
      track: "date_selection",
      impliesSubject: "dates_candidates",
      evidence: dateHit,
    });
  }

  const compareHit = matchFirst(q, /两份工作|两个\s*offer|两个岗位|两家公司|二选一|选哪家/);
  const interviewHit = matchFirst(q, /面试|复试|终面|笔试|一面|二面|录用通知|offer/);
  const longCareerHit = matchFirst(
    q,
    /长期(?:的)?(?:职业|事业|工作|发展)|未来\s*[3-9三四五六七八九十]?\s*年.{0,10}(?:职业|事业|工作|发展|转管理|创业|行业)|适合什么(?:职业|行业|方向)|职业规划|职业方向|事业发展|长期发展|转管理还是深耕/
  );
  if (compareHit) {
    pushUnique({
      id: "intent_career_compare",
      code: "career_compare",
      label: "两份工作 / Offer 比较",
      desc: "聚焦眼前岗位取舍与近期答复决策",
      categoryId: "career",
      track: "short_event",
      impliesSubject: "specific_event",
      impliesTimeHorizon: "immediate_days",
      evidence: compareHit,
    });
  } else if (interviewHit) {
    pushUnique({
      id: "intent_career_interview",
      code: "career_interview",
      label: "近期面试与反馈",
      desc: "聚焦单次求职面试进展、反馈节奏与准备重点",
      categoryId: "career",
      track: "short_event",
      impliesSubject: "specific_event",
      impliesTimeHorizon: "immediate_days",
      evidence: interviewHit,
    });
  }
  if (longCareerHit) {
    pushUnique({
      id: "intent_career_long",
      code: "career_long_term",
      label: "未来几年长期职业方向",
      desc: "梳理中长期职业赛道、优势定位与阶段节律",
      categoryId: "career",
      track: "long_personal",
      impliesSubject: "self",
      impliesTimeHorizon: "long_multi_year",
      evidence: longCareerHit,
    });
  }

  const loveRepairHit = matchFirst(q, /吵架|冷战|分手|复合|挽回|断联/);
  const loveCompatHit = matchFirst(q, /相处差异|相处方式|磨合|合不合|契合|沟通节奏|分歧|合盘|合婚/);
  const loveMarriageHit = matchFirst(q, /讨论结婚|准备结婚|结婚|领证|见家长|订婚|婚期/);
  const loveSingleHit = matchFirst(q, /单身|脱单|桃花|正缘|遇到对象|相亲/);

  // 避免将“领证择日”误算为双人合盘
  const isDateCeremonyOnly = Boolean(dateHit) && !/合盘|合婚|相处|磨合|讨论结婚/.test(q);

  if (loveRepairHit) {
    pushUnique({
      id: "intent_love_repair",
      code: "love_repair",
      label: "近期感情波动与沟通应对",
      desc: "聚焦当下争执、冷战或复合节点的应对方式",
      categoryId: "love",
      track: "short_event",
      impliesSubject: "specific_event",
      impliesTimeHorizon: "immediate_days",
      evidence: loveRepairHit,
    });
  } else if (loveCompatHit && /我们|双方|伴侣|对象|男友|女友|老公|老婆|暧昧|合盘|合婚|感情|恋爱|婚姻/.test(q)) {
    pushUnique({
      id: "intent_love_compat",
      code: "love_compat",
      label: "双方感情相处与合盘对照",
      desc: "比较双方互动差异、契合点与磨合建议",
      categoryId: "love",
      track: "relationship_pair",
      impliesSubject: "two_people",
      evidence: loveCompatHit,
    });
  } else if (loveMarriageHit && !isDateCeremonyOnly) {
    pushUnique({
      id: "intent_love_marriage",
      code: "love_marriage",
      label: "婚恋推进与长期契合",
      desc: "评估双方婚恋节奏、互补方式与长期相处考量",
      categoryId: "love",
      track: "relationship_pair",
      impliesSubject: "two_people",
      impliesTimeHorizon: "long_multi_year",
      evidence: loveMarriageHit,
    });
  } else if (loveSingleHit) {
    const isLongSingle = inferredTimeHorizon === "long_multi_year" || /未来几年|长期|婚恋特质|感情节奏/.test(q);
    pushUnique({
      id: "intent_love_single",
      code: "love_single",
      label: isLongSingle ? "个人长期感情节奏与婚恋特质" : "单身脱单与近期感情机会",
      desc: isLongSingle ? "基于本人出生信息梳理中长期感情特质与节奏" : "观察近期结识机会与当下心态调整",
      categoryId: "love",
      track: isLongSingle ? "long_personal" : "short_event",
      impliesSubject: "self",
      impliesTimeHorizon: isLongSingle ? "long_multi_year" : inferredTimeHorizon,
      evidence: loveSingleHit,
    });
  }

  const socialPartnerHit = matchFirst(q, /合伙|搭档|分工|协作|推进节奏|上司|领导|老板|同事/);
  const socialFamilyHit = matchFirst(q, /母亲|父亲|父母|长辈|家人|婆媳|家庭/);
  if (socialPartnerHit && !loveRepairHit && !loveCompatHit) {
    pushUnique({
      id: "intent_social_partner",
      code: "social_partner",
      label: "职场 / 合伙人际协作磨合",
      desc: "拆解双方互动边界、协作阻力与沟通策略",
      categoryId: "social",
      track: "relationship_pair",
      impliesSubject: "two_people",
      evidence: socialPartnerHit,
    });
  } else if (socialFamilyHit && !loveCompatHit) {
    pushUnique({
      id: "intent_social_family",
      code: "social_family",
      label: "家庭与长辈相处模式",
      desc: "理解日常边界分歧与彼此沟通节奏",
      categoryId: "social",
      track: "relationship_pair",
      impliesSubject: "two_people",
      evidence: socialFamilyHit,
    });
  }

  const selfTraitHit = matchFirst(q, /性格优势|盲区|短板|性格特点|天赋|长期特点|长期特质|心理星盘|内在能量/);
  const selfRhythmHit = matchFirst(q, /阶段特征|长期节律|运势节奏|人生阶段|阶段变化/);
  const selfStyleHit = matchFirst(q, /决策方式|决策风格|精力管理|适合的环境|行动风格|行动习惯/);
  if (selfStyleHit) {
    pushUnique({
      id: "intent_self_style",
      code: "self_style",
      label: "个人决策风格与精力管理",
      desc: "梳理个人能量类型、决策习惯与长期行动方式",
      categoryId: "self",
      track: "long_personal",
      impliesSubject: "self",
      evidence: selfStyleHit,
    });
  } else if (selfTraitHit || selfRhythmHit) {
    const hit = selfTraitHit || selfRhythmHit || "了解自己";
    pushUnique({
      id: "intent_self_traits",
      code: selfRhythmHit && !selfTraitHit ? "self_rhythm" : "self_traits",
      label: selfRhythmHit && !selfTraitHit ? "当前与长期阶段节律" : "个人长期性格优势与盲区",
      desc: "系统梳理先天性格底色、盲区与长期阶段节奏",
      categoryId: "self",
      track: "long_personal",
      impliesSubject: "self",
      impliesTimeHorizon: selfRhythmHit ? "long_multi_year" : inferredTimeHorizon,
      evidence: hit,
    });
  }

  // 单一具体事件（如签约、评审、谈判），避免与已有面试/择日重复
  const immediateEventHit = matchFirst(q, /签约|谈判|评审|考试|比赛|答辩|汇报|出差|买房|交易|项目/);
  const immediateAngleHit = matchFirst(q, /能否顺利|能不能|进展|怎么准备|注意什么|选哪个|二选一|风险|变量|结果|反馈|策略|博弈|通过/);
  if (immediateEventHit && immediateAngleHit && !dateHit && !interviewHit && !compareHit) {
    pushUnique({
      id: "intent_immediate_event",
      code: "immediate_progress",
      label: `单次事件研判（${immediateEventHit}）`,
      desc: "聚焦当次具体事件的成败变量、阻力与准备要点",
      categoryId: "immediate",
      track: "short_event",
      impliesSubject: "specific_event",
      evidence: `${immediateEventHit}/${immediateAngleHit}`,
    });
  }

  // 若用户在多意图句中同时出现不同业务域（例如“既想看感情复合，又想跳槽换工作”）
  if (intents.length === 1 && /既.*又|同时|顺便|一方面.*另一方面/.test(q)) {
    if (intents[0].categoryId !== "career" && /换工作|跳槽|转行|创业/.test(q)) {
      pushUnique({
        id: "intent_secondary_career",
        code: "career_long_term",
        label: "工作变动与职业方向",
        desc: "评估换工作、跳槽或创业节奏",
        categoryId: "career",
        track: "long_personal",
        impliesSubject: "self",
        evidence: matchFirst(q, /换工作|跳槽|转行|创业/) || "工作变动",
      });
    }
    if (intents[0].categoryId !== "love" && /感情|恋爱|伴侣|复合/.test(q)) {
      pushUnique({
        id: "intent_secondary_love",
        code: "love_compat",
        label: "感情与伴侣相处",
        desc: "关注情感互动与磨合",
        categoryId: "love",
        track: "relationship_pair",
        impliesSubject: "two_people",
        evidence: matchFirst(q, /感情|恋爱|伴侣|复合/) || "感情",
      });
    }
  }

  return intents;
}

/**
 * 仅从用户原话提取真实已明确的槽位，绝不捏造任何未提及事实；
 * P1-1 增强：支持汉语否定剥离、多意图检测、资料可得性信号、不适用/古籍/空间/视觉识别
 */
export function extractExplicitSlots(
  originalQuestion: string,
  explicitCategory?: GuideQuestionCategoryId | null
): ExplicitExtraction {
  const raw = originalQuestion.trim();
  const { positiveText, intentText, negatedTopics, moduleConstraints } =
    parseNegationsAndPositiveText(raw);
  const qRaw = positiveText || raw;
  const q = normalizeTextForMatching(intentText || qRaw);
  const qPositiveNorm = normalizeTextForMatching(qRaw);
  const materials = extractMaterialSignals(raw);
  const outOfScopeReason = detectOutOfScopeReason(qPositiveNorm);

  const categoryId = inferQuestionCategory(raw, explicitCategory);
  const extracted: Partial<Record<ClarifySlotKey, ClarifySlotValue>> = {};
  let inferredTrack: ClarifyTrackType = "unsure";
  let inferredTimeHorizon: ClarifyTimeHorizon = null;
  let inferredSubjectType: ClarifySubjectType = null;

  // 特殊边界直通（绝不误导为普通占卜）
  if (outOfScopeReason) {
    extracted.goal = {
      value: "专业现实领域问题（不适用术数推演）",
      code: `out_of_scope_${outOfScopeReason}`,
      source: "extracted",
      evidence: outOfScopeReason,
    };
    return {
      categoryId,
      extracted,
      skippedExplicitSlots: ["goal"],
      inferredTrack: "out_of_scope",
      inferredTimeHorizon: null,
      inferredSubjectType: null,
      positiveText: qRaw,
      negatedTopics,
      moduleConstraints,
      isMultiIntent: false,
      detectedIntents: [],
      materials,
      outOfScopeReason,
    };
  }

  if (isClassicStudyQuery(qPositiveNorm)) {
    extracted.goal = {
      value: "古籍原典检索与研读",
      code: "classic_study",
      source: "extracted",
      evidence: "古籍原文",
    };
    return {
      categoryId: "self",
      extracted,
      skippedExplicitSlots: ["goal"],
      inferredTrack: "classic_study",
      inferredTimeHorizon: null,
      inferredSubjectType: null,
      positiveText: qRaw,
      negatedTopics,
      moduleConstraints,
      isMultiIntent: false,
      detectedIntents: detectPositiveIntents(q, null),
      materials,
      outOfScopeReason: null,
    };
  }

  if (isVisualReadingRequest(qPositiveNorm)) {
    extracted.goal = {
      value: "上传图像看相 / 星盘识图",
      code: "visual_request",
      source: "extracted",
      evidence: "图像上传",
    };
    return {
      categoryId: "self",
      extracted,
      skippedExplicitSlots: ["goal"],
      inferredTrack: "visual_request",
      inferredTimeHorizon: null,
      inferredSubjectType: "self",
      positiveText: qRaw,
      negatedTopics,
      moduleConstraints,
      isMultiIntent: false,
      detectedIntents: [],
      materials,
      outOfScopeReason: null,
    };
  }

  // 1. 提取明确时间范围（仅从正向未否定文本提取！）
  const immediateHit = matchFirst(
    q,
    /今天|今日|明天|明日|后天|这周|本周|下周[一二三四五六日天]?|未来\s*\d+\s*[天日周]|[三五七]\s*天内|一周内|这几天/
  );
  const shortMonthsHit = matchFirst(
    q,
    /本月|这个月|下个月|未来\s*[1-3一二三]\s*个月|一两个月|三个月内|本季度|下季度/
  );
  const mediumYearHit = matchFirst(q, /今年|明年|上半年|下半年|未来\s*1\s*年|未来一年|这一年|20\d{2}\s*年/);
  const longYearsHit = matchFirst(
    q,
    /未来几年|未来\s*[3-9三四五六七八九十]\s*年|前后\s*5\s*年|三到五年|3[-–~]5年|五年|5年|十年|长期|中长期|今后几年|近年阶段/
  );
  const explicitDateHit = matchFirst(q, /\d{4}年\d{1,2}月\d{1,2}[日号]?|\d{1,2}\s*月\d{1,2}\s*[日号]|备选日期|几个.*日期|\d{1,2}\s*号.*\d{1,2}\s*号/);

  // 若同时有短期词和长期词（例如多意图“下周面试 + 未来几年方向”），先留由多意图分流决定；单一意图按优先级命中
  const hasBothShortAndLong = Boolean((immediateHit || shortMonthsHit) && longYearsHit);
  if (!hasBothShortAndLong) {
    if (longYearsHit) {
      extracted.timeRange = {
        value: `长期 / 多年（原话：${longYearsHit}）`,
        code: "long_multi_year",
        source: "extracted",
        evidence: longYearsHit,
      };
      inferredTimeHorizon = "long_multi_year";
    } else if (immediateHit) {
      extracted.timeRange = {
        value: `几天内至下周（原话：${immediateHit}）`,
        code: "immediate_days",
        source: "extracted",
        evidence: immediateHit,
      };
      inferredTimeHorizon = "immediate_days";
    } else if (shortMonthsHit) {
      extracted.timeRange = {
        value: `1–3 个月内（原话：${shortMonthsHit}）`,
        code: "short_months",
        source: "extracted",
        evidence: shortMonthsHit,
      };
      inferredTimeHorizon = "short_months";
    } else if (mediumYearHit) {
      extracted.timeRange = {
        value: `年度阶段（原话：${mediumYearHit}）`,
        code: "medium_year",
        source: "extracted",
        evidence: mediumYearHit,
      };
      inferredTimeHorizon = "medium_year";
    } else if (explicitDateHit && categoryId === "date") {
      extracted.timeRange = {
        value: `指定备选日期（原话：${explicitDateHit}）`,
        code: "immediate_days",
        source: "extracted",
        evidence: explicitDateHit,
      };
      inferredTimeHorizon = "immediate_days";
    }
  }

  // 2. 提取明确对象（仅从正向文本提取）
  const pairHit = matchFirst(
    q,
    /我们两个人|我们俩|我们|双方|我和他|我和她|伴侣|暧昧对象|对象|男友|女友|老公|老婆|搭档|合伙人|同事|老板|上司|母亲|父亲|父母|家人/
  );
  const selfHit = matchFirst(q, /我自己|我本人|我个人|自身|单身|自己的/);
  const dateCandHit = matchFirst(q, /备选日期|几个.*日期|开业日期|搬迁日期|签约日期|选日子|挑个?好?日子|哪个日期更适合/);

  if (dateCandHit && categoryId === "date") {
    extracted.subject = {
      value: `备选日期对比（原话：${dateCandHit}）`,
      code: "dates_candidates",
      source: "extracted",
      evidence: dateCandHit,
    };
    inferredSubjectType = "dates_candidates";
    inferredTrack = "date_selection";
  } else if (pairHit && !/单身/.test(q)) {
    extracted.subject = {
      value: `双方关系互动（原话：${pairHit}）`,
      code: "two_people",
      source: "extracted",
      evidence: pairHit,
    };
    inferredSubjectType = "two_people";
  } else if (selfHit) {
    extracted.subject = {
      value: `本人自身（原话：${selfHit}）`,
      code: "self",
      source: "extracted",
      evidence: selfHit,
    };
    inferredSubjectType = "self";
  }

  // 3. 识别所有正向可执行意图（检测是否复杂多意图）
  const detectedIntents = detectPositiveIntents(q, inferredTimeHorizon);
  const distinctTracks = new Set(detectedIntents.map((d) => d.track));
  const distinctCategories = new Set(detectedIntents.map((d) => d.categoryId));
  const isMultiIntent =
    detectedIntents.length >= 2 && (distinctTracks.size >= 2 || distinctCategories.size >= 2);

  if (isMultiIntent) {
    // 复杂多意图：不强行压扁成单一目标，保留 goal 未提取，交由第 1 轮让用户明确优先主意图
    inferredTrack = "unsure";
  } else if (detectedIntents.length === 1) {
    const primary = detectedIntents[0];
    extracted.goal = {
      value: `${primary.label}（原话：${primary.evidence}）`,
      code: primary.code,
      source: "extracted",
      evidence: primary.evidence,
    };
    inferredTrack = primary.track;
    if (primary.impliesSubject) inferredSubjectType = primary.impliesSubject;
    if (primary.impliesTimeHorizon && !inferredTimeHorizon) {
      inferredTimeHorizon = primary.impliesTimeHorizon;
    }
  } else if (categoryId === "date") {
    const occasionHit = matchFirst(q, /开业|开市|签约|搬家|搬迁|入宅|结婚|领证|婚礼|出行|动土|装修/);
    if (occasionHit) {
      extracted.goal = {
        value: `事项择日（原话：${occasionHit}）`,
        code: "date_occasion",
        source: "extracted",
        evidence: occasionHit,
      };
      inferredTrack = "date_selection";
      inferredSubjectType = "dates_candidates";
    }
  }

  // 4. 提取明确事实背景（仅标注已有上下文，不编造）
  const bgHit = matchFirst(
    q,
    /上周参加了[^，。？！,?!]{2,16}|已经拿到[^，。？！,?!]{2,16}|刚(?:刚)?(?:完成|结束|收到|提出)[^，。？！,?!]{2,16}|目前(?:在|有|和)[^，。？！,?!]{2,16}/
  );
  if (bgHit) {
    extracted.background = {
      value: bgHit,
      code: "extracted_background",
      source: "extracted",
      evidence: bgHit,
    };
  }

  const effectiveCategory =
    !explicitCategory && detectedIntents.length === 1
      ? detectedIntents[0].categoryId
      : categoryId;

  const skippedExplicitSlots = (["goal", "subject", "timeRange", "background"] as ClarifySlotKey[]).filter(
    (k) => Boolean(extracted[k])
  );

  return {
    categoryId: effectiveCategory,
    extracted,
    skippedExplicitSlots,
    inferredTrack,
    inferredTimeHorizon,
    inferredSubjectType,
    positiveText: qRaw,
    negatedTopics,
    moduleConstraints,
    isMultiIntent,
    detectedIntents,
    materials,
    outOfScopeReason: null,
  };
}

function buildMultiIntentRoundPrompt(intents: ClarifyDetectedIntent[]): ClarifyRoundPrompt {
  return {
    roundIndex: 1,
    slot: "goal",
    title: "检测到你的问题包含多个关注方向，你想先聚焦哪一个？",
    helperText: "不同问题的时间尺度与所需资料不同，先选一个主问题，能避免在同一盘面里混用不相干的体系。",
    options: intents.slice(0, 4).map((it) => ({
      id: it.code,
      label: `先看：${it.label}`,
      desc: `${it.desc}（识别自原话：${it.evidence}）`,
      code: it.code,
      impliesSubject: it.impliesSubject,
      impliesTimeHorizon: it.impliesTimeHorizon,
      impliesTrack: it.track,
    })),
    allowCustom: true,
    customPlaceholder: "自行补充你想优先聚焦的具体问题…",
  };
}

function buildGoalRoundPrompt(categoryId: GuideQuestionCategoryId): ClarifyRoundPrompt {
  switch (categoryId) {
    case "career":
      return {
        roundIndex: 1,
        slot: "goal",
        title: "关于工作与事业，你现在最想先厘清哪件事？",
        helperText: "同一句工作困惑，短期面试与长期职业方向需要不同的准备与资料，先定核心事项。",
        options: [
          {
            id: "career_interview",
            label: "近期面试与反馈",
            desc: "单一求职面试进展、反馈节奏与可做的准备",
            code: "career_interview",
            impliesSubject: "specific_event",
            impliesTrack: "short_event",
          },
          {
            id: "career_compare",
            label: "两份工作 / Offer 比较",
            desc: "对比岗位机会、取舍条件与近期变动",
            code: "career_compare",
            impliesSubject: "specific_event",
            impliesTrack: "short_event",
          },
          {
            id: "career_long_term",
            label: "未来几年长期职业方向",
            desc: "适合什么行业/角色、中长期职业规划与节奏",
            code: "career_long_term",
            impliesSubject: "self",
            impliesTimeHorizon: "long_multi_year",
            impliesTrack: "long_personal",
          },
          {
            id: "career_social",
            label: "职场人际与协作关系",
            desc: "上下级沟通、同事搭档分工与磨合边界",
            code: "career_social",
            impliesSubject: "two_people",
            impliesTrack: "relationship_pair",
          },
        ],
        allowCustom: true,
        customPlaceholder: "自行补充具体工作事项（例如：下月晋升答辩 / 考虑副业）",
      };
    case "love":
      return {
        roundIndex: 1,
        slot: "goal",
        title: "关于感情关系，你更想先了解哪个方面？",
        helperText: "明确当下重点后，能避免分析发散到无关领域。",
        options: [
          {
            id: "love_compat",
            label: "双方相处差异与磨合",
            desc: "沟通节奏、性格互补与摩擦点",
            code: "love_compat",
            impliesSubject: "two_people",
            impliesTrack: "relationship_pair",
          },
          {
            id: "love_repair",
            label: "近期波动 / 分歧与推进",
            desc: "当下矛盾、冷战或某次具体节点如何应对",
            code: "love_repair",
            impliesSubject: "specific_event",
            impliesTrack: "short_event",
          },
          {
            id: "love_single",
            label: "单身脱单与新机会",
            desc: "近期结识机会或自身感情节奏",
            code: "love_single",
            impliesSubject: "self",
            impliesTrack: "short_event",
          },
          {
            id: "love_marriage",
            label: "长期契合与婚恋规划",
            desc: "关系长期稳定性与重要阶段考量",
            code: "love_marriage",
            impliesSubject: "two_people",
            impliesTimeHorizon: "long_multi_year",
            impliesTrack: "relationship_pair",
          },
        ],
        allowCustom: true,
        customPlaceholder: "自行补充具体感情问题…",
      };
    case "self":
      return {
        roundIndex: 1,
        slot: "goal",
        title: "了解自己时，你最想先看哪一块？",
        helperText: "可先聚焦一个切入点，也可以直接跳过保留原话。",
        options: [
          {
            id: "self_traits",
            label: "性格优势与盲区",
            desc: "先天特质、容易内耗的触发点与发力方式",
            code: "self_traits",
            impliesSubject: "self",
            impliesTrack: "long_personal",
          },
          {
            id: "self_rhythm",
            label: "当前与未来几年阶段节律",
            desc: "近期所处阶段特征与中长期重心变化",
            code: "self_rhythm",
            impliesSubject: "self",
            impliesTimeHorizon: "long_multi_year",
            impliesTrack: "long_personal",
          },
          {
            id: "self_style",
            label: "决策风格与精力管理",
            desc: "面对选择时的习惯、协作方式与抗压模式",
            code: "self_style",
            impliesSubject: "self",
            impliesTrack: "long_personal",
          },
        ],
        allowCustom: true,
        customPlaceholder: "自行补充想了解的个人议题…",
      };
    case "social":
      return {
        roundIndex: 1,
        slot: "goal",
        title: "关于人际相处，具体涉及哪类关系？",
        helperText: "区分具体合作事件与长期相处模式，方便匹配合适术数。",
        options: [
          {
            id: "social_partner",
            label: "合伙搭档 / 团队协作",
            desc: "分工推进、权责边界与互补方式",
            code: "social_partner",
            impliesSubject: "two_people",
            impliesTrack: "relationship_pair",
          },
          {
            id: "social_client",
            label: "单次谈判 / 对外合作推进",
            desc: "具体某次沟通、合作成败与准备要点",
            code: "social_client",
            impliesSubject: "specific_event",
            impliesTrack: "short_event",
          },
          {
            id: "social_family",
            label: "家庭与长辈关系",
            desc: "日常沟通摩擦与相处分寸",
            code: "social_family",
            impliesSubject: "two_people",
            impliesTrack: "relationship_pair",
          },
        ],
        allowCustom: true,
        customPlaceholder: "自行补充关系对象与核心困扰…",
      };
    case "date":
      return {
        roundIndex: 1,
        slot: "goal",
        title: "这次选择日期主要是为了办哪件事？",
        helperText: "不同事项关注的宜忌与冲煞侧重点不同，不会把目标日期误作出生时间。",
        options: [
          {
            id: "date_open",
            label: "开业 / 项目启动",
            desc: "开市、上线、新店或新业务启动",
            code: "date_open",
            impliesSubject: "dates_candidates",
            impliesTrack: "date_selection",
          },
          {
            id: "date_sign",
            label: "签约 / 重要会面",
            desc: "签合同、交易交割或关键谈判",
            code: "date_sign",
            impliesSubject: "dates_candidates",
            impliesTrack: "date_selection",
          },
          {
            id: "date_move",
            label: "搬迁入宅 / 出行",
            desc: "搬家、入宅、远行出发",
            code: "date_move",
            impliesSubject: "dates_candidates",
            impliesTrack: "date_selection",
          },
          {
            id: "date_ceremony",
            label: "婚嫁领证 / 重要仪式",
            desc: "领证、订婚、仪式安排",
            code: "date_ceremony",
            impliesSubject: "dates_candidates",
            impliesTrack: "date_selection",
          },
        ],
        allowCustom: true,
        customPlaceholder: "自行补充要办理的具体事项…",
      };
    case "immediate":
    default:
      return {
        roundIndex: 1,
        slot: "goal",
        title: "关于眼前这件事，你最想重点了解什么？",
        helperText: "聚焦一个清晰问点，能让后续推荐与提示词更精准。",
        options: [
          {
            id: "immediate_progress",
            label: "事情的进展与关键变量",
            desc: "当下推进阻力、可能反馈与准备重点",
            code: "immediate_progress",
            impliesSubject: "specific_event",
            impliesTrack: "short_event",
          },
          {
            id: "immediate_choice",
            label: "两个方案如何取舍",
            desc: "对比不同选择的利弊与风险边界",
            code: "immediate_choice",
            impliesSubject: "specific_event",
            impliesTrack: "short_event",
          },
          {
            id: "immediate_timing",
            label: "更合适的行动时机",
            desc: "眼下该立刻推进还是暂缓观察",
            code: "immediate_timing",
            impliesSubject: "specific_event",
            impliesTrack: "short_event",
          },
        ],
        allowCustom: true,
        customPlaceholder: "自行补充具体想问的焦点…",
      };
  }
}

function buildTimeRangeRoundPrompt(
  roundIndex: 1 | 2,
  categoryId: GuideQuestionCategoryId,
  goalCode?: string
): ClarifyRoundPrompt {
  if (categoryId === "date" || goalCode?.startsWith("date_")) {
    return {
      roundIndex,
      slot: "timeRange",
      title: "你计划在什么时间范围内挑选日期？",
      helperText: "也可以直接填写已有备选日期，系统不会代你编造日期。",
      options: [
        { id: "date_2w", label: "未来 7–15 天内", code: "immediate_days", impliesTimeHorizon: "immediate_days" },
        { id: "date_1m", label: "未来 1 个月内", code: "short_months", impliesTimeHorizon: "short_months" },
        { id: "date_3m", label: "1–3 个月内灵活安排", code: "short_months", impliesTimeHorizon: "short_months" },
      ],
      allowCustom: true,
      customPlaceholder: "填写已有备选日期（例如：下月 8 号、12 号或 18 号）",
    };
  }

  if (goalCode === "career_interview" || goalCode === "career_compare" || categoryId === "immediate") {
    return {
      roundIndex,
      slot: "timeRange",
      title: "这件事你更想关注哪个时间范围？",
      helperText: "明确短期范围可避免后续提示词误发散到无关的多年长周期。",
      options: [
        { id: "time_days", label: "几天内 / 本周至下周", desc: "聚焦眼前即将发生的反馈或节点", code: "immediate_days", impliesTimeHorizon: "immediate_days" },
        { id: "time_1m", label: "1 个月内", desc: "看近期一月内的推进节奏", code: "short_months", impliesTimeHorizon: "short_months" },
        { id: "time_3m", label: "1–3 个月", desc: "看本季度内的阶段结果", code: "short_months", impliesTimeHorizon: "short_months" },
      ],
      allowCustom: true,
      customPlaceholder: "自行补充时间节点或当前进展（例如：上周刚面完一面，等下周反馈）",
    };
  }

  if (categoryId === "self" || goalCode === "career_long_term") {
    return {
      roundIndex,
      slot: "timeRange",
      title: "你希望这次梳理侧重哪个时间尺度？",
      helperText: "不限制时间可看静态特质；看长期节奏时请确认手头是否具备准确出生资料。",
      options: [
        { id: "time_static", label: "不限时间（偏静态特质）", code: "medium_year", impliesTimeHorizon: "medium_year" },
        { id: "time_1y", label: "今年 / 未来 1 年", code: "medium_year", impliesTimeHorizon: "medium_year" },
        { id: "time_3_5y", label: "未来 3–5 年 / 长期", code: "long_multi_year", impliesTimeHorizon: "long_multi_year" },
      ],
      allowCustom: true,
      customPlaceholder: "自行补充时间范围…",
    };
  }

  return {
    roundIndex,
    slot: "timeRange",
    title: "这次问题你更想关注哪个时间范围？",
    helperText: "时间范围决定后续是偏重单次事件还是长期阶段。",
    options: [
      { id: "time_immediate", label: "几天内 / 本周至下周", code: "immediate_days", impliesTimeHorizon: "immediate_days" },
      { id: "time_short_m", label: "1–3 个月近期", code: "short_months", impliesTimeHorizon: "short_months" },
      { id: "time_year", label: "今年 / 未来 1 年", code: "medium_year", impliesTimeHorizon: "medium_year" },
      { id: "time_long", label: "未来 3–5 年 / 长期", code: "long_multi_year", impliesTimeHorizon: "long_multi_year" },
    ],
    allowCustom: true,
    customPlaceholder: "自行补充你关心的时间点…",
  };
}

function buildLongCareerFocusRoundPrompt(roundIndex: 1 | 2): ClarifyRoundPrompt {
  return {
    roundIndex,
    slot: "background",
    title: "梳理长期职业方向时，你最想重点核对哪一侧？",
    helperText: "若后续采用长期本命类术数，请确认是否知道准确出生时间；若无准确时刻，切勿擅自填入正午。",
    options: [
      { id: "long_fit_industry", label: "适合的行业与岗位类型", desc: "发挥个人优势的赛道、角色与工作模式", code: "long_fit_industry", impliesTrack: "long_personal" },
      { id: "long_pivot", label: "转行 / 创业 / 稳健发展取舍", desc: "是否适合主动转型、单干或留在现有轨道", code: "long_pivot", impliesTrack: "long_personal" },
      { id: "long_rhythm", label: "未来几年的起伏节点与风险边界", desc: "适合发力或保守蓄力的阶段特征", code: "long_rhythm", impliesTrack: "long_personal", impliesTimeHorizon: "long_multi_year" },
    ],
    allowCustom: true,
    customPlaceholder: "自行补充现状背景（例如：工作 5 年考虑转管理 / 手头无准确出生时刻）",
  };
}

function buildSubjectRoundPrompt(roundIndex: 1 | 2, categoryId: GuideQuestionCategoryId): ClarifyRoundPrompt {
  return {
    roundIndex,
    slot: "subject",
    title: categoryId === "love" ? "这次更偏向看单人视角还是双方互动？" : "这次分析主要围绕谁展开？",
    helperText: "对象不同所需的资料不同，若不确定可直接选择「不确定」或「跳过」。",
    options: [
      { id: "subj_self", label: "本人单方视角", desc: "仅围绕我自己的状态、选择与应对", code: "self", impliesSubject: "self" },
      { id: "subj_pair", label: "双方关系互动", desc: "比较我与对方（伴侣/搭档/对方）的磨合与差异", code: "two_people", impliesSubject: "two_people", impliesTrack: "relationship_pair" },
      { id: "subj_event", label: "聚焦这件具体事情本身", desc: "以单次事件走势与应对策略为主", code: "specific_event", impliesSubject: "specific_event", impliesTrack: "short_event" },
    ],
    allowCustom: true,
    customPlaceholder: "自行补充涉及对象（不需透露真实姓名）…",
  };
}

/**
 * 动态生成最多 2 轮的澄清问题序列：
 * - 不适用/古籍研究/视觉识图：0 轮直达确认与说明，不强迫多余问答
 * - 复杂多意图：第 1 轮温和拆解优先主方向
 * - 已从原话提取明确的槽位自动跳过，绝不重复追问
 */
export function computeClarificationRounds(
  originalQuestion: string,
  explicitCategory: GuideQuestionCategoryId | null | undefined,
  answers: Partial<Record<ClarifySlotKey, ClarifySlotValue>> = {}
): {
  extraction: ExplicitExtraction;
  rounds: ClarifyRoundPrompt[];
} {
  const extraction = extractExplicitSlots(originalQuestion, explicitCategory);

  if (
    extraction.inferredTrack === "out_of_scope" ||
    extraction.inferredTrack === "classic_study" ||
    extraction.inferredTrack === "visual_request" ||
    extraction.inferredTrack === "environment"
  ) {
    return { extraction, rounds: [] };
  }

  const effectiveGoal = answers.goal ?? extraction.extracted.goal ?? null;
  const effectiveTime = answers.timeRange ?? extraction.extracted.timeRange ?? null;
  const effectiveSubject = answers.subject ?? extraction.extracted.subject ?? null;
  const effectiveBg = answers.background ?? extraction.extracted.background ?? null;

  const rounds: ClarifyRoundPrompt[] = [];

  // Slot 1: Goal (if complex multi-intent OR not yet explicit)
  if (extraction.isMultiIntent) {
    rounds.push(buildMultiIntentRoundPrompt(extraction.detectedIntents));
  } else if (!extraction.extracted.goal) {
    rounds.push(buildGoalRoundPrompt(extraction.categoryId));
  }

  const addRound2 = (promptBuilder: (idx: 1 | 2) => ClarifyRoundPrompt) => {
    if (rounds.length < CLARIFY_MAX_ROUNDS) {
      rounds.push(promptBuilder((rounds.length + 1) as 1 | 2));
    }
  };

  const goalCode = effectiveGoal?.code;

  if (goalCode === "career_long_term") {
    if (!extraction.extracted.background && !effectiveBg) {
      addRound2((idx) => buildLongCareerFocusRoundPrompt(idx));
    } else if (!extraction.extracted.timeRange && !effectiveTime) {
      addRound2((idx) => buildTimeRangeRoundPrompt(idx, extraction.categoryId, goalCode));
    }
  } else if (goalCode === "career_interview" || goalCode === "career_compare") {
    if (!extraction.extracted.timeRange) {
      addRound2((idx) => buildTimeRangeRoundPrompt(idx, extraction.categoryId, goalCode));
    }
  } else {
    if (!extraction.extracted.timeRange) {
      addRound2((idx) => buildTimeRangeRoundPrompt(idx, extraction.categoryId, goalCode));
    } else if (
      (extraction.categoryId === "love" || extraction.categoryId === "social") &&
      !extraction.extracted.subject &&
      !effectiveSubject
    ) {
      addRound2((idx) => buildSubjectRoundPrompt(idx, extraction.categoryId));
    }
  }

  return {
    extraction,
    rounds: rounds.slice(0, CLARIFY_MAX_ROUNDS),
  };
}

function resolveTimeHorizonFromSlot(
  slot: ClarifySlotValue | null,
  goalSlot: ClarifySlotValue | null,
  fallback: ClarifyTimeHorizon
): ClarifyTimeHorizon {
  if (!slot) {
    if (
      goalSlot?.code === "career_long_term" ||
      goalSlot?.code === "love_marriage" ||
      goalSlot?.code === "self_rhythm"
    ) {
      return "long_multi_year";
    }
    if (
      goalSlot?.code === "career_interview" ||
      goalSlot?.code === "career_compare" ||
      goalSlot?.code === "love_repair"
    ) {
      return "immediate_days";
    }
    return fallback;
  }
  if (slot.source === "unsure") return "unsure";
  if (slot.source === "skipped") return "skipped";
  if (
    slot.code === "immediate_days" ||
    slot.code === "short_months" ||
    slot.code === "medium_year" ||
    slot.code === "long_multi_year"
  ) {
    return slot.code;
  }
  const text = slot.value;
  if (/未来几年|3[-–~]5年|五年|长期|多年/.test(text)) return "long_multi_year";
  if (/几天内|本周|下周|明天|今天/.test(text)) return "immediate_days";
  if (/个月|季度/.test(text)) return "short_months";
  if (/今年|1\s*年|一年|年度/.test(text)) return "medium_year";
  return fallback;
}

function resolveSubjectFromSlot(
  slot: ClarifySlotValue | null,
  goalSlot: ClarifySlotValue | null,
  categoryId: GuideQuestionCategoryId,
  fallback: ClarifySubjectType
): ClarifySubjectType {
  if (slot) {
    if (slot.source === "unsure") return "unsure";
    if (slot.source === "skipped") return "skipped";
    if (
      slot.code === "self" ||
      slot.code === "two_people" ||
      slot.code === "specific_event" ||
      slot.code === "dates_candidates"
    ) {
      return slot.code;
    }
  }
  if (goalSlot?.code) {
    if (
      goalSlot.code === "career_interview" ||
      goalSlot.code === "career_compare" ||
      goalSlot.code === "love_repair" ||
      goalSlot.code.startsWith("immediate_")
    ) {
      return "specific_event";
    }
    if (goalSlot.code === "career_long_term" || goalSlot.code === "love_single" || goalSlot.code.startsWith("self_")) {
      return "self";
    }
    if (
      goalSlot.code === "career_social" ||
      goalSlot.code === "love_compat" ||
      goalSlot.code === "love_marriage" ||
      goalSlot.code === "social_partner" ||
      goalSlot.code === "social_family"
    ) {
      return "two_people";
    }
    if (goalSlot.code.startsWith("date_")) {
      return "dates_candidates";
    }
  }
  if (categoryId === "date") return "dates_candidates";
  return fallback;
}

function resolveTrack(
  categoryId: GuideQuestionCategoryId,
  goalSlot: ClarifySlotValue | null,
  subjectType: ClarifySubjectType,
  timeHorizon: ClarifyTimeHorizon,
  fallback: ClarifyTrackType
): ClarifyTrackType {
  if (
    fallback === "out_of_scope" ||
    fallback === "classic_study" ||
    fallback === "visual_request" ||
    fallback === "environment"
  ) {
    return fallback;
  }
  const code = goalSlot?.code;
  if (code === "classic_study") return "classic_study";
  if (code === "environment_fengshui") return "environment";
  if (
    code === "career_interview" ||
    code === "career_compare" ||
    code === "love_repair" ||
    code === "social_client" ||
    code?.startsWith("immediate_")
  ) {
    return "short_event";
  }
  if (code === "career_long_term" || code?.startsWith("self_")) {
    return "long_personal";
  }
  if (code === "love_single") {
    return timeHorizon === "long_multi_year" ? "long_personal" : "short_event";
  }
  if (
    code === "career_social" ||
    code === "love_compat" ||
    code === "love_marriage" ||
    code === "social_partner" ||
    code === "social_family"
  ) {
    return "relationship_pair";
  }
  if (code?.startsWith("date_") || categoryId === "date" || subjectType === "dates_candidates") {
    return "date_selection";
  }
  if (subjectType === "two_people") return "relationship_pair";
  if (timeHorizon === "long_multi_year") return "long_personal";
  if (timeHorizon === "immediate_days" || timeHorizon === "short_months") return "short_event";
  return fallback;
}

function buildMaterialNotes(
  track: ClarifyTrackType,
  timeHorizon: ClarifyTimeHorizon,
  subjectType: ClarifySubjectType,
  materials: UserMaterialChecklist,
  negatedTopics: string[],
  isMultiIntent: boolean,
  moduleConstraints?: ClarifyModuleConstraints
): string[] {
  const notes: string[] = [];

  if (negatedTopics.length > 0) {
    notes.push(`已按你的原话排除：${negatedTopics.join("、")}，不会按被排除的方向生成提示词。`);
  }
  if (moduleConstraints && moduleConstraints.excludedSkillIds.length > 0) {
    const names = moduleConstraints.excludedSkillIds.map(getSkillDisplayName).join("、");
    notes.push(`已识别排除术数：${names}（首选与全部备选均不会推荐）。`);
  }
  if (moduleConstraints && moduleConstraints.onlySkillIds.length > 0) {
    const names = moduleConstraints.onlySkillIds.map(getSkillDisplayName).join("、");
    notes.push(`已识别仅限指定术数：${names}（在满足安全、适配与资料前提下仅展示指定项）。`);
  } else if (moduleConstraints && moduleConstraints.preferredSkillIds.length > 0) {
    const names = moduleConstraints.preferredSkillIds.map(getSkillDisplayName).join("、");
    notes.push(`已识别优先偏好术数：${names}（若已适配且满足资料条件将优先排在首位）。`);
  }
  if (moduleConstraints && moduleConstraints.conflicts.length > 0) {
    for (const c of moduleConstraints.conflicts) {
      notes.push(`检测到约束冲突：${c.reason}`);
    }
  }
  if (isMultiIntent) {
    notes.push("检测到你的问题包含多重关注点，建议先聚焦主问题，避免在同一盘内混用不同时间尺度。");
  }

  if (track === "out_of_scope") {
    notes.push("该问题涉及现实医疗、法律、高风险金融或人身安全，不适用术数推演，请优先寻求专业机构或人士协助。");
  } else if (track === "classic_study") {
    notes.push("研读古籍原文可直接进入「古籍藏书阁」检索，无需提供任何个人出生资料或起盘。");
  } else if (track === "visual_request") {
    notes.push("看相与星盘识图需要用户自行配置支持视觉能力的 API Key，离线智能模式不自动推荐，可前往探索页了解限制后手动选用。");
  } else if (track === "environment") {
    notes.push(
      materials.hasHouseFacingAndPeriod === "no"
        ? "环境方位分析需提前实测房屋二十四山坐向与建筑落成元运，暂缺时请勿凭感觉猜测度数。"
        : "空间布局分析依赖准确的二十四山坐向与建筑落成元运。"
    );
  } else if (track === "long_personal" || timeHorizon === "long_multi_year") {
    notes.push(
      materials.hasExactBirthTime === "no"
        ? "你已说明缺少准确出生时间：切勿擅自填入正午，可优先选用不依赖出生时刻的工具（如仅需公历生日或即时觉察方式）。"
        : "长期个人本命类术数通常需要准确的出生日期、时刻与出生地点；若缺少准确出生时间，请勿擅自填入正午，可改用不依赖精确时刻的路径。"
    );
  } else if (track === "short_event") {
    notes.push(
      "当前问题偏向单一近期事件，即时问事类术数无需出生时间，提示词也将保持聚焦当次事件与应期，不默认发散到多年长周期。"
    );
  } else if (track === "relationship_pair" || subjectType === "two_people") {
    notes.push(
      materials.hasPartnerBirthDate === "no"
        ? "当前缺少对方出生资料，无法进行双人合盘；可改用无需对方出生信息的即时问事或视角梳理路径。"
        : "涉及双方互动时：仅知双方生日可用不依赖精确时刻的宿曜对照；具备双方准确出生时刻方可用双人星盘合盘；缺对方资料时可改用即时问事。"
    );
  } else if (track === "date_selection") {
    notes.push("日期选择场景会将你提供的日期仅作为目标备选日期，不会将其当作个人出生时间。");
  } else {
    notes.push("当前保留了你的原始表述且未补充任何未确认信息；你可以补充焦点，或直接前往探索页按用途与手头资料自行选择。");
  }
  return notes;
}

/**
 * 汇总用户原话与最多两轮的真实选择，生成结构化且可编辑的确认问题（严格保留原话、绝不捏造）；
 * P1-1 增强：当用户在确认页手动改写问题时，自动基于编辑后的文本重新研判场景、否定、多意图、资料可得性与分流路径！
 */
export function buildClarifiedQuestion(params: {
  originalQuestion: string;
  explicitCategory?: GuideQuestionCategoryId | null;
  answers?: Partial<Record<ClarifySlotKey, ClarifySlotValue>>;
  askedRounds?: number;
  editedConfirmedQuestion?: string;
}): ClarifiedQuestionResult {
  const original = params.originalQuestion.trim();
  const answers = params.answers ?? {};
  const { extraction } = computeClarificationRounds(original, params.explicitCategory, answers);

  let categoryId = extraction.categoryId;
  let goal = answers.goal ?? extraction.extracted.goal ?? null;
  let subject = answers.subject ?? extraction.extracted.subject ?? null;
  let timeRange = answers.timeRange ?? extraction.extracted.timeRange ?? null;
  let background = answers.background ?? extraction.extracted.background ?? null;
  let materials: UserMaterialChecklist = { ...extraction.materials };
  let negatedTopics = [...extraction.negatedTopics];
  let positiveText = extraction.positiveText;
  let moduleConstraints: ClarifyModuleConstraints = {
    excludedSkillIds: [...extraction.moduleConstraints.excludedSkillIds],
    preferredSkillIds: [...extraction.moduleConstraints.preferredSkillIds],
    onlySkillIds: [...extraction.moduleConstraints.onlySkillIds],
    hadExclusiveRequest: extraction.moduleConstraints.hadExclusiveRequest,
    conflicts: [...extraction.moduleConstraints.conflicts],
    revisionNotes: [...extraction.moduleConstraints.revisionNotes],
  };
  let isMultiIntent = extraction.isMultiIntent;
  let detectedIntents = [...extraction.detectedIntents];
  let outOfScopeReason = extraction.outOfScopeReason;
  let skippedExplicitSlots = [...extraction.skippedExplicitSlots];
  let fallbackTrack = extraction.inferredTrack;
  let fallbackHorizon = extraction.inferredTimeHorizon;
  let fallbackSubject = extraction.inferredSubjectType;

  // 仅拼接用户主动选择/填写且未在原话中已包含的真实补充项（unsure/skipped 绝不捏造写入）
  const supplementParts: string[] = [];
  const shouldIncludeSlot = (slot: ClarifySlotValue | null): slot is ClarifySlotValue => {
    if (!slot) return false;
    if (slot.source === "unsure" || slot.source === "skipped" || slot.source === "extracted") return false;
    return Boolean(slot.value.trim());
  };

  if (shouldIncludeSlot(goal) && !original.includes(goal.value.trim())) {
    supplementParts.push(`聚焦事项：${goal.value.trim()}`);
  }
  if (shouldIncludeSlot(subject) && !original.includes(subject.value.trim())) {
    supplementParts.push(`关注对象：${subject.value.trim()}`);
  }
  if (shouldIncludeSlot(timeRange) && !original.includes(timeRange.value.trim())) {
    supplementParts.push(`关注时间范围：${timeRange.value.trim()}`);
  }
  if (shouldIncludeSlot(background) && !original.includes(background.value.trim())) {
    supplementParts.push(`补充重点：${background.value.trim()}`);
  }

  const autoComposed =
    supplementParts.length > 0
      ? original
        ? `${original}（${supplementParts.join("；")}）`
        : supplementParts.join("；")
      : original;

  const editedTrimmed =
    typeof params.editedConfirmedQuestion === "string" ? params.editedConfirmedQuestion.trim() : "";
  const isManualEdit = Boolean(editedTrimmed && editedTrimmed !== autoComposed);
  let reEvaluatedFromEdit = false;

  if (isManualEdit) {
    // P1-1 & S3.1: 编辑后重判 —— 用编辑稿重新执行否定、41 术数约束、多意图、资料、边界与槽位提取（旧排除/旧指定不残留）
    const editedExt = extractExplicitSlots(editedTrimmed, null);
    reEvaluatedFromEdit = true;
    materials = { ...materials, ...editedExt.materials };
    negatedTopics = Array.from(new Set([...editedExt.negatedTopics]));
    positiveText = editedExt.positiveText;
    moduleConstraints = {
      excludedSkillIds: [...editedExt.moduleConstraints.excludedSkillIds],
      preferredSkillIds: [...editedExt.moduleConstraints.preferredSkillIds],
      onlySkillIds: [...editedExt.moduleConstraints.onlySkillIds],
      hadExclusiveRequest: editedExt.moduleConstraints.hadExclusiveRequest,
      conflicts: [...editedExt.moduleConstraints.conflicts],
      revisionNotes: [...editedExt.moduleConstraints.revisionNotes],
    };
    outOfScopeReason = editedExt.outOfScopeReason;
    isMultiIntent = editedExt.isMultiIntent;
    detectedIntents = [...editedExt.detectedIntents];

    const hasModuleConstraintShift =
      editedExt.moduleConstraints.excludedSkillIds.length > 0 ||
      editedExt.moduleConstraints.preferredSkillIds.length > 0 ||
      editedExt.moduleConstraints.onlySkillIds.length > 0 ||
      editedExt.moduleConstraints.conflicts.length > 0;

    // 判断编辑是否明确改变了意图、边界、时间尺度、否定了旧方向或改变了术数约束
    const shiftedTrack =
      editedExt.inferredTrack !== "unsure" ||
      editedExt.outOfScopeReason !== null ||
      editedExt.negatedTopics.length > 0 ||
      editedExt.isMultiIntent ||
      hasModuleConstraintShift;

    if (shiftedTrack) {
      categoryId = editedExt.categoryId;
      goal = editedExt.extracted.goal ?? (editedExt.isMultiIntent ? null : goal);
      subject = editedExt.extracted.subject ?? null;
      timeRange = editedExt.extracted.timeRange ?? null;
      background = editedExt.extracted.background ?? background;
      fallbackTrack = editedExt.inferredTrack;
      fallbackHorizon = editedExt.inferredTimeHorizon;
      fallbackSubject = editedExt.inferredSubjectType;
      skippedExplicitSlots = [...editedExt.skippedExplicitSlots];
    } else {
      // 保留原有结构，同时合并编辑稿中新补充的时间/对象/背景
      if (editedExt.extracted.timeRange) timeRange = editedExt.extracted.timeRange;
      if (editedExt.extracted.subject) subject = editedExt.extracted.subject;
      if (editedExt.extracted.background) background = editedExt.extracted.background;
      if (editedExt.extracted.goal) goal = editedExt.extracted.goal;
    }
  }

  // 若用户在自定义回答里写明了资料限制，也同步识别
  const customCombined = [answers.goal?.value, answers.timeRange?.value, answers.background?.value, answers.subject?.value]
    .filter(Boolean)
    .join("，");
  if (customCombined) {
    materials = { ...materials, ...extractMaterialSignals(customCombined) };
  }

  const timeHorizon = resolveTimeHorizonFromSlot(timeRange, goal, fallbackHorizon);
  const subjectType = resolveSubjectFromSlot(subject, goal, categoryId, fallbackSubject);
  const track = resolveTrack(categoryId, goal, subjectType, timeHorizon, fallbackTrack);

  const finalConfirmed = editedTrimmed || autoComposed;

  const askedRounds = Math.min(CLARIFY_MAX_ROUNDS, Math.max(0, params.askedRounds ?? 0));

  return {
    id: `clarify_${Date.now()}`,
    originalQuestion: original,
    categoryId,
    goal,
    subject,
    timeRange,
    background,
    track,
    timeHorizon,
    subjectType,
    skippedExplicitSlots,
    askedRounds,
    confirmedQuestion: finalConfirmed,
    materialNotes: buildMaterialNotes(
      track,
      timeHorizon,
      subjectType,
      materials,
      negatedTopics,
      isMultiIntent,
      moduleConstraints
    ),
    confirmedAt: new Date().toISOString(),
    negatedTopics,
    isMultiIntent,
    detectedIntents,
    materials,
    outOfScopeReason,
    reEvaluatedFromEdit,
    positiveText,
    moduleConstraints,
  };
}
