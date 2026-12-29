/* Shushu Pocket V5 — Production & Dev Offline App Shell Service Worker (V5-S4.1)
 * - Production builds inject SW_VERSION_TOKEN + BAKED_PRECACHE_URLS at vite build time
 *   covering ./, ./index.html, ALL entry JS/CSS/vendor/lazy chunks, and core offline JSONs.
 * - Atomic install: if ANY core asset fails or returns invalid Content-Type (e.g. SPA HTML for JS),
 *   install rejects cleanly and removes only its own partial cache (never corrupting active/old versions).
 * - Strict isolation: bypasses non-GET, cross-origin, API/private endpoints, auth headers, sensitive
 *   query params, and sw.js; never caches no-store/private/Set-Cookie responses.
 * - Safe version cleanup: activate deletes ONLY caches matching "shushu-v5-offline-*" !== CACHE_NAME,
 *   never touching unrelated/foreign browser caches.
 */

const CACHE_PREFIX = "shushu-v5-offline-";
const SW_VERSION_TOKEN = "__SHUSHU_V5_SW_VERSION__";
const BAKED_PRECACHE_URLS = /*__SHUSHU_V5_PRECACHE_MANIFEST__*/ null;

const IS_PRODUCTION_SW =
  SW_VERSION_TOKEN !== "__SHUSHU_V5_SW_" + "VERSION__" &&
  Array.isArray(BAKED_PRECACHE_URLS) &&
  BAKED_PRECACHE_URLS.length > 0;

const SW_VERSION = IS_PRODUCTION_SW ? SW_VERSION_TOKEN : "dev-v1";
const CACHE_NAME = CACHE_PREFIX + SW_VERSION;

const DEV_CORE_PRECACHE_URLS = [
  "./",
  "./index.html",
  "./classics/classics_db.json",
  "./skills/knowledge_index.json",
  "./books/catalog.json",
];

const PRECACHE_URLS = IS_PRODUCTION_SW ? BAKED_PRECACHE_URLS : DEV_CORE_PRECACHE_URLS;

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

const SENSITIVE_HEADERS = ["authorization", "x-api-key", "x-goog-api-key", "x-auth-token"];

function getScopeUrl() {
  return self.registration && self.registration.scope
    ? self.registration.scope
    : new URL("./", self.location.href).href;
}

function toCanonicalUrl(rawUrl) {
  const u = new URL(rawUrl, getScopeUrl());
  u.hash = "";
  return u.href;
}

function isSensitiveOrApiUrl(url, req) {
  if (!url || url.origin !== self.location.origin) return true;

  if (req && req.headers) {
    for (const h of SENSITIVE_HEADERS) {
      if (req.headers.has(h)) return true;
    }
  }

  if (SENSITIVE_PATH_RE.test(url.pathname) || SENSITIVE_ENDPOINT_RE.test(url.pathname)) {
    return true;
  }

  if (/(^|\/)sw\.js$/i.test(url.pathname)) {
    return true;
  }

  for (const [k] of url.searchParams.entries()) {
    if (SENSITIVE_QUERY_KEYS.has(k.toLowerCase())) {
      return true;
    }
  }

  return false;
}

function getRelativeScopePath(pathname) {
  const scopePathname = new URL(getScopeUrl()).pathname;
  const normalizedScope = scopePathname.endsWith("/") ? scopePathname : scopePathname + "/";
  return pathname.startsWith(normalizedScope)
    ? pathname.slice(normalizedScope.length)
    : pathname.replace(/^\/+/, "");
}

function isAllowedRuntimeStaticPath(pathname) {
  const rel = getRelativeScopePath(pathname);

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

  if (!IS_PRODUCTION_SW) {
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

function isOptionalRuntimeCachePath(pathname) {
  const rel = getRelativeScopePath(pathname);
  return (
    /^books\/[^/]+\.json$/i.test(rel) ||
    /^skills\/[^/]+\.(json|md)$/i.test(rel) ||
    /^tarot\/[^/]+\.(webp|png|jpg|jpeg|svg)$/i.test(rel) ||
    /^classics\/[^/]+\.json$/i.test(rel)
  );
}

function isExpectedAssetContentType(pathname, contentType) {
  const ct = (contentType || "").toLowerCase();
  if (!ct) return false;

  if (/\.(js|mjs|ts|tsx|jsx)$/i.test(pathname)) {
    return (
      (ct.includes("javascript") || ct.includes("ecmascript") || ct.includes("typescript")) &&
      !ct.includes("text/html")
    );
  }
  if (/\.css$/i.test(pathname)) {
    if (!IS_PRODUCTION_SW) {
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

function isSafeCacheableResponse(url, resp) {
  if (!resp || !resp.ok || resp.status !== 200) return false;
  if (resp.type !== "basic" && resp.type !== "default") return false;
  if (resp.headers.has("set-cookie")) return false;

  const cc = (resp.headers.get("cache-control") || "").toLowerCase();
  if (cc.includes("no-store") || cc.includes("private")) return false;

  const vary = (resp.headers.get("vary") || "").toLowerCase();
  if (vary.includes("authorization") || vary.includes("cookie")) return false;

  return isExpectedAssetContentType(url.pathname, resp.headers.get("content-type"));
}

async function fetchAndCacheSingle(cache, absUrl) {
  const parsed = new URL(absUrl);
  if (isSensitiveOrApiUrl(parsed, null) || !isAllowedRuntimeStaticPath(parsed.pathname)) {
    throw new Error(`Blocked disallowed precache URL: ${absUrl}`);
  }

  const req = new Request(absUrl, {
    method: "GET",
    cache: "reload",
    credentials: "same-origin",
  });
  const resp = await fetch(req);
  if (!isSafeCacheableResponse(parsed, resp)) {
    const ct = resp ? resp.headers.get("content-type") || "unknown" : "none";
    const status = resp ? resp.status : 0;
    throw new Error(`Invalid core asset response (${status}, ${ct}): ${parsed.pathname}`);
  }

  await cache.put(absUrl, resp);
}

async function runWithConcurrency(items, limit, worker) {
  const queue = items.slice();
  const workers = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length > 0) {
      const item = queue.shift();
      await worker(item);
    }
  });
  await Promise.all(workers);
}

function getResolvedPrecacheUrls() {
  const seen = new Set();
  const out = [];
  for (const raw of PRECACHE_URLS) {
    const abs = toCanonicalUrl(raw);
    if (!seen.has(abs)) {
      seen.add(abs);
      out.push(abs);
    }
  }
  return out;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const urls = getResolvedPrecacheUrls();
      const cache = await caches.open(CACHE_NAME);
      try {
        await runWithConcurrency(urls, 6, (absUrl) => fetchAndCacheSingle(cache, absUrl));
      } catch (err) {
        // Atomic install rollback: clean up only this new version's partial cache
        if (IS_PRODUCTION_SW) {
          await caches.delete(CACHE_NAME).catch(() => {});
        }
        throw err;
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
      const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: false });
      for (const client of clients) {
        client.postMessage({
          type: "SHUSHU_SW_ACTIVATED",
          version: SW_VERSION,
          cacheName: CACHE_NAME,
          isProduction: IS_PRODUCTION_SW,
        });
      }
    })()
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  const replyPort = event.ports && event.ports[0];
  if (!data || typeof data.type !== "string") return;

  if (data.type === "SHUSHU_SW_SKIP_WAITING") {
    event.waitUntil(self.skipWaiting());
    return;
  }

  if (data.type === "SHUSHU_SW_STATUS") {
    if (replyPort) {
      replyPort.postMessage({
        ok: true,
        version: SW_VERSION,
        cacheName: CACHE_NAME,
        cachePrefix: CACHE_PREFIX,
        isProduction: IS_PRODUCTION_SW,
        precacheUrls: getResolvedPrecacheUrls(),
      });
    }
    return;
  }

  if (data.type === "SHUSHU_SW_ENSURE_URLS") {
    event.waitUntil(
      (async () => {
        const rawUrls = Array.isArray(data.urls) ? data.urls : [];
        const cache = await caches.open(CACHE_NAME);
        const failed = [];
        let cachedCount = 0;

        await runWithConcurrency(rawUrls, 6, async (raw) => {
          try {
            const absUrl = toCanonicalUrl(raw);
            const parsed = new URL(absUrl);
            if (isSensitiveOrApiUrl(parsed, null) || !isAllowedRuntimeStaticPath(parsed.pathname)) {
              failed.push({ url: raw, reason: "disallowed_url" });
              return;
            }
            const existing = await cache.match(absUrl);
            if (existing && isSafeCacheableResponse(parsed, existing)) {
              cachedCount += 1;
              return;
            }
            await fetchAndCacheSingle(cache, absUrl);
            cachedCount += 1;
          } catch (err) {
            failed.push({
              url: raw,
              reason: err instanceof Error ? err.message : String(err),
            });
          }
        });

        if (replyPort) {
          replyPort.postMessage({
            ok: failed.length === 0,
            version: SW_VERSION,
            cacheName: CACHE_NAME,
            cachedCount,
            failed,
          });
        }
      })()
    );
    return;
  }

  if (data.type === "SHUSHU_SW_VERIFY_CACHE") {
    event.waitUntil(
      (async () => {
        const rawUrls = Array.isArray(data.urls) ? data.urls : getResolvedPrecacheUrls();
        const cache = await caches.open(CACHE_NAME);
        const missing = [];
        const invalid = [];
        let verifiedCount = 0;

        for (const raw of rawUrls) {
          try {
            const absUrl = toCanonicalUrl(raw);
            const parsed = new URL(absUrl);
            const hit =
              (await cache.match(absUrl)) ||
              (parsed.search ? await cache.match(parsed.origin + parsed.pathname) : undefined);
            if (!hit) {
              missing.push(absUrl);
            } else if (!isSafeCacheableResponse(parsed, hit)) {
              invalid.push(absUrl);
            } else {
              verifiedCount += 1;
            }
          } catch {
            invalid.push(String(raw));
          }
        }

        if (replyPort) {
          replyPort.postMessage({
            ok: missing.length === 0 && invalid.length === 0,
            version: SW_VERSION,
            cacheName: CACHE_NAME,
            verifiedCount,
            missing,
            invalid,
          });
        }
      })()
    );
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Strictly isolate external origins, APIs, private routes, auth headers, sensitive queries & sw.js
  if (isSensitiveOrApiUrl(url, req)) return;

  const indexHtmlAbs = toCanonicalUrl("./index.html");
  const rootAbs = toCanonicalUrl("./");

  // 1. HTML Navigation requests: network-first (discover new deploys), offline fallback to active cache only
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          // Only update cached index.html in dev mode; production cache stays atomic per SW_VERSION
          if (!IS_PRODUCTION_SW && !url.search && isSafeCacheableResponse(url, resp)) {
            const copy1 = resp.clone();
            const copy2 = resp.clone();
            caches
              .open(CACHE_NAME)
              .then((c) => Promise.all([c.put(indexHtmlAbs, copy1), c.put(rootAbs, copy2)]))
              .catch(() => {});
          }
          return resp;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (
            (await cache.match(indexHtmlAbs)) ||
            (await cache.match(rootAbs)) ||
            new Response("Offline app shell not cached", { status: 503, statusText: "Offline" })
          );
        })
    );
    return;
  }

  // 2. offline-manifest.json: network-first so client always detects new build versions when online
  const relPath = getRelativeScopePath(url.pathname);
  if (relPath === "offline-manifest.json") {
    event.respondWith(
      fetch(new Request(req, { cache: "no-cache" }))
        .then((resp) => resp)
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (
            (await cache.match(toCanonicalUrl("./offline-manifest.json"))) ||
            new Response("{}", { status: 503, statusText: "Offline" })
          );
        })
    );
    return;
  }

  // 3. Production static assets: active version cache-first for precached assets; optional static runtime-cached
  if (IS_PRODUCTION_SW) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const exactHit = (await cache.match(url.href)) || (await cache.match(req));
        if (exactHit && isSafeCacheableResponse(url, exactHit)) {
          return exactHit;
        }

        try {
          const netResp = await fetch(req);
          if (isOptionalRuntimeCachePath(url.pathname) && isSafeCacheableResponse(url, netResp)) {
            const copy = netResp.clone();
            cache.put(url.href, copy).catch(() => {});
          }
          return netResp;
        } catch {
          return new Response("", { status: 503, statusText: "Offline" });
        }
      })()
    );
    return;
  }

  // 4. Dev server static assets: network-first + runtime cache only allowed static paths
  event.respondWith(
    fetch(req)
      .then((resp) => {
        if (isAllowedRuntimeStaticPath(url.pathname) && isSafeCacheableResponse(url, resp)) {
          const copyExact = resp.clone();
          const copyStripped = url.search ? resp.clone() : null;
          caches
            .open(CACHE_NAME)
            .then((c) => {
              const ops = [c.put(url.href, copyExact)];
              if (copyStripped) {
                ops.push(c.put(url.origin + url.pathname, copyStripped));
              }
              return Promise.all(ops);
            })
            .catch(() => {});
        }
        return resp;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        const hit =
          (await cache.match(url.href)) ||
          (await cache.match(req)) ||
          (url.search ? await cache.match(url.origin + url.pathname) : undefined);
        if (hit) return hit;

        // Dev-only Vite HMR stub while offline (valid ESM exports so module graph still boots)
        if (url.pathname.startsWith("/@vite/")) {
          return new Response(
            "export function createHotContext(){return {accept(){},dispose(){},prune(){},invalidate(){},on(){},off(){},send(){},data:{}};}\nexport function updateStyle(){}\nexport function removeStyle(){}\nexport default {};\n",
            {
              status: 200,
              headers: { "Content-Type": "application/javascript; charset=utf-8" },
            }
          );
        }
        if (url.pathname.startsWith("/@react-refresh")) {
          return new Response(
            "const noop = () => {}; export default { injectIntoGlobalHook: noop, register: noop, createSignatureFunctionForTransform: () => (t) => t, performReactRefresh: noop };\n",
            {
              status: 200,
              headers: { "Content-Type": "application/javascript; charset=utf-8" },
            }
          );
        }

        return new Response("", { status: 503, statusText: "Offline" });
      })
  );
});
