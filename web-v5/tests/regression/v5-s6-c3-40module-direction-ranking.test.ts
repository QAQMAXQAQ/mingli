import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { installOfflineTestEnv } from "../helpers/offlineEnv";
import {
  buildDeterministicChartForSkill,
  FIXED_ANCHOR_YEAR,
  FIXED_DATE,
} from "../helpers/deterministicFixtures";
import { getSkillPromptSpec } from "../../src/registry/promptSpecs";
import { GUIDED_EXPLAINER_AVAILABLE_SKILL_IDS } from "../../src/services/guideExplainerPilot";
import { resolvePromptCapabilities } from "../../src/services/promptEnhancements";
import { rankDirectionsDynamically } from "../../src/services/promptDirectionRanker";
import { buildUnifiedPrompt } from "../../src/services/promptBuilder";
import { resolveBuiltinAiSendPayload } from "../../src/services/llmClient";

installOfflineTestEnv(path.join(process.cwd(), "public"));

test("V5-S6-C3-RANK-01: Dayan Yijing & Liuyao static/missing/out-of-range/invalid moving_lines strictly forbid moving-line & changed-gua recommendations while preserving valid moving hexagrams", async () => {
  const dayanSpec = getSkillPromptSpec("dayan-yijing")!;
  const dayanDirs = dayanSpec.focusDirections;
  assert.ok(dayanDirs.includes("动爻爻辞与变象"));
  assert.ok(dayanDirs.includes("本卦与变卦卦辞"));

  const baseDayan = await buildDeterministicChartForSkill("dayan-yijing");
  const baseCap = resolvePromptCapabilities("dayan-yijing", baseDayan, {
    anchorYear: FIXED_ANCHOR_YEAR,
    question: "请重点看动爻爻辞与变卦变象走势",
  });

  // 1) Static hexagram (moving_lines: []) & invalid/missing/out-of-range variants MUST NEVER recommend 动爻 or 变卦
  const staticVariants: Array<{ label: string; patch: Record<string, unknown> }> = [
    { label: "empty array []", patch: { moving_lines: [], changed_gua: undefined, bian_gua: undefined } },
    { label: "missing field", patch: { moving_lines: undefined, moving_yao: undefined, changed_gua: undefined, bian_gua: undefined } },
    { label: "null field", patch: { moving_lines: null, changed_gua: null, bian_gua: null } },
    { label: "out-of-range [0]", patch: { moving_lines: [0], changed_gua: undefined, bian_gua: undefined } },
    { label: "out-of-range [7]", patch: { moving_lines: [7], changed_gua: undefined, bian_gua: undefined } },
    { label: "negative [-1]", patch: { moving_lines: [-1], changed_gua: undefined, bian_gua: undefined } },
    { label: "non-integer [1.5]", patch: { moving_lines: [1.5], changed_gua: undefined, bian_gua: undefined } },
    { label: "string ['2']", patch: { moving_lines: ["2"], changed_gua: undefined, bian_gua: undefined } },
    { label: "NaN", patch: { moving_lines: [Number.NaN], changed_gua: undefined, bian_gua: undefined } },
  ];

  for (const variant of staticVariants) {
    const ctx = { ...baseDayan, ...variant.patch };
    const ranked = rankDirectionsDynamically(
      dayanDirs,
      "请重点解动爻爻辞与变卦变象",
      ctx,
      baseCap,
      "dayan-yijing"
    );
    assert.equal(
      ranked.evidence.hasValidMovingLines,
      false,
      `dayan-yijing ${variant.label}: hasValidMovingLines must be false`
    );
    assert.equal(
      ranked.recommendedSet.has("动爻爻辞与变象"),
      false,
      `dayan-yijing ${variant.label}: MUST NOT recommend 动爻爻辞与变象 even when question mentions 动爻`
    );
    assert.equal(
      ranked.recommendedSet.has("本卦与变卦卦辞"),
      false,
      `dayan-yijing ${variant.label}: MUST NOT recommend 本卦与变卦卦辞 on static/invalid hexagram`
    );
    assert.ok(ranked.ineligibleReasons["动爻爻辞与变象"]);
  }

  // 2) Valid moving hexagram (moving_lines: [2]) MUST allow & recommend 动爻爻辞与变象
  const movingDayanCtx = {
    ...baseDayan,
    moving_lines: [2],
    changed_gua: "火天大有",
  };
  const movingRanked = rankDirectionsDynamically(
    dayanDirs,
    "这次求职结果如何",
    movingDayanCtx,
    baseCap,
    "dayan-yijing"
  );
  assert.equal(movingRanked.evidence.hasValidMovingLines, true);
  assert.deepEqual(movingRanked.evidence.validMovingLines, [2]);
  assert.ok(
    movingRanked.recommendedSet.has("动爻爻辞与变象"),
    "valid moving_lines: [2] should recommend 动爻爻辞与变象"
  );

  // 3) Liuyao static vs moving check
  const liuyaoSpec = getSkillPromptSpec("liuyao-divination")!;
  const baseLiuyao = await buildDeterministicChartForSkill("liuyao-divination");
  const liuyaoCap = resolvePromptCapabilities("liuyao-divination", baseLiuyao, {
    anchorYear: FIXED_ANCHOR_YEAR,
    question: "请重点解动爻变爻",
  });
  const staticLines = Array.isArray((baseLiuyao as any).lines)
    ? (baseLiuyao as any).lines.map((l: any) => ({ ...l, is_moving: false, moving: false }))
    : undefined;
  const staticLiuyaoCtx = {
    ...baseLiuyao,
    moving_lines: [],
    dong_yao: [],
    ...(staticLines ? { lines: staticLines } : {}),
  };
  const liuyaoStaticRank = rankDirectionsDynamically(
    liuyaoSpec.focusDirections,
    "请重点解动爻变爻与应期",
    staticLiuyaoCtx,
    liuyaoCap,
    "liuyao-divination"
  );
  assert.equal(liuyaoStaticRank.evidence.hasValidMovingLines, false);
  assert.equal(
    liuyaoStaticRank.recommendedSet.has("动爻变爻与原忌仇神"),
    false,
    "static liuyao must not recommend 动爻变爻与原忌仇神"
  );
});

test("V5-S6-C3-RANK-02: All 40 available modules pass real-chart positive ranking, empty/shell 0-recommendation guard, mingyu freeze, and preview===send parity", async () => {
  assert.equal(GUIDED_EXPLAINER_AVAILABLE_SKILL_IDS.length, 40);

  for (const skillId of GUIDED_EXPLAINER_AVAILABLE_SKILL_IDS) {
    const spec = getSkillPromptSpec(skillId);
    assert.ok(spec && spec.focusDirections.length > 0, `${skillId} must have focusDirections`);

    const realCtx = await buildDeterministicChartForSkill(skillId);
    const question = "请结合当前盘面给出针对性建议";
    const cap = resolvePromptCapabilities(skillId, realCtx, {
      anchorYear: FIXED_ANCHOR_YEAR,
      question,
    });

    // 1) Real chart positive
    const posRank = rankDirectionsDynamically(
      spec.focusDirections,
      question,
      realCtx,
      cap,
      skillId
    );
    assert.equal(posRank.hasValidChartEvidence, true, `${skillId}: real chart must have valid evidence`);
    assert.ok(
      posRank.recommendedSet.size >= 1 && posRank.recommendedSet.size <= 2,
      `${skillId}: expected 1..2 recommendations, got ${posRank.recommendedSet.size}`
    );
    for (const rec of posRank.recommendedSet) {
      assert.ok(spec.focusDirections.includes(rec), `${skillId}: rec ${rec} must belong to module`);
      assert.equal(posRank.ineligibleReasons[rec], undefined, `${skillId}: rec ${rec} must be eligible`);
    }

    // 2) Empty chart {} and empty shell MUST produce 0 recommendations (never pad quota!)
    for (const badCtx of [{}, { nested: {}, list: [], text: "   " }]) {
      const negCap = resolvePromptCapabilities(skillId, badCtx, {
        anchorYear: FIXED_ANCHOR_YEAR,
        question: "请看事业财运感情健康大运流年动爻相位正逆位",
      });
      const negRank = rankDirectionsDynamically(
        spec.focusDirections,
        "请看事业财运感情健康大运流年动爻相位正逆位",
        badCtx,
        negCap,
        skillId
      );
      assert.equal(negRank.hasValidChartEvidence, false, `${skillId}: empty/shell must have no evidence`);
      assert.equal(negRank.recommendedSet.size, 0, `${skillId}: empty/shell MUST yield 0 recommendations`);
    }
  }

  // 3) Deferred mingyu MUST yield 0 recommendations even with non-empty payload
  const mingyuSpec = getSkillPromptSpec("mingyu")!;
  const mingyuRank = rankDirectionsDynamically(
    mingyuSpec.focusDirections,
    "看八字和紫微",
    { bazi: { day_master: "甲" } },
    resolvePromptCapabilities("mingyu", { bazi: { day_master: "甲" } }, { anchorYear: FIXED_ANCHOR_YEAR }),
    "mingyu"
  );
  assert.equal(mingyuRank.recommendedSet.size, 0, "deferred mingyu must yield 0 recommendations");

  // 4) Representative preview === builtin AI send parity with ranked directions
  const baziCtx = await buildDeterministicChartForSkill("bazi");
  const baziDirs = Array.from(
    rankDirectionsDynamically(
      getSkillPromptSpec("bazi")!.focusDirections,
      "近期事业发展",
      baziCtx,
      resolvePromptCapabilities("bazi", baziCtx, { anchorYear: FIXED_ANCHOR_YEAR }),
      "bazi"
    ).recommendedSet
  );
  const preview = await buildUnifiedPrompt({
    skillId: "bazi",
    skillName: "四柱八字",
    question: "近期事业发展",
    contextJson: baziCtx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: FIXED_DATE,
    selectedDirections: baziDirs,
  });
  const sent = await resolveBuiltinAiSendPayload({
    skillId: "bazi",
    skillName: "四柱八字",
    question: "近期事业发展",
    contextJson: baziCtx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: FIXED_DATE,
    selectedDirections: baziDirs,
  });
  assert.equal(sent.previewText, preview.fullStandalonePrompt);
});

test("V5-S6-C3-RANK-03: Missing timing, missing partner (person_b), missing aspects, missing orientations, missing D9, and missing cezi strokes strictly block dependent recommendations", async () => {
  // 1) No timing in bazi -> 大运与指定流年 forbidden
  const baziReal = await buildDeterministicChartForSkill("bazi");
  const baziNoTiming: Record<string, unknown> = {
    ...baziReal,
    da_yun: [],
    dayun: undefined,
    bazi:
      baziReal.bazi && typeof baziReal.bazi === "object"
        ? { ...(baziReal.bazi as Record<string, unknown>), da_yun: [], dayun: undefined }
        : baziReal.bazi,
  };
  const baziCap = resolvePromptCapabilities("bazi", baziNoTiming, {
    anchorYear: FIXED_ANCHOR_YEAR,
    question: "看未来大运流年走势",
  });
  assert.equal(baziCap.allowFiveYearTrend, false);
  const baziRank = rankDirectionsDynamically(
    getSkillPromptSpec("bazi")!.focusDirections,
    "看未来大运流年走势",
    baziNoTiming,
    baziCap,
    "bazi"
  );
  assert.equal(baziRank.recommendedSet.has("大运与指定流年"), false);

  // 2) Missing person_b / chart_b in vedic-synastry -> 0 partner recommendations
  const synReal = await buildDeterministicChartForSkill("vedic-synastry");
  const synNoPartner = { ...synReal, chart_b: undefined, person_b: undefined, partner: undefined };
  const synRank = rankDirectionsDynamically(
    getSkillPromptSpec("vedic-synastry")!.focusDirections,
    "我们两人的相处和契合度如何",
    synNoPartner,
    resolvePromptCapabilities("vedic-synastry", synNoPartner, { anchorYear: FIXED_ANCHOR_YEAR }),
    "vedic-synastry"
  );
  assert.equal(synRank.recommendedSet.has("双方上升与月亮星宿对照"), false);
  assert.equal(synRank.recommendedSet.has("星宿契合与互动张力"), false);

  // 3) Empty aspects in western-astro -> 行星落座落宫与相位 forbidden
  const astroReal = await buildDeterministicChartForSkill("western-astro");
  const astroNoAspects = {
    ...astroReal,
    aspects: [],
    natal_aspects: [],
    major_aspects: [],
    transit_aspects: [],
  };
  const astroRank = rankDirectionsDynamically(
    getSkillPromptSpec("western-astro")!.focusDirections,
    "重点分析行星相位格局",
    astroNoAspects,
    resolvePromptCapabilities("western-astro", astroNoAspects, { anchorYear: FIXED_ANCHOR_YEAR }),
    "western-astro"
  );
  assert.equal(astroRank.recommendedSet.has("行星落座落宫与相位"), false);

  // 4) Missing orientation in tarot -> 逐张牌位与正逆位解析 forbidden
  const tarotReal = await buildDeterministicChartForSkill("tarot");
  const tarotNoOrient = {
    ...tarotReal,
    cards: [{ name_zh: "愚人", position: "现状" }],
  };
  const tarotRank = rankDirectionsDynamically(
    getSkillPromptSpec("tarot")!.focusDirections,
    "请重点解析正逆位含义",
    tarotNoOrient,
    resolvePromptCapabilities("tarot", tarotNoOrient, { anchorYear: FIXED_ANCHOR_YEAR }),
    "tarot"
  );
  assert.equal(tarotRank.recommendedSet.has("逐张牌位与正逆位解析"), false);

  // 5) Missing D9 in vedic-love -> D9 九分盘长久后劲 forbidden
  const vLoveReal = await buildDeterministicChartForSkill("vedic-love");
  const vLoveNoD9 = { ...vLoveReal, d9: undefined, navamsa: undefined, d9_chart: undefined, vargas: undefined };
  const vLoveRank = rankDirectionsDynamically(
    getSkillPromptSpec("vedic-love")!.focusDirections,
    "重点看D9九分盘婚姻后劲",
    vLoveNoD9,
    resolvePromptCapabilities("vedic-love", vLoveNoD9, { anchorYear: FIXED_ANCHOR_YEAR }),
    "vedic-love"
  );
  assert.equal(vLoveRank.recommendedSet.has("D9 九分盘长久后劲"), false);

  // 6) Missing strokes in cezi -> 梅花字卦体用生克（若已核定笔画） forbidden
  const ceziReal = await buildDeterministicChartForSkill("cezi");
  const ceziNoStrokes = {
    ...ceziReal,
    strokes: undefined,
    stroke_count: undefined,
    total_strokes: undefined,
    meihua_gua: undefined,
    chars: Array.isArray((ceziReal as any).chars)
      ? (ceziReal as any).chars.map((c: any) => ({ ...c, strokes: undefined }))
      : undefined,
  };
  const ceziRank = rankDirectionsDynamically(
    getSkillPromptSpec("cezi")!.focusDirections,
    "请用梅花字卦体用生克解字",
    ceziNoStrokes,
    resolvePromptCapabilities("cezi", ceziNoStrokes, { anchorYear: FIXED_ANCHOR_YEAR }),
    "cezi"
  );
  assert.equal(ceziRank.recommendedSet.has("梅花字卦体用生克（若已核定笔画）"), false);
});
