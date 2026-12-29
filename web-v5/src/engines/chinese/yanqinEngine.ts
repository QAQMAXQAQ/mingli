import type { DstPreference } from "../../types";
import { formatLocalDate } from "../../utils/dateTime";
import { resolveCastMoment, resolveDeviceTimeZone } from "../../utils/seededRandom";
import { isValidTimeZone } from "../../utils/timezoneUtils";
import type { EngineResult } from "./jinkoujueEngine";

export interface YanqinMansion {
  index: number; // 0..27
  name: string;
  yao: "日" | "月" | "火" | "水" | "木" | "金" | "土";
  animal: string;
  fullName: string;
  group: "东方青龙" | "北方玄武" | "西方白虎" | "南方朱雀";
  habitat: "飞禽" | "走兽" | "鳞介" | "蛰虫";
  nature: string;
}

// 二十八宿全谱（严格按角亢氐房心尾箕 / 斗牛女虚危室壁 / 奎娄胃昴毕觜参 / 井鬼柳星张翼轸顺序）
export const TWENTY_EIGHT_MANSIONS: YanqinMansion[] = [
  { index: 0, name: "角", yao: "木", animal: "蛟", fullName: "角木蛟", group: "东方青龙", habitat: "鳞介", nature: "喜水泽云雨，主生发启动" },
  { index: 1, name: "亢", yao: "金", animal: "龙", fullName: "亢金龙", group: "东方青龙", habitat: "鳞介", nature: "喜风雷高亢，主刚健变动" },
  { index: 2, name: "氐", yao: "土", animal: "貉", fullName: "氐土貉", group: "东方青龙", habitat: "走兽", nature: "喜穴居山林，主潜藏厚积" },
  { index: 3, name: "房", yao: "日", animal: "兔", fullName: "房日兔", group: "东方青龙", habitat: "走兽", nature: "喜草野明光，主敏捷机警" },
  { index: 4, name: "心", yao: "月", animal: "狐", fullName: "心月狐", group: "东方青龙", habitat: "走兽", nature: "喜夜行山谷，主多疑善谋" },
  { index: 5, name: "尾", yao: "火", animal: "虎", fullName: "尾火虎", group: "东方青龙", habitat: "走兽", nature: "喜深山密林，主威猛强断" },
  { index: 6, name: "箕", yao: "水", animal: "豹", fullName: "箕水豹", group: "东方青龙", habitat: "走兽", nature: "喜山涧草泽，主迅疾奔袭" },
  { index: 7, name: "斗", yao: "木", animal: "獬", fullName: "斗木獬", group: "北方玄武", habitat: "走兽", nature: "喜公正宽广，主辨明是非" },
  { index: 8, name: "牛", yao: "金", animal: "牛", fullName: "牛金牛", group: "北方玄武", habitat: "走兽", nature: "喜田野耕作，主勤恳负重" },
  { index: 9, name: "女", yao: "土", animal: "蝠", fullName: "女土蝠", group: "北方玄武", habitat: "飞禽", nature: "喜暮夜檐宇，主隐秘细微" },
  { index: 10, name: "虚", yao: "日", animal: "鼠", fullName: "虚日鼠", group: "北方玄武", habitat: "走兽", nature: "喜仓廪暗处，主细察积蓄" },
  { index: 11, name: "危", yao: "月", animal: "燕", fullName: "危月燕", group: "北方玄武", habitat: "飞禽", nature: "喜高空晴明，主轻捷迁徙" },
  { index: 12, name: "室", yao: "火", animal: "猪", fullName: "室火猪", group: "北方玄武", habitat: "走兽", nature: "喜圈舍丰足，主安稳享成" },
  { index: 13, name: "壁", yao: "水", animal: "貐", fullName: "壁水貐", group: "北方玄武", habitat: "走兽", nature: "喜水滨文府，主文书契约" },
  { index: 14, name: "奎", yao: "木", animal: "狼", fullName: "奎木狼", group: "西方白虎", habitat: "走兽", nature: "喜荒原集群，主进取争锋" },
  { index: 15, name: "娄", yao: "金", animal: "狗", fullName: "娄金狗", group: "西方白虎", habitat: "走兽", nature: "喜门庭守卫，主忠诚护持" },
  { index: 16, name: "胃", yao: "土", animal: "雉", fullName: "胃土雉", group: "西方白虎", habitat: "飞禽", nature: "喜丘陵田畴，主文采显露" },
  { index: 17, name: "昴", yao: "日", animal: "鸡", fullName: "昴日鸡", group: "西方白虎", habitat: "飞禽", nature: "喜清晨司鸣，主声名传讯" },
  { index: 18, name: "毕", yao: "月", animal: "乌", fullName: "毕月乌", group: "西方白虎", habitat: "飞禽", nature: "喜林梢结群，主合众消息" },
  { index: 19, name: "觜", yao: "火", animal: "猴", fullName: "觜火猴", group: "西方白虎", habitat: "走兽", nature: "喜林木攀援，主机敏多变" },
  { index: 20, name: "参", yao: "水", animal: "猿", fullName: "参水猿", group: "西方白虎", habitat: "走兽", nature: "喜深谷清泉，主智巧远谋" },
  { index: 21, name: "井", yao: "木", animal: "犴", fullName: "井木犴", group: "南方朱雀", habitat: "走兽", nature: "喜水泽草木，主通达利涉" },
  { index: 22, name: "鬼", yao: "金", animal: "羊", fullName: "鬼金羊", group: "南方朱雀", habitat: "走兽", nature: "喜山坡草场，主温和牵掣" },
  { index: 23, name: "柳", yao: "土", animal: "獐", fullName: "柳土獐", group: "南方朱雀", habitat: "走兽", nature: "喜草泽惊敏，主戒慎避险" },
  { index: 24, name: "星", yao: "日", animal: "马", fullName: "星日马", group: "南方朱雀", habitat: "走兽", nature: "喜坦途驰骋，主奔波速达" },
  { index: 25, name: "张", yao: "月", animal: "鹿", fullName: "张月鹿", group: "南方朱雀", habitat: "走兽", nature: "喜山林清泉，主禄运喜庆" },
  { index: 26, name: "翼", yao: "火", animal: "蛇", fullName: "翼火蛇", group: "南方朱雀", habitat: "蛰虫", nature: "喜草泽暖阳，主曲折潜行" },
  { index: 27, name: "轸", yao: "水", animal: "蚓", fullName: "轸水蚓", group: "南方朱雀", habitat: "蛰虫", nature: "喜湿土深耕，主低调缓进" },
];

const YAO_WX: Record<YanqinMansion["yao"], string> = {
  日: "火", 月: "水", 火: "火", 水: "水", 木: "木", 金: "金", 土: "土",
};
const WX_GEN: Record<string, string> = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
const WX_KE: Record<string, string> = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };

function yaoRelation(host: YanqinMansion, guest: YanqinMansion): string {
  const hw = YAO_WX[host.yao];
  const gw = YAO_WX[guest.yao];
  if (hw === gw) return "主客比和（势均力敌）";
  if (WX_GEN[gw] === hw) return "客生主（外援相助，利我方）";
  if (WX_GEN[hw] === gw) return "主生客（我方付出/耗力）";
  if (WX_KE[hw] === gw) return "主克客（我方占主动，可制对方）";
  if (WX_KE[gw] === hw) return "客克主（外界/对方施压，宜守避锋）";
  return "平";
}

function julianDayNumber(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

// 传统七政二十八宿值日历法（《协纪辨方书》/《御定星历考原》/通用通书，与 lunar-javascript getXiu() 严格一致）：
// 2000-01-01（周六，土曜）为「胃土雉」（index=16），每 7 日曜循环与星期严格同步（日曜=房/虚/昴/星，土曜=氐/女/胃/柳）
const REF_JDN_2000_01_01 = julianDayNumber(2000, 1, 1);
const REF_MANSION_IDX = 16; // 胃土雉 (土 = Saturday)

export function castYanqinOffline(params: {
  question: string;
  target_date?: string; // YYYY-MM-DD
  time_str?: string; // HH:MM
  timestamp?: string;
  cast_timezone?: string;
  dst_preference?: DstPreference;
}): EngineResult {
  const hasExplicitDate = params.target_date !== undefined;
  const hasExplicitTime = params.time_str !== undefined;
  const trimmedDate = params.target_date?.trim();
  const trimmedTime = params.time_str?.trim();

  if (hasExplicitDate && !trimmedDate) {
    throw new Error("演禽起课日期无效（不能为空），请填写合法 YYYY-MM-DD 公历日期。");
  }
  if (hasExplicitTime && !trimmedTime) {
    throw new Error("演禽起课时刻无效（不能为空），请填写合法 HH:MM 时刻。");
  }

  if (params.cast_timezone !== undefined && !isValidTimeZone(params.cast_timezone)) {
    throw new Error(
      `起课/起卦时区无效（${params.cast_timezone || "空"}），请选择合法 IANA 时区，严禁静默猜测。`
    );
  }
  const effectiveTz = params.cast_timezone !== undefined ? params.cast_timezone.trim() : resolveDeviceTimeZone();

  let explicitTs: string | undefined;
  if (trimmedDate && trimmedTime) {
    explicitTs = `${trimmedDate}T${trimmedTime}`;
  } else if (trimmedDate) {
    explicitTs = `${trimmedDate}T12:00`;
  } else if (trimmedTime) {
    const todayInTz = formatLocalDate(new Date(), effectiveTz);
    explicitTs = `${todayInTz}T${trimmedTime}`;
  } else if (params.timestamp !== undefined) {
    explicitTs = params.timestamp;
  }

  // Always route through unified resolveCastMoment so omitted cast_timezone matches explicit device IANA timezone,
  // rejects impossible dates / DST gaps / unresolved overlaps, and computes exact solar-term Year/Month + local Day/Hour.
  const cm = resolveCastMoment({
    timestamp: explicitTs,
    castTimezone: params.cast_timezone,
    dstPreference: params.dst_preference,
  });
  const sy = cm.year;
  const sm = cm.month;
  const sd = cm.day;
  const sh = cm.hour;
  const smin = cm.minute;
  const sizhu = cm.sizhu;
  const castTimezone = cm.castTimezone;
  const castUtcIso = cm.utcIso;

  // 1. 日禽（值日宿）
  const jdn = julianDayNumber(sy, sm, sd);
  const dayMansionIdx = ((REF_MANSION_IDX + (jdn - REF_JDN_2000_01_01)) % 28 + 28) % 28;
  const dayMansion = TWENTY_EIGHT_MANSIONS[dayMansionIdx];

  // 2. 时禽（以时支序 0=子..11=亥，按《禽星易见》顺演）
  const hourBranchIdx = Math.floor(((sh + 1) % 24) / 2); // 0..11
  const hourMansionIdx = (dayMansionIdx + hourBranchIdx) % 28;
  const hourMansion = TWENTY_EIGHT_MANSIONS[hourMansionIdx];

  // 3. 翻禽（彼我/活曜主客：以时禽对冲/顺进七曜翻出客禽，取彼我制衡）
  const fanqinIdx = (hourMansionIdx + 7) % 28;
  const fanqinMansion = TWENTY_EIGHT_MANSIONS[fanqinIdx];

  // 4. 倒将（退位伏兵/后势：以日禽退三宿观后劲）
  const daojiangIdx = (dayMansionIdx + 25) % 28;
  const daojiangMansion = TWENTY_EIGHT_MANSIONS[daojiangIdx];

  const isDaytime = sh >= 6 && sh < 18;
  const relation = yaoRelation(hourMansion, fanqinMansion);
  const dateStr = `${sy}-${String(sm).padStart(2, "0")}-${String(sd).padStart(2, "0")} ${String(sh).padStart(2, "0")}:${String(smin).padStart(2, "0")}`;

  const summaryZh = [
    `【演禽 · 二十八宿禽星课】占时：${dateStr}（${isDaytime ? "昼占" : "夜占"}｜四柱：${sizhu}）`,
    `日禽（值日宿）：【${dayMansion.fullName}】（${dayMansion.group}·${dayMansion.habitat}·${dayMansion.nature}）`,
    `时禽（我方/主禽）：【${hourMansion.fullName}】（${hourMansion.habitat}·${hourMansion.nature}）`,
    `翻禽（对方/客禽）：【${fanqinMansion.fullName}】（${fanqinMansion.habitat}·${fanqinMansion.nature}）｜倒将（后势）：【${daojiangMansion.fullName}】`,
    `主客生克：${relation}`,
  ].join("\n");

  const offlineMarkdown = [
    `## 演禽 · 二十八宿禽星排课`,
    ``,
    `- **占断时间**：${dateStr}（${isDaytime ? "昼占" : "夜占"}，四柱：\`${sizhu}\`）`,
    `- **日禽（值日宿）**：**${dayMansion.fullName}**（${dayMansion.group} · ${dayMansion.habitat}）— ${dayMansion.nature}`,
    `- **时禽（主禽/我方）**：**${hourMansion.fullName}**（${hourMansion.habitat}）— ${hourMansion.nature}`,
    `- **翻禽（客禽/彼方）**：**${fanqinMansion.fullName}**（${fanqinMansion.habitat}）— ${fanqinMansion.nature}`,
    `- **倒将（伏势/后劲）**：**${daojiangMansion.fullName}**（${daojiangMansion.habitat}）— ${daojiangMansion.nature}`,
    `- **七曜五行主客关系**：**${relation}**`,
    ``,
    `> 典籍依据：依《禽星易见》二十八宿七曜值日历法（与星期七曜严格同步）定时禽、翻禽、倒将，参昼夜喜忌与禽性栖息论彼我胜负。`,
  ].join("\n");

  return {
    contextJson: {
      system: "yanqin",
      system_name: "演禽（二十八宿）",
      school: "《禽星易见》/《协纪辨方书》二十八宿七曜演禽法",
      cast_time: dateStr,
      ...(castTimezone ? { cast_timezone: castTimezone, cast_utc_iso: castUtcIso } : {}),
      is_daytime: isDaytime,
      sizhu,
      day_mansion: dayMansion,
      hour_mansion: hourMansion,
      fanqin_mansion: fanqinMansion,
      daojiang_mansion: daojiangMansion,
      host_guest_relation: relation,
      question: params.question,
      summary_zh: summaryZh,
    },
    offlineMarkdown,
  };
}
