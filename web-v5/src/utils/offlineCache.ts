/**
 * V5-S4.1: 浏览器离线缓存注册、首访全量核心资源校验、失败重试与版本切换同步
 * - 仅在 Service Worker 已接管页面、版本与当前构建一致，且全部核心资源均在活跃版本缓存中
 *   通过 HTTP 200 与 Content-Type 真实校验后，才允许置为 data-offline-cache="ready"。
 * - 任一核心资源拉取或校验失败绝不假就绪：执行有界退避重试、暴露失败原因，支持联网自动恢复与手动重试。
 */
import {
  CORE_OFFLINE_DATA_URLS,
  dedupeCanonicalUrls,
  isAllowedRuntimeStaticPath,
  isSafeCacheableResponseMeta,
  isSensitiveOrApiUrl,
  parseOfflineManifest,
  type OfflineManifest,
} from "./offlineCachePolicy";

export type OfflineCacheStatus =
  | "idle"
  | "warming"
  | "retrying"
  | "ready"
  | "failed"
  | "unsupported";

export type SwRuntimeStatus = "pending" | "active" | "updating" | "unavailable";

export interface OfflineCacheSnapshot {
  status: OfflineCacheStatus;
  swStatus: SwRuntimeStatus;
  version: string;
  cacheName: string;
  verifiedCount: number;
  requiredCount: number;
  attempts: number;
  maxAttempts: number;
  lastError: string;
  missingUrls: string[];
  updatedAt: number;
}

interface SwStatusReply {
  ok: boolean;
  version: string;
  cacheName: string;
  cachePrefix: string;
  isProduction: boolean;
  precacheUrls: string[];
}

interface SwEnsureReply {
  ok: boolean;
  version: string;
  cacheName: string;
  cachedCount: number;
  failed: Array<{ url: string; reason: string }>;
}

const MAX_PREPARE_ATTEMPTS = 3;
const BASE_RETRY_DELAY_MS = 300;
const CONTROLLER_WAIT_TIMEOUT_MS = 8_000;
const WORKER_SETTLE_TIMEOUT_MS = 12_000;
const SW_MESSAGE_TIMEOUT_MS = 8_000;

let snapshot: OfflineCacheSnapshot = {
  status: "idle",
  swStatus: "pending",
  version: "",
  cacheName: "",
  verifiedCount: 0,
  requiredCount: 0,
  attempts: 0,
  maxAttempts: MAX_PREPARE_ATTEMPTS,
  lastError: "",
  missingUrls: [],
  updatedAt: Date.now(),
};

const listeners = new Set<(snap: OfflineCacheSnapshot) => void>();
let initialized = false;
let activeRunPromise: Promise<OfflineCacheSnapshot> | null = null;
let pendingReverify = false;
let pendingActivatedVersion = "";

function isProdBuild(): boolean {
  try {
    const meta = import.meta as ImportMeta & { env?: { PROD?: boolean } };
    return Boolean(meta.env && meta.env.PROD);
  } catch {
    return false;
  }
}

function syncDomDataset(next: OfflineCacheSnapshot): void {
  if (typeof document === "undefined") return;
  const ds = document.documentElement.dataset;
  ds.offlineCache = next.status;
  ds.swStatus = next.swStatus;
  ds.swVersion = next.version;
  ds.offlineCacheCount = String(next.verifiedCount);
  ds.offlineCacheRequired = String(next.requiredCount);
  ds.offlineCacheAttempts = String(next.attempts);
  ds.offlineCacheError = next.lastError;
}

function updateSnapshot(patch: Partial<OfflineCacheSnapshot>): OfflineCacheSnapshot {
  snapshot = {
    ...snapshot,
    ...patch,
    updatedAt: Date.now(),
  };
  syncDomDataset(snapshot);
  for (const listener of listeners) {
    try {
      listener(snapshot);
    } catch {
      // Isolate subscriber errors
    }
  }
  return snapshot;
}

export function getOfflineCacheSnapshot(): OfflineCacheSnapshot {
  return { ...snapshot, missingUrls: [...snapshot.missingUrls] };
}

export function subscribeOfflineCacheStatus(
  listener: (snap: OfflineCacheSnapshot) => void
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function postMessageToWorker<T>(worker: ServiceWorker, payload: Record<string, unknown>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => {
      reject(new Error(`Service Worker 响应超时 (${String(payload.type)})`));
    }, SW_MESSAGE_TIMEOUT_MS);

    channel.port1.onmessage = (event) => {
      window.clearTimeout(timer);
      resolve(event.data as T);
    };
    channel.port1.onmessageerror = () => {
      window.clearTimeout(timer);
      reject(new Error(`Service Worker 消息解析失败 (${String(payload.type)})`));
    };

    try {
      worker.postMessage(payload, [channel.port2]);
    } catch (err) {
      window.clearTimeout(timer);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

function waitForWorkerActivation(worker: ServiceWorker): Promise<void> {
  if (worker.state === "activated") return Promise.resolve();
  if (worker.state === "redundant") {
    return Promise.reject(new Error("Service Worker 安装失败（核心离线资源预缓存未通过）"));
  }

  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      worker.removeEventListener("statechange", onStateChange);
      reject(new Error(`Service Worker 状态收敛超时（当前：${worker.state}）`));
    }, WORKER_SETTLE_TIMEOUT_MS);

    const onStateChange = () => {
      if (worker.state === "activated") {
        window.clearTimeout(timer);
        worker.removeEventListener("statechange", onStateChange);
        resolve();
      } else if (worker.state === "installed") {
        // Trigger waiting worker activation immediately when ready
        try {
          worker.postMessage({ type: "SHUSHU_SW_SKIP_WAITING" });
        } catch {
          // Ignore postMessage failure
        }
      } else if (worker.state === "redundant") {
        window.clearTimeout(timer);
        worker.removeEventListener("statechange", onStateChange);
        reject(new Error("Service Worker 安装失败（核心离线资源预缓存未通过）"));
      }
    };

    worker.addEventListener("statechange", onStateChange);
    if (worker.state === "installed") {
      try {
        worker.postMessage({ type: "SHUSHU_SW_SKIP_WAITING" });
      } catch {
        // Ignore
      }
    }
  });
}

function waitForController(expectedWorker?: ServiceWorker | null): Promise<ServiceWorker> {
  const current = navigator.serviceWorker.controller;
  if (current && (!expectedWorker || current.scriptURL === expectedWorker.scriptURL)) {
    if (!expectedWorker || current === expectedWorker) {
      return Promise.resolve(current);
    }
  }

  return new Promise<ServiceWorker>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      navigator.serviceWorker.removeEventListener("controllerchange", onChange);
      const fallback = navigator.serviceWorker.controller;
      if (fallback) {
        resolve(fallback);
      } else {
        reject(new Error("Service Worker 未成功接管当前页面"));
      }
    }, CONTROLLER_WAIT_TIMEOUT_MS);

    const onChange = () => {
      const next = navigator.serviceWorker.controller;
      if (next && (!expectedWorker || next === expectedWorker)) {
        window.clearTimeout(timer);
        navigator.serviceWorker.removeEventListener("controllerchange", onChange);
        resolve(next);
      }
    };

    navigator.serviceWorker.addEventListener("controllerchange", onChange);
    const checkNow = navigator.serviceWorker.controller;
    if (checkNow && (!expectedWorker || checkNow === expectedWorker)) {
      window.clearTimeout(timer);
      navigator.serviceWorker.removeEventListener("controllerchange", onChange);
      resolve(checkNow);
    }
  });
}

function collectDomEntryAssetUrls(scopeHref: string, isDevMode: boolean): string[] {
  if (typeof document === "undefined") return [];
  const rawUrls: string[] = [];
  const origin = window.location.origin;
  const scopePathname = new URL(scopeHref).pathname;

  const nodes = document.querySelectorAll(
    'script[src], link[rel="stylesheet"][href], link[rel="modulepreload"][href]'
  );
  nodes.forEach((node) => {
    const attr = node.tagName === "SCRIPT" ? node.getAttribute("src") : node.getAttribute("href");
    if (!attr) return;
    try {
      const abs = new URL(attr, window.location.href);
      abs.hash = "";
      if (isSensitiveOrApiUrl(abs.href, origin)) return;
      if (!isAllowedRuntimeStaticPath(abs.pathname, scopePathname, isDevMode)) return;
      rawUrls.push(abs.href);
    } catch {
      // Ignore malformed attribute
    }
  });

  return dedupeCanonicalUrls(rawUrls, scopeHref);
}

function collectLoadedStaticPerformanceUrls(scopeHref: string, isDevMode: boolean): string[] {
  if (typeof performance === "undefined" || typeof performance.getEntriesByType !== "function") {
    return [];
  }
  const origin = window.location.origin;
  const scopePathname = new URL(scopeHref).pathname;
  const entries = performance.getEntriesByType("resource");
  const urls: string[] = [];

  for (const entry of entries) {
    const raw = entry.name;
    if (!raw) continue;
    try {
      const u = new URL(raw);
      u.hash = "";
      if (u.origin !== origin) continue;
      if (isDevMode && /(^|\/)offline-manifest\.json$/i.test(u.pathname)) continue;
      if (isSensitiveOrApiUrl(u.href, origin)) continue;
      if (!isAllowedRuntimeStaticPath(u.pathname, scopePathname, isDevMode)) continue;
      urls.push(u.href);
    } catch {
      // Ignore invalid entries
    }
  }

  return dedupeCanonicalUrls(urls, scopeHref);
}

async function fetchProductionManifest(scopeHref: string): Promise<OfflineManifest | null> {
  const prod = isProdBuild();
  if (!prod) return null;

  const manifestUrl = new URL("./offline-manifest.json", scopeHref).href;

  let resp: Response;
  try {
    resp = await fetch(manifestUrl, {
      cache: "no-cache",
      credentials: "same-origin",
    });
  } catch (err) {
    if (prod) {
      throw new Error(
        `无法拉取离线资源清单 offline-manifest.json: ${err instanceof Error ? err.message : String(err)}`
      );
    }
    return null;
  }

  const ct = (resp.headers.get("content-type") || "").toLowerCase();
  if (!resp.ok || !ct.includes("json")) {
    if (prod) {
      throw new Error(`离线资源清单响应异常 (HTTP ${resp.status}, ${ct || "unknown"})`);
    }
    return null;
  }

  let rawJson: unknown;
  try {
    rawJson = await resp.json();
  } catch {
    if (prod) {
      throw new Error("离线资源清单 JSON 解析失败");
    }
    return null;
  }

  const parsed = parseOfflineManifest(rawJson);
  if (!parsed) {
    if (prod) {
      throw new Error("离线资源清单结构校验未通过");
    }
    return null;
  }
  return parsed;
}

async function warmDevLazyScreenChunks(): Promise<void> {
  const loaders = [
    () => import("../screens/ChartFormScreen"),
    () => import("../screens/CastScreen"),
    () => import("../screens/ReportChatScreen"),
    () => import("../screens/TarotScreen"),
    () => import("../screens/VedicPrashnaScreen"),
    () => import("../screens/NewSystemsScreen"),
    () => import("../screens/CrossSystemScreen"),
    () => import("../screens/ClassicsLibraryScreen"),
    () => import("../screens/SettingsModal"),
    () => import("../screens/KanxiangScreen"),
    () => import("../screens/QiuqianScreen"),
  ];
  await Promise.all(loaders.map((load) => load()));
}

async function verifyRequiredUrlsInCache(
  cacheName: string,
  requiredUrls: string[],
  isDevMode: boolean
): Promise<{ verifiedCount: number; missing: string[]; invalid: string[] }> {
  const cacheNames = await window.caches.keys();
  if (!cacheNames.includes(cacheName)) {
    return {
      verifiedCount: 0,
      missing: requiredUrls,
      invalid: [],
    };
  }

  const cache = await window.caches.open(cacheName);
  const missing: string[] = [];
  const invalid: string[] = [];
  let verifiedCount = 0;

  for (const absUrl of requiredUrls) {
    const parsed = new URL(absUrl);
    const hit =
      (await cache.match(absUrl)) ||
      (isDevMode && parsed.search
        ? await cache.match(parsed.origin + parsed.pathname)
        : undefined);

    if (!hit) {
      missing.push(parsed.pathname);
      continue;
    }

    const safe = isSafeCacheableResponseMeta({
      ok: hit.ok,
      status: hit.status,
      type: hit.type,
      contentType: hit.headers.get("content-type"),
      cacheControl: hit.headers.get("cache-control"),
      hasSetCookie: hit.headers.has("set-cookie"),
      vary: hit.headers.get("vary"),
      pathname: parsed.pathname,
      isDevMode,
    });

    if (!safe) {
      invalid.push(`${parsed.pathname}(${hit.status},${hit.headers.get("content-type") || "none"})`);
      continue;
    }

    verifiedCount += 1;
  }

  return { verifiedCount, missing, invalid };
}

async function runSinglePreparationAttempt(attempt: number): Promise<OfflineCacheSnapshot> {
  if (!("serviceWorker" in navigator) || !("caches" in window)) {
    return updateSnapshot({
      status: "unsupported",
      swStatus: "unavailable",
      attempts: attempt,
      lastError: "当前浏览器环境不支持 Service Worker 或 Cache Storage",
    });
  }

  const isOfflineNow = typeof navigator !== "undefined" && navigator.onLine === false;

  // Offline boot path: verify already-active controlling SW cache without making network requests
  if (isOfflineNow) {
    const controller = navigator.serviceWorker.controller;
    if (!controller) {
      throw new Error("离线启动时无活跃 Service Worker 接管页面");
    }

    const swInfo = await postMessageToWorker<SwStatusReply>(controller, {
      type: "SHUSHU_SW_STATUS",
    });
    const scopeHref = new URL("./", window.location.href).href;
    const isDevMode = !swInfo.isProduction;
    const domUrls = collectDomEntryAssetUrls(scopeHref, isDevMode);
    const requiredUrls = dedupeCanonicalUrls(
      ["./", "./index.html", ...swInfo.precacheUrls, ...CORE_OFFLINE_DATA_URLS, ...domUrls],
      scopeHref
    );

    const verified = await verifyRequiredUrlsInCache(swInfo.cacheName, requiredUrls, isDevMode);
    if (verified.missing.length > 0 || verified.invalid.length > 0) {
      const missingSummary = [...verified.missing, ...verified.invalid];
      throw new Error(`离线缓存不完整（缺少/异常 ${missingSummary.length} 项）: ${missingSummary.slice(0, 4).join(", ")}`);
    }

    return updateSnapshot({
      status: "ready",
      swStatus: "active",
      version: swInfo.version,
      cacheName: swInfo.cacheName,
      verifiedCount: verified.verifiedCount,
      requiredCount: requiredUrls.length,
      attempts: attempt,
      lastError: "",
      missingUrls: [],
    });
  }

  // Online path: fetch production manifest first so we never miss a fast-failing reg.installing worker
  const pageBaseHref = new URL("./", window.location.href).href;
  const manifest = await fetchProductionManifest(pageBaseHref);
  const prodMode = Boolean(manifest) || isProdBuild();

  const reg = await navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" });
  const scopeHref = reg.scope || pageBaseHref;

  // Capture any installing/waiting worker synchronously BEFORE any further await!
  let observedUpdateWorker: ServiceWorker | null = reg.installing || reg.waiting;
  const onUpdateFound = () => {
    if (reg.installing) {
      observedUpdateWorker = reg.installing;
    }
  };
  reg.addEventListener("updatefound", onUpdateFound);

  try {
    // If already active with no pending update, explicitly check for a newly deployed SW version
    if (reg.active && !observedUpdateWorker) {
      try {
        await reg.update();
      } catch {
        // Allow version check below to surface update failure cleanly
      }
      if (!observedUpdateWorker) {
        observedUpdateWorker = reg.installing || reg.waiting;
      }
    }

    const pendingWorker = observedUpdateWorker || reg.installing || reg.waiting;
    let targetWorker: ServiceWorker | null = reg.active;

    if (pendingWorker) {
      updateSnapshot({ swStatus: "updating" });
      await waitForWorkerActivation(pendingWorker);
      targetWorker = pendingWorker;
    } else if (!reg.active) {
      // Fast-fail guard: NEVER hang on unbounded navigator.serviceWorker.ready!
      // If a brand-new SW install already rejected and became redundant, reg.installing/waiting/active are all null.
      throw new Error("Service Worker 安装失败（核心离线资源预缓存未通过）");
    }

    if (!targetWorker) {
      throw new Error("Service Worker 未激活");
    }

    const controller = await waitForController(targetWorker);
    const swInfo = await postMessageToWorker<SwStatusReply>(controller, {
      type: "SHUSHU_SW_STATUS",
    });

    if (!swInfo || !swInfo.ok || !swInfo.cacheName) {
      throw new Error("无法获取活跃 Service Worker 缓存状态");
    }

    // Strict production version alignment: never mark ready if active SW still belongs to an older version
    if (manifest && (swInfo.version !== manifest.version || swInfo.cacheName !== manifest.cacheName)) {
      updateSnapshot({ swStatus: "updating", version: swInfo.version, cacheName: swInfo.cacheName });
      observedUpdateWorker = null;
      await reg.update();
      const updatedWorker = observedUpdateWorker || reg.installing || reg.waiting;
      if (updatedWorker) {
        await waitForWorkerActivation(updatedWorker);
      }
      const refreshedController = await waitForController(updatedWorker || reg.active);
      const refreshedInfo = await postMessageToWorker<SwStatusReply>(refreshedController, {
        type: "SHUSHU_SW_STATUS",
      });
      if (
        !refreshedInfo ||
        refreshedInfo.version !== manifest.version ||
        refreshedInfo.cacheName !== manifest.cacheName
      ) {
        throw new Error(
          `离线版本切换未完成（活跃版本 ${refreshedInfo?.version || swInfo.version}，期望 ${manifest.version}）`
        );
      }
      Object.assign(swInfo, refreshedInfo);
    }

    const isDevMode = !swInfo.isProduction && !prodMode;
    const domEntryUrls = collectDomEntryAssetUrls(scopeHref, isDevMode);

    if (isDevMode) {
      // In dev mode, warm lazy screens through the controlling SW and capture pre-claim loaded modules
      await warmDevLazyScreenChunks();
      const perfUrls = collectLoadedStaticPerformanceUrls(scopeHref, true);
      const ensureList = dedupeCanonicalUrls(
        ["./", "./index.html", ...CORE_OFFLINE_DATA_URLS, ...domEntryUrls, ...perfUrls],
        scopeHref
      );
      const ensured = await postMessageToWorker<SwEnsureReply>(
        navigator.serviceWorker.controller || controller,
        { type: "SHUSHU_SW_ENSURE_URLS", urls: ensureList }
      );
      if (!ensured || !ensured.ok) {
        const detail = (ensured?.failed || [])
          .slice(0, 4)
          .map((f) => `${f.url}(${f.reason})`)
          .join(", ");
        throw new Error(`开发态核心资源缓存失败: ${detail || "unknown"}`);
      }
    } else {
      // Production mode: verify DOM entry scripts/CSS are all covered and cached in active version cache
      const precacheSet = new Set(swInfo.precacheUrls);
      const missingDomFromPrecache = domEntryUrls.filter((u) => !precacheSet.has(u));
      if (missingDomFromPrecache.length > 0) {
        const ensured = await postMessageToWorker<SwEnsureReply>(
          navigator.serviceWorker.controller || controller,
          { type: "SHUSHU_SW_ENSURE_URLS", urls: missingDomFromPrecache }
        );
        if (!ensured || !ensured.ok) {
          const detail = (ensured?.failed || [])
            .slice(0, 4)
            .map((f) => `${f.url}(${f.reason})`)
            .join(", ");
          throw new Error(`入口静态资源缓存失败: ${detail || "unknown"}`);
        }
      }
    }

    const requiredUrls = dedupeCanonicalUrls(
      [
        "./",
        "./index.html",
        ...(manifest ? manifest.coreUrls : swInfo.precacheUrls),
        ...CORE_OFFLINE_DATA_URLS,
        ...domEntryUrls,
      ],
      scopeHref
    );

    // Production structural sanity: must verify entry JS, CSS, and all 3 core data files
    if (prodMode) {
      const hasJs = requiredUrls.some((u) => /\.js$/i.test(new URL(u).pathname));
      const hasCss = requiredUrls.some((u) => /\.css$/i.test(new URL(u).pathname));
      if (!hasJs || !hasCss) {
        throw new Error("生产核心资源校验缺少入口 JS 或 CSS 资源");
      }
    }

    const verified = await verifyRequiredUrlsInCache(swInfo.cacheName, requiredUrls, isDevMode);
    if (verified.missing.length > 0 || verified.invalid.length > 0) {
      const problems = [...verified.missing, ...verified.invalid];
      throw new Error(
        `核心资源真实校验未通过（缺/异常 ${problems.length} 项）: ${problems.slice(0, 5).join(", ")}`
      );
    }

    return updateSnapshot({
      status: "ready",
      swStatus: "active",
      version: swInfo.version,
      cacheName: swInfo.cacheName,
      verifiedCount: verified.verifiedCount,
      requiredCount: requiredUrls.length,
      attempts: attempt,
      lastError: "",
      missingUrls: [],
    });
  } finally {
    reg.removeEventListener("updatefound", onUpdateFound);
  }
}

async function prepareOfflineCacheWithRetry(): Promise<OfflineCacheSnapshot> {
  if (typeof window === "undefined") return getOfflineCacheSnapshot();

  if (activeRunPromise) return activeRunPromise;

  activeRunPromise = (async () => {
    let lastErrorMessage = "";

    for (let attempt = 1; attempt <= MAX_PREPARE_ATTEMPTS; attempt += 1) {
      updateSnapshot({
        status: attempt === 1 ? "warming" : "retrying",
        attempts: attempt,
      });

      try {
        const readySnap = await runSinglePreparationAttempt(attempt);
        if (readySnap.status === "ready" || readySnap.status === "unsupported") {
          return readySnap;
        }
      } catch (err) {
        lastErrorMessage = err instanceof Error ? err.message : String(err);
        const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
        if (isOffline || attempt >= MAX_PREPARE_ATTEMPTS) {
          return updateSnapshot({
            status: "failed",
            swStatus: navigator.serviceWorker?.controller ? "active" : "unavailable",
            attempts: attempt,
            lastError: lastErrorMessage,
          });
        }
        updateSnapshot({
          status: "retrying",
          attempts: attempt,
          lastError: lastErrorMessage,
        });
        await sleep(BASE_RETRY_DELAY_MS * attempt);
      }
    }

    return updateSnapshot({
      status: "failed",
      lastError: lastErrorMessage || "离线核心资源准备失败",
    });
  })().finally(() => {
    activeRunPromise = null;
    const activatedVer = pendingActivatedVersion;
    pendingActivatedVersion = "";
    const shouldReverify =
      pendingReverify ||
      Boolean(activatedVer && (snapshot.status !== "ready" || snapshot.version !== activatedVer));
    pendingReverify = false;
    if (shouldReverify) {
      void prepareOfflineCacheWithRetry();
    }
  });

  return activeRunPromise;
}

export function retryOfflineCachePreparation(): Promise<OfflineCacheSnapshot> {
  if (activeRunPromise) {
    pendingReverify = true;
    return activeRunPromise;
  }
  return prepareOfflineCacheWithRetry();
}

export function prewarmOfflineCoreAssets(): Promise<void> {
  return prepareOfflineCacheWithRetry().then(() => undefined);
}

export function registerOfflineServiceWorker(): void {
  if (typeof window === "undefined" || initialized) return;
  initialized = true;

  // Expose lightweight diagnostic & retry hook for runtime checks and automated verification
  (window as unknown as Record<string, unknown>).__shushuOfflineCache = {
    getSnapshot: getOfflineCacheSnapshot,
    retry: retryOfflineCachePreparation,
  };

  if (!("serviceWorker" in navigator) || !("caches" in window)) {
    updateSnapshot({
      status: "unsupported",
      swStatus: "unavailable",
      lastError: "浏览器不支持 Service Worker 或 Cache Storage",
    });
    return;
  }

  window.addEventListener("online", () => {
    if (snapshot.status !== "ready") {
      void retryOfflineCachePreparation();
    }
  });

  navigator.serviceWorker.addEventListener("message", (event) => {
    const data = event.data as { type?: string; version?: string; cacheName?: string } | null;
    if (data?.type === "SHUSHU_SW_ACTIVATED" && data.version) {
      if (activeRunPromise) {
        pendingActivatedVersion = data.version;
      } else if (data.version !== snapshot.version || snapshot.status !== "ready") {
        void retryOfflineCachePreparation();
      }
    }
  });

  const start = () => {
    void prepareOfflineCacheWithRetry();
  };

  if (document.readyState === "complete") {
    start();
  } else {
    window.addEventListener("load", start, { once: true });
  }
}
