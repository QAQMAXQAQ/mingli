import { expect, test } from "@playwright/test";

test.describe("V5 S5.2 Historical Timezone, DST Gap/Overlap & Two-Person Cross-Timezone E2E", () => {
  test("V5-S5.2-E2E-01: DST gap blocks Bazi chart, DST overlap requires explicit earlier/later choice with distinct UTC, and 1990-07-01 Shanghai uses UTC+9", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    // Go to Explore -> open Bazi ChartFormScreen
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("四柱八字");
    await page.getByTestId("v5-open-skill-bazi").click();

    // 1. Test DST Spring-Forward Gap: America/New_York 2024-03-10 02:30 -> red gap warning + submit blocked!
    await page.getByTestId("v5-birth-year-select").selectOption("2024");
    await page.getByTestId("v5-birth-month-select").selectOption("3");
    await page.getByTestId("v5-birth-day-select").selectOption("10");
    await page.getByTestId("v5-birth-hour-select").selectOption("2");
    await page.getByTestId("v5-birth-minute-select").selectOption("30");
    await page.getByTestId("v5-birth-tz-select").selectOption("America/New_York");
    await page.getByTestId("v5-birth-lon-input").fill("-74.006");
    await page.getByTestId("v5-birth-lat-input").fill("40.7128");

    await expect(page.getByTestId("v5-dst-gap-error")).toBeVisible();
    await expect(page.getByTestId("v5-dst-gap-error")).toContainText("夏令时前跳缺口");
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();
    await expect(page.getByRole("tab", { name: "提示词" })).toHaveCount(0);
    await expect(page.getByText(/夏令时前跳缺口/).last()).toBeVisible();

    // 2. Test DST Fall-Back Overlap: America/New_York 2024-11-03 01:30 -> blocks until explicit earlier/later picked!
    await page.getByTestId("v5-birth-month-select").selectOption("11");
    await page.getByTestId("v5-birth-day-select").selectOption("3");
    await page.getByTestId("v5-birth-hour-select").selectOption("1");
    await page.getByTestId("v5-birth-minute-select").selectOption("30");

    await expect(page.getByTestId("v5-dst-overlap-picker")).toBeVisible();
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();
    await expect(page.getByRole("tab", { name: "提示词" })).toHaveCount(0);
    await expect(page.getByText(/夏令时回拨重叠/).last()).toBeVisible();

    // Select "earlier" (UTC-4, 05:30Z) -> succeeds and prompt records UTC-4 / 05:30Z
    await page.getByTestId("v5-dst-overlap-earlier").click();
    await expect(page.getByTestId("v5-tz-status-banner")).toContainText("UTC-4");
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();
    await expect(page.getByRole("tab", { name: "提示词" })).toBeVisible();
    await page.getByRole("tab", { name: "提示词" }).click();
    const promptArea = page.getByLabel("提示词预览与编辑");
    await expect(promptArea).toHaveAttribute("data-prompt-ready", "true");
    await expect(promptArea).toHaveValue(/2024-11-03T05:30:00\.000Z/);
    const earlierPrompt = await promptArea.inputValue();

    // Go back, switch to "later" (UTC-5, 06:30Z) -> produces distinct UTC & shichen!
    await page.getByRole("button", { name: "返回上一页" }).click();
    await page.getByTestId("v5-dst-overlap-later").click();
    await expect(page.getByTestId("v5-tz-status-banner")).toContainText("UTC-5");
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();
    await expect(page.getByRole("tab", { name: "提示词" })).toBeVisible();
    await page.getByRole("tab", { name: "提示词" }).click();
    await expect(promptArea).toHaveAttribute("data-prompt-ready", "true");
    await expect(promptArea).toHaveValue(/2024-11-03T06:30:00\.000Z/);
    const laterPrompt = await promptArea.inputValue();
    expect(laterPrompt).not.toEqual(earlierPrompt);

    // 3. Historical China DST: Asia/Shanghai 1990-07-01 12:00 (Shanghai lon 121.4737) -> UTC+9, UTC 03:00Z, TST 11:0x!
    await page.getByRole("button", { name: "返回上一页" }).click();
    await page.getByTestId("v5-birth-year-select").selectOption("1990");
    await page.getByTestId("v5-birth-month-select").selectOption("7");
    await page.getByTestId("v5-birth-day-select").selectOption("1");
    await page.getByTestId("v5-birth-hour-select").selectOption("12");
    await page.getByTestId("v5-birth-minute-select").selectOption("0");
    await page.getByTestId("v5-birth-tz-select").selectOption("Asia/Shanghai");
    await page.getByTestId("v5-birth-lon-input").fill("121.4737");
    await page.getByTestId("v5-birth-lat-input").fill("31.2304");

    await expect(page.getByTestId("v5-tz-status-banner")).toContainText("UTC+9");
    await expect(page.getByTestId("v5-tz-status-banner")).toContainText("夏令时");
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();
    await expect(page.getByRole("tab", { name: "提示词" })).toBeVisible();
    await page.getByRole("tab", { name: "提示词" }).click();
    await expect(promptArea).toHaveAttribute("data-prompt-ready", "true");
    await expect(promptArea).toHaveValue(/UTC\+9/);
    await expect(promptArea).toHaveValue(/1990-07-01T03:00:00\.000Z/);
    await expect(promptArea).toHaveValue(/真太阳时：1990-07-01 11:0/);
  });

  test("V5-S5.2-E2E-02: Two-person cross-timezone synastry (1990 Shanghai +9, 2024 NY -4, Kathmandu +5:45) & profile DST gap block", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    // Open Archive -> Birth Profiles tab -> Manage Profiles
    await page.getByTestId("v5-nav-archive").click();
    await page.getByTestId("v5-archive-tab-profiles").click();
    await page.getByTestId("v5-archive-manage-profiles").click();

    // 1. Verify DST gap is blocked when trying to save a new profile
    await page.getByTestId("v5-profile-name-input").fill("缺口非法档案");
    await page.getByTestId("v5-birth-year-select").selectOption("2024");
    await page.getByTestId("v5-birth-month-select").selectOption("3");
    await page.getByTestId("v5-birth-day-select").selectOption("10");
    await page.getByTestId("v5-birth-hour-select").selectOption("2");
    await page.getByTestId("v5-birth-minute-select").selectOption("30");
    await page.getByTestId("v5-birth-tz-select").selectOption("America/New_York");
    await page.getByTestId("v5-profile-add-btn").click();
    await expect(page.getByTestId("v5-profile-time-error")).toBeVisible();
    await expect(page.getByTestId("v5-profile-time-error")).toContainText("夏令时前跳缺口");

    // 2. Fix hour to 04:30 EDT (UTC-4) and save Person NY
    await page.getByTestId("v5-profile-name-input").fill("纽约夏令乙方");
    await page.getByTestId("v5-birth-hour-select").selectOption("4");
    await page.getByTestId("v5-birth-minute-select").selectOption("30");
    await page.getByTestId("v5-birth-lat-input").fill("40.7128");
    await page.getByTestId("v5-birth-lon-input").fill("-74.006");
    await expect(page.getByTestId("v5-tz-status-banner")).toContainText("UTC-4");
    await page.getByTestId("v5-profile-add-btn").click();
    await expect(page.locator('[data-testid^="v5-profile-row-"]', { hasText: "纽约夏令乙方" })).toBeVisible();

    // 3. Add Person Shanghai 1990-07-01 12:00 (historical China DST +9)
    await page.getByTestId("v5-profile-name-input").fill("上海九零甲方");
    await page.getByTestId("v5-birth-year-select").selectOption("1990");
    await page.getByTestId("v5-birth-month-select").selectOption("7");
    await page.getByTestId("v5-birth-day-select").selectOption("1");
    await page.getByTestId("v5-birth-hour-select").selectOption("12");
    await page.getByTestId("v5-birth-minute-select").selectOption("0");
    await page.getByTestId("v5-birth-tz-select").selectOption("Asia/Shanghai");
    await page.getByTestId("v5-birth-lat-input").fill("31.2304");
    await page.getByTestId("v5-birth-lon-input").fill("121.4737");
    await expect(page.getByTestId("v5-tz-status-banner")).toContainText("UTC+9");
    await page.getByTestId("v5-profile-add-btn").click();
    await expect(page.locator('[data-testid^="v5-profile-row-"]', { hasText: "上海九零甲方" })).toBeVisible();

    // 4. Add Person Kathmandu +5:45 (45-minute timezone verification in UI)
    await page.getByTestId("v5-profile-name-input").fill("加德满都丙方");
    await page.getByTestId("v5-birth-year-select").selectOption("1995");
    await page.getByTestId("v5-birth-month-select").selectOption("8");
    await page.getByTestId("v5-birth-day-select").selectOption("15");
    await page.getByTestId("v5-birth-hour-select").selectOption("14");
    await page.getByTestId("v5-birth-minute-select").selectOption("30");
    await page.getByTestId("v5-birth-tz-select").selectOption("Asia/Kathmandu");
    await page.getByTestId("v5-birth-lat-input").fill("27.7172");
    await page.getByTestId("v5-birth-lon-input").fill("85.324");
    await expect(page.getByTestId("v5-tz-status-banner")).toContainText("UTC+5:45");
    await page.getByTestId("v5-profile-add-btn").click();
    await expect(page.locator('[data-testid^="v5-profile-row-"]', { hasText: "加德满都丙方" })).toBeVisible();

    await page.getByRole("button", { name: "关闭设置弹窗" }).click();

    // 5. Open CrossSystemScreen manually from Explore -> select [bazi, vedic-synastry] with 甲=上海九零甲方, 乙=纽约夏令乙方
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-cross-btn").click();
    await expect(page.getByTestId("v5-cross-system-screen")).toBeVisible();

    // Default preset is [bazi, ziwei, qizheng-siyu, western-astro, vedic-core] -> add vedic-synastry, remove 4 others
    await page.getByTestId("v5-s5-sys-chip-ziwei").click();
    await page.getByTestId("v5-s5-sys-chip-qizheng-siyu").click();
    await page.getByTestId("v5-s5-sys-chip-western-astro").click();
    await page.getByTestId("v5-s5-sys-chip-vedic-synastry").click();
    await page.getByTestId("v5-s5-sys-chip-vedic-core").click();

    const selectA = page.getByTestId("v5-s5-profile-a-select");
    const selectB = page.getByTestId("v5-s5-partner-profile-select");
    const optA = await selectA.locator("option", { hasText: "上海九零甲方" }).getAttribute("value");
    const optB = await selectB.locator("option", { hasText: "纽约夏令乙方" }).getAttribute("value");
    expect(optA).toBeTruthy();
    expect(optB).toBeTruthy();
    await selectA.selectOption(optA!);
    await selectB.selectOption(optB!);

    await page.getByRole("button", { name: "离线生成证据包" }).click();

    // Verify Report evidence cards and final prompt strictly isolate and include both independent timezones
    await expect(page.getByTestId("v5-s5-evidence-card-bazi")).toBeVisible();
    await expect(page.getByTestId("v5-s5-evidence-card-vedic-synastry")).toBeVisible();
    const baziCardText = await page.getByTestId("v5-s5-evidence-card-bazi").innerText();
    const synCardText = await page.getByTestId("v5-s5-evidence-card-vedic-synastry").innerText();
    expect(baziCardText).toContain("UTC+9");
    expect(baziCardText).not.toContain("纽约夏令乙方");
    expect(synCardText).toContain("Asia/Shanghai");
    expect(synCardText).toContain("America/New_York");

    await page.getByRole("tab", { name: "提示词" }).click();
    const promptArea = page.getByLabel("提示词预览与编辑");
    await expect(promptArea).toHaveAttribute("data-prompt-ready", "true");
    await expect(promptArea).toHaveValue(/Asia\/Shanghai/);
    await expect(promptArea).toHaveValue(/America\/New_York/);
    await expect(promptArea).toHaveValue(/UTC\+9/);
  });
});
