import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import { SKILL_CATALOG } from "../../src/registry/skillRegistry.ts";
import {
  formatInstantForTimeZone,
  isValidTimeZone,
  resolveLocalDateTimeToUtc,
  resolveTimezoneOffsetHours,
} from "../../src/utils/timezoneUtils.ts";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine.ts";
import { calculateVedicChartOffline } from "../../src/engines/vedicEngine.ts";
import { calculateWesternAstroOffline } from "../../src/engines/astroEngine.ts";
import { calculateQizhengOffline } from "../../src/engines/qizhengEngine.ts";
import { calculateHumanDesignOffline } from "../../src/engines/world/humanDesignEngine.ts";
import { calculateHeluoOffline } from "../../src/engines/chinese/heluoEngine.ts";
import { calculateHuangjiGuiceOffline } from "../../src/engines/chinese/huangjiGuiceEngine.ts";
import {
  buildCrossSystemDraftFingerprint,
  createInitialCrossSystemCalcInputs,
  validateCrossSystemInputs,
} from "../../src/services/crossSystemInputValidator.ts";
import { executeCrossSystemOffline } from "../../src/services/crossSystemExecutor.ts";
import { buildUnifiedPrompt } from "../../src/services/promptBuilder.ts";
import {
  runDeterministic174Matrix,
  sha256Text,
  stableStringify,
} from "../helpers/deterministicFixtures.ts";
import type { BirthProfile } from "../../src/types.ts";

const ROOT = process.cwd();

test("V5-S5.2-REG-01: Historical DST, wall-clock-to-UTC, half-hour/45-min zones, gap rejection, overlap disambiguation & illegal timezone rejection", () => {
  // 1. Required key anchors
  const nyAfterSpring = resolveLocalDateTimeToUtc({
    solarDate: "2024-03-10",
    timeStr: "04:30",
    timeZone: "America/New_York",
  });
  assert.equal(nyAfterSpring.ok, true);
  if (nyAfterSpring.ok) {
    assert.equal(nyAfterSpring.offsetMinutes, -240, "America/New_York 2024-03-10 04:30 MUST be UTC-4 (-240 min)");
    assert.equal(nyAfterSpring.offsetHours, -4);
    assert.equal(nyAfterSpring.offsetLabel, "UTC-4");
    assert.equal(nyAfterSpring.isDst, true);
    assert.equal(nyAfterSpring.utcIso, "2024-03-10T08:30:00.000Z");
  }

  const nyBeforeSpring = resolveLocalDateTimeToUtc({
    solarDate: "2024-03-10",
    timeStr: "01:30",
    timeZone: "America/New_York",
  });
  assert.equal(nyBeforeSpring.ok, true);
  if (nyBeforeSpring.ok) {
    assert.equal(nyBeforeSpring.offsetMinutes, -300, "America/New_York 2024-03-10 01:30 MUST be UTC-5 (-300 min)");
    assert.equal(nyBeforeSpring.isDst, false);
    assert.equal(nyBeforeSpring.utcIso, "2024-03-10T06:30:00.000Z");
  }

  const sh1990Dst = resolveLocalDateTimeToUtc({
    solarDate: "1990-07-01",
    timeStr: "12:00",
    timeZone: "Asia/Shanghai",
  });
  assert.equal(sh1990Dst.ok, true);
  if (sh1990Dst.ok) {
    assert.equal(sh1990Dst.offsetMinutes, 540, "Asia/Shanghai 1990-07-01 12:00 MUST be UTC+9 (China 1990 Summer Time)");
    assert.equal(sh1990Dst.offsetHours, 9);
    assert.equal(sh1990Dst.offsetLabel, "UTC+9");
    assert.equal(sh1990Dst.isDst, true);
    assert.equal(sh1990Dst.utcIso, "1990-07-01T03:00:00.000Z");
  }

  const sh1992Std = resolveLocalDateTimeToUtc({
    solarDate: "1992-05-18",
    timeStr: "10:30",
    timeZone: "Asia/Shanghai",
  });
  assert.equal(sh1992Std.ok, true);
  if (sh1992Std.ok) {
    assert.equal(sh1992Std.offsetMinutes, 480);
    assert.equal(sh1992Std.isDst, false);
    assert.equal(sh1992Std.utcIso, "1992-05-18T02:30:00.000Z");
  }

  // Historical Asia zones (must not hardcode modern offsets)
  const sg1980 = resolveLocalDateTimeToUtc({
    solarDate: "1980-06-01",
    timeStr: "12:00",
    timeZone: "Asia/Singapore",
  });
  assert.equal(sg1980.ok, true);
  if (sg1980.ok) {
    assert.equal(sg1980.offsetMinutes, 450, "Asia/Singapore 1980-06-01 was historically UTC+7:30");
  }

  const tokyo1950 = resolveLocalDateTimeToUtc({
    solarDate: "1950-07-01",
    timeStr: "12:00",
    timeZone: "Asia/Tokyo",
  });
  assert.equal(tokyo1950.ok, true);
  if (tokyo1950.ok) {
    assert.equal(tokyo1950.offsetMinutes, 600, "Asia/Tokyo 1950-07-01 observed historical Japan DST (UTC+10)");
    assert.equal(tokyo1950.isDst, true);
  }

  // 2. Half-hour & 45-minute & extreme offset timezones
  const specialAnchors: Array<{ tz: string; date: string; time: string; expMin: number; expUtc: string }> = [
    { tz: "Asia/Kolkata", date: "2024-06-01", time: "12:00", expMin: 330, expUtc: "2024-06-01T06:30:00.000Z" },
    { tz: "Asia/Kathmandu", date: "2024-06-01", time: "12:00", expMin: 345, expUtc: "2024-06-01T06:15:00.000Z" },
    { tz: "Australia/Eucla", date: "2024-06-01", time: "12:00", expMin: 525, expUtc: "2024-06-01T03:15:00.000Z" },
    { tz: "Pacific/Chatham", date: "2024-01-15", time: "12:00", expMin: 825, expUtc: "2024-01-14T22:15:00.000Z" },
    { tz: "Pacific/Chatham", date: "2024-07-15", time: "12:00", expMin: 765, expUtc: "2024-07-14T23:15:00.000Z" },
    { tz: "America/St_Johns", date: "2024-01-15", time: "12:00", expMin: -210, expUtc: "2024-01-15T15:30:00.000Z" },
    { tz: "America/St_Johns", date: "2024-07-15", time: "12:00", expMin: -150, expUtc: "2024-07-15T14:30:00.000Z" },
    { tz: "Australia/Adelaide", date: "2024-01-15", time: "12:00", expMin: 630, expUtc: "2024-01-15T01:30:00.000Z" },
    { tz: "Australia/Adelaide", date: "2024-07-15", time: "12:00", expMin: 570, expUtc: "2024-07-15T02:30:00.000Z" },
    { tz: "Pacific/Kiritimati", date: "2024-06-01", time: "12:00", expMin: 840, expUtc: "2024-05-31T22:00:00.000Z" },
    { tz: "Pacific/Pago_Pago", date: "2024-06-01", time: "12:00", expMin: -660, expUtc: "2024-06-01T23:00:00.000Z" },
  ];
  for (const a of specialAnchors) {
    const r = resolveLocalDateTimeToUtc({ solarDate: a.date, timeStr: a.time, timeZone: a.tz });
    assert.equal(r.ok, true, `${a.tz} ${a.date} ${a.time} should resolve`);
    if (r.ok) {
      assert.equal(r.offsetMinutes, a.expMin, `${a.tz} offsetMinutes mismatch`);
      assert.equal(r.utcIso, a.expUtc, `${a.tz} utcIso mismatch`);
    }
  }

  // 3. DST spring-forward gaps MUST be explicitly rejected
  const gapCases = [
    { tz: "America/New_York", date: "2024-03-10", time: "02:30" },
    { tz: "Asia/Shanghai", date: "1990-04-15", time: "02:30" },
    { tz: "Europe/London", date: "2024-03-31", time: "01:30" },
  ];
  for (const g of gapCases) {
    const r = resolveLocalDateTimeToUtc({ solarDate: g.date, timeStr: g.time, timeZone: g.tz });
    assert.equal(r.ok, false, `${g.tz} ${g.date} ${g.time} must fail as DST gap`);
    if (!r.ok) {
      assert.equal(r.status, "gap");
    }
    assert.throws(
      () =>
        calculateBaziZiweiOffline({
          solar_date: g.date,
          time_str: g.time,
          longitude: 120,
          timezone: g.tz,
          gender: "male",
        }),
      /夏令时前跳缺口/
    );
  }

  // 4. DST fall-back overlaps MUST reject when unspecified and resolve distinct instants for earlier vs later
  const overlapCases = [
    {
      tz: "America/New_York",
      date: "2024-11-03",
      time: "01:30",
      expEarlierUtc: "2024-11-03T05:30:00.000Z",
      expEarlierOff: -240,
      expLaterUtc: "2024-11-03T06:30:00.000Z",
      expLaterOff: -300,
    },
    {
      tz: "Asia/Shanghai",
      date: "1990-09-16",
      time: "01:30",
      expEarlierUtc: "1990-09-15T16:30:00.000Z",
      expEarlierOff: 540,
      expLaterUtc: "1990-09-15T17:30:00.000Z",
      expLaterOff: 480,
    },
  ];
  for (const ov of overlapCases) {
    const raw = resolveLocalDateTimeToUtc({ solarDate: ov.date, timeStr: ov.time, timeZone: ov.tz });
    assert.equal(raw.ok, false, `${ov.tz} ${ov.date} ${ov.time} must require disambiguation`);
    if (!raw.ok) {
      assert.equal(raw.status, "ambiguous");
      assert.equal(raw.candidates?.length, 2);
    }

    const earlier = resolveLocalDateTimeToUtc({
      solarDate: ov.date,
      timeStr: ov.time,
      timeZone: ov.tz,
      disambiguation: "earlier",
    });
    const later = resolveLocalDateTimeToUtc({
      solarDate: ov.date,
      timeStr: ov.time,
      timeZone: ov.tz,
      disambiguation: "later",
    });
    assert.equal(earlier.ok, true);
    assert.equal(later.ok, true);
    if (earlier.ok && later.ok) {
      assert.equal(earlier.utcIso, ov.expEarlierUtc);
      assert.equal(earlier.offsetMinutes, ov.expEarlierOff);
      assert.equal(later.utcIso, ov.expLaterUtc);
      assert.equal(later.offsetMinutes, ov.expLaterOff);
      assert.equal(later.utcMs - earlier.utcMs, 3600000);
    }
  }

  // 5. Illegal / unknown timezones MUST be rejected explicitly (NEVER silently guessed as +8 or 0!)
  const badZones = ["", "   ", "Mars/Olympus", "Invalid/Zone", "Asia/Not_A_City", "UTC+99", "GMT-25:00", "12345"];
  for (const bad of badZones) {
    assert.equal(isValidTimeZone(bad), false, `Bad timezone "${bad}" must be invalid`);
    const r = resolveLocalDateTimeToUtc({ solarDate: "2024-06-01", timeStr: "12:00", timeZone: bad });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.status, "invalid_timezone");
    if (bad.trim()) {
      assert.throws(() => resolveTimezoneOffsetHours(bad, "2024-06-01", "12:00", "Asia/Shanghai"), /无效或不支持的时区/);
    }
  }

  // Verify ALL time-dependent engines reject illegal timezone explicitly
  const badProfile: BirthProfile = {
    id: "bad_tz",
    name: "非法时区测试",
    gender: "male",
    solar_date: "2024-06-01",
    time_str: "12:00",
    city: "火星",
    latitude: 0,
    longitude: 0,
    timezone: "Mars/Olympus",
    use_true_solar_time: true,
  };
  assert.throws(
    () =>
      calculateBaziZiweiOffline({
        solar_date: badProfile.solar_date,
        time_str: badProfile.time_str,
        longitude: badProfile.longitude,
        timezone: badProfile.timezone,
        gender: badProfile.gender,
      }),
    /无效或不支持的时区/
  );
  assert.throws(
    () =>
      calculateVedicChartOffline({
        solar_date: badProfile.solar_date,
        time_str: badProfile.time_str,
        latitude: badProfile.latitude,
        longitude: badProfile.longitude,
        timezone: badProfile.timezone,
      }),
    /无效或不支持的时区/
  );
  assert.throws(
    () =>
      calculateWesternAstroOffline({
        solar_date: badProfile.solar_date,
        time_str: badProfile.time_str,
        longitude: badProfile.longitude,
        timezone: badProfile.timezone,
      }),
    /无效或不支持的时区/
  );
  assert.throws(
    () =>
      calculateQizhengOffline({
        solar_date: badProfile.solar_date,
        time_str: badProfile.time_str,
        longitude: badProfile.longitude,
        timezone: badProfile.timezone,
      }),
    /无效或不支持的时区/
  );
  assert.throws(() => calculateHumanDesignOffline({ profile: badProfile, question: "测试" }), /无效或不支持的时区/);
  assert.throws(() => calculateHeluoOffline({ profile: badProfile, question: "测试" }), /无效或不支持的时区/);
  assert.throws(() => calculateHuangjiGuiceOffline({ profile: badProfile, question: "测试" }), /无效或不支持的时区/);
});

test("V5-S5.2-REG-02: Bazi & Ziwei overseas & historical TST (zero double-DST, day rollover, year boundary, astronomical JieQi, Late Zi & leap day)", () => {
  // 1. Shanghai 1990-07-01 12:00 (Historical China Summer Time UTC+9, lon 121.4737°E)
  // True UTC = 03:00Z -> LMT = 03:00 + 8h05m54s = 11:05:54, EoT ≈ -3.7m -> TST ≈ 11:02 (subtracted DST ONCE, NOT 12:02 and NOT 10:02!)
  const sh1990 = calculateBaziZiweiOffline({
    solar_date: "1990-07-01",
    time_str: "12:00",
    longitude: 121.4737,
    timezone: "Asia/Shanghai",
    gender: "male",
    use_true_solar_time: true,
  });
  const tst1990 = sh1990.contextJson.true_solar_time_info as any;
  assert.equal(tst1990.tz_offset_minutes, 540);
  assert.equal(tst1990.is_dst, true);
  assert.equal(tst1990.utc_iso, "1990-07-01T03:00:00.000Z");
  assert.equal(tst1990.true_solar_date, "1990-07-01");
  assert.ok(tst1990.true_solar_time.startsWith("11:0"), `Expected TST ~11:02 (single DST removal), got ${tst1990.true_solar_time}`);

  // 11:30 Shanghai 1990-07-01 CDT -> TST ~10:32 (巳时), whereas broken +8 gave 11:32 (午时)
  const sh1990Shift = calculateBaziZiweiOffline({
    solar_date: "1990-07-01",
    time_str: "11:30",
    longitude: 121.4737,
    timezone: "Asia/Shanghai",
    gender: "male",
    use_true_solar_time: true,
  });
  assert.equal(sh1990Shift.contextJson.bazi.pillars.hour.zhi, "巳", "1990-07-01 11:30 CDT TST ~10:32 must be 巳时");
  assert.equal((sh1990Shift.contextJson.true_solar_time_info as any).shichen_index, 5);

  // 2. New York 2024-03-10 04:30 EDT (UTC-4, lon -74.006°W)
  // UTC = 08:30Z -> LMT = 08:30 - 4h56m01s = 03:33:59, EoT ≈ -10.3m -> TST ≈ 03:23 (寅时, shichen_index = 2)
  const ny2024Dst = calculateBaziZiweiOffline({
    solar_date: "2024-03-10",
    time_str: "04:30",
    longitude: -74.006,
    timezone: "America/New_York",
    gender: "female",
    use_true_solar_time: true,
  });
  const nyTst = ny2024Dst.contextJson.true_solar_time_info as any;
  assert.equal(nyTst.tz_offset_minutes, -240);
  assert.equal(nyTst.is_dst, true);
  assert.equal(nyTst.utc_iso, "2024-03-10T08:30:00.000Z");
  assert.equal(nyTst.true_solar_date, "2024-03-10");
  assert.ok(nyTst.true_solar_time.startsWith("03:2"), `Expected NY 04:30 EDT TST ~03:23, got ${nyTst.true_solar_time}`);
  assert.equal(ny2024Dst.contextJson.bazi.pillars.hour.zhi, "寅");
  assert.equal(nyTst.shichen_index, 2);

  // 3. Backward midnight day rollover: NY 2024-03-10 00:02 EST (UTC-5) -> LMT +4.0m + EoT -10.3m = -6.3m -> 2024-03-09 23:55 (晚子时!)
  const nyRollBack = calculateBaziZiweiOffline({
    solar_date: "2024-03-10",
    time_str: "00:02",
    longitude: -74.006,
    timezone: "America/New_York",
    gender: "male",
    use_true_solar_time: true,
  });
  const rollBackInfo = nyRollBack.contextJson.true_solar_time_info as any;
  assert.equal(rollBackInfo.tz_offset_minutes, -300);
  assert.equal(rollBackInfo.true_solar_date, "2024-03-09", "TST must roll backward across midnight to 2024-03-09");
  assert.ok(rollBackInfo.true_solar_time.startsWith("23:5"));
  assert.equal(rollBackInfo.shichen_index, 12, "23:5x TST must map to Ziwei Late Zi shichen_index=12");

  // 4. Forward midnight + year boundary rollover: Tokyo 2024-12-31 23:50 JST (UTC+9, lon 139.6503°E)
  // LMT +18.6m + EoT -3.1m = +15.5m -> TST = 2025-01-01 00:05 (早子时, shichen_index = 0)
  const tokyoYearRoll = calculateBaziZiweiOffline({
    solar_date: "2024-12-31",
    time_str: "23:50",
    longitude: 139.6503,
    timezone: "Asia/Tokyo",
    gender: "female",
    use_true_solar_time: true,
  });
  const tkInfo = tokyoYearRoll.contextJson.true_solar_time_info as any;
  assert.equal(tkInfo.true_solar_date, "2025-01-01", "TST must roll forward across Dec 31 -> Jan 1 year boundary");
  assert.ok(tkInfo.true_solar_time.startsWith("00:0"));
  assert.equal(tkInfo.shichen_index, 0);
  assert.equal(tokyoYearRoll.contextJson.bazi.pillars.year.gan_zhi, "甲辰", "Jan 1 2025 is before 2025 Lichun, so Year Pillar remains 甲辰");

  // 5. Overseas Astronomical Solar Term (2024 立春 = 2024-02-04 16:26:53 UTC+8 = 08:26:53Z):
  // NY 2024-02-04 03:20 EST = 08:20Z (16:20 UTC+8, BEFORE Lichun) -> 癸卯年 乙丑月
  // NY 2024-02-04 03:30 EST = 08:30Z (16:30 UTC+8, AFTER Lichun) -> 甲辰年 丙寅月
  const nyBeforeLichun = calculateBaziZiweiOffline({
    solar_date: "2024-02-04",
    time_str: "03:20",
    longitude: -74.006,
    timezone: "America/New_York",
    gender: "male",
    use_true_solar_time: true,
  });
  const nyAfterLichun = calculateBaziZiweiOffline({
    solar_date: "2024-02-04",
    time_str: "03:30",
    longitude: -74.006,
    timezone: "America/New_York",
    gender: "male",
    use_true_solar_time: true,
  });
  assert.equal(nyBeforeLichun.contextJson.bazi.pillars.year.gan_zhi, "癸卯");
  assert.equal(nyBeforeLichun.contextJson.bazi.pillars.month.gan_zhi, "乙丑");
  assert.equal(nyAfterLichun.contextJson.bazi.pillars.year.gan_zhi, "甲辰");
  assert.equal(nyAfterLichun.contextJson.bazi.pillars.month.gan_zhi, "丙寅");

  // 6. Cross-day UTC+8 vs local TST Day Master ShiShen consistency:
  // NY 2024-02-04 12:30 EST = 17:30Z = 2024-02-05 01:30 UTC+8 (Beijing is Feb 5, NY local TST is Feb 4!)
  const nyCrossDay = calculateBaziZiweiOffline({
    solar_date: "2024-02-04",
    time_str: "12:30",
    longitude: -74.006,
    timezone: "America/New_York",
    gender: "male",
    use_true_solar_time: true,
  });
  assert.equal(nyCrossDay.contextJson.bazi.pillars.year.gan_zhi, "甲辰");
  assert.equal(nyCrossDay.contextJson.bazi.pillars.month.gan_zhi, "丙寅");
  assert.equal(nyCrossDay.contextJson.bazi.pillars.day.gan_zhi, "戊戌", "Day Pillar MUST stay local TST Feb 4 (戊戌), not Beijing Feb 5");
  assert.equal(nyCrossDay.contextJson.bazi.day_master, "戊");
  assert.equal(nyCrossDay.contextJson.bazi.pillars.year.shi_shen_gan, "七杀", "Year Gan 甲 vs Day Master 戊 MUST be 七杀");
  assert.equal(nyCrossDay.contextJson.bazi.pillars.month.shi_shen_gan, "偏印", "Month Gan 丙 vs Day Master 戊 MUST be 偏印");

  // 7. Leap day & Late Zi rule (22:59 vs 23:00 vs next-day 00:05)
  const leap2259 = calculateBaziZiweiOffline({
    solar_date: "2024-02-29",
    time_str: "22:59",
    longitude: 120,
    timezone: "Asia/Shanghai",
    gender: "female",
    use_true_solar_time: false,
  });
  const leap2300 = calculateBaziZiweiOffline({
    solar_date: "2024-02-29",
    time_str: "23:00",
    longitude: 120,
    timezone: "Asia/Shanghai",
    gender: "female",
    use_true_solar_time: false,
  });
  const mar0005 = calculateBaziZiweiOffline({
    solar_date: "2024-03-01",
    time_str: "00:05",
    longitude: 120,
    timezone: "Asia/Shanghai",
    gender: "female",
    use_true_solar_time: false,
  });
  assert.equal(leap2259.contextJson.bazi.pillars.hour.zhi, "亥");
  assert.equal(leap2300.contextJson.bazi.pillars.hour.zhi, "子");
  assert.equal((leap2300.contextJson.true_solar_time_info as any).shichen_index, 12);
  assert.equal(leap2259.contextJson.bazi.pillars.day.gan_zhi, leap2300.contextJson.bazi.pillars.day.gan_zhi, "Late Zi sect=2 keeps day pillar");
  assert.notEqual(leap2300.contextJson.bazi.pillars.day.gan_zhi, mar0005.contextJson.bazi.pillars.day.gan_zhi, "00:05 Mar 1 advances day pillar");
  assert.equal(leap2300.contextJson.bazi.pillars.hour.gan_zhi, mar0005.contextJson.bazi.pillars.hour.gan_zhi, "Late Zi hour stem matches next-day early Zi");

  // 8. Overlap disambiguation produces distinct Bazi/Vedic charts for earlier vs later
  const ovEarlier = calculateBaziZiweiOffline({
    solar_date: "2024-11-03",
    time_str: "01:30",
    longitude: -74.006,
    timezone: "America/New_York",
    dst_preference: "earlier",
    gender: "male",
    use_true_solar_time: true,
  });
  const ovLater = calculateBaziZiweiOffline({
    solar_date: "2024-11-03",
    time_str: "01:30",
    longitude: -74.006,
    timezone: "America/New_York",
    dst_preference: "later",
    gender: "male",
    use_true_solar_time: true,
  });
  assert.notEqual(
    (ovEarlier.contextJson.true_solar_time_info as any).true_solar_time,
    (ovLater.contextJson.true_solar_time_info as any).true_solar_time
  );
  assert.notEqual(
    ovEarlier.contextJson.bazi.pillars.hour.zhi,
    ovLater.contextJson.bazi.pillars.hour.zhi,
    "01:30 EDT (TST ~00:50 子时) vs 01:30 EST (TST ~01:50 丑时) must map to distinct shichen"
  );
});

test("V5-S5.2-REG-03: Divination cast instant DST-overlap safety & two-person independent cross-timezone synastry", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    // 1. Divination cast instant during NY autumn DST overlap (both 05:30Z and 06:30Z map to 01:30 local)
    const instEarlier = new Date("2024-11-03T05:30:00.000Z");
    const instLater = new Date("2024-11-03T06:30:00.000Z");
    const f1 = formatInstantForTimeZone(instEarlier, "America/New_York");
    const f2 = formatInstantForTimeZone(instLater, "America/New_York");
    assert.equal(f1.solarDate, "2024-11-03");
    assert.equal(f1.timeStr, "01:30");
    assert.equal(f1.dstPreference, "earlier");
    assert.equal(f2.solarDate, "2024-11-03");
    assert.equal(f2.timeStr, "01:30");
    assert.equal(f2.dstPreference, "later");
    // Round-trip into Vedic chart MUST NOT throw and MUST yield distinct ascendants!
    const vp1 = calculateVedicChartOffline({
      solar_date: f1.solarDate,
      time_str: f1.timeStr,
      latitude: 40.7128,
      longitude: -74.006,
      timezone: f1.timeZone,
      dst_preference: f1.dstPreference,
    });
    const vp2 = calculateVedicChartOffline({
      solar_date: f2.solarDate,
      time_str: f2.timeStr,
      latitude: 40.7128,
      longitude: -74.006,
      timezone: f2.timeZone,
      dst_preference: f2.dstPreference,
    });
    assert.notEqual(vp1.chart.lagna_ascendant.longitude, vp2.chart.lagna_ascendant.longitude);

    // 2. Two-person independent timezones: Shanghai 1990-07-01 (+9) vs NY 2024-03-10 04:30 (-4) vs Kathmandu (+5:45)
    const profileShanghai1990: BirthProfile = {
      id: "p_sh_1990",
      name: "上海九零甲",
      gender: "male",
      solar_date: "1990-07-01",
      time_str: "12:00",
      city: "上海",
      latitude: 31.2304,
      longitude: 121.4737,
      timezone: "Asia/Shanghai",
      use_true_solar_time: true,
    };
    const profileNyDst: BirthProfile = {
      id: "p_ny_2024",
      name: "纽约夏令乙",
      gender: "female",
      solar_date: "2024-03-10",
      time_str: "04:30",
      city: "纽约",
      latitude: 40.7128,
      longitude: -74.006,
      timezone: "America/New_York",
      use_true_solar_time: true,
    };
    const profileKathmandu: BirthProfile = {
      id: "p_ktm_45",
      name: "加德满都丙",
      gender: "female",
      solar_date: "1995-08-15",
      time_str: "14:30",
      city: "加德满都",
      latitude: 27.7172,
      longitude: 85.324,
      timezone: "Asia/Kathmandu",
      use_true_solar_time: true,
    };

    const execPair = await executeCrossSystemOffline({
      selectedIds: ["bazi", "vedic-synastry"],
      question: "跨时区双人长期合作与沟通磨合",
      profileA: profileShanghai1990,
      partnerProfile: profileNyDst,
      calcInputs: createInitialCrossSystemCalcInputs(2026),
      crossMode: "independent_then_compare",
      manualOverrideMode: true,
      smartPlan: null,
      todayOverride: "2026-12-28",
      nowTimeOverride: "10:30",
    });

    const baziCard = execPair.evidenceCards.find((c) => c.system_id === "bazi");
    const synCard = execPair.evidenceCards.find((c) => c.system_id === "vedic-synastry");
    assert.ok(baziCard && synCard);
    assert.ok(baziCard.summary_zh.includes("UTC+9"), "Person A Bazi must show historical Shanghai UTC+9");
    assert.ok(baziCard.summary_zh.includes("1990-07-01T03:00:00.000Z"));
    assert.ok(!baziCard.summary_zh.includes("纽约夏令乙"), "Partner B must not leak into Person A Bazi");
    assert.ok(synCard.summary_zh.includes("Asia/Shanghai") && synCard.summary_zh.includes("America/New_York"));

    // Verify partner timezone change (NY -> Kathmandu +5:45) genuinely changes chart_b & draft fingerprint
    const execPairKtm = await executeCrossSystemOffline({
      selectedIds: ["bazi", "vedic-synastry"],
      question: "跨时区双人长期合作与沟通磨合",
      profileA: profileShanghai1990,
      partnerProfile: profileKathmandu,
      calcInputs: createInitialCrossSystemCalcInputs(2026),
      crossMode: "independent_then_compare",
      manualOverrideMode: true,
      smartPlan: null,
      todayOverride: "2026-12-28",
      nowTimeOverride: "10:30",
    });
    const synKtm = execPairKtm.evidenceCards.find((c) => c.system_id === "vedic-synastry");
    assert.ok(synKtm && synKtm.summary_zh.includes("Asia/Kathmandu"));
    assert.notEqual(synCard.summary_zh, synKtm.summary_zh);

    // Verify validator blocks partner DST gap / unresolved overlap / illegal timezone
    const badPartnerGap: BirthProfile = { ...profileNyDst, time_str: "02:30" };
    const vGap = validateCrossSystemInputs({
      selectedIds: ["bazi", "vedic-synastry"],
      question: "双人合盘",
      profileA: profileShanghai1990,
      partnerProfile: badPartnerGap,
      calcInputs: createInitialCrossSystemCalcInputs(2026),
    });
    assert.equal(vGap.ok, false);
    assert.ok(vGap.errors.some((e) => e.includes("夏令时前跳缺口")));

    const badPartnerOverlap: BirthProfile = { ...profileNyDst, solar_date: "2024-11-03", time_str: "01:30" };
    const vOverlap = validateCrossSystemInputs({
      selectedIds: ["bazi", "vedic-synastry"],
      question: "双人合盘",
      profileA: profileShanghai1990,
      partnerProfile: badPartnerOverlap,
      calcInputs: createInitialCrossSystemCalcInputs(2026),
    });
    assert.equal(vOverlap.ok, false);
    assert.ok(vOverlap.errors.some((e) => e.includes("夏令时回拨重叠")));

    // Verify dst_preference change invalidates cross-system draft fingerprint
    const fpEarlier = buildCrossSystemDraftFingerprint({
      question: "双人合盘",
      selectedIds: ["bazi", "vedic-synastry"],
      crossMode: "independent_then_compare",
      manualOverrideMode: true,
      profileA: profileShanghai1990,
      partnerProfile: { ...badPartnerOverlap, dst_preference: "earlier" },
      calcInputs: createInitialCrossSystemCalcInputs(2026),
    });
    const fpLater = buildCrossSystemDraftFingerprint({
      question: "双人合盘",
      selectedIds: ["bazi", "vedic-synastry"],
      crossMode: "independent_then_compare",
      manualOverrideMode: true,
      profileA: profileShanghai1990,
      partnerProfile: { ...badPartnerOverlap, dst_preference: "later" },
      calcInputs: createInitialCrossSystemCalcInputs(2026),
    });
    assert.notEqual(fpEarlier, fpLater, "Changing dst_preference earlier <-> later MUST invalidate draft fingerprint");

    // Verify actual unified prompt for cross-timezone pair includes both exact zones cleanly
    const builtPrompt = await buildUnifiedPrompt({
      skillId: "cross-system",
      skillName: "多盘合参",
      question: "跨时区双人长期合作与沟通磨合",
      contextJson: execPair.ctx,
      tone: "balanced",
      ruleMode: "matched",
      crossSystemMode: "independent_then_compare",
      transitDate: "2026-12-28",
    });
    assert.ok(builtPrompt.fullStandalonePrompt.includes("Asia/Shanghai"));
    assert.ok(builtPrompt.fullStandalonePrompt.includes("America/New_York"));
    assert.ok(builtPrompt.fullStandalonePrompt.includes("UTC+9"));
  } finally {
    env.reset();
  }
});

test("V5-S5.2-REG-04: 41-module time-parameter contract audit (mingyu deferred) & before/after diff against untouched 174-prompt SHA-256 baseline", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    // 1. Verify all 41 modules are explicitly classified by time-parameter category
    const TIME_CATEGORIES: Record<
      string,
      "birth_exact_tz" | "birth_date_only" | "cast_moment" | "year_or_range" | "none_image_or_symbol" | "deferred_mingyu"
    > = {
      bazi: "birth_exact_tz",
      ziwei: "birth_exact_tz",
      "qizheng-siyu": "birth_exact_tz",
      "western-astro": "birth_exact_tz",
      "vedic-calculator": "birth_exact_tz",
      "vedic-core": "birth_exact_tz",
      "vedic-career": "birth_exact_tz",
      "vedic-love": "birth_exact_tz",
      "vedic-rectifier": "birth_exact_tz",
      "vedic-synastry": "birth_exact_tz",
      "human-design": "birth_exact_tz",
      "heluo-lishu": "birth_exact_tz",
      "huangji-guice": "birth_exact_tz",
      "xiuyao-hehun": "birth_date_only",
      numerology: "birth_date_only",
      "mayan-tzolkin": "birth_date_only",
      "vedic-prashna": "cast_moment",
      "liuyao-divination": "cast_moment",
      "dayan-yijing": "cast_moment",
      "lianshan-yi": "cast_moment",
      "meihua-yishu": "cast_moment",
      "xiaoliuren-divination": "cast_moment",
      "qimen-forecast": "cast_moment",
      "liuren-skill": "cast_moment",
      jinkoujue: "cast_moment",
      lingqijing: "cast_moment",
      xiaochengtu: "cast_moment",
      "yapai-shenshu": "cast_moment",
      yanqin: "cast_moment",
      cezi: "cast_moment",
      tarot: "cast_moment",
      "taiyi-skill": "year_or_range",
      "xuankong-feixing": "year_or_range",
      "zeri-huangli": "year_or_range",
      "huangji-jingshi": "year_or_range",
      lenormand: "none_image_or_symbol",
      runes: "none_image_or_symbol",
      geomancy: "none_image_or_symbol",
      "tenpai-kanxiang": "none_image_or_symbol",
      "vedic-reader": "none_image_or_symbol",
      mingyu: "deferred_mingyu",
    };

    assert.equal(SKILL_CATALOG.length, 41);
    assert.equal(Object.keys(TIME_CATEGORIES).length, 41);
    for (const s of SKILL_CATALOG) {
      assert.ok(TIME_CATEGORIES[s.id], `Missing time audit entry for ${s.id}`);
    }
    assert.equal(TIME_CATEGORIES.mingyu, "deferred_mingyu");

    // 2. Confirm 174-prompt SHA-256 baseline stays 100% untouched & exact match (no blind overwrite!)
    const baselinePath = path.join(ROOT, "tests/baseline/v5_174_prompt_baseline.json");
    const saved = JSON.parse(fs.readFileSync(baselinePath, "utf8")) as {
      matrix_sha256: string;
      total_scenarios: number;
    };
    const currentMatrix = await runDeterministic174Matrix();
    assert.equal(currentMatrix.length, saved.total_scenarios);
    assert.equal(
      sha256Text(stableStringify(currentMatrix)),
      saved.matrix_sha256,
      "174-prompt baseline must remain 100% byte-for-byte identical after S5.2 timezone fixes"
    );

    // 3. Before-vs-After diff check on historical/overseas fixtures:
    // Old buggy formula treated Asia/Shanghai 1990-07-01 11:30 as +8 (giving 11:32 午时),
    // while new exact formula resolves UTC+9 (giving 10:32 巳时).
    // Old buggy formula treated America/New_York 2024-03-10 04:30 as UTC-5 + (lon-120)*4 (-776m!),
    // while new exact formula resolves UTC-4 + (lon*4 - (-240)) = -56m + EoT (03:23 寅时).
    const nyNew = calculateBaziZiweiOffline({
      solar_date: "2024-03-10",
      time_str: "04:30",
      longitude: -74.006,
      timezone: "America/New_York",
      gender: "female",
      use_true_solar_time: true,
    });
    const nyVedicNew = calculateVedicChartOffline({
      solar_date: "2024-03-10",
      time_str: "04:30",
      latitude: 40.7128,
      longitude: -74.006,
      timezone: "America/New_York",
    });
    const nyVedicWrongEst = calculateVedicChartOffline({
      solar_date: "2024-03-10",
      time_str: "04:30",
      latitude: 40.7128,
      longitude: -74.006,
      timezone: "UTC-5",
    });
    // Verify true spherical-trigonometry 1-hour Ascendant shift at NY 40.71°N (short-ascension Sagittarius/Capricorn cusp: ~18.08°/hr vs old buggy linear 15°/hr!)
    const lagnaDelta = Math.abs(
      nyVedicNew.chart.lagna_ascendant.longitude - nyVedicWrongEst.chart.lagna_ascendant.longitude
    );
    const wrappedDelta = lagnaDelta > 180 ? 360 - lagnaDelta : lagnaDelta;
    assert.ok(
      wrappedDelta > 17.5 && wrappedDelta < 18.6,
      `Expected ~18.08° true spherical-trig Lagna correction between UTC-4 and old buggy UTC-5 at 40.71°N, got ${wrappedDelta.toFixed(2)}°`
    );
    assert.equal((nyNew.contextJson.true_solar_time_info as any).true_solar_date, "2024-03-10");
  } finally {
    env.reset();
  }
});
