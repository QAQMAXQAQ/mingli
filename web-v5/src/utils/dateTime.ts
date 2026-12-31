/**
 * U13 统一时间与日期工具：
 * 明确区分五类时间语义，禁止混用 toISOString().slice(0, 10) 作为设备本地公历日：
 * 1. 设备本地公历日：formatLocalDate(date, timeZone?) -> YYYY-MM-DD
 * 2. 设备本地时钟：formatLocalTime(date, timeZone?) -> HH:mm
 * 3. 出生地输入时间：原样保留用户/档案录入的 solar_date + time_str，不按设备时区偏移改写
 * 4. 天文计算 UTC 时刻：保持 Date UTC 时刻原义
 * 5. 存储时间戳（createdAt / entropy）：getStorageTimestamp(date) -> ISO 8601 UTC
 */

export function formatLocalDate(date: Date = new Date(), timeZone?: string): string {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = fmt.formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? String(date.getFullYear());
  const month = parts.find((p) => p.type === "month")?.value ?? String(date.getMonth() + 1).padStart(2, "0");
  const day = parts.find((p) => p.type === "day")?.value ?? String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatLocalTime(date: Date = new Date(), timeZone?: string): string {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = fmt.formatToParts(date);
  const hour = parts.find((p) => p.type === "hour")?.value ?? String(date.getHours()).padStart(2, "0");
  const minute = parts.find((p) => p.type === "minute")?.value ?? String(date.getMinutes()).padStart(2, "0");
  const normHour = hour === "24" ? "00" : hour;
  return `${normHour}:${minute}`;
}

export function getDeviceToday(now: Date = new Date(), timeZone?: string): string {
  return formatLocalDate(now, timeZone);
}

export function getStorageTimestamp(now: Date = new Date()): string {
  return now.toISOString();
}

/**
 * 严格公历日期校验（YYYY-MM-DD）：
 * 拒绝非真实日历日期（如 2026-02-31、2026-02-29、1900-02-29、2026-04-31），
 * 合法闰日（如 2024-02-29、2000-02-29）正常通过。
 */
export function isValidIsoCalendarDate(dateStr: string): boolean {
  if (typeof dateStr !== "string") return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export interface AutoDateController {
  checkNow: (now?: Date) => boolean;
  setManualDate: (dateStr: string) => void;
  getDate: () => string;
  isManual: () => boolean;
}

/**
 * 可测试的自动日期控制器：
 * - 自动模式下，跨午夜或后台次日恢复时更新为最新设备日期
 * - 一旦用户手动选定日期或加载历史分析日期，自动刷新绝不覆盖手选值
 */
export function createAutoDateController(
  initialDate: string,
  opts?: { manual?: boolean; timeZone?: string }
): AutoDateController {
  let current = initialDate;
  let manual = Boolean(opts?.manual);
  const tz = opts?.timeZone;

  return {
    checkNow(now: Date = new Date()): boolean {
      if (manual) return false;
      const today = getDeviceToday(now, tz);
      if (today !== current) {
        current = today;
        return true;
      }
      return false;
    },
    setManualDate(dateStr: string) {
      current = dateStr;
      manual = true;
    },
    getDate() {
      return current;
    },
    isManual() {
      return manual;
    },
  };
}

/**
 * 浏览器/WebView 前台跨午夜 + 后台切回监听：
 * 仅通知最新设备本地公历日，由调用方决定是否更新（绝不覆盖手选日期）。
 */
export function subscribeDeviceDateChange(onDateChange: (nextDate: string) => void): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => {};
  }
  let last = getDeviceToday();
  let timer: number | null = null;

  const check = () => {
    const today = getDeviceToday();
    if (today !== last) {
      last = today;
      onDateChange(today);
    }
  };

  const scheduleMidnight = () => {
    if (timer !== null) window.clearTimeout(timer);
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2);
    const delay = Math.max(1000, nextMidnight.getTime() - now.getTime());
    timer = window.setTimeout(() => {
      check();
      scheduleMidnight();
    }, delay);
  };

  const onVisible = () => {
    if (document.visibilityState === "visible") {
      check();
      scheduleMidnight();
    }
  };

  scheduleMidnight();
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", check);

  return () => {
    if (timer !== null) window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("focus", check);
  };
}
