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
  parseValidLiuyaoMoving,
  VALID_28_MANSIONS_FULL,
  VALID_TRIGRAMS,
} from "../shared";

const VALID_HEPI = new Set(["阖", "辟", "往", "来"]);
const VALID_YAPAI_TIERS = new Set(["上副", "中副", "下副"]);

export function extractXiaochengtuFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["xiaochengtu", "周易小成图", "小成图"])) return [];

  const rawPalaces = Array.isArray(ctx.palaces) ? (ctx.palaces as unknown[]) : [];
  interface ValidXctPalace {
    origIdx: number;
    luoshu: number;
    palaceName: string;
    role: string;
    heaven: string;
    earth: string;
    hepi: string;
    wxRel: string;
    moving: boolean;
  }
  const validPalaces: ValidXctPalace[] = [];
  for (let origIdx = 0; origIdx < rawPalaces.length; origIdx++) {
    const p = rawPalaces[origIdx];
    if (!isPlainObject(p)) continue;
    const luoshu = parseStrictIntInRange(p.luoshu, 1, 9);
    const palaceName = nonEmptyString(p.palace_name);
    const heaven = nonEmptyString(p.heaven_trigram);
    const hepi = nonEmptyString(p.hepi);
    if (luoshu === null || !palaceName || !VALID_TRIGRAMS.has(heaven) || !VALID_HEPI.has(hepi)) continue;
    validPalaces.push({
      origIdx,
      luoshu,
      palaceName,
      role: nonEmptyString(p.role),
      heaven,
      earth: nonEmptyString(p.earth_trigram),
      hepi,
      wxRel: nonEmptyString(p.wx_relation),
      moving: p.is_moving_focus === true,
    });
  }

  const benGuaObj = isPlainObject(ctx.ben_gua) ? ctx.ben_gua : null;
  const benName = benGuaObj ? nonEmptyString(benGuaObj.name) : nonEmptyString(ctx.ben_gua);
  const bianGuaObj = isPlainObject(ctx.bian_gua) ? ctx.bian_gua : null;
  const bianName = bianGuaObj ? nonEmptyString(bianGuaObj.name) : nonEmptyString(ctx.bian_gua);
  const hasMovingArr = Array.isArray(ctx.moving_lines);
  const rawMoving = hasMovingArr ? (ctx.moving_lines as unknown[]) : [];
  const validMoving = rawMoving
    .map((m) => parseValidLiuyaoMoving(m))
    .filter((x): x is { num: number | null; label: string } => x !== null);
  const explicitStatic = hasMovingArr && rawMoving.length === 0;

  if (validPalaces.length === 0 && !benName) return [];
  const out: GuidedPilotFocus[] = [];

  // 1. 中宫合枢（洛书5）
  const center = validPalaces.find((p) => p.luoshu === 5);
  if (center) {
    out.push(
      makeFocus({
        id: `xct_center_${center.origIdx}_${center.heaven}_${center.hepi}`,
        skillId: "xiaochengtu",
        category: "中宫合枢",
        label: `中宫天盘${center.heaven} · 「${center.hepi}」象`,
        vernacularTitle: "小成图全盘太极枢纽与开合姿态",
        vernacularSummary: `中宫（洛书五）天盘实落「${center.heaven}」，呈「${center.hepi}」象${center.wxRel ? `（${center.wxRel}）` : ""}。中宫定全盘核心主旨：辟主开启发用，阖主收敛定型。`,
        priority: 105,
        questionIntent: intent,
        questionRelevanceNote:
          intent === "career" || intent === "timing_event"
            ? `你当前聚焦「${INTENT_LABELS[intent]}」，中宫开合态势直接提示推进还是先稳内部。`
            : undefined,
        actualBasis: [
          { fieldPath: `palaces[${center.origIdx}].heaven_trigram`, label: "中宫天盘卦", value: center.heaven },
          { fieldPath: `palaces[${center.origIdx}].hepi`, label: "四象", value: center.hepi },
          ...(center.wxRel ? [{ fieldPath: `palaces[${center.origIdx}].wx_relation`, label: "五行关系", value: center.wxRel }] : []),
        ],
        glossaryTerms: buildGlossaryTerms(["洛书九宫", "阖辟往来"]),
        searchTerms: ["中宫", center.hepi, center.heaven, "小成图"],
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "仅引用公版《周易·说卦传》《系辞上》核验原句，霍氏九宫推演细则标注为项目整理规则（非古籍原典）。",
      })
    );
  }

  // 2. 四象（阖辟往来）统计（保留合法 0 统计）
  if (validPalaces.length > 0) {
    const counts = { 阖: 0, 辟: 0, 往: 0, 来: 0 };
    for (const p of validPalaces) {
      if (p.hepi in counts) counts[p.hepi as keyof typeof counts] += 1;
    }
    const preferredHepi: Partial<Record<PilotQuestionIntent, "阖" | "辟" | "往" | "来">> = {
      career: "辟",
      wealth: "来",
      relationship: "来",
      health: "阖",
      timing_event: "往",
    };
    const pref = preferredHepi[intent];
    const prefCount = pref ? counts[pref] : 0;
    const dominant = (Object.entries(counts) as Array<[keyof typeof counts, number]>).sort((a, b) => b[1] - a[1])[0];

    out.push(
      makeFocus({
        id: `xct_hepi_${counts.阖}_${counts.辟}_${counts.往}_${counts.来}`,
        skillId: "xiaochengtu",
        category: "阖辟往来",
        label: `阖${counts.阖} · 辟${counts.辟} · 往${counts.往} · 来${counts.来}`,
        vernacularTitle: `九宫四象分布（以「${dominant[0]}」象偏多）`,
        vernacularSummary: `实盘九宫统计为「阖 ${counts.阖} / 辟 ${counts.辟} / 往 ${counts.往} / 来 ${counts.来}」${pref && prefCount > 0 ? `，与你所问「${INTENT_LABELS[intent]}」关联度较高的「${pref}」象实占 ${prefCount} 宫` : ""}。`,
        priority: pref && prefCount > 0 ? 102 : 94,
        questionIntent: intent,
        questionRelevanceNote: pref && prefCount > 0 ? `你关注「${INTENT_LABELS[intent]}」，已突出本盘实有的「${pref}」象落宫计数。` : undefined,
        actualBasis: [
          { fieldPath: "hepi_counts", label: "四象计数", value: `阖${counts.阖} 辟${counts.辟} 往${counts.往} 来${counts.来}` },
        ],
        glossaryTerms: buildGlossaryTerms(["阖辟往来", "洛书九宫"]),
        searchTerms: ["阖", "辟", "往", "来", "小成图"],
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "原典仅引公版《周易·系辞上》，四象细则属项目整理规则。",
      })
    );
  }

  // 3. 本卦与动爻（缺失 moving_lines 时绝不伪造静卦）
  if (benName) {
    const hasMove = validMoving.length > 0;
    const mvDesc = validMoving.map((m) => m.label).join("、");
    out.push(
      makeFocus({
        id: `xct_gua_${benName}_${hasMove ? mvDesc : explicitStatic ? "static" : "ben"}`,
        skillId: "xiaochengtu",
        category: "本变卦象",
        label: `${benName}${hasMove ? `（${mvDesc}动）` : explicitStatic ? "（静卦）" : ""}`,
        vernacularTitle: "起盘本卦与动变焦点",
        vernacularSummary: `本盘起得「${benName}」${hasMove ? `，${mvDesc}发动${bianName ? `化「${bianName}」` : ""}` : explicitStatic ? "，六爻安静无动爻" : "（当前数据未含动变明细，仅按实录本卦展示）"}。`,
        priority: 90,
        questionIntent: intent,
        actualBasis: [
          { fieldPath: "ben_gua", label: "本卦", value: benName },
          ...(hasMove && bianName ? [{ fieldPath: "bian_gua", label: "变卦", value: bianName }] : []),
          ...(hasMove
            ? [{ fieldPath: "moving_lines", label: "动爻", value: mvDesc }]
            : explicitStatic
            ? [{ fieldPath: "moving_lines", label: "动爻", value: "无（静卦）" }]
            : []),
        ],
        glossaryTerms: buildGlossaryTerms(["本卦", ...(hasMove ? ["动爻"] : explicitStatic ? ["静卦"] : [])]),
        searchTerms: ["小成图", "九宫", ...(hasMove ? ["动爻"] : [])],
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照公版《周易》及项目整理九宫规则。",
      })
    );
  }

  return out;
}

export function extractYapaiFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["yapai-shenshu", "牙牌神数"])) return [];

  const formedCount = parseStrictIntInRange(ctx.formed_count, 0, 3); // 保留合法 0 副成局
  const totalDots = parseStrictIntInRange(ctx.total_dots, 0, 120);
  const wenCount = parseStrictIntInRange(ctx.wen_count, 0, 9);
  const wuCount = parseStrictIntInRange(ctx.wu_count, 0, 9);
  const overallGrade = nonEmptyString(ctx.overall_grade);

  const rawTriads = Array.isArray(ctx.triads) ? (ctx.triads as unknown[]) : [];
  interface ValidTriad {
    origIdx: number;
    tier: string;
    formed: boolean;
    pattern: string;
    totalDots: number | null;
    tileNames: string[];
  }
  const validTriads: ValidTriad[] = [];
  for (let origIdx = 0; origIdx < rawTriads.length; origIdx++) {
    const t = rawTriads[origIdx];
    if (!isPlainObject(t)) continue;
    const tier = nonEmptyString(t.tier);
    const pattern = nonEmptyString(t.pattern);
    if (!VALID_YAPAI_TIERS.has(tier) || !pattern || typeof t.formed !== "boolean") continue;
    const tDots = parseStrictIntInRange(t.total_dots, 0, 40);
    const tileNames = Array.isArray(t.tiles)
      ? t.tiles.map((x: unknown) => (isPlainObject(x) ? nonEmptyString(x.name) : "")).filter(Boolean)
      : [];
    validTriads.push({ origIdx, tier, formed: t.formed, pattern, totalDots: tDots, tileNames });
  }

  if (formedCount === null && validTriads.length === 0) return [];
  const out: GuidedPilotFocus[] = [];

  if (formedCount !== null || overallGrade) {
    const basis: PilotActualBasisField[] = [];
    if (formedCount !== null) basis.push({ fieldPath: "formed_count", label: "成副数量", value: `${formedCount}/3` });
    if (overallGrade) basis.push({ fieldPath: "overall_grade", label: "总格局", value: overallGrade });
    if (totalDots !== null) basis.push({ fieldPath: "total_dots", label: "九牌总点数", value: `${totalDots} 点` });
    if (wenCount !== null && wuCount !== null) {
      basis.push({ fieldPath: "wen_count", label: "文武牌比", value: `文牌 ${wenCount} / 武牌 ${wuCount}` });
    }

    const relMap: Partial<Record<PilotQuestionIntent, string>> = {
      career: "你问职场/抉择，成副数量直指条件齐备度，文武牌比可看偏文职协调还是务实攻坚。",
      wealth: "你问求财/投入，三副未成（0/3）宜先静观控风险，两副以上更利推进。",
      timing_event: "你问近期事件成败，上中下三副分别对应起因、过程与收尾落点。",
    };

    out.push(
      makeFocus({
        id: `yapai_grade_${formedCount ?? "x"}_${totalDots ?? "d"}`,
        skillId: "yapai-shenshu",
        category: "成副格局",
        label: `${formedCount !== null ? `成副 ${formedCount}/3` : ""}${overallGrade ? ` · ${overallGrade.split("（")[0]}` : ""}`.replace(/^ · /, ""),
        vernacularTitle: "32 扇天九骨牌三副成副总评",
        vernacularSummary: `实抽三副共成「${formedCount !== null ? `${formedCount}/3` : "见下方明细"}」${overallGrade ? `（${overallGrade}）` : ""}${totalDots !== null ? `，总点数 ${totalDots}` : ""}${wenCount !== null && wuCount !== null ? `（文牌 ${wenCount} / 武牌 ${wuCount}）` : ""}。本模块不伪造 125 签古诗，严格依据真实成副结构断事。`,
        priority: 106,
        questionIntent: intent,
        questionRelevanceNote: relMap[intent],
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["天九骨牌成副"]),
        searchTerms: ["牙牌神数", "成副", overallGrade.split("（")[0]].filter(Boolean),
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: "无开源公版《牙牌神数》125 签原诗，古籍层严格返回 0 条；本地仅提供 8 条项目整理规则（非古籍原典）。",
      })
    );
  }

  for (const t of validTriads.slice(0, 3)) {
    const basis: PilotActualBasisField[] = [
      { fieldPath: `triads[${t.origIdx}].pattern`, label: `${t.tier}牌型`, value: `${t.pattern}（${t.formed ? "成副" : "未成副"}）` },
    ];
    if (t.tileNames.length > 0) basis.push({ fieldPath: `triads[${t.origIdx}].tiles`, label: "实抽三牌", value: t.tileNames.join(" + ") });
    if (t.totalDots !== null) basis.push({ fieldPath: `triads[${t.origIdx}].total_dots`, label: "本副点数", value: `${t.totalDots} 点` });

    const tierMeaning = t.tier === "上副" ? "起因与开局" : t.tier === "中副" ? "中程推进" : "收尾结果";
    out.push(
      makeFocus({
        id: `yapai_triad_${t.origIdx}_${t.tier}_${t.pattern}`,
        skillId: "yapai-shenshu",
        category: `${t.tier}（${tierMeaning}）`,
        label: `${t.pattern}${t.totalDots !== null ? ` · ${t.totalDots}点` : ""}`,
        vernacularTitle: `${t.tier}（${tierMeaning}）：${t.formed ? "成副有依" : "散牌未成副"}`,
        vernacularSummary: `${t.tier}抽得${t.tileNames.length > 0 ? `「${t.tileNames.join(" + ")}」` : "三牌"}，判为「${t.pattern}」${t.totalDots !== null ? `（${t.totalDots} 点）` : ""}，用于观察事情在「${tierMeaning}」阶段的配合度。`,
        priority: t.formed ? 98 - t.origIdx * 2 : 86 - t.origIdx * 2,
        questionIntent: intent,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["天九骨牌成副"]),
        searchTerms: [t.pattern, t.tier, "成副"],
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: "项目整理规则（非古籍原典），严禁虚构 125 签原诗。",
      })
    );
  }

  return out;
}

export function extractHuangjiJingshiFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["huangji-jingshi", "皇极经世"])) return [];

  const targetYear = parseStrictIntInRange(ctx.target_year, -9999, 9999);
  const yearGua = nonEmptyString(ctx.year_gua);
  const shiGua = nonEmptyString(ctx.shi_gua);
  const xunGua = nonEmptyString(ctx.xun_gua);
  const huiObj = isPlainObject(ctx.hui) ? ctx.hui : null;
  const huiBranch = huiObj ? nonEmptyString(huiObj.branch) : "";
  const huiGua = huiObj ? nonEmptyString(huiObj.gua) : "";
  const epochMeta = isPlainObject(ctx.epoch_meta) ? ctx.epoch_meta : null;
  const rangeWarning = epochMeta ? nonEmptyString(epochMeta.range_warning) : "";

  if (targetYear === null && !yearGua && !shiGua) return [];
  const out: GuidedPilotFocus[] = [];

  if (yearGua) {
    const basis: PilotActualBasisField[] = [];
    if (targetYear !== null) basis.push({ fieldPath: "target_year", label: "推演年份", value: `${targetYear}年` });
    basis.push({ fieldPath: "year_gua", label: "值年卦", value: yearGua });
    if (xunGua) basis.push({ fieldPath: "xun_gua", label: "十年旬卦", value: xunGua });
    if (rangeWarning) basis.push({ fieldPath: "epoch_meta.range_warning", label: "历元范围提示", value: rangeWarning });

    out.push(
      makeFocus({
        id: `hjjs_year_${targetYear ?? "yr"}_${yearGua}`,
        skillId: "huangji-jingshi",
        category: "值年卦势",
        label: `${targetYear !== null ? `${targetYear}年 · ` : ""}${yearGua}`,
        vernacularTitle: "所选年份的宏观时代卦象",
        vernacularSummary: `${targetYear !== null ? `${targetYear} 年` : "该年"}按 1984 甲子入火风鼎基准推得值年卦「${yearGua}」${xunGua ? `（十年旬卦：${xunGua}）` : ""}。${rangeWarning ? `注意：${rangeWarning}` : "皇极经世专论宏观气候与时代节律，不替代个人微观本命盘。"}`,
        priority: 106,
        questionIntent: intent,
        questionRelevanceNote:
          intent === "career" || intent === "wealth"
            ? `你当前聚焦「${INTENT_LABELS[intent]}」，值年卦可用来对照外部宏观周期氛围。`
            : undefined,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["值年卦", "元会运世"]),
        searchTerms: [yearGua.replace(/卦$/, ""), "皇极经世", "元会运世"].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地四库全书本《皇极经世书》公版原典与 6 条项目整理规则（原文与整理规则已分层）。",
      })
    );
  }

  if (shiGua || huiGua) {
    const basis: PilotActualBasisField[] = [];
    if (huiBranch && huiGua) basis.push({ fieldPath: "hui", label: "所属元会", value: `${huiBranch}会（${huiGua}）` });
    if (shiGua) basis.push({ fieldPath: "shi_gua", label: "六十年大世卦", value: shiGua });
    out.push(
      makeFocus({
        id: `hjjs_macro_${huiBranch || "h"}_${shiGua || "s"}`,
        skillId: "huangji-jingshi",
        category: "元会大世",
        label: [huiBranch ? `${huiBranch}会` : "", shiGua ? `世卦${shiGua}` : ""].filter(Boolean).join(" · "),
        vernacularTitle: "六十年大世周期与所属元会坐标",
        vernacularSummary: `${huiBranch && huiGua ? `当前位于「${huiBranch}会·${huiGua}」` : ""}${shiGua ? `，六十年大世卦为「${shiGua}」` : ""}，用来看长期大背景与周期阶段。`,
        priority: 94,
        questionIntent: intent,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["元会运世", "值年卦"]),
        searchTerms: ["元会运世", shiGua.replace(/卦$/, ""), "观物"].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地四库全书本《皇极经世书》公版原文。",
      })
    );
  }

  return out;
}

export function extractHuangjiGuiceFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["huangji-guice", "皇极轨策", "轨策", "太玄"])) return [];

  const ceShu = parseStrictIntInRange(ctx.ce_shu, 144, 216);
  const guiShu = parseStrictIntInRange(ctx.gui_shu, 672, 768);
  const heavenSum = parseStrictIntInRange(ctx.heaven_sum, 1, 200);
  const earthSum = parseStrictIntInRange(ctx.earth_sum, 1, 200);
  const yangYao = parseStrictIntInRange(ctx.yang_yao, 0, 6); // 保留合法 0（坤为地）
  const yinYao = parseStrictIntInRange(ctx.yin_yao, 0, 6);   // 保留合法 0（乾为天）
  const upperObj = isPlainObject(ctx.upper_gua) ? ctx.upper_gua : null;
  const lowerObj = isPlainObject(ctx.lower_gua) ? ctx.lower_gua : null;
  const upperName = upperObj && VALID_TRIGRAMS.has(nonEmptyString(upperObj.name)) ? nonEmptyString(upperObj.name) : "";
  const lowerName = lowerObj && VALID_TRIGRAMS.has(nonEmptyString(lowerObj.name)) ? nonEmptyString(lowerObj.name) : "";
  const sizhu = extractValidSizhu(ctx.sizhu);

  if (ceShu === null && guiShu === null && !upperName && !lowerName) return [];
  const out: GuidedPilotFocus[] = [];

  if (ceShu !== null || guiShu !== null) {
    const basis: PilotActualBasisField[] = [];
    if (ceShu !== null) basis.push({ fieldPath: "ce_shu", label: "大衍策数", value: `${ceShu} 策` });
    if (guiShu !== null) basis.push({ fieldPath: "gui_shu", label: "轨数", value: `${guiShu} 轨` });
    if (yangYao !== null && yinYao !== null) {
      basis.push({ fieldPath: "yang_yao", label: "阴阳爻比", value: `阳爻 ${yangYao} / 阴爻 ${yinYao}` });
    }
    if (sizhu) basis.push({ fieldPath: "sizhu", label: "生辰四柱", value: sizhu });

    out.push(
      makeFocus({
        id: `hjgc_ce_${ceShu ?? "x"}_${guiShu ?? "y"}`,
        skillId: "huangji-guice",
        category: "大衍轨策",
        label: [ceShu !== null ? `${ceShu}策` : "", guiShu !== null ? `${guiShu}轨` : ""].filter(Boolean).join(" · "),
        vernacularTitle: "大衍策数与轨数刚柔格局",
        vernacularSummary: `依《系辞》大衍策数实算得${ceShu !== null ? `「${ceShu} 策」` : ""}${guiShu !== null ? `、「${guiShu} 轨」` : ""}${yangYao !== null && yinYao !== null ? `（阳爻 ${yangYao}、阴爻 ${yinYao}）` : ""}。数值偏高主刚健外拓，偏低主柔稳守成；明清《声音唱和图》古音反切全表本地已标缺，绝不虚构。`,
        priority: 104,
        questionIntent: intent,
        questionRelevanceNote:
          intent === "career" || intent === "wealth"
            ? `你当前聚焦「${INTENT_LABELS[intent]}」，策数阴阳配比可作处事刚柔风格参考。`
            : undefined,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["大衍策数", "太玄数"]),
        searchTerms: ["大衍", "策数", "轨数", "太玄数"],
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照公版《周易·系辞上》原文与 6 条项目整理规则；《声音唱和图》古音表已明确标缺。",
      })
    );
  }

  if (upperName && lowerName) {
    const basis: PilotActualBasisField[] = [
      { fieldPath: "upper_gua.name", label: "先天上卦（天数）", value: `${upperName}${heavenSum !== null ? `（天数${heavenSum}）` : ""}` },
      { fieldPath: "lower_gua.name", label: "先天下卦（地数）", value: `${lowerName}${earthSum !== null ? `（地数${earthSum}）` : ""}` },
    ];
    out.push(
      makeFocus({
        id: `hjgc_gua_${upperName}_${lowerName}`,
        skillId: "huangji-guice",
        category: "太玄体用卦",
        label: `上${upperName}下${lowerName}`,
        vernacularTitle: "由四柱太玄数转出的先天体用卦",
        vernacularSummary: `天干太玄总和得上卦「${upperName}」、地支太玄总和得下卦「${lowerName}」，用来观察外显行动力与内在承接力的配合。`,
        priority: 94,
        questionIntent: intent,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["太玄数", "大衍策数"]),
        searchTerms: [upperName, lowerName, "大衍"],
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照公版《周易》及项目整理规则。",
      })
    );
  }

  return out;
}

export function extractYanqinFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["yanqin", "演禽"])) return [];

  const parseMansionObj = (raw: unknown) => {
    if (!isPlainObject(raw)) return null;
    const fullName = nonEmptyString(raw.fullName);
    if (!VALID_28_MANSIONS_FULL.has(fullName)) return null;
    return {
      fullName,
      habitat: nonEmptyString(raw.habitat),
      group: nonEmptyString(raw.group),
      nature: nonEmptyString(raw.nature),
    };
  };

  const dayM = parseMansionObj(ctx.day_mansion);
  const hourM = parseMansionObj(ctx.hour_mansion);
  const fanqinM = parseMansionObj(ctx.fanqin_mansion);
  const daojiangM = parseMansionObj(ctx.daojiang_mansion);
  const rel = nonEmptyString(ctx.host_guest_relation);
  const isDaytime = typeof ctx.is_daytime === "boolean" ? ctx.is_daytime : null; // 缺失时绝不伪造昼/夜占

  if (!dayM && !hourM && !fanqinM) return [];
  const out: GuidedPilotFocus[] = [];

  if (hourM || fanqinM || rel) {
    const basis: PilotActualBasisField[] = [];
    if (hourM) basis.push({ fieldPath: "hour_mansion.fullName", label: "时禽（主/我方）", value: `${hourM.fullName}${hourM.habitat ? `(${hourM.habitat})` : ""}` });
    if (fanqinM) basis.push({ fieldPath: "fanqin_mansion.fullName", label: "翻禽（客/对方）", value: `${fanqinM.fullName}${fanqinM.habitat ? `(${fanqinM.habitat})` : ""}` });
    if (rel) basis.push({ fieldPath: "host_guest_relation", label: "主客生克", value: rel });
    if (isDaytime !== null) basis.push({ fieldPath: "is_daytime", label: "昼夜时令", value: isDaytime ? "昼占" : "夜占" });

    const relMap: Partial<Record<PilotQuestionIntent, string>> = {
      career: "你问竞争/谈判/职场，时禽看己方筹码，翻禽看对方态势，主客生克直观标出攻守优势。",
      wealth: "你问合作求财，客生主或比和利互利成交，客克主则须严控条款与节奏。",
      timing_event: "你问单次具体博弈，演禽聚焦彼我强弱与倒将后劲，不套用本命多年大运。",
    };

    out.push(
      makeFocus({
        id: `yanqin_hg_${hourM?.fullName || "x"}_${fanqinM?.fullName || "y"}`,
        skillId: "yanqin",
        category: "主客生克",
        label: [hourM ? `主${hourM.fullName}` : "", fanqinM ? `客${fanqinM.fullName}` : ""].filter(Boolean).join(" vs "),
        vernacularTitle: "我方（时禽）与对方（翻禽）态势对照",
        vernacularSummary: `${hourM ? `我方时禽为「${hourM.fullName}」` : ""}${fanqinM ? `，对方翻禽为「${fanqinM.fullName}」` : ""}${rel ? `，主客关系判为「${rel}」` : ""}${isDaytime !== null ? `（${isDaytime ? "昼占" : "夜占"}）` : ""}。`,
        priority: 106,
        questionIntent: intent,
        questionRelevanceNote: relMap[intent],
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["日禽时禽", "二十八宿"]),
        searchTerms: [hourM?.fullName || "", fanqinM?.fullName || "", "演禽"].filter(Boolean),
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: "暂无可逐句校对的《禽星易见》公版电子底本，古籍层严格返回 0 条；本地提供 8 条字段触发项目整理规则（非古籍原典）。",
      })
    );
  }

  if (dayM || daojiangM) {
    const basis: PilotActualBasisField[] = [];
    if (dayM) basis.push({ fieldPath: "day_mansion.fullName", label: "日禽（值日宿）", value: `${dayM.fullName}${dayM.group ? `·${dayM.group}` : ""}` });
    if (daojiangM) basis.push({ fieldPath: "daojiang_mansion.fullName", label: "倒将（后势）", value: daojiangM.fullName });
    out.push(
      makeFocus({
        id: `yanqin_day_${dayM?.fullName || "d"}_${daojiangM?.fullName || "dj"}`,
        skillId: "yanqin",
        category: "值日与后势",
        label: [dayM ? `日禽${dayM.fullName}` : "", daojiangM ? `倒将${daojiangM.fullName}` : ""].filter(Boolean).join(" · "),
        vernacularTitle: "当日值日宿背景与后续余势",
        vernacularSummary: `${dayM ? `当日值日宿为「${dayM.fullName}」${dayM.nature ? `（${dayM.nature}）` : ""}` : ""}${daojiangM ? `，倒将落「${daojiangM.fullName}」用于察看后劲与潜藏变量` : ""}。`,
        priority: 93,
        questionIntent: intent,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["日禽时禽", "二十八宿"]),
        searchTerms: [dayM?.fullName || "", daojiangM?.fullName || ""].filter(Boolean),
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: "项目整理规则（非古籍原典），无可靠公版原典时绝不伪造出处。",
      })
    );
  }

  return out;
}

export function extractCeziFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["cezi", "传统测字", "测字"])) return [];

  const charsStr = nonEmptyString(ctx.characters);
  const rawDetails = Array.isArray(ctx.char_details) ? (ctx.char_details as unknown[]) : [];
  interface ValidChar {
    origIdx: number;
    char: string;
    verified: boolean;
    strokes: number | null;
    wuxing: string;
  }
  const validChars: ValidChar[] = [];
  for (let origIdx = 0; origIdx < rawDetails.length; origIdx++) {
    const item = rawDetails[origIdx];
    if (!isPlainObject(item)) continue;
    const ch = nonEmptyString(item.char);
    if (!ch || !/^[\u4e00-\u9fff]$/.test(ch)) continue;
    const verified = item.stroke_verified === true;
    const strokes = verified ? parseStrictIntInRange(item.kangxi_strokes, 1, 64) : null;
    const wuxing = verified ? nonEmptyString(item.wuxing) : "";
    validChars.push({ origIdx, char: ch, verified: verified && strokes !== null, strokes, wuxing });
  }

  const mhObj = isPlainObject(ctx.meihua_mapping) ? ctx.meihua_mapping : null;
  const mhAvail = mhObj?.available === true;
  const mhUpper = mhAvail ? nonEmptyString(mhObj?.upper_gua) : "";
  const mhLower = mhAvail ? nonEmptyString(mhObj?.lower_gua) : "";
  const mhMoving = mhAvail ? parseStrictIntInRange(mhObj?.moving_line, 1, 6) : null;

  if (!charsStr && validChars.length === 0) return [];
  const out: GuidedPilotFocus[] = [];

  if (validChars.length > 0 || charsStr) {
    const allVerified = validChars.length > 0 && validChars.every((c) => c.verified);
    const displayWord = charsStr || validChars.map((c) => c.char).join("");
    const basis: PilotActualBasisField[] = [{ fieldPath: "characters", label: "所测汉字", value: `「${displayWord}」` }];
    for (const c of validChars) {
      basis.push({
        fieldPath: `char_details[${c.origIdx}]`,
        label: `「${c.char}」笔画核验`,
        value: c.verified ? `${c.strokes}画${c.wuxing ? `（${c.wuxing}）` : ""}` : "未收录康熙笔画（不猜算）",
      });
    }

    const relMap: Partial<Record<PilotQuestionIntent, string>> = {
      career: "你问职场/抉择，可结合字形开合、部首寓意与程省十法观察当下局势。",
      relationship: "你问感情/人际，可重点看字形左右上下是否相呼应或存隔阂之象。",
      timing_event: "你问单次具体事件，测字紧扣所写实字与问事时辰，不延伸本命多年大运。",
    };

    out.push(
      makeFocus({
        id: `cezi_word_${displayWord}`,
        skillId: "cezi",
        category: "实测字象",
        label: `测字「${displayWord}」${validChars.length > 0 ? (allVerified ? " · 笔画已核" : " · 含未收录字") : ""}`,
        vernacularTitle: `核心测字对象：「${displayWord}」与程省十法`,
        vernacularSummary: allVerified
          ? `所测「${displayWord}」各字康熙笔画已核验（${validChars.map((c) => `${c.char}=${c.strokes}画${c.wuxing ? `·${c.wuxing}` : ""}`).join("，")}），可结合程省《测字秘牒》十法从字形拆解切入。`
          : `所测「${displayWord}」含未内置康熙笔画之字，已按诚实原则跳过猜测笔画与强行起卦，请直接依字形结构与程省十法析象。`,
        priority: 106,
        questionIntent: intent,
        questionRelevanceNote: relMap[intent],
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["程省十法"]),
        searchTerms: ["测字", "十法", "装头", displayWord],
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: "可对照《测字秘牒·卷一·装头测法》核验原句与 6 条项目整理规则；未收录生僻字绝不猜测笔画。",
      })
    );
  }

  if (mhAvail && mhUpper && mhLower) {
    out.push(
      makeFocus({
        id: `cezi_mh_${mhUpper}_${mhLower}_${mhMoving ?? "nomv"}`,
        skillId: "cezi",
        category: "梅花字卦",
        label: `上${mhUpper.slice(0, 1)}下${mhLower.slice(0, 1)}${mhMoving !== null ? ` · 第${mhMoving}爻动` : ""}`,
        vernacularTitle: "已核验笔画转出的梅花辅助字卦",
        vernacularSummary: `由已核验康熙笔画与占时映射得上卦「${mhUpper}」、下卦「${mhLower}」${mhMoving !== null ? `、动在第 ${mhMoving} 爻` : ""}，可与字形拆解互相参验。`,
        priority: 94,
        questionIntent: intent,
        actualBasis: [
          { fieldPath: "meihua_mapping.upper_gua", label: "上卦", value: mhUpper },
          { fieldPath: "meihua_mapping.lower_gua", label: "下卦", value: mhLower },
          ...(mhMoving !== null ? [{ fieldPath: "meihua_mapping.moving_line", label: "动爻", value: `第${mhMoving}爻` }] : []),
        ],
        glossaryTerms: buildGlossaryTerms(["程省十法", "体用生克"]),
        searchTerms: ["梅花字卦", "测字"],
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: "项目整理规则与《测字秘牒》核验原句严格分层。",
      })
    );
  }

  return out;
}
