import { expect, test, type Page } from "@playwright/test";

async function clearV3Storage(page: Page) {
  await page.goto("/");
  await page.evaluate(() => {
    window.localStorage.clear();
  });
  await page.reload();
}

test.describe("V3 Font-Size Submenu & Chart-Classic Linkage E2E", () => {
  test("Font-size is absent on home/report/settings-home and works strictly inside Settings -> Appearance submenu with persistence", async ({
    page,
  }) => {
    await clearV3Storage(page);

    // 1. Home header must NOT have any font-size shortcut
    await expect(page.getByRole("group", { name: "选择字号" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /字号/ })).toHaveCount(0);

    // 2. Open Settings modal -> Settings home must list submenu entries and NOT flatten font-size buttons
    await page.getByRole("button", { name: "打开显示与模型设置" }).click();
    await expect(page.getByRole("navigation", { name: "设置分组菜单" })).toBeVisible();
    await expect(page.getByRole("group", { name: "选择字号" })).toHaveCount(0);

    // 3. Enter "外观显示" submenu -> 4-tier font-size appears and persists
    await page.getByRole("button", { name: /外观显示/ }).click();
    const fontGroup = page.getByRole("group", { name: "选择字号" });
    await expect(fontGroup).toBeVisible();
    await fontGroup.getByRole("button", { name: "特大" }).click();

    await expect(page.locator("html")).toHaveAttribute("data-font-size", "xl");
    const saved = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("shushu_v3_settings") || "{}")
    );
    expect(saved.fontSize).toBe("xl");

    // 4. Reload page -> font size persists without needing to reopen settings
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-font-size", "xl");
  });

  test("Bazi chart keywords link to same-system classics popover with reason, separated interpretation/quote, reader jump, and scroll preservation", async ({
    page,
  }) => {
    await clearV3Storage(page);

    // Enter Bazi offline chart
    await page.getByText("四柱八字（问真细盘）").click();
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();

    // Report page has NO font-size shortcut
    await expect(page.getByRole("group", { name: "选择字号" })).toHaveCount(0);

    // Structured focus keyword section appears
    const focusSection = page.getByRole("region", { name: "本盘重点结构与古籍联动" });
    await expect(focusSection).toBeVisible();
    const primaryFocusBtn = focusSection.locator("button").first();
    const primaryLabel = await primaryFocusBtn.innerText();
    expect(primaryLabel).toContain("日主月令");

    // Scroll report container down before opening popover
    const scrollPosBefore = await page.evaluate(() => {
      const scroller = Array.from(document.querySelectorAll("div")).find(
        (el) => el.scrollHeight > el.clientHeight + 80 && getComputedStyle(el).overflowY !== "visible"
      );
      if (scroller) {
        scroller.scrollTop = 180;
        return scroller.scrollTop;
      }
      return 0;
    });

    // Click primary structured focus keyword -> opens classic linkage popover
    await primaryFocusBtn.click();
    await expect(page.getByText("命中理由")).toBeVisible();
    await expect(page.getByText("结构解读")).toBeVisible();
    // Must match real Bazi classics and never leak Ziwei
    await expect(page.getByText(/紫微斗数全书/)).toHaveCount(0);

    // Jump to Classics Reader from popover and return to same report
    const jumpBtn = page.getByRole("button", { name: /跳转阅读《/ });
    if ((await jumpBtn.count()) > 0) {
      await jumpBtn.click();
      await expect(page.getByRole("button", { name: /返回当前报告/ })).toBeVisible();
      // Classics reader also has NO font-size shortcut
      await expect(page.getByRole("group", { name: "选择字号" })).toHaveCount(0);
      await page.getByRole("button", { name: /返回当前报告/ }).click();
    } else {
      await page.getByRole("button", { name: "关闭出处弹窗" }).click();
    }

    // Back in same report: focus section still visible and scroll position preserved
    await expect(focusSection).toBeVisible();
    const scrollPosAfter = await page.evaluate(() => {
      const scroller = Array.from(document.querySelectorAll("div")).find(
        (el) => el.scrollHeight > el.clientHeight + 80 && getComputedStyle(el).overflowY !== "visible"
      );
      return scroller ? scroller.scrollTop : 0;
    });
    if (scrollPosBefore > 0) {
      expect(scrollPosAfter).toBeGreaterThanOrEqual(scrollPosBefore - 20);
    }
  });

  test("Same-system chart swap (Bazi) dynamically updates primary Day-Master/Month classic focus", async ({
    page,
  }) => {
    await clearV3Storage(page);

    // Chart 1: default profile (1995-08-15 14:30)
    await page.getByText("四柱八字（问真细盘）").click();
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();
    const focusSection = page.getByRole("region", { name: "本盘重点结构与古籍联动" });
    await expect(focusSection).toBeVisible();
    const label1 = await focusSection.locator("button").first().innerText();

    // Go back to Bazi form and change birth year & month via DateTimeCityPicker selects
    await page.locator("header").last().locator("button").first().click();
    const selects = page.locator("select");
    await selects.nth(0).selectOption("1990");
    await selects.nth(1).selectOption({ index: 0 });
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();

    await expect(focusSection).toBeVisible();
    const label2 = await focusSection.locator("button").first().innerText();
    expect(label2).not.toBe(label1);
  });
});
