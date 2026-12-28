import { expect, test, type Page } from "@playwright/test";

async function assertNoHorizontalOverflow(page: Page, contextLabel: string) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    metrics.scrollWidth,
    `${contextLabel}: scrollWidth (${metrics.scrollWidth}) must be <= clientWidth (${metrics.clientWidth})`
  ).toBeLessThanOrEqual(metrics.clientWidth + 1);
}

test.describe("V5 S1 Guide Home, 4-Tab Navigation, Draft Recovery & Pro Mode E2E", () => {
  test("V5-S1-E2E-01: Responsive widths (320/390/430/1280) have zero horizontal overflow across all 4 tabs and Pro Mode, with zero login/payment/quota entries", async ({
    page,
  }) => {
    const widths = [
      { width: 320, height: 640, label: "320px" },
      { width: 390, height: 844, label: "390px" },
      { width: 430, height: 932, label: "430px" },
      { width: 1280, height: 800, label: "1280px" },
    ];

    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());

    for (const vp of widths) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.reload();
      await expect(page).toHaveTitle(/术数口袋 V5/);
      await expect(page.getByText("今天想了解什么？")).toBeVisible();
      await assertNoHorizontalOverflow(page, `Guide Home @ ${vp.label}`);

      // Verify no login/account/payment/VIP/platform-quota copy
      const bodyText = await page.locator("body").innerText();
      expect(bodyText).not.toMatch(/开通\s*VIP|立即充值|会员套餐|登录账号|平台额度购买/);

      // Navigate all 4 tabs
      await page.getByTestId("v5-nav-explore").click();
      await expect(page.getByTestId("v5-guide-explore")).toBeVisible();
      await assertNoHorizontalOverflow(page, `Explore @ ${vp.label}`);

      await page.getByTestId("v5-nav-archive").click();
      await expect(page.getByTestId("v5-guide-archive")).toBeVisible();
      await assertNoHorizontalOverflow(page, `Archive @ ${vp.label}`);

      await page.getByTestId("v5-nav-me").click();
      await expect(page.getByTestId("v5-guide-me")).toBeVisible();
      await assertNoHorizontalOverflow(page, `Me @ ${vp.label}`);

      // Switch to Pro Mode and check overflow
      await page.getByTestId("v5-mode-switch-pro").click();
      await expect(page.getByTestId("v5-pro-workbench")).toBeVisible();
      await assertNoHorizontalOverflow(page, `Pro Mode @ ${vp.label}`);

      // Switch back to Guide Mode
      await page.getByTestId("v5-mode-switch-guide").click();
      await expect(page.getByTestId("v5-guide-home").or(page.getByTestId("v5-guide-me"))).toBeVisible();
      await page.getByTestId("v5-nav-home").click();
    }
  });

  test("V5-S1-E2E-02: Question draft persists across reload, carries into Explore for manual selection (no fake recommendation), pre-fills offline cast, and updates Continue Last Exploration", async ({
    page,
  }) => {
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    // Honest empty state before any history
    await expect(page.getByTestId("v5-continue-empty")).toBeVisible();
    await expect(page.getByTestId("v5-continue-card")).toHaveCount(0);

    // Check all 6 question categories exist
    for (const catId of ["love", "career", "immediate", "self", "social", "date"]) {
      await expect(page.getByTestId(`v5-category-${catId}`)).toBeVisible();
    }

    // Type custom question and select a category
    const qText = "下周二技术面试能否顺利拿到录用通知？";
    await page.getByTestId("v5-question-input").fill(qText);
    await page.getByTestId("v5-category-career").click();
    await expect(page.getByTestId("v5-draft-status")).toBeVisible();
    // Selecting category must NOT clobber user's typed question
    await expect(page.getByTestId("v5-question-input")).toHaveValue(qText);

    // Reload page -> question draft and selected category recover cleanly
    await page.reload();
    await expect(page.getByTestId("v5-question-input")).toHaveValue(qText);
    await expect(page.getByTestId("v5-category-career")).toHaveAttribute("aria-pressed", "true");

    // Carry draft to Explore -> verify explicit manual-selection notice & 41-module metadata
    await page.getByTestId("v5-go-explore-with-draft").click();
    const draftBanner = page.getByTestId("v5-explore-draft-banner");
    await expect(draftBanner).toBeVisible();
    await expect(draftBanner).toContainText(qText);
    await expect(draftBanner).toContainText("探索页手动选择术数模式");
    await expect(draftBanner).toContainText("全部 41 项模块");

    // Search and manually pick Liuyao
    await page.getByTestId("v5-explore-search").fill("六爻");
    await expect(page.getByTestId("v5-skill-card-liuyao-divination")).toBeVisible();
    await page.getByTestId("v5-open-skill-liuyao-divination").click();

    // Verify question draft was carried into CastScreen input
    await expect(page.getByPlaceholder("例如：下个月这个新合作项目是否适合推进？")).toHaveValue(qText);

    // Complete offline cast without API Key
    await page.getByRole("button", { name: "仅离线起卦" }).click();
    await expect(page.getByRole("tab", { name: "提示词" })).toBeVisible();

    // Open prompt tab and confirm prompt contains user's original question
    await page.getByRole("tab", { name: "提示词" }).click();
    await expect(page.getByLabel("提示词预览与编辑")).toHaveValue(new RegExp(qText));

    // Navigate back to Guide Home -> Continue Last Exploration now shows real saved report
    await page.getByRole("button", { name: "返回上一页" }).click();
    await page.getByRole("button", { name: "返回", exact: true }).click();
    await page.getByTestId("v5-nav-home").click();
    await expect(page.getByTestId("v5-continue-card")).toBeVisible();
    await expect(page.getByTestId("v5-continue-card")).toContainText("六爻纳甲占卜");
    await expect(page.getByTestId("v5-continue-card")).toContainText(qText);

    // Clicking Continue resumes the exact report
    await page.getByTestId("v5-continue-resume-btn").click();
    await expect(page.getByRole("tab", { name: "提示词" })).toBeVisible();
  });

  test("V5-S1-E2E-03: Explore shows 41 modules with metadata & favorites synced to Archive, and font-size stays strictly inside Me -> Appearance submenu", async ({
    page,
  }) => {
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    // Home must NOT expose font-size controls
    await expect(page.getByRole("group", { name: "选择字号" })).toHaveCount(0);

    // Go to Explore -> verify all 41 cards present and metadata rendered
    await page.getByTestId("v5-nav-explore").click();
    await expect(page.locator('[data-testid^="v5-skill-card-"]')).toHaveCount(41);
    const kpCard = page.getByTestId("v5-skill-card-vedic-prashna");
    await expect(kpCard).toContainText("用途：");
    await expect(kpCard).toContainText("必要资料：");
    await expect(kpCard).toContainText("适用与限制：");

    // Favorite Bazi and verify it appears in Archive -> Favorites
    await page.getByTestId("v5-fav-bazi").click();
    await expect(page.getByTestId("v5-fav-bazi")).toHaveAttribute("aria-pressed", "true");

    await page.getByTestId("v5-nav-archive").click();
    await page.getByTestId("v5-archive-tab-favorites").click();
    await expect(page.getByText("四柱八字（问真细盘）")).toBeVisible();

    // Go to Me -> verify font-size is NOT flattened on Me root, only inside Appearance submenu
    await page.getByTestId("v5-nav-me").click();
    await expect(page.getByRole("group", { name: "选择字号" })).toHaveCount(0);
    await page.getByTestId("v5-me-group-appearance").click();
    const fontGroup = page.getByRole("group", { name: "选择字号" });
    await expect(fontGroup).toBeVisible();
    await fontGroup.getByRole("button", { name: "大", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-font-size", "lg");
  });

  test("V5-S1-E2E-04: Pro Mode direct switch, persistence across reload, offline Bazi chart, and strict V4 storage isolation", async ({
    page,
  }) => {
    await page.goto("/");
    await page.evaluate(() => {
      window.localStorage.clear();
      // Pre-seed sentinel V4 keys to prove zero cross-version contamination
      window.localStorage.setItem(
        "shushu_v4_settings",
        JSON.stringify({ theme: "obsidian", fontSize: "xl", sentinel: "v4-untouched" })
      );
      window.localStorage.setItem("shushu_v4_history", JSON.stringify([{ id: "v4-only-rec" }]));
    });
    await page.reload();

    // V5 starts in Guide Mode with paper default theme (must NOT read V4's obsidian/xl settings!)
    await expect(page.getByTestId("v5-guide-home")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "paper");
    await expect(page.locator("html")).toHaveAttribute("data-font-size", "md");
    await expect(page.getByTestId("v5-continue-empty")).toBeVisible();

    // Switch to Pro Mode and reload -> mode persists
    await page.getByTestId("v5-mode-switch-pro").click();
    await expect(page.getByTestId("v5-pro-workbench")).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("v5-pro-workbench")).toBeVisible();

    // Run offline Bazi in Pro Mode
    await page.getByText("四柱八字（问真细盘）").click();
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();
    await expect(page.getByRole("tab", { name: "提示词" })).toBeVisible();
    await page.getByRole("button", { name: "返回上一页" }).click();
    await page.getByRole("button", { name: "返回", exact: true }).click();

    // Switch back to Guide Mode and verify reload preserves Guide Mode
    await page.getByTestId("v5-mode-switch-guide").click();
    await expect(page.getByTestId("v5-guide-home")).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("v5-guide-home")).toBeVisible();

    // Assert V5 wrote ONLY shushu_v5_* keys and V4 sentinel keys remain 100% untouched
    const storageAudit = await page.evaluate(() => {
      const keys = Object.keys(window.localStorage);
      return {
        v4Settings: window.localStorage.getItem("shushu_v4_settings"),
        v4History: window.localStorage.getItem("shushu_v4_history"),
        nonV4Keys: keys.filter((k) => !k.startsWith("shushu_v4_")),
      };
    });
    expect(storageAudit.v4Settings).toBe(
      JSON.stringify({ theme: "obsidian", fontSize: "xl", sentinel: "v4-untouched" })
    );
    expect(storageAudit.v4History).toBe(JSON.stringify([{ id: "v4-only-rec" }]));
    expect(storageAudit.nonV4Keys.length).toBeGreaterThanOrEqual(2);
    expect(storageAudit.nonV4Keys.every((k) => k.startsWith("shushu_v5_"))).toBe(true);
  });
});
