import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import { SKILL_CATALOG } from "../../src/registry/skillRegistry.ts";
import {
  coversFullYearWindow,
  parseStrictYear,
  resolvePromptCapabilities,
} from "../../src/services/promptEnhancements.ts";
import { buildUnifiedPrompt, formatChartDataChinese } from "../../src/services/promptBuilder.ts";
import { buildExternalFollowupPrompt } from "../../src/services/promptWorkspaceUtils.ts";
import { searchClassics, searchDualCitations } from "../../src/services/knowledgeIndex.ts";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine.ts";
import { castXiaochengtuOffline } from "../../src/engines/chinese/xiaochengtuEngine.ts";
import { castYapaiOffline, YAPAI_32_DECK } from "../../src/engines/chinese/yapaiEngine.ts";
import {
  calculateHuangjiJingshiOffline,
  HUANGJI_SUPPORTED_MAX_YEAR,
  HUANGJI_SUPPORTED_MIN_YEAR,
} from "../../src/engines/chinese/huangjiJingshiEngine.ts";
import { calculateHuangjiGuiceOffline } from "../../src/engines/chinese/huangjiGuiceEngine.ts";
import { castYanqinOffline } from "../../src/engines/chinese/yanqinEngine.ts";
import { castCeziOffline } from "../../src/engines/chinese/ceziEngine.ts";

const ROOT = process.cwd();

const SAMPLE_PROFILE = {
  id: "v41_anon_profile",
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

test("V4.1-P1-01: Strict five-year luck-range rejects null, empty string, illegal years, inverted order, abnormal spans, gaps, and next-step gap-filling", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    // 1. parseStrictYear rejects null / "" / "   " / boolean / NaN / out-of-range
    assert.equal(parseStrictYear(null), null);
    assert.equal(parseStrictYear(undefined), null);
    assert.equal(parseStrictYear(""), null);
    assert.equal(parseStrictYear("   "), null);
    assert.equal(parseStrictYear("abc"), null);
    assert.equal(parseStrictYear(0), null);
    assert.equal(parseStrictYear(9999), null);
    assert.equal(parseStrictYear(2026), 2026);
    assert.equal(parseStrictYear("2026"), 2026);
    assert.equal(parseStrictYear(2026.5), null);
    assert.equal(parseStrictYear("2026.5"), null);

    const anchor = 2026; // target window: [2021, 2031]

    // 2. [2015, 2035] with ONLY start_year (no end_year) must NOT open 5-year
    const onlyStartYearsCtx = {
      bazi: {
        day_master: "甲",
        da_yun: [{ start_year: 2015 }, { start_year: 2035 }],
      },
    };
    const capOnlyStart = resolvePromptCapabilities("bazi", onlyStartYearsCtx, {
      anchorYear: anchor,
      question: "请看我的事业和财运长期发展",
    });
    assert.equal(capOnlyStart.allowFiveYearTrend, false, "start_year-only [2015, 2035] must NOT open 5-year");

    // 3. null..2031 and ""..2031 must NOT open 5-year
    for (const badStart of [null, "", "   ", "bad", 0, false]) {
      const badCtx = {
        bazi: {
          day_master: "甲",
          da_yun: [{ start_year: badStart, end_year: 2031 }],
        },
      };
      const cap = resolvePromptCapabilities("bazi", badCtx, { anchorYear: anchor, question: "综合分析" });
      assert.equal(cap.allowFiveYearTrend, false, `start_year=${String(badStart)}..2031 must NOT open 5-year`);
    }

    // 4. Inverted order (2031..2021) and abnormal single-step span (2015..2035, span 20 > 12) must NOT open 5-year
    const invertedCtx = { bazi: { day_master: "甲", da_yun: [{ start_year: 2031, end_year: 2021 }] } };
    assert.equal(resolvePromptCapabilities("bazi", invertedCtx, { anchorYear: anchor }).allowFiveYearTrend, false);

    const abnormalSpanCtx = { bazi: { day_master: "甲", da_yun: [{ start_year: 2015, end_year: 2035 }] } };
    assert.equal(resolvePromptCapabilities("bazi", abnormalSpanCtx, { anchorYear: anchor }).allowFiveYearTrend, false);

    // 5. Gap in 2025 (2015-2024 + 2026-2035) must NOT open 5-year
    const gapCtx = {
      bazi: {
        day_master: "甲",
        da_yun: [
          { start_year: 2015, end_year: 2024 },
          { start_year: 2026, end_year: 2035 },
        ],
      },
    };
    assert.equal(resolvePromptCapabilities("bazi", gapCtx, { anchorYear: anchor }).allowFiveYearTrend, false);

    // 6. Summary path: bare start years without end_year MUST NOT fill gap
    const bareSummaryCtx = {
      summary_zh: "八字四柱：壬申、乙巳、甲子、己巳\n大运排布：2015年5岁甲子、2035年25岁乙丑",
    };
    assert.equal(resolvePromptCapabilities("bazi", bareSummaryCtx, { anchorYear: anchor }).allowFiveYearTrend, false);

    // Summary path: explicit valid continuous ranges DO open 5-year
    const validSummaryCtx = {
      summary_zh: "八字四柱：壬申、乙巳、甲子、己巳\n大运排布：2015-2024年5岁甲子、2025-2034年15岁乙丑",
    };
    assert.equal(resolvePromptCapabilities("bazi", validSummaryCtx, { anchorYear: anchor }).allowFiveYearTrend, true);

    // 7. Combined chart (bazi-ziwei) path: Ziwei cannot patch a gap in Bazi!
    const combinedGapCtx = {
      true_solar_time_info: { true_solar_date: "1992-05-18" },
      bazi: {
        day_master: "甲",
        da_yun: [{ start_year: 2015, end_year: 2024 }], // stops at 2024, missing 2025-2031
      },
      ziwei: {
        palaces: [
          { name: "命宫", decadal: { range: [25, 34] } }, // 2016..2025
          { name: "兄弟", decadal: { range: [35, 44] } }, // 2026..2035
        ],
      },
    };
    assert.equal(
      resolvePromptCapabilities("bazi-ziwei", combinedGapCtx, { anchorYear: anchor }).allowFiveYearTrend,
      false,
      "bazi-ziwei must NOT let Ziwei patch missing Bazi years"
    );

    // 8. Valid consecutive Bazi covering 2021-2031 opens 5-year; short-term question defaults OFF
    const validBaziCtx = {
      bazi: {
        day_master: "甲",
        da_yun: [
          { start_year: 2015, end_year: 2024 },
          { start_year: 2025, end_year: 2034 },
        ],
      },
    };
    const capLong = resolvePromptCapabilities("bazi", validBaziCtx, {
      anchorYear: anchor,
      question: "请全面分析我的事业和财运走势",
    });
    assert.equal(capLong.allowFiveYearTrend, true);
    assert.equal(capLong.defaultFiveYearTrend, true);

    const capShort = resolvePromptCapabilities("bazi", validBaziCtx, {
      anchorYear: anchor,
      question: "明天面试能顺利通过吗？",
    });
    assert.equal(capShort.allowFiveYearTrend, true);
    assert.equal(capShort.shortTermQuestionDetected, true);
    assert.equal(capShort.defaultFiveYearTrend, false);

    // 9. UI / Copy / Follow-up consistency when 5-year is disallowed
    const builtBad = await buildUnifiedPrompt({
      skillId: "bazi",
      skillName: "四柱八字",
      question: "请看我的事业和财运",
      contextJson: onlyStartYearsCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
      includeFiveYearTrend: true, // even if forced by stale draft
    });
    assert.ok(!builtBad.fullStandalonePrompt.includes("距今前后 5 年"), "Copy prompt must not leak 5-year when invalid");
    assert.ok(!builtBad.systemPrompt.includes("距今前后 5 年"), "Built-in system prompt must not leak 5-year when invalid");

    const followupBad = buildExternalFollowupPrompt({
      kind: "target_year",
      skillId: "bazi",
      skillName: "四柱八字",
      originalQuestion: "请看事业",
      contextJson: onlyStartYearsCtx,
      transitDate: "2026-12-28",
    });
    assert.ok(followupBad.includes("严禁补造或硬推前后 5 年走势"), "External follow-up must enforce timing boundary");

    // 10. Real engine formatChartDataChinese emits explicit start-end DaYun years
    const realChart = calculateBaziZiweiOffline(SAMPLE_PROFILE);
    const formatted = formatChartDataChinese("bazi", realChart.contextJson);
    assert.match(formatted, /\d{4}-\d{4}年\d+岁/, "Bazi summary must include explicit start-end year intervals");
    assert.equal(
      resolvePromptCapabilities("bazi", { summary_zh: formatted }, { anchorYear: anchor }).allowFiveYearTrend,
      true,
      "Real Bazi summary must pass strict 5-year coverage"
    );
    assert.equal(coversFullYearWindow([{ start: 2021, end: 2031 }], 2021, 2031, 12), true);
  } finally {
    env.reset();
  }
});

test("V4.1-P2-01: Structured classic matching isolates Classical Prashna vs KP249, blocks vedic-c-6 without Dasha, and handles no-match without tampering classics_db", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    // 0. Verify classics_db.json vedic-c-6 original text & explanation are UNMODIFIED
    const rawDb = JSON.parse(fs.readFileSync(path.join(ROOT, "public/classics/classics_db.json"), "utf8"));
    const c6 = rawDb.find((c: any) => c.id === "vedic-c-6");
    assert.ok(c6, "vedic-c-6 must remain intact in classics_db.json");
    assert.ok(c6.explanation.includes("大运许可"), "vedic-c-6 original explanation must not be tampered with");

    // 1. Classical Prashna mode (Tajika, no KP number, no Dasha)
    const classicalCtx = {
      school: "vedic-prashna",
      prashna_mode: "古典即时提问盘 (Shatpanchasika + Tajika)",
      kp_number: null,
      kp_mapping: null,
      tajika_contact: "Ithasala（入相吉合 · 成事信号强）",
      chart_a: { lagna_ascendant: { sign: "白羊" }, planets: { moon: { sign: "巨蟹" } }, vimshottari_dasha: [] },
    };
    const classicalHits = await searchClassics("vedic-prashna", ["印度卜卦", "提问盘", "入相", "子主星", "过境"], 6, {
      strict: true,
      contextJson: classicalCtx,
    });
    assert.ok(classicalHits.some((c) => c.id === "vedic-c-2"), "Classical Prashna must match vedic-c-2");
    assert.ok(!classicalHits.some((c) => c.id === "vedic-c-6"), "Classical Prashna must NEVER match vedic-c-6");
    assert.ok(!classicalHits.some((c) => c.id === "v4-vedic-kp249-1"), "Classical Prashna must NEVER match KP249 classic");
    assert.ok(
      classicalHits.every((c) => !c.explanation.includes("大运许可") && !c.original_text.includes("120年大运")),
      "Classical Prashna must never leak Dasha explanation"
    );

    // 2. KP249 mode WITHOUT Dasha basis
    const kpNoDashaCtx = {
      school: "vedic-prashna",
      prashna_mode: "KP 1-249 报数卜卦",
      kp_number: 108,
      kp_mapping: { sign: "狮子座", sub_lord: "Jupiter (木星)", degree: 154.7 },
      tajika_contact: null,
      chart_a: { lagna_ascendant: { sign: "白羊" }, planets: { moon: { sign: "巨蟹" } }, vimshottari_dasha: [] },
    };
    const kpHits = await searchClassics("vedic-prashna", ["KP", "报数", "子主星", "249", "过境", "入相"], 6, {
      strict: true,
      contextJson: kpNoDashaCtx,
    });
    assert.equal(kpHits.length, 0, "KP249 without Dasha must return 0 authentic classics (v4-vedic-kp249-1 is a project rule, not a classic)");
    assert.ok(!kpHits.some((c) => c.id === "vedic-c-2"), "KP249 mode must be isolated from Classical Tajika vedic-c-2");
    assert.ok(!kpHits.some((c) => c.id === "vedic-c-6"), "KP249 without Dasha must NEVER match vedic-c-6 (大运许可)");
    const kpDual = await searchDualCitations("vedic-prashna", ["KP", "报数", "子主星", "249"], {
      strict: true,
      contextJson: kpNoDashaCtx,
    });
    assert.equal(kpDual.classics.length, 0);
    assert.ok(
      kpDual.projectRules.some((r) => r.id === "v4-vedic-kp249-1" && r.source_type === "project_compiled_rule"),
      "KP249 mode must expose v4-vedic-kp249-1 strictly as a project_compiled_rule"
    );

    // 3. No-match case: empty/unclassified Prashna context in strict mode
    const noMatchRes = await searchDualCitations("vedic-prashna", ["入相", "子主星", "过境"], {
      strict: true,
      contextJson: {},
    });
    assert.equal(noMatchRes.classics.length, 0, "Empty Prashna context must return 0 classics in strict mode");
    assert.equal(noMatchRes.fullBookExcerpts.length, 0, "Vedic must not fallback to Chinese full books");
  } finally {
    env.reset();
  }
});

test("V4.1-P3-01: Huangji Jingshi epoch, independent external classical year-hexagrams, and supported range validation", () => {
  // Independent Shao Yong 《皇极经世书》 1984-anchored sixty-hexagram cycle benchmarks:
  // 1984 甲子 = 火风鼎, 2024 甲辰 = 雷火丰, 2025 乙巳 = 泽火革, 2026 丙午 = 天火同人
  const y1984 = calculateHuangjiJingshiOffline({ target_year: 1984, question: "1984验证" }).contextJson as any;
  const y2024 = calculateHuangjiJingshiOffline({ target_year: 2024, question: "2024验证" }).contextJson as any;
  const y2025 = calculateHuangjiJingshiOffline({ target_year: 2025, question: "2025验证" }).contextJson as any;
  const y2026 = calculateHuangjiJingshiOffline({ target_year: 2026, question: "2026验证" }).contextJson as any;

  assert.equal(y1984.year_gua, "火风鼎");
  assert.equal(y1984.shi_gua, "火风鼎");
  assert.equal(y2024.year_ganzhi, "甲辰");
  assert.equal(y2024.year_gua, "雷火丰");
  assert.equal(y2025.year_ganzhi, "乙巳");
  assert.equal(y2025.year_gua, "泽火革");
  assert.equal(y2026.year_ganzhi, "丙午");
  assert.equal(y2026.year_gua, "天火同人");
  assert.equal(y2026.epoch_meta.supported_min_year, HUANGJI_SUPPORTED_MIN_YEAR);
  assert.equal(y2026.epoch_meta.supported_max_year, HUANGJI_SUPPORTED_MAX_YEAR);
  assert.equal(y2026.epoch_meta.in_supported_range, true);
  assert.equal(y2026.epoch_meta.range_warning, null);

  // Out-of-range years must trigger explicit warning and keep yun/shi mathematically bounded
  for (const yr of [-7000, 0, 4500]) {
    const out = calculateHuangjiJingshiOffline({ target_year: yr, question: "越界测试" }).contextJson as any;
    assert.equal(out.epoch_meta.in_supported_range, false, `Year ${yr} must be flagged out of supported range`);
    assert.ok(typeof out.epoch_meta.range_warning === "string" && out.epoch_meta.range_warning.length > 10);
    assert.ok(out.yun_in_hui >= 1 && out.yun_in_hui <= 30, `yun_in_hui bounded 1..30, got ${out.yun_in_hui}`);
    assert.ok(out.shi_in_yun >= 1 && out.shi_in_yun <= 12, `shi_in_yun bounded 1..12, got ${out.shi_in_yun}`);
  }
});

test("V4.1-P3-02: Independent classical/mathematical benchmarks for the other 5 new V4 modules & full 41-module prompt hygiene audit", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    // 1. Yanqin: Sunday is always Sun mansion (房/虚/昴/星), Monday is always Moon mansion (心/危/毕/张)
    const sat = castYanqinOffline({ question: "周六基准", target_date: "2000-01-01", time_str: "00:30" }).contextJson as any;
    const sun = castYanqinOffline({ question: "周日基准", target_date: "2000-01-02", time_str: "00:30" }).contextJson as any;
    const mon = castYanqinOffline({ question: "周一基准", target_date: "2000-01-03", time_str: "00:30" }).contextJson as any;
    assert.equal(sat.day_mansion.fullName, "氐土貉");
    assert.equal(sun.day_mansion.fullName, "房日兔");
    assert.equal(mon.day_mansion.fullName, "心月狐");

    // 2. Yapai: 32 dominoes = 22 文牌 (11 pairs) + 10 武牌
    const wenCount = YAPAI_32_DECK.filter((c) => c.group === "文牌").length;
    const wuCount = YAPAI_32_DECK.filter((c) => c.group === "武牌").length;
    assert.equal(wenCount, 22);
    assert.equal(wuCount, 10);
    const yp = castYapaiOffline({ question: "规则校验", seed: 12345 }).contextJson as any;
    assert.equal(yp.triads.length, 3);

    // 3. Huangji Guice: XiCi formula ce_shu = 36 * yang_yao + 24 * yin_yao
    const gc = calculateHuangjiGuiceOffline({ profile: SAMPLE_PROFILE, question: "策数校验" }).contextJson as any;
    assert.equal(gc.ce_shu, gc.yang_yao * 36 + gc.yin_yao * 24);
    assert.equal(gc.yang_yao + gc.yin_yao, 6);

    // 4. Cezi: independent Kangxi stroke counts (明=8, 吉=6, 水=4)
    const cz = castCeziOffline({ characters: "明吉水", question: "康熙笔画核验" }).contextJson as any;
    assert.equal(cz.all_strokes_verified, true);
    assert.deepEqual(
      cz.char_details.map((d: any) => d.kangxi_strokes),
      [8, 6, 4]
    );

    // 5. Xiaochengtu: authentic Luoshu 3x3 magic square layout (戴九履一、左三右七、二四为肩、六八为足、五居中央)
    const xct = castXiaochengtuOffline({ question: "九宫核验", cast_mode: "manual", manual_input: "789786" }).contextJson as any;
    assert.deepEqual(
      xct.palaces.map((p: any) => p.luoshu),
      [4, 9, 2, 3, 5, 7, 8, 1, 6]
    );

    // 6. Full 41-module prompt generation audit: no duplicate ## headings, no internal leaks, strict natal/non-natal isolation
    assert.equal(SKILL_CATALOG.length, 41);
    for (const skill of SKILL_CATALOG) {
      const built = await buildUnifiedPrompt({
        skillId: skill.id,
        skillName: skill.name,
        question: "请按本体系做专业解析",
        contextJson: { summary_zh: `${skill.name}离线盘面摘要` },
        tone: "balanced",
        ruleMode: "matched",
        transitDate: "2026-12-28",
        // Deliberately try to force natal items from a stale draft
        selectedDomains: ["career", "wealth", "love"],
        includeFiveYearTrend: true,
        includeCoreAdvice: true,
      });
      const prompt = built.fullStandalonePrompt;
      assert.ok(!/\b(SKILL\.md|chain of thought|systemPrompt|stdout)\b/i.test(prompt), `${skill.id} leaked internal token`);

      // Check for duplicate top-level markdown headings in systemPrompt
      const headings = built.systemPrompt
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => /^##\s+/.test(l));
      const uniqueHeadings = new Set(headings);
      assert.equal(headings.length, uniqueHeadings.size, `${skill.id} has duplicate ## headings: ${headings.join(" | ")}`);

      const cap = resolvePromptCapabilities(skill.id, { summary_zh: `${skill.name}离线盘面摘要` }, { anchorYear: 2026 });
      if (!cap.allowFiveYearTrend) {
        assert.ok(!prompt.includes("距今前后 5 年"), `${skill.id} leaked 5-year trend without valid timing data`);
      }
      if (!cap.allowLifeDomains) {
        assert.ok(!prompt.includes("领域深度解析"), `${skill.id} leaked 领域深度解析`);
        assert.ok(!prompt.includes("核心建议与风险规避"), `${skill.id} leaked 核心建议与风险规避`);
      }
    }
  } finally {
    env.reset();
  }
});
