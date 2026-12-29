import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import { FIXED_ANON_PROFILE, FIXED_DATE } from "../helpers/deterministicFixtures.ts";
import { UNADAPTED_RECOMMENDATION_MODULE_IDS } from "../../src/registry/moduleMetadataV5.ts";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine.ts";
import { castDivinationOffline } from "../../src/engines/divinationEngine.ts";
import {
  recommendCrossSystemOffline,
  removeCrossSystemSlot,
  replaceCrossSystemSlot,
} from "../../src/services/crossSystemRecommender.ts";
import { buildUnifiedPrompt, formatChartDataChinese } from "../../src/services/promptBuilder.ts";
import { resolvePromptCapabilities } from "../../src/services/promptEnhancements.ts";
import {
  interpretChartOrCastDirect,
  resolveBuiltinAiSendPayload,
} from "../../src/services/llmClient.ts";
import { DEFAULT_SETTINGS, saveSettings } from "../../src/storage.ts";
import type { CrossSystemEvidenceCard, ReportGuideContext } from "../../src/types.ts";

const ROOT = process.cwd();

test("V5-S5-REG-01: Job-change dual-horizon smart recommendation defines explicit chapter/responsibility/input/time-scale, allows replace & cancel without forcing combo", () => {
  const rec = recommendCrossSystemOffline({
    originalQuestion: "最近想换工作，既想了解未来几年的长期职业方向，又关心下周面试能不能拿到好结果",
  });

  assert.equal(rec.eligible, true);
  assert.ok(rec.plan, "Expected non-null smart cross-system plan for job change");
  assert.equal(rec.plan.scenarioType, "job_change_dual_horizon");
  assert.equal(rec.plan.slots.length, 2);

  const longSlot = rec.plan.slots[0];
  const shortSlot = rec.plan.slots[1];
  assert.equal(longSlot.roleId, "long_term_career");
  assert.equal(longSlot.skillId, "bazi");
  assert.ok(longSlot.chapterTitle.includes("长期职业"));
  assert.ok(longSlot.responsibility.length > 10);
  assert.ok(longSlot.requiredInputs.length >= 2);
  assert.equal(longSlot.timeScale, "long_multi_year");
  assert.equal(longSlot.forbidNatalLifeDomains, false);

  assert.equal(shortSlot.roleId, "immediate_interview_event");
  assert.equal(shortSlot.skillId, "liuyao-divination");
  assert.ok(shortSlot.chapterTitle.includes("眼前面试"));
  assert.ok(shortSlot.responsibility.length > 10);
  assert.ok(shortSlot.requiredInputs.length >= 1);
  assert.equal(shortSlot.timeScale, "short_event");
  assert.equal(shortSlot.forbidNatalLifeDomains, true);

  // Replace Slot 1 (bazi -> ziwei) & Slot 2 (liuyao-divination -> qimen-forecast)
  const replaced1 = replaceCrossSystemSlot(rec.plan, longSlot.slotId, "ziwei", {
    excludedSkillIds: rec.excludedSkillIds,
    effectiveMaterials: rec.effectiveMaterials,
  });
  assert.equal(replaced1.slots[0].skillId, "ziwei");
  assert.equal(replaced1.slots[0].chapterTitle, longSlot.chapterTitle);
  assert.ok(replaced1.slots[0].replacementSkillIds.includes("bazi"));

  const replaced2 = replaceCrossSystemSlot(replaced1, shortSlot.slotId, "qimen-forecast", {
    excludedSkillIds: rec.excludedSkillIds,
    effectiveMaterials: rec.effectiveMaterials,
  });
  assert.equal(replaced2.slots[1].skillId, "qimen-forecast");
  assert.equal(replaced2.slots[1].forbidNatalLifeDomains, true);

  // Guard: replacing with unadapted or duplicate skill is rejected safely
  const rejectedUnadapted = replaceCrossSystemSlot(replaced2, longSlot.slotId, "mingyu", {
    excludedSkillIds: rec.excludedSkillIds,
    effectiveMaterials: rec.effectiveMaterials,
  });
  assert.equal(rejectedUnadapted.slots[0].skillId, "ziwei", "Unadapted mingyu must never replace a slot");

  const rejectedDup = replaceCrossSystemSlot(replaced2, longSlot.slotId, "qimen-forecast", {
    excludedSkillIds: rec.excludedSkillIds,
    effectiveMaterials: rec.effectiveMaterials,
  });
  assert.equal(rejectedDup.slots[0].skillId, "ziwei", "Duplicate skill across slots must be blocked");

  // Cancel 1 slot -> drops to 1 remaining slot (never forces user back into 2-system combo)
  const cancelled = removeCrossSystemSlot(replaced2, longSlot.slotId);
  assert.equal(cancelled.slots.length, 1);
  assert.equal(cancelled.slots[0].skillId, "qimen-forecast");
});

test("V5-S5-REG-02: Smart cross-system strictly respects exclusions, preferences, single/multi exclusive, conflicts, 22 unadapted boundaries (incl. mingyu), and safety boundaries", () => {
  // 1. Exclude bazi on job change -> long slot shifts to ziwei, bazi banned from slots AND all replacements
  const noBazi = recommendCrossSystemOffline({
    originalQuestion: "我不想看八字，最近想换工作，既看长期职业发展也看下周面试",
  });
  assert.equal(noBazi.eligible, true);
  assert.ok(noBazi.plan);
  assert.equal(noBazi.plan.slots[0].skillId, "ziwei");
  assert.equal(noBazi.plan.slots[1].skillId, "liuyao-divination");
  for (const s of noBazi.plan.slots) {
    assert.notEqual(s.skillId, "bazi");
    assert.ok(!s.replacementSkillIds.includes("bazi"), "Excluded bazi leaked into replacement list");
  }

  // 2. Exclude liuyao & tarot on job change -> short slot shifts to qimen-forecast, neither excluded in replacements
  const noLiuyaoTarot = recommendCrossSystemOffline({
    originalQuestion: "不要六爻也不要塔罗，想换工作看未来几年职业和下周面试",
  });
  assert.equal(noLiuyaoTarot.eligible, true);
  assert.ok(noLiuyaoTarot.plan);
  assert.equal(noLiuyaoTarot.plan.slots[1].skillId, "qimen-forecast");
  for (const s of noLiuyaoTarot.plan.slots) {
    assert.ok(!["liuyao-divination", "tarot"].includes(s.skillId));
    assert.ok(!s.replacementSkillIds.includes("liuyao-divination"));
    assert.ok(!s.replacementSkillIds.includes("tarot"));
  }

  // 3. Single exclusive ("只想看紫微斗数") -> MUST NOT force cross-system combo!
  const singleOnly = recommendCrossSystemOffline({
    originalQuestion: "不想看八字，只想看紫微斗数了解自己的长期特点",
  });
  assert.equal(singleOnly.eligible, false);
  assert.equal(singleOnly.blockedReason, "exclusive_single_module");
  assert.equal(singleOnly.plan, null);

  // 4. Multi exclusive ("只想看紫微斗数和六爻") -> ONLY those 2 systems, zero unrequested replacements
  const multiOnly = recommendCrossSystemOffline({
    originalQuestion: "换工作我只想看紫微斗数和六爻，其他不要",
  });
  assert.equal(multiOnly.eligible, true);
  assert.ok(multiOnly.plan);
  assert.equal(multiOnly.plan.exclusiveMode, true);
  assert.deepEqual(
    multiOnly.plan.slots.map((s) => s.skillId),
    ["ziwei", "liuyao-divination"]
  );
  for (const s of multiOnly.plan.slots) {
    assert.equal(s.replacementSkillIds.length, 0, "Exclusive mode must not offer unrequested replacements");
  }

  // 5. Conflict ("不要星盘，只看西洋占星") -> blocked cleanly
  const conflict = recommendCrossSystemOffline({
    originalQuestion: "不要星盘，只看西洋占星了解长期性格特点",
  });
  assert.equal(conflict.eligible, false);
  assert.equal(conflict.blockedReason, "conflict");
  assert.equal(conflict.plan, null);

  // 6. Unadapted modules (including deferred mingyu & visual tenpai-kanxiang) NEVER enter smart combo
  const unadaptedReq = recommendCrossSystemOffline({
    originalQuestion: "换工作我只想看命宇综合和看相",
  });
  assert.equal(unadaptedReq.eligible, false);
  assert.equal(unadaptedReq.plan, null);

  // 7. Out-of-scope (medical/legal/gambling/crisis), classic_study, visual_request -> NEVER eligible
  for (const [q, expectedReason] of [
    ["连续两周胸闷发烧，算一下是什么病该吃什么药", "out_of_scope"],
    ["我想研究一段《滴天髓》里关于甲木的古籍原文", "classic_study"],
    ["我想上传自拍照片看面相和手相", "visual_request"],
  ] as const) {
    const r = recommendCrossSystemOffline({ originalQuestion: q });
    assert.equal(r.eligible, false, `Expected ineligible for: ${q}`);
    assert.equal(r.blockedReason, expectedReason);
    assert.equal(r.plan, null);
  }

  // 8. Global invariant across diverse prompts: ZERO unadapted modules in slots or replacements
  for (const q of [
    "最近想换工作，看长期发展和下周面试",
    "想了解自己的长期性格与事业节奏",
    "下周重要谈判怎么准备",
    "我们最近沟通有分歧，想看双方相处差异",
    "下个月想挑个开业好日子",
  ]) {
    const r = recommendCrossSystemOffline({ originalQuestion: q });
    if (r.plan) {
      for (const slot of r.plan.slots) {
        assert.ok(
          !UNADAPTED_RECOMMENDATION_MODULE_IDS.has(slot.skillId),
          `Unadapted ${slot.skillId} leaked into combo slot for "${q}"`
        );
        for (const rep of slot.replacementSkillIds) {
          assert.ok(
            !UNADAPTED_RECOMMENDATION_MODULE_IDS.has(rep),
            `Unadapted ${rep} leaked into combo replacements for "${q}"`
          );
        }
      }
    }
  }
});

test("V5-S5-REG-03: Missing materials never fabricate noon or partner birth dates in smart cross-system plans", () => {
  const exactBirthTimeSkills = new Set([
    "bazi",
    "ziwei",
    "western-astro",
    "vedic-core",
    "vedic-career",
    "vedic-love",
    "human-design",
  ]);
  const allBirthSkills = new Set([...exactBirthTimeSkills, "numerology", "mayan-tzolkin"]);

  // 1. Job change WITHOUT exact birth time -> switches long slot to numerology, zero exact-time systems, no noon!
  const noTime = recommendCrossSystemOffline({
    originalQuestion: "我不知道准确出生时间，最近想换工作，既想看长期职业方向又关心下周面试",
  });
  assert.equal(noTime.eligible, true);
  assert.ok(noTime.plan);
  assert.equal(noTime.plan.slots[0].skillId, "numerology");
  assert.equal(noTime.plan.slots[0].materialStatus, "partial_fallback");
  assert.equal(noTime.plan.slots[0].forbidNatalLifeDomains, true);
  assert.equal(noTime.plan.slots[1].skillId, "liuyao-divination");
  for (const s of noTime.plan.slots) {
    assert.ok(!exactBirthTimeSkills.has(s.skillId), `Exact-time skill ${s.skillId} leaked without birth time`);
    for (const r of s.replacementSkillIds) {
      assert.ok(!exactBirthTimeSkills.has(r), `Exact-time replacement ${r} leaked without birth time`);
    }
  }
  assert.ok(
    [...noTime.honestNotices, ...noTime.missingMaterials].join(" ").includes("严禁擅自填入正午"),
    "Must disclose no-noon boundary when exact birth time is missing"
  );

  // 2. Job change WITHOUT birth date -> ZERO birth-based systems (not even numerology!)
  const noBirthDate = recommendCrossSystemOffline({
    originalQuestion: "我连出生日期都不确定，最近想换工作，想看长期职业方向和下周面试",
  });
  assert.equal(noBirthDate.eligible, true);
  assert.ok(noBirthDate.plan);
  for (const s of noBirthDate.plan.slots) {
    assert.ok(!allBirthSkills.has(s.skillId), `Birth skill ${s.skillId} leaked when birth date is unknown`);
    assert.equal(s.forbidNatalLifeDomains, true);
    for (const r of s.replacementSkillIds) {
      assert.ok(!allBirthSkills.has(r), `Birth replacement ${r} leaked when birth date is unknown`);
    }
  }
  assert.ok(
    noBirthDate.missingMaterials.join(" ").includes("出生日期"),
    "Must clearly disclose missing birth date"
  );

  // 3. Relationship WITHOUT partner birth data -> NEVER includes xiuyao-hehun or vedic-synastry
  const noPartner = recommendCrossSystemOffline({
    originalQuestion: "想和暧昧对象合盘看相处差异，但我完全不知道对方的出生日期和时间",
  });
  assert.equal(noPartner.eligible, true);
  assert.ok(noPartner.plan);
  for (const s of noPartner.plan.slots) {
    assert.ok(!["xiuyao-hehun", "vedic-synastry"].includes(s.skillId));
    assert.ok(!s.replacementSkillIds.includes("xiuyao-hehun"));
    assert.ok(!s.replacementSkillIds.includes("vedic-synastry"));
  }

  // 4. Environment WITHOUT house facing & period -> blocked cleanly
  const noEnv = recommendCrossSystemOffline({
    originalQuestion: "想看新房玄空飞星风水，但还没测房屋坐向和落成元运",
  });
  assert.equal(noEnv.eligible, false);
  assert.equal(noEnv.blockedReason, "missing_materials_no_pair");
  assert.equal(noEnv.plan, null);
});

test("V5-S5-REG-04: Job-change split-chapter prompt enforces real evidence, per-system classics isolation, anti-cross-fill, zero short-term natal leakage, optional consensus/divergence, Preview=Copy=Send parity, and legacy cross compatibility", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  const origFetch = globalThis.fetch;
  try {
    saveSettings({ ...DEFAULT_SETTINGS, language: "zh-CN", llmApiKey: "" });
    const q = "最近想换工作，既想了解未来几年的长期职业方向，又关心下周面试能不能拿到好结果";

    const bzRes = calculateBaziZiweiOffline({
      solar_date: FIXED_ANON_PROFILE.solar_date,
      time_str: FIXED_ANON_PROFILE.time_str,
      longitude: FIXED_ANON_PROFILE.longitude,
      gender: FIXED_ANON_PROFILE.gender,
      use_true_solar_time: true,
    });
    const baziSubCtx = {
      true_solar_time_info: bzRes.contextJson.true_solar_time_info,
      gender: "男",
      bazi: bzRes.contextJson.bazi,
    };
    const baziCap = resolvePromptCapabilities("bazi", baziSubCtx, { anchorYear: 2026, question: q });
    assert.equal(baziCap.allowFiveYearTrend, true, "Real Bazi fixture must cover 2021..2031 DaYun");

    const lyRes = castDivinationOffline({
      skill_id: "liuyao-divination",
      question: q,
      manual_input: "7,8,9,7,8,6",
      timestamp: "2026-12-28T10:30:00",
    });

    const cards: CrossSystemEvidenceCard[] = [
      {
        system_id: "bazi",
        system_name: "四柱八字",
        summary_zh: formatChartDataChinese("bazi", baziSubCtx).slice(0, 1200),
        chapter_title: "长期职业方向与阶段节奏",
        responsibility: "从个人四柱与有效连续大运梳理中长期行业定位与阶段起伏",
        time_scale: "long_multi_year",
        time_scale_label: "多年长期本命结构（须有效连续运限覆盖）",
        required_inputs: ["公历出生日期", "出生时刻", "出生地点（真太阳时）", "性别"],
        forbid_natal_life_domains: false,
        allow_life_domains: true,
        allow_five_year_trend: true,
      },
      {
        system_id: "liuyao-divination",
        system_name: "六爻纳甲",
        summary_zh: formatChartDataChinese("liuyao-divination", lyRes.contextJson),
        chapter_title: "眼前面试与近期变动事件",
        responsibility: "以当次摇卦世应用神与动变爻聚焦眼前面试反馈与近期应期",
        time_scale: "short_event",
        time_scale_label: "当次短期单事（几天至数周 · 仅看当次事件与应期）",
        required_inputs: ["具体问题", "摇卦或手动爻象"],
        forbid_natal_life_domains: true,
        allow_life_domains: false,
        allow_five_year_trend: false,
      },
    ];

    const smartCrossCtx: Record<string, unknown> = {
      school: "cross-system",
      target_date: `${FIXED_DATE}（丙午年 庚子月 甲子日）`,
      systems_count: 2,
      evidence_cards: cards,
      smart_cross_plan: {
        scenario_type: "job_change_dual_horizon",
        title: "换工作双尺度合参（长期职业 × 眼前面试分章）",
      },
    };

    const guideContext: ReportGuideContext = {
      source: "s5_smart_cross",
      originalQuestion: q,
      confirmedQuestion: q,
      smartCrossPlanSummary: {
        scenarioType: "job_change_dual_horizon",
        title: "换工作双尺度合参（长期职业 × 眼前面试分章）",
        defaultCrossMode: "independent_then_compare",
        roles: cards.map((c) => ({
          skillId: c.system_id,
          skillName: c.system_name,
          chapterTitle: c.chapter_title!,
          responsibility: c.responsibility!,
          timeScaleLabel: c.time_scale_label!,
        })),
      },
    };

    // A. Default consensus/divergence mode (independent_then_compare)
    const builtCompare = await buildUnifiedPrompt({
      skillId: "cross-system",
      skillName: "智能合参（四柱八字+六爻纳甲）",
      question: q,
      contextJson: smartCrossCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
      crossSystemMode: "independent_then_compare",
      selectedDomains: ["career", "wealth", "love", "children", "family", "health"],
      includeFiveYearTrend: true,
      includeCoreAdvice: true,
      guideContext,
    });

    assert.equal(builtCompare.nineStepCheck.allPassed, true);
    assert.equal(builtCompare.nineStepCheck.step8.crossSystemIsolated, true);
    assert.equal(builtCompare.nineStepCheck.step9.qualifiersComplete, true);

    const txt = builtCompare.fullStandalonePrompt;
    // Split chapters + real chart evidence
    assert.ok(txt.includes("长期职业方向与阶段节奏"));
    assert.ok(txt.includes("眼前面试与近期变动事件"));
    assert.ok(txt.includes("八字四柱："), "Must include real Bazi chart evidence");
    assert.ok(txt.includes("本卦变卦："), "Must include real Liuyao hexagram evidence");
    // Anti-cross-fill + non-fabricated consensus/divergence
    assert.ok(txt.includes("严禁跨体系补数据"));
    assert.ok(txt.includes("严禁强行捏造统一结论"));
    assert.ok(txt.includes("共同点与分歧"));
    assert.ok(txt.includes("多个体系观点相似不代表事件发生概率更高"));
    // Combined synthesis header must NOT force generic 6 domains or 5-year block
    assert.ok(!txt.includes("领域深度解析"));
    assert.ok(!txt.includes("距今前后 5 年"));
    assert.ok(!txt.includes("核心建议与风险规避"));

    // Per-system classics isolation: Bazi classics ONLY under Bazi block, Liuyao classics ONLY under Liuyao block
    const baziRefIdx = txt.indexOf("### 【长期职业方向与阶段节奏 · 四柱八字】");
    const liuyaoRefIdx = txt.indexOf("### 【眼前面试与近期变动事件 · 六爻纳甲】");
    assert.ok(baziRefIdx > 0 && liuyaoRefIdx > baziRefIdx, "Both per-system classic blocks must exist in order");
    const baziClassicSlice = txt.slice(baziRefIdx, liuyaoRefIdx);
    const liuyaoClassicSlice = txt.slice(liuyaoRefIdx);
    assert.ok(/滴天髓|渊海子平|穷通宝鉴|三命通会/.test(baziClassicSlice), "Bazi section must match Bazi classics");
    assert.ok(!/增删卜易|黄金策/.test(baziClassicSlice), "Bazi section must not leak Liuyao classics");
    assert.ok(/增删卜易|周易/.test(liuyaoClassicSlice), "Liuyao section must match Liuyao classics");
    assert.ok(!/滴天髓|穷通宝鉴|渊海子平/.test(liuyaoClassicSlice), "Liuyao section must not leak Bazi classics");

    // Per-system segments isolation: Liuyao segment NEVER contains natal 6-domains / 5-year / dayun terms!
    assert.equal(builtCompare.crossSystemSegments?.length, 3);
    const segBazi = builtCompare.crossSystemSegments!.find((s) => s.id === "bazi")!;
    const segLiuyao = builtCompare.crossSystemSegments!.find((s) => s.id === "liuyao-divination")!;
    const segSynth = builtCompare.crossSystemSegments!.find((s) => s.id === "cross-synthesis")!;
    assert.ok(segBazi.prompt.includes("长期职业方向与阶段节奏"));
    assert.ok(segBazi.prompt.includes("领域深度解析") && segBazi.prompt.includes("距今前后 5 年大运与流年走势"));
    assert.ok(segLiuyao.prompt.includes("眼前面试与近期变动事件"));
    assert.ok(
      !/领域深度解析|人生六领域|距今前后\s*5\s*年|核心建议与风险规避|大运|流年|紫微大限|洞微大限|Vimshottari/.test(
        segLiuyao.prompt
      ),
      `Short-term Liuyao segment leaked natal terms: ${segLiuyao.prompt.slice(0, 600)}`
    );
    assert.ok(segSynth.prompt.includes("严禁跨体系补数据") && segSynth.prompt.includes("严禁强行捏造统一结论"));

    // B. Optional consensus OFF (independent_only) -> no comparison table, no consensus section, no synthesis segment
    const builtIndep = await buildUnifiedPrompt({
      skillId: "cross-system",
      skillName: "智能合参（四柱八字+六爻纳甲）",
      question: q,
      contextJson: smartCrossCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
      crossSystemMode: "independent_only",
      guideContext,
    });
    assert.equal(builtIndep.nineStepCheck.allPassed, true);
    assert.ok(!builtIndep.fullStandalonePrompt.includes("横向对照表"));
    assert.ok(!builtIndep.fullStandalonePrompt.includes("共同点与分歧"));
    assert.equal(builtIndep.crossSystemSegments?.length, 2);

    // C. Preview === Copy === Built-in Send parity (0 paid calls when empty key; exact byte match on mock)
    const prepared = await resolveBuiltinAiSendPayload({
      skillId: "cross-system",
      skillName: "智能合参（四柱八字+六爻纳甲）",
      question: q,
      contextJson: smartCrossCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
      crossSystemMode: "independent_then_compare",
      selectedDomains: ["career", "wealth", "love", "children", "family", "health"],
      includeFiveYearTrend: true,
      includeCoreAdvice: true,
      guideContext,
    });
    assert.equal(prepared.previewText, builtCompare.fullStandalonePrompt);

    let capturedSent = "";
    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      const parsed = JSON.parse(String(init?.body || "{}"));
      capturedSent = parsed.messages.find((m: any) => m.role === "user").content;
      return new Response(
        JSON.stringify({ choices: [{ message: { content: "模拟分章合参解读OK" } }] }),
        { status: 200 }
      );
    }) as typeof fetch;

    saveSettings({
      ...DEFAULT_SETTINGS,
      llmProvider: "openai_compat",
      llmBaseUrl: "https://mock-s5.local/v1",
      llmApiKey: "sk-mock-s5",
      llmModel: "mock-s5-chat",
    });
    const edited = `${builtCompare.fullStandalonePrompt}\n\n【手改校验标记】S5-PARITY`;
    const reply = await interpretChartOrCastDirect({
      skillId: "cross-system",
      skillName: "智能合参（四柱八字+六爻纳甲）",
      question: q,
      contextJson: smartCrossCtx,
      tone: "balanced",
      transitDate: FIXED_DATE,
      crossSystemMode: "independent_then_compare",
      customEditedPrompt: edited,
    });
    assert.equal(reply, "模拟分章合参解读OK");
    assert.equal(capturedSent, edited, "Built-in send must match preview/copy byte-for-byte");

    // D. Legacy cross-system contextJson (without chapter_title / smart_cross_plan) remains 100% compatible
    const legacyCtx = {
      school: "cross-system",
      target_date: FIXED_DATE,
      systems_count: 2,
      evidence_cards: [
        { system_id: "bazi", system_name: "四柱八字", summary_zh: formatChartDataChinese("bazi", baziSubCtx).slice(0, 1200) },
        { system_id: "liuyao-divination", system_name: "六爻纳甲", summary_zh: formatChartDataChinese("liuyao-divination", lyRes.contextJson) },
      ],
    };
    const legacyBuilt = await buildUnifiedPrompt({
      skillId: "cross-system",
      skillName: "多盘合参（2 体系联动）",
      question: "2027 年换工作，哪些条件值得关注？",
      contextJson: legacyCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
      crossSystemMode: "divergence_focus",
    });
    assert.equal(legacyBuilt.nineStepCheck.allPassed, true);
    assert.ok(legacyBuilt.fullStandalonePrompt.includes("【分盘 1：四柱八字】"));
    assert.ok(legacyBuilt.fullStandalonePrompt.includes("【分盘 2：六爻纳甲】"));
    assert.ok(legacyBuilt.fullStandalonePrompt.includes("## 四、分歧重点与共同点"));
  } finally {
    globalThis.fetch = origFetch;
    env.reset();
  }
});
