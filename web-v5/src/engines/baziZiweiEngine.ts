import { astro } from "iztro";
import { Solar } from "lunar-javascript";

function equationOfTimeMinutes(dayOfYear: number): number {
  const b = (2 * Math.PI * (dayOfYear - 81)) / 364;
  return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
}

function getDayOfYear(year: number, month: number, day: number): number {
  const start = Date.UTC(year, 0, 0);
  const current = Date.UTC(year, month - 1, day);
  return Math.floor((current - start) / 86400000);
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
  gender: "male" | "female";
  use_true_solar_time?: boolean;
}

export function calculateBaziZiweiOffline(input: BaziZiweiInput) {
  const [year, month, day] = input.solar_date.split("-").map(Number);
  const tParts = input.time_str.split(":").map(Number);
  const hour = tParts[0] || 0;
  const minute = tParts[1] || 0;
  const second = tParts[2] || 0;
  const longitude = input.longitude ?? 120.0;
  const useTst = input.use_true_solar_time !== false;

  const dayOfYear = getDayOfYear(year, month, day);
  const lonOffsetMin = (longitude - 120.0) * 4.0;
  const eotMin = equationOfTimeMinutes(dayOfYear);
  const totalOffsetMin = useTst ? lonOffsetMin + eotMin : 0;

  const baseMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const tst = new Date(baseMs + Math.round(totalOffsetMin * 60000));

  const tstYear = tst.getUTCFullYear();
  const tstMonth = tst.getUTCMonth() + 1;
  const tstDay = tst.getUTCDate();
  const tstHour = tst.getUTCHours();
  const tstMinute = tst.getUTCMinutes();
  const tstSecond = tst.getUTCSeconds();
  const pad = (n: number) => String(n).padStart(2, "0");

  let shichenIndex: number;
  if (tstHour === 0) shichenIndex = 0;
  else if (tstHour === 23) shichenIndex = 12;
  else shichenIndex = Math.floor((tstHour + 1) / 2);

  const tstInfo = {
    clock_datetime: `${input.solar_date} ${pad(hour)}:${pad(minute)}:${pad(second)}`,
    longitude,
    use_true_solar_time: useTst,
    total_offset_minutes: Number(totalOffsetMin.toFixed(2)),
    true_solar_date: `${tstYear}-${pad(tstMonth)}-${pad(tstDay)}`,
    true_solar_time: `${pad(tstHour)}:${pad(tstMinute)}:${pad(tstSecond)}`,
    shichen_index: shichenIndex,
  };

  const solar = Solar.fromYmdHms(tstYear, tstMonth, tstDay, tstHour, tstMinute, tstSecond);
  const lunar = solar.getLunar();
  const ec = lunar.getEightChar();
  const yun = ec.getYun(input.gender === "male" ? 1 : 0);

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

  const pillars = {
    year: {
      gan_zhi: ec.getYear(), gan: ec.getYearGan(), zhi: ec.getYearZhi(),
      wu_xing: ec.getYearWuXing(), na_yin: ec.getYearNaYin(),
      shi_shen_gan: ec.getYearShiShenGan(), shi_shen_zhi: ec.getYearShiShenZhi(),
      hide_gan: ec.getYearHideGan(), di_shi: ec.getYearDiShi(), xun_kong: ec.getYearXunKong(),
    },
    month: {
      gan_zhi: ec.getMonth(), gan: ec.getMonthGan(), zhi: ec.getMonthZhi(),
      wu_xing: ec.getMonthWuXing(), na_yin: ec.getMonthNaYin(),
      shi_shen_gan: ec.getMonthShiShenGan(), shi_shen_zhi: ec.getMonthShiShenZhi(),
      hide_gan: ec.getMonthHideGan(), di_shi: ec.getMonthDiShi(), xun_kong: ec.getMonthXunKong(),
    },
    day: {
      gan_zhi: ec.getDay(), gan: ec.getDayGan(), zhi: ec.getDayZhi(),
      wu_xing: ec.getDayWuXing(), na_yin: ec.getDayNaYin(),
      shi_shen_gan: input.gender === "male" ? "元男" : "元女", shi_shen_zhi: ec.getDayShiShenZhi(),
      hide_gan: ec.getDayHideGan(), di_shi: ec.getDayDiShi(), xun_kong: ec.getDayXunKong(),
    },
    hour: {
      gan_zhi: ec.getTime(), gan: ec.getTimeGan(), zhi: ec.getTimeZhi(),
      wu_xing: ec.getTimeWuXing(), na_yin: ec.getTimeNaYin(),
      shi_shen_gan: ec.getTimeShiShenGan(), shi_shen_zhi: ec.getTimeShiShenZhi(),
      hide_gan: ec.getTimeHideGan(), di_shi: ec.getTimeDiShi(), xun_kong: ec.getTimeXunKong(),
    },
  };

  const relations = computeGanZhiRelations(
    [pillars.year.gan, pillars.month.gan, pillars.day.gan, pillars.hour.gan],
    [pillars.year.zhi, pillars.month.zhi, pillars.day.zhi, pillars.hour.zhi]
  );

  const bazi = {
    solar_date_tst: tstInfo.true_solar_date,
    solar_time_tst: tstInfo.true_solar_time,
    lunar_date: `${lunar.getYearInChinese()}年${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
    zodiac: lunar.getYearShengXiao(),
    day_master: ec.getDayGan(),
    pillars,
    relations,
    tai_yuan: ec.getTaiYuan(),
    ming_gong: ec.getMingGong(),
    shen_gong: ec.getShenGong(),
    da_yun: daYun,
  };

  // Ziwei via iztro
  const genderZh = input.gender === "male" ? "男" : "女";
  const astrolabe = astro.bySolar(tstInfo.true_solar_date, shichenIndex, genderZh, true, "zh-CN");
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
