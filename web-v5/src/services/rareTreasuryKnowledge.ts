import type { ProjectRuleNote } from "./knowledgeIndex";

export type RareTreasurySkillId =
  | "xiaochengtu"
  | "yapai-shenshu"
  | "huangji-jingshi"
  | "huangji-guice"
  | "yanqin"
  | "cezi";

export type QuestionIntentTag =
  | "career"
  | "wealth"
  | "relationship"
  | "health"
  | "decision"
  | "timing"
  | "macro";

export interface StructuredKnowledgeEntrySpec {
  id: string;
  skill_id: RareTreasurySkillId;
  dimension: string;
  title: string;
  summary: string;
  rule_points: string[];
  disclaimer: string;
  keywords: string[];
  intent_weights?: Partial<Record<QuestionIntentTag, number>>;
  matchChart: (ctx: Record<string, unknown>) => { reason: string; score: number } | null;
}

const INTENT_PATTERNS: ReadonlyArray<[QuestionIntentTag, RegExp, string]> = [
  ["career", /事业|工作|跳槽|升职|创业|求职|项目|合作|官运|考试|学业/, "事业/学业意图"],
  ["wealth", /财|投资|收入|生意|买卖|赚钱|资金|亏损|理财|求财/, "财运/资源意图"],
  ["relationship", /感情|婚|恋爱|桃花|伴侣|分手|复合|人际|六亲/, "情感/人际意图"],
  ["health", /健康|身体|病|睡眠|精神|疗养|安全/, "健康/安稳意图"],
  ["decision", /成败|能否|要不要|选择|决定|签|合作|谈判|竞标|官司|出行/, "决策/成败意图"],
  ["timing", /何时|时候|应期|今年|明年|流年|近期|几月|周期|节点/, "应期/时机意图"],
  ["macro", /大势|时代|宏观|行业|国运|年运|大局|趋势|气候/, "宏观/周期意图"],
];

export function detectQuestionIntents(question?: string): Array<{ tag: QuestionIntentTag; label: string }> {
  if (!question || !question.trim()) return [];
  const hits: Array<{ tag: QuestionIntentTag; label: string }> = [];
  for (const [tag, re, label] of INTENT_PATTERNS) {
    if (re.test(question)) hits.push({ tag, label });
  }
  return hits;
}

const WX_GEN: Record<string, string> = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
const WX_KE: Record<string, string> = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };

function summaryStrOf(ctx: Record<string, unknown>): string {
  return typeof ctx.summary_zh === "string" ? ctx.summary_zh : "";
}

function getPalaces(ctx: Record<string, unknown>): any[] {
  return Array.isArray(ctx.palaces) ? ctx.palaces : [];
}

const DISCLAIMER_DEFAULT = "项目整理释义（非古籍原典）· 无公版原书逐句出处，不可作为古籍引文引用。";

export const RARE_TREASURY_KNOWLEDGE_SPECS: ReadonlyArray<StructuredKnowledgeEntrySpec> = [
  // ======================== 1. 周易小成图 (9 条) ========================
  {
    id: "rt-xct-center",
    skill_id: "xiaochengtu",
    dimension: "宫位·中宫",
    title: "中宫合枢主轴取象法",
    summary: "中宫（洛书五）为全盘太极枢纽，统摄四正四隅开合态势。",
    rule_points: [
      "中宫天盘卦定本次问事之核心主旨与内在支点；中宫呈「辟」主发散展开，呈「阖」主收敛定型。",
      "若动爻落于三、四爻（人位），中宫变动权重显著提升，宜先稳内部节奏再谋外局。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["中宫", "合枢", "太极", "小成图"],
    intent_weights: { decision: 4, career: 3, general: 1 } as any,
    matchChart: (ctx) => {
      const center = getPalaces(ctx).find((p) => p?.luoshu === 5);
      if (center?.heaven_trigram) {
        return {
          reason: `实盘中宫天盘落「${center.heaven_trigram}${center.heaven_symbol || ""}」（四象「${center.hepi}」· ${center.wx_relation || "中土合枢"}）`,
          score: 18,
        };
      }
      const s = summaryStrOf(ctx);
      const m = s.match(/中宫天盘落【([^】]+)】/);
      if (m) return { reason: `合参摘要命中中宫天盘「${m[1]}」`, score: 15 };
      return null;
    },
  },
  {
    id: "rt-xct-sizheng",
    skill_id: "xiaochengtu",
    dimension: "宫位·四正",
    title: "四正宫位（坎离震兑）本变主线",
    summary: "小成图以坎一（本下）、离九（本上）、震三（变下）、兑七（变上）立事体主线。",
    rule_points: [
      "坎一观根基与起点，离九观外显与目标，震三观动变发端，兑七观终局归宿。",
      "四正宫若见动爻聚焦，代表事态核心矛盾直指主干，须优先审视四正天地盘生克。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["四正", "坎宫", "离宫", "震宫", "兑宫"],
    intent_weights: { career: 4, decision: 4, wealth: 3 },
    matchChart: (ctx) => {
      const sz = getPalaces(ctx).filter((p) => p?.role === "四正" && p?.heaven_trigram);
      if (sz.length > 0) {
        const brief = sz.map((p) => `${p.palace_name}:${p.heaven_trigram}(${p.hepi})`).join("、");
        return { reason: `实盘四正宫位落象：${brief}`, score: 15 };
      }
      const s = summaryStrOf(ctx);
      if (s.includes("【周易小成图九宫】") && /四正/.test(s)) {
        return { reason: "合参摘要包含小成图四正宫位数据", score: 12 };
      }
      return null;
    },
  },
  {
    id: "rt-xct-siyu",
    skill_id: "xiaochengtu",
    dimension: "宫位·四隅",
    title: "四隅宫位（巽坤艮乾）互变承化",
    summary: "四隅承接本互与变互四卦，主中间过渡、外围助力与隐性转折。",
    rule_points: [
      "巽四、坤二主本卦互变过程，艮八、乾六主变卦互变收束。",
      "若四正平淡而四隅天克地或地生天明显，往往说明关键变数来自第三方或过程细节。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["四隅", "巽宫", "坤宫", "艮宫", "乾宫", "互卦"],
    intent_weights: { relationship: 4, timing: 3, career: 2 },
    matchChart: (ctx) => {
      const sy = getPalaces(ctx).filter((p) => p?.role === "四隅" && p?.heaven_trigram);
      if (sy.length > 0) {
        const brief = sy.map((p) => `${p.palace_name}:${p.heaven_trigram}(${p.hepi})`).join("、");
        return { reason: `实盘四隅宫位落象：${brief}`, score: 12 };
      }
      const s = summaryStrOf(ctx);
      if (s.includes("【周易小成图九宫】") && /四隅/.test(s)) {
        return { reason: "合参摘要包含小成图四隅宫位数据", score: 10 };
      }
      return null;
    },
  },
  {
    id: "rt-xct-hepi-he",
    skill_id: "xiaochengtu",
    dimension: "阖辟往来·阖",
    title: "「阖」象（阳入阳宫）收敛固守法则",
    summary: "天盘阳卦落阳宫同气相聚为「阖」，主闭藏、蓄势、守成与边界收敛。",
    rule_points: [
      "占守成、存财、防风险见「阖」多得稳固；占急进拓展见「阖」则易遇门户未开之滞。",
      "须结合该宫五行生克辨其是「厚积待发」还是「闭塞停滞」。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["阖", "阖辟往来", "收敛", "守成"],
    intent_weights: { wealth: 4, health: 4, decision: 3 },
    matchChart: (ctx) => {
      const hits = getPalaces(ctx).filter((p) => p?.hepi === "阖");
      if (hits.length > 0) {
        return {
          reason: `实盘共 ${hits.length} 宫呈「阖」象（${hits.slice(0, 3).map((p) => `${p.palace_name}·天盘${p.heaven_trigram}`).join("、")}）`,
          score: 13 + Math.min(hits.length, 4),
        };
      }
      const m = summaryStrOf(ctx).match(/阖(\d+)宫/);
      if (m && Number(m[1]) > 0) return { reason: `合参摘要命中阖象 ${m[1]} 宫`, score: 11 };
      return null;
    },
  },
  {
    id: "rt-xct-hepi-pi",
    skill_id: "xiaochengtu",
    dimension: "阖辟往来·辟",
    title: "「辟」象（阳入阴宫）开启破局法则",
    summary: "天盘阳卦入阴宫为「辟」，主开启、明朗、主动发用与打破僵局。",
    rule_points: [
      "占求职、创业、签约、表态见「辟」于用事宫位，多主契机敞开、利于主动推进。",
      "若「辟」宫同时受地克天，则主虽有破局意愿但外部承接不足，须防冒进。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["辟", "阖辟往来", "开启", "破局"],
    intent_weights: { career: 5, decision: 4, wealth: 3 },
    matchChart: (ctx) => {
      const hits = getPalaces(ctx).filter((p) => p?.hepi === "辟");
      if (hits.length > 0) {
        return {
          reason: `实盘共 ${hits.length} 宫呈「辟」象（${hits.slice(0, 3).map((p) => `${p.palace_name}·天盘${p.heaven_trigram}`).join("、")}）`,
          score: 13 + Math.min(hits.length, 4),
        };
      }
      const m = summaryStrOf(ctx).match(/辟(\d+)宫/);
      if (m && Number(m[1]) > 0) return { reason: `合参摘要命中辟象 ${m[1]} 宫`, score: 11 };
      return null;
    },
  },
  {
    id: "rt-xct-hepi-wang",
    skill_id: "xiaochengtu",
    dimension: "阖辟往来·往",
    title: "「往」象（阴入阳宫）外行拓展法则",
    summary: "天盘阴卦入阳宫为「往」，主向外流动、远行、付出与人际外展。",
    rule_points: [
      "占出行、调动、外派、开拓外地市场见「往」多主成行；占守财防流失见「往」则须控支出。",
      "若伴随天生地（泄气而顺），宜设好投入上限，避免无节制消耗。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["往", "阖辟往来", "外行", "变动"],
    intent_weights: { career: 4, timing: 4, decision: 3 },
    matchChart: (ctx) => {
      const hits = getPalaces(ctx).filter((p) => p?.hepi === "往");
      if (hits.length > 0) {
        return {
          reason: `实盘共 ${hits.length} 宫呈「往」象（${hits.slice(0, 3).map((p) => `${p.palace_name}·天盘${p.heaven_trigram}`).join("、")}）`,
          score: 13 + Math.min(hits.length, 4),
        };
      }
      const m = summaryStrOf(ctx).match(/往(\d+)宫/);
      if (m && Number(m[1]) > 0) return { reason: `合参摘要命中往象 ${m[1]} 宫`, score: 11 };
      return null;
    },
  },
  {
    id: "rt-xct-hepi-lai",
    skill_id: "xiaochengtu",
    dimension: "阖辟往来·来",
    title: "「来」象（阴入阴宫）内归承接法则",
    summary: "天盘阴卦落阴宫为「来」，主回流、归聚、收款、消息返还与情感靠拢。",
    rule_points: [
      "占回款、音信、复联、招揽客户见「来」多有归聚之象；占脱身离去见「来」则主牵绊未清。",
      "若兼得地生天，主外缘自来扶助，顺势承接即可。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["来", "阖辟往来", "回流", "归聚"],
    intent_weights: { wealth: 5, relationship: 5, timing: 3 },
    matchChart: (ctx) => {
      const hits = getPalaces(ctx).filter((p) => p?.hepi === "来");
      if (hits.length > 0) {
        return {
          reason: `实盘共 ${hits.length} 宫呈「来」象（${hits.slice(0, 3).map((p) => `${p.palace_name}·天盘${p.heaven_trigram}`).join("、")}）`,
          score: 13 + Math.min(hits.length, 4),
        };
      }
      const m = summaryStrOf(ctx).match(/来(\d+)宫/);
      if (m && Number(m[1]) > 0) return { reason: `合参摘要命中来象 ${m[1]} 宫`, score: 11 };
      return null;
    },
  },
  {
    id: "rt-xct-gua-moving",
    skill_id: "xiaochengtu",
    dimension: "卦象·动变",
    title: "本互变卦与动爻焦点联动",
    summary: "小成图以本卦观现状、互卦察中程、变卦定结局，动爻所在即全盘变数焦点。",
    rule_points: [
      "有动爻时，重点核对动爻所牵动的四正/四隅天盘卦变化，辨别事态由静转动之方向。",
      "六爻安静时，变卦与本卦相同，重看四正本卦与四隅互卦之天地盘生克，不宜强求突变。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["本卦", "互卦", "变卦", "动爻", "静卦"],
    intent_weights: { timing: 5, decision: 4 },
    matchChart: (ctx) => {
      if (Array.isArray(ctx.moving_lines)) {
        const ml = ctx.moving_lines as number[];
        return {
          reason:
            ml.length > 0
              ? `实盘动爻为第 ${ml.join("、")} 爻（本卦 ${String(ctx.ben_gua || "")} → 变卦 ${String(ctx.bian_gua || "")}）`
              : `实盘为六爻安静静卦（本卦 ${String(ctx.ben_gua || "")}，无动爻）`,
          score: 16,
        };
      }
      const s = summaryStrOf(ctx);
      if (s.includes("【周易小成图九宫】") && /动爻：/.test(s)) {
        return { reason: "合参摘要命中本互变卦与动爻状态", score: 12 };
      }
      return null;
    },
  },
  {
    id: "rt-xct-wx",
    skill_id: "xiaochengtu",
    dimension: "卦象·天地生克",
    title: "天地盘五行生克旺衰判据",
    summary: "九宫内天盘卦与地盘宫五行构成比和、地生天、天生地、天克地、地克天五类关系。",
    rule_points: [
      "地生天主得环境扶助，比和主势均平稳，天克地主主动推进但费力，地克天主受环境压制，天生地主我方付出泄气。",
      "须将天地盘生克与四象（阖辟往来）合参，不可单凭单一宫位孤立断吉凶。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["地生天", "天生地", "天克地", "地克天", "比和"],
    intent_weights: { career: 3, wealth: 3, relationship: 3 },
    matchChart: (ctx) => {
      const notable = getPalaces(ctx).filter((p) =>
        typeof p?.wx_relation === "string" && /地生天|地克天|天克地|天生地|比和/.test(p.wx_relation)
      );
      if (notable.length > 0) {
        return {
          reason: `实盘天地生克显象：${notable.slice(0, 3).map((p) => `${p.palace_name}(${p.wx_relation})`).join("、")}`,
          score: 14,
        };
      }
      return null;
    },
  },

  // ======================== 2. 牙牌神数 (8 条，严禁编造 125 签) ========================
  {
    id: "rt-yp-formed-high",
    skill_id: "yapai-shenshu",
    dimension: "成副牌型·多副成局",
    title: "上中下三副多成局（≥2副成副）断法",
    summary: "三副中成二副以上为顺势成局之象，主条件齐备、外部呼应度高。",
    rule_points: [
      "三副俱成（上上）主起承转合皆有依凭，利于果断落实；两副成局（中上）须重点审视未成副那一阶（上副起因/中副过程/下副收尾）的短板。",
      "本条为 32 扇天九骨牌成副结构整理规则，不虚构《牙牌神数》125 签古诗原文。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["三副俱成", "两副成局", "成副", "牙牌神数"],
    intent_weights: { decision: 5, career: 4, wealth: 4 },
    matchChart: (ctx) => {
      if (typeof ctx.formed_count === "number" && ctx.formed_count >= 2 && Array.isArray(ctx.triads)) {
        return {
          reason: `实盘成副数 ${ctx.formed_count}/3（格局：${String(ctx.overall_grade || "")}）`,
          score: 20,
        };
      }
      const m = summaryStrOf(ctx).match(/成副数：([23])\/3/);
      if (m) return { reason: `合参摘要命中成副数 ${m[1]}/3`, score: 16 };
      return null;
    },
  },
  {
    id: "rt-yp-formed-mid",
    skill_id: "yapai-shenshu",
    dimension: "成副牌型·单副得助",
    title: "一副得助（1/3 成副）半成半阻断法",
    summary: "三副仅成一副，主事有局部抓手但整体尚未合拍，宜聚焦唯一成副阶段突破。",
    rule_points: [
      "成在上副主开端尚可而中后继乏力；成在中副主过程有贵人周旋但收尾偏松；成在下副主前期磨合多而终局渐稳。",
      "未成副的两阶不可强行拔高，应如实提示等待配合条件。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["一副得助", "中平", "成副", "牙牌神数"],
    intent_weights: { decision: 5, timing: 4 },
    matchChart: (ctx) => {
      if (ctx.formed_count === 1 && Array.isArray(ctx.triads)) {
        const hit = (ctx.triads as any[]).find((t) => t?.formed);
        return {
          reason: `实盘仅 1/3 成副（${hit ? `${hit.tier}·${hit.pattern}` : "单一成副"}）`,
          score: 20,
        };
      }
      if (summaryStrOf(ctx).includes("成副数：1/3")) {
        return { reason: "合参摘要命中成副数 1/3", score: 16 };
      }
      return null;
    },
  },
  {
    id: "rt-yp-formed-zero",
    skill_id: "yapai-shenshu",
    dimension: "成副牌型·三副未成",
    title: "三副俱散（0/3 成副）静观待时断法",
    summary: "上中下三副皆未成传统副格，主当下因缘分散、条件未熟，不宜贸然孤注一掷。",
    rule_points: [
      "散牌未成副并非绝对凶兆，而是提示时机与筹码尚未归拢，强推易生反复。",
      "此时须改以总点数高低与文武牌比例观察当下筹码厚薄，先补齐缺失条件再议推进。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["三副未成", "散牌未成副", "宜慎", "牙牌神数"],
    intent_weights: { decision: 5, health: 4, wealth: 4 },
    matchChart: (ctx) => {
      if (ctx.formed_count === 0 && Array.isArray(ctx.triads)) {
        return { reason: `实盘成副数 0/3（三副皆为散牌未成副，总点数 ${String(ctx.total_dots ?? "-")}）`, score: 20 };
      }
      if (summaryStrOf(ctx).includes("成副数：0/3")) {
        return { reason: "合参摘要命中成副数 0/3（三副未成）", score: 16 };
      }
      return null;
    },
  },
  {
    id: "rt-yp-pattern-special",
    skill_id: "yapai-shenshu",
    dimension: "成副牌型·特格",
    title: "特殊成副格（不同/五子/分相/合巧）象意",
    summary: "不同（六色全备）、五子（五面同点）、分相（三对并立）、合巧（四同合二）均为传统高辨识成副格。",
    rule_points: [
      "「不同」主面面俱到、多方兼容；「五子」主志气专一、单点突破；「分相」主内外对等、协作平衡；「合巧」主机缘巧合、以小合大。",
      "具体吉凶仍须结合该特格落于上、中、下哪一副判断发力阶段。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["不同", "五子", "分相", "合巧"],
    intent_weights: { career: 4, wealth: 4, relationship: 4 },
    matchChart: (ctx) => {
      const triads = Array.isArray(ctx.triads) ? (ctx.triads as any[]) : [];
      const hits = triads.filter((t) => typeof t?.pattern === "string" && /不同|五子|分相|合巧/.test(t.pattern));
      if (hits.length > 0) {
        return {
          reason: `实盘命中特殊副格：${hits.map((t) => `${t.tier}「${t.pattern}」`).join("、")}`,
          score: 18,
        };
      }
      const s = summaryStrOf(ctx);
      if (s.includes("【牙牌神数") && /不同|五子|分相|合巧/.test(s)) {
        return { reason: "合参摘要命中牙牌特殊副格", score: 14 };
      }
      return null;
    },
  },
  {
    id: "rt-yp-pattern-pair",
    skill_id: "yapai-shenshu",
    dimension: "成副牌型·对副靠势",
    title: "文武对副与二三靠成副断法",
    summary: "两扇同型成双为「文武对副」，见二三六靠势且点数充盈为「二三靠」。",
    rule_points: [
      "「文武对副」主有主有辅、合作成双，利于搭档、谈约与人际呼应。",
      "「二三靠」主借势而起、依托外部大势推进，宜顺势而为、切忌单打独斗。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["文武对副", "二三靠", "对子"],
    intent_weights: { relationship: 5, career: 4, decision: 3 },
    matchChart: (ctx) => {
      const triads = Array.isArray(ctx.triads) ? (ctx.triads as any[]) : [];
      const hits = triads.filter((t) => typeof t?.pattern === "string" && /文武对副|二三靠/.test(t.pattern));
      if (hits.length > 0) {
        return {
          reason: `实盘命中对副/靠势：${hits.map((t) => `${t.tier}「${t.pattern}」`).join("、")}`,
          score: 17,
        };
      }
      const s = summaryStrOf(ctx);
      if (s.includes("【牙牌神数") && /文武对副|二三靠/.test(s)) {
        return { reason: "合参摘要命中牙牌文武对副或二三靠", score: 14 };
      }
      return null;
    },
  },
  {
    id: "rt-yp-dots",
    skill_id: "yapai-shenshu",
    dimension: "点数·九牌总点",
    title: "九牌总点数厚薄与势能判据",
    summary: "32 扇天九骨牌单牌点数 2–12，九牌均值约 64–68 点，可据此观当下能量充盈度。",
    rule_points: [
      "总点数 ≥ 68 主气势充盈、外部资源与动量偏强，宜借势推进但防过刚。",
      "总点数 < 68 主节奏偏敛或筹码偏轻，宜精打细算、分步试探而非重仓冒进。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["总点数", "点数", "牙牌"],
    intent_weights: { wealth: 5, career: 3, timing: 3 },
    matchChart: (ctx) => {
      if (typeof ctx.total_dots === "number" && ctx.total_dots > 0) {
        const level = ctx.total_dots >= 68 ? "偏旺（≥68点）" : "偏敛（<68点）";
        return { reason: `实盘九牌总点数为 ${ctx.total_dots} 点，属${level}`, score: 14 };
      }
      const m = summaryStrOf(ctx).match(/总点数：(\d+)/);
      if (m) return { reason: `合参摘要命中总点数 ${m[1]} 点`, score: 11 };
      return null;
    },
  },
  {
    id: "rt-yp-wenwu",
    skill_id: "yapai-shenshu",
    dimension: "牌性·文武比例",
    title: "文牌与武牌比例断法",
    summary: "天九骨牌分文牌（22扇，主稳健/文书/守成）与武牌（10扇，主变动/进取/博弈）。",
    rule_points: [
      "文牌显著多于武牌（文≥7）主守正稳步、利文书契约与循序推进；武牌偏多（武≥4）主竞争变动、利主动破局但须防急躁冲突。",
      "文武相兼则宜刚柔并用，既重规则条款也留机动空间。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["文牌", "武牌", "文武比"],
    intent_weights: { career: 4, relationship: 4, decision: 4 },
    matchChart: (ctx) => {
      if (typeof ctx.wen_count === "number" && typeof ctx.wu_count === "number" && ctx.wen_count + ctx.wu_count === 9) {
        const bias = ctx.wen_count >= 7 ? "文牌偏盛" : ctx.wu_count >= 4 ? "武牌活跃" : "文武均衡";
        return { reason: `实盘文武比例为 文牌${ctx.wen_count} / 武牌${ctx.wu_count}（${bias}）`, score: 15 };
      }
      const m = summaryStrOf(ctx).match(/文武比：文牌(\d+)\s*\/\s*武牌(\d+)/);
      if (m) return { reason: `合参摘要命中文武比 文${m[1]}/武${m[2]}`, score: 12 };
      return null;
    },
  },
  {
    id: "rt-yp-125-boundary",
    skill_id: "yapai-shenshu",
    dimension: "文献边界·125签标缺",
    title: "125 签古诗全本标缺声明（严禁伪造）",
    summary: "本地无开源授权版《牙牌神数》125 签全本古诗，严禁编造或拼凑古韵签诗。",
    rule_points: [
      "推演必须严格基于实盘上中下三副成副格局、牌型规则、总点数与文武比例直断事理。",
      "若需核对古签诗，应明确提示本地未内置 125 签原文，严禁仿写伪古诗冒充典籍。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["125签", "标缺", "牙牌神数"],
    intent_weights: { decision: 2 },
    matchChart: (ctx) => {
      if (ctx.system === "yapai-shenshu" && Array.isArray(ctx.triads) && ctx.triads.length > 0) {
        return { reason: "当前为 32 扇牙牌神数实盘，触发 125 签古诗文献透明边界规则", score: 9 };
      }
      if (summaryStrOf(ctx).includes("【牙牌神数")) {
        return { reason: "合参摘要命中牙牌神数文献边界声明", score: 8 };
      }
      return null;
    },
  },

  // ======================== 3. 皇极经世 (7 条) ========================
  {
    id: "rt-hjjs-epoch-valid",
    skill_id: "huangji-jingshi",
    dimension: "历元·支持范围",
    title: "1984 甲子入鼎历元基准与支持范围",
    summary: "本引擎采用邵雍先天六十卦去四正卦法，以 1984 甲子年入「火风鼎」为六十甲子基准，已核验公元 1–3000 年（午会区间）。",
    rule_points: [
      "公元 1–3000 年内可稳定映射元会运世位置、60 年大世卦与先天六十卦值年卦。",
      "皇极经世专论时代气候与宏观大势，不可替代个人出生八字或具体日课细节。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["历元", "1984", "火风鼎", "支持范围", "皇极经世"],
    intent_weights: { macro: 5, timing: 4 },
    matchChart: (ctx) => {
      const ep = ctx.epoch_meta as any;
      if (ep && ep.in_supported_range === true && typeof ctx.target_year === "number") {
        return {
          reason: `推演年份 ${ctx.target_year} 年位于已核验支持范围（公元 ${ep.supported_min_year}–${ep.supported_max_year} 年，1984 入鼎基准）`,
          score: 16,
        };
      }
      if (summaryStrOf(ctx).includes("【皇极经世】") && !summaryStrOf(ctx).includes("【范围提示】")) {
        return { reason: "合参摘要命中皇极经世 1984 入鼎基准", score: 12 };
      }
      return null;
    },
  },
  {
    id: "rt-hjjs-epoch-oob",
    skill_id: "huangji-jingshi",
    dimension: "历元·越界警戒",
    title: "超支持范围年份历元越界警示",
    summary: "输入年份超出公元 1–3000 年已核验区间，不同古今历元考证在远古或极远未来存在较大分歧。",
    rule_points: [
      "越界年份仅按先天六十卦数学周期顺推展示，不得当作历史实证历元或精确纪年标准。",
      "解读时须先明示历元越界提示，避免过度引申具体史实或现实事件。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["越界", "范围提示", "历元", "皇极经世"],
    intent_weights: { macro: 5, timing: 5 },
    matchChart: (ctx) => {
      const ep = ctx.epoch_meta as any;
      if (ep && (ep.in_supported_range === false || Boolean(ep.range_warning))) {
        return { reason: `推演年份 ${String(ctx.target_year ?? "")} 超出公元 1–3000 年已核验支持范围`, score: 22 };
      }
      if (summaryStrOf(ctx).includes("【范围提示】")) {
        return { reason: "合参摘要包含皇极经世越界范围提示", score: 18 };
      }
      return null;
    },
  },
  {
    id: "rt-hjjs-hui",
    skill_id: "huangji-jingshi",
    dimension: "元会运世·会运世",
    title: "元会运世四级时空层级拆解",
    summary: "一元 12 会（每会 10800 年）、每会 30 运（每运 360 年）、每运 12 世（每世 30 年），层层定宏观底色。",
    rule_points: [
      "午会配「天风姤」（一阴初生），主盛极转细、结构调整与新旧交替；其他会次各依十二辟卦定底色。",
      "断大势须先看所属会、运、世长周期背景，再落到当年值年卦观察短期波动。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["元会运世", "午会", "天风姤", "会卦"],
    intent_weights: { macro: 5, career: 3, wealth: 3 },
    matchChart: (ctx) => {
      const hui = ctx.hui as any;
      if (hui?.branch && hui?.gua) {
        return {
          reason: `实盘落第 ${hui.no} 会「${hui.branch}会·${hui.gua}」第 ${String(ctx.yun_in_hui ?? "-")} 运第 ${String(ctx.shi_in_yun ?? "-")} 世`,
          score: 17,
        };
      }
      const m = summaryStrOf(ctx).match(/元会运世：([^\n]+)/);
      if (m) return { reason: `合参摘要命中 ${m[1].slice(0, 28)}`, score: 13 };
      return null;
    },
  },
  {
    id: "rt-hjjs-shigua",
    skill_id: "huangji-jingshi",
    dimension: "大世卦·60年周期",
    title: "六十甲子大世卦时代基调",
    summary: "60 年一大世卦（如 1984–2043 为「火风鼎」）决定整代人的产业更替与制度演进主旋律。",
    rule_points: [
      "如「火风鼎」主革故鼎新、文明重塑与器物升级；「泽风大过」主承压突破；「雷风恒」主稳态守成。",
      "值年卦之吉凶须放在 60 年大世卦框架内衡量，顺大世者省力，逆大世者易折耗。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["世卦", "火风鼎", "泽风大过", "雷风恒", "六十甲子"],
    intent_weights: { macro: 5, career: 4, wealth: 4 },
    matchChart: (ctx) => {
      if (typeof ctx.shi_gua === "string" && ctx.shi_gua) {
        return { reason: `实盘 60 年大世卦为「${ctx.shi_gua}」`, score: 17 };
      }
      const m = summaryStrOf(ctx).match(/六十甲子世卦[^：]*：【([^】]+)】/);
      if (m) return { reason: `合参摘要命中大世卦「${m[1]}」`, score: 13 };
      return null;
    },
  },
  {
    id: "rt-hjjs-xungua",
    skill_id: "huangji-jingshi",
    dimension: "十年旬卦·顺推口径",
    title: "十年旬卦顺推口径与流派差异说明",
    summary: "本引擎十年旬卦采用先天六十卦顺推口径，用于刻画 60 年内的中期 10 年阶段切分。",
    rule_points: [
      "与部分传统流派采用世卦六爻逐爻变卦求十年卦的做法存在口径差异，推演时须如实注明当前为「顺推口径」。",
      "十年旬卦适合作为行业周期与中期规划参照，不宜绝对化套用单一流派断语。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["旬卦", "十年卦", "顺推口径"],
    intent_weights: { timing: 4, macro: 4, career: 3 },
    matchChart: (ctx) => {
      if (typeof ctx.xun_gua === "string" && ctx.xun_gua) {
        return { reason: `实盘十年旬卦（顺推口径）为「${ctx.xun_gua}」`, score: 14 };
      }
      const m = summaryStrOf(ctx).match(/十年旬卦[^：]*：【([^】]+)】/);
      if (m) return { reason: `合参摘要命中十年旬卦「${m[1]}」`, score: 11 };
      return null;
    },
  },
  {
    id: "rt-hjjs-yeargua",
    skill_id: "huangji-jingshi",
    dimension: "值年卦·年度态势",
    title: "值年卦与前后三年脉络衔接",
    summary: "先天六十卦一年一轮转，观当年值年卦须兼看前年余气与次年趋向。",
    rule_points: [
      "值年卦呈现当年宏观情绪与主要议题（如「雷火丰」主盛大外放、「泽火革」主变革洗牌、「天火同人」主同道结盟与理念共识）。",
      "结合前年与次年卦象可辨别当前处于起势、转折还是收尾节点。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["值年卦", "雷火丰", "泽火革", "天火同人", "火风鼎"],
    intent_weights: { timing: 5, macro: 5, career: 4, wealth: 4 },
    matchChart: (ctx) => {
      if (typeof ctx.year_gua === "string" && ctx.year_gua) {
        return {
          reason: `实盘 ${String(ctx.target_year ?? "")} 年（${String(ctx.year_ganzhi ?? "")}）值年卦为「${ctx.year_gua}」（衔接：${String(ctx.prev_year_gua ?? "-")} → ${ctx.year_gua} → ${String(ctx.next_year_gua ?? "-")}）`,
          score: 20,
        };
      }
      const m = summaryStrOf(ctx).match(/值年卦：【([^】]+)】/);
      if (m) return { reason: `合参摘要命中值年卦「${m[1]}」`, score: 16 };
      return null;
    },
  },

  // ======================== 4. 皇极轨策 (7 条) ========================
  {
    id: "rt-hjgc-taixuan",
    skill_id: "huangji-guice",
    dimension: "太玄数·天地数对比",
    title: "四柱天干天数与地支地数体用平衡",
    summary: "依扬雄太玄干支数（甲己子午九等）分求天干总和（天数/体基准）与地支总和（地数/用基准）。",
    rule_points: [
      "天数高于地数主外显志向、名声与统筹力较强；地数高于天数主现实承载、执行与资源积淀更厚。",
      "天地数接近则主表里均衡，宜结合四柱各柱太玄合计观察轻重落点。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["太玄数", "天数", "地数", "皇极轨策"],
    intent_weights: { career: 4, wealth: 4, decision: 3 },
    matchChart: (ctx) => {
      if (typeof ctx.heaven_sum === "number" && typeof ctx.earth_sum === "number") {
        const diff = ctx.heaven_sum - ctx.earth_sum;
        const bias = diff >= 3 ? "天数偏重（体强外显）" : diff <= -3 ? "地数偏重（用厚承实）" : "天地数均衡";
        return { reason: `实盘天干天数=${ctx.heaven_sum}、地支地数=${ctx.earth_sum}（${bias}）`, score: 17 };
      }
      const m = summaryStrOf(ctx).match(/天干天数=(\d+)，地支地数=(\d+)/);
      if (m) return { reason: `合参摘要命中天数 ${m[1]} / 地数 ${m[2]}`, score: 13 };
      return null;
    },
  },
  {
    id: "rt-hjgc-ce-yang",
    skill_id: "huangji-guice",
    dimension: "爻策·偏阳高策",
    title: "大衍高策格局（阳爻≥4 · 策数≥192）",
    summary: "老阳每爻 36 策、老阴每爻 24 策；阳爻占优使策数走高（192–216 策），主刚健发散与主动开拓。",
    rule_points: [
      "高策格局行动力强、利于主动布局与承担主导角色，但须防刚亢过急或忽略细节承接。",
      "配合实际轨数与上下卦五行可判断发散能量是否落得住实处。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["大衍", "策数", "阳爻", "高策"],
    intent_weights: { career: 5, decision: 4, wealth: 3 },
    matchChart: (ctx) => {
      if (typeof ctx.yang_yao === "number" && typeof ctx.ce_shu === "number" && ctx.yang_yao >= 4) {
        return { reason: `实盘阳爻 ${ctx.yang_yao} / 阴爻 ${String(ctx.yin_yao ?? 6 - ctx.yang_yao)}，大衍策数=${ctx.ce_shu} 策（偏阳高策）`, score: 19 };
      }
      const m = summaryStrOf(ctx).match(/阳爻([456])·阴爻\d+）｜大衍策数=(\d+)策/);
      if (m) return { reason: `合参摘要命中阳爻 ${m[1]}、大衍策数 ${m[2]} 策`, score: 15 };
      return null;
    },
  },
  {
    id: "rt-hjgc-ce-balanced",
    skill_id: "huangji-guice",
    dimension: "爻策·阴阳均衡",
    title: "大衍中平格局（三阳三阴 · 180 策）",
    summary: "三阳三阴合 3×36 + 3×24 = 180 策，居 144–216 策正中，主刚柔并济、可进可守。",
    rule_points: [
      "阴阳均分使策数居中不偏，适应环境变化的能力较强，既可借势开拓也能稳健收束。",
      "此时重点看先天上卦（体）与下卦（用）的五行生克定具体取向。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["大衍", "180策", "阴阳均衡", "策数"],
    intent_weights: { decision: 4, relationship: 4, health: 4 },
    matchChart: (ctx) => {
      if (ctx.yang_yao === 3 && ctx.yin_yao === 3 && typeof ctx.ce_shu === "number") {
        return { reason: `实盘三阳三阴，大衍策数=${ctx.ce_shu} 策（阴阳均衡）`, score: 19 };
      }
      if (summaryStrOf(ctx).includes("阳爻3·阴爻3")) {
        return { reason: "合参摘要命中三阳三阴 180 策均衡格局", score: 15 };
      }
      return null;
    },
  },
  {
    id: "rt-hjgc-ce-yin",
    skill_id: "huangji-guice",
    dimension: "爻策·偏阴敛策",
    title: "大衍敛策格局（阴爻≥4 · 策数≤168）",
    summary: "阴爻占优使策数偏敛（144–168 策），主柔顺厚载、审慎蓄力与深耕细作。",
    rule_points: [
      "敛策格局善于稳扎稳打、守成避险与资源沉淀，不宜盲目追逐高风险激进扩张。",
      "若需破局，宜借助外部阳刚伙伴或明确时间窗口逐步发力。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["大衍", "策数", "阴爻", "敛策"],
    intent_weights: { wealth: 5, health: 4, relationship: 3 },
    matchChart: (ctx) => {
      if (typeof ctx.yin_yao === "number" && typeof ctx.ce_shu === "number" && ctx.yin_yao >= 4) {
        return { reason: `实盘阳爻 ${String(ctx.yang_yao ?? 6 - ctx.yin_yao)} / 阴爻 ${ctx.yin_yao}，大衍策数=${ctx.ce_shu} 策（偏阴敛策）`, score: 19 };
      }
      const m = summaryStrOf(ctx).match(/阳爻\d+·阴爻([456])）｜大衍策数=(\d+)策/);
      if (m) return { reason: `合参摘要命中阴爻 ${m[1]}、大衍策数 ${m[2]} 策`, score: 15 };
      return null;
    },
  },
  {
    id: "rt-hjgc-tiyong",
    skill_id: "huangji-guice",
    dimension: "体用·先天卦象",
    title: "先天体卦（上卦）与用卦（下卦）生克断法",
    summary: "以天数所得先天上卦为体、地数所得先天下卦为用，参五行生克辨主客助耗。",
    rule_points: [
      "用生体主外界与现实条件滋养自身，体用比和主根基协调，体克用主凭自身掌控局势，用克体主外界压力偏大须防消耗。",
      "先天轨策卦侧重先天数理结构蓝图，须与实际生活条件互参。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["体用", "上卦", "下卦", "先天卦", "轨数"],
    intent_weights: { career: 4, relationship: 4, wealth: 4, decision: 4 },
    matchChart: (ctx) => {
      const up = ctx.upper_gua as any;
      const low = ctx.lower_gua as any;
      if (up?.name && up?.wx && low?.name && low?.wx) {
        let rel = "比和";
        if (up.wx !== low.wx) {
          if (WX_GEN[low.wx] === up.wx) rel = "用生体（得助）";
          else if (WX_GEN[up.wx] === low.wx) rel = "体生用（外泄）";
          else if (WX_KE[up.wx] === low.wx) rel = "体克用（掌控）";
          else if (WX_KE[low.wx] === up.wx) rel = "用克体（受压）";
        }
        return {
          reason: `实盘上体卦「${up.name}(${up.wx})」与下用卦「${low.name}(${low.wx})」呈「${rel}」（轨数 ${String(ctx.gui_shu ?? "-")}）`,
          score: 18,
        };
      }
      if (summaryStrOf(ctx).includes("先天轨策卦：")) {
        return { reason: "合参摘要命中皇极轨策先天体用卦", score: 13 };
      }
      return null;
    },
  },
  {
    id: "rt-hjgc-sound-gap",
    skill_id: "huangji-guice",
    dimension: "文献边界·声韵表标缺",
    title: "《声音唱和图》古音反切表标缺边界",
    summary: "本引擎严格采用太玄干支数与大衍轨策公式，未内置明清古音三十六字母反切全表。",
    rule_points: [
      "推演时不得编造古音律吕反切或不存在的铁板条文编号，所有结论须回扣四柱太玄数、大衍策数、轨数与体用卦象。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["声音唱和图", "标缺", "轨数"],
    intent_weights: { decision: 2 },
    matchChart: (ctx) => {
      if (ctx.system === "huangji-guice" && typeof ctx.ce_shu === "number") {
        return { reason: "当前为皇极轨策实盘，触发古音反切表透明标缺边界", score: 9 };
      }
      return null;
    },
  },

  // ======================== 5. 演禽 (8 条，移出伪古籍后改以结构化规则覆盖) ========================
  {
    id: "rt-yq-day-mansion",
    skill_id: "yanqin",
    dimension: "日宿·值日禽星",
    title: "二十八宿七曜值日宿（日禽）定纲",
    summary: "演禽按二十八宿与七曜星期严格同步定值日宿（日曜房虚昴星、月曜心危毕张等），定当日大局气场。",
    rule_points: [
      "日禽所属四象（青龙/玄武/白虎/朱雀）与动物栖息类属（飞禽/走兽/鳞介/蛰虫）反映当日外部环境特质。",
      "日禽与时禽相生比和主顺天时，相克则主时势与我方行动节奏存在错位。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["日禽", "值日宿", "二十八宿", "七曜", "演禽"],
    intent_weights: { timing: 5, macro: 4, decision: 3 },
    matchChart: (ctx) => {
      const dm = ctx.day_mansion as any;
      if (dm?.fullName) {
        return {
          reason: `实盘值日宿（日禽）为「${dm.fullName}」（${dm.group || ""} · ${dm.habitat || ""} · ${dm.nature || ""}）`,
          score: 18,
        };
      }
      const m = summaryStrOf(ctx).match(/日禽（值日宿）：【([^】]+)】/);
      if (m) return { reason: `合参摘要命中日禽「${m[1]}」`, score: 14 };
      return null;
    },
  },
  {
    id: "rt-yq-hour-mansion",
    skill_id: "yanqin",
    dimension: "时宿·主禽我方",
    title: "时禽（主禽）与翻禽（客禽）主客定位",
    summary: "时禽代表我方/主方态势，翻禽代表对方/外界事务态势，倒将反映后续伏兵与余势。",
    rule_points: [
      "观时禽栖息与本性，辨我方所长所短；观翻禽本性，察对方动向与隐性阻力。",
      "须结合倒将宿判断事态后期是否仍有回旋余地或暗藏变数。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["时禽", "主禽", "翻禽", "客禽", "倒将"],
    intent_weights: { career: 4, decision: 5, relationship: 4 },
    matchChart: (ctx) => {
      const hm = ctx.hour_mansion as any;
      const fm = ctx.fanqin_mansion as any;
      if (hm?.fullName && fm?.fullName) {
        return {
          reason: `实盘主禽「${hm.fullName}（${hm.habitat || ""}）」对客禽「${fm.fullName}（${fm.habitat || ""}）」`,
          score: 18,
        };
      }
      const m = summaryStrOf(ctx).match(/时禽（我方\/主禽）：【([^】]+)】/);
      if (m) return { reason: `合参摘要命中时禽「${m[1]}」`, score: 14 };
      return null;
    },
  },
  {
    id: "rt-yq-rel-host-ke",
    skill_id: "yanqin",
    dimension: "主客五行·主克客",
    title: "七曜五行「主克客」主动制衡断法",
    summary: "主禽七曜五行克制客禽（日属火、月属水，余依本曜），主我方占据主动权，可主导谈判或攻势。",
    rule_points: [
      "利于主动出击、争取条件、谈判施压与推进搁置事项。",
      "若昼夜不合主禽习性，仍须防用力过猛导致后期失衡。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["主克客", "主客生克", "主动"],
    intent_weights: { career: 5, decision: 5, wealth: 4 },
    matchChart: (ctx) => {
      const rel = String(ctx.host_guest_relation || summaryStrOf(ctx));
      if (rel.includes("主克客")) {
        return { reason: `实盘主客五行关系命中「主克客（我方占主动）」`, score: 20 };
      }
      return null;
    },
  },
  {
    id: "rt-yq-rel-guest-sheng",
    skill_id: "yanqin",
    dimension: "主客五行·客生主",
    title: "七曜五行「客生主」外援相助断法",
    summary: "客禽五行生扶主禽，主外部环境、对方条件或贵人资源偏向利我，顺势借力易成。",
    rule_points: [
      "占合作、求职、求财、求助见客生主多主对方配合度高，不必过度强硬。",
      "宜明确承接条件，把外部善意转化为落地契约。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["客生主", "外援", "贵人"],
    intent_weights: { wealth: 5, relationship: 5, career: 4 },
    matchChart: (ctx) => {
      const rel = String(ctx.host_guest_relation || summaryStrOf(ctx));
      if (rel.includes("客生主")) {
        return { reason: `实盘主客五行关系命中「客生主（外援相助）」`, score: 20 };
      }
      return null;
    },
  },
  {
    id: "rt-yq-rel-guest-ke",
    skill_id: "yanqin",
    dimension: "主客五行·客克主",
    title: "七曜五行「客克主」受压避锋断法",
    summary: "客禽五行克制主禽，主对方强势或外界限制明显，硬碰易损，宜以守代攻、先避其锋。",
    rule_points: [
      "占竞争、谈判、投资见客克主，应优先排查条款风险与对手优势，暂缓正面硬刚。",
      "可借倒将后势或择日禽生扶之时再图转机。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["客克主", "施压", "避锋"],
    intent_weights: { decision: 5, wealth: 5, health: 4 },
    matchChart: (ctx) => {
      const rel = String(ctx.host_guest_relation || summaryStrOf(ctx));
      if (rel.includes("客克主")) {
        return { reason: `实盘主客五行关系命中「客克主（对方施压，宜守避锋）」`, score: 20 };
      }
      return null;
    },
  },
  {
    id: "rt-yq-rel-host-sheng",
    skill_id: "yanqin",
    dimension: "主客五行·主生客",
    title: "七曜五行「主生客」付出耗力断法",
    summary: "主禽五行生客禽，主我方投入多、让利多或替对方兜底，须核算投入产出比。",
    rule_points: [
      "占情感付出、服务客户或前期铺垫时，主生客未必为凶，但须防止单向消耗而回报滞后。",
      "建议先立清晰回报边界与里程碑，避免无止境贴补。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["主生客", "付出", "耗力"],
    intent_weights: { wealth: 5, relationship: 5, career: 3 },
    matchChart: (ctx) => {
      const rel = String(ctx.host_guest_relation || summaryStrOf(ctx));
      if (rel.includes("主生客")) {
        return { reason: `实盘主客五行关系命中「主生客（我方付出/耗力）」`, score: 20 };
      }
      return null;
    },
  },
  {
    id: "rt-yq-rel-bihe",
    skill_id: "yanqin",
    dimension: "主客五行·比和",
    title: "七曜五行「主客比和」势均力敌断法",
    summary: "主客七曜同属一行，主双方实力相当、诉求接近，宜互利协商而非零和博弈。",
    rule_points: [
      "占合作、合伙、相亲见比和易达成共识；占竞争排他则主僵持拉锯，需靠细节与执行速度胜出。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["比和", "势均力敌"],
    intent_weights: { relationship: 5, career: 4, decision: 4 },
    matchChart: (ctx) => {
      const rel = String(ctx.host_guest_relation || summaryStrOf(ctx));
      if (rel.includes("比和")) {
        return { reason: `实盘主客五行关系命中「主客比和（势均力敌）」`, score: 20 };
      }
      return null;
    },
  },
  {
    id: "rt-yq-daynight-daojiang",
    skill_id: "yanqin",
    dimension: "昼夜栖息·倒将后势",
    title: "昼夜占时喜忌与倒将后势判据",
    summary: "演禽重昼夜（06:00–18:00 为昼占，余为夜占）与禽性栖息配合，并以倒将观事态后劲。",
    rule_points: [
      "飞禽多喜昼明晴朗，夜行走兽/蝠鼠类多喜夜隐；得时则气盛，失时则气敛。",
      "倒将宿揭示当前局面背后的后手与收尾趋势，不可只看眼下主客一合而忽略后势。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["昼占", "夜占", "倒将", "栖息"],
    intent_weights: { timing: 5, decision: 3 },
    matchChart: (ctx) => {
      const dj = ctx.daojiang_mansion as any;
      if (typeof ctx.is_daytime === "boolean" && dj?.fullName) {
        return {
          reason: `实盘为「${ctx.is_daytime ? "昼占" : "夜占"}」，倒将后势落「${dj.fullName}（${dj.habitat || ""}）」`,
          score: 15,
        };
      }
      const s = summaryStrOf(ctx);
      if (s.includes("【演禽") && /昼占|夜占/.test(s)) {
        return { reason: "合参摘要命中演禽昼夜占时与倒将信息", score: 12 };
      }
      return null;
    },
  },

  // ======================== 6. 测字 (7 条) ========================
  {
    id: "rt-cz-strokes-ok",
    skill_id: "cezi",
    dimension: "字形笔画·已核定",
    title: "康熙笔画五行定性法（已核定字）",
    summary: "所测汉字均在内置高频康熙笔画表中核定，依尾数 1/2 木、3/4 火、5/6 土、7/8 金、9/0 水定字象五行。",
    rule_points: [
      "结合逐字康熙笔画五行与占时四柱干支旺衰，观字气生克与所问事项之契合度。",
      "笔画五行仅为辅助坐标，须与字形偏旁义理相互印证，切忌脱离字义空谈数理。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["康熙笔画", "五行", "测字"],
    intent_weights: { career: 3, wealth: 3, health: 3 },
    matchChart: (ctx) => {
      const details = Array.isArray(ctx.char_details) ? (ctx.char_details as any[]) : [];
      if (ctx.all_strokes_verified === true && details.length > 0) {
        const desc = details.map((d) => `「${d.char}」${d.kangxi_strokes}画(${d.wuxing})`).join("、");
        return { reason: `实盘所测汉字笔画均已核定：${desc}`, score: 18 };
      }
      const s = summaryStrOf(ctx);
      if (s.includes("【传统测字") && /\d+画·[木火土金水]/.test(s) && !s.includes("康熙笔画待核")) {
        return { reason: "合参摘要命中已核定康熙笔画与五行", score: 14 };
      }
      return null;
    },
  },
  {
    id: "rt-cz-strokes-missing",
    skill_id: "cezi",
    dimension: "缺字边界·未收录生僻字",
    title: "未收录生僻字缺字边界与纯字形拆解法",
    summary: "所测汉字含未内置康熙笔画的生僻字，系统诚实标缺并跳过梅花字卦起卦，严禁猜测笔画数。",
    rule_points: [
      "严禁编造或目测估算该字康熙笔画，亦不得硬套五行数理或强起梅花卦。",
      "应直接回归传统字形本体：从偏旁部首、字义象意、结构疏密与程省十法（装头/接脚/破解/摘字）直断所问事项。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["生僻字", "未内置", "缺字", "康熙笔画待核"],
    intent_weights: { decision: 5, career: 3, relationship: 3 },
    matchChart: (ctx) => {
      const details = Array.isArray(ctx.char_details) ? (ctx.char_details as any[]) : [];
      const missing = details.filter((d) => d?.stroke_verified === false);
      if (ctx.all_strokes_verified === false || missing.length > 0) {
        return {
          reason: `实盘包含未内置康熙笔画的汉字：${missing.map((d) => `「${d.char}」`).join("、") || "生僻字"}（已诚实跳过起卦）`,
          score: 22,
        };
      }
      if (summaryStrOf(ctx).includes("康熙笔画待核")) {
        return { reason: "合参摘要命中未收录生僻字标缺状态", score: 18 };
      }
      return null;
    },
  },
  {
    id: "rt-cz-meihua",
    skill_id: "cezi",
    dimension: "字形笔画·梅花字卦",
    title: "梅花字卦（上下卦与动爻）合参法",
    summary: "当全部所测汉字康熙笔画已核定时，依笔画与时辰序起出上下卦与动爻，与字形义理双轨互参。",
    rule_points: [
      "单字以笔画为上卦、时辰序为下卦；多字前后分上下卦，合时辰取动爻。",
      "若字形吉而卦象见阻，主表面顺意而过程有波折；字形险而卦象得生，主先难后易。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["梅花字卦", "上卦", "下卦", "动爻"],
    intent_weights: { timing: 5, decision: 4, wealth: 3 },
    matchChart: (ctx) => {
      const mh = ctx.meihua_mapping as any;
      if (mh?.available === true && mh.upper_gua && mh.lower_gua) {
        return {
          reason: `实盘梅花字卦已起成：上卦${mh.upper_gua} · 下卦${mh.lower_gua} · 第${mh.moving_line}爻动`,
          score: 17,
        };
      }
      const m = summaryStrOf(ctx).match(/梅花字卦：上卦([^\n]+)/);
      if (m) return { reason: `合参摘要命中梅花字卦：上卦${m[1].slice(0, 26)}`, score: 14 };
      return null;
    },
  },
  {
    id: "rt-cz-single",
    skill_id: "cezi",
    dimension: "拆字法·单字测法",
    title: "单字测法（字形主体 + 时辰外应）",
    summary: "单字测事贵在「一字定机」：先审全字完整象意，再以装头、接脚、穿心、破解、添减笔活变。",
    rule_points: [
      "单字结构紧凑时重用破解与摘字，笔画简省时重用装头、接脚与添笔观其演变方向。",
      "单字同时结合占时地支与问事主题取外应，切忌脱离问题机械套字谜。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["单字", "装头", "接脚", "穿心", "破解"],
    intent_weights: { decision: 4, relationship: 4, career: 4 },
    matchChart: (ctx) => {
      const details = Array.isArray(ctx.char_details) ? (ctx.char_details as any[]) : [];
      if (details.length === 1 && details[0]?.char) {
        return { reason: `实盘为单字测事「${details[0].char}」`, score: 16 };
      }
      return null;
    },
  },
  {
    id: "rt-cz-multi",
    skill_id: "cezi",
    dimension: "拆字法·多字对关",
    title: "多字测法（首尾对关与先后演变）",
    summary: "二至四字测事，首字观起因与我方，末字观归宿与结局，中字观过程牵绊。",
    rule_points: [
      "善用「对关法」合观首字之头与尾字之脚，察事态首尾呼应或虎头蛇尾之象。",
      "若多字间部首偏旁出现重复或相冲（如水火并见），往往直指核心矛盾点。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["多字", "对关", "首尾"],
    intent_weights: { timing: 4, career: 4, relationship: 4 },
    matchChart: (ctx) => {
      const details = Array.isArray(ctx.char_details) ? (ctx.char_details as any[]) : [];
      if (details.length >= 2) {
        return { reason: `实盘为多字测事「${String(ctx.characters || "")}」（共 ${details.length} 字，适用首尾对关法）`, score: 16 };
      }
      return null;
    },
  },
  {
    id: "rt-cz-time-waiying",
    skill_id: "cezi",
    dimension: "拆字法·观梅外应",
    title: "占时四柱与观梅外应合参法",
    summary: "测字不离时空，须将所写汉字的偏旁五行与当下占时四柱干支旺衰合并推演。",
    rule_points: [
      "字中偏旁（如木、火、水、金、土部首）得占时月令日辰生扶者主成事快，受冲克者主好事多磨。",
      "问应期时优先对照占时干支合冲节点，不可脱离问事时间尺度胡乱远推。",
    ],
    disclaimer: DISCLAIMER_DEFAULT,
    keywords: ["观梅", "四柱", "外应", "占时"],
    intent_weights: { timing: 5, decision: 3 },
    matchChart: (ctx) => {
      if (ctx.system === "cezi" && typeof ctx.sizhu === "string" && ctx.sizhu.trim()) {
        return { reason: `实盘占时四柱为「${ctx.sizhu}」，可与「${String(ctx.characters || "")}」字形合参观梅外应`, score: 13 };
      }
      return null;
    },
  },
];

const RARE_SKILL_SET = new Set<string>([
  "xiaochengtu",
  "yapai-shenshu",
  "huangji-jingshi",
  "huangji-guice",
  "yanqin",
  "cezi",
]);

export function isRareTreasurySkill(skillId: string): skillId is RareTreasurySkillId {
  return RARE_SKILL_SET.has(skillId);
}

/**
 * 按本盘真实引擎字段严格触发专属离线知识条目，再结合用户所问意图与检索词排序，并附显式命中依据。
 * 严禁脱离真实盘面字段仅凭提问触发，严禁跨体系或空盘硬配。
 */
export function matchRareTreasuryKnowledge(
  skillId: string,
  contextJson?: Record<string, unknown>,
  options?: { question?: string; terms?: string[]; topK?: number }
): ProjectRuleNote[] {
  if (!isRareTreasurySkill(skillId)) return [];
  if (!contextJson || typeof contextJson !== "object" || Object.keys(contextJson).length === 0) {
    return [];
  }
  // 跨体系防串用：若 contextJson 明确声明了其他 system，则拒绝匹配
  const declaredSystem = typeof (contextJson as any).system === "string" ? (contextJson as any).system : "";
  if (declaredSystem && declaredSystem !== skillId) {
    return [];
  }

  const intents = detectQuestionIntents(options?.question);
  const cleanTerms = (options?.terms || []).map((t) => t.trim().toLowerCase()).filter(Boolean);

  const scored: Array<{ note: ProjectRuleNote; score: number }> = [];

  for (const spec of RARE_TREASURY_KNOWLEDGE_SPECS) {
    if (spec.skill_id !== skillId) continue;
    const hit = spec.matchChart(contextJson);
    if (!hit) continue; // 必须由真实盘面字段触发

    let score = hit.score;
    const intentBoostLabels: string[] = [];
    for (const intent of intents) {
      const w = spec.intent_weights?.[intent.tag] || 0;
      if (w > 0) {
        score += w;
        intentBoostLabels.push(intent.label);
      }
    }
    if (cleanTerms.length > 0) {
      const hay = `${spec.title} ${spec.dimension} ${spec.summary} ${spec.keywords.join(" ")}`.toLowerCase();
      for (const term of cleanTerms) {
        if (hay.includes(term)) score += 3;
      }
    }

    const reasonText =
      intentBoostLabels.length > 0
        ? `${hit.reason}；结合所问「${intentBoostLabels.slice(0, 2).join("、")}」优先排序`
        : hit.reason;

    scored.push({
      score,
      note: {
        id: spec.id,
        skill_id: spec.skill_id,
        dimension: spec.dimension,
        title: spec.title,
        source_type: "project_compiled_rule",
        source_label: `项目整理释义 · ${spec.dimension}（非古籍原典）`,
        summary: spec.summary,
        rule_points: spec.rule_points,
        disclaimer: spec.disclaimer,
        matched_reason: reasonText,
      },
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, options?.topK ?? 4).map((x) => x.note);
}
