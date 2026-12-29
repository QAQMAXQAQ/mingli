import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import {
  buildDeterministicChartForSkill,
  FIXED_ANCHOR_YEAR,
  FIXED_DATE,
} from "../helpers/deterministicFixtures.ts";
import { SKILL_CATALOG } from "../../src/registry/skillRegistry.ts";
import { buildKp249Ascendant, lookupKp249 } from "../../src/engines/vedic/kp249Engine.ts";
import { buildUnifiedPrompt } from "../../src/services/promptBuilder.ts";
import { computePromptFingerprint } from "../../src/services/promptNineStep.ts";
import { resolvePromptCapabilities } from "../../src/services/promptEnhancements.ts";
import {
  getBuiltinAiChannelStatus,
  interpretChartOrCastDirect,
  resolveBuiltinAiSendPayload,
  resolveBuiltinFollowupPayload,
  sendFollowupDirect,
} from "../../src/services/llmClient.ts";
import { buildClarifiedQuestion } from "../../src/services/questionClarifier.ts";
import { recommendModulesOffline } from "../../src/services/moduleRecommender.ts";
import {
  DEFAULT_SETTINGS,
  loadHistory,
  loadSettings,
  saveHistoryItem,
  saveSettings,
} from "../../src/storage.ts";
import type { ReportGuideContext, ReportSession } from "../../src/types.ts";

const ROOT = process.cwd();

test("V5-S4-REG-01: All 41 modules x 4 scenarios (short, general, legacy_forced, empty_chart) pass all 9 prompt checks with qualifiers, truncation safety, and mingyu deferred status", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    assert.equal(SKILL_CATALOG.length, 41);
    let checked = 0;

    for (const s of SKILL_CATALOG) {
      const realCtx = await buildDeterministicChartForSkill(s.id);
      const scenarios = [
        { label: "short", ctx: realCtx, q: "明天这场沟通能否顺利推进？", forceLegacy: false },
        { label: "general", ctx: realCtx, q: "请帮我做一个系统全面的分析与建议。", forceLegacy: false },
        { label: "legacy_forced", ctx: realCtx, q: "请综合看看事业、财运、感情和未来五年走势。", forceLegacy: true },
        { label: "empty_chart", ctx: {}, q: "请看看事业、财运与未来五年走势。", forceLegacy: true },
      ];

      for (const sc of scenarios) {
        const built = await buildUnifiedPrompt({
          skillId: s.id,
          skillName: s.name,
          question: sc.q,
          contextJson: sc.ctx,
          tone: "balanced",
          ruleMode: "matched",
          transitDate: FIXED_DATE,
          selectedDomains: sc.forceLegacy ? ["career", "wealth", "love", "children", "family", "health"] : undefined,
          includeFiveYearTrend: sc.forceLegacy ? true : undefined,
          includeCoreAdvice: sc.forceLegacy ? true : undefined,
        });
        checked += 1;

        const audit = built.nineStepCheck;
        assert.equal(audit.steps.length, 9, `${s.id}/${sc.label} must produce 9 audit steps`);
        assert.equal(
          audit.allPassed,
          true,
          `${s.id}/${sc.label} failed 9-step audit: ${JSON.stringify(audit.steps.filter((x) => !x.ok))}`
        );
        assert.equal(audit.step8.duplicateHeadings.length, 0, `${s.id}/${sc.label} duplicate headings`);
        assert.equal(audit.step8.leakageIssues.length, 0, `${s.id}/${sc.label} leakage issues`);
        assert.equal(audit.step9.qualifiersComplete, true, `${s.id}/${sc.label} missing strict qualifiers`);
        assert.equal(audit.step9.truncationSafe, true, `${s.id}/${sc.label} exceeded safe length`);

        if (sc.label === "empty_chart") {
          assert.equal(audit.step3.isEmptyChart, true, `${s.id}/empty_chart must be detected as empty`);
          assert.equal(audit.step6.hasLifeDomainsInPrompt, false, `${s.id}/empty_chart leaked 6 domains`);
          assert.equal(audit.step6.hasFiveYearInPrompt, false, `${s.id}/empty_chart leaked 5-year trend`);
          assert.equal(audit.step6.hasCoreAdviceInPrompt, false, `${s.id}/empty_chart leaked core advice`);
        }

        if (s.id === "mingyu") {
          assert.equal(audit.step1.isDeferredMingyu, true);
        }
      }
    }

    assert.equal(checked, 164, "Expected 41 x 4 = 164 nine-step checks");

    // Verify deferred mingyu non-natal subsystems remain safely gated without developing sub-items
    const mingyuCtx = await buildDeterministicChartForSkill("mingyu");
    for (const sub of ["奇门择日", "居家风水", "老黄历择吉", "卢恩符文"]) {
      const cap = resolvePromptCapabilities("mingyu", { ...mingyuCtx, subsystem: sub }, { anchorYear: FIXED_ANCHOR_YEAR });
      assert.equal(cap.allowLifeDomains, false, `Deferred mingyu non-natal subsystem ${sub} must not open 6 domains`);
      assert.equal(cap.allowFiveYearTrend, false, `Deferred mingyu non-natal subsystem ${sub} must not open 5-year trend`);
    }
  } finally {
    env.reset();
  }
});

test("V5-S4-REG-02: Bazi full dayun vs abnormal/short-term gating & Vedic Prashna Classical vs KP 1-249 dedicated isolation", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    // 1. Bazi real full dayun chart: comprehensive enables 5-year trend; short-term defaults OFF
    const fullBaziCtx = await buildDeterministicChartForSkill("bazi");
    const baziLong = await buildUnifiedPrompt({
      skillId: "bazi",
      skillName: "四柱八字（问真细盘）",
      question: "请做全面格局与长期发展分析",
      contextJson: fullBaziCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
    });
    assert.equal(baziLong.nineStepCheck.allPassed, true);
    assert.equal(baziLong.nineStepCheck.step6.allowFiveYearTrend, true);
    assert.equal(baziLong.nineStepCheck.step6.hasFiveYearInPrompt, true);

    const baziShort = await buildUnifiedPrompt({
      skillId: "bazi",
      skillName: "四柱八字（问真细盘）",
      question: "明天这场面试能顺利通过吗？",
      contextJson: fullBaziCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
    });
    assert.equal(baziShort.nineStepCheck.allPassed, true);
    assert.equal(baziShort.nineStepCheck.step6.shortTermQuestionDetected, true);
    assert.equal(baziShort.nineStepCheck.step6.defaultFiveYearTrend, false);
    assert.equal(baziShort.nineStepCheck.step6.hasFiveYearInPrompt, false);

    // 2. Bazi abnormal dayun edge cases (including float 2026.5, null, empty, gap, inverted, 20y span)
    const abnormalCases = [
      [{ start_year: 2015 }, { start_year: 2035 }],
      [{ start_year: null, end_year: 2031 }],
      [{ start_year: "", end_year: "2035" }],
      [{ start_year: 2031, end_year: 2021 }],
      [{ start_year: 2015, end_year: 2035 }],
      [{ start_year: 2015, end_year: 2024 }, { start_year: 2026, end_year: 2035 }],
      [{ start_year: 2016.5, end_year: 2026.5 }, { start_year: 2026.5, end_year: 2036.5 }],
    ];
    for (const dy of abnormalCases) {
      const built = await buildUnifiedPrompt({
        skillId: "bazi",
        skillName: "四柱八字（问真细盘）",
        question: "请看全面长期与前后五年走势",
        contextJson: { bazi: { day_master: "甲", da_yun: dy } },
        tone: "balanced",
        ruleMode: "matched",
        transitDate: "2026-06-01",
        includeFiveYearTrend: true,
      });
      assert.equal(built.nineStepCheck.allPassed, true);
      assert.equal(built.nineStepCheck.step6.allowFiveYearTrend, false);
      assert.equal(built.nineStepCheck.step6.hasFiveYearInPrompt, false);
    }

    // 3. Vedic Prashna Classical vs KP 1-249 (#1, #42, #249)
    const classicalCtx = await buildDeterministicChartForSkill("vedic-prashna");
    const classicalPrompt = await buildUnifiedPrompt({
      skillId: "vedic-prashna",
      skillName: "吠陀卜卦（Prashna）",
      question: "下周签约是否顺利？",
      contextJson: classicalCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
    });
    assert.equal(classicalPrompt.nineStepCheck.allPassed, true);
    assert.equal(classicalPrompt.nineStepCheck.step1.method, "classical_prashna");
    assert.ok(classicalPrompt.fullStandalonePrompt.includes("五十六颂"));
    assert.ok(!classicalPrompt.fullStandalonePrompt.includes("KP 1-249"));
    assert.ok(!classicalPrompt.fullStandalonePrompt.includes("大运许可"));

    for (const kpNo of [1, 42, 249]) {
      const kp = lookupKp249(kpNo);
      const kpPrompt = await buildUnifiedPrompt({
        skillId: "vedic-prashna",
        skillName: `印度 KP 卜卦 (#${kpNo})`,
        question: "下周签约是否顺利？",
        contextJson: {
          school: "vedic-prashna",
          prashna_mode: "KP 1-249 报数卜卦",
          cast_time: "2026-12-28 10:30",
          kp_number: kpNo,
          kp_mapping: kp,
          instant_ascendant: { sign: "摩羯座", degree_in_sign: 12.5, nakshatra: "Shravana" },
          tajika_contact: null,
          chart_a: {
            lagna_ascendant: buildKp249Ascendant(kp),
            planets: { moon: { sign: "巨蟹座", degree_in_sign: 12.5, nakshatra: "Pushya" } },
            vimshottari_dasha: [],
          },
        },
        tone: "balanced",
        ruleMode: "matched",
        transitDate: FIXED_DATE,
      });
      assert.equal(kpPrompt.nineStepCheck.allPassed, true);
      assert.equal(kpPrompt.nineStepCheck.step1.method, "kp249");
      assert.equal(kpPrompt.classics.length, 0, `KP #${kpNo} must not fabricate classics`);
      assert.ok((kpPrompt.projectRules?.length ?? 0) >= 1, `KP #${kpNo} must expose project rule note`);
      assert.ok(kpPrompt.fullStandalonePrompt.includes(`报数编号：第 ${kpNo} 号`));
      assert.ok(!kpPrompt.fullStandalonePrompt.includes("五十六颂"));
      assert.ok(!kpPrompt.fullStandalonePrompt.includes("大运许可"));
      if (kpNo === 42) {
        assert.ok(kpPrompt.fullStandalonePrompt.includes("双子座 0°00′00″ 至 1°53′20″"));
      }
    }
  } finally {
    env.reset();
  }
});

test("V5-S4-REG-03: Preview / Copy / Built-in AI Send 100% parity (auto, edited, cross-system, follow-up), no-key zero-network guard, and static zero-auto-paid-request audit", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  const origFetch = globalThis.fetch;
  try {
    const baziCtx = await buildDeterministicChartForSkill("bazi");
    const opts = {
      skillId: "bazi",
      skillName: "四柱八字（问真细盘）",
      question: "请结合事业与财运给出务实建议",
      contextJson: baziCtx,
      tone: "balanced" as const,
      ruleMode: "full" as const,
      includeClassics: true,
      includeSkillQuotes: true,
      transitDate: FIXED_DATE,
      transitScope: "next_7_days" as const,
      stance: "objective" as const,
      expression: "academic" as const,
      depth: "pro" as const,
      citationMode: "strict_cited" as const,
      selectedDirections: ["月令格局", "喜用调候"],
      attachedItems: [
        { id: "f1", kind: "chart_factor" as const, label: "日主甲木", detail: "日主甲木坐月令" },
      ],
    };

    // 1. Auto-generated Preview === Copy === Built-in Send Payload
    const built = await buildUnifiedPrompt(opts);
    const preparedAuto = await resolveBuiltinAiSendPayload(opts);
    assert.equal(preparedAuto.previewText, built.fullStandalonePrompt);
    assert.equal(preparedAuto.userPrompt, built.fullStandalonePrompt);
    assert.equal(preparedAuto.fingerprint, built.nineStepCheck.fingerprint);
    assert.equal(preparedAuto.isEdited, false);

    // 2. Edited prompt Preview === Copy === Built-in Send Payload (OpenAI-compat + Gemini)
    const edited = `${built.fullStandalonePrompt}\n\n【自定义编辑验证】仅列 3 条重点。`;
    const preparedEdited = await resolveBuiltinAiSendPayload({ ...opts, customEditedPrompt: edited });
    assert.equal(preparedEdited.previewText, edited);
    assert.equal(preparedEdited.userPrompt, edited);
    assert.equal(preparedEdited.isEdited, true);
    assert.equal(preparedEdited.fingerprint, computePromptFingerprint(edited));

    // 3. No API key configured -> refuses with 0 network calls!
    saveSettings({ ...DEFAULT_SETTINGS, llmApiKey: "" });
    const statusNoKey = getBuiltinAiChannelStatus();
    assert.equal(statusNoKey.configured, false);
    assert.ok(statusNoKey.blockedReason?.includes("API Key"));

    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      throw new Error("Should never call network when API key is empty");
    }) as typeof fetch;

    await assert.rejects(
      () => interpretChartOrCastDirect({ ...opts, customEditedPrompt: edited }),
      /API Key/
    );
    assert.equal(fetchCalls, 0, "Empty API key must execute 0 network requests");

    // 4. Mocked OpenAI-compat & Gemini receive byte-for-byte identical prompt text
    const capturedBodies: string[] = [];
    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      const bodyStr = String(init?.body || "");
      capturedBodies.push(bodyStr);
      const parsed = JSON.parse(bodyStr);
      if (parsed.contents) {
        return new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text: "Gemini OK" }] } }] }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({ choices: [{ message: { content: "OpenAI OK" } }] }),
        { status: 200 }
      );
    }) as typeof fetch;

    saveSettings({
      ...DEFAULT_SETTINGS,
      llmProvider: "openai_compat",
      llmBaseUrl: "https://mock-unit.local/v1",
      llmApiKey: "sk-unit-test",
      llmModel: "unit-chat",
    });
    const openAiReply = await interpretChartOrCastDirect({ ...opts, customEditedPrompt: edited });
    assert.equal(openAiReply, "OpenAI OK");
    const openAiSentUser = JSON.parse(capturedBodies[0]).messages.find((m: any) => m.role === "user").content;
    assert.equal(openAiSentUser, edited);

    saveSettings({
      ...DEFAULT_SETTINGS,
      llmProvider: "gemini",
      llmBaseUrl: "https://mock-gemini.local",
      llmApiKey: "gm-unit-test",
      llmModel: "gemini-unit",
    });
    const geminiReply = await interpretChartOrCastDirect({ ...opts, customEditedPrompt: edited });
    assert.equal(geminiReply, "Gemini OK");
    const geminiSentUser = JSON.parse(capturedBodies[1]).contents[0].parts[0].text;
    assert.equal(geminiSentUser, edited);

    // 5. Built-in follow-up preview === built-in follow-up sent
    const followupArgs = {
      skillId: "bazi",
      contextJson: baziCtx,
      history: [{ role: "user" as const, content: "先看上半年" }],
      message: "下半年换岗风险如何？",
      tone: "balanced" as const,
      originalQuestion: opts.question,
      readingSummary: "模拟摘要",
      transitDate: FIXED_DATE,
      transitScope: "single_day" as const,
    };
    const previewFollowup = await resolveBuiltinFollowupPayload(followupArgs);
    await sendFollowupDirect(followupArgs);
    const sentFollowupUser = JSON.parse(capturedBodies[2]).contents[0].parts[0].text;
    assert.equal(sentFollowupUser, previewFollowup.previewText);

    // 6. Cross-system all 4 modes pass 9-step audit & parity
    const crossCtx = {
      school: "cross-system",
      target_date: `${FIXED_DATE}（丙午年 庚子月 甲子日）`,
      evidence_cards: [
        { system_id: "bazi", system_name: "四柱八字", summary_zh: "日主甲木，月令巳月" },
        { system_id: "liuyao-divination", system_name: "六爻纳甲", summary_zh: "本卦乾为天，动爻初九" },
      ],
    };
    for (const cm of ["independent_only", "independent_then_compare", "focused_cross", "divergence_focus"] as const) {
      const cb = await buildUnifiedPrompt({
        skillId: "cross-system",
        skillName: "多盘合参（2 体系联动）",
        question: "近期换工作是否合适？",
        contextJson: crossCtx,
        tone: "balanced",
        ruleMode: "matched",
        crossSystemMode: cm,
        transitDate: FIXED_DATE,
      });
      assert.equal(cb.nineStepCheck.allPassed, true, `cross-system ${cm} failed 9-step`);
      assert.equal(cb.nineStepCheck.step8.crossSystemIsolated, true);
      if (cm === "independent_only") {
        assert.ok(!cb.fullStandalonePrompt.includes("横向对照表"));
      }
    }

    // 7. Static source audit: zero useEffect auto-invoking paid LLM calls + SW bypasses POST & external APIs
    for (const rel of [
      "src/App.tsx",
      "src/screens/ReportChatScreen.tsx",
      "src/components/PromptExportSheet.tsx",
      "src/screens/ChartFormScreen.tsx",
      "src/screens/CastScreen.tsx",
      "src/screens/TarotScreen.tsx",
      "src/screens/VedicPrashnaScreen.tsx",
      "src/screens/NewSystemsScreen.tsx",
      "src/screens/CrossSystemScreen.tsx",
    ]) {
      const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
      const effectBlocks = src.match(/useEffect\s*\([\s\S]{0,600}?\}\s*,/g) || [];
      for (const blk of effectBlocks) {
        assert.ok(
          !/interpretChartOrCastDirect|sendFollowupDirect|analyzeKanxiangDirect|analyzeVedicImageDirect/.test(blk),
          `${rel} must NEVER auto-trigger paid AI inside useEffect`
        );
      }
    }

    const swSrc = fs.readFileSync(path.join(ROOT, "public/sw.js"), "utf8");
    assert.ok(swSrc.includes('req.method !== "GET"'), "SW must bypass non-GET (POST) requests");
    assert.ok(swSrc.includes("url.origin !== self.location.origin"), "SW must bypass cross-origin LLM APIs");
  } finally {
    globalThis.fetch = origFetch;
    env.reset();
  }
});

test("V5-S4-REG-04: S2 -> S3 -> ReportGuideContext -> 9-step prompt + promptWorkspace persistence & legacy settings compatibility", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    // 1. S2 -> S3 -> ReportGuideContext -> buildUnifiedPrompt
    const clarified = buildClarifiedQuestion({
      originalQuestion: "我不想看星盘，只想了解自己长期的事业发展",
      answers: {
        goal: {
          value: "看长期适合的行业定位与发展方向",
          code: "long_fit_industry",
          source: "selected",
        },
      },
      askedRounds: 1,
    });
    const rec = recommendModulesOffline({ clarified });
    assert.equal(rec.primary?.skillId, "bazi");
    assert.ok(!rec.alternatives.some((a) => a.skillId === "western-astro"));

    const guideContext: ReportGuideContext = {
      source: "s3_primary",
      originalQuestion: clarified.originalQuestion,
      confirmedQuestion: clarified.confirmedQuestion,
      track: clarified.track,
      timeHorizon: clarified.timeHorizon,
      subjectType: clarified.subjectType,
      recommendationReason: rec.primary?.reason,
      requiredMaterials: rec.primary?.requiredMaterials,
      scopeAndLimits: rec.primary?.scopeAndLimits,
      missingMaterials: rec.missingMaterials,
      negatedTopics: clarified.negatedTopics,
      excludedSkillIds: rec.excludedSkillIds,
      confirmedAt: clarified.confirmedAt,
    };

    const baziCtx = await buildDeterministicChartForSkill("bazi");
    const built = await buildUnifiedPrompt({
      skillId: "bazi",
      skillName: "四柱八字（问真细盘）",
      question: clarified.confirmedQuestion,
      contextJson: baziCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
      guideContext,
    });
    assert.equal(built.nineStepCheck.allPassed, true);
    assert.equal(built.nineStepCheck.step4.hasGuideContext, true);
    assert.equal(built.nineStepCheck.step4.preservedExactQuestion, true);
    assert.equal(built.nineStepCheck.step4.source, "s3_primary");

    // 2. Persist ReportSession with guideContext + promptWorkspace + edited prompt & reload cleanly
    const session: ReportSession = {
      id: "rep_s4_persist_1",
      createdAt: "2026-12-28T10:30:00.000Z",
      skillId: "bazi",
      skillName: "四柱八字（问真细盘）",
      tone: "balanced",
      question: clarified.confirmedQuestion,
      contextJson: baziCtx,
      readingMarkdown: "离线出盘摘要",
      aiInterpreted: false,
      imagesBase64: ["should_be_stripped_base64"],
      analysisDate: FIXED_DATE,
      analysisScope: "single_day",
      guideContext,
      promptWorkspace: {
        tone: "balanced",
        ruleMode: "matched",
        tScope: "single_day",
        includeClassics: true,
        includeSkillQuotes: false,
        question: clarified.confirmedQuestion,
        stance: "objective",
        expression: "plain",
        depth: "standard",
        citationMode: "moderate",
        selectedDirections: ["月令格局", "事业发展"],
        includeFiveYearTrend: true,
        includeCoreAdvice: true,
        editedPrompt: `${built.fullStandalonePrompt}\n\n【持久化手改段落】`,
        attachedItems: [{ id: "att_1", kind: "chart_factor", label: "日主", detail: "日主甲木" }],
      },
      history: [],
    };
    const saved = saveHistoryItem(session);
    assert.equal(saved.ok, true);

    const reloaded = loadHistory().find((x) => x.id === "rep_s4_persist_1");
    assert.ok(reloaded);
    assert.deepEqual(reloaded.imagesBase64, [], "Private images must stay stripped in history");
    assert.equal(reloaded.guideContext?.source, "s3_primary");
    assert.equal(reloaded.guideContext?.confirmedQuestion, clarified.confirmedQuestion);
    assert.ok(reloaded.promptWorkspace?.editedPrompt?.includes("【持久化手改段落】"));
    assert.equal(reloaded.promptWorkspace?.attachedItems?.length, 1);

    // 3. Legacy settings compatibility (no preferredAiChannel, no fontSize, no S3 prompt prefs)
    globalThis.localStorage.setItem(
      "shushu_v5_settings",
      JSON.stringify({
        theme: "obsidian",
        llmProvider: "openai_compat",
        llmBaseUrl: "https://api.deepseek.com/v1",
        llmApiKey: "sk-legacy-preserved",
        llmModel: "deepseek-chat",
        defaultTone: "brutal_honest",
      })
    );
    const loadedLegacy = loadSettings();
    assert.equal(loadedLegacy.llmApiKey, "sk-legacy-preserved");
    assert.equal(loadedLegacy.fontSize, "md");
    assert.equal(loadedLegacy.preferredAiChannel, "external_copy");
    assert.equal(loadedLegacy.defaultTone, "brutal_honest");
  } finally {
    env.reset();
  }
});
