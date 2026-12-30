import type {
  GuidedPilotFocus,
  PilotActualBasisField,
  PilotQuestionIntent,
} from "../types";
import {
  buildGlossaryTerms,
  hasConflictingSystemTag,
  INTENT_LABELS,
  isPlainObject,
  makeFocus,
  nonEmptyString,
  parseFiniteNumber,
  parseStrictIntInRange,
} from "../shared";

const VALID_LENORMAND_POLARITIES = new Set(["吉", "中", "凶"]);
const VALID_RUNE_ORIENTATIONS = new Set(["正位", "逆位", "对称正位"]);
const VALID_MASTER_NUMBERS = new Set([11, 22, 33]);
const VALID_KANXIANG_TYPES: Record<string, string> = {
  face: "面相（正面）",
  palm_left: "左手手相",
  palm_right: "右手手相",
  palm_both: "左右双手对比",
  guxiang: "骨相",
  tixiang: "体相",
};

export function extractLenormandFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["lenormand", "雷诺曼"])) return [];

  const rawCards = Array.isArray(ctx.cards) ? (ctx.cards as unknown[]) : [];
  interface ValidLenCard {
    origIdx: number;
    num: number | null;
    name: string;
    polarity: string;
    position: string;
    keywords: string;
    suit: string;
  }
  const validCards: ValidLenCard[] = [];
  for (let origIdx = 0; origIdx < rawCards.length; origIdx++) {
    const c = rawCards[origIdx];
    if (!isPlainObject(c)) continue;
    const name = nonEmptyString(c.name);
    const num = parseStrictIntInRange(c.num, 1, 36);
    if (!name) continue;
    const rawPol = nonEmptyString(c.polarity);
    const polarity = VALID_LENORMAND_POLARITIES.has(rawPol) ? rawPol : "";
    validCards.push({
      origIdx,
      num,
      name,
      polarity,
      position: nonEmptyString(c.position),
      keywords: nonEmptyString(c.keywords),
      suit: nonEmptyString(c.suit),
    });
  }

  if (validCards.length === 0) return [];
  const out: GuidedPilotFocus[] = [];
  const provNote = "雷诺曼本地仅收录 36 牌体系整理词条（非古籍逐字原文），严禁串入东方古籍或塔罗牌义。";

  // 连读总览（若 >= 2 张有效牌）
  const mood = nonEmptyString(ctx.overall_mood);
  if (validCards.length >= 2) {
    const chain = validCards.slice(0, 5).map((c) => `${c.num !== null ? `${c.num}.` : ""}${c.name}`).join(" → ");
    out.push(
      makeFocus({
        id: `lenormand_chain_${validCards.map((c) => `${c.origIdx}_${c.name}`).slice(0, 3).join("_")}`,
        skillId: "lenormand",
        category: "牌阵连读",
        label: chain,
        vernacularTitle: "雷诺曼核心：相邻牌面串句直读",
        vernacularSummary: `实抽牌序为「${chain}」${mood ? `（${mood}）` : ""}。雷诺曼与塔罗不同，重点是把相邻牌的现实意象串联成具体事情经过，聚焦当下现实事件。`,
        priority: 105,
        questionIntent: intent,
        questionRelevanceNote:
          intent !== "general"
            ? `围绕你所问「${INTENT_LABELS[intent]}」，建议按从左到右把牌面现实意象连成一句因果描述。`
            : undefined,
        actualBasis: [
          { fieldPath: "cards", label: "实抽连读序", value: chain },
          ...(mood ? [{ fieldPath: "overall_mood", label: "整体基调", value: mood }] : []),
        ],
        glossaryTerms: buildGlossaryTerms(["雷诺曼连读"]),
        searchTerms: validCards.slice(0, 3).map((c) => c.name),
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  for (const c of validCards.slice(0, 3)) {
    const basis: PilotActualBasisField[] = [
      { fieldPath: `cards[${c.origIdx}].name`, label: "实抽牌名", value: `${c.num !== null ? `${c.num}. ` : ""}${c.name}` },
      ...(c.position ? [{ fieldPath: `cards[${c.origIdx}].position`, label: "牌位", value: c.position }] : []),
      ...(c.polarity ? [{ fieldPath: `cards[${c.origIdx}].polarity`, label: "吉凶倾向", value: c.polarity }] : []),
      ...(c.keywords ? [{ fieldPath: `cards[${c.origIdx}].keywords`, label: "核心关键词", value: c.keywords }] : []),
    ];
    out.push(
      makeFocus({
        id: `lenormand_card_${c.origIdx}_${c.name}`,
        skillId: "lenormand",
        category: c.position || "实抽牌面",
        label: `${c.num !== null ? `${c.num}. ` : ""}${c.name}${c.polarity ? `（${c.polarity}）` : ""}`,
        vernacularTitle: `${c.position ? `${c.position}见` : "抽到"}「${c.name}」`,
        vernacularSummary: `${c.position ? `在「${c.position}」出现` : "实抽得"}雷诺曼牌「${c.name}」${c.keywords ? `，关键词：${c.keywords}` : ""}。${c.polarity ? `本牌传统倾向偏「${c.polarity}」。` : ""}`,
        priority: 96 - c.origIdx * 2,
        questionIntent: intent,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["雷诺曼连读"]),
        searchTerms: [c.name],
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  return out;
}

export function extractRunesFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["runes", "卢恩"])) return [];

  const rawRunes = Array.isArray(ctx.runes) ? (ctx.runes as unknown[]) : [];
  interface ValidRune {
    origIdx: number;
    zh: string;
    name: string;
    glyph: string;
    aett: string;
    position: string;
    orientation: string;
    meaning: string;
  }
  const validRunes: ValidRune[] = [];
  for (let origIdx = 0; origIdx < rawRunes.length; origIdx++) {
    const r = rawRunes[origIdx];
    if (!isPlainObject(r)) continue;
    const zh = nonEmptyString(r.zh);
    const name = nonEmptyString(r.name);
    if (!zh && !name) continue;
    // 绝不编造正逆位：仅采信显式合法 orientation 或显式布尔 reversible/reversed
    const rawOri = nonEmptyString(r.orientation);
    let orientation = VALID_RUNE_ORIENTATIONS.has(rawOri) ? rawOri : "";
    if (!orientation && typeof r.reversed === "boolean" && typeof r.reversible === "boolean") {
      orientation = !r.reversible ? "对称正位" : r.reversed ? "逆位" : "正位";
    }
    validRunes.push({
      origIdx,
      zh: zh || name,
      name,
      glyph: nonEmptyString(r.glyph),
      aett: nonEmptyString(r.aett),
      position: nonEmptyString(r.position),
      orientation,
      meaning: nonEmptyString(r.meaning),
    });
  }

  if (validRunes.length === 0) return [];
  const out: GuidedPilotFocus[] = [];
  const provNote = "北欧卢恩本地仅收录 24 古弗萨克体系整理词条（非古籍逐字原文），严禁串入无关体系。";

  for (const r of validRunes.slice(0, 4)) {
    const basis: PilotActualBasisField[] = [
      { fieldPath: `runes[${r.origIdx}].zh`, label: "实抽符文", value: `${r.glyph ? `${r.glyph} ` : ""}${r.zh}${r.name && r.name !== r.zh ? ` (${r.name})` : ""}` },
      ...(r.position ? [{ fieldPath: `runes[${r.origIdx}].position`, label: "符位", value: r.position }] : []),
      ...(r.orientation ? [{ fieldPath: `runes[${r.origIdx}].orientation`, label: "方向状态", value: r.orientation }] : []),
      ...(r.aett ? [{ fieldPath: `runes[${r.origIdx}].aett`, label: "所属家族", value: r.aett }] : []),
    ];
    const isFuturePos = r.position.includes("未来") || r.position.includes("走向");
    const prio = intent === "timing_event" && isFuturePos ? 105 : 98 - r.origIdx * 3;
    out.push(
      makeFocus({
        id: `runes_${r.origIdx}_${r.zh}${r.orientation ? `_${r.orientation}` : ""}`,
        skillId: "runes",
        category: r.position || "实抽符文",
        label: `${r.glyph ? `${r.glyph} ` : ""}${r.zh}${r.orientation ? `（${r.orientation}）` : ""}`,
        vernacularTitle: `${r.position ? `${r.position}抽得` : "抽得"}「${r.zh}」`,
        vernacularSummary: `${r.position ? `在「${r.position}」抽得` : "实抽得"}古弗萨克符文「${r.zh}」${r.orientation ? `（${r.orientation}）` : ""}${r.meaning ? `：${r.meaning}` : "。当前数据未含方向或释义补充时，仅按实录符名呈现。"}`,
        priority: prio,
        questionIntent: intent,
        questionRelevanceNote:
          intent === "timing_event" && isFuturePos
            ? `你关注近期结果与走向，已置顶「${r.position}」符位。`
            : undefined,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["古弗萨克符文", ...(r.orientation === "正位" || r.orientation === "逆位" ? [r.orientation] : [])]),
        searchTerms: [r.zh, r.name].filter(Boolean),
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  return out;
}

export function extractGeomancyFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["geomancy", "地占"])) return [];

  const shield = isPlainObject(ctx.shield) ? ctx.shield : null;
  if (!shield) return [];

  const parseFig = (raw: unknown) => {
    if (!isPlainObject(raw)) return null;
    const zh = nonEmptyString(raw.zh);
    if (!zh) return null;
    const rawPol = nonEmptyString(raw.polarity);
    const polarity = VALID_LENORMAND_POLARITIES.has(rawPol) ? rawPol : "";
    return {
      zh,
      element: nonEmptyString(raw.element),
      planet: nonEmptyString(raw.planet),
      polarity,
      meaning: nonEmptyString(raw.meaning),
      dots: nonEmptyString(raw.dots),
    };
  };

  const judge = parseFig(shield.judge);
  const reconciler = parseFig(shield.reconciler);
  const rightW = parseFig(shield.right_witness);
  const leftW = parseFig(shield.left_witness);

  if (!judge && !reconciler && !rightW && !leftW) return [];
  const out: GuidedPilotFocus[] = [];
  const provNote = "中世纪地占术本地仅收录 16 符体系整理词条（非古籍逐字原文），聚焦单次盾牌盘推演。";

  if (judge) {
    out.push(
      makeFocus({
        id: `geo_judge_${judge.zh}`,
        skillId: "geomancy",
        category: "法官终断",
        label: `法官 · ${judge.zh}${judge.polarity ? `（${judge.polarity}）` : ""}`,
        vernacularTitle: `盾牌盘核心结论：${judge.zh}`,
        vernacularSummary: `盾牌盘最终推得法官「${judge.zh}」${judge.element ? `（${judge.element}象${judge.planet ? `·${judge.planet}` : ""}）` : ""}${judge.meaning ? `：${judge.meaning}` : ""}。法官代表当前单事的核心落点。`,
        priority: 108,
        questionIntent: intent,
        questionRelevanceNote:
          intent !== "general"
            ? `针对你所问「${INTENT_LABELS[intent]}」，中世纪地占术以法官符象为最终裁决核心。`
            : undefined,
        actualBasis: [
          { fieldPath: "shield.judge.zh", label: "法官符象", value: judge.zh },
          ...(judge.polarity ? [{ fieldPath: "shield.judge.polarity", label: "吉凶属性", value: judge.polarity }] : []),
          ...(judge.dots ? [{ fieldPath: "shield.judge.dots", label: "四行点阵", value: judge.dots }] : []),
        ],
        glossaryTerms: buildGlossaryTerms(["法官与调解人", "地占盾牌盘"]),
        searchTerms: [judge.zh.split("（")[0], "法官", "地占"],
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  if (rightW || leftW) {
    const basis: PilotActualBasisField[] = [];
    if (rightW) basis.push({ fieldPath: "shield.right_witness.zh", label: "右证人（问卜方）", value: rightW.zh });
    if (leftW) basis.push({ fieldPath: "shield.left_witness.zh", label: "左证人（所问事）", value: leftW.zh });
    out.push(
      makeFocus({
        id: `geo_witnesses_${rightW?.zh || "none"}_${leftW?.zh || "none"}`,
        skillId: "geomancy",
        category: "两证人对照",
        label: [rightW ? `右:${rightW.zh.split("（")[0]}` : "", leftW ? `左:${leftW.zh.split("（")[0]}` : ""].filter(Boolean).join(" / "),
        vernacularTitle: "问卜方（右证人）与所问事（左证人）现状",
        vernacularSummary: `${rightW ? `右证人（你方立场）为「${rightW.zh}」` : ""}${rightW && leftW ? "，" : ""}${leftW ? `左证人（对方或事情走向）为「${leftW.zh}」` : ""}，二者异或合出最终法官。`,
        priority: 96,
        questionIntent: intent,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["地占盾牌盘"]),
        searchTerms: [rightW?.zh.split("（")[0] || "", leftW?.zh.split("（")[0] || ""].filter(Boolean),
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  if (reconciler) {
    out.push(
      makeFocus({
        id: `geo_reconciler_${reconciler.zh}`,
        skillId: "geomancy",
        category: "调解人转机",
        label: `调解人 · ${reconciler.zh}`,
        vernacularTitle: "额外变量与破局提示（调解人）",
        vernacularSummary: `调解人由法官与第一母相加得出，实落「${reconciler.zh}」${reconciler.meaning ? `（${reconciler.meaning}）` : ""}，提示隐藏转机或善后方式。`,
        priority: 90,
        questionIntent: intent,
        actualBasis: [{ fieldPath: "shield.reconciler.zh", label: "调解人符象", value: reconciler.zh }],
        glossaryTerms: buildGlossaryTerms(["法官与调解人"]),
        searchTerms: [reconciler.zh.split("（")[0], "调解人"],
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  return out;
}

export function extractNumerologyFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["numerology", "生命灵数"])) return [];

  const lifePath = parseStrictIntInRange(ctx.life_path, 1, 9);
  const rawMaster = parseFiniteNumber(ctx.master_number);
  const masterNumber = rawMaster !== null && VALID_MASTER_NUMBERS.has(rawMaster) ? rawMaster : null;
  const primaryTitle = nonEmptyString(ctx.primary_title);
  const primaryTrait = nonEmptyString(ctx.primary_trait);
  const primaryChallenge = nonEmptyString(ctx.primary_challenge);
  const talent = nonEmptyString(ctx.talent_numbers);
  const personalYear = parseStrictIntInRange(ctx.personal_year, 1, 9);
  const targetYear = parseStrictIntInRange(ctx.target_year, 1800, 2200);
  const personalYearTheme = nonEmptyString(ctx.personal_year_theme);

  const rawLines = Array.isArray(ctx.active_lines) ? (ctx.active_lines as unknown[]) : [];
  const validLines = rawLines
    .map((l, origIdx) => {
      if (!isPlainObject(l)) return null;
      const name = nonEmptyString(l.name);
      if (!name) return null;
      return { origIdx, name, desc: nonEmptyString(l.desc) };
    })
    .filter((x): x is { origIdx: number; name: string; desc: string } => x !== null);

  const rawMissing = Array.isArray(ctx.missing_numbers) ? (ctx.missing_numbers as unknown[]) : [];
  const validMissing = rawMissing
    .map((n) => parseStrictIntInRange(n, 1, 9))
    .filter((n): n is number => n !== null);

  if (lifePath === null && masterNumber === null && personalYear === null) return [];
  const out: GuidedPilotFocus[] = [];
  const provNote = "生命灵数本地仅收录毕达哥拉斯体系整理词条（非古籍逐字原文），仅提供静态本命数与单年流年数。";

  if (lifePath !== null || masterNumber !== null) {
    const coreNum = masterNumber ?? lifePath!;
    const basis: PilotActualBasisField[] = [
      { fieldPath: masterNumber !== null ? "master_number" : "life_path", label: "核心主命数", value: primaryTitle || `${coreNum}号` },
      ...(talent ? [{ fieldPath: "talent_numbers", label: "天赋数", value: talent }] : []),
    ];
    out.push(
      makeFocus({
        id: `num_lifepath_${coreNum}`,
        skillId: "numerology",
        category: "核心主命数",
        label: primaryTitle || `${coreNum}号主命数`,
        vernacularTitle: "你的先天数理天赋与核心功课",
        vernacularSummary: `你的主命数为「${primaryTitle || `${coreNum}号`}」${talent ? `（天赋数 ${talent}）` : ""}${primaryTrait ? `，优势：${primaryTrait}` : ""}${primaryChallenge ? `；课题：${primaryChallenge}` : ""}。`,
        priority: 104,
        questionIntent: intent,
        questionRelevanceNote:
          intent !== "general"
            ? `围绕你所问「${INTENT_LABELS[intent]}」，可先对照主命数底色与行动课题。`
            : undefined,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["主命数", "毕达哥拉斯九宫格"]),
        searchTerms: [`${coreNum}号`, "主命数", "灵数"],
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  if (personalYear !== null) {
    out.push(
      makeFocus({
        id: `num_py_${targetYear ?? "yr"}_${personalYear}`,
        skillId: "numerology",
        category: "个人流年数",
        label: `${targetYear !== null ? `${targetYear}年 · ` : ""}流年 ${personalYear}`,
        vernacularTitle: "所选年份的年度九年周期主题",
        vernacularSummary: `${targetYear !== null ? `${targetYear} 年` : "当年"}个人流年数为「${personalYear}」${personalYearTheme ? `：${personalYearTheme}` : ""}。生命灵数按单年流年数观察当年主题。`,
        priority: intent === "timing_event" ? 108 : 95,
        questionIntent: intent,
        questionRelevanceNote: intent === "timing_event" ? "你关注近期节点与年度节奏，已置顶实算个人流年数。" : undefined,
        actualBasis: [
          { fieldPath: "personal_year", label: "个人流年数", value: String(personalYear) },
          ...(targetYear !== null ? [{ fieldPath: "target_year", label: "目标年份", value: `${targetYear}年` }] : []),
        ],
        glossaryTerms: buildGlossaryTerms(["主命数"]),
        searchTerms: [`流年${personalYear}`, "流年数"],
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  if (validLines.length > 0 || validMissing.length > 0) {
    const basis: PilotActualBasisField[] = [];
    if (validLines.length > 0) {
      basis.push({
        fieldPath: `active_lines[${validLines[0].origIdx}]`,
        label: "显性连线",
        value: validLines.map((l) => l.name).join("、"),
      });
    }
    if (validMissing.length > 0) {
      basis.push({ fieldPath: "missing_numbers", label: "空缺数字", value: validMissing.join("、") });
    }
    out.push(
      makeFocus({
        id: `num_grid_${validLines.length}_${validMissing.join("")}`,
        skillId: "numerology",
        category: "九宫格连线",
        label: validLines.length > 0 ? validLines[0].name : `空缺数 · ${validMissing.join("、")}`,
        vernacularTitle: "显性特长连线与后天补课数字",
        vernacularSummary: `${validLines.length > 0 ? `九宫格已成连线「${validLines.map((l) => l.name).join("、")}」` : "九宫格暂无三连线（能量较分散灵活）"}${validMissing.length > 0 ? `；空缺数字为「${validMissing.join("、")}」，代表可刻意练习补足的维度` : ""}。`,
        priority: 89,
        questionIntent: intent,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["毕达哥拉斯九宫格"]),
        searchTerms: ["九宫格", validLines[0]?.name || "空缺数"],
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  return out;
}

export function extractMayanFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["mayan-tzolkin", "玛雅", "Tzolk'in", "Dreamspell"])) return [];

  const kin = parseStrictIntInRange(ctx.kin, 1, 260);
  const kinTitle = nonEmptyString(ctx.kin_title);
  const sealObj = isPlainObject(ctx.seal) ? ctx.seal : null;
  const sealName = sealObj ? nonEmptyString(sealObj.name) : "";
  const sealPower = sealObj ? nonEmptyString(sealObj.power) : "";
  const toneObj = isPlainObject(ctx.tone) ? ctx.tone : null;
  const toneNum = toneObj ? parseStrictIntInRange(toneObj.num, 1, 13) : null;
  const toneName = toneObj ? nonEmptyString(toneObj.name) : "";
  const toneKw = toneObj ? nonEmptyString(toneObj.keyword) : "";
  const wavespell = nonEmptyString(ctx.wavespell);

  if (kin === null && !sealName && !wavespell) return [];
  const out: GuidedPilotFocus[] = [];
  const provNote = "玛雅 13 月亮历采用现代 Dreamspell 体系整理词条（非考古古典长纪年法，无古籍逐字原文）。";

  if (kin !== null || sealName) {
    const basis: PilotActualBasisField[] = [];
    if (kin !== null) basis.push({ fieldPath: "kin", label: "星系印记 Kin", value: kinTitle || `Kin ${kin}` });
    if (sealName) basis.push({ fieldPath: "seal.name", label: "太阳图腾", value: `${sealName}${sealPower ? `（${sealPower}）` : ""}` });
    if (toneNum !== null && toneName) basis.push({ fieldPath: "tone", label: "银河调性", value: `第${toneNum}调性·${toneName}${toneKw ? `（${toneKw}）` : ""}` });
    out.push(
      makeFocus({
        id: `mayan_kin_${kin ?? sealName}`,
        skillId: "mayan-tzolkin",
        category: "星系印记",
        label: kinTitle || `Kin ${kin ?? ""}${sealName ? ` · ${sealName}` : ""}`.trim(),
        vernacularTitle: "你的玛雅核心图腾与银河调性",
        vernacularSummary: `你的星系印记为「${kinTitle || `${toneName}${sealName}`}」${sealPower ? `，图腾主题：${sealPower}` : ""}${toneKw ? `；调性节奏：${toneKw}` : ""}。适合自我觉察与能量风格对照。`,
        priority: 106,
        questionIntent: intent,
        questionRelevanceNote:
          intent !== "general"
            ? `围绕你所问「${INTENT_LABELS[intent]}」，可对照主图腾与调性找到最顺手的发力节奏。`
            : undefined,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["星系印记Kin", "波符"]),
        searchTerms: [sealName, toneName, "玛雅"].filter(Boolean),
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  if (wavespell) {
    out.push(
      makeFocus({
        id: `mayan_wave_${wavespell.slice(0, 8)}`,
        skillId: "mayan-tzolkin",
        category: "所在波符",
        label: wavespell.split("（")[0],
        vernacularTitle: "潜意识里的 13 日生命底层主题（波符）",
        vernacularSummary: `你出生于「${wavespell}」，波符象征你深层持续运作的行动底色与自我成长方向。`,
        priority: 94,
        questionIntent: intent,
        actualBasis: [{ fieldPath: "wavespell", label: "所在波符", value: wavespell }],
        glossaryTerms: buildGlossaryTerms(["波符", "星系印记Kin"]),
        searchTerms: [wavespell.split("波符")[0], "波符"].filter(Boolean),
        hasLocalVerbatimBooks: false,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  return out;
}

export function extractHumanDesignFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["human-design", "人类图", "Human Design"])) return [];

  const energyType = nonEmptyString(ctx.energy_type);
  const strategy = nonEmptyString(ctx.strategy);
  const authority = nonEmptyString(ctx.authority);
  const notSelf = nonEmptyString(ctx.not_self);
  const lifeProfile = nonEmptyString(ctx.life_profile);
  const lifeProfileDesc = nonEmptyString(ctx.life_profile_desc);
  const cross = nonEmptyString(ctx.incarnation_cross);
  const gates = isPlainObject(ctx.gates) ? ctx.gates : null;
  const pSun = gates && isPlainObject(gates.personality_sun) ? gates.personality_sun : null;
  const pSunCode = pSun ? nonEmptyString(pSun.code) : "";
  const pSunTheme = pSun ? nonEmptyString(pSun.theme) : "";

  const hasDefinedArr = Array.isArray(ctx.defined_centers);
  const definedCenters = hasDefinedArr
    ? (ctx.defined_centers as unknown[]).map((c) => nonEmptyString(c)).filter(Boolean)
    : [];

  if (!energyType && !lifeProfile && !pSunCode) return [];
  const out: GuidedPilotFocus[] = [];
  const provNote = "人类图本地提供 64 闸门对照公版《周易》卦象及现代人类图整理词条（能量类型与九中心为离线简化推演）。";

  if (energyType) {
    const basis: PilotActualBasisField[] = [{ fieldPath: "energy_type", label: "能量类型", value: energyType }];
    if (strategy) basis.push({ fieldPath: "strategy", label: "人生策略", value: strategy });
    if (authority) basis.push({ fieldPath: "authority", label: "内在权威", value: authority });
    if (notSelf) basis.push({ fieldPath: "not_self", label: "非自己警示", value: notSelf });
    if (hasDefinedArr) {
      basis.push({
        fieldPath: "defined_centers",
        label: "已定义中心",
        value: definedCenters.length > 0 ? `${definedCenters.length} 个（${definedCenters.slice(0, 3).join("、")}）` : "0 个（九中心全开放）",
      });
    }

    out.push(
      makeFocus({
        id: `hd_type_${energyType.slice(0, 8)}`,
        skillId: "human-design",
        category: "能量与策略",
        label: `${energyType.split("（")[0]}${strategy ? ` · ${strategy}` : ""}`,
        vernacularTitle: "你的能量运作方式与做决定的内在指南",
        vernacularSummary: `你的能量类型为「${energyType}」${strategy ? `，核心策略是「${strategy}」` : ""}${authority ? `，做重大决定宜依「${authority}」` : ""}${notSelf ? `；若频繁感到「${notSelf}」通常说明偏离了自身节奏` : ""}。`,
        priority: 108,
        questionIntent: intent,
        questionRelevanceNote:
          intent !== "general"
            ? `围绕你所问「${INTENT_LABELS[intent]}」，人类图先看策略与内在权威如何做正确决定。`
            : undefined,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["人类图能量类型", "内在权威与中心"]),
        searchTerms: [energyType.split("（")[0], authority, "人类图"].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  if (lifeProfile || pSunCode) {
    const basis: PilotActualBasisField[] = [];
    if (lifeProfile) basis.push({ fieldPath: "life_profile", label: "人生角色", value: lifeProfile });
    if (pSunCode) basis.push({ fieldPath: "gates.personality_sun", label: "意识太阳闸门", value: `${pSunCode}${pSunTheme ? `（${pSunTheme}）` : ""}` });
    if (cross) basis.push({ fieldPath: "incarnation_cross", label: "轮回交叉", value: cross });

    out.push(
      makeFocus({
        id: `hd_profile_${lifeProfile.slice(0, 6)}_${pSunCode || "ng"}`,
        skillId: "human-design",
        category: "人生角色与闸门",
        label: [lifeProfile, pSunCode ? `闸门 ${pSunCode}` : ""].filter(Boolean).join(" · "),
        vernacularTitle: "外显处事角色与太阳核心天赋闸门",
        vernacularSummary: `${lifeProfile ? `人生角色「${lifeProfile}」${lifeProfileDesc ? `（${lifeProfileDesc}）` : ""}` : ""}${pSunCode ? `；精准 88° 太阳弧算得意识太阳落第 ${pSunCode} 闸门${pSunTheme ? `（${pSunTheme}）` : ""}` : ""}。`,
        priority: 95,
        questionIntent: intent,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["人类图能量类型", "内在权威与中心"]),
        searchTerms: [lifeProfile.split(" ")[0], pSunCode.split(".")[0], "闸门"].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  return out;
}

export function extractKanxiangFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["tenpai-kanxiang", "看相", "相术"])) return [];

  const rawType = nonEmptyString(ctx.type);
  const typeLabel = VALID_KANXIANG_TYPES[rawType] || "";

  const rawFeatures = Array.isArray(ctx.features) ? (ctx.features as unknown[]) : [];
  interface ValidFeature {
    origIdx: number;
    label: string;
    x: number | null;
    y: number | null;
    note: string;
  }
  const validFeatures: ValidFeature[] = [];
  for (let origIdx = 0; origIdx < rawFeatures.length; origIdx++) {
    const f = rawFeatures[origIdx];
    if (!isPlainObject(f)) continue;
    const label = nonEmptyString(f.label) || nonEmptyString(f.name) || nonEmptyString(f.region);
    if (!label) continue;
    const rawX = parseFiniteNumber(f.x);
    const rawY = parseFiniteNumber(f.y);
    const x = rawX !== null && rawX >= 0 && rawX <= 1000 ? rawX : null; // 保留合法 0 坐标
    const y = rawY !== null && rawY >= 0 && rawY <= 1000 ? rawY : null;
    const note = nonEmptyString(f.note) || nonEmptyString(f.description) || nonEmptyString(f.meaning);
    validFeatures.push({ origIdx, label, x, y, note });
  }

  if (!typeLabel && validFeatures.length === 0) return [];
  const out: GuidedPilotFocus[] = [];
  const provNote = "可对照本地公版《冰鉴》原典原文；所有视觉特征仅源于当前单次上传照片（阅后即焚不落盘），绝不编造未识别特征或医学/宿命结论。";

  if (typeLabel) {
    out.push(
      makeFocus({
        id: `kanxiang_type_${rawType}`,
        skillId: "tenpai-kanxiang",
        category: "视觉相术范围",
        label: `${typeLabel}${validFeatures.length > 0 ? ` · ${validFeatures.length} 处标注` : ""}`,
        vernacularTitle: `${typeLabel}静态特征观察与隐私边界`,
        vernacularSummary: `当前为「${typeLabel}」视觉识别结果${validFeatures.length > 0 ? `，共识别 ${validFeatures.length} 处有效引线标注特征` : "（当前未含结构化特征坐标明细）"}。相术仅作静态文化参考，原图已端侧阅后即焚不落盘。`,
        priority: 100,
        questionIntent: intent,
        questionRelevanceNote:
          intent !== "general"
            ? `你关注「${INTENT_LABELS[intent]}」，相术仅聚焦当前照片实见静态特征。`
            : undefined,
        actualBasis: [
          { fieldPath: "type", label: "看相类别", value: typeLabel },
          ...(validFeatures.length > 0 ? [{ fieldPath: "features", label: "有效标注数", value: `${validFeatures.length} 处` }] : []),
        ],
        glossaryTerms: buildGlossaryTerms(["相术视觉标注"]),
        searchTerms: [typeLabel.slice(0, 2), "神骨", "冰鉴"],
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  for (const f of validFeatures.slice(0, 3)) {
    const coordStr = f.x !== null && f.y !== null ? `(${Math.round(f.x)}, ${Math.round(f.y)})` : "";
    out.push(
      makeFocus({
        id: `kanxiang_feat_${f.origIdx}_${f.label.slice(0, 10)}`,
        skillId: "tenpai-kanxiang",
        category: "实测视觉特征",
        label: `${f.label}${coordStr ? ` ${coordStr}` : ""}`,
        vernacularTitle: `照片标注特征：${f.label}`,
        vernacularSummary: `视觉模型在当前照片中标注了「${f.label}」${coordStr ? `（画布相对坐标 ${coordStr}）` : ""}${f.note ? `：${f.note}` : "。请结合照片光线与角度理性参看。"}`,
        priority: 96 - f.origIdx * 2,
        questionIntent: intent,
        actualBasis: [
          { fieldPath: `features[${f.origIdx}].label`, label: "标注部位", value: f.label },
          ...(coordStr ? [{ fieldPath: `features[${f.origIdx}]`, label: "标注坐标", value: coordStr }] : []),
        ],
        glossaryTerms: buildGlossaryTerms(["相术视觉标注"]),
        searchTerms: [f.label, "冰鉴"],
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: provNote,
      })
    );
  }

  return out;
}
