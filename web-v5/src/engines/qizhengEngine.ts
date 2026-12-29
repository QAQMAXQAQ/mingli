import type { DstPreference } from "../types";
import { requireResolvedLocalDateTimeToUtc } from "../utils/timezoneUtils";
import { computeFullGeocentricSnapshot, utcMsToJdUt } from "./astronomy/ephemerisEngine";

const MANSIONS_28 = [
  "角木蛟", "亢金龙", "氐土貉", "房日兔", "心月狐", "尾火虎", "箕水豹",
  "斗木獬", "牛金牛", "女土蝠", "虚日鼠", "危月燕", "室火猪", "壁水貐",
  "奎木狼", "娄金狗", "胃土雉", "昴日鸡", "毕月乌", "觜火猴", "参水猿",
  "井木犴", "鬼金羊", "柳土獐", "星日马", "张月鹿", "翼火蛇", "轸水蚓",
];

const PALACES_12 = ["命宫", "财帛", "兄弟", "田宅", "男女", "奴仆", "夫妻", "疾厄", "迁移", "官禄", "福德", "相貌"];
const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

function mod360(x: number): number {
  return ((x % 360) + 360) % 360;
}

export function calculateQizhengOffline(input: {
  solar_date: string;
  time_str: string;
  latitude?: number;
  longitude: number;
  timezone?: string;
  dst_preference?: DstPreference;
}) {
  const effectiveTz = input.timezone !== undefined ? input.timezone : "Asia/Shanghai";
  const latitude = input.latitude ?? 39.9042;
  const resolved = requireResolvedLocalDateTimeToUtc({
    solarDate: input.solar_date,
    timeStr: input.time_str || "12:00",
    timeZone: effectiveTz,
    disambiguation: input.dst_preference ?? "reject",
  });
  const snap = computeFullGeocentricSnapshot(resolved.utcMs, latitude, input.longitude);
  const days = utcMsToJdUt(resolved.utcMs) - 2451545.0;

  // Exact astronomical Ascendant for 立命宫位 (现代天文上升安命口径，含真实纬度与黄赤交角)
  const mingLon = snap.ascendantDeg;
  const mingBranchIdx = Math.floor(mingLon / 30) % 12;

  const bodies = [
    { name: "太阳", short: "日", lon: snap.sun.longitudeDeg, color: "#c83e37", retrograde: false },
    { name: "太阴", short: "月", lon: snap.moon.longitudeDeg, color: "#2665a8", retrograde: false },
    { name: "岁星(木)", short: "木", lon: snap.jupiter.longitudeDeg, color: "#2e7d47", retrograde: snap.jupiter.retrograde },
    { name: "荧惑(火)", short: "火", lon: snap.mars.longitudeDeg, color: "#c83e37", retrograde: snap.mars.retrograde },
    { name: "镇星(土)", short: "土", lon: snap.saturn.longitudeDeg, color: "#a67532", retrograde: snap.saturn.retrograde },
    { name: "太白(金)", short: "金", lon: snap.venus.longitudeDeg, color: "#c9921a", retrograde: snap.venus.retrograde },
    { name: "辰星(水)", short: "水", lon: snap.mercury.longitudeDeg, color: "#2665a8", retrograde: snap.mercury.retrograde },
    { name: "罗睺", short: "罗", lon: snap.meanNode, color: "#7a3e9d", retrograde: true },
    { name: "计都", short: "计", lon: mod360(snap.meanNode + 180), color: "#7a3e9d", retrograde: true },
    // 紫气（虚星，依果老星宗 28 年周天传统历元推算）；月孛（月球远地点，Meeus Ch.47 精确平远地点）
    { name: "紫气", short: "炁", lon: mod360(10 + (days / 365.25) * (360 / 28)), color: "#2e7d47", retrograde: false },
    { name: "月孛", short: "孛", lon: snap.meanApogee, color: "#6e685f", retrograde: false },
  ].map((b) => {
    const mIdx = Math.floor(b.lon / (360 / 28)) % 28;
    const branchIdx = Math.floor(b.lon / 30) % 12;
    const palaceIdx = (branchIdx - mingBranchIdx + 12) % 12;
    return {
      ...b,
      longitude: Number(b.lon.toFixed(1)),
      mansion: MANSIONS_28[mIdx],
      branch: BRANCHES[branchIdx],
      palace: PALACES_12[palaceIdx],
    };
  });

  const data = {
    school: "qizheng-siyu",
    ephemeris_engine: "astronomy_engine_vsop87d_elp2000_offline",
    ascendant_rule: "天文实测上升安命（回归黄道等分十二宫与二十八宿均分参考；紫气按传统28年周天推演，月孛按Meeus月球远地点）",
    birth: { ...input, latitude, timezone: effectiveTz, utc_iso: resolved.utcIso },
    ming_branch: BRANCHES[mingBranchIdx],
    ming_mansion: MANSIONS_28[Math.floor(mingLon / (360 / 28)) % 28],
    eleven_bodies: bodies,
  };

  const md = [
    "## 离线七政四余星盘（果老星宗体系）",
    "",
    `- **立命宫位**：**${data.ming_branch}宫**（入宿：**${data.ming_mansion}**）`,
    `- **七政落宫**：${bodies.slice(0, 7).map((b) => `${b.short}在${b.palace}(${b.mansion})`).join(" · ")}`,
    `- **四余落宫**：${bodies.slice(7).map((b) => `${b.short}在${b.palace}(${b.mansion})`).join(" · ")}`,
    "",
    "> 已在手机本地绘出七政四余同心圆星盘（外圈二十八宿 / 中圈十二宫 / 内圈十一曜），点击上方「一键生成 AI 提示词」或「AI 深度解读」可按《果老星宗》展开恩用仇难因果推演。",
  ].join("\n");

  return { contextJson: data, offlineMarkdown: md };
}

export { MANSIONS_28, PALACES_12, BRANCHES };
