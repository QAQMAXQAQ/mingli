import test from "node:test";
import assert from "node:assert/strict";
import {
  createAutoDateController,
  formatLocalDate,
  formatLocalTime,
  getStorageTimestamp,
} from "../../src/utils/dateTime";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine";

test("U13-1: same instant 2026-12-31T16:30:00Z renders 2027-01-01 in Shanghai and 2026-12-31 in Los Angeles & UTC", () => {
  const instant = new Date("2026-12-31T16:30:00.000Z");
  assert.equal(formatLocalDate(instant, "Asia/Shanghai"), "2027-01-01");
  assert.equal(formatLocalDate(instant, "America/Los_Angeles"), "2026-12-31");
  assert.equal(formatLocalDate(instant, "UTC"), "2026-12-31");
  assert.equal(getStorageTimestamp(instant), "2026-12-31T16:30:00.000Z");
});

test("U13-2: Shanghai 00:00, 07:59, and 08:00 stay on the same local solar date", () => {
  const t0000 = new Date("2026-12-31T16:00:00.000Z"); // 2027-01-01 00:00 +08:00
  const t0759 = new Date("2026-12-31T23:59:00.000Z"); // 2027-01-01 07:59 +08:00
  const t0800 = new Date("2027-01-01T00:00:00.000Z"); // 2027-01-01 08:00 +08:00

  assert.equal(formatLocalDate(t0000, "Asia/Shanghai"), "2027-01-01");
  assert.equal(formatLocalDate(t0759, "Asia/Shanghai"), "2027-01-01");
  assert.equal(formatLocalDate(t0800, "Asia/Shanghai"), "2027-01-01");
  assert.equal(formatLocalTime(t0000, "Asia/Shanghai"), "00:00");
  assert.equal(formatLocalTime(t0759, "Asia/Shanghai"), "07:59");
  assert.equal(formatLocalTime(t0800, "Asia/Shanghai"), "08:00");
});

test("U13-3: leap day, month/year boundaries, and DST transitions compute by IANA timezone without hardcoded +8h", () => {
  // Leap day 2024-02-29
  const leapUtc = new Date("2024-02-29T00:30:00.000Z");
  assert.equal(formatLocalDate(leapUtc, "Asia/Shanghai"), "2024-02-29");
  assert.equal(formatLocalDate(leapUtc, "America/Los_Angeles"), "2024-02-28");

  // US DST spring forward: 2026-03-08 01:30 PST (-08:00) vs 03:30 PDT (-07:00)
  const beforeDst = new Date("2026-03-08T09:30:00.000Z");
  const afterDst = new Date("2026-03-08T10:30:00.000Z");
  assert.equal(formatLocalTime(beforeDst, "America/Los_Angeles"), "01:30");
  assert.equal(formatLocalTime(afterDst, "America/Los_Angeles"), "03:30");
});

test("U13-4: midnight rollover & resume auto-refresh default date but NEVER overwrite manual or historical date", () => {
  const autoCtrl = createAutoDateController("2026-12-31", { timeZone: "Asia/Shanghai" });
  const nextDay = new Date("2026-12-31T16:05:00.000Z"); // Shanghai 2027-01-01 00:05
  assert.equal(autoCtrl.checkNow(nextDay), true);
  assert.equal(autoCtrl.getDate(), "2027-01-01");

  // Once user manually selects a date, rollover must NOT overwrite it
  autoCtrl.setManualDate("2027-06-15");
  assert.equal(autoCtrl.checkNow(new Date("2027-01-02T01:00:00.000Z")), false);
  assert.equal(autoCtrl.getDate(), "2027-06-15");

  // Historical report date initialized as manual stays locked
  const histCtrl = createAutoDateController("2025-10-01", { manual: true, timeZone: "Asia/Shanghai" });
  assert.equal(histCtrl.checkNow(nextDay), false);
  assert.equal(histCtrl.getDate(), "2025-10-01");
});

test("U13-5: birthplace clock time preserves original meaning and 22:59 vs 23:00 day-boundary rules stay deterministic", () => {
  const res2259 = calculateBaziZiweiOffline({
    solar_date: "1992-05-18",
    time_str: "22:59",
    longitude: 120,
    gender: "male",
    use_true_solar_time: false,
  });
  const res2300 = calculateBaziZiweiOffline({
    solar_date: "1992-05-18",
    time_str: "23:00",
    longitude: 120,
    gender: "male",
    use_true_solar_time: false,
  });
  const tst2259 = res2259.contextJson.true_solar_time_info as any;
  const tst2300 = res2300.contextJson.true_solar_time_info as any;
  assert.equal(tst2259.clock_datetime, "1992-05-18 22:59:00");
  assert.equal(tst2300.clock_datetime, "1992-05-18 23:00:00");
  // Existing lunar-javascript late-Zi (23:00) rule preserved deterministically
  assert.notEqual(
    (res2259.contextJson.bazi as any).pillars.hour.gan_zhi,
    (res2300.contextJson.bazi as any).pillars.hour.gan_zhi
  );
});
