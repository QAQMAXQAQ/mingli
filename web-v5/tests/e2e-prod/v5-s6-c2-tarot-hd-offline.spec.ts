import { expect, test } from "@playwright/test";

test.describe("V5-S6-C.2 Production Offline HD Tarot Cache & Zero-Network Draw Verification", () => {
  test("V5-S6-C2-HD-PROD-01: First visit precaches all 78 HD 768x1152 tarot WebPs; immediate offline reload draws 1640x960 composite & opens 768x1152 HD single-card zoom with ZERO 503s", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();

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
      // 1. Fresh browser visits production build -> wait ONLY for data-offline-cache=ready (NEVER visit Tarot while online)
      await page.goto(baseURL || "http://127.0.0.1:4176/", { waitUntil: "load" });
      await expect(page.locator("html")).toHaveAttribute("data-offline-cache", "ready", {
        timeout: 30_000,
      });

      const swVersion = await page.locator("html").getAttribute("data-sw-version");
      expect(swVersion).toMatch(/^v5-[0-9a-f]{12}$/);

      // Verify all 78 /tarot/*.webp are genuinely cached in the active production SW cache
      const cachedTarotCount = await page.evaluate(async (ver) => {
        const cache = await caches.open(`shushu-v5-offline-${ver}`);
        const keys = (await cache.keys()).map((r) => new URL(r.url).pathname);
        return keys.filter((p) => /^\/tarot\/[^/]+\.webp$/i.test(p)).length;
      }, swVersion!);
      expect(cachedTarotCount).toBe(78);

      // 2. Immediately go OFFLINE and reload without ever having opened Tarot online
      failedResponses.length = 0;
      pageErrors.length = 0;
      await context.setOffline(true);
      await page.reload({ waitUntil: "load" });
      await expect(page.getByTestId("v5-guide-home")).toBeVisible();

      // 3. Navigate to Tarot & draw 3-card spread completely OFFLINE
      await page.getByTestId("v5-nav-explore").click();
      await page.getByTestId("v5-explore-search").fill("塔罗");
      await page.getByTestId("v5-open-skill-tarot").click();
      await page.getByRole("button", { name: "离线抽牌出图" }).click();

      const compositeImg = page.getByTestId("tarot-spread-composite-img");
      await expect(compositeImg).toBeVisible();
      await expect(page.getByTestId("tarot-cards-grid")).toBeVisible();

      // Verify composite spread physical resolution === 1640x960 offline
      const compDims = await compositeImg.evaluate((el: HTMLImageElement) => ({
        complete: el.complete,
        w: el.naturalWidth,
        h: el.naturalHeight,
      }));
      expect(compDims.complete).toBe(true);
      expect(compDims.w).toBe(1640);
      expect(compDims.h).toBe(960);

      // Verify all 3 drawn single cards load native 768x1152 offline
      for (let i = 0; i < 3; i++) {
        const dims = await page.getByTestId(`tarot-card-img-${i}`).evaluate((el: HTMLImageElement) => ({
          complete: el.complete,
          w: el.naturalWidth,
          h: el.naturalHeight,
        }));
        expect(dims.complete).toBe(true);
        expect(dims.w).toBe(768);
        expect(dims.h).toBe(1152);
      }

      // Open HD single-card zoom offline & verify 768x1152 + close without redraw
      const beforeHist = await page.evaluate(() =>
        JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
      );
      await page.getByTestId("tarot-card-zoom-0").click();
      await expect(page.getByTestId("tarot-hd-zoom-modal")).toBeVisible();
      const zoomDims = await page.getByTestId("tarot-hd-zoom-img").evaluate((el: HTMLImageElement) => ({
        complete: el.complete,
        w: el.naturalWidth,
        h: el.naturalHeight,
      }));
      expect(zoomDims.complete).toBe(true);
      expect(zoomDims.w).toBe(768);
      expect(zoomDims.h).toBe(1152);
      await page.getByTestId("tarot-zoom-close").click();

      const afterHist = await page.evaluate(() =>
        JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
      );
      expect(afterHist[0].id).toBe(beforeHist[0].id);
      expect(afterHist[0].contextJson.seed).toBe(beforeHist[0].contextJson.seed);

      // ZERO 503/4xx/5xx responses and ZERO JS page errors throughout offline Tarot flow
      expect(failedResponses).toEqual([]);
      expect(pageErrors).toEqual([]);
    } finally {
      await context.setOffline(false);
      await context.close();
    }
  });
});
