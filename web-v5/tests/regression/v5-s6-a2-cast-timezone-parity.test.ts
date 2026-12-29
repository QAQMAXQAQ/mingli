import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import {
  FIXED_ANON_PROFILE,
  runDeterministic174Matrix,
  sha256Text,
  stableStringify,
} from "../helpers/deterministicFixtures.ts";
import { castDivinationOffline } from "../../src/engines/divinationEngine.ts";
import { castJinkoujueOffline } from "../../src/engines/chinese/jinkoujueEngine.ts";
import { castLingqijingOffline } from "../../src/engines/chinese/lingqijingEngine.ts";
import { castXiaochengtuOffline } from "../../src/engines/chinese/xiaochengtuEngine.ts";
import { castYapaiOffline } from "../../src/engines/chinese/yapaiEngine.ts";
import { castYanqinOffline } from "../../src/engines/chinese/yanqinEngine.ts";
import { castCeziOffline } from "../../src/engines/chinese/ceziEngine.ts";
import { drawTarotOffline } from "../../src/engines/tarotEngine.ts";
import { drawLenormandOffline } from "../../src/engines/world/lenormandEngine.ts";
import { castVedicPrashnaOffline } from "../../src/engines/vedic/prashnaEngine.ts";
import { resolveCastMoment, resolveDeviceTimeZone } from "../../src/utils/seededRandom.ts";
import {
  createDefaultCastAdvancedState,
  toEngineCastParams,
  validateCastAdvancedState,
} from "../../src/utils/castAdvancedUtils.ts";
import {
  buildCrossSystemDraftFingerprint,
  createInitialCrossSystemCalcInputs,
  validateCrossSystemInputs,
} from "../../src/services/crossSystemInputValidator.ts";
import { executeCrossSystemOffline } from "../../src/services/crossSystemExecutor.ts";
import { formatChartDataChinese } from "../../src/services/promptBuilder.ts";
import { formatInstantForTimeZone } from "../../src/utils/timezoneUtils.ts";

const ROOT = process.cwd();

function withDeviceTz<T>(tz: string, fn: () => T): T {
  const prev = process.env.TZ;
  process.env.TZ = tz;
  try {
    return fn();
  } finally {
    if (prev === undefined) delete process.env.TZ;
    else process.env.TZ = prev;
  }
}

async function withDeviceTzAsync<T>(tz: string, fn: () => Promise<T>): Promise<T> {
  const prev = process.env.TZ;
  process.env.TZ = tz;
  try {
    return await fn();
  } finally {
    if (prev === undefined) delete process.env.TZ;
    else process.env.TZ = prev;
  }
}

test("V5-S6-A2-REG-01: Independent acceptance repro — America/New_York device 2024-02-04T03:30:00 seed=45 omitted cast_timezone === explicit America/New_York (甲辰 丙寅) across ALL cast engines", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    await withDeviceTzAsync("America/New_York", async () => {
      assert.equal(resolveDeviceTimeZone(), "America/New_York");

      // 1. Exact repro case: Liuyao post-Lichun (2024-02-04 03:30 EST = 08:30Z = 16:30 UTC+8, 3m AFTER Lichun 16:26:53 UTC+8)
      const lyOmit = castDivinationOffline({
        skill_id: "liuyao-divination",
        question: "纽约立春后三分钟起卦",
        timestamp: "2024-02-04T03:30:00",
        seed: 45,
      });
      const lyExplicit = castDivinationOffline({
        skill_id: "liuyao-divination",
        question: "纽约立春后三分钟起卦",
        timestamp: "2024-02-04T03:30:00",
        cast_timezone: "America/New_York",
        seed: 45,
      });
      assert.equal((lyOmit.contextJson as any).sizhu, "甲辰 丙寅 戊戌 甲寅");
      assert.equal((lyOmit.contextJson as any).cast_timezone, "America/New_York");
      assert.equal((lyOmit.contextJson as any).cast_utc_iso, "2024-02-04T08:30:00.000Z");
      assert.deepEqual(lyOmit.contextJson, lyExplicit.contextJson);
      assert.equal(lyOmit.offlineMarkdown, lyExplicit.offlineMarkdown);

      // 2. Just BEFORE Lichun on same New York device (2024-02-04 03:20 EST = 08:20Z = 16:20 UTC+8)
      const lyPreOmit = castDivinationOffline({
        skill_id: "liuyao-divination",
        question: "纽约立春前七分钟起卦",
        timestamp: "2024-02-04T03:20:00",
        seed: 45,
      });
      const lyPreExplicit = castDivinationOffline({
        skill_id: "liuyao-divination",
        question: "纽约立春前七分钟起卦",
        timestamp: "2024-02-04T03:20:00",
        cast_timezone: "America/New_York",
        seed: 45,
      });
      assert.equal((lyPreOmit.contextJson as any).sizhu, "癸卯 乙丑 戊戌 甲寅");
      assert.deepEqual(lyPreOmit.contextJson, lyPreExplicit.contextJson);

      // 3. Omitted === explicit America/New_York across EVERY remaining cast engine at 2024-02-04T03:30:00
      for (const sid of [
        "dayan-yijing",
        "lianshan-yi",
        "meihua-yishu",
        "xiaoliuren-divination",
        "qimen-forecast",
        "liuren-skill",
      ] as const) {
        const a = castDivinationOffline({
          skill_id: sid,
          question: "纽约等价校验",
          cast_mode: "time",
          timestamp: "2024-02-04T03:30:00",
          seed: 45,
        });
        const b = castDivinationOffline({
          skill_id: sid,
          question: "纽约等价校验",
          cast_mode: "time",
          timestamp: "2024-02-04T03:30:00",
          cast_timezone: "America/New_York",
          seed: 45,
        });
        assert.deepEqual(a.contextJson, b.contextJson, `${sid} omitted vs explicit mismatch`);
        assert.equal(a.offlineMarkdown, b.offlineMarkdown, `${sid} markdown mismatch`);
      }

      const qmPost = castDivinationOffline({
        skill_id: "qimen-forecast",
        question: "奇门纽约立春",
        cast_mode: "time",
        timestamp: "2024-02-04T03:30:00",
      }).contextJson as any;
      assert.equal(qmPost.jieqi, "立春");
      assert.ok(String(qmPost.sizhu).startsWith("甲辰 丙寅"));

      assert.deepEqual(
        castJinkoujueOffline({ question: "金口诀", cast_mode: "time", timestamp: "2024-02-04T03:30:00" }).contextJson,
        castJinkoujueOffline({ question: "金口诀", cast_mode: "time", timestamp: "2024-02-04T03:30:00", cast_timezone: "America/New_York" }).contextJson
      );
      assert.deepEqual(
        castLingqijingOffline({ question: "灵棋", timestamp: "2024-02-04T03:30:00", seed: 45 }).contextJson,
        castLingqijingOffline({ question: "灵棋", timestamp: "2024-02-04T03:30:00", cast_timezone: "America/New_York", seed: 45 }).contextJson
      );
      assert.deepEqual(
        castXiaochengtuOffline({ question: "小成图", cast_mode: "time", timestamp: "2024-02-04T03:30:00" }).contextJson,
        castXiaochengtuOffline({ question: "小成图", cast_mode: "time", timestamp: "2024-02-04T03:30:00", cast_timezone: "America/New_York" }).contextJson
      );
      assert.deepEqual(
        castYapaiOffline({ question: "牙牌", timestamp: "2024-02-04T03:30:00", seed: 45 }).contextJson,
        castYapaiOffline({ question: "牙牌", timestamp: "2024-02-04T03:30:00", cast_timezone: "America/New_York", seed: 45 }).contextJson
      );
      assert.deepEqual(
        castCeziOffline({ characters: "明", question: "测字", timestamp: "2024-02-04T03:30:00" }).contextJson,
        castCeziOffline({ characters: "明", question: "测字", timestamp: "2024-02-04T03:30:00", cast_timezone: "America/New_York" }).contextJson
      );

      // Yanqin previously bypassed resolveCastMoment when cast_timezone was omitted -> verify 甲辰 丙寅 & full deepEqual!
      const yqOmit = castYanqinOffline({ question: "演禽纽约立春", target_date: "2024-02-04", time_str: "03:30" });
      const yqExpl = castYanqinOffline({ question: "演禽纽约立春", target_date: "2024-02-04", time_str: "03:30", cast_timezone: "America/New_York" });
      assert.equal((yqOmit.contextJson as any).sizhu, "甲辰 丙寅 戊戌 甲寅");
      assert.deepEqual(yqOmit.contextJson, yqExpl.contextJson);

      // Tarot omitted vs explicit
      const tarotOmit = await drawTarotOffline("three", undefined, { seed: 45, timestamp: "2024-02-04T03:30:00" });
      const tarotExpl = await drawTarotOffline("three", undefined, { seed: 45, timestamp: "2024-02-04T03:30:00", castTimezone: "America/New_York" });
      assert.equal(tarotOmit.time_factor, "2024-02-04T08:30:00.000Z");
      assert.equal(tarotOmit.cast_timezone, "America/New_York");
      assert.deepEqual(tarotOmit, tarotExpl);

      // Vedic Prashna omitted vs explicit
      const prOmit = castVedicPrashnaOffline({
        mode: "classical",
        question: "纽约即时卜卦",
        city: "纽约",
        latitude: 40.7128,
        longitude: -74.006,
        timestamp: "2024-02-04T03:30:00",
      });
      const prExpl = castVedicPrashnaOffline({
        mode: "classical",
        question: "纽约即时卜卦",
        city: "纽约",
        latitude: 40.7128,
        longitude: -74.006,
        timestamp: "2024-02-04T03:30:00",
        cast_timezone: "America/New_York",
      });
      assert.deepEqual(prOmit.contextJson, prExpl.contextJson);
    });
  } finally {
    env.reset();
  }
});

test("V5-S6-A2-REG-02: Multi-device & multi-timezone solar-term cusp parity (Lichun, Summer Solstice, Winter Solstice, Spring Equinox) without double correction", () => {
  const deviceZones = [
    "America/New_York",
    "Asia/Shanghai",
    "Europe/London",
    "UTC",
    "Asia/Tokyo",
    "Pacific/Auckland",
    "Asia/Kolkata",
  ] as const;

  const cusps = [
    {
      name: "2024 立春",
      beforeUtc: "2024-02-04T08:22:00Z",
      afterUtc: "2024-02-04T08:32:00Z",
      beforeYM: "癸卯 乙丑",
      afterYM: "甲辰 丙寅",
      beforeJieqi: "大寒",
      afterJieqi: "立春",
    },
    {
      name: "2024 夏至",
      beforeUtc: "2024-06-20T20:48:00Z",
      afterUtc: "2024-06-20T20:54:00Z",
      beforeDun: /^阳遁/,
      afterDun: /^阴遁/,
      beforeYueJiang: "申",
      afterYueJiang: "未",
    },
    {
      name: "2024 冬至",
      beforeUtc: "2024-12-21T09:17:00Z",
      afterUtc: "2024-12-21T09:24:00Z",
      beforeDun: /^阴遁/,
      afterDun: /^阳遁/,
      beforeYueJiang: "寅",
      afterYueJiang: "丑",
    },
    {
      name: "2024 春分",
      beforeUtc: "2024-03-20T03:03:00Z",
      afterUtc: "2024-03-20T03:10:00Z",
      beforeYueJiang: "亥",
      afterYueJiang: "戌",
    },
  ];

  for (const dz of deviceZones) {
    withDeviceTz(dz, () => {
      const resolvedDevice = resolveDeviceTimeZone();
      for (const cusp of cusps) {
        const fmtBefore = formatInstantForTimeZone(new Date(cusp.beforeUtc), resolvedDevice);
        const fmtAfter = formatInstantForTimeZone(new Date(cusp.afterUtc), resolvedDevice);
        const wallBefore = `${fmtBefore.solarDate}T${fmtBefore.timeStrWithSeconds}`;
        const wallAfter = `${fmtAfter.solarDate}T${fmtAfter.timeStrWithSeconds}`;

        // Verify no double correction: wall-clock resolves back to exact UTC instant!
        const cmBefore = resolveCastMoment({ timestamp: wallBefore });
        const cmAfter = resolveCastMoment({ timestamp: wallAfter });
        assert.equal(cmBefore.utcIso, new Date(cusp.beforeUtc).toISOString(), `${dz} ${cusp.name} before UTC drift (double correction?)`);
        assert.equal(cmAfter.utcIso, new Date(cusp.afterUtc).toISOString(), `${dz} ${cusp.name} after UTC drift (double correction?)`);

        // Omitted vs explicit device TZ parity
        const lyBeforeOmit = castDivinationOffline({ skill_id: "liuyao-divination", question: cusp.name, timestamp: wallBefore, seed: 12 }).contextJson as any;
        const lyBeforeExpl = castDivinationOffline({ skill_id: "liuyao-divination", question: cusp.name, timestamp: wallBefore, cast_timezone: resolvedDevice, seed: 12 }).contextJson as any;
        const lyAfterOmit = castDivinationOffline({ skill_id: "liuyao-divination", question: cusp.name, timestamp: wallAfter, seed: 12 }).contextJson as any;
        const lyAfterExpl = castDivinationOffline({ skill_id: "liuyao-divination", question: cusp.name, timestamp: wallAfter, cast_timezone: resolvedDevice, seed: 12 }).contextJson as any;
        assert.deepEqual(lyBeforeOmit, lyBeforeExpl);
        assert.deepEqual(lyAfterOmit, lyAfterExpl);

        if (cusp.beforeYM && cusp.afterYM) {
          assert.ok(String(lyBeforeOmit.sizhu).startsWith(cusp.beforeYM), `${dz} ${cusp.name} before YM: ${lyBeforeOmit.sizhu}`);
          assert.ok(String(lyAfterOmit.sizhu).startsWith(cusp.afterYM), `${dz} ${cusp.name} after YM: ${lyAfterOmit.sizhu}`);

          const yqAfter = castYanqinOffline({ question: cusp.name, target_date: fmtAfter.solarDate, time_str: fmtAfter.timeStr }).contextJson as any;
          assert.ok(String(yqAfter.sizhu).startsWith(cusp.afterYM), `${dz} yanqin ${cusp.name} after YM: ${yqAfter.sizhu}`);
        }

        if (cusp.beforeDun && cusp.afterDun) {
          const qmBefore = castDivinationOffline({ skill_id: "qimen-forecast", question: cusp.name, cast_mode: "time", timestamp: wallBefore }).contextJson as any;
          const qmAfter = castDivinationOffline({ skill_id: "qimen-forecast", question: cusp.name, cast_mode: "time", timestamp: wallAfter }).contextJson as any;
          assert.match(qmBefore.dun, cusp.beforeDun, `${dz} ${cusp.name} Qimen before Dun`);
          assert.match(qmAfter.dun, cusp.afterDun, `${dz} ${cusp.name} Qimen after Dun`);
        }

        if (cusp.beforeYueJiang && cusp.afterYueJiang) {
          const lrBefore = castDivinationOffline({ skill_id: "liuren-skill", question: cusp.name, cast_mode: "time", timestamp: wallBefore }).contextJson as any;
          const lrAfter = castDivinationOffline({ skill_id: "liuren-skill", question: cusp.name, cast_mode: "time", timestamp: wallAfter }).contextJson as any;
          assert.equal(lrBefore.yue_jiang, cusp.beforeYueJiang, `${dz} ${cusp.name} Liuren before YJ`);
          assert.equal(lrAfter.yue_jiang, cusp.afterYueJiang, `${dz} ${cusp.name} Liuren after YJ`);
        }
      }
    });
  }
});

test("V5-S6-A2-REG-03: Standalone vs Cross-System 100% parameter & output equivalence (Liuyao, Qimen, Meihua, Jinkoujue, Xiaochengtu, Yanqin, Vedic Prashna Classical & KP42, Tarot, Lenormand) across NY Lichun & DST overlaps", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    const scenarios = [
      {
        label: "America/New_York post-Lichun 2024-02-04 03:30",
        castDate: "2024-02-04",
        castTime: "03:30",
        castTimezone: "America/New_York",
        dstPreference: undefined as "earlier" | "later" | undefined,
        city: "纽约",
        latitude: 40.7128,
        longitude: -74.006,
      },
      {
        label: "America/New_York DST overlap earlier (EDT UTC-4) 2024-11-03 01:30",
        castDate: "2024-11-03",
        castTime: "01:30",
        castTimezone: "America/New_York",
        dstPreference: "earlier" as const,
        city: "纽约",
        latitude: 40.7128,
        longitude: -74.006,
      },
      {
        label: "America/New_York DST overlap later (EST UTC-5) 2024-11-03 01:30",
        castDate: "2024-11-03",
        castTime: "01:30",
        castTimezone: "America/New_York",
        dstPreference: "later" as const,
        city: "纽约",
        latitude: 40.7128,
        longitude: -74.006,
      },
    ];

    const question = "测试独立与合参等价性";
    const seed = 45;

    for (const sc of scenarios) {
      const calcInputs = createInitialCrossSystemCalcInputs(2024, {
        city: sc.city,
        latitude: sc.latitude,
        longitude: sc.longitude,
      });
      calcInputs.castAdvanced = {
        useCustomDateTime: true,
        castDate: sc.castDate,
        castTime: sc.castTime,
        castTimezone: sc.castTimezone,
        dstPreference: sc.dstPreference,
        city: sc.city,
        latitude: String(sc.latitude),
        longitude: String(sc.longitude),
      };
      calcInputs.qimen = { mode: "time", manualInput: "", purpose: "事业" };
      calcInputs.liuyao = { mode: "random", manualInput: "", intent: "事业" };
      calcInputs.meihua = { mode: "time", manualInput: "" };
      calcInputs.jinkoujue = { mode: "time", manualInput: "" };
      calcInputs.xiaochengtu = { mode: "time", manualInput: "" };
      calcInputs.yanqin = { targetDate: "", timeStr: "" };
      calcInputs.tarot = { spread: "three" };
      calcInputs.lenormand = { spread: "three" };
      calcInputs.vedicPrashna = { mode: "classical", kpNumber: "" };

      const castParams = toEngineCastParams(calcInputs.castAdvanced);

      // Run in two batches of <= 6 systems inside CrossSystemExecutor
      const batch1 = await executeCrossSystemOffline({
        selectedIds: ["liuyao-divination", "qimen-forecast", "meihua-yishu", "jinkoujue", "xiaochengtu", "yanqin"],
        question,
        profileA: FIXED_ANON_PROFILE,
        partnerProfile: null,
        calcInputs,
        crossMode: "independent_then_compare",
        manualOverrideMode: true,
        smartPlan: null,
        seedOverride: seed,
      });

      const standaloneMap1: Record<string, Record<string, unknown>> = {
        "liuyao-divination": castDivinationOffline({
          skill_id: "liuyao-divination",
          question,
          intent: "事业",
          timestamp: castParams.timestamp,
          cast_timezone: castParams.cast_timezone,
          dst_preference: castParams.dst_preference,
          seed,
        }).contextJson,
        "qimen-forecast": castDivinationOffline({
          skill_id: "qimen-forecast",
          question,
          purpose: "事业",
          cast_mode: "time",
          timestamp: castParams.timestamp,
          cast_timezone: castParams.cast_timezone,
          dst_preference: castParams.dst_preference,
          seed,
        }).contextJson,
        "meihua-yishu": castDivinationOffline({
          skill_id: "meihua-yishu",
          question,
          cast_mode: "time",
          timestamp: castParams.timestamp,
          cast_timezone: castParams.cast_timezone,
          dst_preference: castParams.dst_preference,
          seed,
        }).contextJson,
        jinkoujue: castJinkoujueOffline({
          question,
          cast_mode: "time",
          timestamp: castParams.timestamp,
          cast_timezone: castParams.cast_timezone,
          dst_preference: castParams.dst_preference,
          seed,
        }).contextJson,
        xiaochengtu: castXiaochengtuOffline({
          question,
          cast_mode: "time",
          timestamp: castParams.timestamp,
          cast_timezone: castParams.cast_timezone,
          dst_preference: castParams.dst_preference,
          seed,
        }).contextJson,
        yanqin: castYanqinOffline({
          question,
          target_date: castParams.castDate,
          time_str: castParams.castTime,
          cast_timezone: castParams.cast_timezone,
          dst_preference: castParams.dst_preference,
        }).contextJson,
      };

      for (const [sid, standaloneCtx] of Object.entries(standaloneMap1)) {
        const card = batch1.evidenceCards.find((c) => c.system_id === sid);
        assert.ok(card, `${sc.label}: missing cross card for ${sid}`);
        assert.equal(
          card.summary_zh,
          formatChartDataChinese(sid, standaloneCtx),
          `${sc.label}: standalone vs cross-system mismatch for ${sid}`
        );
      }

      // Batch 2: Vedic Prashna (classical) + Tarot + Lenormand
      const batch2 = await executeCrossSystemOffline({
        selectedIds: ["vedic-prashna", "tarot", "lenormand"],
        question,
        profileA: FIXED_ANON_PROFILE,
        partnerProfile: null,
        calcInputs,
        crossMode: "independent_then_compare",
        manualOverrideMode: true,
        smartPlan: null,
        seedOverride: seed,
      });

      const prStandalone = castVedicPrashnaOffline({
        mode: "classical",
        question,
        city: castParams.city,
        latitude: castParams.latitude,
        longitude: castParams.longitude,
        timestamp: castParams.timestamp,
        cast_timezone: castParams.cast_timezone,
        dst_preference: castParams.dst_preference,
      }).contextJson;
      const tarotStandalone = await drawTarotOffline("three", undefined, {
        seed,
        timestamp: castParams.timestamp,
        castTimezone: castParams.cast_timezone,
        dstPreference: castParams.dst_preference,
      });
      const lenStandalone = drawLenormandOffline({
        question,
        spread: "three",
        seed,
        timestamp: castParams.timestamp,
        cast_timezone: castParams.cast_timezone,
        dst_preference: castParams.dst_preference,
      }).contextJson;

      assert.equal(
        batch2.evidenceCards.find((c) => c.system_id === "vedic-prashna")?.summary_zh,
        formatChartDataChinese("vedic-prashna", prStandalone),
        `${sc.label}: vedic-prashna classical standalone vs cross mismatch`
      );
      assert.equal(
        batch2.evidenceCards.find((c) => c.system_id === "tarot")?.summary_zh,
        formatChartDataChinese("tarot", {
          spread: tarotStandalone.spread_name,
          seed: tarotStandalone.seed,
          cast_time: tarotStandalone.cast_time,
          cast_timezone: tarotStandalone.cast_timezone,
          cast_utc_iso: tarotStandalone.cast_utc_iso,
          cards: tarotStandalone.cards,
        }),
        `${sc.label}: tarot standalone vs cross mismatch`
      );
      assert.equal(
        batch2.evidenceCards.find((c) => c.system_id === "lenormand")?.summary_zh,
        formatChartDataChinese("lenormand", lenStandalone),
        `${sc.label}: lenormand standalone vs cross mismatch`
      );

      // Batch 3: Vedic Prashna KP #42 parity
      const kpInputs = { ...calcInputs, vedicPrashna: { mode: "kp249" as const, kpNumber: "42" } };
      const batchKp = await executeCrossSystemOffline({
        selectedIds: ["vedic-prashna", "liuyao-divination"],
        question,
        profileA: FIXED_ANON_PROFILE,
        partnerProfile: null,
        calcInputs: kpInputs,
        crossMode: "independent_then_compare",
        manualOverrideMode: true,
        smartPlan: null,
        seedOverride: seed,
      });
      const kpStandalone = castVedicPrashnaOffline({
        mode: "kp249",
        kp_number: 42,
        question,
        city: castParams.city,
        latitude: castParams.latitude,
        longitude: castParams.longitude,
        timestamp: castParams.timestamp,
        cast_timezone: castParams.cast_timezone,
        dst_preference: castParams.dst_preference,
      }).contextJson;
      assert.equal(
        batchKp.evidenceCards.find((c) => c.system_id === "vedic-prashna")?.summary_zh,
        formatChartDataChinese("vedic-prashna", kpStandalone),
        `${sc.label}: vedic-prashna KP42 standalone vs cross mismatch`
      );
    }

    // Also verify earlier vs later DST overlap produces genuinely different Vedic Prashna ascendants & cast UTC!
    const earlyPr = castVedicPrashnaOffline({
      mode: "classical",
      question,
      city: "纽约",
      latitude: 40.7128,
      longitude: -74.006,
      timestamp: "2024-11-03T01:30:00",
      cast_timezone: "America/New_York",
      dst_preference: "earlier",
    }).contextJson as any;
    const latePr = castVedicPrashnaOffline({
      mode: "classical",
      question,
      city: "纽约",
      latitude: 40.7128,
      longitude: -74.006,
      timestamp: "2024-11-03T01:30:00",
      cast_timezone: "America/New_York",
      dst_preference: "later",
    }).contextJson as any;
    assert.equal(earlyPr.cast_utc_iso, "2024-11-03T05:30:00.000Z");
    assert.equal(latePr.cast_utc_iso, "2024-11-03T06:30:00.000Z");
    assert.notEqual(
      earlyPr.chart_a.lagna_ascendant.longitude,
      latePr.chart_a.lagna_ascendant.longitude,
      "DST overlap earlier vs later must yield distinct Prashna Lagna"
    );
  } finally {
    env.reset();
  }
});

test("V5-S6-A2-REG-04: AdvancedCastOptions validator & CrossSystemValidator reject gaps, unresolved overlaps, impossible dates, invalid timezones & invalid coords, and invalidate draft fingerprint on change", () => {
  const base = createDefaultCastAdvancedState({ city: "纽约", latitude: 40.7128, longitude: -74.006 });
  assert.equal(base.useCustomDateTime, false);
  assert.equal(validateCastAdvancedState(base).ok, true);

  // 1. DST spring-forward gap rejected even with dstPreference
  const gapRes = validateCastAdvancedState({
    ...base,
    useCustomDateTime: true,
    castDate: "2024-03-10",
    castTime: "02:30",
    castTimezone: "America/New_York",
    dstPreference: "earlier",
  });
  assert.equal(gapRes.ok, false);
  assert.equal(gapRes.status, "gap");

  // 2. DST fall-back overlap rejected when dstPreference omitted, accepted when earlier/later selected
  const overlapReject = validateCastAdvancedState({
    ...base,
    useCustomDateTime: true,
    castDate: "2024-11-03",
    castTime: "01:30",
    castTimezone: "America/New_York",
    dstPreference: undefined,
  });
  assert.equal(overlapReject.ok, false);
  assert.equal(overlapReject.status, "ambiguous");
  assert.equal(overlapReject.candidates?.length, 2);

  const overlapEarly = validateCastAdvancedState({
    ...base,
    useCustomDateTime: true,
    castDate: "2024-11-03",
    castTime: "01:30",
    castTimezone: "America/New_York",
    dstPreference: "earlier",
  });
  const overlapLate = validateCastAdvancedState({
    ...base,
    useCustomDateTime: true,
    castDate: "2024-11-03",
    castTime: "01:30",
    castTimezone: "America/New_York",
    dstPreference: "later",
  });
  assert.equal(overlapEarly.ok, true);
  assert.equal(overlapLate.ok, true);
  assert.equal(overlapEarly.resolvedUtc?.utcIso, "2024-11-03T05:30:00.000Z");
  assert.equal(overlapLate.resolvedUtc?.utcIso, "2024-11-03T06:30:00.000Z");

  // 3. Impossible calendar dates, bad time, illegal timezone, invalid coords all rejected
  assert.equal(validateCastAdvancedState({ ...base, useCustomDateTime: true, castDate: "2024-02-30", castTime: "12:00" }).ok, false);
  assert.equal(validateCastAdvancedState({ ...base, useCustomDateTime: true, castDate: "2023-02-29", castTime: "12:00" }).ok, false);
  assert.equal(validateCastAdvancedState({ ...base, useCustomDateTime: true, castDate: "2024-02-04", castTime: "25:99" }).ok, false);
  assert.equal(validateCastAdvancedState({ ...base, castTimezone: "Mars/Olympus" }).ok, false);
  assert.equal(validateCastAdvancedState({ ...base, castTimezone: "" }).ok, false);
  assert.equal(validateCastAdvancedState({ ...base, latitude: "999" }).ok, false);
  assert.equal(validateCastAdvancedState({ ...base, longitude: "-200" }).ok, false);

  // 4. CrossSystemValidator rejects invalid castAdvanced & draft fingerprint mutates on castAdvanced change
  const inputsA = createInitialCrossSystemCalcInputs(2024);
  inputsA.castAdvanced = {
    ...base,
    useCustomDateTime: true,
    castDate: "2024-03-10",
    castTime: "02:30",
    castTimezone: "America/New_York",
  };
  const crossGap = validateCrossSystemInputs({
    selectedIds: ["liuyao-divination", "qimen-forecast"],
    question: "缺口拦截",
    profileA: FIXED_ANON_PROFILE,
    partnerProfile: null,
    calcInputs: inputsA,
  });
  assert.equal(crossGap.ok, false);
  assert.ok(crossGap.errors.some((e) => e.includes("缺口")));

  const inputsEarly = createInitialCrossSystemCalcInputs(2024);
  inputsEarly.castAdvanced = {
    ...base,
    useCustomDateTime: true,
    castDate: "2024-11-03",
    castTime: "01:30",
    castTimezone: "America/New_York",
    dstPreference: "earlier",
  };
  const inputsLate = {
    ...inputsEarly,
    castAdvanced: { ...inputsEarly.castAdvanced, dstPreference: "later" as const },
  };
  const fpEarly = buildCrossSystemDraftFingerprint({
    question: "重叠指纹",
    selectedIds: ["liuyao-divination", "qimen-forecast"],
    crossMode: "independent_then_compare",
    manualOverrideMode: true,
    profileA: FIXED_ANON_PROFILE,
    partnerProfile: null,
    calcInputs: inputsEarly,
  });
  const fpLate = buildCrossSystemDraftFingerprint({
    question: "重叠指纹",
    selectedIds: ["liuyao-divination", "qimen-forecast"],
    crossMode: "independent_then_compare",
    manualOverrideMode: true,
    profileA: FIXED_ANON_PROFILE,
    partnerProfile: null,
    calcInputs: inputsLate,
  });
  assert.notEqual(fpEarly, fpLate, "Changing DST overlap disambiguation must invalidate cross-system locked draft");
});

test("V5-S6-A2-REG-05: 174 deterministic matrix stays 100% byte-for-byte invariant across Asia/Shanghai, America/New_York, and UTC host timezones", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    const saved = JSON.parse(
      fs.readFileSync(path.join(ROOT, "tests/baseline/v5_174_prompt_baseline.json"), "utf8")
    ) as { matrix_sha256: string };

    for (const tz of ["Asia/Shanghai", "America/New_York", "UTC"] as const) {
      await withDeviceTzAsync(tz, async () => {
        const records = await runDeterministic174Matrix();
        assert.equal(records.length, 174);
        assert.equal(
          sha256Text(stableStringify(records)),
          saved.matrix_sha256,
          `174-matrix SHA-256 drifted under host TZ=${tz}`
        );
      });
    }
  } finally {
    env.reset();
  }
});
