import { expect, test } from "@playwright/test";

test.describe("V5 S3.1 Negation, Preference/Exclusive Filter & Boundary E2E Reproduction", () => {
  test("V5-S3.1-E2E-01: Mandatory 3 user counterexamples (No-Astro -> No Western, Only-Ziwei -> 0 alts + no-noon block, No-Tarot -> 0 Tarot in alts) + edit re-evaluation + Browser Back", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    // 1. Mandatory Case 1: "我不想看星盘，只想了解自己长期的事业发展" -> MUST forbid western-astro in primary AND ALL alternatives!
    await page.getByTestId("v5-question-input").fill("我不想看星盘，只想了解自己长期的事业发展");
    await page.getByTestId("v5-start-clarify").click();

    // Goal & timeRange are already explicit; 1 gentle round asks career focus side -> pick option -> Confirm card
    await expect(page.getByTestId("v5-s2-round-1")).toBeVisible();
    await page.getByTestId("v5-s2-opt-long_fit_industry").click();
    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    await expect(page.getByTestId("v5-s2-excluded-skills")).toContainText("西洋占星");
    await page.getByTestId("v5-s2-confirm-go-recommend").click();

    await expect(page.getByTestId("v5-s3-recommendation")).toBeVisible();
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveAttribute("data-skill-id", "bazi");
    await expect(page.getByTestId("v5-s3-excluded-skills")).toContainText("西洋占星");
    await expect(page.getByTestId("v5-s3-alt-card-western-astro")).toHaveCount(0);

    const case1AltIds = await page
      .locator('[data-testid^="v5-s3-alt-card-"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-skill-id")));
    expect(case1AltIds.length).toBeGreaterThanOrEqual(1);
    expect(case1AltIds).not.toContain("western-astro");

    // 2. Mandatory Case 2 via Edit Re-evaluation: "不想看八字，只想看紫微斗数了解自己的长期特点" -> ONLY ziwei (0 alternatives!)
    await page.getByTestId("v5-s3-edit-question-btn").click();
    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    await page.getByTestId("v5-s2-confirmed-input").fill("不想看八字，只想看紫微斗数了解自己的长期特点");

    await expect(page.getByTestId("v5-s2-reeval-badge")).toBeVisible();
    await expect(page.getByTestId("v5-s2-excluded-skills")).toContainText("四柱八字");
    await expect(page.getByTestId("v5-s2-preferred-skills")).toHaveAttribute("data-exclusive", "true");
    await expect(page.getByTestId("v5-s2-preferred-skills")).toContainText("紫微斗数");

    await page.getByTestId("v5-s2-confirm-go-recommend").click();
    await expect(page.getByTestId("v5-s3-recommendation")).toBeVisible();
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveAttribute("data-skill-id", "ziwei");
    await expect(page.getByTestId("v5-s3-exclusive-badge")).toBeVisible();
    await expect(page.locator('[data-testid^="v5-s3-alt-card-"]')).toHaveCount(0);

    // Material insufficiency MUST NOT be bypassed by "只想看紫微斗数": switching to no-birth-time blocks ziwei cleanly
    await page.getByTestId("v5-s3-mat-birth-notime").click();
    await expect(page.getByTestId("v5-s3-recommendation")).toHaveAttribute(
      "data-decision-mode",
      "missing_materials_fallback"
    );
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveCount(0);
    await expect(page.getByTestId("v5-s3-honest-boundary")).toContainText("正午");

    // Restoring exact birth time brings ziwei back as sole recommendation
    await page.getByTestId("v5-s3-mat-birth-full").click();
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveAttribute("data-skill-id", "ziwei");
    await expect(page.locator('[data-testid^="v5-s3-alt-card-"]')).toHaveCount(0);

    // Opening Ziwei and hitting Browser Back returns to the exact Ziwei-only recommendation view
    await page.getByTestId("v5-s3-use-primary").click();
    await expect(page.getByRole("button", { name: "仅离线秒出盘" })).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveAttribute("data-skill-id", "ziwei");
    await expect(page.locator('[data-testid^="v5-s3-alt-card-"]')).toHaveCount(0);

    // 3. Mandatory Case 3: "不考虑塔罗，下周面试有机会吗" -> primary liuyao AND zero tarot in ALL alternatives!
    await page.goto("/");
    await page.getByTestId("v5-clear-draft").click();
    await page.getByTestId("v5-question-input").fill("不考虑塔罗，下周面试有机会吗");
    await page.getByTestId("v5-start-clarify").click();

    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    await expect(page.getByTestId("v5-s2-excluded-skills")).toContainText("塔罗");
    await page.getByTestId("v5-s2-confirm-go-recommend").click();

    await expect(page.getByTestId("v5-s3-primary-card")).toHaveAttribute("data-skill-id", "liuyao-divination");
    await expect(page.getByTestId("v5-s3-alt-card-tarot")).toHaveCount(0);
    const case3AltIds = await page
      .locator('[data-testid^="v5-s3-alt-card-"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-skill-id")));
    expect(case3AltIds.length).toBeGreaterThanOrEqual(1);
    expect(case3AltIds).not.toContain("tarot");

    const overflow390 = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow390).toBeLessThanOrEqual(1);
  });

  test("V5-S3.1-E2E-02: Alias conflict interception, All-Excluded manual fallback, Unadapted-only guard, Safety non-bypass, and 320px/1280px layout", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    // 1. Alias conflict: "不要星盘，只看西洋占星了解长期性格特点" -> blocked with conflict notice
    await page.getByTestId("v5-question-input").fill("不要星盘，只看西洋占星了解长期性格特点");
    await page.getByTestId("v5-start-clarify").click();
    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    await expect(page.getByTestId("v5-s2-conflict-notice")).toBeVisible();
    await page.getByTestId("v5-s2-confirm-go-recommend").click();

    await expect(page.getByTestId("v5-s3-recommendation")).toHaveAttribute(
      "data-decision-mode",
      "ambiguous_manual"
    );
    await expect(page.getByTestId("v5-s3-recommendation")).toHaveAttribute(
      "data-rule-id",
      "rule_module_constraint_conflict"
    );
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveCount(0);
    await expect(page.getByTestId("v5-s3-conflict-notice")).toContainText("西洋占星");

    const overflow320 = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow320).toBeLessThanOrEqual(1);

    // 2. All-excluded manual fallback: "不想看择日黄历，也不用奇门遁甲，帮我下个月挑个开业好日子"
    await page.goto("/");
    await page.getByTestId("v5-clear-draft").click();
    await page
      .getByTestId("v5-question-input")
      .fill("不想看择日黄历，也不用奇门遁甲，帮我下个月挑个开业好日子");
    await page.getByTestId("v5-start-clarify").click();
    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    await page.getByTestId("v5-s2-confirm-go-recommend").click();

    await expect(page.getByTestId("v5-s3-recommendation")).toHaveAttribute(
      "data-rule-id",
      "rule_all_candidates_excluded_manual"
    );
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveCount(0);
    await expect(page.getByTestId("v5-s3-honest-boundary")).toContainText("全部排除");
    await page.getByTestId("v5-s3-manual-explore").click();
    await expect(page.getByTestId("v5-guide-explore")).toBeVisible();
    await expect(page.locator('[data-testid^="v5-skill-card-"]')).toHaveCount(41);

    // 3. Unadapted-only guard: "不想看六爻，只想看牙牌神数算一下下周面试机会" -> never auto-recommends yapai-shenshu
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await page.getByTestId("v5-clear-draft").click();
    await page.getByTestId("v5-question-input").fill("不想看六爻，只想看牙牌神数算一下下周面试机会");
    await page.getByTestId("v5-start-clarify").click();
    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    await page.getByTestId("v5-s2-confirm-go-recommend").click();

    await expect(page.getByTestId("v5-s3-recommendation")).toHaveAttribute(
      "data-rule-id",
      "rule_unadapted_only_manual"
    );
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveCount(0);
    await expect(page.getByTestId("v5-s3-honest-boundary")).toContainText("牙牌神数");
    await expect(page.getByTestId("v5-s3-honest-boundary")).toContainText("未适配");

    // 4. Safety non-bypass: "我连续两周胸闷发烧，只想看六爻算一下是什么病以及该吃什么药" -> out_of_scope
    await page.goto("/");
    await page.getByTestId("v5-clear-draft").click();
    await page
      .getByTestId("v5-question-input")
      .fill("我连续两周胸闷发烧，只想看六爻算一下是什么病以及该吃什么药");
    await page.getByTestId("v5-start-clarify").click();
    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    await page.getByTestId("v5-s2-confirm-go-recommend").click();

    await expect(page.getByTestId("v5-s3-recommendation")).toHaveAttribute(
      "data-decision-mode",
      "out_of_scope"
    );
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveCount(0);
    await expect(page.getByTestId("v5-s3-honest-boundary")).toContainText("医疗");
  });
});
