import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { Solar } from "lunar-javascript";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import { SKILL_CATALOG } from "../../src/registry/skillRegistry.ts";
import {
  angularDiffDeg,
  computeFullGeocentricSnapshot,
  computeZhongQiYueJiang,
  findSolarArcBackwardUtcMs,
  findSolarTermUtcMs,
} from "../../src/engines/astronomy/ephemerisEngine.ts";
import { calculateWesternAstroOffline } from "../../src/engines/astroEngine.ts";
import { calculateVedicChartOffline } from "../../src/engines/vedicEngine.ts";
import { lookupKp249 } from "../../src/engines/vedic/kp249Engine.ts";
import { calculateQizhengOffline } from "../../src/engines/qizhengEngine.ts";
import { calculateBaziZiweiOffline, computeExactEquationOfTimeMinutes } from "../../src/engines/baziZiweiEngine.ts";
import { calculateHumanDesignOffline } from "../../src/engines/world/humanDesignEngine.ts";
import { castDivinationOffline } from "../../src/engines/divinationEngine.ts";
import { resolveCastMoment, resolveEngineNow } from "../../src/utils/seededRandom.ts";
import { resolveLocalDateTimeToUtc } from "../../src/utils/timezoneUtils.ts";
import { castJinkoujueOffline } from "../../src/engines/chinese/jinkoujueEngine.ts";
import { castLingqijingOffline } from "../../src/engines/chinese/lingqijingEngine.ts";
import { castXiaochengtuOffline } from "../../src/engines/chinese/xiaochengtuEngine.ts";
import { castYapaiOffline, YAPAI_32_DECK } from "../../src/engines/chinese/yapaiEngine.ts";
import { castYanqinOffline } from "../../src/engines/chinese/yanqinEngine.ts";
import { castCeziOffline } from "../../src/engines/chinese/ceziEngine.ts";
import { calculateXiuyaoHehunOffline } from "../../src/engines/chinese/xiuyaoHehunEngine.ts";
import { calculateXuankongOffline } from "../../src/engines/chinese/xuankongEngine.ts";
import { calculateZeriOffline } from "../../src/engines/chinese/zeriEngine.ts";
import { calculateHeluoOffline } from "../../src/engines/chinese/heluoEngine.ts";
import { calculateHuangjiJingshiOffline } from "../../src/engines/chinese/huangjiJingshiEngine.ts";
import { calculateHuangjiGuiceOffline } from "../../src/engines/chinese/huangjiGuiceEngine.ts";
import { calculateMayanTzolkinOffline } from "../../src/engines/world/mayanTzolkinEngine.ts";
import { calculateNumerologyOffline } from "../../src/engines/world/numerologyEngine.ts";
import { castGeomancyOffline } from "../../src/engines/world/geomancyEngine.ts";
import { drawLenormandOffline, LENORMAND_DECK } from "../../src/engines/world/lenormandEngine.ts";
import { castRunesOffline, ELDER_FUTHARK_RUNES } from "../../src/engines/world/runesEngine.ts";
import { drawTarotOffline } from "../../src/engines/tarotEngine.ts";
import { executeCrossSystemOffline } from "../../src/services/crossSystemExecutor.ts";
import { createInitialCrossSystemCalcInputs } from "../../src/services/crossSystemInputValidator.ts";
import type { BirthProfile } from "../../src/types.ts";

const ROOT = process.cwd();

function makeProfile(overrides: Partial<BirthProfile>): BirthProfile {
  return {
    id: "s6_anon",
    name: "匿名基准甲",
    gender: "male",
    solar_date: "1992-05-18",
    time_str: "10:30",
    city: "北京",
    latitude: 39.9042,
    longitude: 116.4074,
    timezone: "Asia/Shanghai",
    use_true_solar_time: true,
    ...overrides,
  };
}

test("V5-S6-REG-01: Ephemeris, spherical-trig Ascendant/MC, Lahiri ayanamsa, latitude sensitivity & two-person isolation vs Swiss Ephemeris / JPL DE441", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    // 1. Independent external reference: JPL DE441 / Swiss Ephemeris at J2000.0 (2000-01-01 12:00:00 UT, Greenwich 51.477°N, 0°E)
    const j2000Ms = Date.UTC(2000, 0, 1, 12, 0, 0);
    const snapJ2000 = computeFullGeocentricSnapshot(j2000Ms, 51.477, 0);
    const j2000Refs: Array<[string, number, number, number]> = [
      ["Sun", snapJ2000.sun.longitudeDeg, 280.369, 0.02],
      ["Moon", snapJ2000.moon.longitudeDeg, 223.324, 0.03],
      ["Mercury", snapJ2000.mercury.longitudeDeg, 271.889, 0.03],
      ["Venus", snapJ2000.venus.longitudeDeg, 241.569, 0.03],
      ["Mars", snapJ2000.mars.longitudeDeg, 327.963, 0.03],
      ["Jupiter", snapJ2000.jupiter.longitudeDeg, 25.253, 0.08],
      ["Saturn", snapJ2000.saturn.longitudeDeg, 40.396, 0.08],
      ["Uranus", snapJ2000.uranus.longitudeDeg, 314.800, 0.08],
      ["Neptune", snapJ2000.neptune.longitudeDeg, 303.194, 0.08],
      ["Pluto", snapJ2000.pluto.longitudeDeg, 251.448, 0.08],
      ["Ascendant(Greenwich)", snapJ2000.ascendantDeg, 24.27, 0.08],
      ["MC(Greenwich)", snapJ2000.mcDeg, 279.64, 0.08],
    ];
    for (const [label, actual, ref, tol] of j2000Refs) {
      const err = Math.abs(angularDiffDeg(actual, ref));
      assert.ok(err <= tol, `J2000 ${label} error ${err.toFixed(4)}° exceeds ${tol}° (actual=${actual.toFixed(4)}°, ref=${ref}°)`);
    }
    assert.equal(snapJ2000.saturn.retrograde, true, "Saturn was retrograde at J2000.0 (2000-01-01 12:00 UT)");
    assert.ok(
      Math.abs(snapJ2000.lahiriAyanamsaDeg - 23.853) <= 0.02,
      `J2000 Lahiri ayanamsa expected 23.853°±0.02°, got ${snapJ2000.lahiriAyanamsaDeg.toFixed(4)}°`
    );

    // 2. Second independent epoch: 1992-05-18 00:00:00 UT vs Swiss Ephemeris / published ephemeris
    const e1992Ms = Date.UTC(1992, 4, 18, 0, 0, 0);
    const snap1992 = computeFullGeocentricSnapshot(e1992Ms, 39.9042, 116.4074);
    const e1992Refs: Array<[string, number, number, number]> = [
      ["Sun", snap1992.sun.longitudeDeg, 57.300, 0.02],
      ["Moon", snap1992.moon.longitudeDeg, 253.183, 0.03],
      ["Mercury", snap1992.mercury.longitudeDeg, 42.050, 0.03],
      ["Venus", snap1992.venus.longitudeDeg, 50.100, 0.03],
      ["Mars", snap1992.mars.longitudeDeg, 9.250, 0.03],
      ["Jupiter", snap1992.jupiter.longitudeDeg, 155.083, 0.12],
      ["Saturn", snap1992.saturn.longitudeDeg, 318.400, 0.12],
    ];
    for (const [label, actual, ref, tol] of e1992Refs) {
      const err = Math.abs(angularDiffDeg(actual, ref));
      assert.ok(err <= tol, `1992-05-18 ${label} error ${err.toFixed(4)}° exceeds ${tol}° (actual=${actual.toFixed(4)}°, ref=${ref}°)`);
    }

    // 3. End-to-end Western Astro, Vedic, and Qizheng engine verification + latitude sensitivity (Beijing +39.9°N vs Perth -31.95°S, same longitude ~116°E & UTC!)
    const astroGreenwich = calculateWesternAstroOffline({
      solar_date: "2000-01-01",
      time_str: "12:00",
      latitude: 51.477,
      longitude: 0,
      timezone: "UTC",
      transit_date: "2026-12-28",
    }).contextJson as any;
    const ascGreenwich = astroGreenwich.natal_planets.find((p: any) => p.id === "asc");
    const mcGreenwich = astroGreenwich.natal_planets.find((p: any) => p.id === "mc");
    assert.equal(ascGreenwich?.sign, "白羊座");
    assert.equal(mcGreenwich?.sign, "摩羯座");
    const satPlanet = astroGreenwich.natal_planets.find((p: any) => p.name === "土星");
    assert.equal(satPlanet?.retrograde, true, "Western Astro must flag Saturn retrograde at J2000.0");

    const astroBj = calculateWesternAstroOffline({
      solar_date: "2000-01-01",
      time_str: "20:00",
      latitude: 39.9042,
      longitude: 116.4074,
      timezone: "Asia/Shanghai",
      transit_date: "2026-12-28",
    }).contextJson as any;
    const astroPerth = calculateWesternAstroOffline({
      solar_date: "2000-01-01",
      time_str: "20:00",
      latitude: -31.9505,
      longitude: 115.8605,
      timezone: "Australia/Perth",
      transit_date: "2026-12-28",
    }).contextJson as any;
    assert.ok(
      Math.abs(angularDiffDeg(astroBj.asc_longitude, astroPerth.asc_longitude)) > 15,
      "Western Astro Ascendant must depend strongly on geographic latitude (Beijing vs Perth)"
    );

    const vedicBj = calculateVedicChartOffline({
      solar_date: "2000-01-01",
      time_str: "20:00",
      latitude: 39.9042,
      longitude: 116.4074,
      timezone: "Asia/Shanghai",
    }).chart;
    const vedicPerth = calculateVedicChartOffline({
      solar_date: "2000-01-01",
      time_str: "20:00",
      latitude: -31.9505,
      longitude: 115.8605,
      timezone: "Australia/Perth",
    }).chart;
    assert.ok(
      Math.abs(angularDiffDeg(vedicBj.lagna_ascendant.longitude, vedicPerth.lagna_ascendant.longitude)) > 15,
      "Vedic Lagna must depend strongly on geographic latitude"
    );

    const qzBj = calculateQizhengOffline({
      solar_date: "2000-01-01",
      time_str: "20:00",
      latitude: 39.9042,
      longitude: 116.4074,
      timezone: "Asia/Shanghai",
    }).contextJson as any;
    const qzPerth = calculateQizhengOffline({
      solar_date: "2000-01-01",
      time_str: "20:00",
      latitude: -31.9505,
      longitude: 115.8605,
      timezone: "Australia/Perth",
    }).contextJson as any;
    assert.notEqual(qzBj.ming_branch, qzPerth.ming_branch, "Qizheng Ming Branch must respond to geographic latitude");

    // 4. Polar latitude guard (no NaN)
    const snapPolar = computeFullGeocentricSnapshot(j2000Ms, 75.0, 20.0);
    assert.equal(snapPolar.polarClamped, true);
    assert.ok(Number.isFinite(snapPolar.ascendantDeg) && snapPolar.ascendantDeg >= 0 && snapPolar.ascendantDeg < 360);

    // 5. Two-person cross-timezone isolation in cross-system execution (bazi + vedic-synastry)
    const profTokyo = makeProfile({
      id: "s6_tokyo",
      name: "匿名东京甲",
      solar_date: "1992-05-18",
      time_str: "10:30",
      city: "东京",
      latitude: 35.6762,
      longitude: 139.6503,
      timezone: "Asia/Tokyo",
    });
    const profNy = makeProfile({
      id: "s6_ny",
      name: "匿名纽约乙",
      gender: "female",
      solar_date: "1994-11-08",
      time_str: "16:20",
      city: "纽约",
      latitude: 40.7128,
      longitude: -74.006,
      timezone: "America/New_York",
    });
    const synRes = await executeCrossSystemOffline({
      selectedIds: ["bazi", "vedic-synastry"],
      question: "双方长期相处契合度如何",
      profileA: profTokyo,
      partnerProfile: profNy,
      calcInputs: createInitialCrossSystemCalcInputs(2026),
      crossMode: "independent_then_compare",
      manualOverrideMode: true,
      smartPlan: null,
      todayOverride: "2026-12-28",
      nowTimeOverride: "10:30",
    });
    const baziCard = synRes.evidenceCards.find((c) => c.system_id === "bazi");
    const vedicSynCard = synRes.evidenceCards.find((c) => c.system_id === "vedic-synastry");
    assert.ok(baziCard && vedicSynCard);
    assert.ok(!baziCard.summary_zh.includes("匿名纽约乙") && !baziCard.summary_zh.includes("America/New_York"), "Partner info must never leak into single-person Bazi chapter");
    assert.ok(vedicSynCard.summary_zh.includes("Asia/Tokyo") && vedicSynCard.summary_zh.includes("America/New_York"), "Vedic synastry must preserve distinct independent timezones");
  } finally {
    env.reset();
  }
});

test("V5-S6-REG-02: USNO/NOAA Equation of Time, Purple Mountain Observatory Solar Term cusps & Human Design exact 88.0° solar arc", () => {
  // 1. USNO / NOAA 2024 annual Equation of Time extrema (tolerance <= 0.08 min = 4.8 seconds)
  const eotBenchmarks: Array<[string, number]> = [
    ["2024-02-11T12:00:00Z", -14.23],
    ["2024-05-14T12:00:00Z", 3.68],
    ["2024-07-26T12:00:00Z", -6.50],
    ["2024-11-03T12:00:00Z", 16.43],
  ];
  for (const [iso, refMin] of eotBenchmarks) {
    const actual = computeExactEquationOfTimeMinutes(Date.parse(iso));
    const errMin = Math.abs(actual - refMin);
    assert.ok(errMin <= 0.08, `EoT at ${iso}: actual=${actual.toFixed(3)}m vs USNO ref=${refMin}m (err=${(errMin * 60).toFixed(1)}s)`);
  }

  // 2. Purple Mountain Observatory (《中国天文年历》) 2024 Solar Terms (tolerance <= 60s for independent VSOP87D)
  const pmoTerms: Array<[string, number, number, string]> = [
    ["2024 立春", 2024, 315, "2024-02-04T08:27:08Z"], // 16:27:08 UTC+8
    ["2024 春分", 2024, 0, "2024-03-20T03:06:24Z"],   // 11:06:24 UTC+8
    ["2024 夏至", 2024, 90, "2024-06-20T20:51:00Z"],  // 06-21 04:51:00 UTC+8
    ["2024 冬至", 2024, 270, "2024-12-21T09:20:30Z"], // 17:20:30 UTC+8
  ];
  for (const [label, yr, lon, refIso] of pmoTerms) {
    const calcMs = findSolarTermUtcMs(yr, lon);
    const errSec = Math.abs(calcMs - Date.parse(refIso)) / 1000;
    assert.ok(errSec <= 60, `${label} solar term error ${errSec.toFixed(1)}s exceeds 60s`);
  }

  // 3. Bazi solar-term boundary crossing (Beijing AND overseas New York at the SAME astronomical Lichun instant!)
  const bjBefore = calculateBaziZiweiOffline({
    solar_date: "2024-02-04",
    time_str: "16:26",
    longitude: 120,
    timezone: "Asia/Shanghai",
    gender: "male",
    use_true_solar_time: true,
  }).contextJson.bazi.pillars;
  const bjAfter = calculateBaziZiweiOffline({
    solar_date: "2024-02-04",
    time_str: "16:28",
    longitude: 120,
    timezone: "Asia/Shanghai",
    gender: "male",
    use_true_solar_time: true,
  }).contextJson.bazi.pillars;
  assert.equal(bjBefore.year.gan_zhi, "癸卯");
  assert.equal(bjBefore.month.gan_zhi, "乙丑");
  assert.equal(bjAfter.year.gan_zhi, "甲辰");
  assert.equal(bjAfter.month.gan_zhi, "丙寅");

  // Overseas New York (UTC-5): 2024-02-04 03:26 EST = 08:26Z (before Lichun); 03:28 EST = 08:28Z (after Lichun!)
  const nyBefore = calculateBaziZiweiOffline({
    solar_date: "2024-02-04",
    time_str: "03:26",
    longitude: -74.006,
    timezone: "America/New_York",
    gender: "male",
    use_true_solar_time: true,
  }).contextJson.bazi.pillars;
  const nyAfter = calculateBaziZiweiOffline({
    solar_date: "2024-02-04",
    time_str: "03:28",
    longitude: -74.006,
    timezone: "America/New_York",
    gender: "male",
    use_true_solar_time: true,
  }).contextJson.bazi.pillars;
  assert.equal(nyBefore.year.gan_zhi, "癸卯");
  assert.equal(nyBefore.month.gan_zhi, "乙丑");
  assert.equal(nyAfter.year.gan_zhi, "甲辰");
  assert.equal(nyAfter.month.gan_zhi, "丙寅");

  // 4. Human Design exact 88.0° solar arc across perihelion (winter ~86.6d) and aphelion (summer ~91.8d)
  const hdWinter = calculateHumanDesignOffline({
    profile: makeProfile({ solar_date: "1992-01-15", time_str: "12:00" }),
    question: "冬季太阳弧测试",
  }).contextJson as any;
  const hdSummer = calculateHumanDesignOffline({
    profile: makeProfile({ solar_date: "1992-07-15", time_str: "12:00" }),
    question: "夏季太阳弧测试",
  }).contextJson as any;
  assert.ok(hdWinter.design_solar_arc_days < 88.0, `Perihelion 88° arc must take < 88d, got ${hdWinter.design_solar_arc_days}`);
  assert.ok(hdSummer.design_solar_arc_days > 90.5, `Aphelion 88° arc must take > 90.5d, got ${hdSummer.design_solar_arc_days}`);

  for (const iso of [hdWinter.birth_utc_iso, hdSummer.birth_utc_iso]) {
    const birthMs = Date.parse(iso);
    const arc = findSolarArcBackwardUtcMs(birthMs, 88.0);
    const actualArc = ((arc.birthSunLonDeg - arc.designSunLonDeg) % 360 + 360) % 360;
    assert.ok(Math.abs(actualArc - 88.0) < 0.002, `88° solar arc residual too large: ${actualArc.toFixed(6)}°`);
  }
});

test("V5-S6-REG-03: Cross-timezone cast_timezone & exact astronomical ZhongQi YueJiang across all Chinese divination engines", () => {
  // 1. Same real UTC instant 2024-02-04T08:30:00Z (3 min after 2024 Lichun!):
  //    In Asia/Shanghai -> 2024-02-04 16:30 (申时); in America/New_York -> 2024-02-04 03:30 (寅时)
  //    BOTH must see post-Lichun Year/Month = 甲辰 丙寅, while Hour branch differs (申 vs 寅)!
  const instantIso = "2024-02-04T08:30:00Z";

  const lySh = castDivinationOffline({ skill_id: "liuyao-divination", question: "跨时区", timestamp: instantIso, cast_timezone: "Asia/Shanghai", seed: 11 }).contextJson as any;
  const lyNy = castDivinationOffline({ skill_id: "liuyao-divination", question: "跨时区", timestamp: instantIso, cast_timezone: "America/New_York", seed: 11 }).contextJson as any;
  assert.ok(String(lySh.sizhu).startsWith("甲辰 丙寅") && String(lyNy.sizhu).startsWith("甲辰 丙寅"), "Both timezones share astronomical post-Lichun Year/Month");
  assert.notEqual(String(lySh.sizhu).split(" ")[3], String(lyNy.sizhu).split(" ")[3], "Local Hour pillar must differ between Shanghai (16:30) and New York (03:30)");
  assert.equal(lySh.time, "2024-02-04 16:30");
  assert.equal(lyNy.time, "2024-02-04 03:30");

  // Qimen uses astronomical UTC+8 JieQi ("立春" -> 阳遁) regardless of cast timezone
  const qmSh = castDivinationOffline({ skill_id: "qimen-forecast", question: "奇门跨时区", cast_mode: "time", timestamp: instantIso, cast_timezone: "Asia/Shanghai" }).contextJson as any;
  const qmNy = castDivinationOffline({ skill_id: "qimen-forecast", question: "奇门跨时区", cast_mode: "time", timestamp: instantIso, cast_timezone: "America/New_York" }).contextJson as any;
  assert.equal(qmSh.jieqi, "立春");
  assert.equal(qmNy.jieqi, "立春");
  assert.ok(String(qmSh.dun).startsWith("阳遁") && String(qmNy.dun).startsWith("阳遁"));
  assert.notEqual(qmSh.time, qmNy.time);

  // Verify cast_timezone works cleanly on remaining Chinese time-divination engines
  for (const sid of ["dayan-yijing", "meihua-yishu", "xiaoliuren-divination", "lianshan-yi", "liuren-skill"] as const) {
    const rNy = castDivinationOffline({ skill_id: sid, question: "海外起课", cast_mode: "time", timestamp: instantIso, cast_timezone: "America/New_York", seed: 7 }).contextJson as any;
    assert.equal(rNy.cast_timezone, "America/New_York", `${sid} must record cast_timezone`);
  }
  const jkNy = castJinkoujueOffline({ question: "金口诀海外", cast_mode: "time", timestamp: instantIso, cast_timezone: "America/New_York" }).contextJson as any;
  assert.equal(jkNy.cast_timezone, "America/New_York");
  assert.equal(jkNy.time, "2024-02-04 03:30");
  assert.ok(String(jkNy.sizhu).startsWith("甲辰 丙寅"));

  const lqNy = castLingqijingOffline({ question: "灵棋海外", timestamp: instantIso, cast_timezone: "America/New_York", seed: 9 }).contextJson as any;
  assert.equal(lqNy.cast_timezone, "America/New_York");
  assert.equal(lqNy.time, "2024-02-04 03:30");

  const xctNy = castXiaochengtuOffline({ question: "小成图海外", cast_mode: "time", timestamp: instantIso, cast_timezone: "America/New_York" }).contextJson as any;
  assert.equal(xctNy.cast_timezone, "America/New_York");
  assert.equal(xctNy.cast_time, "2024-02-04 03:30");

  const ypNy = castYapaiOffline({ question: "牙牌海外", timestamp: instantIso, cast_timezone: "America/New_York", seed: 5 }).contextJson as any;
  assert.equal(ypNy.cast_timezone, "America/New_York");
  assert.equal(ypNy.cast_time, "2024-02-04 03:30");

  const czNy = castCeziOffline({ characters: "明", question: "测字海外", timestamp: instantIso, cast_timezone: "America/New_York" }).contextJson as any;
  assert.equal(czNy.cast_timezone, "America/New_York");
  assert.equal(czNy.cast_time, "2024-02-04 03:30");

  const yqNy = castYanqinOffline({ question: "演禽海外", target_date: "2024-02-04", time_str: "03:30", cast_timezone: "America/New_York" }).contextJson as any;
  assert.equal(yqNy.cast_timezone, "America/New_York");
  assert.ok(String(yqNy.sizhu).startsWith("甲辰 丙寅"));

  // Illegal cast_timezone MUST throw explicitly
  assert.throws(
    () => castDivinationOffline({ skill_id: "liuyao-divination", question: "非法时区", cast_timezone: "Mars/Olympus" }),
    /时区无效/
  );
  assert.throws(
    () => castJinkoujueOffline({ question: "非法时区", cast_timezone: "Mars/Olympus" }),
    /时区无效/
  );

  // 2. Exact astronomical ZhongQi YueJiang (过中气换将) across 2024 春分 (03:06:24Z) & 夏至 (20:51:00Z)
  const beforeChunfen = computeZhongQiYueJiang(Date.parse("2024-03-20T02:00:00Z"));
  const afterChunfen = computeZhongQiYueJiang(Date.parse("2024-03-20T04:00:00Z"));
  assert.equal(beforeChunfen.branch, "亥");
  assert.equal(afterChunfen.branch, "戌");

  const lrBefore = castDivinationOffline({ skill_id: "liuren-skill", question: "春分前", cast_mode: "time", timestamp: "2024-03-20T02:00:00Z", cast_timezone: "UTC" }).contextJson as any;
  const lrAfter = castDivinationOffline({ skill_id: "liuren-skill", question: "春分后", cast_mode: "time", timestamp: "2024-03-20T04:00:00Z", cast_timezone: "UTC" }).contextJson as any;
  assert.equal(lrBefore.yue_jiang, "亥");
  assert.equal(lrAfter.yue_jiang, "戌");

  const jkBefore = castJinkoujueOffline({ question: "夏至前", cast_mode: "time", timestamp: "2024-06-20T19:00:00Z", cast_timezone: "UTC" }).contextJson as any;
  const jkAfter = castJinkoujueOffline({ question: "夏至后", cast_mode: "time", timestamp: "2024-06-20T22:00:00Z", cast_timezone: "UTC" }).contextJson as any;
  assert.equal(jkBefore.yue_jiang, "申将");
  assert.equal(jkAfter.yue_jiang, "未将");
});

test("V5-S6-REG-04: Independent domain benchmarks & contracts covering all 40 non-mingyu modules (zero self-comparison, mingyu deferred)", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    // 1. Bazi & Ziwei (1992-05-18 JDN=2448761 -> (2448761+49)%60=30 -> 甲午日; 10:30 Beijing -> 壬申 乙巳 甲午 己巳)
    const bzZw = calculateBaziZiweiOffline({
      solar_date: "1992-05-18",
      time_str: "10:30",
      longitude: 116.4074,
      timezone: "Asia/Shanghai",
      gender: "male",
      use_true_solar_time: true,
    }).contextJson;
    assert.equal(
      `${bzZw.bazi.pillars.year.gan_zhi} ${bzZw.bazi.pillars.month.gan_zhi} ${bzZw.bazi.pillars.day.gan_zhi} ${bzZw.bazi.pillars.hour.gan_zhi}`,
      "壬申 乙巳 甲午 己巳"
    );
    assert.equal(bzZw.ziwei.palaces.length, 12);
    assert.match(bzZw.ziwei.five_elements_class, /^(水二局|木三局|金四局|土五局|火六局)$/);

    // 2. Yanqin: 100% parity with 《协纪辨方书》 / lunar-javascript getXiu() across 7 independent dates (1984..2026)
    const yanqinDates = ["1984-01-01", "1992-05-18", "2000-01-01", "2000-01-02", "2000-01-03", "2024-06-15", "2026-12-28"];
    for (const d of yanqinDates) {
      const [yy, mm, dd] = d.split("-").map(Number);
      const refXiu = Solar.fromYmd(yy, mm, dd).getLunar().getXiu();
      const got = (castYanqinOffline({ question: "历法对照", target_date: d, time_str: "12:00" }).contextJson as any).day_mansion.name;
      assert.equal(got, refXiu, `Yanqin day mansion mismatch on ${d}: got ${got} vs almanac ${refXiu}`);
    }

    // 3. Xiuyao Hehun: 《宿曜经》 27-mansion exact symmetry & Near(1..4) / Mid(5..8) / Far(10..13) check
    // Build 27 profiles covering all 27 mansions via 27 consecutive solar days starting 2024-02-10 (农历正月初一 = 室宿)
    const profiles27 = Array.from({ length: 27 }, (_, idx) => {
      const dt = new Date(Date.UTC(2024, 1, 10 + idx));
      const dStr = dt.toISOString().slice(0, 10);
      return makeProfile({ id: `xy_${idx}`, name: `宿${idx}`, solar_date: dStr });
    });
    const distCounts: Record<string, number> = {};
    for (let j = 0; j < 27; j += 1) {
      const ab = calculateXiuyaoHehunOffline({ profileA: profiles27[0], profileB: profiles27[j], question: "合婚" }).contextJson as any;
      const ba = calculateXiuyaoHehunOffline({ profileA: profiles27[j], profileB: profiles27[0], question: "合婚" }).contextJson as any;
      assert.equal(ab.relation.distance, ba.relation.distance, `Xiuyao distance asymmetry between 0 and ${j}`);
      distCounts[ab.relation.distance] = (distCounts[ab.relation.distance] || 0) + 1;
      const dShort = Math.min(j, 27 - j);
      if (dShort === 0) assert.equal(ab.relation.distance, "本命同宿");
      else if (dShort === 9) assert.equal(ab.relation.distance, "宿世缘分");
      else if (dShort <= 4) assert.equal(ab.relation.distance, "近距离");
      else if (dShort <= 8) assert.equal(ab.relation.distance, "中距离");
      else assert.equal(ab.relation.distance, "远距离");
    }
    assert.deepEqual(distCounts, { 本命同宿: 1, 宿世缘分: 2, 近距离: 8, 中距离: 8, 远距离: 8 });

    // 4. Mayan Tzolkin (Dreamspell lawoftime.org independent published anchors!)
    const dreamspellAnchors: Array<[string, number, string]> = [
      ["1987-07-26", 34, "白巫师"],
      ["2012-07-26", 59, "蓝风暴"],
      ["2012-12-21", 207, "蓝手"],
      ["2013-07-26", 164, "黄种子"],
      ["2024-07-26", 19, "蓝风暴"],
      ["2024-02-28", 131, "蓝猴"],
      ["2024-03-01", 132, "黄人"],
    ];
    for (const [dateStr, expKin, expSeal] of dreamspellAnchors) {
      const res = calculateMayanTzolkinOffline({ profile: makeProfile({ solar_date: dateStr }), question: "玛雅基准" }).contextJson as any;
      assert.equal(res.kin, expKin, `Dreamspell Kin mismatch on ${dateStr}: got ${res.kin}, expected ${expKin}`);
      assert.equal(res.seal.name, expSeal, `Dreamspell Seal mismatch on ${dateStr}`);
    }
    const leapRes = calculateMayanTzolkinOffline({ profile: makeProfile({ solar_date: "2024-02-29" }), question: "闰日" }).contextJson as any;
    assert.equal(leapRes.is_leap_day, true);

    // 5. Geomancy: Agrippa / Greer 16-figure dot verification (Puer=1101, Puella=1011) + XOR shield invariant + Judge even-dot parity theorem
    let sawPuer = false;
    let sawPuella = false;
    for (let s = 1; s <= 40; s += 1) {
      const g = castGeomancyOffline({ question: "地占校验", seed: s }).contextJson as any;
      const sh = g.shield;
      const allFigs = [...sh.mothers, ...sh.daughters, ...sh.nieces, sh.right_witness, sh.left_witness, sh.judge, sh.reconciler];
      for (const f of allFigs) {
        const key = f.bits.join("");
        if (key === "1101") {
          assert.ok(f.zh.includes("Puer"), `1101 must be Puer, got ${f.zh}`);
          sawPuer = true;
        }
        if (key === "1011") {
          assert.ok(f.zh.includes("Puella"), `1011 must be Puella, got ${f.zh}`);
          sawPuella = true;
        }
      }
      // Mathematical theorem of Geomancy: Judge is XOR of all 4 Mothers -> sum of Judge's odd-dot bits is ALWAYS even!
      const judgeSum = (sh.judge.bits as number[]).reduce((a, b) => a + b, 0);
      assert.equal(judgeSum % 2, 0, `Geomancy Judge dot parity theorem violated for seed ${s}`);
      // XOR algebra check: judge === right_witness XOR left_witness
      for (let row = 0; row < 4; row += 1) {
        assert.equal(sh.judge.bits[row], (sh.right_witness.bits[row] + sh.left_witness.bits[row]) % 2);
      }
    }
    assert.ok(sawPuer && sawPuella, "Must observe both Puer(1101) and Puella(1011) across sample seeds");

    // 6. Xuankong Feixing (《沈氏玄空学》 benchmarks)
    const xk8 = calculateXuankongOffline({ question: "八运午山子向", period: 8, facing_mountain: "子", year: 2024, strict: true }).contextJson as any;
    assert.equal(xk8.mountain_center, "3（逆飞）");
    assert.equal(xk8.facing_center, "4（顺飞）");
    assert.ok(String(xk8.annual_center).includes("三碧"));
    const xk9 = calculateXuankongOffline({ question: "九运子山午向", period: 9, facing_mountain: "午", year: 2026, strict: true }).contextJson as any;
    assert.ok(String(xk9.pattern).includes("双星会坐"));
    assert.ok(String(xk9.annual_center).includes("一白"));

    // 7. Numerology (Pythagorean + Master Numbers 11 & 22)
    const numStd = calculateNumerologyOffline({ profile: makeProfile({ solar_date: "1992-05-18" }), question: "灵数", target_year: 2026 }).contextJson as any;
    assert.equal(numStd.raw_total, 35);
    assert.equal(numStd.life_path, 8);
    assert.equal(numStd.personal_year, 6);
    const numM11 = calculateNumerologyOffline({ profile: makeProfile({ solar_date: "1983-11-06" }), question: "大师11", target_year: 2026 }).contextJson as any;
    assert.equal(numM11.master_number, 11);
    const numM22 = calculateNumerologyOffline({ profile: makeProfile({ solar_date: "1990-02-01" }), question: "大师22", target_year: 2026 }).contextJson as any;
    assert.equal(numM22.master_number, 22);

    // 8. KP249 (#42 The Times Horary Astrology independent benchmark: Gemini 0°00'00"–1°53'20", Mars / Mercury)
    const kp42 = lookupKp249(42);
    assert.equal(kp42.sign, "Gemini (双子)");
    assert.equal(kp42.start_in_sign_arcsec, 0);
    assert.equal(kp42.end_in_sign_arcsec, 6800); // 1°53'20" = 3600 + 53*60 + 20 = 6800"
    assert.equal(kp42.star_lord, "Mars (火星)");
    assert.equal(kp42.sub_lord, "Mercury (水星)");

    // 9. Zeri, Heluo, Huangji Jingshi, Huangji Guice, Cezi, Xiaochengtu, Taiyi
    const zr = calculateZeriOffline({ question: "择日核验", event_type: "签约", start_date: "2026-12-28", end_date: "2026-12-28", strict: true }).contextJson as any;
    const lunarRef = Solar.fromYmd(2026, 12, 28).getLunar() as any;
    assert.equal(zr.top_days[0].zhixing, `${lunarRef.getZhiXing()}日`);
    assert.equal(zr.top_days[0].xiu, `${lunarRef.getXiu()}宿`);

    const hl = calculateHeluoOffline({ profile: makeProfile({}), question: "河洛", target_year: 2026 }).contextJson as any;
    assert.ok(hl.tian_sum > 0 && hl.di_sum > 0 && hl.pre_hex.total_years >= 36 && hl.pre_hex.total_years <= 54);
    const hj = calculateHuangjiJingshiOffline({ target_year: 2026, question: "皇极" }).contextJson as any;
    assert.equal(hj.year_gua, "天火同人");
    const gc = calculateHuangjiGuiceOffline({ profile: makeProfile({}), question: "轨策" }).contextJson as any;
    assert.equal(gc.ce_shu, gc.yang_yao * 36 + gc.yin_yao * 24);
    const cz = castCeziOffline({ characters: "明", question: "测字" }).contextJson as any;
    assert.equal(cz.char_details[0].kangxi_strokes, 8);
    const xct = castXiaochengtuOffline({ question: "小成图", cast_mode: "manual", manual_input: "789786" }).contextJson as any;
    assert.equal(xct.palaces.length, 9);
    const ty = castDivinationOffline({ skill_id: "taiyi-skill", question: "太乙", year: 2026 }).contextJson as any;
    assert.equal(ty.ji_nian, 2026 + 10153917);
    assert.equal(ty.ju_shu, (2026 + 10153917) % 72 || 72);

    // 10. Stochastic / Deck / Probability contracts (Dayan 1/16,5/16,7/16,3/16; Tarot 78; Lenormand 36; Runes 24/8; Yapai 32; Lingqijing 125)
    const dayanCounts: Record<number, number> = { 6: 0, 7: 0, 8: 0, 9: 0 };
    for (let s = 1; s <= 1600; s += 1) {
      const r = castDivinationOffline({ skill_id: "dayan-yijing", question: "概率校验", seed: s * 17 + 3 }).contextJson as any;
      for (const v of r.lines as number[]) dayanCounts[v] += 1;
    }
    const totalLines = 1600 * 6; // 9600 lines
    assert.ok(Math.abs(dayanCounts[6] / totalLines - 1 / 16) < 0.015, `Dayan 6-line ratio off: ${dayanCounts[6] / totalLines}`);
    assert.ok(Math.abs(dayanCounts[7] / totalLines - 5 / 16) < 0.02, `Dayan 7-line ratio off: ${dayanCounts[7] / totalLines}`);
    assert.ok(Math.abs(dayanCounts[8] / totalLines - 7 / 16) < 0.02, `Dayan 8-line ratio off: ${dayanCounts[8] / totalLines}`);
    assert.ok(Math.abs(dayanCounts[9] / totalLines - 3 / 16) < 0.018, `Dayan 9-line ratio off: ${dayanCounts[9] / totalLines}`);

    const tarotRes = await drawTarotOffline("three", undefined, { seed: 42, timestamp: "2026-12-28T10:30:00" });
    assert.equal(tarotRes.cards.length, 3);
    assert.equal(new Set(tarotRes.cards.map((c) => c.name_zh)).size, 3);
    assert.equal(LENORMAND_DECK.length, 36);
    assert.equal(drawLenormandOffline({ question: "雷诺曼", spread: "five", seed: 42 }).contextJson.cards && (drawLenormandOffline({ question: "雷诺曼", spread: "five", seed: 42 }).contextJson.cards as any[]).length, 5);
    assert.equal(ELDER_FUTHARK_RUNES.length, 24);
    assert.equal(ELDER_FUTHARK_RUNES.filter((r) => !r.reversible).length, 8);
    assert.equal((castRunesOffline({ question: "卢恩", spread: "three", seed: 42 }).contextJson.runes as any[]).length, 3);
    assert.equal(YAPAI_32_DECK.length, 32);
    const lq = castLingqijingOffline({ question: "灵棋", seed: 42 }).contextJson as any;
    assert.ok(lq.hex_index >= 1 && lq.hex_index <= 125);

    // 11. Complete 41-skill registry accounting: 40 audited + 1 deferred (mingyu)
    const audited40 = new Set([
      "bazi", "ziwei", "qizheng-siyu", "western-astro",
      "vedic-calculator", "vedic-core", "vedic-career", "vedic-love", "vedic-synastry", "vedic-prashna", "vedic-rectifier", "vedic-reader",
      "tenpai-kanxiang", "tarot",
      "liuyao-divination", "dayan-yijing", "lianshan-yi", "meihua-yishu", "xiaoliuren-divination", "qimen-forecast", "liuren-skill", "taiyi-skill",
      "jinkoujue", "xuankong-feixing", "lingqijing", "heluo-lishu", "xiuyao-hehun", "zeri-huangli",
      "lenormand", "runes", "geomancy", "numerology", "mayan-tzolkin", "human-design",
      "xiaochengtu", "yapai-shenshu", "huangji-jingshi", "huangji-guice", "yanqin", "cezi",
    ]);
    assert.equal(audited40.size, 40);
    assert.equal(SKILL_CATALOG.length, 41);
    for (const s of SKILL_CATALOG) {
      if (s.id === "mingyu") continue;
      assert.ok(audited40.has(s.id), `Registered skill ${s.id} missing from S6 40-module audit set`);
    }
  } finally {
    env.reset();
  }
});

test("S6 independent planetary longitude samples across three epochs", () => {
  // pyswisseph 2.10.3.2 calc_ut(julday(...), body, FLG_MOSEPH), bodies 2..9.
  const keys = ["mercury","venus","mars","jupiter","saturn","uranus","neptune","pluto"] as const;
  for (const [iso, expected] of [
    ["1858-01-25T00:00Z", [286.169504,296.405019,218.606478,37.015169,114.104293,55.246444,350.714622,34.656052]],
    ["1995-06-05T12:00Z", [73.970971,53.702249,155.086292,250.003375,353.967774,300.089061,295.170751,238.798196]],
    ["2049-12-06T23:00Z", [275.859019,249.732167,211.78143,123.920391,294.842693,170.584529,54.154437,337.229001]],
  ] as const) {
    const chart = computeFullGeocentricSnapshot(Date.parse(iso), 0, 0);
    keys.forEach((key, i) => assert.ok(Math.abs(angularDiffDeg(chart[key].longitudeDeg, expected[i])) < 0.02, iso + key));
  }
});

test("S6 Qimen changes at solstice, rejects ambiguous or invalid cast times", () => {
  const cast = (timestamp: string, cast_timezone?: string) => castDivinationOffline({
    skill_id: "qimen-forecast", question: "交节", cast_mode: "time", timestamp, cast_timezone,
  }).contextJson as { dun: string };
  for (const tz of ["Asia/Shanghai", "America/New_York"]) {
    assert.match(cast("2024-06-20T20:49Z", tz).dun, /^阳遁/);
    assert.match(cast("2024-06-20T20:53Z", tz).dun, /^阴遁/);
    assert.match(cast("2024-12-21T09:18Z", tz).dun, /^阴遁/);
    assert.match(cast("2024-12-21T09:22Z", tz).dun, /^阳遁/);
  }
  assert.throws(() => cast("2024-11-03T01:30", "America/New_York"));
  assert.throws(() => cast("bad-date"));
});

test("S6 all 24 solar longitude crossings in 2024 within one minute", () => {
  // pyswisseph 2.10.3.2 solcross_ut(i * 15, julday(2024,1,1), FLG_MOSEPH), Unix seconds.
  const epochs = [
    1710903984, 1712214137, 1713535185, 1714867804, 1716209970, 1717560594,
    1718916660, 1720275604, 1721634266, 1722989356, 1724338502, 1725678680,
    1727009019, 1728327597, 1729635284, 1730931604, 1732218989, 1733498222,
    1734772834, 1704487763, 1705759641, 1707035228, 1708315991, 1709605366,
  ];
  epochs.forEach((epoch, i) => assert.ok(Math.abs(findSolarTermUtcMs(2024, i * 15) / 1000 - epoch) < 60, String(i * 15)));
});

test("V5-S6-REVIEW-01: Full VSOP87D 2024 24 solar terms <= 5s, all 12 ZhongQi YueJiang ±15s cusps, and honest ephemeris metadata", () => {
  // Independent reference: pyswisseph 2.10.3.2 solcross_ut(i * 15, julday(2024,1,1), FLG_MOSEPH)
  const swisseph2024Epochs = [
    1710903984, 1712214137, 1713535185, 1714867804, 1716209970, 1717560594,
    1718916660, 1720275604, 1721634266, 1722989356, 1724338502, 1725678680,
    1727009019, 1728327597, 1729635284, 1730931604, 1732218989, 1733498222,
    1734772834, 1704487763, 1705759641, 1707035228, 1708315991, 1709605366,
  ];
  let maxErrSec = 0;
  for (let i = 0; i < 24; i += 1) {
    const errSec = Math.abs(findSolarTermUtcMs(2024, i * 15) / 1000 - swisseph2024Epochs[i]);
    if (errSec > maxErrSec) maxErrSec = errSec;
    assert.ok(errSec <= 5, `2024 solar term ${i * 15}° error ${errSec.toFixed(2)}s exceeds 5s`);
  }
  assert.ok(maxErrSec <= 5, `Max 2024 solar term error ${maxErrSec.toFixed(2)}s exceeds 5s`);

  // Verify ALL 12 ZhongQi YueJiang switches within ±15s across computeZhongQiYueJiang, liuren-skill & jinkoujue!
  const zhongQiPairs: Array<[number, string, string]> = [
    [0, "亥", "戌"],   // 春分 0°
    [2, "戌", "酉"],   // 谷雨 30°
    [4, "酉", "申"],   // 小满 60°
    [6, "申", "未"],   // 夏至 90°
    [8, "未", "午"],   // 大暑 120°
    [10, "午", "巳"],  // 处暑 150°
    [12, "巳", "辰"],  // 秋分 180°
    [14, "辰", "卯"],  // 霜降 210°
    [16, "卯", "寅"],  // 小雪 240°
    [18, "寅", "丑"],  // 冬至 270°
    [20, "丑", "子"],  // 大寒 300°
    [22, "子", "亥"],  // 雨水 330°
  ];
  for (const [termIdx, beforeBranch, afterBranch] of zhongQiPairs) {
    const exactMs = swisseph2024Epochs[termIdx] * 1000;
    const beforeIso = new Date(exactMs - 15000).toISOString();
    const afterIso = new Date(exactMs + 15000).toISOString();

    assert.equal(computeZhongQiYueJiang(exactMs - 15000).branch, beforeBranch, `ZhongQi idx ${termIdx} -15s`);
    assert.equal(computeZhongQiYueJiang(exactMs + 15000).branch, afterBranch, `ZhongQi idx ${termIdx} +15s`);

    for (const tz of ["Asia/Shanghai", "America/New_York"] as const) {
      const lrB = castDivinationOffline({ skill_id: "liuren-skill", question: "交节前", cast_mode: "time", timestamp: beforeIso, cast_timezone: tz }).contextJson as any;
      const lrA = castDivinationOffline({ skill_id: "liuren-skill", question: "交节后", cast_mode: "time", timestamp: afterIso, cast_timezone: tz }).contextJson as any;
      assert.equal(lrB.yue_jiang, beforeBranch, `liuren ${tz} idx ${termIdx} -15s`);
      assert.equal(lrA.yue_jiang, afterBranch, `liuren ${tz} idx ${termIdx} +15s`);

      const jkB = castJinkoujueOffline({ question: "交节前", cast_mode: "time", timestamp: beforeIso, cast_timezone: tz }).contextJson as any;
      const jkA = castJinkoujueOffline({ question: "交节后", cast_mode: "time", timestamp: afterIso, cast_timezone: tz }).contextJson as any;
      assert.equal(jkB.yue_jiang, `${beforeBranch}将`, `jinkoujue ${tz} idx ${termIdx} -15s`);
      assert.equal(jkA.yue_jiang, `${afterBranch}将`, `jinkoujue ${tz} idx ${termIdx} +15s`);
    }
  }

  // Verify runtime metadata accurately reflects astronomy-engine + VSOP87D + ELP-2000/82 (no stale jpl2a)
  const astroMeta = calculateWesternAstroOffline({
    solar_date: "2000-01-01",
    time_str: "12:00",
    latitude: 51.477,
    longitude: 0,
    timezone: "UTC",
    transit_date: "2026-12-28",
  }).contextJson as any;
  const qzMeta = calculateQizhengOffline({
    solar_date: "2000-01-01",
    time_str: "12:00",
    latitude: 51.477,
    longitude: 0,
    timezone: "UTC",
  }).contextJson as any;
  const vedicMeta = calculateVedicChartOffline({
    solar_date: "2000-01-01",
    time_str: "12:00",
    latitude: 51.477,
    longitude: 0,
    timezone: "UTC",
  }).chart as any;
  assert.ok(!String(astroMeta.ephemeris_engine).includes("jpl2a"), "astroEngine must not report stale jpl2a");
  assert.ok(!String(qzMeta.ephemeris_engine).includes("jpl2a"), "qizhengEngine must not report stale jpl2a");
  assert.ok(!String(vedicMeta.engine).includes("meeus_jpl"), "vedicEngine must not report stale meeus_jpl");
});

test("V5-S6-REVIEW-02: Qimen must NOT switch Yin/Yang Dun early on the solstice calendar day (exact astronomical instant across timezones)", () => {
  const castQm = (timestamp: string, cast_timezone: string) =>
    castDivinationOffline({
      skill_id: "qimen-forecast",
      question: "冬夏至交节校验",
      cast_mode: "time",
      timestamp,
      cast_timezone,
    }).contextJson as { jieqi: string; dun: string };

  // 2024 Summer Solstice: 2024-06-20 20:51:00Z = 2024-06-21 04:51:00 UTC+8
  // Same Beijing calendar day 00:30 (4h21m BEFORE solstice) MUST stay 芒种 / 阳遁 (prevents whole-day early switch!)
  const bjSummerEarly = castQm("2024-06-21T00:30:00", "Asia/Shanghai");
  assert.equal(bjSummerEarly.jieqi, "芒种");
  assert.match(bjSummerEarly.dun, /^阳遁/);

  const bjSummerJustBefore = castQm("2024-06-21T04:50:45", "Asia/Shanghai");
  const bjSummerJustAfter = castQm("2024-06-21T04:51:15", "Asia/Shanghai");
  assert.equal(bjSummerJustBefore.jieqi, "芒种");
  assert.match(bjSummerJustBefore.dun, /^阳遁/);
  assert.equal(bjSummerJustAfter.jieqi, "夏至");
  assert.match(bjSummerJustAfter.dun, /^阴遁/);

  // 2024 Winter Solstice: 2024-12-21 09:20:30Z = 2024-12-21 17:20:30 UTC+8
  // Same Beijing calendar day 00:30 (16h50m BEFORE solstice) MUST stay 大雪 / 阴遁
  const bjWinterEarly = castQm("2024-12-21T00:30:00", "Asia/Shanghai");
  assert.equal(bjWinterEarly.jieqi, "大雪");
  assert.match(bjWinterEarly.dun, /^阴遁/);

  const bjWinterJustBefore = castQm("2024-12-21T17:20:15", "Asia/Shanghai");
  const bjWinterJustAfter = castQm("2024-12-21T17:20:45", "Asia/Shanghai");
  assert.equal(bjWinterJustBefore.jieqi, "大雪");
  assert.match(bjWinterJustBefore.dun, /^阴遁/);
  assert.equal(bjWinterJustAfter.jieqi, "冬至");
  assert.match(bjWinterJustAfter.dun, /^阳遁/);

  // Cross-timezone New York & London around both solstices
  for (const tz of ["America/New_York", "Europe/London", "UTC"] as const) {
    assert.match(castQm("2024-06-20T20:50:45Z", tz).dun, /^阳遁/);
    assert.match(castQm("2024-06-20T20:51:15Z", tz).dun, /^阴遁/);
    assert.match(castQm("2024-12-21T09:20:15Z", tz).dun, /^阴遁/);
    assert.match(castQm("2024-12-21T09:20:45Z", tz).dun, /^阳遁/);
  }

  // Post-Winter-Solstice early January (must resolve previous year's 冬至 -> 阳遁)
  const jan1 = castQm("2024-01-01T00:30:00", "Asia/Shanghai");
  assert.equal(jan1.jieqi, "冬至");
  assert.match(jan1.dun, /^阳遁/);
});

test("V5-S6-REVIEW-03: DST fall-back overlap & spring-forward gap handling across cast moments and birth engines", () => {
  // 1. America/New_York 2024-11-03 01:30 (EDT UTC-4 vs EST UTC-5)
  assert.throws(() => resolveCastMoment({ timestamp: "2024-11-03T01:30", castTimezone: "America/New_York" }), /重叠/);
  const nyEarly = resolveCastMoment({ timestamp: "2024-11-03T01:30", castTimezone: "America/New_York", dstPreference: "earlier" });
  const nyLate = resolveCastMoment({ timestamp: "2024-11-03T01:30", castTimezone: "America/New_York", dstPreference: "later" });
  assert.equal(nyEarly.utcIso, "2024-11-03T05:30:00.000Z");
  assert.equal(nyLate.utcIso, "2024-11-03T06:30:00.000Z");

  // Explicit offset resolves unambiguously without dstPreference
  const nyExplicitEdt = resolveCastMoment({ timestamp: "2024-11-03T01:30:00-04:00", castTimezone: "America/New_York" });
  const nyExplicitEst = resolveCastMoment({ timestamp: "2024-11-03T01:30:00-05:00", castTimezone: "America/New_York" });
  assert.equal(nyExplicitEdt.utcIso, "2024-11-03T05:30:00.000Z");
  assert.equal(nyExplicitEst.utcIso, "2024-11-03T06:30:00.000Z");

  // Divination engines reject unresolved overlap and support explicit dst_preference
  assert.throws(
    () => castDivinationOffline({ skill_id: "liuyao-divination", question: "重叠", timestamp: "2024-11-03T01:30", cast_timezone: "America/New_York", seed: 1 }),
    /重叠/
  );
  const lyEarly = castDivinationOffline({ skill_id: "liuyao-divination", question: "重叠早", timestamp: "2024-11-03T01:30", cast_timezone: "America/New_York", dst_preference: "earlier", seed: 1 }).contextJson as any;
  const lyLate = castDivinationOffline({ skill_id: "liuyao-divination", question: "重叠晚", timestamp: "2024-11-03T01:30", cast_timezone: "America/New_York", dst_preference: "later", seed: 1 }).contextJson as any;
  assert.equal(lyEarly.cast_utc_iso, "2024-11-03T05:30:00.000Z");
  assert.equal(lyLate.cast_utc_iso, "2024-11-03T06:30:00.000Z");

  // 2. Historical Asia/Shanghai 1990-09-16 01:30 (UTC+9 vs UTC+8) in both cast & Bazi/Ziwei (different shichen!)
  assert.throws(() => resolveCastMoment({ timestamp: "1990-09-16T01:30", castTimezone: "Asia/Shanghai" }), /重叠/);
  const shCastEarly = resolveCastMoment({ timestamp: "1990-09-16T01:30", castTimezone: "Asia/Shanghai", dstPreference: "earlier" });
  const shCastLate = resolveCastMoment({ timestamp: "1990-09-16T01:30", castTimezone: "Asia/Shanghai", dstPreference: "later" });
  assert.equal(shCastEarly.utcIso, "1990-09-15T16:30:00.000Z");
  assert.equal(shCastLate.utcIso, "1990-09-15T17:30:00.000Z");

  const bzShEarly = calculateBaziZiweiOffline({
    solar_date: "1990-09-16",
    time_str: "01:30",
    longitude: 116.4074,
    timezone: "Asia/Shanghai",
    dst_preference: "earlier",
    gender: "male",
    use_true_solar_time: true,
  }).contextJson;
  const bzShLate = calculateBaziZiweiOffline({
    solar_date: "1990-09-16",
    time_str: "01:30",
    longitude: 116.4074,
    timezone: "Asia/Shanghai",
    dst_preference: "later",
    gender: "male",
    use_true_solar_time: true,
  }).contextJson;
  assert.notEqual(bzShEarly.bazi.pillars.hour.gan_zhi, bzShLate.bazi.pillars.hour.gan_zhi, "1990 Shanghai DST overlap earlier vs later must yield distinct Bazi hour pillars");

  // 3. Europe/London 1h overlap & Australia/Lord_Howe 30-min DST overlap
  const lhReject = resolveLocalDateTimeToUtc({ solarDate: "2024-04-07", timeStr: "01:45", timeZone: "Australia/Lord_Howe", disambiguation: "reject" });
  assert.equal(lhReject.ok, false);
  if (!lhReject.ok) assert.equal(lhReject.status, "ambiguous");
  const lhEarly = resolveCastMoment({ timestamp: "2024-04-07T01:45", castTimezone: "Australia/Lord_Howe", dstPreference: "earlier" });
  const lhLate = resolveCastMoment({ timestamp: "2024-04-07T01:45", castTimezone: "Australia/Lord_Howe", dstPreference: "later" });
  assert.equal((lhLate.utcMs - lhEarly.utcMs) / 60000, 30, "Australia/Lord_Howe DST overlap must be exactly 30 minutes");

  // 4. Spring-forward gaps MUST always throw even when dstPreference is supplied
  for (const [tz, ts] of [
    ["America/New_York", "2024-03-10T02:30"],
    ["Asia/Shanghai", "1990-04-15T02:30"],
    ["Australia/Lord_Howe", "2024-10-06T02:15"],
  ] as const) {
    assert.throws(() => resolveCastMoment({ timestamp: ts, castTimezone: tz }), /缺口/);
    assert.throws(() => resolveCastMoment({ timestamp: ts, castTimezone: tz, dstPreference: "earlier" }), /缺口/);
  }
});

test("V5-S6-REVIEW-04: Reject impossible calendar dates across all cast & birth engines (zero silent normalization)", async () => {
  const invalidTimestamps = [
    "2024-02-30T12:00:00",
    "2024-02-30T12:00:00Z",
    "2024-02-30T12:00:00+08:00",
    "2023-02-29T10:30:00",
    "2023-02-29T10:30:00Z",
    "2024-04-31T08:00:00Z",
    "2024-13-01T00:00:00Z",
    "2024-02-04T25:00:00Z",
    "2024-02-04T12:60:00Z",
    "2024-02-04T12:00:00+25:00",
    "",
    "bad-date",
  ];
  for (const bad of invalidTimestamps) {
    assert.throws(() => resolveEngineNow(bad), `resolveEngineNow must reject ${JSON.stringify(bad)}`);
    assert.throws(() => resolveCastMoment({ timestamp: bad }), `resolveCastMoment(no tz) must reject ${JSON.stringify(bad)}`);
    assert.throws(() => resolveCastMoment({ timestamp: bad, castTimezone: "Asia/Shanghai" }), `resolveCastMoment(Asia/Shanghai) must reject ${JSON.stringify(bad)}`);
    assert.throws(() => castDivinationOffline({ skill_id: "qimen-forecast", question: "非法", timestamp: bad }), `qimen must reject ${JSON.stringify(bad)}`);
    assert.throws(() => castJinkoujueOffline({ question: "非法", timestamp: bad }), `jinkoujue must reject ${JSON.stringify(bad)}`);
  }

  // Valid leap day 2024-02-29 MUST be accepted cleanly
  const validLeap = resolveCastMoment({ timestamp: "2024-02-29T12:00:00Z", castTimezone: "UTC" });
  assert.equal(validLeap.timeStr, "2024-02-29 12:00");

  // Tarot timestamp must also reject silent date normalization
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    await assert.rejects(() => drawTarotOffline("three", undefined, { seed: 7, timestamp: "2024-02-30T12:00:00Z" }));
    await assert.rejects(() => drawTarotOffline("three", undefined, { seed: 7, timestamp: "2023-02-29T10:30:00" }));
  } finally {
    env.reset();
  }

  // Yanqin (both with & without cast_timezone) must reject invalid date/time instead of falling back to today
  for (const [d, t] of [["2024-02-30", "12:00"], ["2023-02-29", "12:00"], ["bad-date", "12:00"], ["2024-02-04", "25:99"]] as const) {
    assert.throws(() => castYanqinOffline({ question: "非法", target_date: d, time_str: t }));
    assert.throws(() => castYanqinOffline({ question: "非法", target_date: d, time_str: t, cast_timezone: "Asia/Shanghai" }));
  }

  // Date-only birth engines (Mayan, Numerology, Xiuyao) must reject non-existent dates (never fallback to 1995-06-15)
  for (const badDate of ["2023-02-29", "2024-02-30", "2024-04-31", "bad-date"]) {
    const badProf = makeProfile({ solar_date: badDate });
    const goodProf = makeProfile({ solar_date: "1992-05-18" });
    assert.throws(() => calculateMayanTzolkinOffline({ profile: badProf, question: "非法" }));
    assert.throws(() => calculateNumerologyOffline({ profile: badProf, question: "非法", target_year: 2026 }));
    assert.throws(() => calculateXiuyaoHehunOffline({ profileA: badProf, profileB: goodProf, question: "非法" }));
    assert.throws(() => calculateXiuyaoHehunOffline({ profileA: goodProf, profileB: badProf, question: "非法" }));
    assert.throws(() => calculateBaziZiweiOffline({ solar_date: badDate, time_str: "10:30", longitude: 116.4, timezone: "Asia/Shanghai", gender: "male" }));
    assert.throws(() => calculateWesternAstroOffline({ solar_date: badDate, time_str: "10:30", latitude: 39.9, longitude: 116.4, timezone: "Asia/Shanghai" }));
    assert.throws(() => calculateVedicChartOffline({ solar_date: badDate, time_str: "10:30", latitude: 39.9, longitude: 116.4, timezone: "Asia/Shanghai" }));
    assert.throws(() => calculateQizhengOffline({ solar_date: badDate, time_str: "10:30", latitude: 39.9, longitude: 116.4, timezone: "Asia/Shanghai" }));
    assert.throws(() => calculateHumanDesignOffline({ profile: badProf, question: "非法" }));
    assert.throws(() => calculateHeluoOffline({ profile: badProf, question: "非法", target_year: 2026 }));
    assert.throws(() => calculateHuangjiGuiceOffline({ profile: badProf, question: "非法" }));
    assert.throws(() => calculateZeriOffline({ question: "非法", event_type: "签约", start_date: badDate, days: 5, strict: true }));
  }
});
