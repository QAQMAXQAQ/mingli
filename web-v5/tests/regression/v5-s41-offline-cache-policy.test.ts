import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  CORE_OFFLINE_DATA_URLS,
  OFFLINE_CACHE_PREFIX,
  dedupeCanonicalUrls,
  isAllowedRuntimeStaticPath,
  isExpectedAssetContentType,
  isSafeCacheableResponseMeta,
  isSensitiveOrApiUrl,
  parseOfflineManifest,
  shouldDeleteCacheKeyOnActivate,
} from "../../src/utils/offlineCachePolicy.ts";

const ROOT = process.cwd();
const ORIGIN = "http://127.0.0.1:4176";

test("V5-S4.1-REG-01: API, private data, sensitive headers/queries & cross-origin URLs are strictly isolated from offline cache", () => {
  // Cross-origin LLM & third-party endpoints must always be blocked
  assert.equal(isSensitiveOrApiUrl("https://api.openai.com/v1/chat/completions", ORIGIN), true);
  assert.equal(isSensitiveOrApiUrl("https://api.deepseek.com/chat/completions", ORIGIN), true);
  assert.equal(
    isSensitiveOrApiUrl("https://generativelanguage.googleapis.com/v1beta/models/gemini:generateContent", ORIGIN),
    true
  );

  // Same-origin API, auth, private data, and SW script itself must never be cached
  const blockedSameOrigin = [
    `${ORIGIN}/api/interpret`,
    `${ORIGIN}/v1/chat/completions`,
    `${ORIGIN}/v1beta/models/gemini:generateContent`,
    `${ORIGIN}/auth/login`,
    `${ORIGIN}/user/profile`,
    `${ORIGIN}/profiles/export`,
    `${ORIGIN}/history/123`,
    `${ORIGIN}/private/backup.json`,
    `${ORIGIN}/billing/status`,
    `${ORIGIN}/sw.js`,
    `${ORIGIN}/classics/classics_db.json?api_key=sk-123`,
    `${ORIGIN}/classics/classics_db.json?token=abc`,
    `${ORIGIN}/assets/index-abc.js?question=secret`,
    `${ORIGIN}/books/catalog.json?birth=1992-01-01`,
  ];
  for (const url of blockedSameOrigin) {
    assert.equal(isSensitiveOrApiUrl(url, ORIGIN), true, `Must isolate sensitive URL: ${url}`);
  }

  // Sensitive auth headers force isolation even on otherwise static paths
  assert.equal(
    isSensitiveOrApiUrl(`${ORIGIN}/classics/classics_db.json`, ORIGIN, ["Authorization"]),
    true
  );
  assert.equal(
    isSensitiveOrApiUrl(`${ORIGIN}/assets/index-abc.js`, ORIGIN, ["x-api-key"]),
    true
  );
  assert.equal(
    isSensitiveOrApiUrl(`${ORIGIN}/assets/index-abc.js`, ORIGIN, ["x-goog-api-key"]),
    true
  );

  // Legitimate same-origin static assets pass isolation & static path allowlist
  const allowedStatic = [
    `${ORIGIN}/`,
    `${ORIGIN}/index.html`,
    `${ORIGIN}/offline-manifest.json`,
    `${ORIGIN}/assets/index-abc123.js`,
    `${ORIGIN}/assets/index-def456.css`,
    `${ORIGIN}/assets/calendar-vendor-xyz.js`,
    `${ORIGIN}/classics/classics_db.json`,
    `${ORIGIN}/skills/knowledge_index.json`,
    `${ORIGIN}/skills/bazi.md`,
    `${ORIGIN}/books/catalog.json`,
    `${ORIGIN}/books/zhouyi.json`,
    `${ORIGIN}/tarot/major-00.webp`,
  ];
  for (const url of allowedStatic) {
    assert.equal(isSensitiveOrApiUrl(url, ORIGIN), false, `Static asset wrongly blocked: ${url}`);
    assert.equal(
      isAllowedRuntimeStaticPath(new URL(url).pathname, "/", false),
      true,
      `Static asset not in prod allowlist: ${url}`
    );
  }

  // Arbitrary unknown same-origin paths are rejected from prod runtime cache
  assert.equal(isAllowedRuntimeStaticPath("/random-dynamic-endpoint", "/", false), false);
  assert.equal(isAllowedRuntimeStaticPath("/src/main.tsx", "/", false), false);
  assert.equal(isAllowedRuntimeStaticPath("/src/main.tsx", "/", true), true);
});

test("V5-S4.1-REG-02: Response validation rejects 5xx/4xx, no-store/private, Set-Cookie, and SPA text/html poisoning of JS/CSS/JSON", () => {
  // Valid production assets pass
  assert.equal(
    isSafeCacheableResponseMeta({
      ok: true,
      status: 200,
      type: "basic",
      contentType: "application/javascript; charset=utf-8",
      cacheControl: "public, max-age=31536000",
      hasSetCookie: false,
      vary: null,
      pathname: "/assets/index-123.js",
      isDevMode: false,
    }),
    true
  );
  assert.equal(
    isSafeCacheableResponseMeta({
      ok: true,
      status: 200,
      type: "basic",
      contentType: "text/css; charset=utf-8",
      cacheControl: null,
      hasSetCookie: false,
      vary: null,
      pathname: "/assets/index-123.css",
      isDevMode: false,
    }),
    true
  );

  // SPA fallback text/html served for JS/CSS/JSON MUST be rejected (prevents poisoned cache)
  for (const poisonedPath of [
    "/assets/index-123.js",
    "/assets/index-123.css",
    "/classics/classics_db.json",
  ]) {
    assert.equal(
      isExpectedAssetContentType(poisonedPath, "text/html; charset=utf-8", false),
      false,
      `HTML response must be rejected for ${poisonedPath}`
    );
    assert.equal(
      isSafeCacheableResponseMeta({
        ok: true,
        status: 200,
        type: "basic",
        contentType: "text/html; charset=utf-8",
        cacheControl: null,
        hasSetCookie: false,
        vary: null,
        pathname: poisonedPath,
        isDevMode: false,
      }),
      false
    );
  }

  // Dev mode allows JS-wrapped CSS modules (/src/index.css) while prod requires real text/css
  assert.equal(isExpectedAssetContentType("/src/index.css", "text/javascript", false), false);
  assert.equal(isExpectedAssetContentType("/src/index.css", "text/javascript", true), true);

  // Non-200, no-store, private, Set-Cookie, Vary: Authorization/Cookie, opaque responses rejected
  const badCases = [
    { status: 503, ok: false },
    { status: 500, ok: false },
    { status: 404, ok: false },
    { type: "opaque" },
    { cacheControl: "no-store" },
    { cacheControl: "private, max-age=60" },
    { hasSetCookie: true },
    { vary: "Authorization" },
    { vary: "Cookie, Accept-Encoding" },
  ];
  for (const override of badCases) {
    assert.equal(
      isSafeCacheableResponseMeta({
        ok: true,
        status: 200,
        type: "basic",
        contentType: "application/json",
        cacheControl: null,
        hasSetCookie: false,
        vary: null,
        pathname: "/classics/classics_db.json",
        ...override,
      }),
      false,
      `Bad response meta must not be cached: ${JSON.stringify(override)}`
    );
  }
});

test("V5-S4.1-REG-03: Version cleanup deletes ONLY older shushu-v5-offline-* caches and preserves foreign caches; manifest parser validates schema strictly", () => {
  const active = `${OFFLINE_CACHE_PREFIX}v5-newversion1`;

  // Older V5 offline caches ARE cleaned up
  assert.equal(shouldDeleteCacheKeyOnActivate(`${OFFLINE_CACHE_PREFIX}v1`, active), true);
  assert.equal(shouldDeleteCacheKeyOnActivate(`${OFFLINE_CACHE_PREFIX}v5-oldversion0`, active), true);
  assert.equal(shouldDeleteCacheKeyOnActivate(`${OFFLINE_CACHE_PREFIX}dev-v1`, active), true);

  // Current active cache is NOT deleted
  assert.equal(shouldDeleteCacheKeyOnActivate(active, active), false);

  // Unrelated/foreign caches are NEVER deleted
  for (const foreign of [
    "unrelated-user-cache",
    "third-party-assets-v2",
    "workbox-precache-v2",
    "shushu-v4-offline-v1",
    "custom-notes-cache",
    "",
  ]) {
    assert.equal(
      shouldDeleteCacheKeyOnActivate(foreign, active),
      false,
      `Foreign cache must never be deleted: ${foreign}`
    );
  }

  // Manifest parser validation
  const valid = parseOfflineManifest({
    schemaVersion: 1,
    version: "v5-abcdef123456",
    cachePrefix: OFFLINE_CACHE_PREFIX,
    cacheName: `${OFFLINE_CACHE_PREFIX}v5-abcdef123456`,
    coreUrls: ["./", "./index.html", "./assets/index-1.js"],
  });
  assert.ok(valid);
  assert.equal(valid.version, "v5-abcdef123456");

  // Rejects mismatched cacheName, wrong prefix, empty coreUrls, wrong schema
  assert.equal(
    parseOfflineManifest({
      schemaVersion: 1,
      version: "v5-abcdef123456",
      cachePrefix: OFFLINE_CACHE_PREFIX,
      cacheName: "foreign-cache-name",
      coreUrls: ["./"],
    }),
    null
  );
  assert.equal(
    parseOfflineManifest({
      schemaVersion: 2,
      version: "v5-abcdef123456",
      cachePrefix: OFFLINE_CACHE_PREFIX,
      cacheName: `${OFFLINE_CACHE_PREFIX}v5-abcdef123456`,
      coreUrls: ["./"],
    }),
    null
  );
  assert.equal(
    parseOfflineManifest({
      schemaVersion: 1,
      version: "v5-abcdef123456",
      cachePrefix: OFFLINE_CACHE_PREFIX,
      cacheName: `${OFFLINE_CACHE_PREFIX}v5-abcdef123456`,
      coreUrls: [],
    }),
    null
  );

  // Canonical deduplication strips hashes and duplicates
  const deduped = dedupeCanonicalUrls(
    ["./", "./index.html", `${ORIGIN}/index.html#top`, "./assets/a.js"],
    `${ORIGIN}/`
  );
  assert.deepEqual(deduped, [
    `${ORIGIN}/`,
    `${ORIGIN}/index.html`,
    `${ORIGIN}/assets/a.js`,
  ]);
});

test("V5-S4.1-REG-04: Public SW source & core data paths have no broken URLs, no silent install swallow, and dist manifest covers 100% of built assets when present", () => {
  const swSource = fs.readFileSync(path.join(ROOT, "public/sw.js"), "utf-8");
  const offlineCacheSource = fs.readFileSync(path.join(ROOT, "src/utils/offlineCache.ts"), "utf-8");

  // Previous S4 bug: ./classics/knowledge_index.json did not exist (real path is ./skills/knowledge_index.json)
  assert.equal(
    swSource.includes("./classics/knowledge_index.json"),
    false,
    "public/sw.js must not reference non-existent ./classics/knowledge_index.json"
  );
  assert.equal(
    offlineCacheSource.includes("./classics/knowledge_index.json"),
    false,
    "src/utils/offlineCache.ts must not reference non-existent ./classics/knowledge_index.json"
  );

  // Every declared CORE_OFFLINE_DATA_URLS file MUST physically exist in public/
  for (const relUrl of CORE_OFFLINE_DATA_URLS) {
    const diskPath = path.join(ROOT, "public", relUrl.replace(/^\.\//, ""));
    assert.equal(fs.existsSync(diskPath), true, `Missing core offline data file in public/: ${relUrl}`);
  }

  // public/sw.js must preserve build placeholders and prefix-only cleanup
  assert.equal(swSource.includes("__SHUSHU_V5_SW_VERSION__"), true);
  assert.equal(swSource.includes("/*__SHUSHU_V5_PRECACHE_MANIFEST__*/ null"), true);
  assert.equal(swSource.includes('const CACHE_PREFIX = "shushu-v5-offline-";'), true);
  assert.equal(swSource.includes("k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME"), true);

  // If production dist/ has already been built, verify dist/offline-manifest.json & dist/sw.js consistency
  const distManifestPath = path.join(ROOT, "dist/offline-manifest.json");
  const distSwPath = path.join(ROOT, "dist/sw.js");
  const distAssetsDir = path.join(ROOT, "dist/assets");
  if (fs.existsSync(distManifestPath) && fs.existsSync(distSwPath) && fs.existsSync(distAssetsDir)) {
    const manifest = parseOfflineManifest(JSON.parse(fs.readFileSync(distManifestPath, "utf-8")));
    assert.ok(manifest, "dist/offline-manifest.json must parse cleanly");

    const actualAssets = fs
      .readdirSync(distAssetsDir)
      .filter((f) => /\.(js|mjs|css)$/i.test(f))
      .map((f) => `./assets/${f}`);
    for (const assetUrl of actualAssets) {
      assert.equal(
        manifest.coreUrls.includes(assetUrl),
        true,
        `dist/offline-manifest.json missing built asset: ${assetUrl}`
      );
    }
    for (const coreDataUrl of CORE_OFFLINE_DATA_URLS) {
      assert.equal(
        manifest.coreUrls.includes(coreDataUrl),
        true,
        `dist/offline-manifest.json missing core data asset: ${coreDataUrl}`
      );
    }

    const distSw = fs.readFileSync(distSwPath, "utf-8");
    assert.equal(
      distSw.includes('"__SHUSHU_V5_SW_VERSION__"'),
      false,
      "dist/sw.js must have SW_VERSION_TOKEN replaced with real build hash"
    );
    assert.equal(
      distSw.includes("/*__SHUSHU_V5_PRECACHE_MANIFEST__*/ null"),
      false,
      "dist/sw.js must have BAKED_PRECACHE_URLS replaced with real manifest array"
    );
    assert.equal(distSw.includes(manifest.version), true);
  }
});
