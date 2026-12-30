import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { installOfflineTestEnv } from "../helpers/offlineEnv";
import { executeCrossSystemOffline } from "../../src/services/crossSystemExecutor";
import { createInitialCrossSystemCalcInputs } from "../../src/services/crossSystemInputValidator";
import {
  bindAttachedItemToScope,
  buildCrossSystemPersonScope,
  extractCrossSystemGuidedOverview,
  filterAttachedItemsForSession,
  resolveCrossSystemFocusDetail,
} from "../../src/services/guideExplainerPilot";
import { buildUnifiedPrompt } from "../../src/services/promptBuilder";
import { buildExternalFollowupPrompt } from "../../src/services/promptWorkspaceUtils";
import {
  resolveBuiltinAiSendPayload,
  resolveBuiltinFollowupPayload,
} from "../../src/services/llmClient";
import { saveSettings } from "../../src/storage";
import type { BirthProfile, CrossSystemEvidenceCard, PromptAttachedItem } from "../../src/types";

installOfflineTestEnv(path.join(process.cwd(), "public"));

const PROFILE_LIN_SHANGHAI: BirthProfile = {
  id: "prof_lin_sh_a",
  name: "林清",
  gender: "female",
  solar_date: "1990-05-12",
  time_str: "08:30",
  city: "上海",
  latitude: 31.23,
  longitude: 121.47,
  timezone: "Asia/Shanghai",
  use_true_solar_time: true,
};

// 同名（林清）但不同档案 ID、性别、生辰、地点与跨时区
const PROFILE_LIN_NEWYORK: BirthProfile = {
  id: "prof_lin_ny_b",
  name: "林清",
  gender: "male",
  solar_date: "1992-11-08",
  time_str: "21:15",
  city: "纽约",
  latitude: 40.71,
  longitude: -74.01,
  timezone: "America/New_York",
  use_true_solar_time: true,
};

const PROFILE_THIRD_PERSON: BirthProfile = {
  id: "prof_third_c",
  name: "周明",
  gender: "male",
  solar_date: "1988-03-20",
  time_str: "14:00",
  city: "北京",
  latitude: 39.9,
  longitude: 116.4,
  timezone: "Asia/Shanghai",
  use_true_solar_time: true,
};

test("V5-S6-C3-01: Real-engine mixed-system job-change synthesis (bazi + liuyao + tarot) extracts real per-subchart focuses, basis fields, and layered citations", async () => {
  const question = "最近想换工作，既想看长期职业方向，又想看下周面试机会";
  const executed = await executeCrossSystemOffline({
    selectedIds: ["bazi", "liuyao-divination", "tarot"],
    question,
    profileA: PROFILE_LIN_SHANGHAI,
    partnerProfile: null,
    calcInputs: createInitialCrossSystemCalcInputs(),
    crossMode: "independent_then_compare",
    manualOverrideMode: true,
    smartPlan: null,
    todayOverride: "2026-04-10",
    nowTimeOverride: "10:15",
    castTimezoneOverride: "Asia/Shanghai",
    seedOverride: 20260410,
  });

  assert.equal(executed.evidenceCards.length, 3);
  const [baziCard, liuyaoCard, tarotCard] = executed.evidenceCards;

  // Scope isolation: only bazi carries person_a; liuyao & tarot are event_only without birth leakage
  assert.equal(baziCard.person_scope, "single_a");
  assert.equal(baziCard.person_a?.profileId, PROFILE_LIN_SHANGHAI.id);
  assert.equal(baziCard.person_b, undefined);
  assert.equal(liuyaoCard.person_scope, "event_only");
  assert.equal(liuyaoCard.person_a, undefined);
  assert.equal(liuyaoCard.person_b, undefined);
  assert.ok(liuyaoCard.cast_meta?.cast_timezone === "Asia/Shanghai");
  assert.equal(tarotCard.person_scope, "event_only");
  assert.equal(tarotCard.person_a, undefined);
  assert.ok(tarotCard.sub_context && Array.isArray((tarotCard.sub_context as any).cards));

  // Guided overview extraction per real sub-chart
  const overview = extractCrossSystemGuidedOverview(executed.ctx, question, "rep_job_1");
  assert.ok(overview);
  assert.equal(overview.subCharts.length, 3);
  assert.ok(overview.totalFocusCount >= 6, `expected >= 6 focuses, got ${overview.totalFocusCount}`);

  for (const sub of overview.subCharts) {
    assert.equal(sub.status, "ready");
    assert.ok(sub.focuses.length > 0, `${sub.systemId} should produce real focuses`);
    for (const f of sub.focuses) {
      assert.equal(f.skillId, sub.systemId);
      assert.ok(f.actualBasis.length > 0, `${sub.systemId} focus must trace back to actual fields`);
      assert.equal(f.attachPayload.reportId, "rep_job_1");
      assert.equal(f.attachPayload.subCardId, sub.subCardId);
      assert.equal(f.attachPayload.systemId, sub.systemId);
      assert.equal(f.attachPayload.provenanceTier, "chart_factor");
    }
  }

  // Provenance layering: bazi resolves local verbatim classics across its real focuses; tarot has compiled digests only (never verbatim)
  const baziDetails = await Promise.all(
    overview.subCharts[0].focuses.map((f) =>
      resolveCrossSystemFocusDetail(overview.subCharts[0], f, question)
    )
  );
  assert.ok(
    baziDetails.some((d) => d.hasVerbatimOriginal),
    "bazi sub-chart focuses should resolve local verbatim classics"
  );

  const tarotDetail = await resolveCrossSystemFocusDetail(
    overview.subCharts[2],
    overview.subCharts[2].focuses[0],
    question
  );
  assert.equal(tarotDetail.hasVerbatimOriginal, false, "tarot must not fabricate verbatim classical texts");
  assert.equal(tarotDetail.fullBookExcerpts.length, 0);
});

test("V5-S6-C3-02: Same-name two-person pair (林清甲 Shanghai vs 林清乙 New York) isolates pair vs single-person scopes without collision", async () => {
  const question = "我们两人的长期相处磨合与我自己本命特点如何";
  const executed = await executeCrossSystemOffline({
    selectedIds: ["bazi", "vedic-synastry", "xiuyao-hehun"],
    question,
    profileA: PROFILE_LIN_SHANGHAI,
    partnerProfile: PROFILE_LIN_NEWYORK,
    calcInputs: createInitialCrossSystemCalcInputs(),
    crossMode: "independent_then_compare",
    manualOverrideMode: true,
    smartPlan: null,
    todayOverride: "2026-04-10",
    nowTimeOverride: "10:15",
    castTimezoneOverride: "Asia/Shanghai",
  });

  const [baziCard, vedicPairCard, xiuyaoPairCard] = executed.evidenceCards;
  assert.equal(baziCard.person_scope, "single_a");
  assert.equal(baziCard.person_a?.profileId, "prof_lin_sh_a");
  assert.equal(baziCard.person_b, undefined, "single-person bazi card must never leak partner profile");

  assert.equal(vedicPairCard.person_scope, "pair_ab");
  assert.equal(vedicPairCard.person_a?.timezone, "Asia/Shanghai");
  assert.equal(vedicPairCard.person_b?.timezone, "America/New_York");
  assert.ok(vedicPairCard.summary_zh.includes("Asia/Shanghai"));
  assert.ok(vedicPairCard.summary_zh.includes("America/New_York"));
  assert.ok(vedicPairCard.summary_zh.includes("甲 · 档案"), "same-name pair summary must disambiguate 甲");
  assert.ok(vedicPairCard.summary_zh.includes("乙 · 档案"), "same-name pair summary must disambiguate 乙");

  assert.equal(xiuyaoPairCard.person_scope, "pair_ab");
  assert.equal(xiuyaoPairCard.person_a?.profileId, "prof_lin_sh_a");
  assert.equal(xiuyaoPairCard.person_b?.profileId, "prof_lin_ny_b");

  const overview = extractCrossSystemGuidedOverview(executed.ctx, question, "rep_pair_same_name");
  assert.ok(overview);
  const [baziSub, vedicSub, xiuyaoSub] = overview.subCharts;

  assert.equal(baziSub.personScope.isSameNamePair, false);
  assert.equal(vedicSub.personScope.isSameNamePair, true);
  assert.equal(xiuyaoSub.personScope.isSameNamePair, true);
  assert.ok(vedicSub.personScope.label.includes("同名区分"));
  assert.ok(vedicSub.personScope.label.includes("Asia/Shanghai"));
  assert.ok(vedicSub.personScope.label.includes("America/New_York"));
  assert.notEqual(baziSub.personScope.key, vedicSub.personScope.key);

  // Partner swap changes personScopeKey -> old partner-bound items are automatically rejected!
  const vedicFocusItem = vedicSub.focuses[0].attachPayload;
  const swappedExec = await executeCrossSystemOffline({
    selectedIds: ["bazi", "vedic-synastry", "xiuyao-hehun"],
    question,
    profileA: PROFILE_LIN_SHANGHAI,
    partnerProfile: PROFILE_THIRD_PERSON,
    calcInputs: createInitialCrossSystemCalcInputs(),
    crossMode: "independent_then_compare",
    manualOverrideMode: true,
    smartPlan: null,
    todayOverride: "2026-04-10",
    nowTimeOverride: "10:15",
    castTimezoneOverride: "Asia/Shanghai",
  });
  const afterPartnerChange = filterAttachedItemsForSession(
    [vedicFocusItem],
    "rep_pair_same_name",
    "cross-system",
    swappedExec.ctx
  );
  assert.equal(afterPartnerChange.length, 0, "stale attachment bound to previous partner must be purged");
});

test("V5-S6-C3-03: Anti-contamination guards (cross-report, cancel/replace, insufficient data, mingyu deferred, compiled/project-rule never disguised as verbatim)", async () => {
  const executed = await executeCrossSystemOffline({
    selectedIds: ["bazi", "tarot"],
    question: "换工作怎么看",
    profileA: PROFILE_LIN_SHANGHAI,
    partnerProfile: null,
    calcInputs: createInitialCrossSystemCalcInputs(),
    crossMode: "independent_then_compare",
    manualOverrideMode: true,
    smartPlan: null,
    todayOverride: "2026-04-10",
    nowTimeOverride: "10:15",
    castTimezoneOverride: "Asia/Shanghai",
    seedOverride: 1001,
  });
  const overview = extractCrossSystemGuidedOverview(executed.ctx, "换工作怎么看", "rep_A")!;
  const baziFocus = overview.subCharts[0].focuses[0].attachPayload;
  const tarotFocus = overview.subCharts[1].focuses[0].attachPayload;

  // 1. Cross-report guard: rep_A items rejected in rep_B
  assert.equal(
    filterAttachedItemsForSession([baziFocus, tarotFocus], "rep_B", "cross-system", executed.ctx).length,
    0
  );

  // 2. Cancel/replace guard: tarot replaced by qimen-forecast -> tarotFocus purged, baziFocus kept
  const replaced = await executeCrossSystemOffline({
    selectedIds: ["bazi", "qimen-forecast"],
    question: "换工作怎么看",
    profileA: PROFILE_LIN_SHANGHAI,
    partnerProfile: null,
    calcInputs: createInitialCrossSystemCalcInputs(),
    crossMode: "independent_then_compare",
    manualOverrideMode: true,
    smartPlan: null,
    todayOverride: "2026-04-10",
    nowTimeOverride: "10:15",
    castTimezoneOverride: "Asia/Shanghai",
    seedOverride: 1001,
  });
  const afterReplace = filterAttachedItemsForSession(
    [baziFocus, tarotFocus],
    "rep_A",
    "cross-system",
    replaced.ctx
  );
  assert.equal(afterReplace.length, 1);
  assert.equal(afterReplace[0].systemId, "bazi");

  // 3. Insufficient data / legacy card without sub_context / deferred mingyu / unknown module
  const incompleteCtx: Record<string, unknown> = {
    school: "cross-system",
    evidence_cards: [
      {
        sub_card_id: "sub_0_bazi",
        system_id: "bazi",
        system_name: "四柱八字",
        summary_zh: "旧版无结构化子盘文本",
      } as CrossSystemEvidenceCard,
      {
        sub_card_id: "sub_1_mingyu",
        system_id: "mingyu",
        system_name: "命宇综合",
        summary_zh: "暂缓模块",
        sub_context: { bazi: { day_master: "甲" } },
      } as CrossSystemEvidenceCard,
      {
        sub_card_id: "sub_2_unknown",
        system_id: "unknown-module",
        system_name: "未知模块",
        summary_zh: "未知",
      } as CrossSystemEvidenceCard,
    ],
  };
  const incompleteOverview = extractCrossSystemGuidedOverview(incompleteCtx, "事业", "rep_inc")!;
  assert.equal(incompleteOverview.totalFocusCount, 0);
  assert.equal(incompleteOverview.subCharts[0].status, "empty_chart");
  assert.equal(incompleteOverview.subCharts[1].status, "deferred");
  assert.equal(incompleteOverview.subCharts[2].status, "unsupported");
  assert.ok(incompleteOverview.subCharts[0].emptyChartNotice?.includes("无据不编"));

  // 4. Project rule & compiled digest can NEVER disguise as verbatim classic_quote
  const forgedProjectRule: PromptAttachedItem = {
    id: "project_rule_fake_1",
    kind: "classic_quote", // maliciously set to classic_quote
    label: "自编规则",
    detail: "仅为项目整理规则",
    provenanceTier: "project_rule",
  };
  const boundRule = bindAttachedItemToScope(forgedProjectRule, {
    reportId: "rep_A",
    subCard: executed.evidenceCards[1],
    subCardIndex: 1,
  });
  assert.equal(boundRule.kind, "chart_factor", "project_rule must be forced to chart_factor");
  assert.equal(boundRule.provenanceTier, "project_rule");

  const compiledDigest: PromptAttachedItem = bindAttachedItemToScope(
    {
      id: "classic_digest_tarot_1",
      kind: "chart_factor",
      label: "[体系整理释义] 塔罗图钥·权杖",
      detail: "火元素行动脉络（非原书逐字原文）",
      provenanceTier: "compiled_digest",
    },
    {
      reportId: "rep_A",
      subCard: executed.evidenceCards[1],
      subCardIndex: 1,
    }
  );
  const built = await buildUnifiedPrompt({
    reportId: "rep_A",
    skillId: "cross-system",
    skillName: "跨术数合参",
    question: "换工作怎么看",
    contextJson: executed.ctx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: "2026-04-10",
    crossSystemMode: "independent_then_compare",
    attachedItems: [boundRule, compiledDigest],
  });
  assert.ok(built.fullStandalonePrompt.includes("【用户点选的盘面分析重点（含整理释义/项目规则，非古籍原文"));
  assert.ok(!built.fullStandalonePrompt.includes("【用户自选附带的古籍原文"));
});

test("V5-S6-C3-04: 5-channel parity (Preview === Builtin Send, External Follow-up & Builtin Follow-up carry identical per-chapter boundaries, guardrails, and bound attachments, offline no-Key)", async () => {
  // Ensure NO API key is configured
  saveSettings({
    theme: "paper",
    llmProvider: "openai_compat",
    llmBaseUrl: "https://api.deepseek.com",
    llmApiKey: "",
    llmModel: "deepseek-chat",
    visionBaseUrl: "",
    visionApiKey: "",
    visionModel: "",
    defaultTone: "balanced",
  });

  const question = "最近想换工作，请分体系评估长期职业方向与眼前面试";
  const executed = await executeCrossSystemOffline({
    selectedIds: ["bazi", "liuyao-divination"],
    question,
    profileA: PROFILE_LIN_SHANGHAI,
    partnerProfile: null,
    calcInputs: createInitialCrossSystemCalcInputs(),
    crossMode: "independent_then_compare",
    manualOverrideMode: true,
    smartPlan: null,
    todayOverride: "2026-04-10",
    nowTimeOverride: "10:15",
    castTimezoneOverride: "Asia/Shanghai",
    seedOverride: 4242,
  });

  const reportId = "rep_parity_1";
  const overview = extractCrossSystemGuidedOverview(executed.ctx, question, reportId)!;
  const baziFocus = overview.subCharts[0].focuses[0].attachPayload;
  const liuyaoFocus = overview.subCharts[1].focuses[0].attachPayload;
  const baziDetails = await Promise.all(
    overview.subCharts[0].focuses.map((f) =>
      resolveCrossSystemFocusDetail(overview.subCharts[0], f, question)
    )
  );
  const firstExcerpt = baziDetails.flatMap((d) => d.fullBookExcerpts)[0];
  assert.ok(firstExcerpt, "expected at least one verbatim full-book excerpt for bazi");

  const verbatimQuote = bindAttachedItemToScope(
    {
      id: `classic_full_${firstExcerpt.id}`,
      kind: "classic_quote",
      label: `《${firstExcerpt.bookTitle}》·${firstExcerpt.chapterTitle}`,
      detail: firstExcerpt.excerpt,
      source: `${firstExcerpt.bookTitle}·${firstExcerpt.chapterTitle}`,
      provenanceTier: "verbatim_original",
    },
    { reportId, subCard: executed.evidenceCards[0], subCardIndex: 0 }
  );

  // Inject a foreign item from another report to verify ALL 5 channels filter it out
  const foreignItem: PromptAttachedItem = {
    id: "foreign_cross_report_item",
    kind: "chart_factor",
    label: "外国报告泄漏项",
    detail: "绝不能出现在当前报告的任何通道中",
    reportId: "rep_OTHER_999",
    systemId: "bazi",
    provenanceTier: "chart_factor",
  };

  const rawAttached = [baziFocus, liuyaoFocus, verbatimQuote, foreignItem];

  // Channel 1 & 2: Prompt Preview (and Copy)
  const previewRes = await buildUnifiedPrompt({
    reportId,
    skillId: "cross-system",
    skillName: "跨术数合参",
    question,
    contextJson: executed.ctx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: "2026-04-10",
    crossSystemMode: "independent_then_compare",
    attachedItems: rawAttached,
  });

  // Channel 3: Built-in AI Send Payload
  const builtinSend = await resolveBuiltinAiSendPayload({
    reportId,
    skillId: "cross-system",
    skillName: "跨术数合参",
    question,
    contextJson: executed.ctx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: "2026-04-10",
    crossSystemMode: "independent_then_compare",
    attachedItems: rawAttached,
  });

  assert.equal(builtinSend.previewText, previewRes.fullStandalonePrompt, "Preview === Builtin Send byte-for-byte");
  assert.equal(builtinSend.channel.configured, false, "works completely without API key");
  assert.ok(previewRes.fullStandalonePrompt.includes("严格按"));
  assert.ok(previewRes.fullStandalonePrompt.includes("严禁"));
  assert.ok(previewRes.fullStandalonePrompt.includes("不得"));
  assert.ok(previewRes.fullStandalonePrompt.includes("必须"));
  assert.ok(previewRes.fullStandalonePrompt.includes(baziFocus.label));
  assert.ok(previewRes.fullStandalonePrompt.includes(liuyaoFocus.label));
  assert.ok(previewRes.fullStandalonePrompt.includes(firstExcerpt.bookTitle));
  assert.ok(!previewRes.fullStandalonePrompt.includes("外国报告泄漏项"));

  // Channel 4: External Follow-up (100% offline, no Key)
  const externalFollowup = buildExternalFollowupPrompt({
    kind: "cross_verify",
    reportId,
    skillId: "cross-system",
    skillName: "跨术数合参",
    originalQuestion: question,
    contextJson: executed.ctx,
    transitDate: "2026-04-10",
    crossSystemMode: "independent_then_compare",
    attachedItems: rawAttached,
  });
  assert.ok(externalFollowup.includes("严格按照"));
  assert.ok(externalFollowup.includes("严禁"));
  assert.ok(externalFollowup.includes("不得"));
  assert.ok(externalFollowup.includes("必须"));
  assert.ok(externalFollowup.includes("合参分章作用域与边界"));
  assert.ok(externalFollowup.includes(baziFocus.label));
  assert.ok(externalFollowup.includes(liuyaoFocus.label));
  assert.ok(externalFollowup.includes(firstExcerpt.bookTitle));
  assert.ok(!externalFollowup.includes("外国报告泄漏项"));

  // Channel 5: Built-in Follow-up Payload
  const builtinFollowup = await resolveBuiltinFollowupPayload({
    reportId,
    skillId: "cross-system",
    contextJson: executed.ctx,
    history: [],
    message: "请核对这两个分章的分歧点",
    tone: "balanced",
    originalQuestion: question,
    readingSummary: executed.offlineMd,
    transitDate: "2026-04-10",
    transitScope: "single_day",
    crossSystemMode: "independent_then_compare",
    attachedItems: rawAttached,
  });
  assert.ok(builtinFollowup.systemPrompt.includes("严格按照"));
  assert.ok(builtinFollowup.systemPrompt.includes("严禁"));
  assert.ok(builtinFollowup.userPrompt.includes("合参分章作用域与独立证据"));
  assert.ok(builtinFollowup.userPrompt.includes("四柱八字"));
  assert.ok(builtinFollowup.userPrompt.includes("六爻纳甲"));
  assert.ok(builtinFollowup.userPrompt.includes(baziFocus.label));
  assert.ok(builtinFollowup.userPrompt.includes(liuyaoFocus.label));
  assert.ok(builtinFollowup.userPrompt.includes(firstExcerpt.bookTitle));
  assert.ok(!builtinFollowup.userPrompt.includes("外国报告泄漏项"));

  // Verify buildCrossSystemPersonScope does not expose partner on single_a
  assert.ok(!buildCrossSystemPersonScope(executed.evidenceCards[0]).label.includes("乙方"));
});

test("V5-S6-C3-05: Strict invalid sub_context ({}), missing person_b/person_a, same-person pair, and same-ID data mutation purge focuses & citations across all 5 channels", async () => {
  const question = "我们两人的长期相处磨合与我自己本命特点如何";
  const reportId = "rep_c302_strict";
  const executed = await executeCrossSystemOffline({
    selectedIds: ["bazi", "vedic-synastry", "xiuyao-hehun"],
    question,
    profileA: PROFILE_LIN_SHANGHAI,
    partnerProfile: PROFILE_LIN_NEWYORK,
    calcInputs: createInitialCrossSystemCalcInputs(),
    crossMode: "independent_then_compare",
    manualOverrideMode: true,
    smartPlan: null,
    todayOverride: "2026-04-10",
    nowTimeOverride: "10:15",
    castTimezoneOverride: "Asia/Shanghai",
  });

  const overview = extractCrossSystemGuidedOverview(executed.ctx, question, reportId)!;
  const [baziSub, vedicSub, xiuyaoSub] = overview.subCharts;
  assert.equal(baziSub.status, "ready");
  assert.equal(vedicSub.status, "ready");
  assert.equal(xiuyaoSub.status, "ready");

  const baziFocus = baziSub.focuses[0].attachPayload;
  const vedicFocus = vedicSub.focuses[0].attachPayload;
  const xiuyaoFocus = xiuyaoSub.focuses[0].attachPayload;
  const baziQuote = bindAttachedItemToScope(
    {
      id: "classic_bazi_test_quote",
      kind: "classic_quote",
      label: "《子平真诠》·论用神",
      detail: "八字用神，专求月令，以日干配月令地支。（哨兵_STALE_BAZI_QUOTE）",
      source: "子平真诠·论用神",
      provenanceTier: "verbatim_original",
    },
    { reportId, subCard: executed.evidenceCards[0], subCardIndex: 0 }
  );

  // 1) Independent acceptance failure #1 repro: mutate bazi sub_context to {}
  const emptyBaziCards = executed.evidenceCards.map((c, i) =>
    i === 0 ? { ...c, sub_context: {} } : c
  );
  const emptyBaziCtx = { ...executed.ctx, evidence_cards: emptyBaziCards };
  const emptyBaziOverview = extractCrossSystemGuidedOverview(emptyBaziCtx, question, reportId)!;
  assert.equal(emptyBaziOverview.subCharts[0].status, "empty_chart");
  assert.equal(emptyBaziOverview.subCharts[0].focuses.length, 0);
  assert.equal(emptyBaziOverview.subCharts[0].subContext, null);

  const emptyBaziDetail = await resolveCrossSystemFocusDetail(
    emptyBaziOverview.subCharts[0],
    baziSub.focuses[0],
    question
  );
  assert.equal(emptyBaziDetail.matched, false);
  assert.equal(emptyBaziDetail.fullBookExcerpts.length, 0);

  const filteredAfterEmptyBazi = filterAttachedItemsForSession(
    [baziFocus, baziQuote, vedicFocus],
    reportId,
    "cross-system",
    emptyBaziCtx
  );
  assert.equal(filteredAfterEmptyBazi.length, 1, "bazi focus & quote must be purged when sub_context is {}");
  assert.equal(filteredAfterEmptyBazi[0].systemId, "vedic-synastry");

  // Verify ALL 5 channels reject the stale bazi focus & quote
  const p1 = await buildUnifiedPrompt({
    reportId,
    skillId: "cross-system",
    skillName: "跨术数合参",
    question,
    contextJson: emptyBaziCtx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: "2026-04-10",
    crossSystemMode: "independent_then_compare",
    attachedItems: [baziFocus, baziQuote, vedicFocus],
  });
  const s1 = await resolveBuiltinAiSendPayload({
    reportId,
    skillId: "cross-system",
    skillName: "跨术数合参",
    question,
    contextJson: emptyBaziCtx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: "2026-04-10",
    crossSystemMode: "independent_then_compare",
    attachedItems: [baziFocus, baziQuote, vedicFocus],
  });
  const ef1 = buildExternalFollowupPrompt({
    kind: "cross_verify",
    reportId,
    skillId: "cross-system",
    skillName: "跨术数合参",
    originalQuestion: question,
    contextJson: emptyBaziCtx,
    transitDate: "2026-04-10",
    crossSystemMode: "independent_then_compare",
    attachedItems: [baziFocus, baziQuote, vedicFocus],
  });
  const bf1 = await resolveBuiltinFollowupPayload({
    reportId,
    skillId: "cross-system",
    contextJson: emptyBaziCtx,
    history: [],
    message: "核对分盘",
    tone: "balanced",
    originalQuestion: question,
    readingSummary: executed.offlineMd,
    transitDate: "2026-04-10",
    transitScope: "single_day",
    crossSystemMode: "independent_then_compare",
    attachedItems: [baziFocus, baziQuote, vedicFocus],
  });
  for (const text of [p1.fullStandalonePrompt, s1.previewText, ef1, bf1.userPrompt]) {
    assert.ok(!text.includes(baziFocus.label), "stale bazi focus must not leak into any channel");
    assert.ok(!text.includes("八字用神，专求月令"), "stale bazi quote must not leak into any channel");
  }

  // 2) Independent acceptance failure #2 repro: delete person_b from pair_ab cards
  const missingPartnerCards = executed.evidenceCards.map((c) =>
    c.person_scope === "pair_ab" ? { ...c, person_b: undefined } : c
  );
  const missingPartnerCtx = { ...executed.ctx, evidence_cards: missingPartnerCards };
  const missingPartnerOverview = extractCrossSystemGuidedOverview(
    missingPartnerCtx,
    question,
    reportId
  )!;
  assert.equal(missingPartnerOverview.subCharts[1].status, "empty_chart", "vedic-synastry without person_b must NOT be ready");
  assert.equal(missingPartnerOverview.subCharts[1].focuses.length, 0, "vedic-synastry without person_b must yield 0 focuses");
  assert.equal(missingPartnerOverview.subCharts[1].subContext, null);
  assert.ok(missingPartnerOverview.subCharts[1].emptyChartNotice?.includes("乙方"));
  assert.equal(missingPartnerOverview.subCharts[2].status, "empty_chart", "xiuyao-hehun without person_b must NOT be ready");
  assert.equal(missingPartnerOverview.subCharts[2].focuses.length, 0);

  const missingPartnerDetail = await resolveCrossSystemFocusDetail(
    missingPartnerOverview.subCharts[1],
    vedicSub.focuses[0],
    question
  );
  assert.equal(missingPartnerDetail.matched, false);

  const filteredAfterMissingB = filterAttachedItemsForSession(
    [baziFocus, vedicFocus, xiuyaoFocus],
    reportId,
    "cross-system",
    missingPartnerCtx
  );
  assert.equal(filteredAfterMissingB.length, 1, "pair focuses must be purged when person_b is deleted");
  assert.equal(filteredAfterMissingB[0].systemId, "bazi");

  // 3) Same-person pair_ab (person_a.profileId === person_b.profileId) and missing person_a on single_a
  const badIdentityCards = [
    { ...executed.evidenceCards[0], person_a: undefined },
    { ...executed.evidenceCards[1], person_b: { ...executed.evidenceCards[1].person_a! } },
  ];
  const badIdentityOverview = extractCrossSystemGuidedOverview(
    { ...executed.ctx, evidence_cards: badIdentityCards },
    question,
    reportId
  )!;
  assert.equal(badIdentityOverview.subCharts[0].status, "empty_chart");
  assert.equal(badIdentityOverview.subCharts[0].focuses.length, 0);
  assert.equal(badIdentityOverview.subCharts[1].status, "empty_chart");
  assert.equal(badIdentityOverview.subCharts[1].focuses.length, 0);

  // 4) Same reportId + same subCardId + same person_a, but sub_context mutated to a DIFFERENT valid Bazi chart (同ID换数据)
  const thirdExec = await executeCrossSystemOffline({
    selectedIds: ["bazi", "tarot"],
    question: "看事业",
    profileA: PROFILE_THIRD_PERSON,
    partnerProfile: null,
    calcInputs: createInitialCrossSystemCalcInputs(),
    crossMode: "independent_then_compare",
    manualOverrideMode: true,
    smartPlan: null,
    todayOverride: "2026-04-10",
    nowTimeOverride: "10:15",
    castTimezoneOverride: "Asia/Shanghai",
    seedOverride: 777,
  });
  const mutatedSameIdCards = executed.evidenceCards.map((c, i) =>
    i === 0 ? { ...c, sub_context: thirdExec.evidenceCards[0].sub_context } : c
  );
  const mutatedSameIdCtx = { ...executed.ctx, evidence_cards: mutatedSameIdCards };
  const afterSameIdMutation = filterAttachedItemsForSession(
    [baziFocus, baziQuote, vedicFocus],
    reportId,
    "cross-system",
    mutatedSameIdCtx
  );
  assert.equal(
    afterSameIdMutation.length,
    1,
    "same reportId + same subCardId with mutated sub_context data must purge old bazi focus & quote"
  );
  assert.equal(afterSameIdMutation[0].systemId, "vedic-synastry");
});

test("V5-S6-C3-06: rankDirectionsDynamically prioritizes question-relevant directions and demotes timing when unavailable", async () => {
  const { rankDirectionsDynamically } = await import("../../src/components/PromptOptionsPanel");
  const { buildDeterministicChartForSkill } = await import("../helpers/deterministicFixtures");
  const directions = [
    "五行喜忌与调候",
    "大运与流年走势",
    "感情婚姻与配偶宫",
    "事业发展与官杀格局",
    "健康体质与疾厄宫",
  ];
  const realBaziFull = await buildDeterministicChartForSkill("bazi");
  const realBaziNoTiming: Record<string, unknown> = {
    ...realBaziFull,
    da_yun: [],
    bazi:
      realBaziFull.bazi && typeof realBaziFull.bazi === "object"
        ? { ...(realBaziFull.bazi as Record<string, unknown>), da_yun: [], dayun: undefined }
        : realBaziFull.bazi,
  };
  const careerRank = rankDirectionsDynamically(
    directions,
    "我近期想换工作，问事业发展和岗位选择",
    realBaziNoTiming,
    {
      purpose: "personal_natal",
      allowLifeDomains: true,
      allowFiveYearTrend: false,
      defaultFiveYearTrend: false,
      allowCoreAdvice: true,
      shortTermQuestionDetected: false,
    },
    "bazi"
  );
  assert.equal(careerRank.ordered[0], "事业发展与官杀格局");
  assert.ok(careerRank.recommendedSet.has("事业发展与官杀格局"));
  assert.ok(!careerRank.recommendedSet.has("大运与流年走势"), "timing direction must be forbidden when allowFiveYearTrend is false and no da_yun");

  const loveRank = rankDirectionsDynamically(
    directions,
    "我们这段感情和婚姻前景如何",
    realBaziFull,
    {
      purpose: "personal_natal",
      allowLifeDomains: true,
      allowFiveYearTrend: true,
      defaultFiveYearTrend: true,
      allowCoreAdvice: true,
      shortTermQuestionDetected: false,
    },
    "bazi"
  );
  assert.equal(loveRank.ordered[0], "感情婚姻与配偶宫");
  assert.ok(loveRank.recommendedSet.has("感情婚姻与配偶宫"));
});
