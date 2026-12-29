import { expect, test } from "@playwright/test";

test.describe("V5 S6-A.2 Advanced Cast Timezone, NY Lichun, DST Gap/Overlap & Standalone vs Cross-System Browser E2E", () => {
  test("V5-S6-A2-E2E-01: Browser in America/New_York — default-collapsed advanced panel, NY Lichun cusp (甲辰 丙寅 vs 癸卯 乙丑), gap/invalid rejection, DST overlap earlier/later & reset to current", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      timezoneId: "America/New_York",
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    try {
      await page.goto("/");
      await page.evaluate(() => window.localStorage.clear());
      await page.reload();

      // Open Liuyao (CastScreen)
      await page.getByTestId("v5-nav-explore").click();
      await page.getByTestId("v5-explore-search").fill("六爻");
      await page.getByTestId("v5-open-skill-liuyao-divination").click();

      // 1. Advanced cast panel MUST be collapsed by default and display device timezone America/New_York
      const toggle = page.getByTestId("v5-advanced-cast-toggle");
      await expect(toggle).toBeVisible();
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(page.getByTestId("v5-advanced-cast-panel")).toHaveCount(0);
      await expect(page.getByTestId("v5-advanced-cast-summary")).toContainText("America/New_York");

      // Expand advanced panel & verify zero horizontal overflow at 390px
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await expect(page.getByTestId("v5-advanced-cast-panel")).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflow).toBeLessThanOrEqual(1);

      // 2. NY post-Lichun: 2024-02-04 03:30 (3m AFTER Lichun -> UTC 08:30Z -> 甲辰 丙寅 戊戌 甲寅)
      await page.getByPlaceholder(/可选数字|六爻值/).fill("7,8,9,7,8,6");
      await page.getByTestId("v5-cast-date-input").fill("2024-02-04");
      await page.getByTestId("v5-cast-time-input").fill("03:30");
      await expect(page.getByTestId("v5-cast-status-banner")).toContainText("UTC-5");
      await expect(page.getByTestId("v5-cast-status-banner")).toContainText("2024-02-04 08:30Z");

      await page.getByRole("button", { name: "仅离线起卦" }).click();
      await expect(page.getByRole("tab", { name: "提示词" })).toBeVisible();
      await page.getByRole("tab", { name: "提示词" }).click();
      const promptArea = page.getByLabel("提示词预览与编辑");
      await expect(promptArea).toHaveAttribute("data-prompt-ready", "true");
      await expect(promptArea).toHaveValue(/2024-02-04 03:30/);
      await expect(promptArea).toHaveValue(/甲辰 丙寅 戊戌 甲寅/);

      // 3. Return -> CastScreen preserves expanded panel & inputs! Switch to NY pre-Lichun: 2024-02-04 03:20 -> 癸卯 乙丑 戊戌 甲寅
      await page.getByRole("button", { name: "返回上一页" }).click();
      await expect(page.getByTestId("v5-advanced-cast-panel")).toBeVisible();
      await page.getByTestId("v5-cast-time-input").fill("03:20");
      await page.getByRole("button", { name: "仅离线起卦" }).click();
      await expect(page.getByRole("tab", { name: "提示词" })).toBeVisible();
      await page.getByRole("tab", { name: "提示词" }).click();
      await expect(promptArea).toHaveAttribute("data-prompt-ready", "true");
      await expect(promptArea).toHaveValue(/癸卯 乙丑 戊戌 甲寅/);

      // 4. Return -> Test DST spring-forward gap rejection (2024-03-10 02:30 America/New_York)
      await page.getByRole("button", { name: "返回上一页" }).click();
      await expect(page.getByTestId("v5-advanced-cast-panel")).toBeVisible();
      await page.getByTestId("v5-cast-date-input").fill("2024-03-10");
      await page.getByTestId("v5-cast-time-input").fill("02:30");
      await expect(page.getByTestId("v5-cast-error-banner")).toContainText("夏令时前跳缺口");
      await page.getByRole("button", { name: "仅离线起卦" }).click();
      await expect(page.getByRole("tab", { name: "提示词" })).toHaveCount(0);

      // 5. Test impossible calendar date rejection (2024-02-30) & illegal custom timezone rejection ("Mars/Olympus")
      await page.getByTestId("v5-cast-date-input").fill("2024-02-30");
      await page.getByTestId("v5-cast-time-input").fill("12:00");
      await expect(page.getByTestId("v5-cast-error-banner")).toContainText("严禁静默归一化");
      await page.getByRole("button", { name: "仅离线起卦" }).click();
      await expect(page.getByRole("tab", { name: "提示词" })).toHaveCount(0);

      await page.getByTestId("v5-cast-date-input").fill("2024-02-04");
      await page.getByTestId("v5-cast-tz-select").selectOption("__custom_iana__");
      await page.getByTestId("v5-cast-tz-custom-input").fill("Mars/Olympus");
      await expect(page.getByTestId("v5-cast-error-banner")).toContainText("时区无效");
      await page.getByRole("button", { name: "仅离线起卦" }).click();
      await expect(page.getByRole("tab", { name: "提示词" })).toHaveCount(0);

      // 6. Test DST fall-back overlap (2024-11-03 01:30 America/New_York): blocked until earlier/later selected!
      await page.getByTestId("v5-cast-tz-select").selectOption("America/New_York");
      await page.getByTestId("v5-cast-date-input").fill("2024-11-03");
      await page.getByTestId("v5-cast-time-input").fill("01:30");
      await expect(page.getByTestId("v5-cast-dst-overlap-picker")).toBeVisible();
      await expect(page.getByTestId("v5-cast-error-banner")).toContainText("重叠");
      await page.getByRole("button", { name: "仅离线起卦" }).click();
      await expect(page.getByRole("tab", { name: "提示词" })).toHaveCount(0);

      // Select earlier (EDT UTC-4, 05:30Z) -> status resolves cleanly
      await page.getByTestId("v5-cast-dst-earlier").click();
      await expect(page.getByTestId("v5-cast-error-banner")).toHaveCount(0);
      await expect(page.getByTestId("v5-cast-status-banner")).toContainText("UTC-4");
      await expect(page.getByTestId("v5-cast-status-banner")).toContainText("2024-11-03 05:30Z");

      // Switch to later (EST UTC-5, 06:30Z) -> status updates cleanly
      await page.getByTestId("v5-cast-dst-later").click();
      await expect(page.getByTestId("v5-cast-status-banner")).toContainText("UTC-5");
      await expect(page.getByTestId("v5-cast-status-banner")).toContainText("2024-11-03 06:30Z");

      // 7. Reset to Current -> clears custom date/time & restores live device timezone mode
      await page.getByTestId("v5-cast-reset-now").click();
      await expect(page.getByTestId("v5-cast-dst-overlap-picker")).toHaveCount(0);
      await expect(page.getByTestId("v5-cast-error-banner")).toHaveCount(0);
      await expect(page.getByTestId("v5-advanced-cast-summary")).toContainText("当前实时 · America/New_York");
    } finally {
      await context.close();
    }
  });

  test("V5-S6-A2-E2E-02: Standalone vs Cross-System UI equivalence (Qimen time-mode + Yanqin + Vedic Prashna) at NY 2024-02-04 03:30", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    // 1. Standalone Qimen (CastScreen, time mode) with NY 2024-02-04 03:30
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("奇门");
    await page.getByTestId("v5-open-skill-qimen-forecast").click();
    await page.getByRole("button", { name: "严格按当前时辰" }).click();
    await page.getByTestId("v5-advanced-cast-toggle").click();
    await page.getByTestId("v5-cast-tz-select").selectOption("America/New_York");
    await page.getByTestId("v5-cast-date-input").fill("2024-02-04");
    await page.getByTestId("v5-cast-time-input").fill("03:30");
    await page.getByRole("button", { name: "仅离线起卦" }).click();

    await page.getByRole("tab", { name: "提示词" }).click();
    const promptArea = page.getByLabel("提示词预览与编辑");
    await expect(promptArea).toHaveAttribute("data-prompt-ready", "true");
    const standaloneQimenPrompt = await promptArea.inputValue();
    expect(standaloneQimenPrompt).toContain("起局时间：2024-02-04 03:30（四柱：甲辰 丙寅 戊戌 甲寅）");
    expect(standaloneQimenPrompt).toContain("节气定局：立春 · 阳遁");

    // 2. Standalone Yanqin (NewSystemsScreen) with NY 2024-02-04 03:30
    await page.getByRole("button", { name: "返回上一页" }).click();
    await page.getByRole("button", { name: "返回" }).click();
    await page.getByTestId("v5-explore-search").fill("演禽");
    await page.getByTestId("v5-open-skill-yanqin").click();
    await expect(page.getByTestId("v5-advanced-cast-toggle")).toHaveAttribute("aria-expanded", "false");
    await page.getByTestId("v5-advanced-cast-toggle").click();
    await page.getByTestId("v5-cast-tz-select").selectOption("America/New_York");
    await page.getByTestId("v5-cast-date-input").fill("2024-02-04");
    await page.getByTestId("v5-cast-time-input").fill("03:30");
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();

    await page.getByRole("tab", { name: "提示词" }).click();
    await expect(promptArea).toHaveAttribute("data-prompt-ready", "true");
    const standaloneYanqinPrompt = await promptArea.inputValue();
    expect(standaloneYanqinPrompt).toContain("甲辰 丙寅 戊戌 甲寅");
    expect(standaloneYanqinPrompt).toContain("America/New_York");
    expect(standaloneYanqinPrompt).toContain("2024-02-04T08:30:00.000Z");

    // 3. Cross-System Workbench selecting [qimen-forecast, yanqin, vedic-prashna] with the EXACT SAME NY 2024-02-04 03:30!
    await page.getByRole("button", { name: "返回上一页" }).click();
    await page.getByRole("button", { name: "返回" }).click();
    await page.getByTestId("v5-explore-search").fill("");
    await page.getByTestId("v5-explore-cross-btn").click();
    await expect(page.getByTestId("v5-cross-system-screen")).toBeVisible();

    // Deselect default 5 birth modules after adding qimen-forecast, yanqin, vedic-prashna
    await page.getByTestId("v5-s5-sys-chip-qizheng-siyu").click();
    await page.getByTestId("v5-s5-sys-chip-western-astro").click();
    await page.getByTestId("v5-s5-sys-chip-vedic-core").click();
    await page.getByTestId("v5-s5-sys-chip-qimen-forecast").click();
    await page.getByTestId("v5-s5-sys-chip-yanqin").click();
    await page.getByTestId("v5-s5-sys-chip-vedic-prashna").click();
    await page.getByTestId("v5-s5-sys-chip-bazi").click();
    await page.getByTestId("v5-s5-sys-chip-ziwei").click();

    // Switch Qimen inside Cross-System to "当前正时"
    await page.getByTestId("v5-s5-calc-extras").getByRole("button", { name: "当前正时" }).click();

    // Verify AdvancedCastOptions is collapsed by default in CrossSystemScreen
    const crossToggle = page.getByTestId("v5-advanced-cast-toggle");
    await expect(crossToggle).toHaveAttribute("aria-expanded", "false");
    await crossToggle.click();

    // Pick New York city via city search (syncs lat/lon/timezone!)
    await page.getByTestId("v5-cast-city-search").fill("纽约");
    await page.getByTestId("v5-cast-city-opt-纽约").click();
    await expect(page.getByTestId("v5-cast-tz-select")).toHaveValue("America/New_York");

    // Verify DST gap blocks CrossSystem generation too
    await page.getByTestId("v5-cast-date-input").fill("2024-03-10");
    await page.getByTestId("v5-cast-time-input").fill("02:30");
    await page.getByRole("button", { name: "离线生成证据包" }).click();
    await expect(page.getByTestId("v5-s5-error-banner")).toContainText("缺口");

    // Enter valid NY post-Lichun 2024-02-04 03:30 and generate!
    await page.getByTestId("v5-cast-date-input").fill("2024-02-04");
    await page.getByTestId("v5-cast-time-input").fill("03:30");
    await page.getByRole("button", { name: "离线生成证据包" }).click();

    // Verify evidence cards match standalone Qimen & Yanqin & NY Vedic Prashna
    const qmCard = page.getByTestId("v5-s5-evidence-card-qimen-forecast");
    const yqCard = page.getByTestId("v5-s5-evidence-card-yanqin");
    const prCard = page.getByTestId("v5-s5-evidence-card-vedic-prashna");
    await expect(qmCard).toContainText("起局时间：2024-02-04 03:30（四柱：甲辰 丙寅 戊戌 甲寅）");
    await expect(qmCard).toContainText("节气定局：立春 · 阳遁");
    await expect(yqCard).toContainText("甲辰 丙寅 戊戌 甲寅");
    await expect(yqCard).toContainText("America/New_York");
    await expect(prCard).toContainText("起盘时刻：2024-02-04 03:30");
  });
});
