import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import { FIXED_ANON_PROFILE, FIXED_DATE } from "../helpers/deterministicFixtures.ts";
import { SKILL_CATALOG } from "../../src/registry/skillRegistry.ts";
import { calculateXuankongOffline } from "../../src/engines/chinese/xuankongEngine.ts";
import { calculateZeriOffline, ZERI_MAX_SCAN_DAYS } from "../../src/engines/chinese/zeriEngine.ts";
import { calculateVedicChartOffline } from "../../src/engines/vedicEngine.ts";
import { recommendModulesOffline } from "../../src/services/moduleRecommender.ts";
import { recommendCrossSystemOffline } from "../../src/services/crossSystemRecommender.ts";
import {
  buildCrossSystemDraftFingerprint,
  createInitialCrossSystemCalcInputs,
  CROSS_SYSTEM_MODULE_CONTRACTS,
  validateCrossSystemInputs,
  validateXuankongInput,
  validateZeriInput,
} from "../../src/services/crossSystemInputValidator.ts";
import { executeCrossSystemOffline } from "../../src/services/crossSystemExecutor.ts";
import { buildUnifiedPrompt } from "../../src/services/promptBuilder.ts";
import { DEFAULT_SETTINGS, saveSettings } from "../../src/storage.ts";
import type { BirthProfile, CrossSystemEvidenceCard } from "../../src/types.ts";

const ROOT = process.cwd();

const PROFILE_A_BEIJING: BirthProfile = {
  ...FIXED_ANON_PROFILE,
  id: "s51_profile_a_bj",
  name: "匿名甲方北京",
  gender: "male",
  solar_date: "1992-05-18",
  time_str: "10:30",
  city: "北京",
  latitude: 39.9042,
  longitude: 116.4074,
  timezone: "Asia/Shanghai",
  use_true_solar_time: true,
};

const PROFILE_B_TOKYO: BirthProfile = {
  id: "s51_profile_b_tyo",
  name: "伴侣乙方东京",
  gender: "female",
  solar_date: "1994-11-08",
  time_str: "06:45",
  city: "东京",
  latitude: 35.6762,
  longitude: 139.6503,
  timezone: "Asia/Tokyo",
  use_true_solar_time: true,
};

test("V5-S5.1-REG-01: Pure fengshui queries never force zeri/签约/九运午向; missing & contradictory sitting/facing/period are strictly blocked while 坐南朝北八运落成 computes exact 8运坐午向子", () => {
  // 1. "家里风水怎么样" -> zero zeri-huangli in single OR smart cross-system!
  const recPlain = recommendModulesOffline({ originalQuestion: "家里风水怎么样" });
  assert.equal(recPlain.primary?.skillId, "xuankong-feixing");
  assert.equal(
    recPlain.alternatives.some((a) => a.skillId === "zeri-huangli"),
    false,
    "Pure fengshui question must NEVER append zeri-huangli"
  );
  assert.ok(recPlain.missingMaterials.join(" ").includes("坐向"));
  assert.ok(recPlain.missingMaterials.join(" ").includes("元运"));

  const crossPlain = recommendCrossSystemOffline({ originalQuestion: "家里风水怎么样" });
  assert.equal(crossPlain.eligible, false);
  assert.equal(crossPlain.blockedReason, "missing_materials_no_pair");
  assert.equal(crossPlain.plan, null);

  // 2. "坐南朝北八运落成，家里风水怎么样" -> still NO explicit date-selection need -> zero zeri-huangli!
  const qSouthNorth8 = "坐南朝北八运落成，家里风水怎么样";
  const recSN8 = recommendModulesOffline({ originalQuestion: qSouthNorth8 });
  assert.equal(recSN8.primary?.skillId, "xuankong-feixing");
  assert.equal(recSN8.alternatives.length, 0, "No explicit date need => no zeri-huangli alternative");

  const crossSN8 = recommendCrossSystemOffline({ originalQuestion: qSouthNorth8 });
  assert.equal(crossSN8.eligible, false, "Pure fengshui without explicit date need must NOT force cross-system with zeri");
  assert.equal(crossSN8.plan, null);

  // 3. Initial calc inputs MUST be empty (zero default 9运 / 午向)
  const initInputs = createInitialCrossSystemCalcInputs(2026);
  assert.equal(initInputs.xuankong.period, null);
  assert.equal(initInputs.xuankong.facingMountain, "");

  // 4. Missing period / facing blocked strictly
  const missingBoth = validateXuankongInput(initInputs.xuankong, qSouthNorth8);
  assert.equal(missingBoth.ok, false);
  assert.ok(missingBoth.errors.some((e) => e.includes("元运")));
  assert.ok(missingBoth.errors.some((e) => e.includes("坐向")));

  assert.throws(
    () => calculateXuankongOffline({ question: qSouthNorth8, strict: true }),
    /元运|坐向/
  );

  // 5. Contradiction: "坐南朝北八运落成" vs "9运 坐子向午(午)" -> BLOCKS BOTH period & direction contradictions!
  const wrongNineWu = validateXuankongInput(
    { period: 9, facingMountain: "午", buildYear: "", compassDegree: "", annualYear: "2026" },
    qSouthNorth8
  );
  assert.equal(wrongNineWu.ok, false);
  assert.ok(wrongNineWu.errors.some((e) => e.includes("元运矛盾") && e.includes("8运") && e.includes("9运")));
  assert.ok(wrongNineWu.errors.some((e) => e.includes("坐向矛盾") && e.includes("坐南朝北")));

  // 6. Period-only contradiction & facing-only contradiction & buildYear contradiction & compass contradiction & invalid opposite pair
  assert.equal(
    validateXuankongInput(
      { period: 9, facingMountain: "子", buildYear: "", compassDegree: "", annualYear: "2026" },
      qSouthNorth8
    ).ok,
    false
  );
  assert.equal(
    validateXuankongInput(
      { period: 8, facingMountain: "午", buildYear: "", compassDegree: "", annualYear: "2026" },
      qSouthNorth8
    ).ok,
    false
  );
  assert.equal(
    validateXuankongInput(
      { period: 9, facingMountain: "午", buildYear: "2016", compassDegree: "", annualYear: "2026" },
      "2016年落成房子看风水"
    ).ok,
    false
  );
  assert.equal(
    validateXuankongInput(
      { period: 8, facingMountain: "午", buildYear: "", compassDegree: "0", annualYear: "2026" },
      "看风水"
    ).ok,
    false
  );
  assert.equal(
    validateXuankongInput(
      { period: 8, facingMountain: "子", buildYear: "", compassDegree: "", annualYear: "2026" },
      "坐午向卯八运落成"
    ).ok,
    false
  );

  // 7. Valid 坐南朝北八运落成 -> period 8 + facing 子 (坐午向子) + buildYear 2016 + compass 0° PASSES & computes exact 8运·坐午向子
  const validSN8 = validateXuankongInput(
    { period: 8, facingMountain: "子", buildYear: "2016", compassDegree: "0", annualYear: "2026" },
    qSouthNorth8
  );
  assert.equal(validSN8.ok, true);
  const res = calculateXuankongOffline({
    question: qSouthNorth8,
    period: 8,
    facing_mountain: "子",
    year: 2026,
    strict: true,
  });
  assert.equal(res.contextJson.period, "8运");
  assert.equal(res.contextJson.chart_title, "8运 · 坐午向子");
  assert.ok(String(res.contextJson.sitting_mountain).startsWith("午山"));
  assert.ok(String(res.contextJson.facing_mountain).startsWith("子向"));
  assert.ok(!res.offlineMarkdown.includes("坐子向午"));
  assert.ok(!res.offlineMarkdown.includes("第 9 运"));
});

test("V5-S5.1-REG-02: Zeri only enters cross-system on explicit date need, requires real event & start/end dates, and forbids default 签约, today+30d, and silent truncation", () => {
  // 1. Explicit fengshui + move-in date need -> optional environment_date_cross IS allowed
  const qBoth = "坐南朝北八运落成，家里风水怎么样，顺便想挑个搬家入宅的好日子";
  const crossBoth = recommendCrossSystemOffline({ originalQuestion: qBoth });
  assert.equal(crossBoth.eligible, true);
  assert.ok(crossBoth.plan);
  assert.equal(crossBoth.plan.scenarioType, "environment_date_cross");
  assert.deepEqual(
    crossBoth.plan.slots.map((s) => s.skillId),
    ["xuankong-feixing", "zeri-huangli"]
  );

  // 2. Initial Zeri inputs MUST be empty (zero default 签约 or today+30d)
  const initInputs = createInitialCrossSystemCalcInputs(2026);
  assert.equal(initInputs.zeri.eventType, "");
  assert.equal(initInputs.zeri.startDate, "");
  assert.equal(initInputs.zeri.endDate, "");
  assert.equal(validateZeriInput(initInputs.zeri).ok, false);

  // 3. Strict negative cases: missing event, invalid date (2026-02-30), inverted dates, over-60-day range (NO silent truncation!)
  assert.equal(
    validateZeriInput({ eventType: "", startDate: "2026-05-01", endDate: "2026-05-10" }).ok,
    false
  );
  assert.equal(
    validateZeriInput({ eventType: "入宅", startDate: "2026-02-30", endDate: "2026-03-05" }).ok,
    false
  );
  assert.equal(
    validateZeriInput({ eventType: "入宅", startDate: "2026-05-20", endDate: "2026-05-10" }).ok,
    false
  );
  const overLimit = validateZeriInput({ eventType: "入宅", startDate: "2026-05-01", endDate: "2026-07-20" });
  assert.equal(overLimit.ok, false);
  assert.ok(overLimit.errors.some((e) => e.includes("静默截断") && e.includes(String(ZERI_MAX_SCAN_DAYS))));

  assert.throws(
    () =>
      calculateZeriOffline({
        question: "搬家择日",
        event_type: "入宅",
        start_date: "2026-05-01",
        end_date: "2026-08-01",
        strict: true,
      }),
    /静默截断/
  );
  assert.throws(
    () =>
      calculateZeriOffline({
        question: "搬家择日",
        event_type: "",
        start_date: "2026-05-01",
        end_date: "2026-05-07",
        strict: true,
      }),
    /签约|事项/
  );

  // 4. Short range (< 14 days, e.g., 5 days) scans EXACTLY 5 days (no silent expansion to 14!)
  const res5 = calculateZeriOffline({
    question: "搬家入宅择日",
    event_type: "入宅",
    start_date: "2026-05-01",
    end_date: "2026-05-05",
    strict: true,
  });
  assert.equal(res5.contextJson.event_type, "入宅");
  assert.equal(res5.contextJson.scan_days, 5);
  assert.equal(res5.contextJson.date_range, "2026-05-01 至 2026-05-05（共扫描 5 天）");
  const topDays = res5.contextJson.top_days as Array<{ date: string }>;
  assert.equal(topDays.length, 5);
  for (const d of topDays) {
    assert.ok(d.date >= "2026-05-01" && d.date <= "2026-05-05", `Out-of-range date leaked: ${d.date}`);
  }
});

test("V5-S5.1-REG-03: All 41 modules audited — all 25 cross-system modules pass UI-input -> engine -> evidence -> real prompt & anti-leakage checks, and all 16 restricted modules (incl. mingyu) are explicitly blocked", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    saveSettings({ ...DEFAULT_SETTINGS, language: "zh-CN", llmApiKey: "" });

    // Partition verification across all 41 registered modules
    assert.equal(SKILL_CATALOG.length, 41);
    assert.equal(Object.keys(CROSS_SYSTEM_MODULE_CONTRACTS).length, 41);
    const smartManual = Object.values(CROSS_SYSTEM_MODULE_CONTRACTS).filter(
      (c) => c.supportScope === "smart_and_manual"
    );
    const manualOnly = Object.values(CROSS_SYSTEM_MODULE_CONTRACTS).filter(
      (c) => c.supportScope === "manual_only"
    );
    const restricted = Object.values(CROSS_SYSTEM_MODULE_CONTRACTS).filter(
      (c) => c.supportScope === "restricted_standalone_only"
    );
    assert.equal(smartManual.length, 19);
    assert.equal(manualOnly.length, 6);
    assert.equal(restricted.length, 16);

    const baseCalc = createInitialCrossSystemCalcInputs(2026);
    baseCalc.xuankong = { period: 8, facingMountain: "子", buildYear: "2016", compassDegree: "0", annualYear: "2026" };
    baseCalc.zeri = { eventType: "入宅", startDate: "2026-05-01", endDate: "2026-05-07" };
    baseCalc.liuyao = { mode: "manual", manualInput: "7,8,9,7,8,6" };
    baseCalc.qimen = { mode: "number", manualInput: "9,5,3" };
    baseCalc.meihua = { mode: "number", manualInput: "18,25,3" };
    baseCalc.jinkoujue = { mode: "number", manualInput: "18" };
    baseCalc.xiaochengtu = { mode: "manual", manualInput: "789786" };
    baseCalc.huangjiJingshi = { targetYear: "2026" };
    baseCalc.yanqin = { targetDate: FIXED_DATE, timeStr: "10:30" };

    // 1. Audit EVERY ONE of the 25 supported cross-system modules end-to-end
    const supportedIds = [...smartManual, ...manualOnly].map((c) => c.id);
    assert.equal(supportedIds.length, 25);

    for (const sid of supportedIds) {
      const contract = CROSS_SYSTEM_MODULE_CONTRACTS[sid];
      const companion = sid === "tarot" ? "liuyao-divination" : "tarot";
      const q =
        sid === "xuankong-feixing"
          ? "坐南朝北八运落成，家里风水怎么样"
          : sid === "zeri-huangli"
          ? "搬家入宅择日参考"
          : "请按本体系真实盘面给出专业分析";

      const exec = await executeCrossSystemOffline({
        selectedIds: [sid, companion],
        question: q,
        profileA: PROFILE_A_BEIJING,
        partnerProfile: contract.usesPartner ? PROFILE_B_TOKYO : null,
        calcInputs: baseCalc,
        crossMode: "independent_then_compare",
        manualOverrideMode: true,
        smartPlan: null,
        todayOverride: FIXED_DATE,
        nowTimeOverride: "10:30",
        seedOverride: 20260501,
      });

      const card = exec.evidenceCards.find((c) => c.system_id === sid);
      assert.ok(card, `Missing evidence card for ${sid}`);
      assert.ok(card.summary_zh.trim().length > 30, `Empty/short summary for ${sid}`);

      // Verify non-birth modules do NOT leak Profile A's birth date/name into their evidence card!
      if (!contract.usesBirthDate) {
        assert.ok(
          !card.summary_zh.includes(PROFILE_A_BEIJING.solar_date),
          `Non-birth module ${sid} leaked profileA birth date`
        );
        assert.ok(
          !card.summary_zh.includes(PROFILE_A_BEIJING.name),
          `Non-birth module ${sid} leaked profileA name`
        );
      }
      // Verify non-pair modules NEVER leak Partner B!
      if (contract.forbidPartnerLeakage) {
        assert.ok(
          !card.summary_zh.includes(PROFILE_B_TOKYO.name),
          `Non-pair module ${sid} leaked partner name`
        );
        assert.ok(
          !card.summary_zh.includes(PROFILE_B_TOKYO.solar_date),
          `Non-pair module ${sid} leaked partner birth date`
        );
      }

      // Build real cross-system prompt and verify 9-step audit passes cleanly
      const built = await buildUnifiedPrompt({
        skillId: "cross-system",
        skillName: `多盘合参（${card.system_name}）`,
        question: q,
        contextJson: exec.ctx,
        tone: "balanced",
        ruleMode: "matched",
        transitDate: FIXED_DATE,
        crossSystemMode: "independent_then_compare",
      });
      assert.equal(
        built.nineStepCheck.allPassed,
        true,
        `9-step check failed for cross-system containing ${sid}: ${JSON.stringify(built.nineStepCheck.step8)}`
      );
      assert.ok(built.fullStandalonePrompt.includes(card.system_name));
    }

    // 2. Also verify KP 1-249 mode inside vedic-prashna cross-system!
    const kpCalc = { ...baseCalc, vedicPrashna: { mode: "kp249" as const, kpNumber: "42" } };
    const kpExec = await executeCrossSystemOffline({
      selectedIds: ["vedic-prashna", "liuyao-divination"],
      question: "下周谈判结果如何",
      profileA: PROFILE_A_BEIJING,
      partnerProfile: null,
      calcInputs: kpCalc,
      crossMode: "independent_then_compare",
      manualOverrideMode: true,
      smartPlan: null,
      todayOverride: FIXED_DATE,
      nowTimeOverride: "10:30",
      seedOverride: 20260501,
    });
    const kpCard = kpExec.evidenceCards.find((c) => c.system_id === "vedic-prashna")!;
    assert.ok(kpCard.summary_zh.includes("第 42 号"));
    assert.ok(kpCard.summary_zh.includes("双子座 0°00′00″ 至 1°53′20″"));
    assert.ok(!kpExec.offlineMd.includes("甲方档案"), "Pure divination combo must not print unrelated birth profile");

    // 3. Verify EVERY ONE of the 16 restricted standalone modules (including mingyu) is explicitly blocked!
    for (const c of restricted) {
      const check = validateCrossSystemInputs({
        selectedIds: [c.id, "tarot"],
        question: "测试限制模块",
        profileA: PROFILE_A_BEIJING,
        partnerProfile: null,
        calcInputs: baseCalc,
      });
      assert.equal(check.ok, false, `Restricted module ${c.id} should be rejected from cross-system`);
      assert.ok(
        check.errors.some((e) => e.includes(c.id) && e.includes("不支持")),
        `Restricted module ${c.id} missing explicit restriction message`
      );
    }
  } finally {
    env.reset();
  }
});

test("V5-S5.1-REG-04: Draft fingerprint invalidates whenever question, profile content, partner content, or ANY calc input changes, and stays stable for same-input AI retry", () => {
  const calc = createInitialCrossSystemCalcInputs(2026);
  calc.xuankong = { period: 8, facingMountain: "子", buildYear: "2016", compassDegree: "0", annualYear: "2026" };
  calc.zeri = { eventType: "入宅", startDate: "2026-05-01", endDate: "2026-05-07" };

  const baseArgs = {
    question: "坐南朝北八运落成，家里风水与入宅吉日",
    selectedIds: ["xuankong-feixing", "zeri-huangli", "vedic-synastry", "liuyao-divination"],
    crossMode: "independent_then_compare" as const,
    manualOverrideMode: true,
    profileA: PROFILE_A_BEIJING,
    partnerProfile: PROFILE_B_TOKYO,
    calcInputs: calc,
  };

  const fpBase = buildCrossSystemDraftFingerprint(baseArgs);
  // Identical retry -> MUST match exact fingerprint (同问题AI重试不换盘)
  const fpSameRetry = buildCrossSystemDraftFingerprint({
    ...baseArgs,
    profileA: { ...PROFILE_A_BEIJING },
    partnerProfile: { ...PROFILE_B_TOKYO },
    calcInputs: JSON.parse(JSON.stringify(calc)),
  });
  assert.equal(fpSameRetry, fpBase, "Exact same inputs must keep identical fingerprint for AI retry");

  // Mutating ANY single axis -> MUST invalidate fingerprint (禁止复用旧盘!)
  const mutations: Array<[string, Parameters<typeof buildCrossSystemDraftFingerprint>[0]]> = [
    ["question changed", { ...baseArgs, question: "换一个问题：近期合作如何" }],
    ["profileA time_str edited (same ID)", { ...baseArgs, profileA: { ...PROFILE_A_BEIJING, time_str: "11:00" } }],
    ["profileA longitude edited (same ID)", { ...baseArgs, profileA: { ...PROFILE_A_BEIJING, longitude: 121.4737 } }],
    ["profileA timezone edited (same ID)", { ...baseArgs, profileA: { ...PROFILE_A_BEIJING, timezone: "Asia/Tokyo" } }],
    ["partnerProfile time_str edited (same ID)", { ...baseArgs, partnerProfile: { ...PROFILE_B_TOKYO, time_str: "08:00" } }],
    ["partnerProfile coords edited (same ID)", { ...baseArgs, partnerProfile: { ...PROFILE_B_TOKYO, latitude: 40.7128, longitude: -74.006, timezone: "America/New_York" } }],
    ["swap A and B", { ...baseArgs, profileA: PROFILE_B_TOKYO, partnerProfile: PROFILE_A_BEIJING }],
    ["xuankong period changed", { ...baseArgs, calcInputs: { ...calc, xuankong: { ...calc.xuankong, period: 7 } } }],
    ["xuankong facing changed", { ...baseArgs, calcInputs: { ...calc, xuankong: { ...calc.xuankong, facingMountain: "壬" } } }],
    ["zeri eventType changed", { ...baseArgs, calcInputs: { ...calc, zeri: { ...calc.zeri, eventType: "动土" } } }],
    ["zeri endDate changed", { ...baseArgs, calcInputs: { ...calc, zeri: { ...calc.zeri, endDate: "2026-05-12" } } }],
    ["liuyao manualInput changed", { ...baseArgs, calcInputs: { ...calc, liuyao: { mode: "manual", manualInput: "7,8,9,7,8,6" } } }],
    ["crossMode changed", { ...baseArgs, crossMode: "independent_only" }],
    ["selectedIds changed", { ...baseArgs, selectedIds: ["xuankong-feixing", "zeri-huangli", "vedic-synastry", "tarot"] }],
  ];

  for (const [label, mutated] of mutations) {
    assert.notEqual(
      buildCrossSystemDraftFingerprint(mutated),
      fpBase,
      `Draft fingerprint failed to invalidate when: ${label}`
    );
  }
});

test("V5-S5.1-REG-05: Two-person synastry passes distinct birth time/lat/lon/timezone separately, blocks same-person, prevents partner leakage into unrelated chapters/segments, isolates classics, and keeps legacy compatibility", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    saveSettings({ ...DEFAULT_SETTINGS, language: "zh-CN", llmApiKey: "" });

    // 1. Verify real timezone offset affects Vedic calculation (Tokyo UTC+9 vs New York UTC-5)
    const chartTokyo = calculateVedicChartOffline({
      solar_date: PROFILE_B_TOKYO.solar_date,
      time_str: PROFILE_B_TOKYO.time_str,
      latitude: PROFILE_B_TOKYO.latitude,
      longitude: PROFILE_B_TOKYO.longitude,
      timezone: "Asia/Tokyo",
    }).chart;
    const chartNy = calculateVedicChartOffline({
      solar_date: PROFILE_B_TOKYO.solar_date,
      time_str: PROFILE_B_TOKYO.time_str,
      latitude: PROFILE_B_TOKYO.latitude,
      longitude: PROFILE_B_TOKYO.longitude,
      timezone: "America/New_York",
    }).chart;
    assert.notEqual(
      chartTokyo.lagna_ascendant.longitude,
      chartNy.lagna_ascendant.longitude,
      "Different IANA timezones must compute distinct Lagna longitudes"
    );
    assert.notEqual(
      chartTokyo.planets.moon.longitude,
      chartNy.planets.moon.longitude,
      "Different IANA timezones must compute distinct Moon longitudes"
    );

    const calc = createInitialCrossSystemCalcInputs(2026);
    calc.liuyao = { mode: "manual", manualInput: "7,8,9,7,8,6" };

    // 2. Same-person synastry MUST be blocked
    const samePersonCheck = validateCrossSystemInputs({
      selectedIds: ["vedic-synastry", "liuyao-divination"],
      question: "双方相处差异与近期沟通",
      profileA: PROFILE_A_BEIJING,
      partnerProfile: PROFILE_A_BEIJING,
      calcInputs: calc,
    });
    assert.equal(samePersonCheck.ok, false);
    assert.ok(samePersonCheck.errors.some((e) => e.includes("同一档案")));

    // 3. Mixed combo: vedic-synastry (pair) + liuyao-divination (short divination) + bazi (person A natal)
    const exec = await executeCrossSystemOffline({
      selectedIds: ["vedic-synastry", "liuyao-divination", "bazi"],
      question: "我们双方长期磨合差异与下周重要沟通进展如何？",
      profileA: PROFILE_A_BEIJING,
      partnerProfile: PROFILE_B_TOKYO,
      calcInputs: calc,
      crossMode: "independent_then_compare",
      manualOverrideMode: true,
      smartPlan: null,
      todayOverride: FIXED_DATE,
      nowTimeOverride: "10:30",
      seedOverride: 20260501,
    });

    const synCard = exec.evidenceCards.find((c) => c.system_id === "vedic-synastry")!;
    const lyCard = exec.evidenceCards.find((c) => c.system_id === "liuyao-divination")!;
    const bzCard = exec.evidenceCards.find((c) => c.system_id === "bazi")!;

    // Synastry card has BOTH A & B distinct date, time, lat, lon, timezone!
    assert.ok(synCard.summary_zh.includes("匿名甲方北京"));
    assert.ok(synCard.summary_zh.includes("1992-05-18 10:30"));
    assert.ok(synCard.summary_zh.includes("116.41°"));
    assert.ok(synCard.summary_zh.includes("Asia/Shanghai"));
    assert.ok(synCard.summary_zh.includes("伴侣乙方东京"));
    assert.ok(synCard.summary_zh.includes("1994-11-08 06:45"));
    assert.ok(synCard.summary_zh.includes("139.65°"));
    assert.ok(synCard.summary_zh.includes("Asia/Tokyo"));

    // Unrelated cards (liuyao & bazi) MUST NEVER leak Partner B!
    for (const token of ["伴侣乙方东京", "1994-11-08", "06:45", "Asia/Tokyo", "139.65", "35.68"]) {
      assert.ok(!lyCard.summary_zh.includes(token), `Liuyao card leaked partner token: ${token}`);
      assert.ok(!bzCard.summary_zh.includes(token), `Bazi card leaked partner token: ${token}`);
    }
    assert.ok(!lyCard.summary_zh.includes("1992-05-18"), "Liuyao card must not leak Person A birth date");

    // Real prompt & segments: unrelated segments NEVER leak Partner B, classics strictly isolated!
    const built = await buildUnifiedPrompt({
      skillId: "cross-system",
      skillName: "多盘合参（吠陀双人合盘+六爻纳甲+四柱八字）",
      question: "我们双方长期磨合差异与下周重要沟通进展如何？",
      contextJson: exec.ctx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
      crossSystemMode: "independent_then_compare",
    });
    assert.equal(built.nineStepCheck.allPassed, true);

    const segLy = built.crossSystemSegments!.find((s) => s.id === "liuyao-divination")!;
    const segBz = built.crossSystemSegments!.find((s) => s.id === "bazi")!;
    const segSyn = built.crossSystemSegments!.find((s) => s.id === "vedic-synastry")!;

    for (const token of ["伴侣乙方东京", "1994-11-08", "Asia/Tokyo", "139.65"]) {
      assert.ok(!segLy.prompt.includes(token), `Liuyao segment leaked partner token: ${token}`);
      assert.ok(!segBz.prompt.includes(token), `Bazi segment leaked partner token: ${token}`);
    }
    assert.ok(segSyn.prompt.includes("伴侣乙方东京") && segSyn.prompt.includes("Asia/Tokyo"));
    assert.ok(segSyn.prompt.includes("匿名甲方北京") && segSyn.prompt.includes("Asia/Shanghai"));

    // Classics isolation across the 3 systems in fullStandalonePrompt
    const idxSynRef = built.fullStandalonePrompt.indexOf("### 【印度吠陀双人合盘】");
    const idxLyRef = built.fullStandalonePrompt.indexOf("### 【六爻纳甲】");
    const idxBzRef = built.fullStandalonePrompt.indexOf("### 【四柱八字】");
    assert.ok(idxSynRef > 0 && idxLyRef > idxSynRef && idxBzRef > idxLyRef);
    const synClassicBlock = built.fullStandalonePrompt.slice(idxSynRef, idxLyRef);
    const lyClassicBlock = built.fullStandalonePrompt.slice(idxLyRef, idxBzRef);
    const bzClassicBlock = built.fullStandalonePrompt.slice(idxBzRef);
    assert.ok(!/滴天髓|增删卜易/.test(synClassicBlock), "Vedic synastry classics leaked Chinese classics");
    assert.ok(!/滴天髓|穷通宝鉴/.test(lyClassicBlock), "Liuyao classics leaked Bazi classics");
    assert.ok(!/增删卜易/.test(bzClassicBlock), "Bazi classics leaked Liuyao classics");

    // 4. Legacy cross-system report (minimal old evidence_cards shape) stays 100% compatible
    const legacyCards: CrossSystemEvidenceCard[] = [
      { system_id: "bazi", system_name: "四柱八字", summary_zh: bzCard.summary_zh },
      { system_id: "liuyao-divination", system_name: "六爻纳甲", summary_zh: lyCard.summary_zh },
    ];
    const legacyPrompt = await buildUnifiedPrompt({
      skillId: "cross-system",
      skillName: "多盘合参（2 体系联动）",
      question: "旧报告兼容性验证",
      contextJson: { school: "cross-system", target_date: FIXED_DATE, systems_count: 2, evidence_cards: legacyCards },
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
      crossSystemMode: "independent_only",
    });
    assert.equal(legacyPrompt.nineStepCheck.allPassed, true);
    assert.ok(!legacyPrompt.fullStandalonePrompt.includes("横向对照表"));
  } finally {
    env.reset();
  }
});
