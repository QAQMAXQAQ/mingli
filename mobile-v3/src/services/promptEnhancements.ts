import type { LifeDomainKey } from "../types";

export type { LifeDomainKey };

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
    keywords: /事业|工作|职业|职场|创业|跳槽|升职|岗位|考公|考编|学业|合伙|生意|公司|转行|offer|面试|仕途/,
    detailRule: "事业：职业倾向（如技术、策划、管理类）、工作层次（稳定或波动）、创业 / 打工适配性、合伙 / 单干建议。",
    fiveYearRule: "事业：是否有岗位调动、换工作、创业尝试等倾向；合伙风险期 / 跳槽良机的具体年份或窗口。",
  },
  {
    key: "wealth",
    label: "财运",
    keywords: /财|钱|收入|投资|理财|发财|暴富|负债|债务|买房|房产|股票|基金|副业|盈利|破财|资金|生意/,
    detailRule: "财运：财富级别（平民 / 小富 / 中富 / 高阶）、主要来源（正财 / 偏财 / 专业溢价 / 其他）、聚财与耗财特征。",
    fiveYearRule: "财运：收入增长期、破财风险期、财富来源（工资 / 投资 / 其他）变化节点。",
  },
  {
    key: "love",
    label: "婚恋",
    keywords: /感情|婚|恋|桃花|对象|伴侣|分手|复合|脱单|老公|老婆|男友|女友|夫妻|正缘|合婚|情感|姻缘/,
    detailRule: "婚恋：感情性格（敏感 / 理性 / 主导性）、适配对象（年龄、性格、经济条件）、早婚 / 晚婚倾向、潜在婚姻风险提示。",
    fiveYearRule: "婚恋：恋爱萌芽期、分手 / 矛盾高发期、结婚可能年份、潜在婚姻风险提示。",
  },
  {
    key: "children",
    label: "子女",
    keywords: /子女|孩子|怀孕|备孕|生育|二胎|头胎|育儿|宝宝|儿子|女儿|添丁/,
    detailRule: "子女：子女性别倾向参考（头胎男 / 女，仅依传统象意）、生育时间节点、子女数量与缘分深浅。",
    fiveYearRule: "子女：怀孕 / 生产可能年份、头胎性别倾向参考、育儿需注意的时间节点。",
  },
  {
    key: "family",
    label: "六亲",
    keywords: /六亲|父母|爸妈|父亲|母亲|长辈|家人|兄弟|姐妹|家庭|亲戚|婆媳|家宅/,
    detailRule: "六亲：与父母 / 兄弟姐妹的关系亲疏、帮扶力度及潜在矛盾。",
    fiveYearRule: "六亲：与父母 / 兄弟姐妹关系波动期、需关注长辈健康的年份。",
  },
  {
    key: "health",
    label: "健康",
    keywords: /健康|身体|病|体检|手术|外伤|睡眠|抑郁|焦虑|体质|脾胃|肝胆|心脏|养生|疾厄/,
    detailRule: "健康：先天薄弱器官（如肝胆 / 脾胃等）、易患疾病类型（慢性 / 急性）、需重点关注的体质问题（传统参考，不替代医疗诊断）。",
    fiveYearRule: "健康：身体状态平稳期、疾病易发期、外伤 / 手术风险提示。",
  },
];

export const ALL_LIFE_DOMAIN_KEYS: ReadonlyArray<LifeDomainKey> = LIFE_DOMAIN_SPECS.map((d) => d.key);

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
  selectedDirections?: string[],
  explicitDomains?: LifeDomainKey[]
): DomainSpec[] {
  if (explicitDomains !== undefined) {
    const picked = new Set(explicitDomains);
    return LIFE_DOMAIN_SPECS.filter((d) => picked.has(d.key));
  }

  const q = (question || "").trim();
  const qMatched = LIFE_DOMAIN_SPECS.filter((d) => d.keywords.test(q));
  if (qMatched.length > 0) return qMatched;

  // 若提问明确要求全面/综合/全盘解析，优先覆盖完整六大领域（不被默认预选方向截断）
  if (/全面|综合|整体|总论|全盘|一生|全部/.test(q)) {
    return [...LIFE_DOMAIN_SPECS];
  }

  // 若用户专项选择事业/婚恋模块，默认锁定对应领域
  if (skillId === "vedic-career") return LIFE_DOMAIN_SPECS.filter((d) => d.key === "career" || d.key === "wealth");
  if (skillId === "vedic-love" || skillId === "vedic-synastry" || skillId === "xiuyao-hehun") {
    return LIFE_DOMAIN_SPECS.filter((d) => d.key === "love" || d.key === "family");
  }

  const rule = SKILL_SCHOOL_RULES[skillId];
  // 本命/流年类术数未限定具体领域时自动覆盖完整六大领域
  if (!rule || rule.timeScale === "natal_5yr") {
    return [...LIFE_DOMAIN_SPECS];
  }

  // 占卜类术数若未在问题中指定领域，先参考分析方向关键词，否则聚焦核心三域
  const dirText = (selectedDirections || []).join(" ").trim();
  const dirMatched = dirText ? LIFE_DOMAIN_SPECS.filter((d) => d.keywords.test(dirText)) : [];
  if (dirMatched.length > 0) return dirMatched;

  return LIFE_DOMAIN_SPECS.filter((d) => d.key === "career" || d.key === "wealth" || d.key === "love");
}

export function buildStructuredOutputFormatExtras(opts: {
  skillId: string;
  question: string;
  selectedDirections?: string[];
  selectedDomains?: LifeDomainKey[];
  includeFiveYearTrend?: boolean;
  includeCoreAdvice?: boolean;
  anchorYear: number;
}): string[] {
  const rule = SKILL_SCHOOL_RULES[opts.skillId] || {
    school: "本体系传统原典规范",
    timeScale: "natal_5yr" as const,
  };
  const domains = detectDomainsFromQuestion(
    opts.skillId,
    opts.question,
    opts.selectedDirections,
    opts.selectedDomains
  );
  const startYr = opts.anchorYear - 5;
  const endYr = opts.anchorYear + 5;
  const wantFiveYear = opts.includeFiveYearTrend !== false;
  const wantAdvice = opts.includeCoreAdvice !== false;
  const extras: string[] = [];

  if (domains.length > 0) {
    extras.push(`- **领域深度解析**：逐项拆解【${domains.map((d) => d.label).join(" / ")}】核心特征与现实落点。`);
  }
  if (wantFiveYear) {
    extras.push(
      rule.timeScale === "natal_5yr"
        ? `- **距今前后 5 年走势解读（${startYr}–${endYr}年）**：先校验近 5 年（${startYr}–${opts.anchorYear}年）关键转折，再分领域推演未来 5 年（${opts.anchorYear}–${endYr}年）关键事件的时间范围、喜忌属性与影响程度。`
        : `- **近期应期与距今前后 5 年走势解读（${startYr}–${endYr}年）**：优先给出近期具体应期窗口（日/周/月），并在盘面支持时补充所选领域的前后 5 年阶段节奏提示（同时标明短期占卜时间尺度边界）。`
    );
  }
  if (wantAdvice) {
    extras.push("- **核心建议与风险规避**：给出发展方向（城市/方位与行业）、人际/合伙适配与规避类型、重点防范年份及可执行化解思路。");
  }
  return extras;
}

export function buildStructuredEnhancementBlock(opts: {
  skillId: string;
  question: string;
  selectedDirections?: string[];
  selectedDomains?: LifeDomainKey[];
  includeFiveYearTrend?: boolean;
  includeCoreAdvice?: boolean;
  anchorYear: number;
}): string {
  const rule = SKILL_SCHOOL_RULES[opts.skillId] || {
    school: "本体系传统原典规范",
    timeScale: "natal_5yr" as const,
  };
  const domains = detectDomainsFromQuestion(
    opts.skillId,
    opts.question,
    opts.selectedDirections,
    opts.selectedDomains
  );
  const startYr = opts.anchorYear - 5;
  const endYr = opts.anchorYear + 5;
  const wantFiveYear = opts.includeFiveYearTrend !== false;
  const wantAdvice = opts.includeCoreAdvice !== false;

  const lines: string[] = [
    "## 体系流派与定盘规则",
    `- 本次采用流派规范：${rule.school}。请严格按本流派口径定盘取象，不要混用其他流派规则。`,
  ];

  if (domains.length > 0) {
    const modeTag = opts.selectedDomains !== undefined ? "已勾选领域" : "根据所问自动匹配";
    lines.push(
      "",
      `## 领域深度解析（${modeTag}：${domains.map((d) => d.label).join(" / ")}）`,
      ...domains.map((d) => `- ${d.detailRule}`)
    );
  }

  if (wantFiveYear) {
    const activeDomains = domains.length > 0 ? domains : [...LIFE_DOMAIN_SPECS.slice(0, 3)];
    if (rule.timeScale === "natal_5yr") {
      lines.push(
        "",
        `## 距今前后 5 年走势解读（${startYr}年–${opts.anchorYear}年复盘校验 · ${opts.anchorYear}年–${endYr}年趋势推演）`,
        `- 请结合当前年份（${opts.anchorYear}年），先简要点出近 5 年（${startYr}–${opts.anchorYear}年）关键转折供命主核实校验，再分领域预测未来 5 年（${opts.anchorYear}–${endYr}年）关键事件（须给出发生时间范围、喜忌属性与影响程度；若盘面未给出具体流年数据须明确标缺，严禁伪造）：`,
        ...activeDomains.map((d) => `- ${d.fiveYearRule}`)
      );
    } else {
      lines.push(
        "",
        `## 近期应期与距今前后 5 年走势解读（基准年：${opts.anchorYear}年 · 覆盖 ${startYr}–${endYr}年时间尺度边界）`,
        `- 本体系属于即时占卜/专项择断，核心优先给出**近期具体应期窗口**（日/周/月节点、成败转折与触发条件）。`,
        `- 围绕关注领域（${activeDomains.map((d) => d.label).join(" / ")}），结合盘面支持度给出距今前后 5 年（${startYr}–${endYr}年）关键阶段节奏提示（须给出时间范围、喜忌属性与影响程度；若当次起卦仅代表短期事态，须明确说明时间尺度边界，严禁强行编造长期流年大运）：`,
        ...activeDomains.map((d) => `- ${d.fiveYearRule}`)
      );
    }
  }

  if (wantAdvice) {
    lines.push(
      "",
      "## 核心建议与风险规避",
      "- 发展方向：适合的城市 / 方位属性、行业选择与行动路径。",
      "- 人际建议：适配的朋友 / 合伙人类型，以及需规避的性格 / 五行消耗型关系。",
      "- 风险提示：需重点防范的关键年份 / 时间窗口、事件类型及可执行化解思路。"
    );
  }

  return lines.join("\n");
}
