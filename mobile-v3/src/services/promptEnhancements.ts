export type LifeDomainKey = "career" | "wealth" | "love" | "children" | "family" | "health";

export interface DomainSpec {
  key: LifeDomainKey;
  label: string;
  keywords: RegExp;
  detailRule: string;
  fiveYearRule: string;
}

export const LIFE_DOMAIN_SPECS: ReadonlyArray<DomainSpec> = [
  {
    key: "career",
    label: "事业",
    keywords: /事业|工作|职业|职场|创业|跳槽|升职|岗位|考公|考编|学业|合伙|生意|公司|转行|offer|面试/,
    detailRule: "事业：职业倾向（如技术、策划、管理等）、工作层次（稳定或波动）、创业/打工适配性、合伙/单干建议。",
    fiveYearRule: "事业：岗位调动、换工作、创业尝试等倾向，以及合伙风险期/跳槽良机的具体年份或窗口。",
  },
  {
    key: "wealth",
    label: "财运",
    keywords: /财|钱|收入|投资|理财|发财|暴富|负债|债务|买房|房产|股票|基金|副业|盈利|破财|资金/,
    detailRule: "财运：财富格局与积累节奏、主要来源（正财/偏财/专业溢价等）、聚财与耗财特征。",
    fiveYearRule: "财运：收入增长期、破财或现金流承压风险期、主要财富来源（工资/投资/项目等）变化节点。",
  },
  {
    key: "love",
    label: "婚恋",
    keywords: /感情|婚|恋|桃花|对象|伴侣|分手|复合|脱单|老公|老婆|男友|女友|夫妻|正缘|合婚|情感/,
    detailRule: "婚恋：感情性格（敏感/理性/主导性）、适配对象特征（年龄、性格、现实条件）、早婚/晚婚倾向、潜在婚姻风险提示。",
    fiveYearRule: "婚恋：恋爱萌芽期、分手或矛盾高发期、结婚/定局可能年份、潜在关系风险提示。",
  },
  {
    key: "children",
    label: "子女",
    keywords: /子女|孩子|怀孕|备孕|生育|二胎|头胎|育儿|宝宝|儿子|女儿/,
    detailRule: "子女：子女缘分深浅、生育/备孕倾向时间节点、亲子沟通与养育关注要点。",
    fiveYearRule: "子女：备孕/生育可能窗口、亲子互动与育儿需重点关注的年份节点。",
  },
  {
    key: "family",
    label: "六亲",
    keywords: /六亲|父母|爸妈|父亲|母亲|长辈|家人|兄弟|姐妹|家庭|亲戚|婆媳/,
    detailRule: "六亲：与父母、兄弟姐妹的关系亲疏、现实帮扶力度及潜在矛盾点。",
    fiveYearRule: "六亲：与父母/兄弟姐妹关系波动期、需重点关注长辈健康与家庭事务的年份。",
  },
  {
    key: "health",
    label: "健康",
    keywords: /健康|身体|病|体检|手术|外伤|睡眠|抑郁|焦虑|体质|脾胃|肝胆|心脏|养生/,
    detailRule: "健康：先天相对薄弱部位（如肝胆/脾胃/呼吸/神经节律等）、易发体质倾向、需重点关注的养护问题（仅作传统术数参考，不替代医疗诊断）。",
    fiveYearRule: "健康：身体状态平稳期、透支/不适易发期、外伤或体检复查需特别留意的年份提示。",
  },
];

export interface SchoolRuleMeta {
  school: string;
  timeScale: "natal_5yr" | "divination_window";
}

/**
 * 35 个注册术数 + 多盘合参流派与定盘规则标注表
 */
export const SKILL_SCHOOL_RULES: Record<string, SchoolRuleMeta> = {
  bazi: { school: "子平正统格局派 + 《穷通宝鉴》调候派（真太阳时定四柱、23:00 换日干支）", timeScale: "natal_5yr" },
  ziwei: { school: "紫微斗数三合派兼采飞星四化（安星依 iztro 规范，生年四化与三方四正并参）", timeScale: "natal_5yr" },
  "bazi-ziwei": { school: "子平八字 + 紫微斗数双盘互参（先分体系独立推演，再横向印证）", timeScale: "natal_5yr" },
  "qizheng-siyu": { school: "《果老星宗》古典七政四余（二十八宿躔度 + 十一曜恩用仇难）", timeScale: "natal_5yr" },
  "western-astro": { school: "西洋回归黄道占星（本命行星落座落宫 + 托勒密主相位 + 当日行运）", timeScale: "natal_5yr" },
  mingyu: { school: "命宇多体系综合（以选定子体系原典为准，严禁混用流派术语）", timeScale: "natal_5yr" },
  "liuyao-divination": { school: "京房纳甲 + 《增删卜易》野鹤实战派（三币真随机、日月旺衰与动变用神）", timeScale: "divination_window" },
  "dayan-yijing": { school: "《周易·系辞》大衍四营十八变古筮法（6/7/8/9 非对称概率 + 卦爻辞义理）", timeScale: "divination_window" },
  "lianshan-yi": { school: "古易连山易象数体系（以艮山止静蓄势为纲，重滞点与转折窗口）", timeScale: "divination_window" },
  "meihua-yishu": { school: "邵雍《梅花易数》体用派（本/互/变三卦象意 + 体用五行生克速断）", timeScale: "divination_window" },
  "xiaoliuren-divination": { school: "《玉匣记》传统小六壬六宫掌诀（大安/留连/速喜/赤口/小吉/空亡三传）", timeScale: "divination_window" },
  "qimen-forecast": { school: "时家转盘奇门遁甲（拆补/置润节气阴阳遁 + 值符值使八门九星八神）", timeScale: "divination_window" },
  "liuren-skill": { school: "大六壬《毕法赋》《指南》实战派（月将加时天地盘 + 四课三传十二天将）", timeScale: "divination_window" },
  "taiyi-skill": { school: "《太乙金镜式经》九宫主客算宏观推演派", timeScale: "natal_5yr" },
  tarot: { school: "莱德·韦特 1909 / 马赛 / 维斯康蒂牌组象征学（正逆位 + 牌阵位置联动）", timeScale: "divination_window" },
  "tenpai-kanxiang": { school: "《麻衣神相》《冰鉴》传统相学观察法（三停五岳 + 视觉标注综合参考）", timeScale: "divination_window" },
  jinkoujue: { school: "大六壬金口诀四位速断派（人元/贵神/将神/地分上下生克与用爻）", timeScale: "divination_window" },
  "xuankong-feixing": { school: "《沈氏玄空学》下元九运二十四山三盘飞星派（运盘/山盘/向盘 + 流年飞星）", timeScale: "natal_5yr" },
  lingqijing: { school: "汉·东方朔《灵棋经》十二灵棋上中下三才古占派", timeScale: "divination_window" },
  "heluo-lishu": { school: "陈抟/邵雍《河洛理数》天地数起先天/后天命卦与元堂动爻派", timeScale: "natal_5yr" },
  "xiuyao-hehun": { school: "唐·不空译《宿曜经》二十七宿本命宿与荣亲/安坏/危成合婚派", timeScale: "natal_5yr" },
  "zeri-huangli": { school: "《协纪辨方书》建除十二神 + 黄黑道值神传统择吉派", timeScale: "divination_window" },
  lenormand: { school: "36 张古典雷诺曼相邻串联成句派（中心牌定调 + 牌组连读）", timeScale: "divination_window" },
  runes: { school: "北欧 24 古弗萨克符文（Elder Futhark，含 9 枚对称无逆位符文规范）", timeScale: "divination_window" },
  geomancy: { school: "欧洲中世纪 16 符古典地占盾牌盘（四母异或推导四女/四侄/两证人/法官）", timeScale: "divination_window" },
  numerology: { school: "毕达哥拉斯生命灵数体系（主命数/大师数 11·22·33 + 九宫连线 + 九年流年数）", timeScale: "natal_5yr" },
  "mayan-tzolkin": { school: "玛雅 13 月亮历卓尔金 260 Kin 体系（20 图腾 × 13 调性 + 五大神谕）", timeScale: "natal_5yr" },
  "human-design": { school: "人类图 88° 设计太阳弧体系（五大类型 + 内在权威 + 64 闸门九大中心）", timeScale: "natal_5yr" },
  "vedic-calculator": { school: "印度吠陀占星 Lahiri 岁差恒星黄道 + 27 星宿 Nakshatra 排盘规范", timeScale: "natal_5yr" },
  "vedic-reader": { school: "印度吠陀星盘识图解析（依图像可见宫位/行星/大运文字为准）", timeScale: "natal_5yr" },
  "vedic-core": { school: "印度吠陀占星 Parashara 古典体系（Lahiri 恒星盘 + Vimshottari 大运）", timeScale: "natal_5yr" },
  "vedic-career": { school: "印度吠陀事业十宫（D1/D10 概念 + 官禄主星与大运流年）", timeScale: "natal_5yr" },
  "vedic-love": { school: "印度吠陀婚恋七宫（金星/木星/七宫主星与大运婚期推演）", timeScale: "natal_5yr" },
  "vedic-prashna": { school: "印度古典 Prashna（《五十六颂》Tajika 相位 + KP 1–249 子主星卜卦）", timeScale: "divination_window" },
  "vedic-rectifier": { school: "印度吠陀生时校准（以过往重大人生事件时间线反推上升与大运）", timeScale: "natal_5yr" },
  "vedic-synastry": { school: "印度吠陀双人合盘（Ashtakoota 月亮星宿配对 + 双盘七宫火星对照）", timeScale: "natal_5yr" },
  "cross-system": { school: "多术数分体系独立推演 + 各自原典溯源 + 横向对照印证规范", timeScale: "natal_5yr" },
};

export function detectDomainsFromQuestion(
  skillId: string,
  question: string,
  selectedDirections?: string[]
): DomainSpec[] {
  const combined = `${question || ""} ${(selectedDirections || []).join(" ")}`.trim();
  const matched = LIFE_DOMAIN_SPECS.filter((d) => d.keywords.test(combined));
  if (matched.length > 0) return matched;

  // 若用户专项选择事业/婚恋模块，默认锁定对应领域
  if (skillId === "vedic-career") return LIFE_DOMAIN_SPECS.filter((d) => d.key === "career" || d.key === "wealth");
  if (skillId === "vedic-love" || skillId === "vedic-synastry" || skillId === "xiuyao-hehun") {
    return LIFE_DOMAIN_SPECS.filter((d) => d.key === "love" || d.key === "family");
  }

  const rule = SKILL_SCHOOL_RULES[skillId];
  // 本命/流年类术数在“全面/未指定具体领域”时自动覆盖完整六大领域
  if (!rule || rule.timeScale === "natal_5yr") {
    return [...LIFE_DOMAIN_SPECS];
  }
  // 单次占卜类术数未指定领域时聚焦事业/财运/感情核心三域，避免强行铺陈无关宿命
  return LIFE_DOMAIN_SPECS.filter((d) => d.key === "career" || d.key === "wealth" || d.key === "love");
}

export function buildStructuredEnhancementBlock(opts: {
  skillId: string;
  question: string;
  selectedDirections?: string[];
  anchorYear: number;
}): string {
  const rule = SKILL_SCHOOL_RULES[opts.skillId] || {
    school: "本体系传统原典规范",
    timeScale: "natal_5yr" as const,
  };
  const domains = detectDomainsFromQuestion(opts.skillId, opts.question, opts.selectedDirections);
  const startYr = opts.anchorYear - 5;
  const endYr = opts.anchorYear + 5;

  const domainLines = [
    "## 体系流派与定盘规则",
    `- 本次采用流派规范：${rule.school}。请严格按本流派口径定盘取象，不要混用其他流派规则。`,
    "",
    `## 领域深度解析（根据所问自动匹配：${domains.map((d) => d.label).join(" / ")}）`,
    ...domains.map((d) => `- ${d.detailRule}`),
    "",
  ];

  const fiveYearLines =
    rule.timeScale === "natal_5yr"
      ? [
          `## 距今前后 5 年走势解读（${startYr}年–${opts.anchorYear}年复盘校验 · ${opts.anchorYear}年–${endYr}年趋势推演）`,
          `- 请结合当前年份（${opts.anchorYear}年），先简要点出近 5 年（${startYr}–${opts.anchorYear}年）关键转折供命主核实校验，再重点推演未来 5 年（${opts.anchorYear}–${endYr}年）分领域关键事件（须给出发生时间范围、喜忌属性与影响程度；若盘面未给出具体流年数据须明确标缺，严禁伪造）：`,
          ...domains.map((d) => `- ${d.fiveYearRule}`),
          "",
        ]
      : [
          `## 近期应期与距今前后 5 年时间尺度边界（基准年：${opts.anchorYear}年）`,
          `- 本体系属于即时占卜/专项择断，核心优先给出**近期具体应期窗口**（日/周/月节点、成败转折与触发条件）。`,
          `- 围绕所问领域（${domains.map((d) => d.label).join(" / ")}），仅在盘面支持趋势延伸时说明距今前后 5 年（${startYr}–${endYr}年）的阶段节奏提示；若当次起卦仅代表短期事态，必须明确说明时间尺度边界，严禁强行编造长期流年大运。`,
          "",
        ];

  const adviceLines = [
    "## 核心建议与风险规避",
    "- 发展方向：适合的城市/方位属性、行业或行动路径选择。",
    "- 人际建议：适配的朋友/合伙人/贵人类型，以及需要规避的性格或消耗型关系。",
    "- 风险提示：需重点防范的关键年份/时间窗口、事件类型及可执行化解/止损思路。",
  ];

  return [...domainLines, ...fiveYearLines, ...adviceLines].join("\n");
}
