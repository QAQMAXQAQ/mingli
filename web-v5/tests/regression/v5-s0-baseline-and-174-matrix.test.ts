import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import { SKILL_CATALOG } from "../../src/registry/skillRegistry.ts";
import {
  GUIDE_QUESTION_CATEGORIES,
  HOME_COMMON_SHORTCUTS,
  MODULE_V5_METADATA,
} from "../../src/registry/moduleMetadataV5.ts";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine.ts";
import { calculateQizhengOffline } from "../../src/engines/qizhengEngine.ts";
import { calculateWesternAstroOffline } from "../../src/engines/astroEngine.ts";
import { calculateVedicChartOffline } from "../../src/engines/vedicEngine.ts";
import { buildKp249Ascendant, lookupKp249 } from "../../src/engines/vedic/kp249Engine.ts";
import { castDivinationOffline } from "../../src/engines/divinationEngine.ts";
import { drawTarotOffline } from "../../src/engines/tarotEngine.ts";
import { castXiaochengtuOffline } from "../../src/engines/chinese/xiaochengtuEngine.ts";
import { castYapaiOffline } from "../../src/engines/chinese/yapaiEngine.ts";
import { calculateHuangjiJingshiOffline } from "../../src/engines/chinese/huangjiJingshiEngine.ts";
import { calculateHuangjiGuiceOffline } from "../../src/engines/chinese/huangjiGuiceEngine.ts";
import { castYanqinOffline } from "../../src/engines/chinese/yanqinEngine.ts";
import { castCeziOffline } from "../../src/engines/chinese/ceziEngine.ts";
import { castJinkoujueOffline } from "../../src/engines/chinese/jinkoujueEngine.ts";
import { calculateXuankongOffline } from "../../src/engines/chinese/xuankongEngine.ts";
import { castLingqijingOffline } from "../../src/engines/chinese/lingqijingEngine.ts";
import { calculateHeluoOffline } from "../../src/engines/chinese/heluoEngine.ts";
import { calculateXiuyaoHehunOffline } from "../../src/engines/chinese/xiuyaoHehunEngine.ts";
import { calculateZeriOffline } from "../../src/engines/chinese/zeriEngine.ts";
import { drawLenormandOffline } from "../../src/engines/world/lenormandEngine.ts";
import { castRunesOffline } from "../../src/engines/world/runesEngine.ts";
import { castGeomancyOffline } from "../../src/engines/world/geomancyEngine.ts";
import { calculateNumerologyOffline } from "../../src/engines/world/numerologyEngine.ts";
import { calculateMayanTzolkinOffline } from "../../src/engines/world/mayanTzolkinEngine.ts";
import { calculateHumanDesignOffline } from "../../src/engines/world/humanDesignEngine.ts";
import { buildUnifiedPrompt } from "../../src/services/promptBuilder.ts";
import { resolvePromptCapabilities } from "../../src/services/promptEnhancements.ts";
import {
  clearQuestionDraft,
  exportSanitizedBackupJson,
  loadAppMode,
  loadFavoriteSkills,
  loadQuestionDraft,
  saveAppMode,
  saveQuestionDraft,
  saveSettings,
  DEFAULT_SETTINGS,
  toggleFavoriteSkill,
} from "../../src/storage.ts";

const ROOT = process.cwd();

const ANON_PROFILE = {
  id: "v5_s0_anon",
  name: "匿名基准甲",
  gender: "male" as const,
  solar_date: "1992-05-18",
  time_str: "10:30",
  city: "北京",
  latitude: 39.9042,
  longitude: 116.4074,
  timezone: "Asia/Shanghai",
  use_true_solar_time: true,
};

const PARTNER_PROFILE = {
  id: "v5_s0_partner",
  name: "匿名基准乙",
  gender: "female" as const,
  solar_date: "1994-11-08",
  time_str: "16:20",
  city: "上海",
  latitude: 31.2304,
  longitude: 121.4737,
  timezone: "Asia/Shanghai",
  use_true_solar_time: true,
};

function buildSampleContextForSkill(skillId: string): Record<string, unknown> {
  const bzZw = calculateBaziZiweiOffline({
    solar_date: ANON_PROFILE.solar_date,
    time_str: ANON_PROFILE.time_str,
    longitude: ANON_PROFILE.longitude,
    gender: ANON_PROFILE.gender,
    use_true_solar_time: true,
  });
  switch (skillId) {
    case "bazi":
      return { bazi: bzZw.contextJson.bazi };
    case "ziwei":
      return { ziwei: bzZw.contextJson.ziwei };
    case "mingyu":
      return { ...bzZw.contextJson, subsystem: "综合命理" };
    case "qizheng-siyu":
      return calculateQizhengOffline({
        solar_date: ANON_PROFILE.solar_date,
        time_str: ANON_PROFILE.time_str,
        latitude: ANON_PROFILE.latitude,
        longitude: ANON_PROFILE.longitude,
        timezone: ANON_PROFILE.timezone,
        gender: ANON_PROFILE.gender,
      }).contextJson;
    case "western-astro":
      return calculateWesternAstroOffline({
        solar_date: ANON_PROFILE.solar_date,
        time_str: ANON_PROFILE.time_str,
        latitude: ANON_PROFILE.latitude,
        longitude: ANON_PROFILE.longitude,
        timezone: ANON_PROFILE.timezone,
      }).contextJson;
    case "vedic-calculator":
    case "vedic-core":
    case "vedic-career":
    case "vedic-love":
    case "vedic-rectifier":
      return calculateVedicChartOffline({
        solar_date: ANON_PROFILE.solar_date,
        time_str: ANON_PROFILE.time_str,
        latitude: ANON_PROFILE.latitude,
        longitude: ANON_PROFILE.longitude,
        timezone: ANON_PROFILE.timezone,
      }).chart;
    case "vedic-synastry": {
      const a = calculateVedicChartOffline({
        solar_date: ANON_PROFILE.solar_date,
        time_str: ANON_PROFILE.time_str,
        latitude: ANON_PROFILE.latitude,
        longitude: ANON_PROFILE.longitude,
        timezone: ANON_PROFILE.timezone,
      }).chart;
      const b = calculateVedicChartOffline({
        solar_date: PARTNER_PROFILE.solar_date,
        time_str: PARTNER_PROFILE.time_str,
        latitude: PARTNER_PROFILE.latitude,
        longitude: PARTNER_PROFILE.longitude,
        timezone: PARTNER_PROFILE.timezone,
      }).chart;
      return { mode: "synastry", person_a: a, person_b: b };
    }
    case "vedic-prashna":
      return {
        mode: "classical",
        method: "古典印度即时盘",
        ascendant: { sign: "Aries (白羊)", degree: 15.2 },
        moon: { sign: "Cancer (巨蟹)", nakshatra: "Pushya" },
        question: "下周签约是否顺利",
      };
    case "vedic-reader":
      return { mode: "vedic_reader_image", note: "离线模拟星盘截图上下文" };
    case "tenpai-kanxiang":
      return { kanxiang_type: "face", features: [{ label: "印堂", detail: "模拟测试特征" }] };
    case "tarot": {
      const drawn = drawTarotOffline("three", "近期工作变化");
      return {
        spread: drawn.spread,
        spread_name: drawn.spread_name,
        cards: drawn.cards,
        seed: drawn.seed,
      };
    }
    case "liuyao-divination":
    case "dayan-yijing":
    case "lianshan-yi":
    case "meihua-yishu":
    case "xiaoliuren-divination":
    case "qimen-forecast":
    case "liuren-skill":
    case "taiyi-skill":
      return castDivinationOffline({ skillId, question: "下周沟通进展" }).contextJson;
    case "jinkoujue":
      return castJinkoujueOffline({ question: "合作成败", cast_mode: "number", manual_input: "8" }).contextJson;
    case "xuankong-feixing":
      return calculateXuankongOffline({ period: 9, facing_mountain: "午", year: 2026 }).contextJson;
    case "lingqijing":
      return castLingqijingOffline({ question: "近期计划" }).contextJson;
    case "heluo-lishu":
      return calculateHeluoOffline({ profile: ANON_PROFILE, target_year: 2026 }).contextJson;
    case "xiuyao-hehun":
      return calculateXiuyaoHehunOffline({
        profileA: ANON_PROFILE,
        profileB: PARTNER_PROFILE,
        question: "双方相处方式",
      }).contextJson;
    case "zeri-huangli":
      return calculateZeriOffline({ event_type: "签约", start_date: "2026-12-28" }).contextJson;
    case "lenormand":
      return drawLenormandOffline({ spread: "three", question: "合作动向" }).contextJson;
    case "runes":
      return castRunesOffline({ spread: "three", question: "当下指引" }).contextJson;
    case "geomancy":
      return castGeomancyOffline({ question: "项目推进" }).contextJson;
    case "numerology":
      return calculateNumerologyOffline({ profile: ANON_PROFILE, target_year: 2026 }).contextJson;
    case "mayan-tzolkin":
      return calculateMayanTzolkinOffline({ profile: ANON_PROFILE }).contextJson;
    case "human-design":
      return calculateHumanDesignOffline({ profile: ANON_PROFILE }).contextJson;
    case "xiaochengtu":
      return castXiaochengtuOffline({ question: "近期机会", cast_mode: "manual", manual_input: "789786" }).contextJson;
    case "yapai-shenshu":
      return castYapaiOffline({ question: "出行合作" }).contextJson;
    case "huangji-jingshi":
      return calculateHuangjiJingshiOffline({ target_year: 2026 }).contextJson;
    case "huangji-guice":
      return calculateHuangjiGuiceOffline({ profile: ANON_PROFILE }).contextJson;
    case "yanqin":
      return castYanqinOffline({ target_date: "2026-12-28", time_str: "14:00", question: "谈判进展" }).contextJson;
    case "cezi":
      return castCeziOffline({ characters: "明", question: "岗位调整" }).contextJson;
    default:
      return {};
  }
}

function hasDuplicateMarkdownH2(text: string): string | null {
  const seen = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^##\s+(.+?)\s*$/);
    if (!m) continue;
    const key = m[1].trim();
    if (seen.has(key)) return key;
    seen.add(key);
  }
  return null;
}

test("V5-S0-01: Frozen e3afc4e manifest and 41-module V5 metadata inventory are complete and aligned 1:1", () => {
  const manifestPath = path.join(ROOT, "tests/baseline/v5_s0_frozen_manifest.json");
  assert.ok(fs.existsSync(manifestPath), "Missing v5_s0_frozen_manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.source_commit, "e3afc4eec3cf991bf64d870d4745237636c79195");
  assert.ok(manifest.copied_file_count >= 250);
  assert.ok(manifest.excluded_files.some((f: string) => f.startsWith("android/")));

  assert.equal(SKILL_CATALOG.length, 41);
  assert.equal(Object.keys(MODULE_V5_METADATA).length, 41);
  assert.equal(GUIDE_QUESTION_CATEGORIES.length, 6);
  assert.ok(HOME_COMMON_SHORTCUTS.length >= 3 && HOME_COMMON_SHORTCUTS.length <= 5);

  const validTiers = new Set([
    "independent_external_benchmark",
    "rule_check",
    "visual_mock",
    "pending_verification",
  ]);
  for (const s of SKILL_CATALOG) {
    const meta = MODULE_V5_METADATA[s.id];
    assert.ok(meta, `Missing V5 metadata for module ${s.id}`);
    assert.ok(meta.purpose.trim().length >= 8, `${s.id} purpose too short`);
    assert.ok(meta.requiredInputs.length >= 1, `${s.id} missing requiredInputs`);
    assert.ok(meta.supportedTimeRange.trim().length >= 4, `${s.id} missing supportedTimeRange`);
    assert.ok(meta.knowledgeSource.trim().length >= 4, `${s.id} missing knowledgeSource`);
    assert.ok(validTiers.has(meta.evidenceTier), `${s.id} invalid evidenceTier`);
    assert.ok(meta.scopeAndLimits.trim().length >= 8, `${s.id} missing scopeAndLimits`);
    assert.ok(meta.knownGaps.trim().length >= 4, `${s.id} missing knownGaps`);
  }
  for (const sc of HOME_COMMON_SHORTCUTS) {
    assert.ok(
      SKILL_CATALOG.some((s) => s.id === sc.skillId),
      `Common shortcut ${sc.skillId} not found in SKILL_CATALOG`
    );
  }
});

test("V5-S0-02: Re-run full 174 prompt scenario matrix (41x4 + 8 Bazi luck cases + 2 Prashna modes) for V5 migration parity", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    let totalGenerated = 0;

    // 1. 41 modules x 4 scenarios = 164 prompts
    for (const s of SKILL_CATALOG) {
      const ctx = buildSampleContextForSkill(s.id);
      const scenarios = [
        { label: "short", ctx, q: "明天这场沟通能否顺利推进？", forceLegacy: false },
        { label: "general", ctx, q: "请帮我做一个系统全面的分析与建议。", forceLegacy: false },
        { label: "legacy_forced", ctx, q: "请综合看看事业、财运、感情和未来五年走势。", forceLegacy: true },
        { label: "empty_chart", ctx: {}, q: "请看看事业、财运与未来五年走势。", forceLegacy: true },
      ];
      for (const sc of scenarios) {
        const cap = resolvePromptCapabilities(s.id, sc.ctx, { anchorYear: 2026, question: sc.q });
        const built = await buildUnifiedPrompt({
          skillId: s.id,
          skillName: s.name,
          question: sc.q,
          contextJson: sc.ctx,
          tone: "balanced",
          ruleMode: "matched",
          transitDate: "2026-12-28",
          selectedDomains: sc.forceLegacy ? ["career", "wealth", "love", "children", "family", "health"] : undefined,
          includeFiveYearTrend: sc.forceLegacy ? true : undefined,
          includeCoreAdvice: sc.forceLegacy ? true : undefined,
        });
        totalGenerated += 1;
        assert.ok(built.fullStandalonePrompt.length > 100, `${s.id}/${sc.label} prompt too short`);
        const dup = hasDuplicateMarkdownH2(built.fullStandalonePrompt);
        assert.equal(dup, null, `${s.id}/${sc.label} has duplicate ## heading: ${dup}`);
        if (!cap.allowFiveYearTrend) {
          assert.ok(
            !built.fullStandalonePrompt.includes("今前后 5 年走势解读"),
            `${s.id}/${sc.label} leaked 5-year section when disallowed`
          );
        }
        if (!cap.allowLifeDomains) {
          assert.ok(
            !built.fullStandalonePrompt.includes("领域深度解析"),
            `${s.id}/${sc.label} leaked 6-domain section when disallowed`
          );
        }
      }
    }

    // 2. 8 Bazi luck-range edge samples (abnormal + valid)
    const baziLuckEdgeCases = [
      { name: "only_start_year", da_yun: [{ start_year: 2015 }, { start_year: 2035 }], expectFive: false },
      { name: "null_start", da_yun: [{ start_year: null, end_year: 2031 }], expectFive: false },
      { name: "empty_string", da_yun: [{ start_year: "", end_year: "2035" }], expectFive: false },
      { name: "inverted_order", da_yun: [{ start_year: 2031, end_year: 2021 }], expectFive: false },
      { name: "abnormal_span_20y", da_yun: [{ start_year: 2015, end_year: 2035 }], expectFive: false },
      { name: "gap_2025", da_yun: [{ start_year: 2015, end_year: 2024 }, { start_year: 2026, end_year: 2035 }], expectFive: false },
      { name: "partial_2022_2031", da_yun: [{ start_year: 2022, end_year: 2031 }], expectFive: false },
      { name: "valid_2016_2035", da_yun: [{ start_year: 2016, end_year: 2025 }, { start_year: 2026, end_year: 2035 }], expectFive: true },
    ];
    for (const bc of baziLuckEdgeCases) {
      const ctx = { bazi: { day_master: "甲", da_yun: bc.da_yun } };
      const cap = resolvePromptCapabilities("bazi", ctx, { anchorYear: 2026, question: "综合分析长期发展" });
      assert.equal(cap.allowFiveYearTrend, bc.expectFive, `Bazi luck edge ${bc.name} mismatch`);
      const built = await buildUnifiedPrompt({
        skillId: "bazi",
        skillName: "四柱八字（问真细盘）",
        question: "综合分析长期发展",
        contextJson: ctx,
        tone: "balanced",
        ruleMode: "matched",
        transitDate: "2026-06-01",
        includeFiveYearTrend: true,
      });
      totalGenerated += 1;
      assert.equal(hasDuplicateMarkdownH2(built.fullStandalonePrompt), null);
      assert.equal(
        built.fullStandalonePrompt.includes("距今前后 5 年") || built.fullStandalonePrompt.includes("前后 5 年"),
        bc.expectFive,
        `Bazi prompt 5-year presence mismatch for ${bc.name}`
      );
    }

    // 3. 2 Vedic Prashna dedicated samples (Classical Tajika vs KP #42)
    const kp42 = lookupKp249(42);
    const prashnaSamples = [
      {
        name: "classical_no_dasha",
        ctx: {
          mode: "classical",
          method: "古典印度即时盘",
          ascendant: { sign: "Aries (白羊)", degree: 14.5 },
          moon: { sign: "Cancer (巨蟹)", nakshatra: "Pushya" },
        },
        expectClassicsZero: false,
      },
      {
        name: "kp249_42_no_dasha",
        ctx: {
          mode: "kp249",
          method: "KP 1-249",
          kp_number: 42,
          kp_entry: kp42,
          horary_ascendant: buildKp249Ascendant(kp42),
          instant_ascendant: { sign: "Capricorn (摩羯)", degree: 12.5 },
        },
        expectClassicsZero: true,
      },
    ];
    for (const ps of prashnaSamples) {
      const built = await buildUnifiedPrompt({
        skillId: "vedic-prashna",
        skillName: "吠陀卜卦（Prashna）",
        question: "下周签约是否顺利？",
        contextJson: ps.ctx,
        tone: "balanced",
        ruleMode: "matched",
        transitDate: "2026-12-28",
      });
      totalGenerated += 1;
      assert.equal(hasDuplicateMarkdownH2(built.fullStandalonePrompt), null);
      assert.ok(!built.fullStandalonePrompt.includes("大运许可"), `${ps.name} leaked 大运许可`);
      if (ps.expectClassicsZero) {
        assert.equal(built.classics.length, 0);
        assert.equal(built.projectRules?.length, 1);
        assert.ok(!built.fullStandalonePrompt.includes("五十六颂"));
      }
    }

    assert.equal(totalGenerated, 174, `Expected 174 prompt scenarios, generated ${totalGenerated}`);
  } finally {
    env.reset();
  }
});

test("V5-S1-01: V5 mode memory, question draft persistence/clear, favorites, and sanitized backup work in shushu_v5_* only", () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    assert.equal(loadAppMode(), "guide");
    saveAppMode("pro");
    assert.equal(loadAppMode(), "pro");
    saveAppMode("guide");
    assert.equal(loadAppMode(), "guide");

    assert.deepEqual(loadQuestionDraft(), { text: "", categoryId: null, updatedAt: "" });
    saveQuestionDraft({ text: "下周面试能否拿到 offer？", categoryId: "career" });
    const restored = loadQuestionDraft();
    assert.equal(restored.text, "下周面试能否拿到 offer？");
    assert.equal(restored.categoryId, "career");
    assert.ok(restored.updatedAt.length > 0);

    clearQuestionDraft();
    assert.equal(loadQuestionDraft().text, "");
    assert.equal(loadQuestionDraft().categoryId, null);

    assert.deepEqual(loadFavoriteSkills(), []);
    const f1 = toggleFavoriteSkill("liuyao-divination");
    assert.equal(f1.added, true);
    assert.deepEqual(loadFavoriteSkills(), ["liuyao-divination"]);
    const f2 = toggleFavoriteSkill("liuyao-divination");
    assert.equal(f2.added, false);
    assert.deepEqual(loadFavoriteSkills(), []);

    saveSettings({ ...DEFAULT_SETTINGS, llmApiKey: "sk-secret-v5-test", visionApiKey: "sk-vis-secret" });
    const backup = JSON.parse(exportSanitizedBackupJson());
    assert.equal(backup.version, "v5");
    assert.equal(backup.settings.llmApiKey, "");
    assert.equal(backup.settings.visionApiKey, "");
  } finally {
    env.reset();
  }
});
