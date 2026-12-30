import type {
  GuidedPilotFocus,
  PilotActualBasisField,
  PilotQuestionIntent,
} from "../types";
import {
  buildGlossaryTerms,
  extractValidSizhu,
  hasConflictingSystemTag,
  INTENT_LABELS,
  isPlainObject,
  makeFocus,
  nonEmptyString,
  parseStrictIntInRange,
  parseStrictIsoDateString,
  VALID_24_MOUNTAINS,
  VALID_27_MANSIONS_SHORT,
} from "../shared";

const VALID_LINGQI_GRADES = new Set(["上上", "上吉", "中吉", "中平", "中下", "下凶"]);

function extractLeading24Mountain(raw: string): string {
  if (!raw) return "";
  const first = raw.charAt(0);
  return VALID_24_MOUNTAINS.has(first) ? first : "";
}

export function extractXuankongFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["xuankong-feixing", "玄空飞星"])) return [];

  const rawPeriod = nonEmptyString(ctx.period);
  const periodMatch = /^[1-9]运$/.test(rawPeriod) ? rawPeriod : "";
  const sittingRaw = nonEmptyString(ctx.sitting_mountain);
  const facingRaw = nonEmptyString(ctx.facing_mountain);
  const sittingM = extractLeading24Mountain(sittingRaw);
  const facingM = extractLeading24Mountain(facingRaw);
  const pattern = nonEmptyString(ctx.pattern);
  const year = parseStrictIntInRange(ctx.year, 1864, 2100);
  const annualCenter = nonEmptyString(ctx.annual_center);

  const rawPalaces = Array.isArray(ctx.palaces) ? (ctx.palaces as unknown[]) : [];
  interface ValidXkPalace {
    origIdx: number;
    palaceNum: number;
    palace: string;
    direction: string;
    mountainStar: number;
    facingStar: number;
    baseStar: number;
    annualStar: number | null;
    annualName: string;
    isSitting: boolean;
    isFacing: boolean;
  }
  const validPalaces: ValidXkPalace[] = [];
  for (let origIdx = 0; origIdx < rawPalaces.length; origIdx++) {
    const p = rawPalaces[origIdx];
    if (!isPlainObject(p)) continue;
    const palaceNum = parseStrictIntInRange(p.palace_num, 1, 9);
    const palace = nonEmptyString(p.palace);
    const mStar = parseStrictIntInRange(p.mountain_star, 1, 9);
    const fStar = parseStrictIntInRange(p.facing_star, 1, 9);
    const bStar = parseStrictIntInRange(p.base_star, 1, 9);
    if (palaceNum === null || !palace || mStar === null || fStar === null || bStar === null) continue;
    const aStar = parseStrictIntInRange(p.annual_star, 1, 9);
    validPalaces.push({
      origIdx,
      palaceNum,
      palace,
      direction: nonEmptyString(p.direction),
      mountainStar: mStar,
      facingStar: fStar,
      baseStar: bStar,
      annualStar: aStar,
      annualName: nonEmptyString(p.annual_name),
      isSitting: p.is_sitting === true,
      isFacing: p.is_facing === true,
    });
  }

  if (!periodMatch && !sittingM && !facingM && !pattern && validPalaces.length === 0) return [];
  const out: GuidedPilotFocus[] = [];

  if (periodMatch || sittingM || facingM || pattern) {
    const basis: PilotActualBasisField[] = [];
    if (periodMatch) basis.push({ fieldPath: "period", label: "建筑元运", value: periodMatch });
    if (sittingM) basis.push({ fieldPath: "sitting_mountain", label: "坐山", value: sittingRaw });
    if (facingM) basis.push({ fieldPath: "facing_mountain", label: "向首", value: facingRaw });
    if (pattern) basis.push({ fieldPath: "pattern", label: "飞星格局", value: pattern });

    const relMap: Partial<Record<PilotQuestionIntent, string>> = {
      wealth: "你关注财运与经营空间，重点看向星当旺方位与向首是否开阔通气。",
      health: "你关注居家健康安稳，重点看山星旺位与避开流年五黄、二黑动土。",
      career: "你关注办公/事业环境，宜对照向星与文昌位安排书桌与动线。",
    };

    out.push(
      makeFocus({
        id: `xk_pattern_${periodMatch || "p"}_${sittingM || "s"}_${facingM || "f"}`,
        skillId: "xuankong-feixing",
        category: "宅运格局",
        label: [periodMatch, sittingM && facingM ? `坐${sittingM}向${facingM}` : "", pattern ? pattern.split("（")[0] : ""]
          .filter(Boolean)
          .join(" · "),
        vernacularTitle: "房屋元运坐向与整体飞星格局",
        vernacularSummary: `本宅实录${periodMatch ? `「${periodMatch}」` : ""}${sittingM && facingM ? `坐${sittingM}向${facingM}` : ""}${pattern ? `，定性为「${pattern}」` : ""}。玄空风水以实测坐向与落成元运为纲，专注空间环境气场分析。`,
        priority: 106,
        questionIntent: intent,
        questionRelevanceNote: relMap[intent],
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["三元九运", "飞星格局"]),
        searchTerms: [pattern.split("（")[0], periodMatch, "风水", "生气"].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《葬书》公版原文与玄空飞星整理规则（原文与整理释义已分层）。",
      })
    );
  }

  // 流年五黄/九紫关键方位（仅在真实存在流年飞星字段时提取）
  const wuHuang = validPalaces.find((p) => p.annualStar === 5);
  const jiuZi = validPalaces.find((p) => p.annualStar === 9);
  if (wuHuang || jiuZi || annualCenter) {
    const basis: PilotActualBasisField[] = [];
    if (year !== null) basis.push({ fieldPath: "year", label: "流年年份", value: `${year}年` });
    if (annualCenter) basis.push({ fieldPath: "annual_center", label: "流年中宫", value: annualCenter });
    if (jiuZi) {
      basis.push({
        fieldPath: `palaces[${jiuZi.origIdx}]`,
        label: "九紫当旺位",
        value: `${jiuZi.palace}${jiuZi.direction ? `（${jiuZi.direction}）` : ""}`,
      });
    }
    if (wuHuang) {
      basis.push({
        fieldPath: `palaces[${wuHuang.origIdx}]`,
        label: "五黄避动位",
        value: `${wuHuang.palace}${wuHuang.direction ? `（${wuHuang.direction}）` : ""}`,
      });
    }
    out.push(
      makeFocus({
        id: `xk_annual_${year ?? "yr"}_${jiuZi?.palaceNum ?? 0}_${wuHuang?.palaceNum ?? 0}`,
        skillId: "xuankong-feixing",
        category: "流年飞星",
        label: [
          year !== null ? `${year}年` : "",
          jiuZi ? `九紫在${jiuZi.direction || jiuZi.palace}` : "",
          wuHuang ? `五黄在${wuHuang.direction || wuHuang.palace}` : "",
        ]
          .filter(Boolean)
          .join(" · "),
        vernacularTitle: "当年重点喜用方位与宜静避动方位",
        vernacularSummary: `${year !== null ? `${year} 年` : "当年"}${annualCenter ? `（${annualCenter}）` : ""}${jiuZi ? `九紫当旺落在「${jiuZi.palace}${jiuZi.direction ? `·${jiuZi.direction}` : ""}」` : ""}${wuHuang ? `，五黄落在「${wuHuang.palace}${wuHuang.direction ? `·${wuHuang.direction}` : ""}」（宜静不宜装修动土）` : ""}。`,
        priority: intent === "health" ? 108 : 95,
        questionIntent: intent,
        questionRelevanceNote: intent === "health" ? "你关注健康安稳，已置顶当年五黄避动方位提示。" : undefined,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["流年飞星", "三元九运"]),
        searchTerms: ["五黄", "九紫", "飞星", "风水"],
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《葬书》公版原文与玄空飞星整理释义。",
      })
    );
  }

  return out;
}

export function extractLingqijingFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["lingqijing", "灵棋经"])) return [];

  const hexName = nonEmptyString(ctx.hex_name);
  const hexIndex = parseStrictIntInRange(ctx.hex_index, 1, 125);
  const rawGrade = nonEmptyString(ctx.grade);
  const grade = VALID_LINGQI_GRADES.has(rawGrade) ? rawGrade : "";
  const code = nonEmptyString(ctx.code);
  const verse = nonEmptyString(ctx.verse);
  const meaning = nonEmptyString(ctx.meaning);

  const rawTiers = Array.isArray(ctx.tiers) ? (ctx.tiers as unknown[]) : [];
  const validTiers = rawTiers
    .map((t, origIdx) => {
      if (!isPlainObject(t)) return null;
      const label = nonEmptyString(t.label);
      const count = parseStrictIntInRange(t.count, 0, 4); // 保留合法 0 枚（如纯阴潜藏卦 0上0中0下）
      if (!label || count === null) return null;
      return { origIdx, label, count };
    })
    .filter((x): x is { origIdx: number; label: string; count: number } => x !== null);

  if (!hexName && validTiers.length === 0) return [];
  const out: GuidedPilotFocus[] = [];

  if (hexName) {
    const basis: PilotActualBasisField[] = [{ fieldPath: "hex_name", label: "灵棋卦名", value: hexName }];
    if (hexIndex !== null) basis.push({ fieldPath: "hex_index", label: "125象序号", value: `第${hexIndex}象` });
    if (grade) basis.push({ fieldPath: "grade", label: "吉凶等级", value: grade });
    if (code) basis.push({ fieldPath: "code", label: "棋子组合", value: code });

    const relMap: Partial<Record<PilotQuestionIntent, string>> = {
      career: "你问工作/抉择，可结合签诗意象辨明当前宜主动推进还是静守蓄力。",
      wealth: "你问求财/资源，下棋地利与整体吉凶可作现实承接度参考。",
      relationship: "你问人际/感情，中棋代表人和与沟通桥梁。",
    };

    out.push(
      makeFocus({
        id: `lq_hex_${hexIndex ?? hexName}`,
        skillId: "lingqijing",
        category: "灵棋主象",
        label: `${hexName}${grade ? `（${grade}）` : ""}`,
        vernacularTitle: `灵棋经占得「${hexName}」`,
        vernacularSummary: `本次投棋得${hexIndex !== null ? `第 ${hexIndex} 象` : ""}「${hexName}」${grade ? `（${grade}）` : ""}${verse ? `，签诗：「${verse}」` : ""}${meaning ? `。白话要点：${meaning}` : "。"}`,
        priority: 106,
        questionIntent: intent,
        questionRelevanceNote: relMap[intent],
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["灵棋三才"]),
        searchTerms: [hexName.replace(/卦$/, ""), hexName, "灵棋经"].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地公版《灵棋经》全本原文与注疏，整理释义与原典分层展示。",
      })
    );
  }

  if (validTiers.length > 0) {
    out.push(
      makeFocus({
        id: `lq_tiers_${validTiers.map((t) => `${t.origIdx}_${t.count}`).join("_")}`,
        skillId: "lingqijing",
        category: "三才分布",
        label: validTiers.map((t) => `${t.label.slice(0, 2)}${t.count}枚`).join(" · "),
        vernacularTitle: "天时、人和、地利三层落子力量",
        vernacularSummary: `三才现字数分别为「${validTiers.map((t) => `${t.label}=${t.count}`).join("，")}」，现字数多代表该层助力偏强，0 枚则提示该层暂缺条件、须补足或等待时机。`,
        priority: 92,
        questionIntent: intent,
        actualBasis: validTiers.map((t) => ({
          fieldPath: `tiers[${t.origIdx}].count`,
          label: t.label,
          value: `${t.count} 枚`,
        })),
        glossaryTerms: buildGlossaryTerms(["灵棋三才"]),
        searchTerms: [hexName.replace(/卦$/, ""), "灵棋"].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地公版《灵棋经》全本原文。",
      })
    );
  }

  return out;
}

export function extractHeluoFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["heluo-lishu", "河洛理数"])) return [];

  const preHex = isPlainObject(ctx.pre_hex) ? ctx.pre_hex : null;
  const preName = preHex ? nonEmptyString(preHex.name) : "";
  const preYears = preHex ? parseStrictIntInRange(preHex.total_years, 1, 90) : null;
  const postHex = isPlainObject(ctx.post_hex) ? ctx.post_hex : null;
  const postName = postHex ? nonEmptyString(postHex.name) : "";
  const yuanTang = nonEmptyString(ctx.yuan_tang_yao);
  const tianSum = parseStrictIntInRange(ctx.tian_sum, 1, 200);
  const diSum = parseStrictIntInRange(ctx.di_sum, 1, 200);
  const annHex = isPlainObject(ctx.annual_hex) ? ctx.annual_hex : null;
  const annName = annHex ? nonEmptyString(annHex.name) : "";
  const annYao = annHex ? nonEmptyString(annHex.active_yao) : "";
  const targetYear = parseStrictIntInRange(ctx.target_year, 1800, 2200);
  const activeStage = nonEmptyString(ctx.active_stage);
  const sizhu = extractValidSizhu(ctx.sizhu);

  if (!preName && !postName && !annName) return [];
  const out: GuidedPilotFocus[] = [];

  if (preName || postName) {
    const basis: PilotActualBasisField[] = [];
    if (preName) basis.push({ fieldPath: "pre_hex.name", label: "先天命卦", value: `${preName}${preYears !== null ? `（管运${preYears}岁）` : ""}` });
    if (yuanTang) basis.push({ fieldPath: "yuan_tang_yao", label: "元堂动爻", value: yuanTang });
    if (postName) basis.push({ fieldPath: "post_hex.name", label: "后天命卦", value: postName });
    if (tianSum !== null && diSum !== null) {
      basis.push({ fieldPath: "tian_sum", label: "河洛天地数", value: `天数${tianSum} / 地数${diSum}` });
    }
    if (sizhu) basis.push({ fieldPath: "sizhu", label: "生辰四柱", value: sizhu });

    out.push(
      makeFocus({
        id: `heluo_pre_post_${preName || "x"}_${postName || "y"}`,
        skillId: "heluo-lishu",
        category: "前后天命卦",
        label: [preName ? `先天${preName}` : "", postName ? `后天${postName}` : ""].filter(Boolean).join(" → "),
        vernacularTitle: "生辰化卦的前后半程人生底色",
        vernacularSummary: `${preName ? `先天命卦为「${preName}」` : ""}${yuanTang ? `，以「${yuanTang}」为切换枢纽` : ""}${postName ? `，变易成后天命卦「${postName}」` : ""}。本模块聚焦前后天命卦与当年流年卦象。`,
        priority: 102,
        questionIntent: intent,
        questionRelevanceNote:
          intent === "career" || intent === "wealth"
            ? `你当前聚焦「${INTENT_LABELS[intent]}」，宜先看当前所处前后天阶段与卦辞取象。`
            : undefined,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["先天命卦", "元堂动爻", "后天命卦"]),
        searchTerms: [preName.replace(/卦$/, ""), postName.replace(/卦$/, "")].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "《河洛理数》公版全本已诚实标缺（绝不以《皇极经世书》冒充）；本地仅对照公版《周易》卦爻原典与项目整理释义。",
      })
    );
  }

  if (annName) {
    const basis: PilotActualBasisField[] = [{ fieldPath: "annual_hex.name", label: "流年卦", value: annName }];
    if (targetYear !== null) basis.push({ fieldPath: "target_year", label: "目标年份", value: `${targetYear}年` });
    if (annYao) basis.push({ fieldPath: "annual_hex.active_yao", label: "流年值爻", value: annYao });
    if (activeStage) basis.push({ fieldPath: "active_stage", label: "当前大运期", value: activeStage });

    out.push(
      makeFocus({
        id: `heluo_annual_${targetYear ?? "yr"}_${annName}`,
        skillId: "heluo-lishu",
        category: "当年流年卦",
        label: `${targetYear !== null ? `${targetYear}年 ` : ""}${annName}${annYao ? `（${annYao}）` : ""}`,
        vernacularTitle: "所选年份的流年值卦主题",
        vernacularSummary: `${targetYear !== null ? `${targetYear} 年` : "当年"}${activeStage ? `行「${activeStage}」` : ""}，流年值卦为「${annName}」${annYao ? `（值${annYao}）` : ""}，可对照《周易》对应卦爻辞把握当年进退节奏。`,
        priority: intent === "timing_event" ? 108 : 94,
        questionIntent: intent,
        questionRelevanceNote: intent === "timing_event" ? "你关注近期年度节奏，已置顶当年实算流年卦。" : undefined,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["先天命卦", "后天命卦"]),
        searchTerms: [annName.replace(/卦$/, ""), annName].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "仅对照公版《周易》对应卦爻原文，不虚构《河洛理数》全本出处。",
      })
    );
  }

  return out;
}

export function extractXiuyaoHehunFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["xiuyao-hehun", "宿曜合婚", "二十八宿"])) return [];

  const personA = isPlainObject(ctx.person_a) ? ctx.person_a : null;
  const personB = isPlainObject(ctx.person_b) ? ctx.person_b : null;
  const parseMansion = (p: Record<string, unknown> | null) => {
    if (!p) return null;
    const raw = nonEmptyString(p.mansion);
    const short = raw.replace(/宿$/, "");
    if (!VALID_27_MANSIONS_SHORT.has(short)) return null;
    return {
      name: nonEmptyString(p.name),
      mansion: `${short}宿`,
      short,
      lunarDate: nonEmptyString(p.lunar_date),
      group: nonEmptyString(p.group),
      trait: nonEmptyString(p.trait),
    };
  };
  const a = parseMansion(personA);
  const b = parseMansion(personB);

  const relObj = isPlainObject(ctx.relation) ? ctx.relation : null;
  const relType = relObj ? nonEmptyString(relObj.type) : "";
  const relDist = relObj ? nonEmptyString(relObj.distance) : "";
  const relScore = relObj ? parseStrictIntInRange(relObj.score, 0, 100) : null; // 保留合法 0
  const relSummary = relObj ? nonEmptyString(relObj.summary) : "";

  if (!relType && !a && !b) return [];
  const out: GuidedPilotFocus[] = [];

  if (relType) {
    const basis: PilotActualBasisField[] = [{ fieldPath: "relation.type", label: "宿曜关系", value: relType }];
    if (relDist) basis.push({ fieldPath: "relation.distance", label: "距离层级", value: relDist });
    if (relScore !== null) basis.push({ fieldPath: "relation.score", label: "契合指数", value: `${relScore}/100` });
    const shortRel = relType.split("（")[0];
    out.push(
      makeFocus({
        id: `xiuyao_rel_${shortRel}_${relDist || "d"}`,
        skillId: "xiuyao-hehun",
        category: "双人宿曜关系",
        label: `${shortRel}${relDist ? ` · ${relDist}` : ""}`,
        vernacularTitle: `双方互动主轴：${shortRel}`,
        vernacularSummary: `双方按农历本命宿对照为「${relType}」${relDist ? `（${relDist}）` : ""}${relScore !== null ? `，契合参考分 ${relScore}` : ""}。${relSummary || "宿曜合婚专看双方相处张力与磨合重点。"}`,
        priority: 108,
        questionIntent: intent,
        questionRelevanceNote:
          intent === "relationship" || intent === "career"
            ? `你当前聚焦「${INTENT_LABELS[intent]}」，已置顶双方真实宿曜关系定位与磨合重心。`
            : undefined,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["宿曜六关系", "本命宿"]),
        searchTerms: [shortRel.replace(/关系$/, ""), "宿曜", a?.mansion || "", b?.mansion || ""].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地公版《宿曜经》原文与六大关系整理释义（已分层），专论双人宿曜互动。",
      })
    );
  }

  if (a || b) {
    const basis: PilotActualBasisField[] = [];
    if (a) {
      basis.push({
        fieldPath: "person_a.mansion",
        label: a.name ? `甲方（${a.name}）` : "甲方本命宿",
        value: `${a.mansion}${a.lunarDate ? `（农历${a.lunarDate}）` : ""}`,
      });
    }
    if (b) {
      basis.push({
        fieldPath: "person_b.mansion",
        label: b.name ? `乙方（${b.name}）` : "乙方本命宿",
        value: `${b.mansion}${b.lunarDate ? `（农历${b.lunarDate}）` : ""}`,
      });
    }
    out.push(
      makeFocus({
        id: `xiuyao_pair_${a?.short || "na"}_${b?.short || "nb"}`,
        skillId: "xiuyao-hehun",
        category: "双方本命宿",
        label: [a ? a.mansion : "", b ? b.mansion : ""].filter(Boolean).join(" × "),
        vernacularTitle: "双方各自本命宿性格底色对照",
        vernacularSummary: `${a ? `甲方落「${a.mansion}」${a.trait ? `（${a.trait}）` : ""}` : ""}${a && b ? "；" : ""}${b ? `乙方落「${b.mansion}」${b.trait ? `（${b.trait}）` : ""}` : ""}。`,
        priority: 96,
        questionIntent: intent,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["本命宿", "宿曜六关系"]),
        searchTerms: [a?.mansion || "", b?.mansion || "", "二十七宿"].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地公版《宿曜经》原文。",
      })
    );
  }

  return out;
}

export function extractZeriFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["zeri-huangli", "传统择日", "黄历"])) return [];

  const eventType = nonEmptyString(ctx.event_type);
  const dateRange = nonEmptyString(ctx.date_range);
  const rawTop = Array.isArray(ctx.top_days) ? (ctx.top_days as unknown[]) : [];
  interface ValidDay {
    origIdx: number;
    date: string;
    weekday: string;
    lunar: string;
    zhixing: string;
    tianshen: string;
    tianshenType: string;
    xiu: string;
    chongSha: string;
    score: number | null;
    grade: string;
  }
  const validDays: ValidDay[] = [];
  for (let origIdx = 0; origIdx < rawTop.length; origIdx++) {
    const d = rawTop[origIdx];
    if (!isPlainObject(d)) continue;
    const date = parseStrictIsoDateString(d.date);
    if (!date) continue;
    const zhixing = nonEmptyString(d.zhixing);
    const tianshen = nonEmptyString(d.tianshen);
    const tianshenType = nonEmptyString(d.tianshen_type);
    const xiu = nonEmptyString(d.xiu);
    const chongSha = nonEmptyString(d.chong_sha);
    const score = parseStrictIntInRange(d.score, 0, 100);
    const grade = nonEmptyString(d.grade);
    validDays.push({
      origIdx,
      date,
      weekday: nonEmptyString(d.weekday),
      lunar: nonEmptyString(d.lunar),
      zhixing,
      tianshen,
      tianshenType,
      xiu,
      chongSha,
      score,
      grade,
    });
  }

  if (!eventType && validDays.length === 0) return [];
  const out: GuidedPilotFocus[] = [];

  for (let i = 0; i < Math.min(3, validDays.length); i++) {
    const d = validDays[i];
    const basis: PilotActualBasisField[] = [
      { fieldPath: `top_days[${d.origIdx}].date`, label: "候选吉日", value: `${d.date}${d.weekday ? ` (${d.weekday})` : ""}` },
    ];
    if (d.zhixing) basis.push({ fieldPath: `top_days[${d.origIdx}].zhixing`, label: "建除十二神", value: d.zhixing });
    if (d.tianshen) {
      basis.push({
        fieldPath: `top_days[${d.origIdx}].tianshen`,
        label: "值日黄黑道",
        value: `${d.tianshen}${d.tianshenType ? `(${d.tianshenType})` : ""}`,
      });
    }
    if (d.chongSha) basis.push({ fieldPath: `top_days[${d.origIdx}].chong_sha`, label: "冲煞提醒", value: d.chongSha });
    if (d.score !== null) basis.push({ fieldPath: `top_days[${d.origIdx}].score`, label: "通书评分", value: `${d.score}${d.grade ? ` (${d.grade})` : ""}` });

    out.push(
      makeFocus({
        id: `zeri_day_${d.origIdx}_${d.date}`,
        skillId: "zeri-huangli",
        category: i === 0 ? "首选吉日" : `备选吉日 #${i + 1}`,
        label: `${d.date}${d.grade ? ` · ${d.grade}` : ""}${d.zhixing ? ` · ${d.zhixing}` : ""}`,
        vernacularTitle: `${eventType ? `【${eventType}】` : ""}备选日期：${d.date}`,
        vernacularSummary: `${d.date}${d.lunar ? `（农历${d.lunar}）` : ""}${d.zhixing ? `值「${d.zhixing}」` : ""}${d.tianshen ? `、${d.tianshen}${d.tianshenType ? `(${d.tianshenType})` : ""}` : ""}${d.chongSha ? `，注意「${d.chongSha}」` : ""}。择日仅评估目标日期的宜忌冲煞，不把目标日当作出生时间。`,
        priority: 106 - i * 4,
        questionIntent: intent,
        questionRelevanceNote:
          i === 0
            ? intent !== "general"
              ? `围绕你所问「${INTENT_LABELS[intent]}」${eventType ? `与【${eventType}】事项` : ""}${dateRange ? `（${dateRange}）` : ""}，已置顶评分最高的候选吉日。`
              : eventType
              ? `已针对「${eventType}」${dateRange ? `（${dateRange}）` : ""}优先置顶评分最高的候选吉日。`
              : undefined
            : undefined,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["建除十二神", "黄黑道值神", "冲煞"]),
        searchTerms: [eventType, d.zhixing.replace(/日$/, ""), d.tianshen, "择日"].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《协纪辨方书》（公版原文·卷目齐全缺卷20–31逐日排表，已标缺）与《玉匣记》全本原文。",
      })
    );
  }

  if (validDays.length === 0 && eventType && dateRange) {
    out.push(
      makeFocus({
        id: `zeri_scope_${eventType}`,
        skillId: "zeri-huangli",
        category: "择日范围",
        label: `${eventType} · ${dateRange}`,
        vernacularTitle: `所选事项与扫描区间`,
        vernacularSummary: `当前择日事项为「${eventType}」，区间「${dateRange}」，暂无候选日期明细，请核对起止区间后重新扫描。`,
        priority: 92,
        questionIntent: intent,
        actualBasis: [
          { fieldPath: "event_type", label: "择吉事项", value: eventType },
          { fieldPath: "date_range", label: "扫描区间", value: dateRange },
        ],
        glossaryTerms: buildGlossaryTerms(["建除十二神", "冲煞"]),
        searchTerms: [eventType, "择日"],
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《协纪辨方书》（卷目齐·缺排表）与《玉匣记》原文。",
      })
    );
  }

  return out;
}
