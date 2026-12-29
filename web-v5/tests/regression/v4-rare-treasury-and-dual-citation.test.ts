import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import { SKILL_CATALOG, SKILL_CATEGORIES } from "../../src/registry/skillRegistry.ts";
import { getSkillPromptSpec } from "../../src/registry/promptSpecs/index.ts";
import { SKILL_CAPABILITY_WHITELIST, resolvePromptCapabilities } from "../../src/services/promptEnhancements.ts";
import { buildUnifiedPrompt } from "../../src/services/promptBuilder.ts";
import {
  CHART_LINK_RULE_REGISTRY,
  extractChartClassicFocuses,
  resolveClassicForFocus,
} from "../../src/services/chartClassicLinker.ts";
import { castXiaochengtuOffline } from "../../src/engines/chinese/xiaochengtuEngine.ts";
import { castYapaiOffline, YAPAI_32_DECK } from "../../src/engines/chinese/yapaiEngine.ts";
import { calculateHuangjiJingshiOffline } from "../../src/engines/chinese/huangjiJingshiEngine.ts";
import { calculateHuangjiGuiceOffline } from "../../src/engines/chinese/huangjiGuiceEngine.ts";
import { castYanqinOffline, TWENTY_EIGHT_MANSIONS } from "../../src/engines/chinese/yanqinEngine.ts";
import { castCeziOffline } from "../../src/engines/chinese/ceziEngine.ts";

const ROOT = process.cwd();
const V4_NEW_IDS = [
  "xiaochengtu",
  "yapai-shenshu",
  "huangji-jingshi",
  "huangji-guice",
  "yanqin",
  "cezi",
] as const;

const SAMPLE_PROFILE = {
  id: "v4_std_profile",
  name: "匿名测试甲",
  gender: "male" as const,
  solar_date: "1992-05-18",
  time_str: "10:30",
  city: "北京",
  latitude: 39.9042,
  longitude: 116.4074,
  timezone: "Asia/Shanghai",
  use_true_solar_time: true,
};

test("V4-REG-01: Rare Shushu Treasury registers 6 new modules, reuses lingqijing & heluo-lishu, and covers all 41 modules", () => {
  assert.equal(SKILL_CATALOG.length, 41, `Expected 41 skills (35 V3 + 6 V4), got ${SKILL_CATALOG.length}`);
  const rareGroup = SKILL_CATEGORIES.find((c) => c.category === "rare_treasury");
  assert.ok(rareGroup, "rare_treasury category missing");
  const rareIds = new Set(rareGroup.skills.map((s) => s.id));
  for (const id of V4_NEW_IDS) {
    assert.ok(rareIds.has(id), `rare_treasury missing ${id}`);
  }
  // Reused lingqijing & heluo-lishu must be in rare_treasury AND remain in eastern_new
  assert.ok(rareIds.has("lingqijing"), "rare_treasury must reuse lingqijing");
  assert.ok(rareIds.has("heluo-lishu"), "rare_treasury must reuse heluo-lishu");
  const easternIds = new Set(SKILL_CATEGORIES.find((c) => c.category === "eastern_new")?.skills.map((s) => s.id));
  assert.ok(easternIds.has("lingqijing") && easternIds.has("heluo-lishu"), "original eastern_new entries must be preserved");

  for (const skill of SKILL_CATALOG) {
    assert.ok(getSkillPromptSpec(skill.id), `Missing SKILL_PROMPT_SPECS for ${skill.id}`);
    assert.ok(SKILL_CAPABILITY_WHITELIST[skill.id], `Missing SKILL_CAPABILITY_WHITELIST for ${skill.id}`);
    assert.ok(CHART_LINK_RULE_REGISTRY[skill.id], `Missing CHART_LINK_RULE_REGISTRY for ${skill.id}`);
  }
});

test("V4-ENG-02: All 6 new Rare Shushu Treasury engines produce deterministic, valid standard cases", () => {
  // 1. Xiaochengtu
  const xct = castXiaochengtuOffline({
    question: "此次项目合作能否落地",
    cast_mode: "manual",
    manual_input: "789786",
    timestamp: "2026-06-15T10:30:00",
  });
  const xctCtx = xct.contextJson as any;
  assert.equal(xctCtx.palaces.length, 9);
  assert.deepEqual(xctCtx.moving_lines, [3, 6]);
  assert.ok(["阖", "辟", "往", "来"].includes(xctCtx.palaces[4].hepi));

  // 2. Yapai 32-domino
  assert.equal(YAPAI_32_DECK.length, 32);
  const yp = castYapaiOffline({ question: "近期出行是否顺利", seed: 20260401, timestamp: "2026-06-15T10:30:00" });
  const ypCtx = yp.contextJson as any;
  assert.equal(ypCtx.deck_size, 32);
  assert.equal(ypCtx.triads.length, 3);
  assert.ok(String(ypCtx.classic_verse_gap).includes("125签"), "Yapai must explicitly disclose 125-verse gap");

  // 3. Huangji Jingshi (1984 = 火风鼎, 2026 = 42 years after 1984)
  const hj1984 = calculateHuangjiJingshiOffline({ target_year: 1984, question: "1984大运验证" });
  assert.equal((hj1984.contextJson as any).shi_gua, "火风鼎");
  assert.equal((hj1984.contextJson as any).year_gua, "火风鼎");
  const hj2026 = calculateHuangjiJingshiOffline({ target_year: 2026, question: "2026宏观气候" });
  assert.equal((hj2026.contextJson as any).shi_gua, "火风鼎");
  assert.equal((hj2026.contextJson as any).year_ganzhi, "丙午");

  // 4. Huangji Guice
  const gc = calculateHuangjiGuiceOffline({ profile: SAMPLE_PROFILE, question: "太玄轨策数理" });
  const gcCtx = gc.contextJson as any;
  assert.ok(gcCtx.ce_shu >= 144 && gcCtx.ce_shu <= 216, `ce_shu out of range: ${gcCtx.ce_shu}`);
  assert.ok(String(gcCtx.classic_gap).includes("声音唱和图"), "Guice must disclose rhyme table gap");

  // 5. Yanqin (28 mansions, 《协纪辨方书》/通行通书 2000-01-01 Saturday = 胃土雉)
  assert.equal(TWENTY_EIGHT_MANSIONS.length, 28);
  const yqRef = castYanqinOffline({ question: "历法基准测试", target_date: "2000-01-01", time_str: "00:30" });
  assert.equal((yqRef.contextJson as any).day_mansion.fullName, "胃土雉");
  assert.equal((yqRef.contextJson as any).hour_mansion.fullName, "胃土雉");

  // 6. Cezi (known char verified, rare char NOT fabricated)
  const czKnown = castCeziOffline({ characters: "明", question: "此事前景如何", timestamp: "2026-06-15T10:30:00" });
  assert.equal((czKnown.contextJson as any).all_strokes_verified, true);
  assert.equal((czKnown.contextJson as any).meihua_mapping.available, true);
  const czRare = castCeziOffline({ characters: "龖", question: "生僻字不伪造笔画测试", timestamp: "2026-06-15T10:30:00" });
  assert.equal((czRare.contextJson as any).all_strokes_verified, false);
  assert.equal((czRare.contextJson as any).meihua_mapping.available, false);
});

test("V4-PROMPT-03: New non-natal modules never leak the 3 natal items even if legacy draft forces them", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    const cases: Array<[string, Record<string, unknown>]> = [
      ["xiaochengtu", castXiaochengtuOffline({ question: "合作", cast_mode: "manual", manual_input: "789786" }).contextJson],
      ["yapai-shenshu", castYapaiOffline({ question: "出行", seed: 42 }).contextJson],
      ["huangji-jingshi", calculateHuangjiJingshiOffline({ target_year: 2026, question: "趋势" }).contextJson],
      ["huangji-guice", calculateHuangjiGuiceOffline({ profile: SAMPLE_PROFILE, question: "数理" }).contextJson],
      ["yanqin", castYanqinOffline({ question: "竞标", target_date: "2026-06-15", time_str: "10:30" }).contextJson],
      ["cezi", castCeziOffline({ characters: "明", question: "前景" }).contextJson],
    ];

    for (const [skillId, ctx] of cases) {
      const cap = resolvePromptCapabilities(skillId, ctx, { anchorYear: 2026, question: "事业财运婚姻" });
      assert.equal(cap.allowLifeDomains, false, `${skillId} must not allow life domains`);
      assert.equal(cap.allowFiveYearTrend, false, `${skillId} must not allow 5-year trend`);
      assert.equal(cap.allowCoreAdvice, false, `${skillId} must not allow core advice`);

      const built = await buildUnifiedPrompt({
        skillId,
        skillName: String((ctx as any).system_name || skillId),
        question: "问这次机会",
        contextJson: ctx,
        tone: "balanced",
        ruleMode: "matched",
        transitDate: "2026-12-25",
        selectedDomains: ["career", "wealth", "love"],
        includeFiveYearTrend: true,
        includeCoreAdvice: true,
      });
      const prompt = built.fullStandalonePrompt;
      assert.ok(!prompt.includes("领域深度解析"), `${skillId} leaked 领域深度解析`);
      assert.ok(!prompt.includes("距今前后 5 年"), `${skillId} leaked 距今前后 5 年`);
      assert.ok(!prompt.includes("核心建议与风险规避"), `${skillId} leaked 核心建议与风险规避`);
    }
  } finally {
    env.reset();
  }
});

test("V4-CITE-04: Dual-layer citation returns verified classics with edition/school and never fabricates for Yapai", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    const xct = castXiaochengtuOffline({ question: "合作", cast_mode: "manual", manual_input: "789786" });
    const xctFocuses = extractChartClassicFocuses("xiaochengtu", xct.contextJson);
    assert.ok(xctFocuses.length > 0);
    const xctRes = await resolveClassicForFocus("xiaochengtu", xctFocuses[0]);
    assert.equal(xctRes.matched, true, "Xiaochengtu should match verified ShuoGua/XiCi classic");
    assert.ok(xctRes.classics.some((c) => c.edition && c.school), "Matched classic must carry edition & school metadata");

    const yp = castYapaiOffline({ question: "出行", seed: 42 });
    const ypFocuses = extractChartClassicFocuses("yapai-shenshu", yp.contextJson);
    assert.ok(ypFocuses.length > 0);
    const ypRes = await resolveClassicForFocus("yapai-shenshu", ypFocuses[0]);
    assert.equal(ypRes.matched, false, "Yapai must NOT fabricate classics when 125-verse text is absent");
    assert.ok(ypRes.noMatchNotice?.includes("不编造引文"), "Yapai must show honest no-match notice");
  } finally {
    env.reset();
  }
});
