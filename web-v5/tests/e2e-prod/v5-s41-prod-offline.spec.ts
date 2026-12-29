import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const DIST_DIR = path.resolve(process.cwd(), "dist");

const MIME_MAP: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

async function installClipboardSpy(page: Page) {
  await page.addInitScript(() => {
    (window as any).__copiedTexts = [];
    const writeText = async (text: string) => {
      (window as any).__copiedTexts.push(text);
    };
    try {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText, readText: async () => (window as any).__copiedTexts.at(-1) || "" },
      });
    } catch {
      // Ignore if non-configurable
    }
  });
}

interface ControlledDistServer {
  url: string;
  setRootDir: (dir: string) => void;
  setRequestInterceptor: (
    fn: ((req: http.IncomingMessage, res: http.ServerResponse, pathname: string) => boolean) | null
  ) => void;
  close: () => Promise<void>;
}

async function startControlledDistServer(initialRootDir: string): Promise<ControlledDistServer> {
  let rootDir = initialRootDir;
  let interceptor:
    | ((req: http.IncomingMessage, res: http.ServerResponse, pathname: string) => boolean)
    | null = null;

  const server = http.createServer((req, res) => {
    const rawUrl = req.url || "/";
    const parsed = new URL(rawUrl, "http://127.0.0.1");
    const pathname = decodeURIComponent(parsed.pathname);

    if (interceptor && interceptor(req, res, pathname)) {
      return;
    }

    // Mock same-origin API/private endpoints for isolation testing
    if (pathname.startsWith("/api/") || pathname.startsWith("/v1/")) {
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store, private",
      });
      res.end(JSON.stringify({ secret: "private-api-response-never-cache", path: pathname }));
      return;
    }

    const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const fullPath = path.resolve(rootDir, rel);
    if (!fullPath.startsWith(path.resolve(rootDir))) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_MAP[ext] || "application/octet-stream";
    const body = fs.readFileSync(fullPath);
    res.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": pathname.endsWith("sw.js") || pathname.endsWith("offline-manifest.json") ? "no-cache" : "public, max-age=3600",
    });
    res.end(body);
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("Failed to bind controlled production server");
  }

  return {
    url: `http://127.0.0.1:${addr.port}`,
    setRootDir(dir: string) {
      rootDir = dir;
    },
    setRequestInterceptor(fn) {
      interceptor = fn;
    },
    async close() {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

function createPatchedDistVariant(
  destDir: string,
  opts: {
    versionTag: string;
    buildMarker: string;
    renameEntryAssets?: boolean;
  }
) {
  fs.cpSync(DIST_DIR, destDir, { recursive: true });

  const manifestPath = path.join(destDir, "offline-manifest.json");
  const swPath = path.join(destDir, "sw.js");
  const indexPath = path.join(destDir, "index.html");
  const assetsDir = path.join(destDir, "assets");

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
  const oldVersion: string = manifest.version;
  let indexHtml = fs.readFileSync(indexPath, "utf-8");
  let swCode = fs.readFileSync(swPath, "utf-8");

  indexHtml = indexHtml.replace(
    "</head>",
    `  <meta name="shushu-test-build" content="${opts.buildMarker}" />\n  </head>`
  );

  if (opts.renameEntryAssets) {
    const assetFiles = fs.readdirSync(assetsDir);
    const oldEntryJs = assetFiles.find((f) => /^index-[^.]+\.js$/i.test(f));
    const oldEntryCss = assetFiles.find((f) => /^index-[^.]+\.css$/i.test(f));
    if (!oldEntryJs || !oldEntryCss) {
      throw new Error("Unable to locate built entry JS/CSS in dist/assets");
    }
    const newEntryJs = `index-${opts.buildMarker}bundle.js`;
    const newEntryCss = `index-${opts.buildMarker}style.css`;

    fs.renameSync(path.join(assetsDir, oldEntryJs), path.join(assetsDir, newEntryJs));
    fs.renameSync(path.join(assetsDir, oldEntryCss), path.join(assetsDir, newEntryCss));

    // Update all references in index.html, all JS chunks, manifest, and sw.js
    indexHtml = indexHtml.split(oldEntryJs).join(newEntryJs).split(oldEntryCss).join(newEntryCss);
    swCode = swCode.split(oldEntryJs).join(newEntryJs).split(oldEntryCss).join(newEntryCss);
    manifest.coreUrls = manifest.coreUrls.map((u: string) =>
      u.split(oldEntryJs).join(newEntryJs).split(oldEntryCss).join(newEntryCss)
    );

    for (const file of fs.readdirSync(assetsDir)) {
      if (!file.endsWith(".js")) continue;
      const p = path.join(assetsDir, file);
      const raw = fs.readFileSync(p, "utf-8");
      if (raw.includes(oldEntryJs)) {
        fs.writeFileSync(p, raw.split(oldEntryJs).join(newEntryJs), "utf-8");
      }
    }
  }

  manifest.version = opts.versionTag;
  manifest.cacheName = `${manifest.cachePrefix}${opts.versionTag}`;
  swCode = swCode.split(oldVersion).join(opts.versionTag);

  fs.writeFileSync(indexPath, indexHtml, "utf-8");
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf-8");
  fs.writeFileSync(swPath, swCode, "utf-8");

  return {
    version: manifest.version as string,
    cacheName: manifest.cacheName as string,
    coreUrls: manifest.coreUrls as string[],
  };
}

test.describe("V5-S4.1 Production Vite Preview Offline Cache, Failure Guard & Version Switching", () => {
  test("V5-S4.1-PROD-01: Fresh first visit on production vite preview -> wait ONLY for data-offline-cache=ready -> immediate offline reload (NO prior online reload) has ZERO 503s/white screen and completes offline cast & copy", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await installClipboardSpy(page);

    const failedResponses: Array<{ url: string; status: number }> = [];
    const pageErrors: string[] = [];

    page.on("response", (resp) => {
      if (resp.status() >= 400) {
        failedResponses.push({ url: resp.url(), status: resp.status() });
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });

    try {
      // Brand-new browser first visit — strictly NO prior online reload!
      await page.goto(baseURL || "http://127.0.0.1:4176/", { waitUntil: "load" });

      await expect(page.locator("html")).toHaveAttribute("data-offline-cache", "ready", {
        timeout: 25_000,
      });
      await expect(page.locator("html")).toHaveAttribute("data-sw-status", "active", {
        timeout: 15_000,
      });

      const swVersion = await page.locator("html").getAttribute("data-sw-version");
      expect(swVersion).toMatch(/^v5-[0-9a-f]{12}$/);

      // Verify Cache Storage genuinely holds entry JS, CSS, vendor chunks, lazy chunks, and all 3 core JSONs
      const cacheAudit = await page.evaluate(async (ver) => {
        const cacheName = `shushu-v5-offline-${ver}`;
        const cache = await caches.open(cacheName);
        const keys = (await cache.keys()).map((r) => new URL(r.url).pathname);
        const domAssets = Array.from(
          document.querySelectorAll('script[src], link[rel="stylesheet"][href], link[rel="modulepreload"][href]')
        ).map((el) => {
          const raw = el.tagName === "SCRIPT" ? el.getAttribute("src") : el.getAttribute("href");
          return new URL(raw || "", window.location.href).pathname;
        });
        const missingDomAssets = domAssets.filter((p) => !keys.includes(p));
        return { cacheName, totalCached: keys.length, keys, domAssets, missingDomAssets };
      }, swVersion!);

      expect(cacheAudit.domAssets.length).toBeGreaterThanOrEqual(4); // entry JS + CSS + modulepreload vendors
      expect(cacheAudit.missingDomAssets).toEqual([]);
      expect(cacheAudit.keys.some((k) => /\/assets\/index-[^/]+\.js$/i.test(k))).toBe(true);
      expect(cacheAudit.keys.some((k) => /\/assets\/index-[^/]+\.css$/i.test(k))).toBe(true);
      expect(cacheAudit.keys.some((k) => /\/assets\/react-vendor-[^/]+\.js$/i.test(k))).toBe(true);
      expect(cacheAudit.keys.some((k) => /\/assets\/calendar-vendor-[^/]+\.js$/i.test(k))).toBe(true);
      expect(cacheAudit.keys.some((k) => /\/assets\/ui-icons-[^/]+\.js$/i.test(k))).toBe(true);
      expect(cacheAudit.keys).toContain("/classics/classics_db.json");
      expect(cacheAudit.keys).toContain("/skills/knowledge_index.json");
      expect(cacheAudit.keys).toContain("/books/catalog.json");

      // Clear online response log, go IMMEDIATELY OFFLINE without any extra online reload!
      failedResponses.length = 0;
      pageErrors.length = 0;
      await context.setOffline(true);

      // Immediate offline reload on first-visit cache
      await page.reload({ waitUntil: "load" });

      // ZERO 503s / 4xx / 5xx and ZERO page errors and NOT a white screen!
      expect(failedResponses, `Unexpected HTTP errors during offline reload: ${JSON.stringify(failedResponses)}`).toEqual([]);
      expect(pageErrors, `Unexpected JS pageerrors during offline reload: ${JSON.stringify(pageErrors)}`).toEqual([]);

      await expect(page.getByTestId("v5-guide-home")).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-offline-cache", "ready", {
        timeout: 10_000,
      });

      // Verify CSS actually loaded (not unstyled white screen)
      const rootHasStyles = await page.evaluate(() => {
        const sheets = Array.from(document.styleSheets);
        return sheets.length > 0 && document.body.innerText.trim().length > 40;
      });
      expect(rootHasStyles).toBe(true);

      // 1. Offline cast & copy via Guide -> Explore -> Liuyao (no account, no API key)
      await page.getByTestId("v5-nav-explore").click();
      await page.getByTestId("v5-explore-search").fill("六爻");
      await page
        .locator("article", { hasText: "六爻纳甲" })
        .first()
        .getByRole("button", { name: "使用此术数" })
        .click();
      await page.getByRole("button", { name: "仅离线起卦" }).click();

      await page.getByRole("tab", { name: "提示词" }).click();
      await expect(page.getByTestId("v5-s4-nine-step-bar")).toHaveAttribute("data-all-passed", "true");
      const liuyaoTextarea = page.getByLabel("提示词预览与编辑");
      const liuyaoEdited = `${await liuyaoTextarea.inputValue()}\n\n【生产首访离线验证-六爻】`;
      await liuyaoTextarea.fill(liuyaoEdited);
      await page.getByTestId("v5-s4-fixed-copy-btn").click();
      await expect(page.getByTestId("v5-s4-fixed-copy-btn")).toContainText("已复制");
      expect(await page.evaluate(() => (window as any).__copiedTexts.at(-1))).toBe(liuyaoEdited);

      // Offline AI pre-send preview warns offline & disables Send while Copy still succeeds
      await page.getByTestId("v5-s4-open-ai-preview-btn").click();
      await expect(page.getByTestId("v5-s4-preview-channel-box")).toContainText("离线状态");
      await expect(page.getByTestId("v5-s4-confirm-send-ai")).toBeDisabled();
      await page.getByRole("button", { name: "关闭发送前预览" }).click();

      // 2. Also verify Bazi (exercises calendar-vendor + ChartFormScreen + ReportChatScreen lazy chunks offline!)
      await page.getByRole("button", { name: "返回上一页" }).click();
      await page.getByRole("button", { name: "返回", exact: true }).click();
      await page.getByTestId("v5-explore-search").fill("四柱八字");
      await page
        .locator("article", { hasText: "四柱八字（问真细盘）" })
        .first()
        .getByRole("button", { name: "使用此术数" })
        .click();
      await page.getByRole("button", { name: "仅离线秒出盘" }).click();
      await page.getByRole("tab", { name: "提示词" }).click();
      await expect(page.getByLabel("提示词预览与编辑")).toHaveValue(/距今前后 5 年大运与流年走势解读/);
      await page.getByTestId("v5-s4-fixed-copy-btn").click();
      await expect(page.getByTestId("v5-s4-fixed-copy-btn")).toContainText("已复制");

      expect(failedResponses).toEqual([]);
      expect(pageErrors).toEqual([]);
    } finally {
      await context.setOffline(false);
      await context.close();
    }
  });

  test("V5-S4.1-PROD-02: Core asset HTTP 500 & SPA text/html poisoning MUST NOT fake ready; bounded auto-retry & manual UI retry recover cleanly into real offline readiness", async ({
    browser,
  }) => {
    const server = await startControlledDistServer(DIST_DIR);

    try {
      // --- Part A: Permanent HTTP 500 on core asset classics_db.json -> MUST become failed (NEVER ready), then UI retry recovers ---
      let failClassics = true;
      server.setRequestInterceptor((_req, res, pathname) => {
        if (failClassics && pathname === "/classics/classics_db.json") {
          res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("Simulated 500 core asset outage");
          return true;
        }
        return false;
      });

      const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const pageA = await ctxA.newPage();
      try {
        await pageA.goto(server.url, { waitUntil: "load" });

        // Must settle into "failed" after bounded retries (NEVER "ready")
        await expect(pageA.locator("html")).toHaveAttribute("data-offline-cache", "failed", {
          timeout: 20_000,
        });
        const errAttr = await pageA.locator("html").getAttribute("data-offline-cache-error");
        expect(errAttr).toBeTruthy();

        // Check GuideMeView surfaces failure honestly and provides manual retry button
        await pageA.getByTestId("v5-nav-me").click();
        await expect(pageA.getByTestId("v5-me-offline-status")).toHaveAttribute("data-status", "failed");
        await expect(pageA.getByTestId("v5-me-offline-retry")).toBeVisible();

        // Restore server & click manual UI retry -> genuinely transitions to "ready"
        failClassics = false;
        await pageA.getByTestId("v5-me-offline-retry").click();
        await expect(pageA.locator("html")).toHaveAttribute("data-offline-cache", "ready", {
          timeout: 20_000,
        });
        await expect(pageA.getByTestId("v5-me-offline-status")).toHaveAttribute("data-status", "ready");

        // Immediately go offline & reload -> ZERO 503s
        const offlineErrorsA: number[] = [];
        pageA.on("response", (r) => {
          if (r.status() >= 400) offlineErrorsA.push(r.status());
        });
        await ctxA.setOffline(true);
        await pageA.reload({ waitUntil: "load" });
        expect(offlineErrorsA).toEqual([]);
        await expect(pageA.getByTestId("v5-guide-home")).toBeVisible();
      } finally {
        await ctxA.setOffline(false);
        await ctxA.close();
      }

      // --- Part B: SPA HTML-for-JS poisoning (200 OK text/html for a lazy .js chunk) -> MUST NOT fake ready ---
      let poisonLazyJs = true;
      server.setRequestInterceptor((_req, res, pathname) => {
        if (poisonLazyJs && /\/assets\/CastScreen-[^/]+\.js$/i.test(pathname)) {
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          res.end("<!doctype html><html><body>Poisoned SPA Fallback</body></html>");
          return true;
        }
        return false;
      });

      const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const pageB = await ctxB.newPage();
      try {
        await pageB.goto(server.url, { waitUntil: "load" });
        await expect(pageB.locator("html")).toHaveAttribute("data-offline-cache", "failed", {
          timeout: 20_000,
        });

        // Restore real JS & fire browser "online" event -> auto-recovers to "ready"
        poisonLazyJs = false;
        await pageB.evaluate(() => window.dispatchEvent(new Event("online")));
        await expect(pageB.locator("html")).toHaveAttribute("data-offline-cache", "ready", {
          timeout: 20_000,
        });
      } finally {
        await ctxB.close();
      }

      // --- Part C: Transient failure (1st precache hit returns 503, 2nd hit returns 200) -> bounded auto-retry succeeds automatically ---
      let transientHits = 0;
      server.setRequestInterceptor((_req, res, pathname) => {
        if (/\/assets\/TarotScreen-[^/]+\.js$/i.test(pathname)) {
          transientHits += 1;
          // Home page never loads TarotScreen eagerly, so hit #1 is deterministically SW install attempt 1
          if (transientHits === 1) {
            res.writeHead(503, { "Content-Type": "text/plain" });
            res.end("Transient 503 during SW install attempt 1");
            return true;
          }
        }
        return false;
      });

      const ctxC = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const pageC = await ctxC.newPage();
      try {
        await pageC.goto(server.url, { waitUntil: "load" });
        await expect(pageC.locator("html")).toHaveAttribute("data-offline-cache", "ready", {
          timeout: 25_000,
        });
        expect(transientHits).toBeGreaterThanOrEqual(2);
        const attemptsAttr = Number(await pageC.locator("html").getAttribute("data-offline-cache-attempts"));
        expect(attemptsAttr).toBeGreaterThanOrEqual(2);

        const offlineErrorsC: number[] = [];
        pageC.on("response", (r) => {
          if (r.status() >= 400) offlineErrorsC.push(r.status());
        });
        await ctxC.setOffline(true);
        await pageC.reload({ waitUntil: "load" });
        expect(offlineErrorsC).toEqual([]);
        await expect(pageC.getByTestId("v5-guide-home")).toBeVisible();
      } finally {
        await ctxC.setOffline(false);
        await ctxC.close();
      }
    } finally {
      await server.close();
    }
  });

  test("V5-S4.1-PROD-03: Production version update (v1 -> v2) switches caches cleanly, deletes ONLY old V5 cache, preserves foreign caches, isolates API/private data, and rejects broken v3 without destroying v2", async ({
    browser,
  }) => {
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), "shushu-v5-s41-"));
    const v1Dir = path.join(tmpBase, "v1");
    const v2Dir = path.join(tmpBase, "v2");
    const v3Dir = path.join(tmpBase, "v3");

    const v1Info = createPatchedDistVariant(v1Dir, {
      versionTag: "v5-e2e-ver1",
      buildMarker: "v1",
      renameEntryAssets: false,
    });
    const v2Info = createPatchedDistVariant(v2Dir, {
      versionTag: "v5-e2e-ver2",
      buildMarker: "v2",
      renameEntryAssets: true,
    });
    const v3Info = createPatchedDistVariant(v3Dir, {
      versionTag: "v5-e2e-ver3",
      buildMarker: "v3",
      renameEntryAssets: true,
    });

    const server = await startControlledDistServer(v1Dir);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await installClipboardSpy(page);

    try {
      // 1. Fresh browser visits v1 -> wait for v1 ready
      await page.goto(server.url, { waitUntil: "load" });
      await expect(page.locator("html")).toHaveAttribute("data-offline-cache", "ready", {
        timeout: 25_000,
      });
      await expect(page.locator("html")).toHaveAttribute("data-sw-version", v1Info.version);
      await expect(page.locator('meta[name="shushu-test-build"]')).toHaveAttribute("content", "v1");

      // 2. Plant an unrelated foreign cache + fire sensitive/API requests + store private localStorage data
      const isolationCheck = await page.evaluate(async () => {
        const foreignCache = await caches.open("unrelated-foreign-cache-keep");
        await foreignCache.put(
          "/foreign-note.txt",
          new Response("do-not-delete-me", { status: 200, headers: { "Content-Type": "text/plain" } })
        );

        // Save private personal key & profile in localStorage (must never leak into Cache Storage)
        window.localStorage.setItem(
          "shushu_v5_settings",
          JSON.stringify({
            theme: "paper",
            language: "zh-CN",
            fontSize: "md",
            llmProvider: "openai_compat",
            llmBaseUrl: "https://mock-private.local/v1",
            llmApiKey: "sk-top-secret-user-key-999",
            llmModel: "deepseek-chat",
            visionBaseUrl: "",
            visionApiKey: "",
            visionModel: "",
            defaultTone: "balanced",
            preferredAiChannel: "external_copy",
          })
        );

        // Trigger same-origin sensitive API calls (GET/POST/Auth header/sensitive query)
        await fetch("/api/user/profile");
        await fetch("/v1/chat/completions?api_key=sk-secret-query");
        await fetch("/v1/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer sk-post-secret" },
          body: JSON.stringify({ prompt: "private question" }),
        });
        await fetch("/classics/classics_db.json?token=should-never-cache", {
          headers: { Authorization: "Bearer sk-header-secret" },
        });

        const allKeys = await caches.keys();
        const leakedEntries: string[] = [];
        for (const k of allKeys) {
          if (!k.startsWith("shushu-v5-offline-")) continue;
          const c = await caches.open(k);
          for (const req of await c.keys()) {
            const u = new URL(req.url);
            if (
              u.pathname.startsWith("/api/") ||
              u.pathname.startsWith("/v1/") ||
              u.search.includes("api_key") ||
              u.search.includes("token=") ||
              u.pathname.endsWith("/sw.js")
            ) {
              leakedEntries.push(req.url);
            }
          }
        }
        return { allKeys, leakedEntries };
      });

      expect(isolationCheck.leakedEntries).toEqual([]);
      expect(isolationCheck.allKeys).toContain(v1Info.cacheName);
      expect(isolationCheck.allKeys).toContain("unrelated-foreign-cache-keep");

      // 3. Deploy v2 on server (new hashed entry JS/CSS + new SW version) and reload online
      server.setRootDir(v2Dir);
      await page.reload({ waitUntil: "load" });

      await expect(page.locator('meta[name="shushu-test-build"]')).toHaveAttribute("content", "v2");
      await expect(page.locator("html")).toHaveAttribute("data-sw-version", v2Info.version, {
        timeout: 25_000,
      });
      await expect(page.locator("html")).toHaveAttribute("data-offline-cache", "ready", {
        timeout: 25_000,
      });

      // Verify old V5 cache deleted, new V5 cache active, foreign cache 100% preserved!
      const cacheStateAfterV2 = await page.evaluate(async () => {
        const keys = await caches.keys();
        const foreign = await caches.open("unrelated-foreign-cache-keep");
        const foreignHit = await foreign.match("/foreign-note.txt");
        const foreignText = foreignHit ? await foreignHit.text() : null;
        return { keys, foreignText };
      });

      expect(cacheStateAfterV2.keys).toContain(v2Info.cacheName);
      expect(cacheStateAfterV2.keys).not.toContain(v1Info.cacheName);
      expect(cacheStateAfterV2.keys).toContain("unrelated-foreign-cache-keep");
      expect(cacheStateAfterV2.foreignText).toBe("do-not-delete-me");

      // 4. Immediately go OFFLINE right after v2 upgrade -> reload serves v2 cleanly with ZERO 503s!
      const offlineErrorsV2: Array<{ url: string; status: number }> = [];
      page.on("response", (r) => {
        if (r.status() >= 400) offlineErrorsV2.push({ url: r.url(), status: r.status() });
      });

      await context.setOffline(true);
      await page.reload({ waitUntil: "load" });

      expect(offlineErrorsV2).toEqual([]);
      await expect(page.locator('meta[name="shushu-test-build"]')).toHaveAttribute("content", "v2");
      await expect(page.getByTestId("v5-guide-home")).toBeVisible();

      // Cast & copy offline on v2
      await page.getByTestId("v5-nav-explore").click();
      await page.getByTestId("v5-explore-search").fill("六爻");
      await page
        .locator("article", { hasText: "六爻纳甲" })
        .first()
        .getByRole("button", { name: "使用此术数" })
        .click();
      await page.getByRole("button", { name: "仅离线起卦" }).click();
      await page.getByRole("tab", { name: "提示词" }).click();
      await page.getByTestId("v5-s4-fixed-copy-btn").click();
      await expect(page.getByTestId("v5-s4-fixed-copy-btn")).toContainText("已复制");

      // 5. Deploy BROKEN v3 (one required v3 asset returns 500) -> MUST NOT fake ready & MUST preserve v2 + foreign caches!
      await context.setOffline(false);
      server.setRootDir(v3Dir);
      server.setRequestInterceptor((_req, res, pathname) => {
        if (pathname === "/books/catalog.json") {
          res.writeHead(500, { "Content-Type": "text/plain" });
          res.end("Broken v3 core asset");
          return true;
        }
        return false;
      });

      await page.reload({ waitUntil: "load" });
      await expect(page.locator("html")).toHaveAttribute("data-offline-cache", "failed", {
        timeout: 25_000,
      });

      const cacheStateAfterBrokenV3 = await page.evaluate(async () => {
        const keys = await caches.keys();
        const foreign = await caches.open("unrelated-foreign-cache-keep");
        const foreignHit = await foreign.match("/foreign-note.txt");
        return { keys, foreignText: foreignHit ? await foreignHit.text() : null };
      });

      expect(cacheStateAfterBrokenV3.keys).toContain(v2Info.cacheName);
      expect(cacheStateAfterBrokenV3.keys).not.toContain(v3Info.cacheName);
      expect(cacheStateAfterBrokenV3.keys).toContain("unrelated-foreign-cache-keep");
      expect(cacheStateAfterBrokenV3.foreignText).toBe("do-not-delete-me");
    } finally {
      await context.setOffline(false);
      await context.close();
      await server.close();
      fs.rmSync(tmpBase, { recursive: true, force: true });
    }
  });
});
