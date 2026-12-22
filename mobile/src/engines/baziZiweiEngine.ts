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

export interface BaziZiweiInput {
  solar_date: string; // YYYY-MM-DD
  time_str: string; // HH:MM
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

  // 1. Bazi via lunar-javascript
  const solar = Solar.fromYmdHms(tstYear, tstMonth, tstDay, tstHour, tstMinute, tstSecond);
  const lunar = solar.getLunar();
  const ec = lunar.getEightChar();
  const yun = ec.getYun(input.gender === "male" ? 1 : 0);
  const daYun: Array<{ start_year: number; end_year: number; start_age: number; gan_zhi: string }> = yun
    .getDaYun()
    .slice(0, 8)
    .map((dy: any) => ({
      start_year: dy.getStartYear(),
      end_year: dy.getEndYear(),
      start_age: dy.getStartAge(),
      gan_zhi: dy.getGanZhi() || "童限",
    }));

  const bazi = {
    solar_date_tst: tstInfo.true_solar_date,
    solar_time_tst: tstInfo.true_solar_time,
    lunar_date: `${lunar.getYearInChinese()}年${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
    zodiac: lunar.getYearShengXiao(),
    day_master: ec.getDayGan(),
    pillars: {
      year: { gan_zhi: ec.getYear(), wu_xing: ec.getYearWuXing(), na_yin: ec.getYearNaYin(), shi_shen_gan: ec.getYearShiShenGan(), hide_gan: ec.getYearHideGan(), xun_kong: ec.getYearXunKong() },
      month: { gan_zhi: ec.getMonth(), wu_xing: ec.getMonthWuXing(), na_yin: ec.getMonthNaYin(), shi_shen_gan: ec.getMonthShiShenGan(), hide_gan: ec.getMonthHideGan(), xun_kong: ec.getMonthXunKong() },
      day: { gan_zhi: ec.getDay(), wu_xing: ec.getDayWuXing(), na_yin: ec.getDayNaYin(), shi_shen_gan: "日主", hide_gan: ec.getDayHideGan(), xun_kong: ec.getDayXunKong() },
      hour: { gan_zhi: ec.getTime(), wu_xing: ec.getTimeWuXing(), na_yin: ec.getTimeNaYin(), shi_shen_gan: ec.getTimeShiShenGan(), hide_gan: ec.getTimeHideGan(), xun_kong: ec.getTimeXunKong() },
    },
    tai_yuan: ec.getTaiYuan(),
    ming_gong: ec.getMingGong(),
    shen_gong: ec.getShenGong(),
    da_yun: daYun,
  };

  // 2. Ziwei via iztro
  const genderZh = input.gender === "male" ? "男" : "女";
  const astrolabe = astro.bySolar(tstInfo.true_solar_date, shichenIndex, genderZh, true, "zh-CN");
  const liuJiSet = new Set(["文昌", "文曲", "左辅", "右弼", "天魁", "天钺"]);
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

  // Human-readable offline summary Markdown
  const fourPillarsStr = `${bazi.pillars.year.gan_zhi}  ${bazi.pillars.month.gan_zhi}  ${bazi.pillars.day.gan_zhi}  ${bazi.pillars.hour.gan_zhi}`;
  const offlineMarkdown = [
    "## 离线确定性排盘结果（本地秒出）",
    "",
    `- **真太阳时**：\`${tstInfo.true_solar_date} ${tstInfo.true_solar_time}\`（较时钟偏移 ${tstInfo.total_offset_minutes} 分钟）`,
    `- **农历**：${bazi.lunar_date}（生肖：${bazi.zodiac}）`,
    `- **八字四柱**：\`${fourPillarsStr}\`（日主：**${bazi.day_master}**）`,
    `- **纳音**：${bazi.pillars.year.na_yin} / ${bazi.pillars.month.na_yin} / ${bazi.pillars.day.na_yin} / ${bazi.pillars.hour.na_yin}`,
    `- **紫微五行局**：${ziwei.five_elements_class}（命主 ${ziwei.soul_star} · 身主 ${ziwei.body_star}）`,
    `- **紫微命宫**：${ziwei.ming_palace}`,
    `- **三方四正主星**：${ziwei.san_fang_si_zheng.major_stars.join("、") || "无"}`,
    `- **生年四化**：${birthMutagens.map((m) => `${m.star}${m.mutagen}(${m.palace})`).join("、")}`,
    `- **大运排布**：${daYun.slice(1, 7).map((d) => `${d.start_age}岁 ${d.gan_zhi}`).join(" → ")}`,
    "",
    "> 已在手机本地离线完成排盘。点击下方 **「一键联网 AI 深度解读」** 可调用 DeepSeek / Gemini 结合完整门派规则做深度分析与多轮追问。",
  ].join("\n");

  return {
    contextJson: { true_solar_time_info: tstInfo, bazi, ziwei },
    offlineMarkdown,
  };
}
