/**
 * V5-S4.1: Pure offline cache policy, manifest schema, asset validation, and isolation rules.
 * Kept environment-agnostic so both browser runtime (offlineCache.ts) and Node regression tests
 * validate the exact same rules.
 */

export const OFFLINE_CACHE_PREFIX = "shushu-v5-offline-";

export const CORE_OFFLINE_DATA_URLS: ReadonlyArray<string> = [
  "./classics/classics_db.json",
  "./skills/knowledge_index.json",
  "./books/catalog.json",
];

export interface OfflineManifest {
  schemaVersion: 1;
  version: string;
  cachePrefix: string;
  cacheName: string;
  coreUrls: string[];
}

const SENSITIVE_PATH_RE =
  /(^|\/)(api|v1|v1beta|auth|oauth|login|logout|account|user|users|profile|profiles|history|private|billing|payment)(\/|$)/i;

const SENSITIVE_ENDPOINT_RE =
  /(chat\/completions|generateContent|streamGenerateContent|\/responses)(\/|$)/i;

const SENSITIVE_QUERY_KEYS = new Set([
  "api_key",
  "apikey",
  "key",
  "token",
  "access_token",
  "refresh_token",
  "secret",
  "password",
  "auth",
  "authorization",
  "session",
  "email",
  "phone",
  "birth",
  "question",
  "prompt",
  "content",
]);

const SENSITIVE_HEADER_NAMES = [
  "authorization",
  "x-api-key",
  "x-goog-api-key",
  "x-auth-token",
];

export function isSensitiveOrApiUrl(
  urlInput: string,
  expectedOrigin: string,
  headerNames: Iterable<string> = []
): boolean {
  let url: URL;
  try {
    url = new URL(urlInput, expectedOrigin);
  } catch {
    return true;
  }

  if (url.origin !== expectedOrigin) return true;

  for (const name of headerNames) {
    if (SENSITIVE_HEADER_NAMES.includes(name.toLowerCase())) {
      return true;
    }
  }

  if (SENSITIVE_PATH_RE.test(url.pathname) || SENSITIVE_ENDPOINT_RE.test(url.pathname)) {
    return true;
  }

  if (/(^|\/)sw\.js$/i.test(url.pathname)) {
    return true;
  }

  for (const [key] of url.searchParams.entries()) {
    if (SENSITIVE_QUERY_KEYS.has(key.toLowerCase())) {
      return true;
    }
  }

  return false;
}

export function isAllowedRuntimeStaticPath(
  pathname: string,
  scopePathname = "/",
  isDevMode = false
): boolean {
  const normalizedScope = scopePathname.endsWith("/") ? scopePathname : `${scopePathname}/`;
  const rel = pathname.startsWith(normalizedScope)
    ? pathname.slice(normalizedScope.length)
    : pathname.replace(/^\/+/, "");

  if (!rel || rel === "index.html" || rel === "offline-manifest.json") {
    return true;
  }

  if (
    /^assets\/[^/]+\.(js|mjs|css|woff2?|ttf|otf|svg|png|webp|jpg|jpeg)$/i.test(rel) ||
    /^classics\/[^/]+\.json$/i.test(rel) ||
    /^skills\/[^/]+\.(json|md)$/i.test(rel) ||
    /^books\/[^/]+\.json$/i.test(rel) ||
    /^tarot\/[^/]+\.(webp|png|jpg|jpeg|svg)$/i.test(rel)
  ) {
    return true;
  }

  if (isDevMode) {
    if (
      /^src\//.test(rel) ||
      /^node_modules\//.test(rel) ||
      /^@fs\//.test(rel) ||
      /^@id\//.test(rel) ||
      /^@vite\//.test(rel) ||
      rel === "@react-refresh"
    ) {
      return true;
    }
  }

  return false;
}

export function isExpectedAssetContentType(
  pathname: string,
  contentType: string | null,
  isDevMode = false
): boolean {
  const ct = (contentType || "").toLowerCase();
  if (!ct) return false;

  if (/\.(js|mjs|ts|tsx|jsx)$/i.test(pathname)) {
    return (
      (ct.includes("javascript") || ct.includes("ecmascript") || ct.includes("typescript")) &&
      !ct.includes("text/html")
    );
  }
  if (/\.css$/i.test(pathname)) {
    if (isDevMode) {
      return (ct.includes("text/css") || ct.includes("javascript")) && !ct.includes("text/html");
    }
    return ct.includes("text/css") && !ct.includes("text/html");
  }
  if (/\.json$/i.test(pathname)) {
    return ct.includes("json") && !ct.includes("text/html");
  }
  if (/\.md$/i.test(pathname)) {
    return (ct.includes("text/markdown") || ct.includes("text/plain")) && !ct.includes("text/html");
  }
  if (pathname.endsWith("/") || /\.html$/i.test(pathname)) {
    return ct.includes("text/html");
  }
  if (/\.(webp|png|jpg|jpeg|svg)$/i.test(pathname)) {
    return ct.includes("image/") && !ct.includes("text/html");
  }
  return !ct.includes("text/html");
}

export interface CacheableResponseMeta {
  ok: boolean;
  status: number;
  type: string;
  contentType: string | null;
  cacheControl: string | null;
  hasSetCookie: boolean;
  vary: string | null;
  pathname: string;
  isDevMode?: boolean;
}

export function isSafeCacheableResponseMeta(meta: CacheableResponseMeta): boolean {
  if (!meta.ok || meta.status !== 200) return false;
  if (meta.type !== "basic" && meta.type !== "default") return false;
  if (meta.hasSetCookie) return false;

  const cc = (meta.cacheControl || "").toLowerCase();
  if (cc.includes("no-store") || cc.includes("private")) return false;

  const vary = (meta.vary || "").toLowerCase();
  if (vary.includes("authorization") || vary.includes("cookie")) return false;

  return isExpectedAssetContentType(meta.pathname, meta.contentType, Boolean(meta.isDevMode));
}

export function shouldDeleteCacheKeyOnActivate(
  cacheKey: string,
  activeCacheName: string
): boolean {
  return cacheKey.startsWith(OFFLINE_CACHE_PREFIX) && cacheKey !== activeCacheName;
}

export function parseOfflineManifest(raw: unknown): OfflineManifest | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== 1) return null;
  if (typeof obj.version !== "string" || !obj.version.trim()) return null;
  if (obj.cachePrefix !== OFFLINE_CACHE_PREFIX) return null;
  if (
    typeof obj.cacheName !== "string" ||
    obj.cacheName !== `${OFFLINE_CACHE_PREFIX}${obj.version}`
  ) {
    return null;
  }
  if (!Array.isArray(obj.coreUrls) || obj.coreUrls.length === 0) return null;
  const coreUrls = obj.coreUrls.filter(
    (u): u is string => typeof u === "string" && u.trim().length > 0
  );
  if (coreUrls.length !== obj.coreUrls.length) return null;

  return {
    schemaVersion: 1,
    version: obj.version,
    cachePrefix: OFFLINE_CACHE_PREFIX,
    cacheName: obj.cacheName,
    coreUrls,
  };
}

export function normalizeCanonicalUrl(rawUrl: string, baseHref: string): string | null {
  try {
    const resolved = new URL(rawUrl, baseHref);
    resolved.hash = "";
    return resolved.href;
  } catch {
    return null;
  }
}

export function dedupeCanonicalUrls(urls: Iterable<string>, baseHref: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of urls) {
    const canonical = normalizeCanonicalUrl(raw, baseHref);
    if (!canonical || seen.has(canonical)) continue;
    seen.add(canonical);
    out.push(canonical);
  }
  return out;
}
