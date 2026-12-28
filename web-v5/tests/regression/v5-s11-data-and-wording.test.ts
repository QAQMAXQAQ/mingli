import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import {
  coversFullYearWindow,
  parseStrictYear,
  resolvePromptCapabilities,
} from "../../src/services/promptEnhancements.ts";
import {
  buildOneClickSummaryCopy,
  buildUnifiedPrompt,
} from "../../src/services/promptBuilder.ts";
import {
  buildExternalFollowupPrompt,
  EXTERNAL_FOLLOWUP_PRESETS,
} from "../../src/services/promptWorkspaceUtils.ts";
import { buildKp249Ascendant, lookupKp249 } from "../../src/engines/vedic/kp249Engine.ts";
import { calculateVedicChartOffline } from "../../src/engines/vedicEngine.ts";
import { castDivinationOffline } from "../../src/engines/divinationEngine.ts";
import { drawTarotOffline } from "../../src/engines/tarotEngine.ts";
import { castXiaochengtuOffline } from "../../src/engines/chinese/xiaochengtuEngine.ts";
import { castCeziOffline } from "../../src/engines/chinese/ceziEngine.ts";

const ROOT = process.cwd();

test("V5-S1.1-REG-01: Reject non-integer year dirty data while preserving legal calendar & astronomical precision", () => {
  // 1. Strict integer year enforcement
  for (const bad of [2026.5, 2021.1, 2031.99, "2026.5", "2026.0", "2026年", NaN, Infinity, -Infinity, null, undefined, "", "   ", false, 1799, 2201]) {
    assert.equal(parseStrictYear(bad), null, `parseStrictYear must reject ${String(bad)}`);
  }
  assert.equal(parseStrictYear(2021), 2021);
  assert.equal(parseStrictYear("2031"), 2031);

  // 2. Float years in Bazi DaYun and summary MUST NOT open 5-year trend
  const floatBaziCtx = {
    bazi: {
      day_master: "甲",
      da_yun: [
        { start_year: 2015.5, end_year: 2025.5 },
        { start_year: 2025.5, end_year: 2035.5 },
      ],
    },
  };
  assert.equal(
    resolvePromptCapabilities("bazi", floatBaziCtx, { anchorYear: 2026, question: "请全面看我的事业与财运" })
      .allowFiveYearTrend,
    false,
    "Float DaYun years must be blocked"
  );

  const floatVedicSummaryCtx = {
    summary_zh: "印度吠陀恒星黄道星盘\n大运周期：Jupiter(2016.5-2032.5)",
  };
  assert.equal(
    resolvePromptCapabilities("vedic-core", floatVedicSummaryCtx, { anchorYear: 2026, question: "综合分析" })
      .allowFiveYearTrend,
    false,
    "Float years in Vedic summary must be blocked"
  );

  // 3. coversFullYearWindow must reject non-integer target years & non-integer interval endpoints
  assert.equal(coversFullYearWindow([{ start: 2021.9, end: 2031.1 }], 2021, 2031, 12), false);
  assert.equal(coversFullYearWindow([{ start: 2021, end: 2031 }], 2021.5, 2031, 12), false);
  assert.equal(coversFullYearWindow([{ start: 2021, end: 2031 }], 2021, 2031, 12), true);

  // 4. Preserve legal calendar precision (ISO YYYY-MM-DD in Vedic Dasha) without inflating partial years
  const validIsoVedicCtx = {
    chart_a: {
      vimshottari_dasha: [
        { lord: "Jupiter (木星)", start_date: "2020-06-15", end_date: "2036-06-15" },
      ],
    },
  };
  assert.equal(
    resolvePromptCapabilities("vedic-core", validIsoVedicCtx, { anchorYear: 2026, question: "请综合分析" })
      .allowFiveYearTrend,
    true,
    "Valid ISO YYYY-MM-DD Dasha covering 2021..2031 conservatively must be accepted"
  );

  const partialIsoVedicCtx = {
    chart_a: {
      vimshottari_dasha: [
        { lord: "Jupiter (木星)", start_date: "2021-06-01", end_date: "2031-03-01" },
      ],
    },
  };
  assert.equal(
    resolvePromptCapabilities("vedic-core", partialIsoVedicCtx, { anchorYear: 2026, question: "请综合分析" })
      .allowFiveYearTrend,
    false,
    "Partial boundary ISO dates (2021-06-01..2031-03-01) must NOT falsely claim full 2021..2031 coverage"
  );

  const invalidIsoVedicCtx = {
    chart_a: {
      vimshottari_dasha: [
        { lord: "Jupiter (木星)", start_date: "2020-02-30", end_date: "2036-06-15" },
      ],
    },
  };
  assert.equal(
    resolvePromptCapabilities("vedic-core", invalidIsoVedicCtx, { anchorYear: 2026, question: "请综合分析" })
      .allowFiveYearTrend,
    false,
    "Invalid calendar date 2020-02-30 must be rejected"
  );

  // 5. Legal astronomical & KP precision remains untouched
  const kp42 = lookupKp249(42);
  assert.equal(kp42.start_dms, "0°00′00″");
  assert.equal(kp42.end_dms, "1°53′20″");
  const vedic = calculateVedicChartOffline({
    solar_date: "1992-05-18",
    time_str: "10:30",
    latitude: 39.9042,
    longitude: 116.4074,
    timezone: "Asia/Shanghai",
  }).chart;
  assert.ok(!Number.isInteger(vedic.ayanamsa_lahiri_deg), "Astronomical Lahiri ayanamsa keeps fractional degree precision");
});

test("V5-S1.1-REG-02: Classical Prashna NEVER mentions KP/249/子主星 in prompts, summary, or follow-ups, while KP249 remains intact", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    const classicalContexts: Array<{ label: string; ctx: Record<string, unknown> }> = [
      {
        label: "classical_mode_field",
        ctx: {
          mode: "classical",
          method: "古典印度即时盘",
          chart_a: {
            lagna_ascendant: { sign: "Aries (白羊)", degree_in_sign: 15.2, nakshatra: "Bharani" },
            planets: { moon: { sign: "Cancer (巨蟹)", nakshatra: "Pushya" } },
            vimshottari_dasha: [],
          },
        },
      },
      {
        label: "classical_tajika_full",
        ctx: {
          school: "vedic-prashna",
          prashna_mode: "古典即时提问盘 (Shatpanchasika + Tajika)",
          kp_number: null,
          kp_mapping: null,
          tajika_contact: "Ithasala（入相吉合）",
          chart_a: {
            lagna_ascendant: { sign: "Aries (白羊)", degree_in_sign: 15.2, nakshatra: "Bharani" },
            planets: { moon: { sign: "Cancer (巨蟹)", nakshatra: "Pushya" } },
            vimshottari_dasha: [],
          },
        },
      },
      {
        label: "empty_prashna_ctx",
        ctx: {},
      },
    ];

    for (const item of classicalContexts) {
      const built = await buildUnifiedPrompt({
        skillId: "vedic-prashna",
        skillName: "印度 Prashna 即时提问盘",
        question: "下周签约是否顺利？",
        contextJson: item.ctx,
        tone: "balanced",
        ruleMode: "matched",
        transitDate: "2026-12-28",
      });
      for (const text of [built.systemPrompt, built.fullStandalonePrompt]) {
        assert.ok(
          !/KP|249|子主星/.test(text),
          `Classical Prashna (${item.label}) leaked KP wording into prompt`
        );
      }
      const summary = await buildOneClickSummaryCopy({
        skillId: "vedic-prashna",
        skillName: "印度 Prashna 即时提问盘",
        question: "下周签约是否顺利？",
        contextJson: item.ctx,
        readingMarkdown: "古典即时盘测试",
        history: [],
        transitDate: "2026-12-28",
      });
      assert.ok(!/KP|249|子主星/.test(summary), `Classical Prashna (${item.label}) leaked KP into summary copy`);
    }

    // Positive check: KP #42 keeps KP details cleanly and stays isolated from Tajika/五十六颂
    const kp42 = lookupKp249(42);
    const kpCtx = {
      school: "vedic-prashna",
      prashna_mode: "KP 1-249 报数卜卦",
      kp_number: 42,
      kp_mapping: kp42,
      tajika_contact: null,
      chart_a: {
        lagna_ascendant: buildKp249Ascendant(kp42),
        planets: { moon: { sign: "Cancer (巨蟹)", nakshatra: "Pushya" } },
        vimshottari_dasha: [],
      },
    };
    const kpBuilt = await buildUnifiedPrompt({
      skillId: "vedic-prashna",
      skillName: "印度 KP 卜卦 (#42)",
      question: "下周签约能否顺利？",
      contextJson: kpCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
    });
    assert.ok(kpBuilt.fullStandalonePrompt.includes("KP 1–249"));
    assert.ok(!/Tajika|五十六颂|大运许可/.test(kpBuilt.fullStandalonePrompt));
  } finally {
    env.reset();
  }
});

test("V5-S1.1-REG-03: Ordinary divination external follow-up prompts never leak irrelevant natal terms (even in negative phrasing)", () => {
  const forbiddenNatalRe = /人生六领域|大运流年|大运|流年|六亲|紫微大限|洞微大限|前后\s*5\s*年|本人出生本命|长期本命|长期宿命/;
  const kp42 = lookupKp249(42);

  const divinationCases: Array<{ skillId: string; skillName: string; ctx: Record<string, unknown> }> = [
    {
      skillId: "liuyao-divination",
      skillName: "六爻纳甲占卜",
      ctx: castDivinationOffline({ skill_id: "liuyao-divination", question: "下周面试进展" }).contextJson,
    },
    {
      skillId: "meihua-yishu",
      skillName: "梅花易数",
      ctx: castDivinationOffline({ skill_id: "meihua-yishu", question: "合作能否达成" }).contextJson,
    },
    {
      skillId: "tarot",
      skillName: "塔罗牌阵",
      ctx: drawTarotOffline("three", "下周面试准备") as unknown as Record<string, unknown>,
    },
    {
      skillId: "vedic-prashna",
      skillName: "印度 KP 卜卦 (#42)",
      ctx: {
        school: "vedic-prashna",
        prashna_mode: "KP 1-249 报数卜卦",
        kp_number: 42,
        kp_mapping: kp42,
        chart_a: { lagna_ascendant: buildKp249Ascendant(kp42), planets: { moon: { sign: "Cancer (巨蟹)" } } },
      },
    },
    {
      skillId: "vedic-prashna",
      skillName: "印度 Prashna 即时提问盘",
      ctx: {
        mode: "classical",
        tajika_contact: "Ithasala（入相吉合）",
        chart_a: { lagna_ascendant: { sign: "Aries (白羊)" }, planets: { moon: { sign: "Cancer (巨蟹)" } } },
      },
    },
    {
      skillId: "xiaochengtu",
      skillName: "小成图九宫",
      ctx: castXiaochengtuOffline({ question: "近期机会", cast_mode: "manual", manual_input: "789786" }).contextJson,
    },
    {
      skillId: "cezi",
      skillName: "传统测字",
      ctx: castCeziOffline({ characters: "明", question: "下周沟通" }).contextJson,
    },
  ];

  for (const item of divinationCases) {
    for (const preset of EXTERNAL_FOLLOWUP_PRESETS) {
      const followup = buildExternalFollowupPrompt({
        kind: preset.id,
        skillId: item.skillId,
        skillName: item.skillName,
        originalQuestion: "下周面试能否顺利拿到反馈？",
        contextJson: item.ctx,
        transitDate: "2026-12-28",
      });
      assert.ok(
        !forbiddenNatalRe.test(followup),
        `${item.skillId} (${preset.id}) leaked natal terminology into external follow-up: ${followup}`
      );
      assert.ok(followup.includes("严格以此前提供的固定原盘数据为准"));
      assert.ok(followup.includes("严禁擅自扩写无关领域"));
    }
  }
});
