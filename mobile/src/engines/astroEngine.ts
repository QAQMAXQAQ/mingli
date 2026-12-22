const TROPICAL_SIGNS = [
  { name: "白羊座", sym: "♈", element: "火", color: "#c83e37" },
  { name: "金牛座", sym: "♉", element: "土", color: "#a67532" },
  { name: "双子座", sym: "♊", element: "风", color: "#c9921a" },
  { name: "巨蟹座", sym: "♋", element: "水", color: "#2665a8" },
  { name: "狮子座", sym: "♌", element: "火", color: "#c83e37" },
  { name: "处女座", sym: "♍", element: "土", color: "#a67532" },
  { name: "天秤座", sym: "♎", element: "风", color: "#c9921a" },
  { name: "天蝎座", sym: "♏", element: "水", color: "#2665a8" },
  { name: "射手座", sym: "♐", element: "火", color: "#c83e37" },
  { name: "摩羯座", sym: "♑", element: "土", color: "#a67532" },
  { name: "水瓶座", sym: "♒", element: "风", color: "#c9921a" },
  { name: "双鱼座", sym: "♓", element: "水", color: "#2665a8" },
];

export interface AstroPlanet {
  id: string;
  name: string;
  sym: string;
  longitude: number;
  sign: string;
  signSym: string;
  element: string;
  degree: number;
  house: number;
}

export interface AstroAspect {
  p1: string;
  p2: string;
  type: "合相" | "六合" | "刑相" | "拱相" | "冲相";
  angle: number;
  orb: number;
  color: string;
  lon1: number;
  lon2: number;
}

function mod360(x: number): number {
  return ((x % 360) + 360) % 360;
}

function toJulianDaysSinceJ2000(dateStr: string, timeStr: string, tzOffset = 8): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = timeStr.split(":").map(Number);
  const utcH = (hh || 0) + (mm || 0) / 60 - tzOffset;
  const a = Math.floor((14 - m) / 12);
  const y2 = y + 4800 - a;
  const m2 = m + 12 * a - 3;
  const jdn = d + Math.floor((153 * m2 + 2) / 5) + 365 * y2 + Math.floor(y2 / 4) - Math.floor(y2 / 100) + Math.floor(y2 / 400) - 32045;
  return jdn + (utcH - 12) / 24 - 2451545.0;
}

function computePlanets(days: number, lon: number) {
  const ascLon = mod360(280.46061837 + 360.98564736629 * days + lon);
  const defs = [
    { id: "sun", name: "太阳", sym: "☉", lon: mod360(280.460 + 0.9856474 * days) },
    { id: "moon", name: "月亮", sym: "☽", lon: mod360(218.316 + 13.176396 * days) },
    { id: "mercury", name: "水星", sym: "☿", lon: mod360(252.251 + 4.092334 * days) },
    { id: "venus", name: "金星", sym: "♀", lon: mod360(181.980 + 1.602130 * days) },
    { id: "mars", name: "火星", sym: "♂", lon: mod360(355.433 + 0.524033 * days) },
    { id: "jupiter", name: "木星", sym: "♃", lon: mod360(34.351 + 0.083091 * days) },
    { id: "saturn", name: "土星", sym: "♄", lon: mod360(50.077 + 0.033460 * days) },
    { id: "asc", name: "上升", sym: "AC", lon: ascLon },
  ];

  const planets: AstroPlanet[] = defs.map((p) => {
    const sIdx = Math.floor(p.lon / 30) % 12;
    const sign = TROPICAL_SIGNS[sIdx];
    const house = (Math.floor(mod360(p.lon - ascLon) / 30) % 12) + 1;
    return {
      id: p.id,
      name: p.name,
      sym: p.sym,
      longitude: Number(p.lon.toFixed(2)),
      sign: sign.name,
      signSym: sign.sym,
      element: sign.element,
      degree: Number((p.lon % 30).toFixed(1)),
      house,
    };
  });

  return { ascLon, planets };
}

function calcAspects(listA: AstroPlanet[], listB: AstroPlanet[], sameList: boolean): AstroAspect[] {
  const aspectDefs: Array<{ type: AstroAspect["type"]; angle: number; orb: number; color: string }> = [
    { type: "合相", angle: 0, orb: 7, color: "#a67532" },
    { type: "六合", angle: 60, orb: 5, color: "#2e7d47" },
    { type: "刑相", angle: 90, orb: 6, color: "#c83e37" },
    { type: "拱相", angle: 120, orb: 6, color: "#2665a8" },
    { type: "冲相", angle: 180, orb: 7, color: "#c83e37" },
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
            lon1: listA[i].longitude,
            lon2: listB[j].longitude,
          });
          break;
        }
      }
    }
  }
  return res.slice(0, 14);
}

export function calculateWesternAstroOffline(input: {
  solar_date: string;
  time_str: string;
  longitude: number;
  transit_date?: string;
}) {
  const natalDays = toJulianDaysSinceJ2000(input.solar_date, input.time_str, 8);
  const { ascLon, planets: natalPlanets } = computePlanets(natalDays, input.longitude);
  const natalAspects = calcAspects(natalPlanets, natalPlanets, true);

  const today = input.transit_date || new Date().toISOString().slice(0, 10);
  const transitDays = toJulianDaysSinceJ2000(today, "12:00", 8);
  const { planets: transitPlanets } = computePlanets(transitDays, input.longitude);
  const transitAspects = calcAspects(transitPlanets.slice(0, 5), natalPlanets.slice(0, 5), false);

  const elementCounts = ["火", "土", "风", "水"].map((el) => ({
    element: el,
    count: natalPlanets.filter((p) => p.element === el).length,
  }));

  const sun = natalPlanets[0];
  const moon = natalPlanets[1];
  const asc = natalPlanets[7];
  const tMoon = transitPlanets[1];

  const data = {
    school: "western-astro",
    birth: { solar_date: input.solar_date, time_str: input.time_str, longitude: input.longitude },
    transit_date: today,
    asc_longitude: Number(ascLon.toFixed(2)),
    natal_planets: natalPlanets,
    natal_aspects: natalAspects,
    transit_planets: transitPlanets,
    transit_aspects: transitAspects,
    elements: elementCounts,
  };

  const md = [
    "## 离线西洋占星 · 本命与流日行运星盘",
    "",
    `- **核心三巨头**：太阳 **${sun.sign}**（第${sun.house}宫） · 月亮 **${moon.sign}**（第${moon.house}宫） · 上升 **${asc.sign}**`,
    `- **当日流日行运（${today}）**：行运月亮落 **${tMoon.sign}**（过境本命第 **${tMoon.house}** 宫）`,
    `- **主要流日相位**：${transitAspects.slice(0, 4).map((a) => `行运${a.p1}${a.type}本命${a.p2}(容许${a.orb}°)`).join("；") || "当日相位平和"}`,
    "",
    "> 已在手机本地离线绘出矢量圆形星盘，点击上方「一键生成 AI 提示词」或「一键联网 AI 深解」可按托勒密《四书》与《基督教占星术》展开因果推演。",
  ].join("\n");

  return { contextJson: data, offlineMarkdown: md };
}

export { TROPICAL_SIGNS };
