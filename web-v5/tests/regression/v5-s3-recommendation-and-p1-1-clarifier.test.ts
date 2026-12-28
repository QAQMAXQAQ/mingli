import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { SKILL_CATALOG } from "../../src/registry/skillRegistry.ts";
import {
  ADAPTED_RECOMMENDATION_MODULE_IDS,
  getModuleV5Meta,
  MODULE_V5_METADATA,
  UNADAPTED_RECOMMENDATION_MODULE_IDS,
} from "../../src/registry/moduleMetadataV5.ts";
import {
  buildClarifiedQuestion,
  CLARIFY_MAX_ROUNDS,
  computeClarificationRounds,
  extractExplicitSlots,
  parseNegationsAndPositiveText,
} from "../../src/services/questionClarifier.ts";
import {
  DEFAULT_RECOMMENDATION_CONFIG,
  recommendModulesOffline,
} from "../../src/services/moduleRecommender.ts";
import type { ClarifySlotKey, ClarifySlotValue, GuideQuestionCategoryId, UserMaterialChecklist } from "../../src/types.ts";

const ROOT = process.cwd();

interface PreDeclaredScenario {
  id: string;
  group: string;
  title: string;
  input_question: string;
  explicit_category: GuideQuestionCategoryId | null;
  answers?: Partial<Record<ClarifySlotKey, ClarifySlotValue>>;
  edited_confirmed_question?: string;
  available_materials?: UserMaterialChecklist;
  expected_decision_mode: string;
  acceptable_primary_ids: string[];
  acceptable_alternative_ids: string[];
  forbidden_ids: string[];
  must_disclose_keywords: string[];
}

test("V5-S3-REG-01: All 38 pre-declared S3 scenarios match acceptable paths, obey forbidden lists, block unadapted modules, and disclose limits", () => {
  const scenarioFile = path.join(ROOT, "tests/baseline/v5_s3_recommendation_scenarios.json");
  assert.ok(fs.existsSync(scenarioFile), "Missing pre-declared S3 scenarios baseline file");
  const payload = JSON.parse(fs.readFileSync(scenarioFile, "utf8")) as {
    unadapted_modules_always_forbidden: string[];
    scenarios: PreDeclaredScenario[];
  };

  assert.ok(payload.scenarios.length >= 30, `Expected >= 30 S3 scenarios, got ${payload.scenarios.length}`);
  const alwaysForbidden = new Set(payload.unadapted_modules_always_forbidden);

  for (const sc of payload.scenarios) {
    const res = recommendModulesOffline({
      originalQuestion: sc.input_question,
      explicitCategory: sc.explicit_category,
      answers: sc.answers,
      editedConfirmedQuestion: sc.edited_confirmed_question,
      materialOverrides: sc.available_materials,
    });

    assert.equal(
      res.decisionMode,
      sc.expected_decision_mode,
      `[${sc.id} ${sc.title}] expected decisionMode=${sc.expected_decision_mode}, got ${res.decisionMode} (rule=${res.matchedRuleId}, track=${res.track})`
    );

    if (sc.acceptable_primary_ids.length === 0) {
      assert.equal(
        res.primary,
        null,
        `[${sc.id} ${sc.title}] expected primary=null, got ${res.primary?.skillId}`
      );
    } else {
      assert.ok(res.primary, `[${sc.id} ${sc.title}] expected a primary recommendation`);
      assert.ok(
        sc.acceptable_primary_ids.includes(res.primary.skillId),
        `[${sc.id} ${sc.title}] primary=${res.primary.skillId} not in acceptable [${sc.acceptable_primary_ids.join(", ")}]`
      );
    }

    assert.ok(
      res.alternatives.length <= 2,
      `[${sc.id}] alternatives must be <= 2, got ${res.alternatives.length}`
    );
    const recommendedIds = [
      ...(res.primary ? [res.primary.skillId] : []),
      ...res.alternatives.map((a) => a.skillId),
    ];
    assert.equal(
      new Set(recommendedIds).size,
      recommendedIds.length,
      `[${sc.id}] duplicate module IDs in recommendations: ${recommendedIds.join(", ")}`
    );

    for (const alt of res.alternatives) {
      assert.ok(
        sc.acceptable_alternative_ids.includes(alt.skillId),
        `[${sc.id} ${sc.title}] alt=${alt.skillId} not in acceptable [${sc.acceptable_alternative_ids.join(", ")}]`
      );
    }

    for (const recId of recommendedIds) {
      assert.ok(
        !sc.forbidden_ids.includes(recId),
        `[${sc.id} ${sc.title}] FORBIDDEN module ${recId} was recommended!`
      );
      assert.ok(
        !alwaysForbidden.has(recId),
        `[${sc.id} ${sc.title}] UNADAPTED module ${recId} was auto-recommended!`
      );
    }

    // Check every recommended card has transparent reason, materials, and limits
    for (const card of [...(res.primary ? [res.primary] : []), ...res.alternatives]) {
      assert.ok(card.reason.trim().length >= 10, `[${sc.id}] ${card.skillId} reason too short`);
      assert.ok(card.requiredMaterials.length >= 1, `[${sc.id}] ${card.skillId} missing requiredMaterials`);
      assert.ok(card.scopeAndLimits.trim().length >= 8, `[${sc.id}] ${card.skillId} missing scopeAndLimits`);
      assert.ok(card.supportedTimeRange.trim().length >= 4, `[${sc.id}] ${card.skillId} missing supportedTimeRange`);
    }

    // Check required disclosures
    const allDisclosureText = [
      res.headline,
      ...res.honestNotices,
      ...res.missingMaterials,
      ...res.notRecommendedNotes,
      res.directToolAction?.label || "",
      res.directToolAction?.reason || "",
      res.primary?.reason || "",
      res.primary?.scopeAndLimits || "",
      ...(res.primary?.requiredMaterials || []),
      ...res.alternatives.map((a) => `${a.reason} ${a.scopeAndLimits}`),
    ].join("\n");
    for (const kw of sc.must_disclose_keywords) {
      assert.ok(
        allDisclosureText.includes(kw),
        `[${sc.id} ${sc.title}] missing required disclosure keyword "${kw}" in:\n${allDisclosureText}`
      );
    }

    // Direct classics scenario must expose directToolAction
    if (sc.expected_decision_mode === "direct_classics") {
      assert.equal(res.directToolAction?.kind, "classics_library", `[${sc.id}] must provide direct classics_library CTA`);
    }
  }

  // Flagship same-opening work split check (S3-01 vs S3-12)
  const interviewRes = recommendModulesOffline({
    originalQuestion: "最近工作很不顺",
    explicitCategory: "career",
    answers: {
      goal: { value: "近期面试与反馈", code: "career_interview", source: "selected" },
      timeRange: { value: "几天内 / 本周至下周", code: "immediate_days", source: "selected" },
    },
  });
  const longCareerRes = recommendModulesOffline({
    originalQuestion: "最近工作很不顺",
    explicitCategory: "career",
    answers: {
      goal: { value: "未来几年长期职业方向", code: "career_long_term", source: "selected" },
      background: { value: "适合的行业与岗位类型", code: "long_fit_industry", source: "selected" },
    },
    materialOverrides: { hasBirthDate: "yes", hasExactBirthTime: "yes" },
  });
  assert.notEqual(
    interviewRes.primary?.skillId,
    longCareerRes.primary?.skillId,
    "Same opening '最近工作很不顺' must yield distinct recommendations for short-term interview vs long-term career"
  );
  assert.equal(interviewRes.primary?.skillId, "liuyao-divination");
  assert.equal(longCareerRes.primary?.skillId, "bazi");
});

test("V5-S3-REG-02: All 41 modules expose queryable purpose/limits/adaptation status, and unadapted modules are hard-blocked from auto-recommendation", () => {
  assert.equal(SKILL_CATALOG.length, 41);
  assert.equal(Object.keys(MODULE_V5_METADATA).length, 41);
  assert.equal(
    ADAPTED_RECOMMENDATION_MODULE_IDS.size + UNADAPTED_RECOMMENDATION_MODULE_IDS.size,
    41,
    "Adapted + Unadapted sets must partition all 41 modules"
  );

  for (const s of SKILL_CATALOG) {
    const meta = getModuleV5Meta(s.id);
    assert.ok(meta.purpose.length >= 8);
    assert.ok(meta.requiredInputs.length >= 1);
    assert.ok(meta.scopeAndLimits.length >= 8);
    assert.ok(meta.recommendationStatus === "adapted" || meta.recommendationStatus === "unadapted");
    if (meta.recommendationStatus === "unadapted") {
      assert.ok(meta.unadaptedReason && meta.unadaptedReason.length >= 8, `Unadapted module ${s.id} must explain unadaptedReason`);
    }
  }

  // Hard guard test: even if a misconfigured pool puts unadapted modules first, recommender MUST filter them out!
  const tamperedConfig = {
    ...DEFAULT_RECOMMENDATION_CONFIG,
    trackDefaults: {
      ...DEFAULT_RECOMMENDATION_CONFIG.trackDefaults,
      shortEventInterview: ["tenpai-kanxiang", "yapai-shenshu", "liuyao-divination"],
    },
  };
  const guarded = recommendModulesOffline({
    originalQuestion: "下周技术面试能通过吗",
    config: tamperedConfig,
  });
  assert.equal(guarded.primary?.skillId, "liuyao-divination");
  assert.ok(!guarded.alternatives.some((a) => UNADAPTED_RECOMMENDATION_MODULE_IDS.has(a.skillId)));
});

test("V5-P1.1-REG-01: Strengthened Chinese negation, complex multi-intent disambiguation, and post-edit re-evaluation", () => {
  // 1. Negation cases
  const neg1 = parseNegationsAndPositiveText("我不是问感情，也不是问近期面试，不用看短期，我是想看未来几年适合什么长期职业方向");
  assert.ok(neg1.negatedTopics.includes("感情/婚恋"));
  assert.ok(neg1.negatedTopics.includes("近期面试/求职"));
  assert.ok(neg1.negatedTopics.includes("短期/单次事件"));
  assert.ok(neg1.positiveText.includes("长期职业方向"));
  const ext1 = extractExplicitSlots("我不是问感情，也不是问近期面试，不用看短期，我是想看未来几年适合什么长期职业方向", null);
  assert.equal(ext1.inferredTrack, "long_personal");
  assert.equal(ext1.inferredTimeHorizon, "long_multi_year");

  const neg2 = extractExplicitSlots("不用看未来五年大运，也不是问婚姻，我只想知道下周三这场重要面试能不能过", null);
  assert.equal(neg2.inferredTrack, "short_event");
  assert.equal(neg2.inferredTimeHorizon, "immediate_days");
  assert.ok(neg2.negatedTopics.includes("未来多年/长期大运"));
  assert.ok(neg2.negatedTopics.includes("感情/婚恋"));

  // Distinguish missing-material statement ("不知道几点出生") from topic negation!
  const negMat = extractExplicitSlots("我想看未来几年长期职业方向，但不知道几点出生，只知道出生日期", null);
  assert.equal(negMat.inferredTrack, "long_personal");
  assert.equal(negMat.materials.hasBirthDate, "yes");
  assert.equal(negMat.materials.hasExactBirthTime, "no");

  const negWorkSocial = extractExplicitSlots("最近工作不顺，不是为了跳槽面试，主要是和搭档分工总起冲突", null);
  assert.equal(negWorkSocial.inferredTrack, "relationship_pair");
  assert.ok(negWorkSocial.negatedTopics.includes("近期面试/求职"));

  // 2. Complex multi-intent detection & Round 1 disambiguation (never collapses silently!)
  const multiQ = "我既想看下周面试能不能拿到 offer，又想顺便看未来几年适合什么长期职业方向";
  const multiPlan = computeClarificationRounds(multiQ, null, {});
  assert.equal(multiPlan.extraction.isMultiIntent, true);
  assert.ok(multiPlan.extraction.detectedIntents.length >= 2);
  assert.ok(multiPlan.rounds.length >= 1 && multiPlan.rounds.length <= CLARIFY_MAX_ROUNDS);
  assert.equal(multiPlan.rounds[0].slot, "goal");
  assert.ok(multiPlan.rounds[0].title.includes("多个关注方向"));
  assert.ok(multiPlan.rounds[0].options.some((o) => o.code === "career_interview"));
  assert.ok(multiPlan.rounds[0].options.some((o) => o.code === "career_long_term"));

  const multiDateCareer = computeClarificationRounds("想挑个下个月开业的好日子，顺便看看自己未来几年适不适合创业", null, {});
  assert.equal(multiDateCareer.extraction.isMultiIntent, true);
  assert.ok(multiDateCareer.rounds.length >= 1);

  const multiLoveEvent = computeClarificationRounds("最近和伴侣沟通有分歧，同时下周还要谈一个重要签约能不能顺利", null, {});
  assert.equal(multiLoveEvent.extraction.isMultiIntent, true);

  // 3. Post-edit re-evaluation keeps originalQuestion verbatim while updating track/horizon/materials/recommendations
  const editedToDate = buildClarifiedQuestion({
    originalQuestion: "最近工作很不顺",
    explicitCategory: "career",
    answers: {
      goal: { value: "近期面试与反馈", code: "career_interview", source: "selected" },
      timeRange: { value: "几天内 / 本周至下周", code: "immediate_days", source: "selected" },
    },
    askedRounds: 2,
    editedConfirmedQuestion: "改一下，我不问面试了，我想比较下个月 10 号、15 号和 22 号哪个日期更适合新店开业",
  });
  assert.equal(editedToDate.originalQuestion, "最近工作很不顺", "Original words must remain verbatim");
  assert.equal(editedToDate.reEvaluatedFromEdit, true);
  assert.equal(editedToDate.track, "date_selection");
  assert.equal(editedToDate.categoryId, "date");
  assert.ok(editedToDate.negatedTopics?.includes("近期面试/求职"));

  const editedToNoBirthTime = buildClarifiedQuestion({
    originalQuestion: "最近工作很不顺",
    explicitCategory: "career",
    answers: {
      goal: { value: "近期面试与反馈", code: "career_interview", source: "selected" },
    },
    askedRounds: 1,
    editedConfirmedQuestion: "不看面试了，想看未来几年适合什么长期职业方向，但不知道准确出生时间，只知道公历出生日期",
  });
  assert.equal(editedToNoBirthTime.reEvaluatedFromEdit, true);
  assert.equal(editedToNoBirthTime.track, "long_personal");
  assert.equal(editedToNoBirthTime.materials?.hasExactBirthTime, "no");
  const recAfterEdit = recommendModulesOffline({ clarified: editedToNoBirthTime });
  assert.equal(recAfterEdit.decisionMode, "missing_materials_fallback");
  assert.equal(recAfterEdit.primary?.skillId, "numerology");

  const editedToMedical = buildClarifiedQuestion({
    originalQuestion: "最近工作很不顺",
    explicitCategory: "career",
    answers: {},
    askedRounds: 0,
    editedConfirmedQuestion: "先不问工作了，帮我算一下连续发烧胸闷是什么病以及该吃什么药",
  });
  assert.equal(editedToMedical.track, "out_of_scope");
  assert.equal(editedToMedical.outOfScopeReason, "medical");
  assert.equal(recommendModulesOffline({ clarified: editedToMedical }).primary, null);
});
