import { expect, test, type Page } from "@playwright/test";

async function resetMobileGuide(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.evaluate(() => {
    window.localStorage.clear();
    window.localStorage.setItem("shushu_v5_app_mode", "guide");
  });
  await page.reload();
}

test.describe("V5-S6-C.2 HD Tarot Assets, 2:3 Composite Canvas, 3D Flip & Single-Card Zoom (Mobile 390px)", () => {
  test("V5-S6-C2-HD-E2E-01: Fresh 3-card draw produces 1640x960 HD composite, loads 768x1152 cards, keeps 3D flip, opens HD single-card zoom with consistent orientation, and closing never redraws", async ({
    page,
  }) => {
    await resetMobileGuide(page);

    // Open Tarot & draw offline 3-card spread
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("塔罗");
    await page.getByTestId("v5-open-skill-tarot").click();
    await page.getByRole("button", { name: "离线抽牌出图" }).click();

    // Wait for composite spread image & HD single-card grid
    const compositeImg = page.getByTestId("tarot-spread-composite-img");
    await expect(compositeImg).toBeVisible();
    await expect(page.getByTestId("tarot-cards-grid")).toBeVisible();

    // Verify 0 horizontal overflow on 390px mobile
    const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflowX).toBeLessThanOrEqual(2);

    // Record exact report ID, seed & cards before any zoom/flip interaction
    const beforeHist = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
    );
    expect(beforeHist.length).toBe(1);
    const reportId = beforeHist[0].id;
    const reportSeed = beforeHist[0].contextJson.seed;
    const drawnCards = beforeHist[0].contextJson.cards as Array<{
      id: string;
      name_zh: string;
      orientation: "正位" | "逆位";
      rotation_degrees: 0 | 180;
    }>;
    expect(drawnCards.length).toBe(3);

    // Verify composite spread physical resolution === 1640x960 (upgraded from legacy 750x506, exact 2:3 cards)
    const compositeDims = await compositeImg.evaluate((el: HTMLImageElement) => ({
      complete: el.complete,
      naturalWidth: el.naturalWidth,
      naturalHeight: el.naturalHeight,
    }));
    expect(compositeDims.complete).toBe(true);
    expect(compositeDims.naturalWidth).toBe(1640);
    expect(compositeDims.naturalHeight).toBe(960);

    // Verify every single-card <img> loads native 768x1152 HD WebP without aspect distortion
    for (let i = 0; i < 3; i++) {
      const cardImg = page.getByTestId(`tarot-card-img-${i}`);
      await expect(cardImg).toBeVisible();
      const info = await cardImg.evaluate((el: HTMLImageElement) => {
        const rect = el.getBoundingClientRect();
        return {
          complete: el.complete,
          naturalWidth: el.naturalWidth,
          naturalHeight: el.naturalHeight,
          renderedRatio: rect.height > 0 ? rect.width / rect.height : 0,
          reversedAttr: el.getAttribute("data-reversed"),
        };
      });
      expect(info.complete).toBe(true);
      expect(info.naturalWidth).toBe(768);
      expect(info.naturalHeight).toBe(1152);
      expect(Math.abs(info.renderedRatio - 2 / 3)).toBeLessThan(0.03);
      expect(info.reversedAttr).toBe(drawnCards[i].orientation === "逆位" ? "true" : "false");
    }

    // Test 3D flip preservation on card 0 (front -> back -> open HD zoom from back -> close -> back still preserved -> unflip)
    const card3d0 = page.getByTestId("tarot-card-3d-0");
    await expect(card3d0).toHaveAttribute("data-flipped", "false");
    await page.getByTestId("tarot-card-flip-0").click();
    await expect(card3d0).toHaveAttribute("data-flipped", "true");

    // Open HD single-card zoom modal from the flipped back
    await page.getByTestId("tarot-card-back-zoom-0").click();
    const zoomModal = page.getByTestId("tarot-hd-zoom-modal");
    await expect(zoomModal).toBeVisible();

    const zoomImg = page.getByTestId("tarot-hd-zoom-img");
    await expect(zoomImg).toBeVisible();
    const zoomDims = await zoomImg.evaluate((el: HTMLImageElement) => ({
      complete: el.complete,
      naturalWidth: el.naturalWidth,
      naturalHeight: el.naturalHeight,
      reversedAttr: el.getAttribute("data-reversed"),
      transform: window.getComputedStyle(el).transform,
    }));
    expect(zoomDims.complete).toBe(true);
    expect(zoomDims.naturalWidth).toBe(768);
    expect(zoomDims.naturalHeight).toBe(1152);
    const card0Reversed = drawnCards[0].orientation === "逆位";
    expect(zoomDims.reversedAttr).toBe(card0Reversed ? "true" : "false");
    if (card0Reversed) {
      expect(zoomDims.transform).toContain("-1");
    } else {
      expect(zoomDims.transform).toBe("none");
    }
    await expect(page.getByTestId("tarot-hd-zoom-orientation")).toHaveText(drawnCards[0].orientation);

    // Cycle magnification scale 1x -> 1.5x -> 2x -> 1x
    const scaleBtn = page.getByTestId("tarot-zoom-scale-btn");
    await expect(scaleBtn).toHaveText("1x");
    await scaleBtn.click();
    await expect(scaleBtn).toHaveText("1.5x");
    await scaleBtn.click();
    await expect(scaleBtn).toHaveText("2x");
    await scaleBtn.click();
    await expect(scaleBtn).toHaveText("1x");

    // Close modal via close button -> no redraw, card 0 stays flipped until unflipped
    await page.getByTestId("tarot-zoom-close").click();
    await expect(zoomModal).toHaveCount(0);
    await expect(card3d0).toHaveAttribute("data-flipped", "true");
    await page.getByTestId("tarot-card-unflip-0").click();
    await expect(card3d0).toHaveAttribute("data-flipped", "false");

    // Open HD single-card zoom directly from front button on card 1, close via browser goBack() -> closes modal only, no redraw!
    await page.getByTestId("tarot-card-zoom-1").click();
    await expect(zoomModal).toBeVisible();
    await expect(page.getByTestId("tarot-hd-zoom-orientation")).toHaveText(drawnCards[1].orientation);
    await page.goBack();
    await expect(zoomModal).toHaveCount(0);
    await expect(page.getByTestId("tarot-cards-grid")).toBeVisible();

    // Assert exact same report ID, seed, and cards (ZERO redraw!)
    const afterHist = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
    );
    expect(afterHist.length).toBe(1);
    expect(afterHist[0].id).toBe(reportId);
    expect(afterHist[0].contextJson.seed).toBe(reportSeed);
    expect(afterHist[0].contextJson.cards.map((c: any) => `${c.id}:${c.orientation}`)).toEqual(
      drawnCards.map((c) => `${c.id}:${c.orientation}`)
    );
  });

  test("V5-S6-C2-HD-E2E-02: Legacy/saved tarot report (empty imagesBase64, missing image_url fallback, mixed upright & reversed) renders 768x1152 HD single cards with exact rotation parity", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    const legacySessionId = "rep_legacy_tarot_hd_compat";
    const legacySeed = "a1b2c3d4e5f60708";
    await page.evaluate(
      ({ id, seed }) => {
        window.localStorage.clear();
        window.localStorage.setItem("shushu_v5_app_mode", "guide");
        const legacyHistory = [
          {
            id,
            createdAt: "2026-03-20T09:30:00.000Z",
            skillId: "tarot",
            skillName: "塔罗 · 三牌阵",
            tone: "balanced",
            question: "测试旧报告高清兼容与正逆位一致",
            contextJson: {
              deck_id: "rws_1909",
              deck_name: "莱德·韦特（1909 公版）",
              seed,
              spread: "三牌阵",
              cards: [
                // Card 0: legacy format missing image_url -> resolved via id/name_zh fallback, upright
                {
                  id: "major-00",
                  name_zh: "愚者",
                  name_en: "The Fool",
                  position: "过去 / 根源",
                  orientation: "正位",
                  rotation_degrees: 0,
                },
                // Card 1: reversed with explicit ./tarot/major-18.webp
                {
                  id: "major-18",
                  name_zh: "月亮",
                  name_en: "The Moon",
                  image_url: "./tarot/major-18.webp",
                  position: "现在 / 现状",
                  orientation: "逆位",
                  rotation_degrees: 180,
                },
                // Card 2: legacy format missing id & image_url -> resolved via name_zh alias ("女皇" -> major-03), reversed
                {
                  name_zh: "女皇",
                  position: "未来 / 趋势",
                  orientation: "逆位",
                  rotation_degrees: 180,
                },
              ],
            },
            readingMarkdown: "## 历史塔罗记录",
            aiInterpreted: false,
            imagesBase64: [],
            history: [],
          },
        ];
        window.localStorage.setItem("shushu_v5_history", JSON.stringify(legacyHistory));
      },
      { id: legacySessionId, seed: legacySeed }
    );
    await page.reload();

    // Open saved legacy report from Archive
    await page.getByTestId("v5-nav-archive").click();
    await page.getByTestId(`v5-history-item-${legacySessionId}`).locator("button").first().click();

    await expect(page.getByTestId("tarot-cards-grid")).toBeVisible();

    // Card 0 (upright Fool, fallback URL): 768x1152 & NOT rotated
    const card0 = page.getByTestId("tarot-card-img-0");
    await expect(card0).toHaveAttribute("data-reversed", "false");
    const c0Dims = await card0.evaluate((el: HTMLImageElement) => ({
      w: el.naturalWidth,
      h: el.naturalHeight,
      tf: window.getComputedStyle(el).transform,
    }));
    expect(c0Dims.w).toBe(768);
    expect(c0Dims.h).toBe(1152);
    expect(c0Dims.tf).toBe("none");

    // Card 1 (reversed Moon): 768x1152 & rotated 180deg
    const card1 = page.getByTestId("tarot-card-img-1");
    await expect(card1).toHaveAttribute("data-reversed", "true");
    const c1Dims = await card1.evaluate((el: HTMLImageElement) => ({
      w: el.naturalWidth,
      h: el.naturalHeight,
      tf: window.getComputedStyle(el).transform,
    }));
    expect(c1Dims.w).toBe(768);
    expect(c1Dims.h).toBe(1152);
    expect(c1Dims.tf).toContain("-1");

    // Card 2 (legacy alias "女皇" -> major-03.webp, reversed): 768x1152 & rotated 180deg
    const card2 = page.getByTestId("tarot-card-img-2");
    await expect(card2).toHaveAttribute("data-reversed", "true");
    const c2Dims = await card2.evaluate((el: HTMLImageElement) => ({
      w: el.naturalWidth,
      h: el.naturalHeight,
    }));
    expect(c2Dims.w).toBe(768);
    expect(c2Dims.h).toBe(1152);

    // Open HD zoom on reversed card 1 -> orientation & 180deg rotation MUST match!
    await page.getByTestId("tarot-card-zoom-1").click();
    await expect(page.getByTestId("tarot-hd-zoom-modal")).toBeVisible();
    await expect(page.getByTestId("tarot-hd-zoom-orientation")).toHaveText("逆位");
    const zoom1 = await page.getByTestId("tarot-hd-zoom-img").evaluate((el: HTMLImageElement) => ({
      w: el.naturalWidth,
      h: el.naturalHeight,
      rev: el.getAttribute("data-reversed"),
      tf: window.getComputedStyle(el).transform,
    }));
    expect(zoom1.w).toBe(768);
    expect(zoom1.h).toBe(1152);
    expect(zoom1.rev).toBe("true");
    expect(zoom1.tf).toContain("-1");

    await page.getByTestId("tarot-zoom-close").click();
    await expect(page.getByTestId("tarot-hd-zoom-modal")).toHaveCount(0);

    // Open HD zoom on upright card 0 -> orientation & non-rotated MUST match!
    await page.getByTestId("tarot-card-zoom-0").click();
    await expect(page.getByTestId("tarot-hd-zoom-orientation")).toHaveText("正位");
    const zoom0 = await page.getByTestId("tarot-hd-zoom-img").evaluate((el: HTMLImageElement) => ({
      w: el.naturalWidth,
      h: el.naturalHeight,
      rev: el.getAttribute("data-reversed"),
      tf: window.getComputedStyle(el).transform,
    }));
    expect(zoom0.w).toBe(768);
    expect(zoom0.h).toBe(1152);
    expect(zoom0.rev).toBe("false");
    expect(zoom0.tf).toBe("none");

    await page.getByTestId("tarot-zoom-close").click();

    // History untouched (no redraw)
    const afterHist = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
    );
    expect(afterHist.length).toBe(1);
    expect(afterHist[0].id).toBe(legacySessionId);
    expect(afterHist[0].contextJson.seed).toBe(legacySeed);
  });
});
