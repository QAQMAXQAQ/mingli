import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import {
  buildKp249Ascendant,
  FULL_CIRCLE_ARCSEC,
  KP_249_TABLE,
  KP_VIMSHOTTARI_LORDS,
  lookupKp249,
  NAKSHATRA_ARCSEC,
  parseKp249Input,
  SIGN_ARCSEC,
} from "../../src/engines/vedic/kp249Engine.ts";
import {
  searchClassics,
  searchDualCitations,
  searchFullBooks,
  searchProjectRules,
} from "../../src/services/knowledgeIndex.ts";
import {
  extractChartClassicFocuses,
  resolveClassicForChartLookup,
  resolveClassicForFocus,
} from "../../src/services/chartClassicLinker.ts";
import {
  buildOneClickSummaryCopy,
  buildUnifiedPrompt,
  formatChartDataChinese,
} from "../../src/services/promptBuilder.ts";
import { buildExternalFollowupPrompt } from "../../src/services/promptWorkspaceUtils.ts";

const ROOT = process.cwd();

test("V4.1-KP-01: Independent source verification against The Times Horary Astrology KP 1-249 table", () => {
  // Independent external benchmark: The Times Horary Astrology (p. 184), Horary #42
  const n42 = lookupKp249(42);
  assert.equal(n42.number, 42);
  assert.equal(n42.sign, "Gemini (双子)");
  assert.equal(n42.sign_zh, "双子座");
  assert.equal(n42.sign_lord, "Mercury (水星)");
  assert.equal(n42.nakshatra, "Mrigashira");
  assert.equal(n42.star_lord, "Mars (火星)");
  assert.equal(n42.sub_lord, "Mercury (水星)");
  assert.equal(n42.start_dms, "0°00′00″");
  assert.equal(n42.end_dms, "1°53′20″");
  assert.equal(n42.abs_start_dms, "60°00′00″");
  assert.equal(n42.abs_end_dms, "61°53′20″");
  assert.equal(n42.chosen_ascendant_dms, "0°00′00″");
  assert.equal(n42.chosen_ascendant_arcsec, 60 * 3600);

  // Additional external table anchor points (#1, #2, #22/#23 Aries-Taurus split, #41 exact boundary, #249 end of Pisces)
  const n1 = lookupKp249(1);
  assert.equal(n1.sign_zh, "白羊座");
  assert.equal(n1.sign_lord, "Mars (火星)");
  assert.equal(n1.nakshatra, "Ashwini");
  assert.equal(n1.star_lord, "Ketu (计都)");
  assert.equal(n1.sub_lord, "Ketu (计都)");
  assert.equal(n1.start_dms, "0°00′00″");
  assert.equal(n1.end_dms, "0°46′40″");

  const n2 = lookupKp249(2);
  assert.equal(n2.sign_zh, "白羊座");
  assert.equal(n2.star_lord, "Ketu (计都)");
  assert.equal(n2.sub_lord, "Venus (金星)");
  assert.equal(n2.start_dms, "0°46′40″");
  assert.equal(n2.end_dms, "3°00′00″");

  // First sign-boundary split at 30°00′00″ (Krittika / Sun / Rahu)
  const n22 = lookupKp249(22);
  const n23 = lookupKp249(23);
  assert.equal(n22.sign_zh, "白羊座");
  assert.equal(n22.start_dms, "29°13′20″");
  assert.equal(n22.end_dms, "30°00′00″");
  assert.equal(n22.star_lord, "Sun (太阳)");
  assert.equal(n22.sub_lord, "Rahu (罗睺)");
  assert.equal(n22.is_sign_boundary_split, true);

  assert.equal(n23.sign_zh, "金牛座");
  assert.equal(n23.start_dms, "0°00′00″");
  assert.equal(n23.end_dms, "1°13′20″");
  assert.equal(n23.star_lord, "Sun (太阳)");
  assert.equal(n23.sub_lord, "Rahu (罗睺)");
  assert.equal(n23.is_sign_boundary_split, true);
  assert.equal(n22.span_arcsec + n23.span_arcsec, 7200, "Split Rahu sub-division must sum to 7200″ (2°00′00″)");

  // #41 terminates cleanly at 60°00′00″ (Taurus 30°00′00″) without splitting
  const n41 = lookupKp249(41);
  assert.equal(n41.sign_zh, "金牛座");
  assert.equal(n41.start_dms, "27°53′20″");
  assert.equal(n41.end_dms, "30°00′00″");
  assert.equal(n41.star_lord, "Mars (火星)");
  assert.equal(n41.sub_lord, "Saturn (土星)");
  assert.equal(n41.is_sign_boundary_split, false);

  // #249 final entry in Pisces (Revati / Mercury / Saturn)
  const n249 = lookupKp249(249);
  assert.equal(n249.sign_zh, "双鱼座");
  assert.equal(n249.sign_lord, "Jupiter (木星)");
  assert.equal(n249.nakshatra, "Revati");
  assert.equal(n249.star_lord, "Mercury (水星)");
  assert.equal(n249.sub_lord, "Saturn (土星)");
  assert.equal(n249.start_dms, "27°53′20″");
  assert.equal(n249.end_dms, "30°00′00″");
  assert.equal(n249.end_arcsec, FULL_CIRCLE_ARCSEC);
});

test("V4.1-KP-02: Exhaustive 1-249 entry-by-entry self-check, sign-boundary splits, and illegal input rejection", () => {
  assert.equal(KP_249_TABLE.length, 249, "KP table must contain exactly 249 entries");

  let totalArcsec = 0;
  let splitHalfCount = 0;

  for (let i = 0; i < 249; i++) {
    const num = i + 1;
    const row = lookupKp249(num);
    assert.equal(row.number, num);

    // Pure integer arcseconds
    assert.ok(Number.isInteger(row.start_arcsec));
    assert.ok(Number.isInteger(row.end_arcsec));
    assert.ok(Number.isInteger(row.span_arcsec));
    assert.ok(Number.isInteger(row.start_in_sign_arcsec));
    assert.ok(Number.isInteger(row.end_in_sign_arcsec));
    assert.ok(Number.isInteger(row.chosen_ascendant_arcsec));

    assert.ok(row.span_arcsec > 0, `#${num} span must be positive`);
    assert.equal(row.end_arcsec - row.start_arcsec, row.span_arcsec);
    assert.equal(row.chosen_ascendant_arcsec, row.start_arcsec, `#${num} chosen ascendant must equal segment start`);
    assert.equal(row.chosen_ascendant_dms, row.start_dms);

    // Continuity
    if (i === 0) {
      assert.equal(row.start_arcsec, 0);
    } else {
      assert.equal(row.start_arcsec, KP_249_TABLE[i - 1].end_arcsec, `#${num} must be contiguous with #${num - 1}`);
    }

    // Single-sign & single-nakshatra containment
    const sSign = Math.floor(row.start_arcsec / SIGN_ARCSEC);
    const eSign = Math.floor((row.end_arcsec - 1) / SIGN_ARCSEC);
    assert.equal(sSign, eSign, `#${num} must not cross a sign boundary`);
    assert.equal(row.sign_index, sSign);
    assert.ok(row.start_in_sign_arcsec >= 0 && row.start_in_sign_arcsec < row.end_in_sign_arcsec);
    assert.ok(row.end_in_sign_arcsec <= SIGN_ARCSEC);

    const sNak = Math.floor(row.start_arcsec / NAKSHATRA_ARCSEC);
    const eNak = Math.floor((row.end_arcsec - 1) / NAKSHATRA_ARCSEC);
    assert.equal(sNak, eNak, `#${num} must not cross a Nakshatra boundary`);
    assert.equal(row.nakshatra_index, sNak);
    assert.equal(row.star_lord, KP_VIMSHOTTARI_LORDS[sNak % 9].label);

    if (row.is_sign_boundary_split) splitHalfCount++;
    totalArcsec += row.span_arcsec;
  }

  assert.equal(totalArcsec, FULL_CIRCLE_ARCSEC, "Sum of all 249 spans must equal 1,296,000″ (360°)");
  assert.equal(splitHalfCount, 12, "Exactly 6 sign boundaries split 6 sub-divisions into 12 halves");

  // Illegal values rejection
  for (const bad of [0, -1, 250, 999, 1.5, NaN, Infinity, -Infinity, "", "   ", "0", "250", "42.5", "42abc", null, undefined]) {
    assert.equal(parseKp249Input(bad), null, `parseKp249Input must reject ${String(bad)}`);
    assert.throws(() => lookupKp249(bad as any), RangeError, `lookupKp249 must throw on ${String(bad)}`);
  }
  assert.equal(parseKp249Input(1), 1);
  assert.equal(parseKp249Input("42"), 42);
  assert.equal(parseKp249Input(" 249 "), 249);
});

test("V4.1-KP-03 & V4.1-RULE-01: KP #42 consistency across chart/prompt/synthesis and strict separation of v4-vedic-kp249-1 project rule from classics", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    const kp42 = lookupKp249(42);
    const kp42Asc = buildKp249Ascendant(kp42);
    // Intentionally distinct instant ascendant (Capricorn) to verify zero confusion with KP #42 (Gemini)
    const instantAsc = {
      longitude: 285.2,
      sign: "Capricorn (摩羯)",
      degree_in_sign: 15.2,
      nakshatra: "Shravana",
      pada: 2,
      d9_navamsa: "Taurus (金牛)",
    };

    const kp42Ctx: Record<string, unknown> = {
      school: "vedic-prashna",
      prashna_mode: "KP 1-249 报数卜卦",
      cast_time: "2026-12-28 13:00",
      kp_number: 42,
      kp_mapping: kp42,
      instant_ascendant: instantAsc,
      tajika_contact: null,
      chart_a: {
        ayanamsa_lahiri_deg: 24.22,
        lagna_ascendant: kp42Asc,
        planets: {
          moon: { longitude: 102.5, sign: "Cancer (巨蟹)", degree_in_sign: 12.5, nakshatra: "Pushya" },
        },
        vimshottari_dasha: [],
      },
      timing_7_days: [
        { date: "2026-12-28", moon_sign: "巨蟹座", hint: "起问当日" },
      ],
    };

    // 1. Chart text & prompt formatting consistency
    const chartText = formatChartDataChinese("vedic-prashna", kp42Ctx);
    assert.ok(chartText.includes("印度 KP 1–249 报数卜卦盘"));
    assert.ok(chartText.includes("报数编号：第 42 号"));
    assert.ok(chartText.includes("报数上升（第一宫起点）：双子座 0°00′00″"));
    assert.ok(chartText.includes("子分区范围：双子座 0°00′00″ 至 1°53′20″"));
    assert.ok(chartText.includes("星座主 Mercury (水星) ｜ 宿主 Mars (火星)（Mrigashira） ｜ 子主 Mercury (水星)"));
    assert.ok(chartText.includes("起盘时刻即时上升（仅作时刻参考，非 KP 报数上升）：Capricorn (摩羯)"));
    assert.ok(!chartText.includes("相位接触"), "KP249 chart text must not emit Tajika contact");

    // 2. Classic vs ProjectRule strict separation
    const classics = await searchClassics("vedic-prashna", ["KP", "报数", "子主星", "249", "入相", "大运"], 6, {
      strict: true,
      contextJson: kp42Ctx,
    });
    assert.equal(classics.length, 0, "KP249 without Dasha must return 0 authentic classics (no fabricated quote)");

    const fullBooks = await searchFullBooks("vedic-prashna", ["KP", "子主星"], 5, { strict: true, contextJson: kp42Ctx });
    assert.equal(fullBooks.length, 0);

    const projectRules = searchProjectRules("vedic-prashna", kp42Ctx);
    assert.equal(projectRules.length, 1);
    assert.equal(projectRules[0].id, "v4-vedic-kp249-1");
    assert.equal(projectRules[0].source_type, "project_compiled_rule");

    const dual = await searchDualCitations("vedic-prashna", ["KP", "子主星"], { strict: true, contextJson: kp42Ctx });
    assert.equal(dual.classics.length, 0);
    assert.equal(dual.fullBookExcerpts.length, 0);
    assert.equal(dual.projectRules.length, 1);

    // 3. Focus & citation modal resolution
    const focuses = extractChartClassicFocuses("vedic-prashna", kp42Ctx);
    assert.ok(focuses[0].label.includes("KP #42 报数上升·双子座 0°00′00″"));
    const resolvedFocus = await resolveClassicForFocus("vedic-prashna", focuses[0], kp42Ctx);
    assert.equal(resolvedFocus.matched, false, "Project rule must NOT set matched=true as a classical quote");
    assert.equal(resolvedFocus.classics.length, 0);
    assert.ok(resolvedFocus.noMatchNotice);
    assert.equal(resolvedFocus.projectRules.length, 1);

    const resolvedLookup = await resolveClassicForChartLookup("vedic-prashna", "KP #42 第 1 宫", ["KP", "Mercury (水星)"], kp42Ctx);
    assert.equal(resolvedLookup.matched, false);
    assert.equal(resolvedLookup.classics.length, 0);
    assert.equal(resolvedLookup.projectRules.length, 1);

    // 4. Unified prompt (copy & built-in AI)
    const built = await buildUnifiedPrompt({
      skillId: "vedic-prashna",
      skillName: "印度 KP 卜卦 (#42)",
      question: "下周签约能否顺利落地？",
      contextJson: kp42Ctx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
    });
    assert.equal(built.classics.length, 0);
    assert.equal(built.projectRules?.length, 1);
    for (const text of [built.fullStandalonePrompt, built.systemPrompt]) {
      assert.ok(!text.includes("【参考古籍原典精解】"), "KP249 prompt must not emit 【参考古籍原典精解】");
      assert.ok(!text.includes("《克里希那穆提体系"), "Must never format project rule as a book title");
      assert.ok(!text.includes("五十六颂"), "KP249 prompt must be isolated from Classical Tajika 五十六颂");
      assert.ok(!text.includes("大运许可"), "KP249 prompt must never leak 大运许可");
      assert.ok(text.includes("【古籍匹配说明】"), "Must honestly note absence of matching classic");
      assert.ok(text.includes("【项目整理规则说明（非古籍原典，严禁当作古籍引文引用）】"));
    }

    // 5. Cross-system synthesis with KP #42 card
    const crossBuilt = await buildUnifiedPrompt({
      skillId: "cross-system",
      skillName: "多盘合参（KP卜卦）",
      question: "下周签约能否顺利？",
      contextJson: {
        school: "cross-system",
        target_date: "2026-12-28",
        evidence_cards: [
          {
            system_id: "vedic-prashna",
            system_name: "印度 KP 卜卦 (#42)",
            summary_zh: chartText,
          },
        ],
      },
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
    });
    assert.equal(crossBuilt.classics.length, 0);
    assert.ok(crossBuilt.fullStandalonePrompt.includes("双子座 0°00′00″ 至 1°53′20″"));
    assert.ok(crossBuilt.fullStandalonePrompt.includes("项目整理规则说明（非古籍原典"));
    assert.ok(!crossBuilt.fullStandalonePrompt.includes("《克里希那穆提体系"));
    assert.ok(!crossBuilt.fullStandalonePrompt.includes("大运许可"));

    // 6. One-click summary copy & external follow-up
    const summaryCopy = await buildOneClickSummaryCopy({
      skillId: "vedic-prashna",
      skillName: "印度 KP 卜卦 (#42)",
      question: "下周签约能否顺利？",
      contextJson: kp42Ctx,
      readingMarkdown: "测试报告内容",
      history: [],
      transitDate: "2026-12-28",
    });
    assert.ok(!summaryCopy.includes("【参考古籍原典】"));
    assert.ok(!summaryCopy.includes("《克里希那穆提体系"));
    assert.ok(!summaryCopy.includes("大运许可"));
    assert.ok(summaryCopy.includes("【项目整理规则（非古籍原典，不作古籍引文）】"));

    const followup = buildExternalFollowupPrompt({
      kind: "verify_classics",
      skillId: "vedic-prashna",
      skillName: "印度 KP 卜卦 (#42)",
      originalQuestion: "下周签约能否顺利？",
      contextJson: kp42Ctx,
      transitDate: "2026-12-28",
    });
    assert.ok(!followup.includes("《克里希那穆提体系"));
    assert.ok(!followup.includes("大运许可"));
    assert.ok(followup.includes("严禁编造古文"));
  } finally {
    env.reset();
  }
});
