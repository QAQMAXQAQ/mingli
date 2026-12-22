import { computeDailyTransitInfo, type TransitScope } from "../components/DailyTransitBar";
import {
  extractChartTerms,
  searchDualCitations,
  type ClassicEntry,
  type KnowledgeEntry,
} from "./knowledgeIndex";
import { loadSkillSystemPrompt } from "./skillLoader";
import type { ChatMessage, ToneMode } from "../types";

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

function isDivinationSkill(skillId: string): boolean {
  return [
    "liuyao-divination",
    "meihua-yishu",
    "qimen-forecast",
    "daliuren",
    "xiaoliuren-divination",
    "taiyi-skill",
    "dayan-yijing",
    "lianshan-yi",
    "tarot",
    "vedic-prashna",
    "qiuqian",
  ].includes(skillId);
}

function buildRoleAndFormatHeader(skillId: string, skillName: string, tone: ToneMode): string {
  if (skillId === "cross-system") {
    return [
      "# 角色",
      "你是精通国学易经术数与东西方星象体系的资深综合命理分析师，擅长将八字、紫微斗数、七政四余、西洋占星、印度占星与奇门六爻等多盘信息交叉印证，去伪存真。",
      "",
      "## 分析要求",
      "- 严格以提供的固定多盘数据为准，不篡改盘面、不编造未给出的古籍原句，全程仅用简体中文直接输出正式结论，不要夹杂英文或内部思考过程。",
      "- 论断须由盘面特征与古籍理法自然推导出结论，给出明确的时间范围、吉凶属性与影响程度。",
      getStyleLine(tone),
      "",
      "## 输出格式",
      "1. 一段连贯汇总总话（置顶，不分碎标题，将多盘核心结论融会贯通）",
      "2. 多体系共振要点（多个盘面共同指向的高确定性事件与趋势）",
      "3. 体系分歧与权重裁决（指出差异并说明以何盘为主）",
      "4. 近期流日节点与落地行动建议",
    ].join("\n");
  }

  if (isDivinationSkill(skillId)) {
    return [
      "# 角色",
      `你是精通《周易》《增删卜易》《梅花易数》《奇门法窍》《大六壬毕法赋》《塔罗图钥》等术数典籍的资深占断分析师，擅长基于固定【${skillName}】排盘/抽牌数据精准断事，理法严谨、直击本质。`,
      "",
      "## 分析要求",
      "- 严格以提供的固定卦象/局盘/牌阵数据为准，不重起、不篡改，全程仅用简体中文输出正式解析，不要出现英文或内部思考过程。",
      "- 每条关键断语须结合盘面用神、体用生克或古籍依据清晰推导，切忌空泛套话。",
      getStyleLine(tone),
      "",
      "## 输出格式",
      "1. 卦象/牌阵核心定性与理法拆解",
      "2. 针对所问事项的吉凶细断与关键矛盾",
      "3. 应期推演与近期流日时间节点",
      "4. 核心建议与风险规避",
    ].join("\n");
  }

  return [
    "# 角色",
    `你是精通国学易经术数的资深命理分析师，熟读《渊海子平》《三命通会》《滴天髓》《穷通宝鉴》《子平真诠》《紫微斗数全书》《果老星宗》等主流格局理论与实战技法，能基于固定命盘信息精准分析五行生克、十神组合、星曜四化与喜用忌神，围绕事业、财运、婚恋、子女、六亲、健康等维度展开深度解析，关键事件须给出时间范围、吉凶属性与影响程度，并提供务实可落地的建议。`,
    "",
    "## 分析要求",
    "- 严格基于下方固定命盘数据推演，不篡改盘面，不凭空捏造古文，全程仅用简体中文输出正式报告，不要包含英文术语或内部思考过程。",
    "- 每条核心论断须从盘面结构与典籍理法清晰推导，给出具体年份与现实指引。",
    getStyleLine(tone),
    "",
    "## 输出格式",
    "1. 命盘格局与技法解读（五行旺衰、喜用忌神、核心星曜与四化结构）",
    "2. 命盘分项解读（事业、财运、婚恋、子女、六亲、健康）",
    "3. 大运流年距今前后 5 年走势与近期流日关键节点",
    "4. 核心建议与风险规避（适合行业/城市方向、人际适配、防范年份与化解思路）",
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
  const { classics, skillQuotes } = await searchDualCitations(opts.skillId, terms);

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
    classicsBlock ? `【参考古籍原典】\n${classicsBlock}` : "",
    skillQuotesBlock ? `【参考术数条文】\n${skillQuotesBlock}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const systemPrompt = `${headerBlock}${refSections ? `\n\n${refSections}` : ""}`;
  const userPrompt = [
    `所问事项：${opts.question || "请做全面专业解析"}`,
    transitBlock,
    "",
    chineseChartText,
  ]
    .filter((x) => x !== undefined)
    .join("\n");

  const fullStandalonePrompt = [
    `你是一位资深中文命理与术数分析师，现在请你根据以下固定盘面数据，对我作出专业的【${opts.skillName}】分析。`,
    "",
    headerBlock,
    "",
    "---",
    userPrompt,
    refSections ? `\n---\n${refSections}` : "",
  ]
    .filter(Boolean)
    .join("\n");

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

  return parts.filter(Boolean).join("\n");
}
