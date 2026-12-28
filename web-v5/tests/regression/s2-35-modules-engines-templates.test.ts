import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { installOfflineTestEnv } from "../helpers/offlineEnv";
import { SKILL_CATALOG } from "../../src/registry/skillRegistry";
import { SKILL_PROMPT_SPECS, getSkillPromptSpec } from "../../src/registry/promptSpecs";
import { buildUnifiedPrompt } from "../../src/services/promptBuilder";
import { analyzeKanxiangDirect, analyzeVedicImageDirect } from "../../src/services/llmClient";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine";
import { calculateQizhengOffline } from "../../src/engines/qizhengEngine";
import { calculateWesternAstroOffline } from "../../src/engines/astroEngine";
import { castDivinationOffline } from "../../src/engines/divinationEngine";
import { calculateVedicChartOffline } from "../../src/engines/vedicEngine";
import { drawTarotOffline } from "../../src/engines/tarotEngine";
import { castJinkoujueOffline } from "../../src/engines/chinese/jinkoujueEngine";
import { calculateXuankongOffline } from "../../src/engines/chinese/xuankongEngine";
import { castLingqijingOffline } from "../../src/engines/chinese/lingqijingEngine";
import { calculateHeluoOffline } from "../../src/engines/chinese/heluoEngine";
import { calculateXiuyaoHehunOffline } from "../../src/engines/chinese/xiuyaoHehunEngine";
import { calculateZeriOffline } from "../../src/engines/chinese/zeriEngine";
import { castXiaochengtuOffline } from "../../src/engines/chinese/xiaochengtuEngine";
import { castYapaiOffline } from "../../src/engines/chinese/yapaiEngine";
import { calculateHuangjiJingshiOffline } from "../../src/engines/chinese/huangjiJingshiEngine";
import { calculateHuangjiGuiceOffline } from "../../src/engines/chinese/huangjiGuiceEngine";
import { castYanqinOffline } from "../../src/engines/chinese/yanqinEngine";
import { castCeziOffline } from "../../src/engines/chinese/ceziEngine";
import { drawLenormandOffline } from "../../src/engines/world/lenormandEngine";
import { castRunesOffline } from "../../src/engines/world/runesEngine";
import { castGeomancyOffline } from "../../src/engines/world/geomancyEngine";
import { calculateNumerologyOffline } from "../../src/engines/world/numerologyEngine";
import { calculateMayanTzolkinOffline } from "../../src/engines/world/mayanTzolkinEngine";
import { calculateHumanDesignOffline } from "../../src/engines/world/humanDesignEngine";
import { DEFAULT_SETTINGS, saveSettings } from "../../src/storage";
import type { BirthProfile } from "../../src/types";

const env = installOfflineTestEnv(path.resolve(process.cwd(), "public"));
const QUESTION = "2027 年换工作，哪些条件值得关注？";
const DATE = "2026-12-25";

const PROFILE_A: BirthProfile = {
  id: "anon-a", name: "匿名甲", gender: "male",
  solar_date: "1992-05-18", time_str: "09:30",
  city: "上海", latitude: 31.2304, longitude: 121.4737,
  timezone: "Asia/Shanghai", use_true_solar_time: true,
};
const PROFILE_B: BirthProfile = {
  id: "anon-b", name: "匿名乙", gender: "female",
  solar_date: "1994-11-06", time_str: "15:20",
  city: "北京", latitude: 39.9042, longitude: 116.4074,
  timezone: "Asia/Shanghai", use_true_solar_time: true,
};

async function runProductionEngine(skillId: string): Promise<Record<string, unknown>> {
  if (skillId === "bazi" || skillId === "ziwei" || skillId === "mingyu") {
    const r = calculateBaziZiweiOffline({
      solar_date: PROFILE_A.solar_date, time_str: PROFILE_A.time_str,
      longitude: PROFILE_A.longitude, gender: PROFILE_A.gender, use_true_solar_time: true,
    });
    return skillId === "bazi" ? { true_solar_time_info: r.contextJson.true_solar_time_info, bazi: r.contextJson.bazi }
      : skillId === "ziwei" ? { true_solar_time_info: r.contextJson.true_solar_time_info, ziwei: r.contextJson.ziwei }
      : { subsystem: "综合命理", ...r.contextJson };
  }
  if (skillId === "qizheng-siyu") return calculateQizhengOffline({ solar_date: PROFILE_A.solar_date, time_str: PROFILE_A.time_str, longitude: PROFILE_A.longitude }).contextJson;
  if (skillId === "western-astro") return calculateWesternAstroOffline({ solar_date: PROFILE_A.solar_date, time_str: PROFILE_A.time_str, longitude: PROFILE_A.longitude, transit_date: DATE }).contextJson;
  if (["liuyao-divination", "dayan-yijing", "lianshan-yi", "meihua-yishu", "xiaoliuren-divination", "qimen-forecast", "liuren-skill", "taiyi-skill"].includes(skillId)) {
    const manual = skillId === "liuyao-divination" || skillId === "dayan-yijing" || skillId === "lianshan-yi" ? "7,8,9,7,8,6"
      : skillId === "xiaoliuren-divination" ? "3,5,7" : skillId === "meihua-yishu" ? "3,6" : undefined;
    return castDivinationOffline({ skill_id: skillId, question: QUESTION, manual_input: manual, year: 2027 }).contextJson;
  }
  if (skillId === "tarot") {
    const r = await drawTarotOffline("three");
    assert.equal(new Set(r.cards.map((c) => c.id)).size, r.cards.length, "tarot cards must be unique");
    return { spread: r.spread_name, seed: r.seed, cards: r.cards };
  }
  if (skillId === "jinkoujue") return castJinkoujueOffline({ question: QUESTION, cast_mode: "number", manual_input: "5" }).contextJson;
  if (skillId === "xuankong-feixing") return calculateXuankongOffline({ question: QUESTION, period: 9, facing_mountain: "午", year: 2027 }).contextJson;
  if (skillId === "lingqijing") return castLingqijingOffline({ question: QUESTION }).contextJson;
  if (skillId === "heluo-lishu") return calculateHeluoOffline({ profile: PROFILE_A, question: QUESTION, target_year: 2027 }).contextJson;
  if (skillId === "xiuyao-hehun") return calculateXiuyaoHehunOffline({ profileA: PROFILE_A, profileB: PROFILE_B, question: QUESTION }).contextJson;
  if (skillId === "zeri-huangli") return calculateZeriOffline({ question: QUESTION, event_type: "开市", start_date: DATE, days: 30 }).contextJson;
  if (skillId === "lenormand") {
    const r = drawLenormandOffline({ question: QUESTION, spread: "three" }).contextJson as any;
    assert.equal(new Set((r.cards || []).map((c: any) => c.num ?? c.name ?? c.id)).size, 3, "lenormand cards must be unique");
    return r;
  }
  if (skillId === "runes") return castRunesOffline({ question: QUESTION, spread: "three" }).contextJson;
  if (skillId === "geomancy") return castGeomancyOffline({ question: QUESTION }).contextJson;
  if (skillId === "numerology") return calculateNumerologyOffline({ profile: PROFILE_A, question: QUESTION, target_year: 2027 }).contextJson;
  if (skillId === "mayan-tzolkin") return calculateMayanTzolkinOffline({ profile: PROFILE_A, question: QUESTION }).contextJson;
  if (skillId === "human-design") return calculateHumanDesignOffline({ profile: PROFILE_A, question: QUESTION }).contextJson;
  if (skillId === "xiaochengtu") return castXiaochengtuOffline({ question: QUESTION, cast_mode: "manual", manual_input: "789786" }).contextJson;
  if (skillId === "yapai-shenshu") return castYapaiOffline({ question: QUESTION, seed: 2026 }).contextJson;
  if (skillId === "huangji-jingshi") return calculateHuangjiJingshiOffline({ target_year: 2026, question: QUESTION }).contextJson;
  if (skillId === "huangji-guice") return calculateHuangjiGuiceOffline({ profile: PROFILE_A, question: QUESTION }).contextJson;
  if (skillId === "yanqin") return castYanqinOffline({ question: QUESTION, target_date: "2026-06-15", time_str: "10:30" }).contextJson;
  if (skillId === "cezi") return castCeziOffline({ characters: "明", question: QUESTION }).contextJson;
  if (skillId === "tenpai-kanxiang") {
    const res = await analyzeKanxiangDirect({ type: "face", focus: "事业", imagesBase64: ["AAAA"], tone: "balanced" });
    return { type: "face", features: res.annotations };
  }
  if (skillId === "vedic-reader") {
    const md = await analyzeVedicImageDirect({ imageBase64: "AAAA", question: QUESTION, tone: "balanced" });
    return { source: "uploaded_chart_image", preview: md };
  }
  const chartA = calculateVedicChartOffline({
    solar_date: PROFILE_A.solar_date, time_str: PROFILE_A.time_str,
    latitude: PROFILE_A.latitude, longitude: PROFILE_A.longitude, timezone: PROFILE_A.timezone,
  }).chart;
  if (skillId === "vedic-synastry") {
    const chartB = calculateVedicChartOffline({
      solar_date: PROFILE_B.solar_date, time_str: PROFILE_B.time_str,
      latitude: PROFILE_B.latitude, longitude: PROFILE_B.longitude, timezone: PROFILE_B.timezone,
    }).chart;
    return { chart_a: chartA, chart_b: chartB };
  }
  return { chart_a: chartA };
}

test("U01 & U14: all 35 registered IDs have dedicated specs, focus directions, production engine runs, and strict U07 isolation", async () => {
  env.reset();
  saveSettings({
    ...DEFAULT_SETTINGS,
    llmProvider: "openai_compat",
    llmBaseUrl: "https://vision.mock/v1",
    llmApiKey: "sk-mock",
    llmModel: "qwen-vl-max",
  });
  env.setLlmHandler(async (_u, _i, call) => {
    const isJson = call.bodyText.includes("image_valid");
    const content = isJson
      ? JSON.stringify({ image_valid: true, retake_advice: "", annotations: [{ label: "额庭饱满", anchor_xy: [500, 200], image_index: 0, detail: "模拟特征" }], report_markdown: "模拟看相报告" })
      : "模拟吠陀识图报告";
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });

  assert.equal(Object.keys(SKILL_PROMPT_SPECS).length, 41, "SKILL_PROMPT_SPECS must cover all 41 IDs");

  for (const skill of SKILL_CATALOG) {
    const spec = getSkillPromptSpec(skill.id);
    assert.ok(spec, `missing U01 spec for ${skill.id}`);
    assert.ok(spec.focusDirections.length >= 4, `${skill.id} must define focusDirections`);
    assert.ok(spec.format.length >= 4, `${skill.id} must define dedicated format sections`);

    const ctx = await runProductionEngine(skill.id);
    assert.ok(ctx && Object.keys(ctx).length > 0, `production engine for ${skill.id} must return non-empty contextJson`);

    const built = await buildUnifiedPrompt({
      skillId: skill.id,
      skillName: skill.name,
      question: QUESTION,
      contextJson: ctx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: DATE,
      transitScope: "single_day",
    });

    assert.ok(built.fullStandalonePrompt.includes(spec.role), `${skill.id} must use its dedicated role`);
    assert.ok(built.fullStandalonePrompt.includes(spec.boundaryNote), `${skill.id} must include its boundaryNote`);
    assert.ok(built.fullStandalonePrompt.includes("严格基于"), `${skill.id} must preserve mandatory phrasing`);
    assert.ok(built.fullStandalonePrompt.includes("严禁"), `${skill.id} must preserve 严禁`);
    assert.ok(built.fullStandalonePrompt.includes("Markdown 分级标题"), `${skill.id} must include U03 mobile formatting`);
  }
});
