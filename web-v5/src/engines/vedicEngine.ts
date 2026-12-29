import type { DstPreference } from "../types";
import { requireResolvedLocalDateTimeToUtc } from "../utils/timezoneUtils";
import { computeFullGeocentricSnapshot } from "./astronomy/ephemerisEngine";

const SIGNS = [
  "Aries (白羊)", "Taurus (金牛)", "Gemini (双子)", "Cancer (巨蟹)",
  "Leo (狮子)", "Virgo (处女)", "Libra (天秤)", "Scorpio (天蝎)",
  "Sagittarius (射手)", "Capricorn (摩羯)", "Aquarius (水瓶)", "Pisces (双鱼)",
];

const NAKSHATRAS = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra",
  "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni",
  "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha",
  "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta",
  "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati",
];

const DASHA_LORDS = [
  { lord: "Ketu (计都)", years: 7 },
  { lord: "Venus (金星)", years: 20 },
  { lord: "Sun (太阳)", years: 6 },
  { lord: "Moon (月亮)", years: 10 },
  { lord: "Mars (火星)", years: 7 },
  { lord: "Rahu (罗睺)", years: 18 },
  { lord: "Jupiter (木星)", years: 16 },
  { lord: "Saturn (土星)", years: 19 },
  { lord: "Mercury (水星)", years: 17 },
];

function mod360(x: number): number {
  return ((x % 360) + 360) % 360;
}

function formatSidereal(deg: number) {
  const d = mod360(deg);
  const signIdx = Math.floor(d / 30) % 12;
  const nakSpan = 360 / 27;
  const nakIdx = Math.floor(d / nakSpan) % 27;
  const pada = Math.floor((d % nakSpan) / (nakSpan / 4)) + 1;
  // Navamsa D9 sign
  const navIdx = Math.floor(d / (30 / 9)) % 12;
  return {
    longitude: Number(d.toFixed(2)),
    sign: SIGNS[signIdx],
    degree_in_sign: Number((d % 30).toFixed(2)),
    nakshatra: NAKSHATRAS[nakIdx],
    pada,
    d9_navamsa: SIGNS[navIdx],
  };
}

export interface VedicBirthInput {
  solar_date: string;
  time_str: string;
  latitude: number;
  longitude: number;
  timezone: string;
  dst_preference?: DstPreference;
}

export function calculateVedicChartOffline(input: VedicBirthInput) {
  const resolved = requireResolvedLocalDateTimeToUtc({
    solarDate: input.solar_date,
    timeStr: input.time_str,
    timeZone: input.timezone,
    disambiguation: input.dst_preference ?? "reject",
  });
  const { year: y, month: m, day: d } = resolved.wallParts;
  const snap = computeFullGeocentricSnapshot(resolved.utcMs, input.latitude, input.longitude);

  // Lahiri Chitrapaksha Ayanamsa (IAE / Swiss Ephemeris SE_SIDM_LAHIRI model)
  const ayanamsa = snap.lahiriAyanamsaDeg;

  // High-precision geocentric sidereal planetary positions (Meeus VSOP87D + ELP-2000/82 + Astronomy Engine)
  const sun = formatSidereal(snap.sun.longitudeDeg - ayanamsa);
  const moon = formatSidereal(snap.moon.longitudeDeg - ayanamsa);
  const mars = { ...formatSidereal(snap.mars.longitudeDeg - ayanamsa), retrograde: snap.mars.retrograde };
  const mercury = { ...formatSidereal(snap.mercury.longitudeDeg - ayanamsa), retrograde: snap.mercury.retrograde };
  const jupiter = { ...formatSidereal(snap.jupiter.longitudeDeg - ayanamsa), retrograde: snap.jupiter.retrograde };
  const venus = { ...formatSidereal(snap.venus.longitudeDeg - ayanamsa), retrograde: snap.venus.retrograde };
  const saturn = { ...formatSidereal(snap.saturn.longitudeDeg - ayanamsa), retrograde: snap.saturn.retrograde };
  // Standard Parashara Vedic convention: Mean Lunar Node (Rahu) & South Node (Ketu)
  const rahu = { ...formatSidereal(snap.meanNode - ayanamsa), retrograde: true };
  const ketu = { ...formatSidereal(rahu.longitude + 180), retrograde: true };
  // Exact spherical-trigonometry sidereal Ascendant (Lagna) using real latitude & obliquity
  const lagna = formatSidereal(snap.ascendantDeg - ayanamsa);

  // Vimshottari Mahadasha sequence from exact Moon Nakshatra
  const nakSpan = 360 / 27;
  const moonNakIdx = Math.floor(moon.longitude / nakSpan) % 27;
  const fractionLeft = 1 - (moon.longitude % nakSpan) / nakSpan;
  const startLordIdx = moonNakIdx % 9;
  const dashas: Array<{ lord: string; start_year: number; end_year: number }> = [];
  let cursorYear = y + (m - 1) / 12 + d / 365.25;
  for (let i = 0; i < 9; i++) {
    const item = DASHA_LORDS[(startLordIdx + i) % 9];
    const span = i === 0 ? item.years * fractionLeft : item.years;
    dashas.push({
      lord: item.lord,
      start_year: Math.floor(cursorYear),
      end_year: Math.floor(cursorYear + span),
    });
    cursorYear += span;
  }

  const chart = {
    engine: "local_lahiri_sidereal_astronomy_engine_meeus",
    ayanamsa_model: "Lahiri Chitrapaksha (IAE / SE_SIDM_LAHIRI)",
    node_mode: "Mean Node (Parashara)",
    birth: { ...input, utc_iso: resolved.utcIso },
    ayanamsa_lahiri_deg: Number(ayanamsa.toFixed(3)),
    lagna_ascendant: lagna,
    planets: { sun, moon, mars, mercury, jupiter, venus, saturn, rahu, ketu },
    vimshottari_dasha: dashas,
  };

  const md = [
    "## 离线吠陀恒星黄道排盘（Lahiri Ayanamsa）",
    "",
    `- **上升点（Lagna）**：**${lagna.sign}** ${lagna.degree_in_sign}°（${lagna.nakshatra} Pada ${lagna.pada} · D9: ${lagna.d9_navamsa}）`,
    `- **太阳（Surya）**：${sun.sign} ${sun.degree_in_sign}°（${sun.nakshatra}）`,
    `- **月亮（Chandra）**：**${moon.sign}** ${moon.degree_in_sign}°（**${moon.nakshatra}** Pada ${moon.pada}）`,
    `- **火星 / 水星 / 木星**：${mars.sign} / ${mercury.sign} / ${jupiter.sign}`,
    `- **金星 / 土星 / 罗睺**：${venus.sign} / ${saturn.sign} / ${rahu.sign}`,
    `- **Vimshottari 大运**：${dashas.slice(0, 6).map((ds) => `${ds.lord}(${ds.start_year}-${ds.end_year})`).join(" → ")}`,
    "",
    "> 已在手机本地离线算出恒星黄道 D1/D9 与大运周期，点击下方可联网由 AI 结合吠陀门派规则详断。",
  ].join("\n");

  return { chart, offlineMarkdown: md };
}
