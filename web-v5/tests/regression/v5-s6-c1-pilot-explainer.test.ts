import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine.ts";
import { calculateWesternAstroOffline } from "../../src/engines/astroEngine.ts";
import { castDivinationOffline } from "../../src/engines/divinationEngine.ts";
import { drawTarotOffline } from "../../src/engines/tarotEngine.ts";
import {
  extractGuidedPilotOverview,
  formatPilotExcerptAttachItem,
  isS6C1PilotSkill,
  resolveGuidedPilotFocusDetail,
  S6_C1_PILOT_SKILL_IDS,
  type GuidedPilotFocus,
} from "../../src/services/guideExplainerPilot.ts";
import { buildUnifiedPrompt } from "../../src/services/promptBuilder.ts";
import {
  resolveBuiltinAiSendPayload,
  resolveBuiltinFollowupPayload,
} from "../../src/services/llmClient.ts";
import {
  FIXED_DATE,
  runDeterministic174Matrix,
  sha256Text,
  stableStringify,
} from "../helpers/deterministicFixtures.ts";
import fs from "node:fs";

const ROOT = process.cwd();

async function buildTwoDistinctCharts(
  skillId: (typeof S6_C1_PILOT_SKILL_IDS)[number]
): Promise<[Record<string, unknown>, Record<string, unknown>]> {
  if (skillId === "bazi" || skillId === "ziwei") {
    const c1 = calculateBaziZiweiOffline({
      solar_date: "1990-05-12",
      time_str: "12:30",
      longitude: 120,
      timezone: "Asia/Shanghai",
      gender: "male",
      use_true_solar_time: false,
    }).contextJson;
    const c2 = calculateBaziZiweiOffline({
      solar_date: "1985-11-22",
      time_str: "06:15",
      longitude: 116.4,
      timezone: "Asia/Shanghai",
      gender: "female",
      use_true_solar_time: false,
    }).contextJson;
    return [c1, c2];
  }
  if (skillId === "liuyao-divination" || skillId === "qimen-forecast") {
    const c1 = castDivinationOffline({
      skill_id: skillId,
      question: "工作进展",
      timestamp: "2026-12-28T10:30:00",
      cast_timezone: "Asia/Shanghai",
      seed: 1011,
    }).contextJson;
    const c2 = castDivinationOffline({
      skill_id: skillId,
      question: "合作进展",
      timestamp: "2026-06-22T16:45:00",
      cast_timezone: "Asia/Shanghai",
      seed: 9099,
    }).contextJson;
    return [c1, c2];
  }
  if (skillId === "western-astro") {
    const c1 = calculateWesternAstroOffline({
      solar_date: "1990-05-12",
      time_str: "12:30",
      longitude: 120,
      timezone: "Asia/Shanghai",
      use_true_solar_time: false,
    }).contextJson;
    const c2 = calculateWesternAstroOffline({
      solar_date: "1986-01-18",
      time_str: "21:10",
      longitude: 116.4,
      timezone: "Asia/Shanghai",
      use_true_solar_time: false,
    }).contextJson;
    return [c1, c2];
  }
  // tarot
  const d1 = await drawTarotOffline("three", "莱德·韦特（1909 公版）", {
    seed: 1234,
    timestamp: "2026-12-28T10:30:00",
  });
  const d2 = await drawTarotOffline("three", "莱德·韦特（1909 公版）", {
    seed: 8877,
    timestamp: "2026-12-28T10:30:00",
  });
  return [
    { deck_name: "莱德·韦特（1909 公版）", spread: d1.spread_name, seed: d1.seed, cards: d1.cards },
    { deck_name: "莱德·韦特（1909 公版）", spread: d2.spread_name, seed: d2.seed, cards: d2.cards },
  ];
}

test("V5-S6-C1-REG-01: All 6 pilots pass chart-swap, question-swap, offline vernacular/basis integrity, empty-chart no-match, and strict non-pilot/mingyu isolation", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
  assert.equal(S6_C1_PILOT_SKILL_IDS.length, 6);
  // Scope lock: mingyu & non-pilot skills MUST NOT be intercepted by S6-C.1 pilot explainer
  assert.equal(isS6C1PilotSkill("mingyu"), false);
  assert.equal(isS6C1PilotSkill("heluo-lishu"), false);
  assert.equal(extractGuidedPilotOverview("mingyu", {}, "测试"), null);

  for (const sid of S6_C1_PILOT_SKILL_IDS) {
    const [chartA, chartB] = await buildTwoDistinctCharts(sid);

    // 1. Same-system chart swap produces distinct focuses & actualBasis
    const ovA = extractGuidedPilotOverview(sid, chartA, "请看事业发展");
    const ovB = extractGuidedPilotOverview(sid, chartB, "请看事业发展");
    assert.ok(ovA && ovB, `${sid}: pilot overview must exist`);
    assert.ok(ovA.focuses.length >= 2, `${sid}: chart A must extract >= 2 focuses`);
    assert.ok(ovB.focuses.length >= 2, `${sid}: chart B must extract >= 2 focuses`);
    assert.notDeepEqual(
      ovA.focuses.map((f) => f.label),
      ovB.focuses.map((f) => f.label),
      `${sid}: chart swap must produce distinct real focuses`
    );

    // Every focus has offline vernacular summary, actualBasis, glossaryTerms, and attachPayload
    for (const f of [...ovA.focuses, ...ovB.focuses]) {
      assert.ok(f.vernacularSummary.length >= 16, `${sid}/${f.id}: missing vernacularSummary`);
      assert.ok(f.actualBasis.length >= 1, `${sid}/${f.id}: missing actualBasis`);
      assert.ok(f.glossaryTerms.length >= 1, `${sid}/${f.id}: missing offline glossaryTerms`);
      assert.equal(f.attachPayload.kind, "chart_factor");
      assert.equal(f.attachPayload.moduleId, sid);
    }

    // 2. Same-chart question swap dynamically shifts focus order / relevance without re-casting
    const qCareer = extractGuidedPilotOverview(sid, chartA, "我最近工作晋升和事业发展怎么样？");
    const qLove = extractGuidedPilotOverview(sid, chartA, "我想看看感情婚姻和伴侣互动");
    const qWealth = extractGuidedPilotOverview(sid, chartA, "最近财运收入和投资理财机会如何？");
    assert.ok(qCareer && qLove && qWealth);
    assert.equal(qCareer.questionIntent, "career");
    assert.equal(qLove.questionIntent, "relationship");
    assert.equal(qWealth.questionIntent, "wealth");

    const sigCareer = qCareer.focuses.map((f) => `${f.id}|${f.questionRelevanceNote || ""}`).join(";");
    const sigLove = qLove.focuses.map((f) => `${f.id}|${f.questionRelevanceNote || ""}`).join(";");
    const sigWealth = qWealth.focuses.map((f) => `${f.id}|${f.questionRelevanceNote || ""}`).join(";");
    assert.ok(
      sigCareer !== sigLove || sigCareer !== sigWealth,
      `${sid}: changing user question on same chart must shift dynamic focus priority or relevance notes`
    );

    // 3. Empty chart MUST return 0 focuses and honest emptyChartNotice (zero fabricated focuses!)
    const ovEmpty = extractGuidedPilotOverview(sid, {}, "请看事业与财运");
    assert.ok(ovEmpty);
    assert.equal(ovEmpty.focuses.length, 0, `${sid}: empty chart must return 0 focuses`);
    assert.ok(ovEmpty.emptyChartNotice && ovEmpty.emptyChartNotice.includes("无据不编"));
  }
  } finally {
    env.reset();
  }
});

test("V5-S6-C1-REG-02: Grounded classic locator separates verbatim public-domain originals vs compiled digests and handles no-match honestly across all 6 pilots", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    // 1. Chinese pilots (bazi, ziwei, liuyao-divination, qimen-forecast) locate real verbatim full-book excerpts
    for (const sid of ["bazi", "ziwei", "liuyao-divination", "qimen-forecast"] as const) {
      const [chartA] = await buildTwoDistinctCharts(sid);
      const ov = extractGuidedPilotOverview(sid, chartA, "我想了解事业发展");
      assert.ok(ov && ov.focuses.length > 0);
      const details = await Promise.all(
        ov.focuses.slice(0, 3).map((f) => resolveGuidedPilotFocusDetail(f, chartA, "我想了解事业发展"))
      );
      assert.ok(
        details.some((d) => d.hasVerbatimOriginal && d.fullBookExcerpts.length > 0),
        `${sid}: at least one top focus must locate real verbatim full-book excerpt`
      );
      // Ziwei & Qimen partial books must never claim fake 全本 tags
      if (sid === "ziwei") {
        for (const d of details) {
          for (const ex of d.fullBookExcerpts) {
            if (ex.bookId === "ziweiquanshu") {
              assert.equal(ex.provenanceTag, "公版部分卷目原文·已标缺");
            }
          }
        }
      }
    }

    // 2. Western Astro & Tarot MUST have hasVerbatimOriginal=false & 0 fullBookExcerpts (compiled digests only!)
    for (const sid of ["western-astro", "tarot"] as const) {
      const [chartA] = await buildTwoDistinctCharts(sid);
      const ov = extractGuidedPilotOverview(sid, chartA, "请看近期感情互动");
      assert.ok(ov && ov.focuses.length > 0);
      const detail = await resolveGuidedPilotFocusDetail(ov.focuses[0], chartA, "请看近期感情互动");
      assert.equal(detail.hasVerbatimOriginal, false, `${sid} must NOT claim verbatim primary ancient text`);
      assert.equal(detail.fullBookExcerpts.length, 0, `${sid} must NOT attach Chinese full-text books`);
      assert.ok(detail.compiledDigests.length > 0, `${sid} should match its own compiled reference digests`);
      assert.ok(detail.noMatchNotice?.includes("体系整理词条与译介释义"));
    }

    // 3. Synthetic unmatched focus returns matched=false & honest noMatchNotice (zero fallback padding)
    const bogusFocus: GuidedPilotFocus = {
      id: "bogus_focus_xyz",
      skillId: "bazi",
      category: "测试无匹配",
      label: "不存在的企鹅坐标词条XYZ",
      vernacularTitle: "无匹配测试",
      vernacularSummary: "用于验证无匹配时绝不强凑引文。",
      priority: 1,
      questionIntent: "general",
      actualBasis: [{ fieldPath: "test", label: "测试", value: "不存在的企鹅坐标词条XYZ" }],
      glossaryTerms: [],
      searchTerms: ["不存在的企鹅坐标词条XYZ"],
      hasLocalVerbatimBooks: true,
      provenanceBoundaryNote: "无匹配不硬配",
      attachPayload: {
        id: "pilot_focus_bogus",
        kind: "chart_factor",
        label: "无匹配测试",
        detail: "无匹配测试",
        moduleId: "bazi",
      },
    };
    const noHit = await resolveGuidedPilotFocusDetail(bogusFocus, {}, "不存在的企鹅坐标词条XYZ");
    assert.equal(noHit.matched, false);
    assert.equal(noHit.fullBookExcerpts.length, 0);
    assert.equal(noHit.verifiedOriginals.length, 0);
    assert.equal(noHit.compiledDigests.length, 0);
    assert.ok(noHit.noMatchNotice?.includes("宁缺勿滥"));
  } finally {
    env.reset();
  }
});

test("V5-S6-C1-REG-03: Selecting & canceling focuses/citations syncs cleanly to copied prompt, built-in AI interpret, and built-in followup while preserving 100% default 174-baseline parity", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    const [baziChart] = await buildTwoDistinctCharts("bazi");
    const q = "我想了解事业发展与晋升机会";
    const ov = extractGuidedPilotOverview("bazi", baziChart, q);
    assert.ok(ov && ov.focuses.length >= 2);
    const focus1 = ov.focuses[0];
    const focusDetail = await resolveGuidedPilotFocusDetail(focus1, baziChart, q);
    const firstExcerpt = focusDetail.fullBookExcerpts[0];
    assert.ok(firstExcerpt, "Expected verifiable Bazi excerpt");
    const quoteItem = formatPilotExcerptAttachItem(firstExcerpt);

    // 1. Default (0 attachedItems): baseline prompt & followup contain NO user-selected blocks
    const basePrompt = await buildUnifiedPrompt({
      skillId: "bazi",
      skillName: "四柱八字（问真细盘）",
      question: q,
      contextJson: baziChart,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
      attachedItems: [],
    });
    assert.equal(basePrompt.fullStandalonePrompt.includes("【用户点选的盘面分析重点"), false);
    assert.equal(basePrompt.fullStandalonePrompt.includes("【用户自选附带的古籍原文"), false);

    // 2. Attach BOTH focus1 + quoteItem -> reflected in Copied Prompt, Built-in AI Interpret, AND Built-in Followup!
    const attachedBoth = [focus1.attachPayload, quoteItem];
    const withBothPrompt = await buildUnifiedPrompt({
      skillId: "bazi",
      skillName: "四柱八字（问真细盘）",
      question: q,
      contextJson: baziChart,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
      attachedItems: attachedBoth,
    });
    assert.ok(withBothPrompt.fullStandalonePrompt.includes(focus1.attachPayload.label));
    assert.ok(withBothPrompt.fullStandalonePrompt.includes(quoteItem.label));
    // Mandatory strict qualifiers preserved (verified via 9-step qualifier contract)
    assert.equal(withBothPrompt.nineStepCheck?.allPassed, true);
    assert.ok(/严格/.test(withBothPrompt.fullStandalonePrompt));
    assert.ok(/严禁/.test(withBothPrompt.fullStandalonePrompt));
    assert.ok(/必须/.test(withBothPrompt.fullStandalonePrompt));

    const aiInterpret = await resolveBuiltinAiSendPayload({
      skillId: "bazi",
      skillName: "四柱八字（问真细盘）",
      question: q,
      contextJson: baziChart,
      tone: "balanced",
      transitDate: FIXED_DATE,
      attachedItems: attachedBoth,
    });
    assert.equal(aiInterpret.previewText, withBothPrompt.fullStandalonePrompt);

    const aiFollowupWithBoth = await resolveBuiltinFollowupPayload({
      skillId: "bazi",
      contextJson: baziChart,
      history: [],
      message: "请结合刚才选的重点再解释一下",
      tone: "balanced",
      originalQuestion: q,
      transitDate: FIXED_DATE,
      attachedItems: attachedBoth,
    });
    assert.ok(aiFollowupWithBoth.userPrompt.includes("【用户选定分析重点与引文依据"));
    assert.ok(aiFollowupWithBoth.userPrompt.includes(focus1.attachPayload.label));
    assert.ok(aiFollowupWithBoth.userPrompt.includes(quoteItem.label));

    // 3. Cancel focus1 (keep quoteItem only) -> focus1 removed from ALL 3 channels cleanly!
    const onlyQuote = [quoteItem];
    const afterCancelPrompt = await buildUnifiedPrompt({
      skillId: "bazi",
      skillName: "四柱八字（问真细盘）",
      question: q,
      contextJson: baziChart,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
      attachedItems: onlyQuote,
    });
    assert.equal(afterCancelPrompt.fullStandalonePrompt.includes(focus1.attachPayload.label), false);
    assert.ok(afterCancelPrompt.fullStandalonePrompt.includes(quoteItem.label));

    const afterCancelFollowup = await resolveBuiltinFollowupPayload({
      skillId: "bazi",
      contextJson: baziChart,
      history: [],
      message: "请结合引文再说明",
      tone: "balanced",
      originalQuestion: q,
      transitDate: FIXED_DATE,
      attachedItems: onlyQuote,
    });
    assert.equal(afterCancelFollowup.userPrompt.includes(focus1.attachPayload.label), false);
    assert.ok(afterCancelFollowup.userPrompt.includes(quoteItem.label));

    // 4. Default (no-selection) 174-matrix remains 100% byte-for-byte identical to baseline!
    const saved = JSON.parse(
      fs.readFileSync(path.join(ROOT, "tests/baseline/v5_174_prompt_baseline.json"), "utf8")
    ) as { matrix_sha256: string };
    const matrix = await runDeterministic174Matrix();
    assert.equal(
      sha256Text(stableStringify(matrix)),
      saved.matrix_sha256,
      "S6-C.1 MUST NOT drift the default (no-selection) 174-prompt baseline"
    );
  } finally {
    env.reset();
  }
});
