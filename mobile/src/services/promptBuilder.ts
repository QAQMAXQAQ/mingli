import {
  extractChartTerms,
  searchDualCitations,
  type ClassicEntry,
  type KnowledgeEntry,
} from "./knowledgeIndex";
import { loadSkillSystemPrompt } from "./skillLoader";
import type { ToneMode } from "../types";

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
}

export interface BuiltPromptResult {
  systemPrompt: string;
  userPrompt: string;
  fullStandalonePrompt: string;
  classics: ClassicEntry[];
  matchedEntries: KnowledgeEntry[];
}

function getStyleBlock(tone: ToneMode): string {
  if (tone === "brutal_honest") {
    return "【解读风格：纯挑短板不画饼】跳过客套夸奖与心灵鸡汤，直击盘面/卦象中 4–6 条最容易导致决策失误、内耗、人际冲突或财务漏洞的结构性短板，每条必须给出盘面依据与现实防呆对策。";
  }
  if (tone === "academic_cited") {
    return "【解读风格：学术溯源】逐条拆解盘面/卦象结构，每条重要推论都必须明确引用下方附带的古典原典与知识库原话，严谨克制、逻辑链清晰。";
  }
  return "【解读风格：平衡客观】先客观呈现核心结构与优势，再如实指出潜在短板与风险节点，最后给出务实可落地的行动建议。";
}

/**
 * Convert deterministic engine JSON into 100% clean, human-readable Chinese text
 * (zero raw English JSON keys like heavenly_stem / earthly_branch / true_solar_time_info).
 */
export function formatChartDataChinese(skillId: string, ctx: Record<string, unknown>): string {
  const c = ctx as any;
  const lines: string[] = [];

  if (c?.bazi && c?.ziwei) {
    const tst = c.true_solar_time_info || {};
    const bz = c.bazi;
    const p = bz.pillars || {};
    const zw = c.ziwei;

    lines.push("【基础历法与真太阳时】");
    lines.push(`- 钟面出生时间：${tst.clock_datetime || "-"}`);
    lines.push(`- 真太阳时：${tst.true_solar_date || ""} ${tst.true_solar_time || ""}（经度 ${tst.longitude ?? 120}°E，偏移 ${tst.total_offset_minutes ?? 0} 分钟）`);
    lines.push(`- 农历：${bz.lunar_date || "-"}（生肖：${bz.zodiac || "-"}，性别：${zw.gender || "-"}命）`);
    if (c.subsystem) lines.push(`- 选用子体系：${c.subsystem}`);

    lines.push("");
    lines.push("【八字四柱排盘】");
    lines.push(`- 四柱干支：年柱「${p.year?.gan_zhi}」  月柱「${p.month?.gan_zhi}」  日柱「${p.day?.gan_zhi}」（日主：${bz.day_master}）  时柱「${p.hour?.gan_zhi}」`);
    lines.push(`- 天干十神：年 ${p.year?.shi_shen_gan || "-"} ｜ 月 ${p.month?.shi_shen_gan || "-"} ｜ 日 ${p.day?.shi_shen_gan || "日主"} ｜ 时 ${p.hour?.shi_shen_gan || "-"}`);
    lines.push(`- 地支藏干：年(${(p.year?.hide_gan || []).join("")}) ｜ 月(${(p.month?.hide_gan || []).join("")}) ｜ 日(${(p.day?.hide_gan || []).join("")}) ｜ 时(${(p.hour?.hide_gan || []).join("")})`);
    lines.push(`- 十二长生：年 ${p.year?.di_shi || "-"} ｜ 月 ${p.month?.di_shi || "-"} ｜ 日 ${p.day?.di_shi || "-"} ｜ 时 ${p.hour?.di_shi || "-"}`);
    lines.push(`- 纳音五行：${p.year?.na_yin || "-"} / ${p.month?.na_yin || "-"} / ${p.day?.na_yin || "-"} / ${p.hour?.na_yin || "-"}`);
    lines.push(`- 胎元 / 命宫 / 身宫：${bz.tai_yuan || "-"} / ${bz.ming_gong || "-"} / ${bz.shen_gong || "-"}`);
    if (Array.isArray(bz.relations) && bz.relations.length > 0) {
      lines.push(`- 干支刑冲合害：${bz.relations.join("、")}`);
    }
    if (Array.isArray(bz.da_yun) && bz.da_yun.length > 0) {
      lines.push(
        `- 大运排布：${bz.da_yun
          .slice(0, 8)
          .map((d: any) => `${d.start_age}岁(${d.start_year})${d.gan_zhi}`)
          .join(" → ")}`
      );
    }

    lines.push("");
    lines.push("【紫微斗数十二宫】");
    lines.push(`- 五行局：${zw.five_elements_class || "-"}（命主：${zw.soul_star || "-"}，身主：${zw.body_star || "-"}）`);
    lines.push(`- 命宫主星：${zw.ming_palace || "-"}`);
    lines.push(`- 生年四化：${(zw.birth_mutagens || []).map((m: any) => `${m.star}${m.mutagen}(${m.palace})`).join("、") || "无"}`);
    lines.push(`- 命宫三方四正主星：${(zw.san_fang_si_zheng?.major_stars || []).join("、") || "无"}`);
    lines.push(`- 命宫三方六吉：${(zw.san_fang_si_zheng?.liu_ji || []).join("、") || "无"} ｜ 六煞：${(zw.san_fang_si_zheng?.liu_sha || []).join("、") || "无"}`);
    lines.push("- 十二宫明细：");
    (zw.palaces || []).forEach((pal: any) => {
      const maj = (pal.major_stars || []).map((s: any) => `${s.name}${s.brightness || ""}${s.mutagen || ""}`).join("、") || "空宫";
      const min = (pal.minor_stars || []).map((s: any) => `${s.name}${s.mutagen || ""}`).join("、");
      const bodyTag = pal.is_body_palace ? "【身宫】" : "";
      const dec = pal.decadal?.range ? `大限${pal.decadal.range[0]}-${pal.decadal.range[1]}岁` : "";
      lines.push(`  · ${pal.name}${bodyTag}（${pal.heavenly_stem}${pal.earthly_branch} ${dec}）：主星[${maj}]${min ? ` 辅煞[${min}]` : ""}`);
    });
    return lines.join("\n");
  }

  if (skillId === "tarot" && Array.isArray(c?.cards)) {
    lines.push(`【塔罗抽牌结果】`);
    if (c.deck_name) lines.push(`- 所选牌组体系：${c.deck_name}`);
    lines.push(`- 牌阵：${c.spread || "标准牌阵"}（防篡改随机码：${c.seed || "-"}）`);
    c.cards.forEach((card: any, idx: number) => {
      lines.push(`- 第 ${idx + 1} 位【${card.position || `位置${idx + 1}`}】：${card.name_zh || card.card}（${card.orientation || "正位"}）`);
    });
    return lines.join("\n");
  }

  if (skillId === "qimen-forecast" && Array.isArray(c?.palaces)) {
    lines.push("【时家奇门九宫排局】");
    lines.push(`- 起局时间：${c.time || "-"}（四柱：${c.sizhu || "-"}）`);
    lines.push(`- 节气与定局：${c.jieqi || "-"} · ${c.dun || "-"}（占问方向：${c.purpose || "综合"}）`);
    c.palaces.forEach((p: any) => {
      lines.push(`- ${p.palace}：八神[${p.shen}] · 九星[${p.xing}] · 八门[${p.men}]`);
    });
    return lines.join("\n");
  }

  if (skillId === "liuyao-divination" && Array.isArray(c?.yao_rows)) {
    lines.push("【六爻纳甲排盘】");
    lines.push(`- 起卦时间：${c.time || "-"}（干支：${c.sizhu || "-"}，日空：${c.xunkong || "-"}）`);
    lines.push(`- 占类：${c.intent || "通用"}`);
    lines.push(`- 本卦：${c.original_hexagram} → 变卦：${c.changed_hexagram}`);
    [...c.yao_rows].reverse().forEach((r: any) => {
      lines.push(`- 第${r.pos}爻：六神[${r.liushen}] ${r.symbol}（数值 ${r.value}）`);
    });
    return lines.join("\n");
  }

  if (skillId === "dayan-yijing") {
    lines.push("【大衍筮法成卦】");
    lines.push(`- 起卦时间：${c.time || "-"}（干支：${c.gan_zhi || "-"}）`);
    lines.push(`- 本卦：${c.original_hexagram} → 变卦：${c.changed_hexagram}`);
    lines.push(`- 六爻自下而上：${(c.lines || []).join("、")}（动爻：${(c.moving_lines || []).join("、") || "无动爻"}）`);
    return lines.join("\n");
  }

  if (skillId === "meihua-yishu") {
    lines.push("【梅花易数排盘】");
    lines.push(`- 起卦方式：${c.source || "-"}`);
    lines.push(`- 本卦：${c.original} ｜ 互卦：${c.mutual_hu} ｜ 变卦：${c.changed}（动第 ${c.moving_line} 爻）`);
    lines.push(`- 体用生克：体卦 ${c.ti_trigram}(${c.ti_element}) / 用卦 ${c.yong_trigram}(${c.yong_element}) → ${c.relation}`);
    return lines.join("\n");
  }

  if (skillId === "xiaoliuren-divination") {
    lines.push("【小六壬速占】");
    lines.push(`- 起课三数：${(c.numbers || []).join("、")}`);
    lines.push(`- 三传落宫：${(c.steps || []).map((s: any) => `${s.name}(${s.element}·${s.nature})`).join(" → ")}`);
    return lines.join("\n");
  }

  if (c?.chart_a) {
    const ch = c.chart_a;
    lines.push("【印度吠陀恒星黄道星盘】");
    lines.push(`- 岁差基准：Lahiri（${ch.ayanamsa_lahiri_deg}°）`);
    lines.push(`- 上升点：${ch.lagna_ascendant?.sign} ${ch.lagna_ascendant?.degree_in_sign}°（星宿：${ch.lagna_ascendant?.nakshatra}，D9：${ch.lagna_ascendant?.d9_navamsa}）`);
    const pl = ch.planets || {};
    lines.push(`- 太阳：${pl.sun?.sign} ${pl.sun?.degree_in_sign}° ｜ 月亮：${pl.moon?.sign} ${pl.moon?.degree_in_sign}°（星宿：${pl.moon?.nakshatra}）`);
    lines.push(`- 火星：${pl.mars?.sign} ｜ 水星：${pl.mercury?.sign} ｜ 木星：${pl.jupiter?.sign}`);
    lines.push(`- 金星：${pl.venus?.sign} ｜ 土星：${pl.saturn?.sign} ｜ 罗睺：${pl.rahu?.sign}`);
    if (Array.isArray(ch.vimshottari_dasha)) {
      lines.push(`- 主大运周期：${ch.vimshottari_dasha.slice(0, 6).map((d: any) => `${d.lord}(${d.start_year}-${d.end_year})`).join(" → ")}`);
    }
    return lines.join("\n");
  }

  // Fallback readable Chinese representation
  return JSON.stringify(ctx, null, 2).slice(0, 6000);
}

export async function buildUnifiedPrompt(opts: BuildPromptOptions): Promise<BuiltPromptResult> {
  const includeClassics = opts.includeClassics !== false;
  const includeSkillQuotes = opts.includeSkillQuotes !== false;

  const terms = extractChartTerms(opts.skillId, opts.contextJson);
  const { classics, skillQuotes } = await searchDualCitations(opts.skillId, terms);

  const classicsBlock = includeClassics && classics.length > 0
    ? classics
        .map(
          (cl, i) =>
            `${i + 1}. [古籍: ${cl.book}·${cl.chapter}]\n原文：「${cl.original_text}」\n解析：${cl.explanation}`
        )
        .join("\n\n")
    : "";

  let skillQuotesBlock = "";
  if (includeSkillQuotes) {
    if (opts.ruleMode === "full") {
      skillQuotesBlock = (await loadSkillSystemPrompt(opts.skillId, opts.tone)).slice(0, 7000);
    } else if (skillQuotes.length > 0) {
      skillQuotesBlock = skillQuotes
        .map(
          (e, i) =>
            `${i + 1}. [知识库: ${e.source_file} §${e.section_title}]\n${e.content.slice(0, 550)}`
        )
        .join("\n\n");
    }
  }

  const discipline = [
    "【强制分析与反编造纪律】",
    "1. 请全程使用简体中文输出专业、清晰、易读的结构化解析。",
    "2. 严禁篡改或重新编造下方确定性排盘/起卦/抽牌数据，所有推论必须严格基于已给盘面。",
    "3. 每条核心判断后，请按 `[古籍: 书名·卷目]` 或 `[知识库: 文件名 §章节]` 标注出处；**只允许引用下方已提供的原文与原话，严禁凭空捏造未提供的古籍原句**。",
    "4. 保持客观克制，不做医疗、法律或绝对化宿命断言，文末注明仅供传统文化与自我观察参考。",
    getStyleBlock(opts.tone),
  ].join("\n");

  const chineseChartText = formatChartDataChinese(opts.skillId, opts.contextJson);

  const refSections = [
    classicsBlock ? `【命中的古典书籍原典与解析】\n${classicsBlock}` : "",
    skillQuotesBlock ? `【命中的本地知识库原话】\n${skillQuotesBlock}` : "",
  ]
    .filter(Boolean)
    .join("\n\n---\n");

  const systemPrompt = `${discipline}${refSections ? `\n\n---\n${refSections}` : ""}`;
  const userPrompt = [
    `【测算模块】${opts.skillName}`,
    `【所问事项】${opts.question || "请做全面客观解读"}`,
    "",
    chineseChartText,
    "",
    "请严格依据以上中文盘面与所附典籍/知识库原话输出深度解读，关键断语后附带 `[古籍: ...]` 或 `[知识库: ...]` 出处标签。",
  ].join("\n");

  const fullStandalonePrompt = [
    `你是一位严谨、客观、功底扎实的中文命理与术数分析专家。以下是我用本地确定性排盘工具算出的【${opts.skillName}】完整数据与典籍依据，请直接用纯中文为我深度解读：`,
    "",
    discipline,
    "",
    "---",
    userPrompt,
    refSections ? `\n---\n${refSections}` : "",
  ].join("\n");

  return {
    systemPrompt,
    userPrompt,
    fullStandalonePrompt,
    classics,
    matchedEntries: skillQuotes,
  };
}
