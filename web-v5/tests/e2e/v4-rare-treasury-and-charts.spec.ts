import { expect, test } from "@playwright/test";

test.describe("V4 Rare Shushu Treasury, Dual-Layer Citation & Interactive Charts E2E", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("shushu_v5_app_mode", "pro");
    });
  });

  test("V4-E2E-01: Rare Shushu Treasury casts Xiaochengtu 9-palace, opens dual-layer citation, and attaches to prompt", async ({ page }) => {
    await page.goto("/");

    // Switch to 冷门藏经阁 tab
    await page.getByRole("tab", { name: /冷门藏经阁/ }).click();
    await expect(page.getByText("小成图九宫（周易小成图）")).toBeVisible();
    await expect(page.getByText(/灵棋经/)).toBeVisible();
    await expect(page.getByText(/河洛理数/)).toBeVisible();

    // Open Xiaochengtu and cast offline
    await page.getByText("小成图九宫（周易小成图）").click();
    await page.getByRole("button", { name: "手动输入" }).click();
    await page.locator('input[placeholder*="输入6位"]').fill("789786");
    await page.getByRole("button", { name: /仅离线秒出盘/ }).click();

    // Verify 9-palace interactive chart renders
    await expect(page.getByText("周易小成图 · 洛书九宫触摸联动")).toBeVisible();
    await page.getByRole("button", { name: /查双层出处/ }).click();

    // Verify Dual-Layer Citation structure
    await expect(page.getByText("命中依据", { exact: true })).toBeVisible();
    await expect(page.getByText("第一层 · 原典原句").first()).toBeVisible();
    await expect(page.getByText("第二层 · 知识库释义与流派").first()).toBeVisible();

    // Attach with citation to prompt
    const attachBtn = page.getByRole("button", { name: /带出处加提示词/ }).first();
    await attachBtn.click();
    await expect(page.getByRole("button", { name: /已带出处加入/ }).first()).toBeVisible();

    // Close citation sheet and verify chart remains intact
    await page.getByRole("button", { name: "关闭出处弹窗" }).click();
    await expect(page.getByText("周易小成图 · 洛书九宫触摸联动")).toBeVisible();
  });

  test("V4-E2E-02: Western Astro wheel rotation controls respond interactively", async ({ page }) => {
    await page.goto("/");
    await page.getByText("西洋占星 · 星座星盘（测测风）").click();
    await page.getByRole("button", { name: /仅离线秒出盘/ }).click();

    await expect(page.getByText("星盘旋转：0°")).toBeVisible();
    await page.getByRole("button", { name: "+30°" }).click();
    await expect(page.getByText("星盘旋转：30°")).toBeVisible();
    await page.getByRole("button", { name: "回上升" }).click();
    await expect(page.getByText("星盘旋转：0°")).toBeVisible();
  });
});
