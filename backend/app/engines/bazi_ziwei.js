#!/usr/bin/env node
"use strict";

const { Solar } = require("lunar-javascript");
const { astro } = require("iztro");

/**
 * Compute Equation of Time (in minutes) for a given day of year (1..366).
 * Standard Spencer/astronomical approximation accurate within ~0.5 min.
 */
function equationOfTimeMinutes(dayOfYear) {
  const b = (2 * Math.PI * (dayOfYear - 81)) / 364;
  return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
}

function getDayOfYear(year, month, day) {
  const start = new Date(Date.UTC(year, 0, 0));
  const current = new Date(Date.UTC(year, month - 1, day));
  const diff = current - start;
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

/**
 * Convert Beijing clock time (UTC+8, standard meridian 120°E) to True Solar Time.
 */
function computeTrueSolarTime(solarDate, timeStr, longitude = 120.0) {
  const [year, month, day] = solarDate.split("-").map(Number);
  const timeParts = timeStr.split(":").map(Number);
  const hour = timeParts[0] || 0;
  const minute = timeParts[1] || 0;
  const second = timeParts[2] || 0;

  if (!year || !month || !day) {
    throw new Error(`Invalid solar_date: ${solarDate}`);
  }

  const dayOfYear = getDayOfYear(year, month, day);
  const lonOffsetMin = (Number(longitude) - 120.0) * 4.0;
  const eotMin = equationOfTimeMinutes(dayOfYear);
  const totalOffsetMin = lonOffsetMin + eotMin;

  // Compute adjusted date/time in UTC arithmetic to avoid local TZ drift
  const baseMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const tstMs = baseMs + Math.round(totalOffsetMin * 60 * 1000);
  const tst = new Date(tstMs);

  const tstYear = tst.getUTCFullYear();
  const tstMonth = tst.getUTCMonth() + 1;
  const tstDay = tst.getUTCDate();
  const tstHour = tst.getUTCHours();
  const tstMinute = tst.getUTCMinutes();
  const tstSecond = tst.getUTCSeconds();

  const pad = (n) => String(n).padStart(2, "0");

  // iztro timeIndex: 0=早子(00:00-01:00), 1=丑(01:00-03:00), ..., 11=亥(21:00-23:00), 12=晚子(23:00-24:00)
  let shichenIndex;
  if (tstHour === 0) {
    shichenIndex = 0;
  } else if (tstHour === 23) {
    shichenIndex = 12;
  } else {
    shichenIndex = Math.floor((tstHour + 1) / 2);
  }

  return {
    clock_datetime: `${solarDate} ${pad(hour)}:${pad(minute)}:${pad(second)}`,
    longitude: Number(longitude),
    longitude_offset_minutes: Number(lonOffsetMin.toFixed(2)),
    equation_of_time_minutes: Number(eotMin.toFixed(2)),
    total_offset_minutes: Number(totalOffsetMin.toFixed(2)),
    true_solar_date: `${tstYear}-${pad(tstMonth)}-${pad(tstDay)}`,
    true_solar_time: `${pad(tstHour)}:${pad(tstMinute)}:${pad(tstSecond)}`,
    year: tstYear,
    month: tstMonth,
    day: tstDay,
    hour: tstHour,
    minute: tstMinute,
    second: tstSecond,
    shichen_index: shichenIndex,
  };
}

function buildBazi(tst, gender) {
  const solar = Solar.fromYmdHms(
    tst.year,
    tst.month,
    tst.day,
    tst.hour,
    tst.minute,
    tst.second
  );
  const lunar = solar.getLunar();
  const ec = lunar.getEightChar();

  // 1 = male, 0 = female in lunar-javascript
  const genderCode = gender === "male" ? 1 : 0;
  const yun = ec.getYun(genderCode);
  const daYunList = yun
    .getDaYun()
    .slice(0, 9)
    .map((dy) => ({
      index: dy.getIndex(),
      start_year: dy.getStartYear(),
      end_year: dy.getEndYear(),
      start_age: dy.getStartAge(),
      end_age: dy.getEndAge(),
      gan_zhi: dy.getGanZhi() || "童限",
    }));

  return {
    solar_date_tst: tst.true_solar_date,
    solar_time_tst: tst.true_solar_time,
    lunar_date: `${lunar.getYearInChinese()}年${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
    zodiac: lunar.getYearShengXiao(),
    day_master: ec.getDayGan(),
    pillars: {
      year: {
        gan_zhi: ec.getYear(),
        gan: ec.getYearGan(),
        zhi: ec.getYearZhi(),
        wu_xing: ec.getYearWuXing(),
        na_yin: ec.getYearNaYin(),
        shi_shen_gan: ec.getYearShiShenGan(),
        shi_shen_zhi: ec.getYearShiShenZhi(),
        hide_gan: ec.getYearHideGan(),
        di_shi: ec.getYearDiShi(),
        xun_kong: ec.getYearXunKong(),
      },
      month: {
        gan_zhi: ec.getMonth(),
        gan: ec.getMonthGan(),
        zhi: ec.getMonthZhi(),
        wu_xing: ec.getMonthWuXing(),
        na_yin: ec.getMonthNaYin(),
        shi_shen_gan: ec.getMonthShiShenGan(),
        shi_shen_zhi: ec.getMonthShiShenZhi(),
        hide_gan: ec.getMonthHideGan(),
        di_shi: ec.getMonthDiShi(),
        xun_kong: ec.getMonthXunKong(),
      },
      day: {
        gan_zhi: ec.getDay(),
        gan: ec.getDayGan(),
        zhi: ec.getDayZhi(),
        wu_xing: ec.getDayWuXing(),
        na_yin: ec.getDayNaYin(),
        shi_shen_gan: "日主",
        shi_shen_zhi: ec.getDayShiShenZhi(),
        hide_gan: ec.getDayHideGan(),
        di_shi: ec.getDayDiShi(),
        xun_kong: ec.getDayXunKong(),
      },
      hour: {
        gan_zhi: ec.getTime(),
        gan: ec.getTimeGan(),
        zhi: ec.getTimeZhi(),
        wu_xing: ec.getTimeWuXing(),
        na_yin: ec.getTimeNaYin(),
        shi_shen_gan: ec.getTimeShiShenGan(),
        shi_shen_zhi: ec.getTimeShiShenZhi(),
        hide_gan: ec.getTimeHideGan(),
        di_shi: ec.getTimeDiShi(),
        xun_kong: ec.getTimeXunKong(),
      },
    },
    tai_yuan: ec.getTaiYuan(),
    ming_gong: ec.getMingGong(),
    shen_gong: ec.getShenGong(),
    qi_yun: {
      start_year_offset: yun.getStartYear(),
      start_month_offset: yun.getStartMonth(),
      start_day_offset: yun.getStartDay(),
      start_solar_date: yun.getStartSolar().toYmd(),
      is_forward: yun.isForward(),
    },
    da_yun: daYunList,
  };
}

function buildZiwei(tst, gender) {
  const genderZh = gender === "male" ? "男" : "女";
  const astrolabe = astro.bySolar(
    tst.true_solar_date,
    tst.shichen_index,
    genderZh,
    true,
    "zh-CN"
  );

  const liuJiSet = new Set(["文昌", "文曲", "左辅", "右弼", "天魁", "天钺"]);
  const liuShaSet = new Set(["擎羊", "陀罗", "火星", "铃星", "地空", "地劫"]);

  const birthMutagens = [];
  const palaces = astrolabe.palaces.map((p) => {
    const majorStars = (p.majorStars || []).map((s) => {
      if (s.mutagen) {
        birthMutagens.push({
          star: s.name,
          mutagen: `化${s.mutagen}`,
          palace: p.name,
          earthly_branch: p.earthlyBranch,
        });
      }
      return {
        name: s.name,
        brightness: s.brightness || "",
        mutagen: s.mutagen ? `化${s.mutagen}` : "",
      };
    });

    const minorStars = (p.minorStars || []).map((s) => {
      if (s.mutagen) {
        birthMutagens.push({
          star: s.name,
          mutagen: `化${s.mutagen}`,
          palace: p.name,
          earthly_branch: p.earthlyBranch,
        });
      }
      let category = "aux";
      if (liuJiSet.has(s.name)) category = "liu_ji";
      else if (liuShaSet.has(s.name)) category = "liu_sha";
      return {
        name: s.name,
        brightness: s.brightness || "",
        mutagen: s.mutagen ? `化${s.mutagen}` : "",
        category,
      };
    });

    return {
      index: p.index,
      name: p.name,
      is_body_palace: Boolean(p.isBodyPalace),
      is_original_palace: Boolean(p.isOriginalPalace),
      heavenly_stem: p.heavenlyStem,
      earthly_branch: p.earthlyBranch,
      major_stars: majorStars,
      minor_stars: minorStars,
      adjective_stars: (p.adjectiveStars || []).map((s) => s.name),
      changsheng12: p.changsheng12 || "",
      decadal: p.decadal
        ? {
            range: p.decadal.range,
            heavenly_stem: p.decadal.heavenlyStem,
            earthly_branch: p.decadal.earthlyBranch,
          }
        : null,
    };
  });

  // Extract 命宫三方四正 (Self, Opposite +6, Trines +4 and +8)
  const mingPalace = palaces.find((p) => p.name === "命宫") || palaces[0];
  const idx = mingPalace.index;
  const sanFangSiZheng = {
    ben_gong: palaces[idx],
    dui_gong: palaces[(idx + 6) % 12],
    san_he_1: palaces[(idx + 4) % 12],
    san_he_2: palaces[(idx + 8) % 12],
  };

  return {
    gender: genderZh,
    solar_date: astrolabe.solarDate,
    lunar_date: astrolabe.lunarDate,
    chinese_date: astrolabe.chineseDate,
    time: astrolabe.time,
    time_range: astrolabe.timeRange,
    five_elements_class: astrolabe.fiveElementsClass,
    soul_star: astrolabe.soul,
    body_star: astrolabe.body,
    earthly_branch_of_soul_palace: astrolabe.earthlyBranchOfSoulPalace,
    earthly_branch_of_body_palace: astrolabe.earthlyBranchOfBodyPalace,
    birth_mutagens: birthMutagens,
    san_fang_si_zheng: {
      ben_gong: `${sanFangSiZheng.ben_gong.name}(${sanFangSiZheng.ben_gong.heavenly_stem}${sanFangSiZheng.ben_gong.earthly_branch})`,
      dui_gong: `${sanFangSiZheng.dui_gong.name}(${sanFangSiZheng.dui_gong.heavenly_stem}${sanFangSiZheng.dui_gong.earthly_branch})`,
      san_he_1: `${sanFangSiZheng.san_he_1.name}(${sanFangSiZheng.san_he_1.heavenly_stem}${sanFangSiZheng.san_he_1.earthly_branch})`,
      san_he_2: `${sanFangSiZheng.san_he_2.name}(${sanFangSiZheng.san_he_2.heavenly_stem}${sanFangSiZheng.san_he_2.earthly_branch})`,
      major_stars_combined: [
        ...sanFangSiZheng.ben_gong.major_stars,
        ...sanFangSiZheng.dui_gong.major_stars,
        ...sanFangSiZheng.san_he_1.major_stars,
        ...sanFangSiZheng.san_he_2.major_stars,
      ],
      liu_ji_in_sfsz: [
        ...sanFangSiZheng.ben_gong.minor_stars,
        ...sanFangSiZheng.dui_gong.minor_stars,
        ...sanFangSiZheng.san_he_1.minor_stars,
        ...sanFangSiZheng.san_he_2.minor_stars,
      ].filter((s) => s.category === "liu_ji"),
      liu_sha_in_sfsz: [
        ...sanFangSiZheng.ben_gong.minor_stars,
        ...sanFangSiZheng.dui_gong.minor_stars,
        ...sanFangSiZheng.san_he_1.minor_stars,
        ...sanFangSiZheng.san_he_2.minor_stars,
      ].filter((s) => s.category === "liu_sha"),
    },
    palaces,
  };
}

function main() {
  let rawInput = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => {
    rawInput += chunk;
  });
  process.stdin.on("end", () => {
    try {
      const payload = JSON.parse(rawInput || "{}");
      const solarDate = payload.solar_date;
      const timeStr = payload.time_str || "12:00";
      const longitude = payload.longitude !== undefined ? payload.longitude : 120.0;
      const gender = payload.gender === "female" ? "female" : "male";

      const tst = computeTrueSolarTime(solarDate, timeStr, longitude);
      const bazi = buildBazi(tst, gender);
      const ziwei = buildZiwei(tst, gender);

      const output = {
        true_solar_time_info: tst,
        bazi,
        ziwei,
      };
      process.stdout.write(JSON.stringify(output));
    } catch (err) {
      process.stderr.write(String(err && err.stack ? err.stack : err));
      process.exit(1);
    }
  });
}

main();
