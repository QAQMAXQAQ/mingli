import { astro } from "iztro";
import { LunarUtil, Solar } from "lunar-javascript";
import type { DstPreference } from "../types";
import {
  requireResolvedLocalDateTimeToUtc,
  type ResolvedLocalDateTimeSuccess,
} from "../utils/timezoneUtils";
import { computeSolarPosition } from "./astronomy/ephemerisEngine";

/**
 * Legacy day-of-year approximation retained as helper; exact TST calculation now uses
 * `computeExactEquationOfTimeMinutes(utcMs)` (Jean Meeus Ch. 28 + VSOP87D, accuracy < 2s vs USNO/NOAA).
 */
export function equationOfTimeMinutes(dayOfYear: number): number {
  const b = (2 * Math.PI * (dayOfYear - 81)) / 364;
  return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
}

export function computeExactEquationOfTimeMinutes(utcMs: number): number {
  return computeSolarPosition(utcMs).equationOfTimeMinutes;
}

function computeShiShenForGan(dayGan: string, targetGan: string): string {
  return (LunarUtil.SHI_SHEN as Record<string, string>)[`${dayGan}${targetGan}`] || "";
}

function computeShiShenForZhi(dayGan: string, targetZhi: string): string[] {
  const hidden = (LunarUtil.ZHI_HIDE_GAN as Record<string, string[]>)[targetZhi] || [];
  return hidden.map((g) => computeShiShenForGan(dayGan, g));
}

function computeDiShiForDayMaster(dayGan: string, targetZhi: string): string {
  const ganIdx = (LunarUtil.GAN as string[]).indexOf(dayGan) - 1;
  const zhiIdx = (LunarUtil.ZHI as string[]).indexOf(targetZhi) - 1;
  const offset = (LunarUtil.CHANG_SHENG_OFFSET as Record<string, number>)[dayGan] ?? 0;
  let idx = offset + (ganIdx % 2 === 0 ? zhiIdx : -zhiIdx);
  idx = ((idx % 12) + 12) % 12;
  return (LunarUtil.CHANG_SHENG as string[])[idx] || "";
}

function computeGanZhiRelations(gans: string[], zhis: string[]): string[] {
  const res: string[] = [];
  const ganHe: Array<[string, string, string]> = [
    ["甲", "己", "甲己合土"], ["乙", "庚", "乙庚合金"], ["丙", "辛", "丙辛合水"], ["丁", "壬", "丁壬合木"], ["戊", "癸", "戊癸合火"],
  ];
  const zhiLiuHe: Array<[string, string, string]> = [
    ["子", "丑", "子丑六合"], ["寅", "亥", "寅亥六合"], ["卯", "戌", "卯戌六合"], ["辰", "酉", "辰酉六合"], ["巳", "申", "巳申六合"], ["午", "未", "午未六合"],
  ];
  const zhiChong: Array<[string, string, string]> = [
    ["子", "午", "子午相冲"], ["丑", "未", "丑未相冲"], ["寅", "申", "寅申相冲"], ["卯", "酉", "卯酉相冲"], ["辰", "戌", "辰戌相冲"], ["巳", "亥", "巳亥相冲"],
  ];
  const zhiHai: Array<[string, string, string]> = [
    ["子", "未", "子未相害"], ["丑", "午", "丑午相害"], ["寅", "巳", "寅巳相害"], ["卯", "辰", "卯辰相害"], ["申", "亥", "申亥相害"], ["酉", "戌", "酉戌相害"],
  ];
  const zhiSanHe: Array<[string[], string]> = [
    [["申", "子", "辰"], "申子辰三合水"], [["亥", "卯", "未"], "亥卯未三合木"], [["寅", "午", "戌"], "寅午戌三合火"], [["巳", "酉", "丑"], "巳酉丑三合金"],
  ];

  const ganSet = new Set(gans);
  const zhiSet = new Set(zhis);
  ganHe.forEach(([a, b, label]) => { if (ganSet.has(a) && ganSet.has(b)) res.push(label); });
  zhiSanHe.forEach(([arr, label]) => { if (arr.every((z) => zhiSet.has(z))) res.push(label); });
  zhiLiuHe.forEach(([a, b, label]) => { if (zhiSet.has(a) && zhiSet.has(b)) res.push(label); });
  zhiChong.forEach(([a, b, label]) => { if (zhiSet.has(a) && zhiSet.has(b)) res.push(label); });
  zhiHai.forEach(([a, b, label]) => { if (zhiSet.has(a) && zhiSet.has(b)) res.push(label); });
  return res;
}

export interface BaziZiweiInput {
  solar_date: string;
  time_str: string;
  longitude?: number;
  timezone?: string;
  dst_preference?: DstPreference;
  gender: "male" | "female";
  use_true_solar_time?: boolean;
}

export interface ExactSolarAndPillarsResult {
  resolvedUtc: ResolvedLocalDateTimeSuccess;
  tstYear: number;
  tstMonth: number;
  tstDay: number;
  tstHour: number;
  tstMinute: number;
  tstSecond: number;
  totalOffsetMin: number;
  shichenIndex: number;
  bjDateStr: string;
  ecAstro: ReturnType<ReturnType<typeof Solar.fromYmdHms>["getLunar"]>["getEightChar"];
  ecTst: ReturnType<ReturnType<typeof Solar.fromYmdHms>["getLunar"]>["getEightChar"];
  lunarTst: ReturnType<typeof Solar.fromYmdHms>["getLunar"];
  lunarAstro: ReturnType<typeof Solar.fromYmdHms>["getLunar"];
}

/**
 * Exact V5-S5.2 astronomical UTC + True Solar Time + UTC+8 JieQi resolver:
 * 1. Convert civil local wall-clock time in IANA `timezone` -> exact `utcMs` (handling historical DST,
 *    half-hour/45-min offsets, rejecting gaps, requiring explicit disambiguation for overlaps,
 *    and rejecting illegal timezones).
 * 2. Compute Local Mean Time from TRUE UTC + longitude * 4 min (NEVER double-subtracting DST and
 *    NEVER assuming civil timezone is UTC+8!).
 * 3. Add Equation of Time (EoT) when `use_true_solar_time` is enabled -> handles midnight day
 *    rollover, year boundary (Dec 31 / Jan 1), and Late Zi (23:00–23:59) cleanly.
 * 4. Map true `utcMs` to UTC+8 (`bjInstant`) for `lunar-javascript` solar-term (节气 / 立春)
 *    evaluation of Year Pillar, Month Pillar, and DaYun start timing, while using local TST
 *    for Day Pillar, Hour Pillar, and Ziwei shichen!
 */
export function resolveExactSolarAndPillars(params: {
  solar_date: string;
  time_str: string;
  longitude?: number;
  timezone?: string;
  dst_preference?: DstPreference;
  use_true_solar_time?: boolean;
}): ExactSolarAndPillarsResult {
  const effectiveTz = params.timezone !== undefined ? params.timezone : "Asia/Shanghai";
  const resolvedUtc = requireResolvedLocalDateTimeToUtc({
    solarDate: params.solar_date,
    timeStr: params.time_str || "12:00",
    timeZone: effectiveTz,
    disambiguation: params.dst_preference ?? "reject",
  });

  const longitude = params.longitude ?? 120.0;
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new Error(`出生地经度无效（${String(params.longitude)}），必须在 -180° 至 +180° 之间。`);
  }
  const useTst = params.use_true_solar_time !== false;

  const { year, month, day, hour, minute, second } = resolvedUtc.wallParts;
  // LMT = UTC + longitude * 4 min = wallClock + (longitude * 4 - tzOffsetMinutes)
  // Notice: civil DST was removed ONCE in `utcMs`, so DST is NEVER double-subtracted!
  const lmtOffsetFromWallMin = longitude * 4.0 - resolvedUtc.offsetMinutes;
  // Exact Jean Meeus Ch. 28 Equation of Time at true UTC instant (< 2s vs USNO/NOAA)
  const eotMin = computeExactEquationOfTimeMinutes(resolvedUtc.utcMs);
  const totalOffsetMin = useTst ? lmtOffsetFromWallMin + eotMin : 0;

  const wallAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const tst = new Date(wallAsUtcMs + Math.round(totalOffsetMin * 60000));

  const tstYear = tst.getUTCFullYear();
  const tstMonth = tst.getUTCMonth() + 1;
  const tstDay = tst.getUTCDate();
  const tstHour = tst.getUTCHours();
  const tstMinute = tst.getUTCMinutes();
  const tstSecond = tst.getUTCSeconds();

  let shichenIndex: number;
  if (tstHour === 0) shichenIndex = 0;
  else if (tstHour === 23) shichenIndex = 12;
  else shichenIndex = Math.floor((tstHour + 1) / 2);

  // Astronomical solar terms (节气) in lunar-javascript are tabulated in UTC+8 (Beijing Time)
  const bjDate = new Date(resolvedUtc.utcMs + 8 * 3600000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const bjDateStr = `${bjDate.getUTCFullYear()}-${pad(bjDate.getUTCMonth() + 1)}-${pad(bjDate.getUTCDate())} ${pad(bjDate.getUTCHours())}:${pad(bjDate.getUTCMinutes())}:${pad(bjDate.getUTCSeconds())}`;

  const solarAstro = Solar.fromYmdHms(
    bjDate.getUTCFullYear(),
    bjDate.getUTCMonth() + 1,
    bjDate.getUTCDate(),
    bjDate.getUTCHours(),
    bjDate.getUTCMinutes(),
    bjDate.getUTCSeconds()
  );
  const lunarAstro = solarAstro.getLunar();
  const ecAstro = lunarAstro.getEightChar();

  const solarTst = Solar.fromYmdHms(tstYear, tstMonth, tstDay, tstHour, tstMinute, tstSecond);
  const lunarTst = solarTst.getLunar();
  const ecTst = lunarTst.getEightChar();

  return {
    resolvedUtc,
    tstYear,
    tstMonth,
    tstDay,
    tstHour,
    tstMinute,
    tstSecond,
    totalOffsetMin,
    shichenIndex,
    bjDateStr,
    ecAstro,
    ecTst,
    lunarTst,
    lunarAstro,
  };
}

export function calculateBaziZiweiOffline(input: BaziZiweiInput) {
  const longitude = input.longitude ?? 120.0;
  const useTst = input.use_true_solar_time !== false;

  const exact = resolveExactSolarAndPillars({
    solar_date: input.solar_date,
    time_str: input.time_str,
    longitude,
    timezone: input.timezone,
    dst_preference: input.dst_preference,
    use_true_solar_time: useTst,
  });

  const {
    resolvedUtc,
    tstYear,
    tstMonth,
    tstDay,
    tstHour,
    tstMinute,
    tstSecond,
    totalOffsetMin,
    shichenIndex,
    bjDateStr,
    ecAstro,
    ecTst,
    lunarTst,
  } = exact;

  const pad = (n: number) => String(n).padStart(2, "0");
  const { hour, minute, second } = resolvedUtc.wallParts;

  // Preserve exact object shape for default legacy UTC+8 callers (preserving 174-prompt baseline),
  // while exposing full timezone / DST / UTC / astronomical solar-term metadata whenever timezone
  // is explicitly provided, DST is active, or offset differs from +8:00.
  const includeTzMeta =
    input.timezone !== undefined ||
    resolvedUtc.offsetMinutes !== 480 ||
    input.dst_preference !== undefined;

  const tstInfo: Record<string, unknown> = {
    clock_datetime: `${input.solar_date} ${pad(hour)}:${pad(minute)}:${pad(second)}`,
    longitude,
    use_true_solar_time: useTst,
    total_offset_minutes: Number(totalOffsetMin.toFixed(2)),
    true_solar_date: `${tstYear}-${pad(tstMonth)}-${pad(tstDay)}`,
    true_solar_time: `${pad(tstHour)}:${pad(tstMinute)}:${pad(tstSecond)}`,
    shichen_index: shichenIndex,
    ...(includeTzMeta
      ? {
          timezone: resolvedUtc.timeZone,
          utc_iso: resolvedUtc.utcIso,
          tz_offset_minutes: resolvedUtc.offsetMinutes,
          tz_offset_label: resolvedUtc.offsetLabel,
          is_dst: resolvedUtc.isDst,
          dst_disambiguation: resolvedUtc.disambiguationUsed,
          solar_term_utc8_datetime: bjDateStr,
        }
      : {}),
  };

  // Year & Month pillars + DaYun follow true astronomical UTC instant (UTC+8 JieQi table);
  // Day & Hour pillars + Late Zi (23:00) follow local True Solar Time (`ecTst`).
  // Ten Gods (ShiShen) & Twelve Stages (DiShi) are ALWAYS relative to true local Day Master (`dayMaster`).
  const dayMaster = ecTst.getDayGan();
  const yun = ecAstro.getYun(input.gender === "male" ? 1 : 0);

  const daYun = yun.getDaYun().slice(0, 9).map((dy: any) => {
    const liuNian = (dy.getLiuNian ? dy.getLiuNian() : []).map((ln: any) => ({
      year: ln.getYear(),
      age: ln.getAge(),
      gan_zhi: ln.getGanZhi(),
    }));
    return {
      start_year: dy.getStartYear(),
      end_year: dy.getEndYear(),
      start_age: dy.getStartAge(),
      gan_zhi: dy.getGanZhi() || "童限",
      liu_nian: liuNian,
    };
  });

  const yearGan = ecAstro.getYearGan();
  const yearZhi = ecAstro.getYearZhi();
  const monthGan = ecAstro.getMonthGan();
  const monthZhi = ecAstro.getMonthZhi();
  const sameDayMaster = ecAstro.getDayGan() === dayMaster;

  const pillars = {
    year: {
      gan_zhi: ecAstro.getYear(),
      gan: yearGan,
      zhi: yearZhi,
      wu_xing: ecAstro.getYearWuXing(),
      na_yin: ecAstro.getYearNaYin(),
      shi_shen_gan: sameDayMaster ? ecAstro.getYearShiShenGan() : computeShiShenForGan(dayMaster, yearGan),
      shi_shen_zhi: sameDayMaster ? ecAstro.getYearShiShenZhi() : computeShiShenForZhi(dayMaster, yearZhi),
      hide_gan: ecAstro.getYearHideGan(),
      di_shi: sameDayMaster ? ecAstro.getYearDiShi() : computeDiShiForDayMaster(dayMaster, yearZhi),
      xun_kong: ecAstro.getYearXunKong(),
    },
    month: {
      gan_zhi: ecAstro.getMonth(),
      gan: monthGan,
      zhi: monthZhi,
      wu_xing: ecAstro.getMonthWuXing(),
      na_yin: ecAstro.getMonthNaYin(),
      shi_shen_gan: sameDayMaster ? ecAstro.getMonthShiShenGan() : computeShiShenForGan(dayMaster, monthGan),
      shi_shen_zhi: sameDayMaster ? ecAstro.getMonthShiShenZhi() : computeShiShenForZhi(dayMaster, monthZhi),
      hide_gan: ecAstro.getMonthHideGan(),
      di_shi: sameDayMaster ? ecAstro.getMonthDiShi() : computeDiShiForDayMaster(dayMaster, monthZhi),
      xun_kong: ecAstro.getMonthXunKong(),
    },
    day: {
      gan_zhi: ecTst.getDay(),
      gan: dayMaster,
      zhi: ecTst.getDayZhi(),
      wu_xing: ecTst.getDayWuXing(),
      na_yin: ecTst.getDayNaYin(),
      shi_shen_gan: input.gender === "male" ? "元男" : "元女",
      shi_shen_zhi: ecTst.getDayShiShenZhi(),
      hide_gan: ecTst.getDayHideGan(),
      di_shi: ecTst.getDayDiShi(),
      xun_kong: ecTst.getDayXunKong(),
    },
    hour: {
      gan_zhi: ecTst.getTime(),
      gan: ecTst.getTimeGan(),
      zhi: ecTst.getTimeZhi(),
      wu_xing: ecTst.getTimeWuXing(),
      na_yin: ecTst.getTimeNaYin(),
      shi_shen_gan: ecTst.getTimeShiShenGan(),
      shi_shen_zhi: ecTst.getTimeShiShenZhi(),
      hide_gan: ecTst.getTimeHideGan(),
      di_shi: ecTst.getTimeDiShi(),
      xun_kong: ecTst.getTimeXunKong(),
    },
  };

  const relations = computeGanZhiRelations(
    [pillars.year.gan, pillars.month.gan, pillars.day.gan, pillars.hour.gan],
    [pillars.year.zhi, pillars.month.zhi, pillars.day.zhi, pillars.hour.zhi]
  );

  const bazi = {
    solar_date_tst: String(tstInfo.true_solar_date),
    solar_time_tst: String(tstInfo.true_solar_time),
    lunar_date: `${lunarTst.getYearInChinese()}年${lunarTst.getMonthInChinese()}月${lunarTst.getDayInChinese()}`,
    zodiac: lunarTst.getYearShengXiao(),
    day_master: dayMaster,
    pillars,
    relations,
    tai_yuan: ecAstro.getTaiYuan(),
    ming_gong: ecTst.getMingGong(),
    shen_gong: ecTst.getShenGong(),
    da_yun: daYun,
  };

  // Ziwei via iztro (using exact local TST solar date & shichenIndex 0..12 with Late Zi support)
  const genderZh = input.gender === "male" ? "男" : "女";
  const astrolabe = astro.bySolar(String(tstInfo.true_solar_date), shichenIndex, genderZh, true, "zh-CN");
  const liuJiSet = new Set(["文昌", "文曲", "左辅", "右弼", "天魁", "天钺", "禄存", "天马"]);
  const liuShaSet = new Set(["擎羊", "陀罗", "火星", "铃星", "地空", "地劫"]);
  const birthMutagens: Array<{ star: string; mutagen: string; palace: string }> = [];

  const palaces = astrolabe.palaces.map((p) => {
    const major_stars = (p.majorStars || []).map((s) => {
      if (s.mutagen) birthMutagens.push({ star: s.name, mutagen: `化${s.mutagen}`, palace: p.name });
      return { name: s.name, brightness: s.brightness || "", mutagen: s.mutagen ? `化${s.mutagen}` : "" };
    });
    const minor_stars = (p.minorStars || []).map((s) => {
      if (s.mutagen) birthMutagens.push({ star: s.name, mutagen: `化${s.mutagen}`, palace: p.name });
      const category = liuJiSet.has(s.name) ? "liu_ji" : liuShaSet.has(s.name) ? "liu_sha" : "aux";
      return { name: s.name, brightness: s.brightness || "", mutagen: s.mutagen ? `化${s.mutagen}` : "", category };
    });
    return {
      index: p.index,
      name: p.name,
      is_body_palace: Boolean(p.isBodyPalace),
      heavenly_stem: p.heavenlyStem,
      earthly_branch: p.earthlyBranch,
      major_stars,
      minor_stars,
      adjective_stars: (p.adjectiveStars || []).slice(0, 4).map((s) => s.name),
      changsheng12: p.changsheng12 || "",
      decadal: p.decadal ? { range: p.decadal.range, gan_zhi: `${p.decadal.heavenlyStem}${p.decadal.earthlyBranch}` } : null,
    };
  });

  const ming = palaces.find((p) => p.name === "命宫") || palaces[0];
  const idx = ming.index;
  const sfszPalaces = [palaces[idx], palaces[(idx + 6) % 12], palaces[(idx + 4) % 12], palaces[(idx + 8) % 12]];

  const ziwei = {
    gender: genderZh,
    lunar_date: astrolabe.lunarDate,
    chinese_date: astrolabe.chineseDate,
    time: astrolabe.time,
    five_elements_class: astrolabe.fiveElementsClass,
    soul_star: astrolabe.soul,
    body_star: astrolabe.body,
    birth_mutagens: birthMutagens,
    ming_palace: `${ming.heavenly_stem}${ming.earthly_branch} · ${ming.major_stars.map((s) => s.name + s.brightness + s.mutagen).join("、") || "空宫"}`,
    san_fang_si_zheng: {
      palaces: sfszPalaces.map((p) => `${p.name}(${p.heavenly_stem}${p.earthly_branch})`),
      major_stars: sfszPalaces.flatMap((p) => p.major_stars.map((s) => `${s.name}${s.brightness}${s.mutagen}`)),
      liu_ji: sfszPalaces.flatMap((p) => p.minor_stars.filter((s) => s.category === "liu_ji").map((s) => s.name)),
      liu_sha: sfszPalaces.flatMap((p) => p.minor_stars.filter((s) => s.category === "liu_sha").map((s) => s.name)),
    },
    palaces,
  };

  const fourPillarsStr = `${pillars.year.gan_zhi} ${pillars.month.gan_zhi} ${pillars.day.gan_zhi} ${pillars.hour.gan_zhi}`;
  const offlineMarkdown = [
    `> 已在手机本地离线排盘（四柱 \`${fourPillarsStr}\` · 紫微 \`${ziwei.five_elements_class}\`）。上方可自由切换 **问真八字细盘** 与 **吉真紫微 4×4 方盘**，点选大运流年或任意宫位查看三方四正连线；点击上方金色按钮可联网由 AI 深度解读。`,
  ].join("\n");

  return {
    contextJson: { true_solar_time_info: tstInfo, bazi, ziwei },
    offlineMarkdown,
  };
}
