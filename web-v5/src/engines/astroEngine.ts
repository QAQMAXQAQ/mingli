import type { DstPreference } from "../types";
import { getDeviceToday } from "../utils/dateTime";
import { requireResolvedLocalDateTimeToUtc } from "../utils/timezoneUtils";
import { computeFullGeocentricSnapshot, normalizeDeg } from "./astronomy/ephemerisEngine";

const TROPICAL_SIGNS = [
  { name: "白羊座", sym: "♈", element: "火", modality: "开创", ruler: "火星", color: "#c83e37" },
  { name: "金牛座", sym: "♉", element: "土", modality: "固定", ruler: "金星", color: "#a67532" },
  { name: "双子座", sym: "♊", element: "风", modality: "变动", ruler: "水星", color: "#c9921a" },
  { name: "巨蟹座", sym: "♋", element: "水", modality: "开创", ruler: "月亮", color: "#2665a8" },
  { name: "狮子座", sym: "♌", element: "火", modality: "固定", ruler: "太阳", color: "#c83e37" },
  { name: "处女座", sym: "♍", element: "土", modality: "变动", ruler: "水星", color: "#a67532" },
  { name: "天秤座", sym: "♎", element: "风", modality: "开创", ruler: "金星", color: "#c9921a" },
  { name: "天蝎座", sym: "♏", element: "水", modality: "固定", ruler: "冥王星", color: "#2665a8" },
  { name: "射手座", sym: "♐", element: "火", modality: "变动", ruler: "木星", color: "#c83e37" },
  { name: "摩羯座", sym: "♑", element: "土", modality: "开创", ruler: "土星", color: "#a67532" },
  { name: "水瓶座", sym: "♒", element: "风", modality: "固定", ruler: "天王星", color: "#c9921a" },
  { name: "双鱼座", sym: "♓", element: "水", modality: "变动", ruler: "海王星", color: "#2665a8" },
];

const HOUSE_THEMES = [
  "命宫 · 自我形象与人生底色",
  "财帛宫 · 正财收入与价值观",
  "兄弟宫 · 沟通学习与短途出行",
  "田宅宫 · 原生家庭与内在根基",
  "子女宫 · 恋爱创意与才华表达",
  "奴仆宫 · 日常工作与身心健康",
  "夫妻宫 · 伴侣关系与重要合伙",
  "疾厄宫 · 偏财资源与深度蜕变",
  "迁移宫 · 远行深造与高阶视野",
  "官禄宫 · 事业成就与社会地位",
  "福德宫 · 人脉社群与长远愿景",
  "玄秘宫 · 潜意识沉淀与隐秘贵人",
];

// 古典庙旺落陷简表
const DIGNITY_TABLE: Record<string, { domicile: string[]; exaltation: string[]; detriment: string[]; fall: string[] }> = {
  太阳: { domicile: ["狮子座"], exaltation: ["白羊座"], detriment: ["水瓶座"], fall: ["天秤座"] },
  月亮: { domicile: ["巨蟹座"], exaltation: ["金牛座"], detriment: ["摩羯座"], fall: ["天蝎座"] },
  水星: { domicile: ["双子座", "处女座"], exaltation: ["处女座"], detriment: ["射手座", "双鱼座"], fall: ["双鱼座"] },
  金星: { domicile: ["金牛座", "天秤座"], exaltation: ["双鱼座"], detriment: ["天蝎座", "白羊座"], fall: ["处女座"] },
  火星: { domicile: ["白羊座", "天蝎座"], exaltation: ["摩羯座"], detriment: ["天秤座", "金牛座"], fall: ["巨蟹座"] },
  木星: { domicile: ["射手座", "双鱼座"], exaltation: ["巨蟹座"], detriment: ["双子座", "处女座"], fall: ["摩羯座"] },
  土星: { domicile: ["摩羯座", "水瓶座"], exaltation: ["天秤座"], detriment: ["巨蟹座", "狮子座"], fall: ["白羊座"] },
  天王星: { domicile: ["水瓶座"], exaltation: ["天蝎座"], detriment: ["狮子座"], fall: ["金牛座"] },
  海王星: { domicile: ["双鱼座"], exaltation: ["巨蟹座"], detriment: ["处女座"], fall: ["摩羯座"] },
  冥王星: { domicile: ["天蝎座"], exaltation: ["白羊座"], detriment: ["金牛座"], fall: ["天秤座"] },
};

function getDignity(planetName: string, signName: string): string {
  const row = DIGNITY_TABLE[planetName];
  if (!row) return "平";
  if (row.domicile.includes(signName)) return "入庙";
  if (row.exaltation.includes(signName)) return "耀升";
  if (row.detriment.includes(signName)) return "失势";
  if (row.fall.includes(signName)) return "落陷";
  return "平";
}

export interface AstroPlanet {
  id: string;
  name: string;
  sym: string;
  longitude: number;
  sign: string;
  signSym: string;
  element: string;
  modality: string;
  degree: number;
  house: number;
  dignity: string;
  retrograde?: boolean;
}

export interface AstroHouse {
  house: number;
  sign: string;
  signSym: string;
  ruler: string;
  theme: string;
  planets: string[];
}

export interface AstroAspect {
  p1: string;
  p2: string;
  type: "合相" | "六合" | "刑相" | "拱相" | "冲相";
  angle: number;
  orb: number;
  color: string;
  nature: string;
  lon1: number;
  lon2: number;
}

function mod360(x: number): number {
  return ((x % 360) + 360) % 360;
}

function computePlanets(utcMs: number, lat: number, lon: number) {
  const snap = computeFullGeocentricSnapshot(utcMs, lat, lon);
  const ascLon = snap.ascendantDeg;
  const mcLon = snap.mcDeg;
  const defs: Array<{ id: string; name: string; sym: string; lon: number; retrograde?: boolean }> = [
    { id: "sun", name: "太阳", sym: "☉", lon: snap.sun.longitudeDeg, retrograde: false },
    { id: "moon", name: "月亮", sym: "☽", lon: snap.moon.longitudeDeg, retrograde: false },
    { id: "mercury", name: "水星", sym: "☿", lon: snap.mercury.longitudeDeg, retrograde: snap.mercury.retrograde },
    { id: "venus", name: "金星", sym: "♀", lon: snap.venus.longitudeDeg, retrograde: snap.venus.retrograde },
    { id: "mars", name: "火星", sym: "♂", lon: snap.mars.longitudeDeg, retrograde: snap.mars.retrograde },
    { id: "jupiter", name: "木星", sym: "♃", lon: snap.jupiter.longitudeDeg, retrograde: snap.jupiter.retrograde },
    { id: "saturn", name: "土星", sym: "♄", lon: snap.saturn.longitudeDeg, retrograde: snap.saturn.retrograde },
    { id: "uranus", name: "天王星", sym: "♅", lon: snap.uranus.longitudeDeg, retrograde: snap.uranus.retrograde },
    { id: "neptune", name: "海王星", sym: "♆", lon: snap.neptune.longitudeDeg, retrograde: snap.neptune.retrograde },
    { id: "pluto", name: "冥王星", sym: "♇", lon: snap.pluto.longitudeDeg, retrograde: snap.pluto.retrograde },
    { id: "north_node", name: "北交点", sym: "☊", lon: snap.meanNode, retrograde: true },
    { id: "asc", name: "上升点", sym: "AC", lon: ascLon },
    { id: "mc", name: "中天", sym: "MC", lon: mcLon },
  ];

  // Whole-sign house system (古典整宫制): 1st house = Ascendant's entire zodiac sign
  const ascSignIdx = Math.floor(ascLon / 30) % 12;

  const planets: AstroPlanet[] = defs.map((p) => {
    const sIdx = Math.floor(p.lon / 30) % 12;
    const sign = TROPICAL_SIGNS[sIdx];
    const house = p.id === "asc" ? 1 : ((sIdx - ascSignIdx + 12) % 12) + 1;
    return {
      id: p.id,
      name: p.name,
      sym: p.sym,
      longitude: Number(p.lon.toFixed(2)),
      sign: sign.name,
      signSym: sign.sym,
      element: sign.element,
      modality: sign.modality,
      degree: Number((p.lon % 30).toFixed(1)),
      house,
      dignity: getDignity(p.name, sign.name),
      ...(p.retrograde !== undefined ? { retrograde: p.retrograde } : {}),
    };
  });

  const houses: AstroHouse[] = Array.from({ length: 12 }, (_, idx) => {
    const signIdx = (ascSignIdx + idx) % 12;
    const sign = TROPICAL_SIGNS[signIdx];
    const inHouse = planets
      .filter((pl) => pl.house === idx + 1 && pl.id !== "asc" && pl.id !== "mc")
      .map((pl) => `${pl.sym}${pl.name}${pl.retrograde ? "(逆)" : ""}`);
    return {
      house: idx + 1,
      sign: sign.name,
      signSym: sign.sym,
      ruler: sign.ruler,
      theme: HOUSE_THEMES[idx],
      planets: inHouse,
    };
  });

  return { ascLon, mcLon, polarClamped: snap.polarClamped, planets, houses };
}

function calcAspects(listA: AstroPlanet[], listB: AstroPlanet[], sameList: boolean): AstroAspect[] {
  const aspectDefs: Array<{ type: AstroAspect["type"]; angle: number; orb: number; color: string; nature: string }> = [
    { type: "合相", angle: 0, orb: 7, color: "#a67532", nature: "能量聚焦融合" },
    { type: "六合", angle: 60, orb: 5, color: "#2e7d47", nature: "顺畅机会助力" },
    { type: "刑相", angle: 90, orb: 6, color: "#c83e37", nature: "张力突破考验" },
    { type: "拱相", angle: 120, orb: 6, color: "#2665a8", nature: "天赋和谐顺遂" },
    { type: "冲相", angle: 180, orb: 7, color: "#c83e37", nature: "对立平衡课题" },
  ];
  const res: AstroAspect[] = [];
  for (let i = 0; i < listA.length; i++) {
    const startJ = sameList ? i + 1 : 0;
    for (let j = startJ; j < listB.length; j++) {
      const diff = Math.abs(listA[i].longitude - listB[j].longitude);
      const sep = diff > 180 ? 360 - diff : diff;
      for (const def of aspectDefs) {
        const orb = Math.abs(sep - def.angle);
        if (orb <= def.orb) {
          res.push({
            p1: listA[i].name,
            p2: listB[j].name,
            type: def.type,
            angle: def.angle,
            orb: Number(orb.toFixed(1)),
            color: def.color,
            nature: def.nature,
            lon1: listA[i].longitude,
            lon2: listB[j].longitude,
          });
          break;
        }
      }
    }
  }
  return res.sort((a, b) => a.orb - b.orb).slice(0, 20);
}

export function calculateWesternAstroOffline(input: {
  solar_date: string;
  time_str: string;
  latitude?: number;
  longitude: number;
  timezone?: string;
  dst_preference?: DstPreference;
  transit_date?: string;
}) {
  const effectiveTz = input.timezone !== undefined ? input.timezone : "Asia/Shanghai";
  const latitude = input.latitude ?? 39.9042;
  const natalResolved = requireResolvedLocalDateTimeToUtc({
    solarDate: input.solar_date,
    timeStr: input.time_str || "12:00",
    timeZone: effectiveTz,
    disambiguation: input.dst_preference ?? "reject",
  });
  const { ascLon, mcLon, polarClamped, planets: natalPlanets, houses: natalHouses } = computePlanets(
    natalResolved.utcMs,
    latitude,
    input.longitude
  );
  const natalAspects = calcAspects(natalPlanets.slice(0, 10), natalPlanets.slice(0, 10), true);

  const today = input.transit_date || getDeviceToday();
  const transitResolved = requireResolvedLocalDateTimeToUtc({
    solarDate: today,
    timeStr: "12:00",
    timeZone: effectiveTz,
    disambiguation: "earlier",
  });
  const { planets: transitPlanets } = computePlanets(transitResolved.utcMs, latitude, input.longitude);
  // Map transit planets into natal whole-sign houses for accurate house transits
  const natalAscSignIdx = Math.floor(normalizeDeg(ascLon) / 30) % 12;
  const transitPlanetsInNatalHouses = transitPlanets.map((tp) => {
    const sIdx = Math.floor(normalizeDeg(tp.longitude) / 30) % 12;
    return { ...tp, house: ((sIdx - natalAscSignIdx + 12) % 12) + 1 };
  });
  const transitAspects = calcAspects(transitPlanetsInNatalHouses.slice(0, 7), natalPlanets.slice(0, 10), false);

  const core10 = natalPlanets.slice(0, 10);
  const elementCounts = ["火", "土", "风", "水"].map((el) => ({
    element: el,
    count: core10.filter((p) => p.element === el).length,
  }));
  const modalityCounts = ["开创", "固定", "变动"].map((mod) => ({
    modality: mod,
    count: core10.filter((p) => p.modality === mod).length,
  }));

  const sun = natalPlanets[0];
  const moon = natalPlanets[1];
  const asc = natalPlanets.find((p) => p.id === "asc")!;
  const mc = natalPlanets.find((p) => p.id === "mc")!;
  const tMoon = transitPlanetsInNatalHouses[1];

  const data = {
    school: "western-astro",
    ephemeris_engine: "astronomy_engine_vsop87d_elp2000_offline",
    house_system: "Whole Sign（整宫制）",
    birth: {
      solar_date: input.solar_date,
      time_str: input.time_str,
      latitude,
      longitude: input.longitude,
      timezone: effectiveTz,
      utc_iso: natalResolved.utcIso,
    },
    transit_date: today,
    asc_longitude: Number(ascLon.toFixed(2)),
    mc_longitude: Number(mcLon.toFixed(2)),
    ...(polarClamped ? { polar_warning: "高纬极区（|纬度|>66.5°）上升点按 ±66.5° 边界保护估算" } : {}),
    natal_planets: natalPlanets,
    natal_houses: natalHouses,
    natal_aspects: natalAspects,
    transit_planets: transitPlanetsInNatalHouses,
    transit_aspects: transitAspects,
    elements: elementCounts,
    modalities: modalityCounts,
  };

  const md = [
    "## 离线西洋占星 · 本命与流日行运详盘",
    "",
    `- **核心四轴与三巨头**：太阳 **${sun.sign} ${sun.degree}°**（第${sun.house}宫·${sun.dignity}） · 月亮 **${moon.sign} ${moon.degree}°**（第${moon.house}宫·${moon.dignity}） · 上升 **${asc.sign} ${asc.degree}°** · 中天 **${mc.sign} ${mc.degree}°**`,
    `- **四元素分布**：${elementCounts.map((e) => `${e.element}${e.count}`).join(" / ")} ｜ **三模式**：${modalityCounts.map((m) => `${m.modality}${m.count}`).join(" / ")}`,
    `- **当日流日行运（${today}）**：行运月亮落 **${tMoon.sign}**（过境本命第 **${tMoon.house}** 宫）`,
    `- **主要流日相位**：${transitAspects.slice(0, 5).map((a) => `行运${a.p1}${a.type}本命${a.p2}(容许${a.orb}°)`).join("；") || "当日相位平和"}`,
    "",
    "> 上方已生成含十大行星、北交点、上升/中天、12 宫位宫头与完整相位表的详盘，点击任意星体或相位可追溯《四书》与古典占星出处。",
  ].join("\n");

  return { contextJson: data, offlineMarkdown: md };
}

export { TROPICAL_SIGNS };
