import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import { SKILL_CATALOG } from "../../src/registry/skillRegistry.ts";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine.ts";
import { calculateWesternAstroOffline } from "../../src/engines/astroEngine.ts";
import { calculateQizhengOffline } from "../../src/engines/qizhengEngine.ts";
import { castDivinationOffline } from "../../src/engines/divinationEngine.ts";
import { drawTarotOffline } from "../../src/engines/tarotEngine.ts";
import { castJinkoujueOffline } from "../../src/engines/chinese/jinkoujueEngine.ts";
import { calculateXuankongOffline } from "../../src/engines/chinese/xuankongEngine.ts";
import { castLingqijingOffline } from "../../src/engines/chinese/lingqijingEngine.ts";
import { calculateHeluoOffline } from "../../src/engines/chinese/heluoEngine.ts";
import { calculateXiuyaoHehunOffline } from "../../src/engines/chinese/xiuyaoHehunEngine.ts";
import { calculateZeriOffline } from "../../src/engines/chinese/zeriEngine.ts";
import { castXiaochengtuOffline } from "../../src/engines/chinese/xiaochengtuEngine.ts";
import { castYapaiOffline } from "../../src/engines/chinese/yapaiEngine.ts";
import { calculateHuangjiJingshiOffline } from "../../src/engines/chinese/huangjiJingshiEngine.ts";
import { calculateHuangjiGuiceOffline } from "../../src/engines/chinese/huangjiGuiceEngine.ts";
import { castYanqinOffline } from "../../src/engines/chinese/yanqinEngine.ts";
import { castCeziOffline } from "../../src/engines/chinese/ceziEngine.ts";
import { calculateVedicChartOffline } from "../../src/engines/vedicEngine.ts";
import { castVedicPrashnaOffline } from "../../src/engines/vedic/prashnaEngine.ts";
import { drawLenormandOffline } from "../../src/engines/world/lenormandEngine.ts";
import { castRunesOffline } from "../../src/engines/world/runesEngine.ts";
import { castGeomancyOffline } from "../../src/engines/world/geomancyEngine.ts";
import { calculateNumerologyOffline } from "../../src/engines/world/numerologyEngine.ts";
import { calculateMayanTzolkinOffline } from "../../src/engines/world/mayanTzolkinEngine.ts";
import { calculateHumanDesignOffline } from "../../src/engines/world/humanDesignEngine.ts";
import {
  extractGuidedPilotOverview,
  formatPilotExcerptAttachItem,
  getGuidedModuleSpec,
  GUIDED_EXPLAINER_AVAILABLE_SKILL_IDS,
  GUIDED_EXPLAINER_DEFERRED_SKILL_IDS,
  isGuidedExplainerSkill,
  isS6C1PilotSkill,
  listGuidedModuleSpecs,
  resolveGuidedPilotFocusDetail,
  S6_C1_PILOT_SKILL_IDS,
  S6_C2_EXTENDED_SKILL_IDS,
  type S6C2ExtendedSkillId,
} from "../../src/services/guideExplainerPilot.ts";
import { buildUnifiedPrompt } from "../../src/services/promptBuilder.ts";
import {
  resolveBuiltinAiSendPayload,
  resolveBuiltinFollowupPayload,
} from "../../src/services/llmClient.ts";
import type { BirthProfile } from "../../src/types.ts";
import {
  FIXED_DATE,
  runDeterministic174Matrix,
  sha256Text,
  stableStringify,
} from "../helpers/deterministicFixtures.ts";

const ROOT = process.cwd();

const PROFILE_A: BirthProfile = {
  id: "p_a",
  name: "匿名甲",
  solar_date: "1990-05-12",
  time_str: "12:30",
  city: "上海",
  latitude: 31.2304,
  longitude: 121.4737,
  timezone: "Asia/Shanghai",
  gender: "male",
  use_true_solar_time: false,
};

const PROFILE_B: BirthProfile = {
  id: "p_b",
  name: "匿名乙",
  solar_date: "1986-11-22",
  time_str: "06:15",
  city: "北京",
  latitude: 39.9042,
  longitude: 116.4074,
  timezone: "Asia/Shanghai",
  gender: "female",
  use_true_solar_time: false,
};

const PROFILE_C: BirthProfile = {
  id: "p_c",
  name: "匿名丙",
  solar_date: "1994-03-08",
  time_str: "21:40",
  city: "成都",
  latitude: 30.5728,
  longitude: 104.0668,
  timezone: "Asia/Shanghai",
  gender: "male",
  use_true_solar_time: false,
};

function buildRealChartPair(skillId: S6C2ExtendedSkillId): [Record<string, unknown>, Record<string, unknown>] {
  switch (skillId) {
    case "qizheng-siyu":
      return [
        calculateQizhengOffline({ solar_date: PROFILE_A.solar_date, time_str: PROFILE_A.time_str, latitude: PROFILE_A.latitude, longitude: PROFILE_A.longitude, timezone: PROFILE_A.timezone }).contextJson,
        calculateQizhengOffline({ solar_date: PROFILE_B.solar_date, time_str: PROFILE_B.time_str, latitude: PROFILE_B.latitude, longitude: PROFILE_B.longitude, timezone: PROFILE_B.timezone }).contextJson,
      ];
    case "dayan-yijing":
    case "lianshan-yi":
    case "meihua-yishu":
    case "xiaoliuren-divination":
    case "liuren-skill":
      return [
        castDivinationOffline({ skill_id: skillId, question: "事业进展", timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai", seed: 1011 }).contextJson,
        castDivinationOffline({ skill_id: skillId, question: "合作进展", timestamp: "2026-06-22T18:15:00", cast_timezone: "Asia/Shanghai", seed: 9099 }).contextJson,
      ];
    case "taiyi-skill":
      return [
        castDivinationOffline({ skill_id: "taiyi-skill", question: "年度大势", year: 2026, timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai" }).contextJson,
        castDivinationOffline({ skill_id: "taiyi-skill", question: "年度大势", year: 2029, timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai" }).contextJson,
      ];
    case "jinkoujue":
      return [
        castJinkoujueOffline({ question: "项目推进", cast_mode: "random", timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai", seed: 1011 }).contextJson,
        castJinkoujueOffline({ question: "项目推进", cast_mode: "random", timestamp: "2026-06-22T18:15:00", cast_timezone: "Asia/Shanghai", seed: 7077 }).contextJson,
      ];
    case "xuankong-feixing":
      return [
        calculateXuankongOffline({ question: "居家布局", period: 8, facing_mountain: "子", year: 2026, strict: true }).contextJson,
        calculateXuankongOffline({ question: "办公布局", period: 9, facing_mountain: "午", year: 2027, strict: true }).contextJson,
      ];
    case "lingqijing":
      return [
        castLingqijingOffline({ question: "近期决策", timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai", seed: 1011 }).contextJson,
        castLingqijingOffline({ question: "近期决策", timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai", seed: 8888 }).contextJson,
      ];
    case "heluo-lishu":
      return [
        calculateHeluoOffline({ profile: PROFILE_A, question: "事业节奏", target_year: 2026 }).contextJson,
        calculateHeluoOffline({ profile: PROFILE_B, question: "事业节奏", target_year: 2027 }).contextJson,
      ];
    case "xiuyao-hehun":
      return [
        calculateXiuyaoHehunOffline({ profileA: PROFILE_A, profileB: PROFILE_B, question: "感情相处" }).contextJson,
        calculateXiuyaoHehunOffline({ profileA: PROFILE_A, profileB: PROFILE_C, question: "合作相处" }).contextJson,
      ];
    case "zeri-huangli":
      return [
        calculateZeriOffline({ question: "开业择日", event_type: "开市", start_date: "2026-05-01", end_date: "2026-05-20", strict: true }).contextJson,
        calculateZeriOffline({ question: "嫁娶择日", event_type: "嫁娶", start_date: "2026-10-01", end_date: "2026-10-20", strict: true }).contextJson,
      ];
    case "xiaochengtu":
      return [
        castXiaochengtuOffline({ question: "合作前景", cast_mode: "random", timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai", seed: 1011 }).contextJson,
        castXiaochengtuOffline({ question: "合作前景", cast_mode: "random", timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai", seed: 5522 }).contextJson,
      ];
    case "yapai-shenshu":
      return [
        castYapaiOffline({ question: "单事占测", timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai", seed: 1011 }).contextJson,
        castYapaiOffline({ question: "单事占测", timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai", seed: 9191 }).contextJson,
      ];
    case "huangji-jingshi":
      return [
        calculateHuangjiJingshiOffline({ target_year: 2026, question: "宏观大势" }).contextJson,
        calculateHuangjiJingshiOffline({ target_year: 2025, question: "宏观大势" }).contextJson,
      ];
    case "huangji-guice":
      return [
        calculateHuangjiGuiceOffline({ profile: PROFILE_A, question: "格局特征" }).contextJson,
        calculateHuangjiGuiceOffline({ profile: PROFILE_B, question: "格局特征" }).contextJson,
      ];
    case "yanqin":
      return [
        castYanqinOffline({ question: "竞标主客", target_date: "2026-05-12", time_str: "10:30", cast_timezone: "Asia/Shanghai" }).contextJson,
        castYanqinOffline({ question: "竞标主客", target_date: "2026-05-15", time_str: "21:30", cast_timezone: "Asia/Shanghai" }).contextJson,
      ];
    case "cezi":
      return [
        castCeziOffline({ characters: "明", question: "近期机会", timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai" }).contextJson,
        castCeziOffline({ characters: "安", question: "近期机会", timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai" }).contextJson,
      ];
    case "vedic-calculator":
    case "vedic-core":
    case "vedic-career":
    case "vedic-love": {
      const a = calculateVedicChartOffline({ solar_date: PROFILE_A.solar_date, time_str: PROFILE_A.time_str, latitude: PROFILE_A.latitude, longitude: PROFILE_A.longitude, timezone: PROFILE_A.timezone }).chart;
      const b = calculateVedicChartOffline({ solar_date: PROFILE_B.solar_date, time_str: PROFILE_B.time_str, latitude: PROFILE_B.latitude, longitude: PROFILE_B.longitude, timezone: PROFILE_B.timezone }).chart;
      return [{ chart_a: a }, { chart_a: b }];
    }
    case "vedic-prashna":
      return [
        castVedicPrashnaOffline({ mode: "kp249", kp_number: 42, question: "下周面试进展", city: "上海", latitude: 31.2304, longitude: 121.4737, timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai" }).contextJson,
        castVedicPrashnaOffline({ mode: "classical", question: "下周面试进展", city: "上海", latitude: 31.2304, longitude: 121.4737, timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai" }).contextJson,
      ];
    case "vedic-synastry": {
      const a = calculateVedicChartOffline({ solar_date: PROFILE_A.solar_date, time_str: PROFILE_A.time_str, latitude: PROFILE_A.latitude, longitude: PROFILE_A.longitude, timezone: PROFILE_A.timezone }).chart;
      const b = calculateVedicChartOffline({ solar_date: PROFILE_B.solar_date, time_str: PROFILE_B.time_str, latitude: PROFILE_B.latitude, longitude: PROFILE_B.longitude, timezone: PROFILE_B.timezone }).chart;
      const c = calculateVedicChartOffline({ solar_date: PROFILE_C.solar_date, time_str: PROFILE_C.time_str, latitude: PROFILE_C.latitude, longitude: PROFILE_C.longitude, timezone: PROFILE_C.timezone }).chart;
      return [{ chart_a: a, chart_b: b }, { chart_a: a, chart_b: c }];
    }
    case "vedic-rectifier": {
      const a = calculateVedicChartOffline({ solar_date: PROFILE_A.solar_date, time_str: PROFILE_A.time_str, latitude: PROFILE_A.latitude, longitude: PROFILE_A.longitude, timezone: PROFILE_A.timezone }).chart;
      const b = calculateVedicChartOffline({ solar_date: PROFILE_B.solar_date, time_str: PROFILE_B.time_str, latitude: PROFILE_B.latitude, longitude: PROFILE_B.longitude, timezone: PROFILE_B.timezone }).chart;
      return [
        { chart_a: a, life_events: "2018年毕业、2022年晋升" },
        { chart_a: b, life_events: "2015年出国、2021年创业" },
      ];
    }
    case "vedic-reader": {
      const a = calculateVedicChartOffline({ solar_date: PROFILE_A.solar_date, time_str: PROFILE_A.time_str, latitude: PROFILE_A.latitude, longitude: PROFILE_A.longitude, timezone: PROFILE_A.timezone }).chart;
      return [{ source: "uploaded_chart_image" }, { source: "uploaded_chart_image", chart_a: a }];
    }
    case "lenormand":
      return [
        drawLenormandOffline({ question: "近期消息", spread: "three", seed: 1011, timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai" }).contextJson,
        drawLenormandOffline({ question: "近期消息", spread: "three", seed: 7788, timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai" }).contextJson,
      ];
    case "runes":
      return [
        castRunesOffline({ question: "当下指引", spread: "three", seed: 1011, timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai" }).contextJson,
        castRunesOffline({ question: "当下指引", spread: "three", seed: 8899, timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai" }).contextJson,
      ];
    case "geomancy":
      return [
        castGeomancyOffline({ question: "合作成败", seed: 1011, timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai" }).contextJson,
        castGeomancyOffline({ question: "合作成败", seed: 4455, timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai" }).contextJson,
      ];
    case "numerology":
      return [
        calculateNumerologyOffline({ profile: PROFILE_A, question: "年度主题", target_year: 2026 }).contextJson,
        calculateNumerologyOffline({ profile: PROFILE_B, question: "年度主题", target_year: 2027 }).contextJson,
      ];
    case "mayan-tzolkin":
      return [
        calculateMayanTzolkinOffline({ profile: PROFILE_A, question: "天赋觉察" }).contextJson,
        calculateMayanTzolkinOffline({ profile: PROFILE_B, question: "天赋觉察" }).contextJson,
      ];
    case "human-design":
      return [
        calculateHumanDesignOffline({ profile: PROFILE_A, question: "决策方式" }).contextJson,
        calculateHumanDesignOffline({ profile: PROFILE_B, question: "决策方式" }).contextJson,
      ];
    case "tenpai-kanxiang":
      return [
        { type: "face", features: [{ label: "额头天庭", x: 500, y: 180, note: "开阔明净" }, { label: "眉宇印堂", x: 500, y: 320, note: "宽展舒朗" }] },
        { type: "palm_left", features: [{ label: "智慧线", x: 420, y: 520, note: "纹路清晰修长" }] },
      ];
  }
}

test("V5-S6-C2-REG-01: Registry covers all 40 available SKILL_CATALOG modules (6 pilots + 34 extended) and keeps mingyu strictly deferred", () => {
  assert.equal(S6_C1_PILOT_SKILL_IDS.length, 6);
  assert.equal(S6_C2_EXTENDED_SKILL_IDS.length, 34);
  assert.equal(GUIDED_EXPLAINER_AVAILABLE_SKILL_IDS.length, 40);
  assert.deepEqual([...GUIDED_EXPLAINER_DEFERRED_SKILL_IDS], ["mingyu"]);

  const catalogIds = SKILL_CATALOG.map((s) => s.id);
  assert.equal(catalogIds.length, 41);
  const availableExpected = catalogIds.filter((id) => id !== "mingyu").sort();
  assert.deepEqual([...GUIDED_EXPLAINER_AVAILABLE_SKILL_IDS].sort(), availableExpected);

  const specs = listGuidedModuleSpecs();
  assert.equal(specs.length, 40);
  for (const spec of specs) {
    assert.ok(isGuidedExplainerSkill(spec.skillId));
    assert.ok(spec.purpose.length >= 8, `${spec.skillId}: missing purpose`);
    assert.ok(spec.uiEntry.length >= 8, `${spec.skillId}: missing uiEntry`);
    assert.ok(spec.engineSource.length >= 8, `${spec.skillId}: missing engineSource`);
    assert.ok(spec.fieldPaths.length >= 1, `${spec.skillId}: missing fieldPaths`);
    assert.ok(spec.glossaryKeys.length >= 1, `${spec.skillId}: missing glossaryKeys`);
    assert.ok(spec.applicableConditions.length >= 8, `${spec.skillId}: missing applicableConditions`);
    assert.ok(spec.noDataHandling.length >= 8, `${spec.skillId}: missing noDataHandling`);
    assert.ok(spec.provenanceScopeNote.length >= 12, `${spec.skillId}: missing provenanceScopeNote`);
  }

  // Deferred & unknown modules strictly return null
  for (const badId of ["mingyu", "cross-system", "unknown-id", ""]) {
    assert.equal(isGuidedExplainerSkill(badId), false);
    assert.equal(isS6C1PilotSkill(badId), false);
    assert.equal(getGuidedModuleSpec(badId), null);
    assert.equal(extractGuidedPilotOverview(badId, {}, "测试"), null);
  }
});

test("V5-S6-C2-REG-02: All 34 extended modules pass real-chart positive, chart-swap, question-swap, and offline vernacular/basis/glossary integrity", () => {
  for (const sid of S6_C2_EXTENDED_SKILL_IDS) {
    const [chartA, chartB] = buildRealChartPair(sid);

    const ovA = extractGuidedPilotOverview(sid, chartA, "请看事业发展与近期机会");
    const ovB = extractGuidedPilotOverview(sid, chartB, "请看事业发展与近期机会");
    assert.ok(ovA && ovB, `${sid}: overview must not be null`);
    assert.ok(ovA.focuses.length >= 1, `${sid}: chart A must extract >= 1 focus`);
    assert.ok(ovB.focuses.length >= 1, `${sid}: chart B must extract >= 1 focus`);
    assert.notDeepEqual(
      ovA.focuses.map((f) => f.label),
      ovB.focuses.map((f) => f.label),
      `${sid}: chart swap must produce distinct real focuses`
    );

    for (const f of [...ovA.focuses, ...ovB.focuses]) {
      assert.equal(f.skillId, sid);
      assert.ok(f.vernacularSummary.length >= 16, `${sid}/${f.id}: missing vernacularSummary`);
      assert.ok(f.actualBasis.length >= 1, `${sid}/${f.id}: missing actualBasis`);
      assert.ok(f.glossaryTerms.length >= 1, `${sid}/${f.id}: missing offline glossaryTerms`);
      assert.equal(f.attachPayload.kind, "chart_factor");
      assert.equal(f.attachPayload.moduleId, sid);
      const serialized = JSON.stringify(f);
      assert.equal(serialized.includes("NaN"), false, `${sid}/${f.id}: leaked NaN`);
      assert.equal(serialized.includes("undefined"), false, `${sid}/${f.id}: leaked undefined`);
      assert.equal(serialized.includes("[object Object]"), false, `${sid}/${f.id}: leaked [object Object]`);
    }

    // Question-swap check on chart A
    const qCareer = extractGuidedPilotOverview(sid, chartA, "最近工作晋升与事业方向怎么样？");
    const qLove = extractGuidedPilotOverview(sid, chartA, "想看看感情婚姻与伴侣互动");
    const qTiming = extractGuidedPilotOverview(sid, chartA, "下周这次重要节点的近期进展如何？");
    assert.ok(qCareer && qLove && qTiming);
    assert.equal(qCareer.questionIntent, "career");
    assert.equal(qLove.questionIntent, "relationship");
    assert.equal(qTiming.questionIntent, "timing_event");

    const sig = (ov: typeof qCareer) =>
      ov.focuses.map((f) => `${f.id}|${f.priority}|${f.questionRelevanceNote || ""}`).join(";");
    const sCareer = sig(qCareer);
    const sLove = sig(qLove);
    const sTiming = sig(qTiming);
    // vedic-rectifier / vedic-love / vedic-career intentionally stay scoped to their specialized domain
    if (sid !== "vedic-rectifier" && sid !== "vedic-love" && sid !== "vedic-career") {
      assert.ok(
        sCareer !== sLove || sCareer !== sTiming || sLove !== sTiming,
        `${sid}: changing user question on same chart should dynamically shift priority or relevance note`
      );
    }
  }
});

test("V5-S6-C2-REG-03: All 34 extended modules pass empty-shell, invalid-value, mixed-bad-item index preservation, legitimate-zero, and cross-system isolation guards", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
  const baziChart = calculateBaziZiweiOffline({
    solar_date: PROFILE_A.solar_date,
    time_str: PROFILE_A.time_str,
    longitude: PROFILE_A.longitude,
    timezone: PROFILE_A.timezone,
    gender: "male",
    use_true_solar_time: false,
  }).contextJson;
  const westernChart = calculateWesternAstroOffline({
    solar_date: PROFILE_A.solar_date,
    time_str: PROFILE_A.time_str,
    longitude: PROFILE_A.longitude,
    timezone: PROFILE_A.timezone,
    use_true_solar_time: false,
  }).contextJson;
  const tarotChart = {
    school: "tarot",
    ...(await drawTarotOffline("three", "莱德·韦特（1909 公版）", { seed: 1234, timestamp: "2026-12-28T10:30:00" })),
  };
  const qimenChart = castDivinationOffline({
    skill_id: "qimen-forecast",
    question: "合作",
    timestamp: "2026-12-28T10:30:00",
    cast_timezone: "Asia/Shanghai",
    seed: 1011,
  }).contextJson;

  // 1. Universal empty-shell / non-object / cross-system rejection across ALL 34 extended modules
  for (const sid of S6_C2_EXTENDED_SKILL_IDS) {
    for (const emptyLike of [{}, null, undefined, [], 0, "bad"] as unknown[]) {
      const ov = extractGuidedPilotOverview(sid, emptyLike as any, "事业与感情");
      assert.ok(ov);
      assert.equal(ov.focuses.length, 0, `${sid}: empty/non-object input must return 0 focuses`);
      assert.ok(ov.emptyChartNotice?.includes("无据不编"));
    }

    // Cross-system pilot payloads must NEVER leak into any of the 34 extended modules
    for (const foreign of [baziChart, westernChart, tarotChart, qimenChart]) {
      const ovCross = extractGuidedPilotOverview(sid, foreign as Record<string, unknown>, "事业与感情");
      assert.ok(ovCross);
      assert.equal(ovCross.focuses.length, 0, `${sid}: foreign chart leaked focuses`);
    }
  }

  // 2. Module-specific anti-fabrication, mixed-bad-array index preservation, & legitimate-zero assertions
  // qizheng-siyu: preserves longitude=0 and original index 2; rejects invalid palace/mansion
  const qzMixed = extractGuidedPilotOverview(
    "qizheng-siyu",
    {
      ming_branch: "非法",
      eleven_bodies: [null, { name: "太阳", palace: "假宫", mansion: "假宿" }, { name: "太阳", palace: "官禄", mansion: "角木蛟", longitude: 0 }],
    },
    "事业发展"
  );
  assert.ok(qzMixed && qzMixed.focuses.length >= 1);
  assert.ok(JSON.stringify(qzMixed.focuses).includes("eleven_bodies[2]"));
  assert.ok(JSON.stringify(qzMixed.focuses).includes("0.0°"));

  // dayan-yijing: missing moving_lines MUST NOT fabricate 静卦 or 动爻
  const dyNoMv = extractGuidedPilotOverview("dayan-yijing", { original_hexagram: "乾为天" }, "通用");
  assert.ok(dyNoMv && dyNoMv.focuses.length === 1);
  assert.equal(JSON.stringify(dyNoMv.focuses[0]).includes("静卦"), false);
  assert.equal(JSON.stringify(dyNoMv.focuses[0]).includes("动爻"), false);
  const dyStatic = extractGuidedPilotOverview("dayan-yijing", { original_hexagram: "乾为天", moving_lines: [] }, "通用");
  assert.ok(dyStatic && dyStatic.focuses[0].label.includes("静卦"));

  // lianshan-yi: invalid moving_line (0 or 7) ignored without fabricating
  const lsBadMv = extractGuidedPilotOverview("lianshan-yi", { hexagram: "艮为山", upper: "艮", lower: "艮", moving_line: 0 }, "通用");
  assert.ok(lsBadMv && lsBadMv.focuses.length === 1);
  assert.equal(JSON.stringify(lsBadMv.focuses[0]).includes("第0爻"), false);

  // xiaoliuren-divination: mixed bad steps preserve original index 2
  const xlrMixed = extractGuidedPilotOverview(
    "xiaoliuren-divination",
    { steps: [null, { name: "假宫" }, { name: "速喜", element: "火" }] },
    "进展"
  );
  assert.ok(xlrMixed && xlrMixed.focuses.length === 1);
  assert.equal(xlrMixed.focuses[0].actualBasis[0].fieldPath, "steps[2].name");

  // liuren-skill: mixed bad san_chuan preserves original index 1
  const lrMixed = extractGuidedPilotOverview("liuren-skill", { san_chuan: ["非法", "子", null] }, "进展");
  assert.ok(lrMixed && lrMixed.focuses.length === 1);
  assert.equal(lrMixed.focuses[0].actualBasis[0].fieldPath, "san_chuan[1]");

  // taiyi-skill: preserves legitimate zhu_suan=0 & ke_suan=0, rejects out-of-range ju_shu=99
  const tyZero = extractGuidedPilotOverview("taiyi-skill", { ju_shu: 99, zhu_suan: 0, ke_suan: 0 }, "大势");
  assert.ok(tyZero && tyZero.focuses.length === 1);
  assert.equal(tyZero.focuses[0].actualBasis[0].value, "0");
  assert.equal(JSON.stringify(tyZero.focuses).includes("第99局"), false);

  // jinkoujue: mixed bad four_positions preserves original index 2
  const jkjMixed = extractGuidedPilotOverview(
    "jinkoujue",
    { four_positions: [null, { position: "假位", symbol: "甲" }, { position: "将神", symbol: "寅", element: "木" }] },
    "合作"
  );
  assert.ok(jkjMixed && jkjMixed.focuses.length === 1);
  assert.equal(jkjMixed.focuses[0].actualBasis[0].fieldPath, "four_positions[2]");

  // xuankong-feixing: refuses invalid period/mountain, preserves palace original index 2
  const xkBad = extractGuidedPilotOverview("xuankong-feixing", { period: "99运", sitting_mountain: "假山", palaces: [null, {}] }, "风水");
  assert.ok(xkBad && xkBad.focuses.length === 0);
  const xkMixed = extractGuidedPilotOverview(
    "xuankong-feixing",
    {
      period: "8运",
      palaces: [null, {}, { palace_num: 9, palace: "离九宫", direction: "正南", base_star: 4, mountain_star: 8, facing_star: 8, annual_star: 5 }],
    },
    "健康"
  );
  assert.ok(xkMixed && xkMixed.focuses.some((f) => JSON.stringify(f.actualBasis).includes("palaces[2]")));

  // lingqijing: preserves legitimate 0 counts (0上 0中 0下)
  const lqZero = extractGuidedPilotOverview(
    "lingqijing",
    {
      hex_name: "纯阴潜藏卦",
      hex_index: 1,
      tiers: [null, { label: "上棋（天时）", count: 0 }, { label: "中棋（人和）", count: 0 }],
    },
    "决策"
  );
  assert.ok(lqZero && lqZero.focuses.some((f) => f.actualBasis.some((b) => b.fieldPath === "tiers[1].count" && b.value === "0 枚")));

  // xiuyao-hehun: preserves legitimate score=0, rejects invalid mansion
  const xyZero = extractGuidedPilotOverview(
    "xiuyao-hehun",
    { person_a: { mansion: "假宿" }, relation: { type: "安坏关系", score: 0 } },
    "感情"
  );
  assert.ok(xyZero && xyZero.focuses.length === 1);
  assert.ok(xyZero.focuses[0].actualBasis.some((b) => b.value === "0/100"));

  // zeri-huangli: skips invalid date 2026-02-30, preserves index 2 & legitimate score=0
  const zrMixed = extractGuidedPilotOverview(
    "zeri-huangli",
    {
      event_type: "开市",
      top_days: [null, { date: "2026-02-30", score: 90 }, { date: "2026-05-08", zhixing: "成日", score: 0 }],
    },
    "开业"
  );
  assert.ok(zrMixed && zrMixed.focuses.length === 1);
  assert.equal(zrMixed.focuses[0].actualBasis[0].fieldPath, "top_days[2].date");
  assert.ok(zrMixed.focuses[0].actualBasis.some((b) => b.fieldPath === "top_days[2].score" && b.value === "0"));

  // xiaochengtu: missing moving_lines does NOT fabricate 静卦; preserves legitimate 0 in hepi_counts
  const xctGuard = extractGuidedPilotOverview(
    "xiaochengtu",
    {
      ben_gua: { name: "乾上乾下" },
      palaces: [null, { luoshu: 5, palace_name: "中宫", heaven_trigram: "乾", hepi: "辟" }],
    },
    "合作"
  );
  assert.ok(xctGuard && xctGuard.focuses.length >= 2);
  assert.equal(JSON.stringify(xctGuard.focuses).includes("静卦"), false);
  assert.ok(JSON.stringify(xctGuard.focuses).includes("palaces[1]"));
  assert.ok(JSON.stringify(xctGuard.focuses).includes("阖0"));

  // yapai-shenshu: preserves legitimate formed_count=0, wen_count=0, wu_count=0 & triad original index 1
  const ypZero = extractGuidedPilotOverview(
    "yapai-shenshu",
    {
      formed_count: 0,
      overall_grade: "宜慎",
      total_dots: 0,
      wen_count: 0,
      wu_count: 9,
      triads: [null, { tier: "上副", formed: false, pattern: "散牌未成副", total_dots: 0, tiles: [] }],
    },
    "占测"
  );
  assert.ok(ypZero && ypZero.focuses.length === 2);
  assert.ok(ypZero.focuses[0].actualBasis.some((b) => b.fieldPath === "formed_count" && b.value === "0/3"));
  assert.ok(ypZero.focuses[1].actualBasis.some((b) => b.fieldPath === "triads[1].pattern"));

  // huangji-jingshi: preserves out-of-range warning faithfully
  const hjOut = extractGuidedPilotOverview(
    "huangji-jingshi",
    calculateHuangjiJingshiOffline({ target_year: 3500, question: "大势" }).contextJson,
    "大势"
  );
  assert.ok(hjOut && JSON.stringify(hjOut.focuses).includes("超出已核验支持范围"));

  // huangji-guice: preserves legitimate yin_yao=0 (乾为天 216策)
  const hgZero = extractGuidedPilotOverview(
    "huangji-guice",
    { ce_shu: 216, gui_shu: 768, yang_yao: 6, yin_yao: 0 },
    "格局"
  );
  assert.ok(hgZero && hgZero.focuses.length === 1);
  assert.ok(hgZero.focuses[0].actualBasis.some((b) => b.value === "阳爻 6 / 阴爻 0"));

  // yanqin: missing is_daytime MUST NOT fabricate 昼占 or 夜占
  const yqNoDay = extractGuidedPilotOverview(
    "yanqin",
    { hour_mansion: { fullName: "角木蛟" }, fanqin_mansion: { fullName: "斗木獬" } },
    "竞标"
  );
  assert.ok(yqNoDay && yqNoDay.focuses.length === 1);
  assert.equal(JSON.stringify(yqNoDay.focuses).includes("昼占"), false);
  assert.equal(JSON.stringify(yqNoDay.focuses).includes("夜占"), false);

  // cezi: unverified rare character MUST NOT guess stroke count or fabricate meihua_mapping
  const czRare = extractGuidedPilotOverview(
    "cezi",
    castCeziOffline({ characters: "龘", question: "近况", timestamp: "2026-12-28T10:30:00", cast_timezone: "Asia/Shanghai" }).contextJson,
    "近况"
  );
  assert.ok(czRare && czRare.focuses.length === 1);
  assert.ok(JSON.stringify(czRare.focuses).includes("未收录康熙笔画"));
  assert.equal(czRare.focuses.some((f) => f.category === "梅花字卦"), false);

  // vedic-core: preserves legitimate degree_in_sign=0, rejects invalid/reversed dasha, rejects Prashna payload
  const vcGuard = extractGuidedPilotOverview(
    "vedic-core",
    {
      chart_a: {
        lagna_ascendant: { sign: "Aries (白羊)", degree_in_sign: 0, nakshatra: "Ashwini", pada: 1 },
        vimshottari_dasha: [{ lord: "Sun", start_year: 2030, end_year: 2020 }, { lord: "Moon", start_year: null, end_year: 2035 }],
      },
    },
    "事业"
  );
  assert.ok(vcGuard && vcGuard.focuses.length === 1);
  assert.ok(vcGuard.focuses[0].actualBasis[0].value.includes("0.0°"));
  assert.equal(vcGuard.focuses.some((f) => f.category === "大运周期"), false);

  // vedic-synastry: single chart_a without chart_b MUST return 0 focuses
  const [singleVedic] = buildRealChartPair("vedic-core");
  assert.equal(extractGuidedPilotOverview("vedic-synastry", singleVedic, "感情")?.focuses.length, 0);

  // vedic-prashna: KP #42 vs Classical strictly isolated; out-of-range KP 0 or 250 returns 0 focuses
  const [kp42, classicalPrashna] = buildRealChartPair("vedic-prashna");
  const ovKp = extractGuidedPilotOverview("vedic-prashna", kp42, "下周面试");
  const ovCl = extractGuidedPilotOverview("vedic-prashna", classicalPrashna, "下周面试");
  assert.ok(ovKp && ovCl);
  assert.ok(JSON.stringify(ovKp.focuses).includes("双子"));
  assert.ok(JSON.stringify(ovKp.focuses).includes("水星"));
  assert.equal(JSON.stringify(ovKp.focuses).includes("Tajika"), false);
  assert.equal(JSON.stringify(ovKp.focuses).includes("大运许可"), false);
  assert.equal(JSON.stringify(ovCl.focuses).includes("KP"), false);
  assert.equal(JSON.stringify(ovCl.focuses).includes("大运许可"), false);
  assert.equal(extractGuidedPilotOverview("vedic-prashna", { kp_number: 250 }, "测试")?.focuses.length, 0);

  // lenormand: rejects tarot school, preserves mixed card original index 2 & no fabricated polarity
  assert.equal(extractGuidedPilotOverview("lenormand", tarotChart as any, "测试")?.focuses.length, 0);
  const lenMixed = extractGuidedPilotOverview("lenormand", { cards: [null, {}, { name: "骑士" }] }, "消息");
  assert.ok(lenMixed && lenMixed.focuses.length === 1);
  assert.equal(lenMixed.focuses[0].actualBasis[0].fieldPath, "cards[2].name");
  assert.equal(JSON.stringify(lenMixed.focuses[0]).includes("吉凶倾向"), false);

  // runes: missing orientation MUST NOT fabricate 正位/逆位, preserves original index 1
  const runeNoOri = extractGuidedPilotOverview("runes", { runes: [null, { zh: "财富符", name: "Fehu" }] }, "指引");
  assert.ok(runeNoOri && runeNoOri.focuses.length === 1);
  assert.equal(runeNoOri.focuses[0].actualBasis[0].fieldPath, "runes[1].zh");
  assert.equal(JSON.stringify(runeNoOri.focuses[0]).includes("正位"), false);
  assert.equal(JSON.stringify(runeNoOri.focuses[0]).includes("逆位"), false);

  // human-design: explicit defined_centers=[] (Reflector 0 centers) preserved; missing defined_centers not fabricated
  const hdRefl = extractGuidedPilotOverview(
    "human-design",
    { energy_type: "反映者（Reflector）", defined_centers: [] },
    "决策"
  );
  assert.ok(hdRefl && JSON.stringify(hdRefl.focuses).includes("0 个（九中心全开放）"));
  const hdNoDef = extractGuidedPilotOverview("human-design", { energy_type: "投射者（Projector）" }, "决策");
  assert.ok(hdNoDef && !JSON.stringify(hdNoDef.focuses).includes("全开放"));

  // tenpai-kanxiang: preserves legitimate (0, 0) coordinates & original index 1; rejects unknown type
  assert.equal(extractGuidedPilotOverview("tenpai-kanxiang", { type: "unknown_part" }, "面相")?.focuses.length, 0);
  const kxZero = extractGuidedPilotOverview(
    "tenpai-kanxiang",
    { type: "face", features: [null, { label: "天庭", x: 0, y: 0 }] },
    "面相"
  );
  assert.ok(kxZero && kxZero.focuses.some((f) => JSON.stringify(f.actualBasis).includes("features[1]") && f.label.includes("(0, 0)")));
  } finally {
    env.reset();
  }
});

test("V5-S6-C2-REG-04: Provenance layering, KP/Rare project rules, prompt/AI/followup sync, and 0/174 default baseline & mingyu freeze", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    // 1. Verbatim book module: zeri-huangli verifies 《协纪辨方书》 partial_tables badge & prompt sync
    const [zeriChart] = buildRealChartPair("zeri-huangli");
    const ovZeri = extractGuidedPilotOverview("zeri-huangli", zeriChart, "开业择日");
    assert.ok(ovZeri && ovZeri.focuses.length > 0);
    const zeriDetail = await resolveGuidedPilotFocusDetail(ovZeri.focuses[0], zeriChart, "开业择日");
    assert.equal(zeriDetail.hasVerbatimOriginal, true);
    for (const ex of zeriDetail.fullBookExcerpts) {
      if (ex.bookId === "xiejibianfang") {
        assert.equal(ex.provenanceTag, "公版原文·卷目齐缺排表");
      }
    }

    // 2. heluo-lishu MUST NOT cite 《皇极经世书》
    const [heluoChart] = buildRealChartPair("heluo-lishu");
    const ovHeluo = extractGuidedPilotOverview("heluo-lishu", heluoChart, "事业节奏");
    assert.ok(ovHeluo && ovHeluo.focuses.length > 0);
    const heluoDetail = await resolveGuidedPilotFocusDetail(ovHeluo.focuses[0], heluoChart, "事业节奏");
    for (const ex of heluoDetail.fullBookExcerpts) {
      assert.notEqual(ex.bookId, "huangjijingshi", "heluo-lishu must NEVER substitute Huangji Jingshi");
    }

    // 3. Project-rule-only modules (yapai-shenshu, yanqin, vedic-prashna KP249): 0 verbatim books, 0 classic digests, real projectRules
    for (const ruleOnlyId of ["yapai-shenshu", "yanqin", "vedic-prashna"] as const) {
      const [chart] = buildRealChartPair(ruleOnlyId);
      const ov = extractGuidedPilotOverview(ruleOnlyId, chart, "下周进展");
      assert.ok(ov && ov.focuses.length > 0);
      const detail = await resolveGuidedPilotFocusDetail(ov.focuses[0], chart, "下周进展");
      assert.equal(detail.hasVerbatimOriginal, false, `${ruleOnlyId}: must have 0 verbatim ancient texts`);
      assert.equal(detail.fullBookExcerpts.length, 0, `${ruleOnlyId}: must have 0 fullBookExcerpts`);
      assert.equal(detail.verifiedOriginals.length, 0, `${ruleOnlyId}: must have 0 verifiedOriginals`);
      assert.ok(detail.projectRules.length >= 1, `${ruleOnlyId}: must provide field-triggered project rules`);
      assert.equal(detail.matched, true);
      assert.ok(detail.noMatchNotice?.includes("项目整理规则（非古籍原典）"));
      assert.equal(JSON.stringify(detail).includes("大运许可"), false);
    }

    // 4. Compiled-digest-only modules (lenormand, runes, geomancy, vedic-core, numerology, mayan-tzolkin): 0 verbatim books
    for (const digestId of ["lenormand", "runes", "geomancy", "vedic-core", "numerology", "mayan-tzolkin"] as const) {
      const [chart] = buildRealChartPair(digestId);
      const ov = extractGuidedPilotOverview(digestId, chart, "近期进展");
      assert.ok(ov && ov.focuses.length > 0);
      const detail = await resolveGuidedPilotFocusDetail(ov.focuses[0], chart, "近期进展");
      assert.equal(detail.hasVerbatimOriginal, false, `${digestId}: must not claim verbatim primary ancient text`);
      assert.equal(detail.fullBookExcerpts.length, 0, `${digestId}: must not attach Chinese full-text books`);
    }

    // 5. Select & cancel focus + citation syncs identically across Copy Prompt, Built-in AI, and Built-in Followup (on meihua-yishu)
    const [meihuaChart] = buildRealChartPair("meihua-yishu");
    const q = "下周合作谈判结果如何？";
    const ovMh = extractGuidedPilotOverview("meihua-yishu", meihuaChart, q);
    assert.ok(ovMh && ovMh.focuses.length >= 2);
    const focus1 = ovMh.focuses[0];
    const mhDetail = await resolveGuidedPilotFocusDetail(focus1, meihuaChart, q);
    const ex0 = mhDetail.fullBookExcerpts[0];
    assert.ok(ex0, "Expected verifiable Meihua/Zhouyi excerpt");
    const quoteItem = formatPilotExcerptAttachItem(ex0);

    const attached = [focus1.attachPayload, quoteItem];
    const promptWith = await buildUnifiedPrompt({
      skillId: "meihua-yishu",
      skillName: "梅花易数",
      question: q,
      contextJson: meihuaChart,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
      attachedItems: attached,
    });
    assert.ok(promptWith.fullStandalonePrompt.includes(focus1.attachPayload.label));
    assert.ok(promptWith.fullStandalonePrompt.includes(quoteItem.label));
    assert.equal(promptWith.nineStepCheck?.allPassed, true);
    assert.ok(/严格/.test(promptWith.fullStandalonePrompt));
    assert.ok(/严禁/.test(promptWith.fullStandalonePrompt));
    assert.ok(/必须/.test(promptWith.fullStandalonePrompt));

    const aiSend = await resolveBuiltinAiSendPayload({
      skillId: "meihua-yishu",
      skillName: "梅花易数",
      question: q,
      contextJson: meihuaChart,
      tone: "balanced",
      transitDate: FIXED_DATE,
      attachedItems: attached,
    });
    assert.equal(aiSend.previewText, promptWith.fullStandalonePrompt);

    const followup = await resolveBuiltinFollowupPayload({
      skillId: "meihua-yishu",
      contextJson: meihuaChart,
      history: [],
      message: "请结合刚才选的体用和引文再说明",
      tone: "balanced",
      originalQuestion: q,
      transitDate: FIXED_DATE,
      attachedItems: attached,
    });
    assert.ok(followup.userPrompt.includes(focus1.attachPayload.label));
    assert.ok(followup.userPrompt.includes(quoteItem.label));

    // Cancel focus1 -> removed from both prompt & followup
    const afterCancel = await buildUnifiedPrompt({
      skillId: "meihua-yishu",
      skillName: "梅花易数",
      question: q,
      contextJson: meihuaChart,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
      attachedItems: [quoteItem],
    });
    assert.equal(afterCancel.fullStandalonePrompt.includes(focus1.attachPayload.label), false);
    assert.ok(afterCancel.fullStandalonePrompt.includes(quoteItem.label));

    // 6. 174 default baseline & 4 mingyu scenarios remain 100% unchanged!
    const saved = JSON.parse(
      fs.readFileSync(path.join(ROOT, "tests/baseline/v5_174_prompt_baseline.json"), "utf8")
    ) as { matrix_sha256: string };
    const matrix = await runDeterministic174Matrix();
    assert.equal(
      sha256Text(stableStringify(matrix)),
      saved.matrix_sha256,
      "S6-C.2 MUST NOT drift the 174 default prompt baseline (including 4 mingyu scenarios)"
    );
  } finally {
    env.reset();
  }
});
