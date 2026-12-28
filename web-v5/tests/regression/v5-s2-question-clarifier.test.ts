import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import {
  buildClarifiedQuestion,
  CLARIFY_MAX_ROUNDS,
  computeClarificationRounds,
  extractExplicitSlots,
  inferQuestionCategory,
} from "../../src/services/questionClarifier.ts";
import { buildUnifiedPrompt } from "../../src/services/promptBuilder.ts";
import { isShortTermSingleQuestion, resolvePromptCapabilities } from "../../src/services/promptEnhancements.ts";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine.ts";
import { castDivinationOffline } from "../../src/engines/divinationEngine.ts";
import {
  clearQuestionDraft,
  loadQuestionDraft,
  saveQuestionDraft,
} from "../../src/storage.ts";
import type { GuideQuestionCategoryId } from "../../src/types.ts";

const ROOT = process.cwd();

test("V5-S2-REG-01: All 6 question scenarios generate <= 2 offline clarification rounds with valid options and custom input", () => {
  const vagueSamples: Array<{ cat: GuideQuestionCategoryId; text: string }> = [
    { cat: "love", text: "最近感情有点迷茫" },
    { cat: "career", text: "最近工作很不顺" },
    { cat: "immediate", text: "眼前有件事拿不定主意" },
    { cat: "self", text: "想更了解自己一点" },
    { cat: "social", text: "最近人际相处挺累的" },
    { cat: "date", text: "近期想挑个好日子办事" },
  ];

  for (const sample of vagueSamples) {
    assert.equal(inferQuestionCategory(sample.text, null), sample.cat, `Category inference failed for ${sample.text}`);
    const plan = computeClarificationRounds(sample.text, sample.cat, {});
    assert.ok(
      plan.rounds.length >= 1 && plan.rounds.length <= CLARIFY_MAX_ROUNDS,
      `${sample.cat} must have 1..2 rounds, got ${plan.rounds.length}`
    );
    for (const r of plan.rounds) {
      assert.ok(r.options.length >= 3, `${sample.cat} round ${r.roundIndex} needs >=3 options`);
      assert.equal(r.allowCustom, true, `${sample.cat} round ${r.roundIndex} must allow custom input`);
      assert.ok(r.title.trim().length >= 6);
    }
  }
});

test("V5-S2-REG-02: Same work confusion splits into Short-Term Interview vs Long-Term Career and propagates into actual report prompts", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    const opening = "最近工作很不顺";

    // Branch A: Short-term interview
    const round1Plan = computeClarificationRounds(opening, "career", {});
    assert.equal(round1Plan.rounds.length, 2);
    assert.equal(round1Plan.rounds[0].slot, "goal");
    assert.ok(round1Plan.rounds[0].options.some((o) => o.code === "career_interview"));
    assert.ok(round1Plan.rounds[0].options.some((o) => o.code === "career_compare"));
    assert.ok(round1Plan.rounds[0].options.some((o) => o.code === "career_long_term"));
    assert.ok(round1Plan.rounds[0].options.some((o) => o.code === "career_social"));

    const interviewAnswers = {
      goal: { value: "近期面试与反馈", code: "career_interview", source: "selected" as const },
      timeRange: { value: "几天内 / 本周至下周", code: "immediate_days", source: "selected" as const },
    };
    const interviewRound2Plan = computeClarificationRounds(opening, "career", {
      goal: interviewAnswers.goal,
    });
    assert.equal(interviewRound2Plan.rounds.length, 2);
    assert.equal(interviewRound2Plan.rounds[1].slot, "timeRange");

    const interviewResult = buildClarifiedQuestion({
      originalQuestion: opening,
      explicitCategory: "career",
      answers: interviewAnswers,
      askedRounds: 2,
    });
    assert.equal(interviewResult.originalQuestion, opening);
    assert.equal(interviewResult.track, "short_event");
    assert.equal(interviewResult.timeHorizon, "immediate_days");
    assert.equal(interviewResult.subjectType, "specific_event");
    assert.ok(interviewResult.confirmedQuestion.includes(opening));
    assert.ok(interviewResult.confirmedQuestion.includes("近期面试"));
    assert.ok(interviewResult.confirmedQuestion.includes("本周至下周"));
    assert.equal(isShortTermSingleQuestion(interviewResult.confirmedQuestion), true);

    // Branch B: Long-term career direction (from the EXACT SAME opening!)
    const longCareerAnswers = {
      goal: { value: "未来几年长期职业方向", code: "career_long_term", source: "selected" as const },
      background: { value: "适合的行业与岗位类型", code: "long_fit_industry", source: "selected" as const },
    };
    const longRound2Plan = computeClarificationRounds(opening, "career", {
      goal: longCareerAnswers.goal,
    });
    assert.equal(longRound2Plan.rounds.length, 2);
    assert.equal(longRound2Plan.rounds[1].slot, "background");

    const longResult = buildClarifiedQuestion({
      originalQuestion: opening,
      explicitCategory: "career",
      answers: longCareerAnswers,
      askedRounds: 2,
    });
    assert.equal(longResult.originalQuestion, opening);
    assert.equal(longResult.track, "long_personal");
    assert.equal(longResult.timeHorizon, "long_multi_year");
    assert.equal(longResult.subjectType, "self");
    assert.ok(longResult.confirmedQuestion.includes(opening));
    assert.ok(longResult.confirmedQuestion.includes("未来几年长期职业方向"));
    assert.ok(longResult.materialNotes.some((n) => n.includes("勿擅自填入正午")));
    assert.equal(isShortTermSingleQuestion(longResult.confirmedQuestion), false);

    // Zero S3 auto-recommendation leakage in both results
    for (const res of [interviewResult, longResult]) {
      const joinedNotes = res.materialNotes.join("\n");
      assert.ok(!/推荐首选|首选推荐|为您推荐|系统推荐/.test(joinedNotes), "S2 must NOT simulate S3 recommendation");
    }

    // Verify actual report prompts respect the split!
    const liuyaoCtx = castDivinationOffline({
      skill_id: "liuyao-divination",
      question: interviewResult.confirmedQuestion,
    }).contextJson;
    const liuyaoPrompt = await buildUnifiedPrompt({
      skillId: "liuyao-divination",
      skillName: "六爻纳甲占卜",
      question: interviewResult.confirmedQuestion,
      contextJson: liuyaoCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
    });
    assert.ok(liuyaoPrompt.fullStandalonePrompt.includes(interviewResult.confirmedQuestion));
    assert.ok(!liuyaoPrompt.fullStandalonePrompt.includes("领域深度解析"));
    assert.ok(!liuyaoPrompt.fullStandalonePrompt.includes("距今前后 5 年"));

    const baziCtx = calculateBaziZiweiOffline({
      solar_date: "1992-05-18",
      time_str: "10:30",
      longitude: 116.4074,
      gender: "male",
      use_true_solar_time: true,
    }).contextJson;
    const capInterviewOnBazi = resolvePromptCapabilities("bazi", { bazi: baziCtx.bazi }, {
      anchorYear: 2026,
      question: interviewResult.confirmedQuestion,
    });
    assert.equal(capInterviewOnBazi.defaultFiveYearTrend, false, "Short-term interview question defaults 5-year OFF on Bazi");

    const capLongOnBazi = resolvePromptCapabilities("bazi", { bazi: baziCtx.bazi }, {
      anchorYear: 2026,
      question: longResult.confirmedQuestion,
    });
    assert.equal(capLongOnBazi.defaultFiveYearTrend, true, "Long-term career question enables 5-year on valid Bazi");

    const baziLongPrompt = await buildUnifiedPrompt({
      skillId: "bazi",
      skillName: "四柱八字（问真细盘）",
      question: longResult.confirmedQuestion,
      contextJson: { bazi: baziCtx.bazi },
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
    });
    assert.ok(baziLongPrompt.fullStandalonePrompt.includes(longResult.confirmedQuestion));
    assert.ok(baziLongPrompt.fullStandalonePrompt.includes("距今前后 5 年"));
  } finally {
    env.reset();
  }
});

test("V5-S2-REG-03: Already-explicit questions skip redundant rounds; unsure/skip/edit preserve original words without fabrication", () => {
  // 1. Fully explicit question -> 0 clarification rounds!
  const explicitQ = "我上周参加了技术面试，想了解下周能否拿到二面通知，以及我能提前做什么准备？";
  const ext = extractExplicitSlots(explicitQ, null);
  assert.equal(ext.categoryId, "career");
  assert.ok(ext.skippedExplicitSlots.includes("goal"));
  assert.ok(ext.skippedExplicitSlots.includes("timeRange"));
  assert.ok(ext.skippedExplicitSlots.includes("background"));

  const explicitPlan = computeClarificationRounds(explicitQ, null, {});
  assert.equal(explicitPlan.rounds.length, 0, "Already-explicit question must skip all clarification rounds");

  const explicitRes = buildClarifiedQuestion({
    originalQuestion: explicitQ,
    answers: {},
    askedRounds: 0,
  });
  assert.equal(explicitRes.originalQuestion, explicitQ);
  assert.equal(explicitRes.confirmedQuestion, explicitQ);
  assert.equal(explicitRes.track, "short_event");
  assert.equal(explicitRes.askedRounds, 0);

  // 2. Partially explicit question -> skips goal & subject, asks ONLY 1 round (timeRange)
  const partialQ = "我们两个人最近沟通总起冲突，想看相处差异";
  const partialPlan = computeClarificationRounds(partialQ, "love", {});
  assert.equal(partialPlan.rounds.length, 1, "Partially explicit question should only ask missing timeRange");
  assert.equal(partialPlan.rounds[0].slot, "timeRange");
  assert.ok(partialPlan.extraction.skippedExplicitSlots.includes("goal"));
  assert.ok(partialPlan.extraction.skippedExplicitSlots.includes("subject"));

  // 3. Unsure & Skip negative case -> NEVER fabricates facts, preserves original words verbatim
  const vagueQ = "最近心里有点乱，暂时说不清具体问什么";
  const unsureRes = buildClarifiedQuestion({
    originalQuestion: vagueQ,
    explicitCategory: "immediate",
    answers: {
      goal: { value: "不确定", code: "unsure", source: "unsure" },
      timeRange: { value: "已跳过", code: "skipped", source: "skipped" },
    },
    askedRounds: 2,
  });
  assert.equal(unsureRes.originalQuestion, vagueQ);
  assert.equal(unsureRes.confirmedQuestion, vagueQ, "Unsure/skipped answers must NEVER append fabricated text");
  assert.equal(unsureRes.track, "unsure");
  assert.equal(unsureRes.timeHorizon, "skipped");

  // 4. User manual edit on confirm keeps originalQuestion intact while honoring edited confirmedQuestion
  const editedText = "我上周参加了产品面试，想了解下周收到录用反馈的关键条件";
  const editedRes = buildClarifiedQuestion({
    originalQuestion: "最近工作很不顺",
    explicitCategory: "career",
    answers: {
      goal: { value: "近期面试与反馈", code: "career_interview", source: "selected" },
    },
    askedRounds: 1,
    editedConfirmedQuestion: editedText,
  });
  assert.equal(editedRes.originalQuestion, "最近工作很不顺");
  assert.equal(editedRes.confirmedQuestion, editedText);
});

test("V5-S2-REG-04: S2 clarified question & progress persist cleanly inside shushu_v5_question_draft without touching V4", () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    env.storage.setItem("shushu_v4_settings", JSON.stringify({ sentinel: "v4-clean" }));
    const clarified = buildClarifiedQuestion({
      originalQuestion: "最近工作很不顺",
      explicitCategory: "career",
      answers: {
        goal: { value: "近期面试与反馈", code: "career_interview", source: "selected" },
        timeRange: { value: "几天内 / 本周至下周", code: "immediate_days", source: "selected" },
      },
      askedRounds: 2,
    });
    saveQuestionDraft({
      text: "最近工作很不顺",
      categoryId: "career",
      clarified,
      clarifyProgress: {
        originalQuestion: "最近工作很不顺",
        categoryId: "career",
        roundIndex: 2,
        answers: {
          goal: { value: "近期面试与反馈", code: "career_interview", source: "selected" },
          timeRange: { value: "几天内 / 本周至下周", code: "immediate_days", source: "selected" },
        },
        customNotes: {},
        updatedAt: new Date().toISOString(),
      },
    });

    const loaded = loadQuestionDraft();
    assert.equal(loaded.text, "最近工作很不顺");
    assert.equal(loaded.clarified?.track, "short_event");
    assert.equal(loaded.clarified?.confirmedQuestion, clarified.confirmedQuestion);
    assert.equal(loaded.clarifyProgress?.roundIndex, 2);
    assert.equal(env.storage.getItem("shushu_v4_settings"), JSON.stringify({ sentinel: "v4-clean" }));

    const cleared = clearQuestionDraft();
    assert.equal(cleared.text, "");
    assert.equal(cleared.clarified, undefined);
    assert.equal(cleared.clarifyProgress, undefined);
  } finally {
    env.reset();
  }
});
