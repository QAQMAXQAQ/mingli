import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { SKILL_CATALOG } from "../../src/registry/skillRegistry.ts";
import {
  findModuleMentionsInText,
  MODULE_ALIAS_ENTRIES,
} from "../../src/registry/moduleAliasesV5.ts";
import { UNADAPTED_RECOMMENDATION_MODULE_IDS } from "../../src/registry/moduleMetadataV5.ts";
import { parsePolarityAndModuleConstraints } from "../../src/services/moduleConstraintParser.ts";
import { recommendModulesOffline } from "../../src/services/moduleRecommender.ts";
import type {
  ClarifiedQuestionResult,
  ClarifySlotKey,
  ClarifySlotValue,
  GuideQuestionCategoryId,
  UserMaterialChecklist,
} from "../../src/types.ts";

const ROOT = process.cwd();

interface CounterexampleScenario {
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
  exact_alternative_count?: number;
  min_alternative_count?: number;
  forbidden_ids: string[];
  expected_excluded_skill_ids?: string[];
  expected_preferred_skill_ids?: string[];
  expected_only_skill_ids?: string[];
  expected_conflict?: boolean;
  must_disclose_keywords: string[];
}

test("V5-S3.1-REG-01: All 40 pre-declared S3.1 counterexamples pass strict primary, ALL alternatives, forbidden, constraint, and disclosure assertions", () => {
  const filePath = path.join(ROOT, "tests/baseline/v5_s31_counterexample_scenarios.json");
  assert.ok(fs.existsSync(filePath), "Missing pre-declared S3.1 counterexamples file");

  const payload = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
    unadapted_modules_always_forbidden: string[];
    scenarios: CounterexampleScenario[];
  };

  assert.ok(
    payload.scenarios.length >= 30,
    `Expected >= 30 independent counterexamples, got ${payload.scenarios.length}`
  );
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
      `[${sc.id} ${sc.title}] expected decisionMode=${sc.expected_decision_mode}, got ${res.decisionMode} (rule=${res.matchedRuleId}, track=${res.track}, primary=${res.primary?.skillId})`
    );

    // 1. Assert primary strictly
    if (sc.acceptable_primary_ids.length === 0) {
      assert.equal(
        res.primary,
        null,
        `[${sc.id} ${sc.title}] expected primary=null, got ${res.primary?.skillId}`
      );
    } else {
      assert.ok(res.primary, `[${sc.id} ${sc.title}] expected non-null primary`);
      assert.ok(
        sc.acceptable_primary_ids.includes(res.primary.skillId),
        `[${sc.id} ${sc.title}] primary=${res.primary.skillId} not in acceptable [${sc.acceptable_primary_ids.join(", ")}]`
      );
    }

    // 2. Assert ALL alternatives strictly (count, membership, no duplicates with primary)
    assert.ok(
      res.alternatives.length <= 2,
      `[${sc.id}] alternatives must be <= 2, got ${res.alternatives.length}`
    );
    if (sc.exact_alternative_count !== undefined) {
      assert.equal(
        res.alternatives.length,
        sc.exact_alternative_count,
        `[${sc.id} ${sc.title}] expected exact ${sc.exact_alternative_count} alternatives, got ${res.alternatives.length} ([${res.alternatives.map((a) => a.skillId).join(", ")}])`
      );
    }
    if (sc.min_alternative_count !== undefined) {
      assert.ok(
        res.alternatives.length >= sc.min_alternative_count,
        `[${sc.id} ${sc.title}] expected >= ${sc.min_alternative_count} alternatives, got ${res.alternatives.length}`
      );
    }

    const seenIds = new Set<string>(res.primary ? [res.primary.skillId] : []);
    for (const alt of res.alternatives) {
      assert.ok(
        !seenIds.has(alt.skillId),
        `[${sc.id}] duplicate recommendation id=${alt.skillId}`
      );
      seenIds.add(alt.skillId);
      assert.ok(
        sc.acceptable_alternative_ids.includes(alt.skillId),
        `[${sc.id} ${sc.title}] alternative=${alt.skillId} not in acceptable [${sc.acceptable_alternative_ids.join(", ")}]`
      );
    }

    // 3. Assert forbidden_ids AND all 22 unadapted modules AND user-excluded IDs never appear in primary OR alternatives
    const allRecommendedIds = [
      ...(res.primary ? [res.primary.skillId] : []),
      ...res.alternatives.map((a) => a.skillId),
    ];
    for (const rid of allRecommendedIds) {
      assert.ok(
        !sc.forbidden_ids.includes(rid),
        `[${sc.id} ${sc.title}] FORBIDDEN skill ${rid} leaked into recommendation [${allRecommendedIds.join(", ")}]`
      );
      assert.ok(
        !alwaysForbidden.has(rid),
        `[${sc.id} ${sc.title}] UNADAPTED skill ${rid} leaked into auto-recommendation!`
      );
      assert.ok(
        !res.excludedSkillIds.includes(rid),
        `[${sc.id} ${sc.title}] Excluded skill ${rid} leaked into recommendation!`
      );
    }

    // 4. Assert parsed constraints
    if (sc.expected_excluded_skill_ids) {
      for (const expectedEx of sc.expected_excluded_skill_ids) {
        assert.ok(
          res.excludedSkillIds.includes(expectedEx),
          `[${sc.id}] expected excludedSkillIds to include ${expectedEx}, got [${res.excludedSkillIds.join(", ")}]`
        );
      }
    }
    if (sc.expected_preferred_skill_ids) {
      for (const expectedPref of sc.expected_preferred_skill_ids) {
        assert.ok(
          res.preferredSkillIds.includes(expectedPref),
          `[${sc.id}] expected preferredSkillIds to include ${expectedPref}, got [${res.preferredSkillIds.join(", ")}]`
        );
      }
    }
    if (sc.expected_only_skill_ids) {
      assert.deepEqual(
        res.onlySkillIds,
        sc.expected_only_skill_ids,
        `[${sc.id}] expected onlySkillIds=[${sc.expected_only_skill_ids.join(", ")}], got [${res.onlySkillIds.join(", ")}]`
      );
    }
    if (sc.expected_conflict !== undefined) {
      assert.equal(
        res.conflicts.length > 0,
        sc.expected_conflict,
        `[${sc.id}] expected conflict=${sc.expected_conflict}, got ${res.conflicts.length} conflicts`
      );
    }

    // 5. Assert required honest disclosure keywords
    const disclosureCorpus = [
      res.headline,
      ...res.honestNotices,
      ...res.notRecommendedNotes,
      ...res.missingMaterials,
      res.primary?.reason ?? "",
      res.primary?.scopeAndLimits ?? "",
      ...res.alternatives.map((a) => `${a.reason} ${a.scopeAndLimits}`),
    ].join(" | ");

    for (const kw of sc.must_disclose_keywords) {
      assert.ok(
        disclosureCorpus.includes(kw),
        `[${sc.id} ${sc.title}] missing required disclosure keyword "${kw}" in: ${disclosureCorpus}`
      );
    }
  }
});

test("V5-S3.1-REG-02: All 41 modules have complete alias coverage, word-boundary safety, universal exclusion filtering, and unadapted non-bypass", () => {
  assert.equal(SKILL_CATALOG.length, 41, "Expected 41 skills in SKILL_CATALOG");
  assert.equal(MODULE_ALIAS_ENTRIES.length, 41, "Expected 41 alias entries in MODULE_ALIAS_ENTRIES");

  const entryMap = new Map(MODULE_ALIAS_ENTRIES.map((e) => [e.skillId, e]));
  for (const skill of SKILL_CATALOG) {
    const entry = entryMap.get(skill.id);
    assert.ok(entry, `Missing alias entry for skillId=${skill.id}`);
    assert.ok(entry.aliases.length >= 2, `Skill ${skill.id} should have >= 2 aliases`);

    // 1. Every alias maps back to its own skillId
    for (const alias of entry.aliases) {
      const mentions = findModuleMentionsInText(`不想看 ${alias} 了解情况`);
      const matchedIds = mentions.flatMap((m) => m.skillIds);
      assert.ok(
        matchedIds.includes(skill.id),
        `Alias "${alias}" for ${skill.id} failed to match (got [${matchedIds.join(", ")}])`
      );
    }

    // 2. Universal exclusion filtering: excluding any of the 41 modules guarantees it never appears in primary OR alternatives
    const shortRes = recommendModulesOffline({
      originalQuestion: `我不想看${entry.canonicalName}，下周面试有机会吗`,
    });
    assert.ok(
      shortRes.excludedSkillIds.includes(skill.id),
      `Expected ${skill.id} in excludedSkillIds for short query`
    );
    const shortIds = [
      ...(shortRes.primary ? [shortRes.primary.skillId] : []),
      ...shortRes.alternatives.map((a) => a.skillId),
    ];
    assert.ok(
      !shortIds.includes(skill.id),
      `Excluded ${skill.id} leaked into short-event results [${shortIds.join(", ")}]`
    );

    const longRes = recommendModulesOffline({
      originalQuestion: `不要${entry.canonicalName}，我想了解自己长期的事业发展`,
    });
    assert.ok(
      longRes.excludedSkillIds.includes(skill.id),
      `Expected ${skill.id} in excludedSkillIds for long query`
    );
    const longIds = [
      ...(longRes.primary ? [longRes.primary.skillId] : []),
      ...longRes.alternatives.map((a) => a.skillId),
    ];
    assert.ok(
      !longIds.includes(skill.id),
      `Excluded ${skill.id} leaked into long-personal results [${longIds.join(", ")}]`
    );

    // 3. All 22 unadapted modules cannot bypass auto-recommendation even via "只想看"
    if (UNADAPTED_RECOMMENDATION_MODULE_IDS.has(skill.id)) {
      const unadaptedOnly = recommendModulesOffline({
        originalQuestion: `只想看${entry.canonicalName}帮我看看下周面试能不能过`,
      });
      const outIds = [
        ...(unadaptedOnly.primary ? [unadaptedOnly.primary.skillId] : []),
        ...unadaptedOnly.alternatives.map((a) => a.skillId),
      ];
      assert.ok(
        !outIds.includes(skill.id),
        `Unadapted module ${skill.id} bypassed auto-recommendation guard via "只想看"!`
      );
      assert.equal(unadaptedOnly.primary, null, `Unadapted-only request for ${skill.id} must yield primary=null`);
    }
  }

  // ASCII word-boundary safety: ordinary English words must not trigger Latin aliases
  const harmless = findModuleMentionsInText("I am thinking about a kind offer and pruning plans");
  assert.equal(
    harmless.length,
    0,
    `False positive ASCII alias match: ${JSON.stringify(harmless)}`
  );
});

test("V5-S3.1-REG-03: Legacy persisted ClarifiedQuestionResult without moduleConstraints/positiveText still obeys exclusions, only-mode, and zero negative-word boosting", () => {
  const legacyNoAstro: ClarifiedQuestionResult = {
    id: "legacy_1",
    originalQuestion: "我不想看星盘，只想了解自己长期的事业发展",
    categoryId: "career",
    goal: { value: "未来几年长期职业方向", code: "career_long_term", source: "extracted" },
    subject: { value: "本人自身", code: "self", source: "extracted" },
    timeRange: { value: "长期", code: "long_multi_year", source: "extracted" },
    background: null,
    track: "long_personal",
    timeHorizon: "long_multi_year",
    subjectType: "self",
    skippedExplicitSlots: ["goal", "subject", "timeRange"],
    askedRounds: 0,
    confirmedQuestion: "我不想看星盘，只想了解自己长期的事业发展",
    materialNotes: [],
    confirmedAt: "2026-12-28T00:00:00.000Z",
    // Intentionally omit positiveText and moduleConstraints!
  };

  const res1 = recommendModulesOffline({ clarified: legacyNoAstro });
  assert.equal(res1.primary?.skillId, "bazi");
  assert.ok(
    ![res1.primary?.skillId, ...res1.alternatives.map((a) => a.skillId)].includes("western-astro"),
    "Legacy draft leaked western-astro!"
  );

  const legacyOnlyZiwei: ClarifiedQuestionResult = {
    ...legacyNoAstro,
    id: "legacy_2",
    originalQuestion: "不想看八字，只想看紫微斗数了解自己的长期特点",
    confirmedQuestion: "不想看八字，只想看紫微斗数了解自己的长期特点",
    categoryId: "self",
    goal: { value: "个人长期性格优势与盲区", code: "self_traits", source: "extracted" },
  };
  const res2 = recommendModulesOffline({ clarified: legacyOnlyZiwei });
  assert.equal(res2.primary?.skillId, "ziwei");
  assert.equal(res2.alternatives.length, 0);

  // Also verify negative text never stays in positiveText
  const parsed = parsePolarityAndModuleConstraints("我不想看星盘，也不想看心理星座，只想了解自己长期的事业发展");
  assert.ok(!parsed.positiveText.includes("星盘"), "Negated word 星盘 leaked into positiveText");
  assert.ok(!parsed.positiveText.includes("心理"), "Negated word 心理 leaked into positiveText");
  assert.ok(!parsed.positiveText.includes("星座"), "Negated word 星座 leaked into positiveText");
  assert.deepEqual(parsed.moduleConstraints.excludedSkillIds, ["western-astro"]);
});
