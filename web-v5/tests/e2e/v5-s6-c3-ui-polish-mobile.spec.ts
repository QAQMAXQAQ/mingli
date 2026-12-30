import { test, expect } from "@playwright/test";

test.describe("V5-S6-C.3 UI Polish: 智能模式全局替换、减负折叠、推荐与勾选分离、小屏无溢出", () => {
  test("V5-S6-C3-UI-E2E-01: 360px small screen has zero user-visible 导游, bold primary + <=2 alts, focus & direction uncheck never auto-reselects, folded long lists & reachable copy", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.addInitScript(() => {
      localStorage.setItem(
        "shushu_v5_profiles_v1",
        JSON.stringify([
          {
            id: "prof_ui_1",
            name: "陈默",
            gender: "male",
            solar_date: "1991-08-18",
            time_str: "09:30",
            city: "杭州",
            latitude: 30.27,
            longitude: 120.15,
            timezone: "Asia/Shanghai",
            use_true_solar_time: true,
          },
        ])
      );
      localStorage.setItem("shushu_v5_active_profile_v1", "prof_ui_1");
    });

    await page.goto("/");
    await expect(page.getByTestId("v5-guide-home")).toBeVisible();

    // 1) Zero user-visible "导游", replaced by "智能模式", while internal storage still uses "guide"
    const homeBody = (await page.locator("body").innerText()) || "";
    expect(homeBody).not.toContain("导游");
    expect(homeBody).toContain("智能模式");

    // Check no horizontal overflow on 360px viewport
    const overflowHome = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflowHome).toBeLessThanOrEqual(2);

    // 2) Go through question -> recommendation -> verify bold primary, <=2 alternatives, collapsible details & more options
    await page
      .getByTestId("v5-question-input")
      .fill("想了解自己长期的事业发展方向和适合的行业");
    await page.getByTestId("v5-start-clarify").click();

    // Step through clarifier to recommendation
    const goRecBtn = page.getByTestId("v5-s2-confirm-go-recommend");
    for (let i = 0; i < 4; i++) {
      if (await goRecBtn.isVisible().catch(() => false)) {
        await goRecBtn.click();
        break;
      }
      const skipBtn = page.getByRole("button", { name: /跳过|不确定/ }).first();
      if (await skipBtn.isVisible().catch(() => false)) {
        await skipBtn.click();
        await page.waitForTimeout(200);
      }
    }

    await expect(page.getByTestId("v5-s3-recommendation")).toBeVisible({ timeout: 15000 });
    const recBody = (await page.locator("body").innerText()) || "";
    expect(recBody).not.toContain("导游");

    // Primary reason bold & details folded by default, expandable on click
    await expect(page.getByTestId("v5-s3-primary-reason")).toBeVisible();
    await expect(page.getByTestId("v5-s3-primary-details-body")).toHaveCount(0);
    await page.getByTestId("v5-s3-primary-details-toggle").click();
    await expect(page.getByTestId("v5-s3-primary-details-body")).toBeVisible();

    // At most 2 alternatives
    const altCount = await page.locator('[data-testid^="v5-s3-alt-card-"]').count();
    expect(altCount).toBeLessThanOrEqual(2);

    // Collapsible more options reachable
    await expect(page.getByTestId("v5-s3-more-options-body")).toHaveCount(0);
    await page.getByTestId("v5-s3-more-options-toggle").click();
    await expect(page.getByTestId("v5-s3-more-options-body")).toBeVisible();

    // 3) Launch primary (bazi) -> submit offline chart -> verify 智能讲解模式
    await page.getByTestId("v5-s3-use-primary").click();
    await page.getByRole("button", { name: /仅离线秒出盘|仅离线起卦|开始排盘/ }).first().click();

    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("v5-s6c1-mode-banner")).toContainText("智能讲解模式");
    const reportBody = (await page.locator("body").innerText()) || "";
    expect(reportBody).not.toContain("导游");

    // Recommended focus has 推荐 badge distinct from checked state; select & uncheck never auto-reselects
    await expect(page.getByTestId("pilot-focus-rec-badge-0")).toContainText("推荐");
    const firstFocusToggle = page.locator('[data-testid^="pilot-focus-toggle-"]').first();
    await expect(firstFocusToggle).toHaveAttribute("aria-pressed", "false");
    await firstFocusToggle.click();
    await expect(firstFocusToggle).toHaveAttribute("aria-pressed", "true");
    await firstFocusToggle.click();
    await expect(firstFocusToggle).toHaveAttribute("aria-pressed", "false");

    // If >2 focuses exist, more toggle expands them
    const moreFocusBtn = page.getByTestId("v5-guided-focuses-more-toggle");
    if (await moreFocusBtn.isVisible().catch(() => false)) {
      await moreFocusBtn.click();
      await expect(moreFocusBtn).toContainText("收起");
    }

    // 4) Switch to Prompt tab: verify folded style & template panels, direction recommended vs checked, uncheck stays unchecked, fixed copy works
    await page.getByRole("tab", { name: "提示词" }).click();
    await expect(page.getByTestId("v5-prompt-style-fold-toggle")).toBeVisible();
    await expect(page.getByTestId("v5-prompt-style-fold-body")).toHaveCount(0);
    await page.getByTestId("v5-prompt-style-fold-toggle").click();
    await expect(page.getByTestId("v5-prompt-style-fold-body")).toBeVisible();

    await expect(page.getByTestId("v5-prompt-templates-fold-body")).toHaveCount(0);
    await page.getByTestId("v5-prompt-templates-fold-toggle").click();
    await expect(page.getByTestId("v5-prompt-templates-fold-body")).toBeVisible();

    const dirChip0 = page.getByTestId("v5-prompt-dir-chip-0");
    await expect(dirChip0).toHaveAttribute("data-recommended", "true");
    const wasPressed = (await dirChip0.getAttribute("aria-pressed")) === "true";
    if (wasPressed) {
      await dirChip0.click();
      await expect(dirChip0).toHaveAttribute("aria-pressed", "false");
    } else {
      await dirChip0.click();
      await expect(dirChip0).toHaveAttribute("aria-pressed", "true");
      await dirChip0.click();
      await expect(dirChip0).toHaveAttribute("aria-pressed", "false");
    }
    // Still shows 推荐 even after unchecking, and stays unchecked!
    await expect(dirChip0).toContainText("推荐");
    await expect(dirChip0).toHaveAttribute("aria-pressed", "false");

    const moreDirBtn = page.getByTestId("v5-prompt-directions-more-toggle");
    if (await moreDirBtn.isVisible().catch(() => false)) {
      await moreDirBtn.click();
      await expect(moreDirBtn).toContainText("收起");
    }

    // Fixed copy button reachable and prompt preserves strict guardrails
    const promptTextarea = page.getByLabel("提示词预览与编辑");
    await expect(promptTextarea).toHaveAttribute("data-prompt-ready", "true", { timeout: 15000 });
    const promptVal = await promptTextarea.inputValue();
    expect(promptVal).toContain("严格");
    expect(promptVal).toContain("严禁");
    expect(promptVal).toContain("不得");
    expect(promptVal).toContain("必须");

    const copyBtn = page.getByTestId("v5-s4-fixed-copy-btn");
    await expect(copyBtn).toBeVisible();
    await copyBtn.click();
    await expect(copyBtn).toContainText("已复制");

    // Verify internal appMode remains "guide"
    const storedMode = await page.evaluate(() => localStorage.getItem("shushu_v5_app_mode_v1"));
    expect(storedMode === null || storedMode === "guide").toBe(true);
  });

  test("V5-S6-C3-UI-E2E-02: Cross-system manual workbench folds 25-system list with selected count, and 智能/专业 mode switch preserves full controls", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    // Switch to Pro mode & verify button says 智能 (not 导游)
    await page.getByTestId("v5-mode-switch-pro").click();
    await expect(page.getByTestId("v5-mode-switch-guide")).toContainText("智能");
    const proBody = (await page.locator("body").innerText()) || "";
    expect(proBody).not.toContain("导游");

    // Switch back to 智能模式
    await page.getByTestId("v5-mode-switch-guide").click();
    await expect(page.getByTestId("v5-guide-home")).toBeVisible();

    // Open Explore -> Manual Cross-System Workbench -> fold & unfold 25-system list
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-cross-btn").click();
    await expect(page.getByTestId("v5-s5-systems-fold-toggle")).toBeVisible();

    await page.getByTestId("v5-s5-systems-fold-toggle").click();
    await expect(page.getByTestId("v5-s5-systems-collapsed-summary")).toBeVisible();
    await expect(page.getByTestId("v5-s5-sys-chip-bazi")).toHaveCount(0);

    await page.getByTestId("v5-s5-systems-fold-toggle").click();
    await expect(page.getByTestId("v5-s5-sys-chip-bazi")).toBeVisible();
  });

  test("V5-S6-C3-UI-E2E-03: Dayan Yijing static hexagram (moving_lines:[]) vs moving hexagram ([2]) interactive ranking, uncheck persistence & zero stale leak on switch", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.addInitScript(() => {
      const staticSession = {
        id: "rep_dayan_static_e2e",
        createdAt: "2026-04-10T10:00:00.000Z",
        skillId: "dayan-yijing",
        skillName: "大衍筮法",
        tone: "balanced",
        question: "请重点看动爻爻辞与变卦变象走势",
        contextJson: {
          school: "dayan-yijing",
          original_hexagram: "乾为天",
          lines: [7, 7, 7, 7, 7, 7],
          moving_lines: [],
          cast_time: "2026-04-10 10:00",
        },
        readingMarkdown: "离线大衍静卦：乾为天（无动爻）。",
        aiInterpreted: false,
        imagesBase64: [],
        history: [],
      };
      const movingSession = {
        id: "rep_dayan_moving_e2e",
        createdAt: "2026-04-10T10:05:00.000Z",
        skillId: "dayan-yijing",
        skillName: "大衍筮法",
        tone: "balanced",
        question: "这次求职机会如何",
        contextJson: {
          school: "dayan-yijing",
          original_hexagram: "乾为天",
          changed_hexagram: "天火同人",
          lines: [7, 9, 7, 7, 7, 7],
          moving_lines: [2],
          cast_time: "2026-04-10 10:05",
        },
        readingMarkdown: "离线大衍动卦：乾为天之天火同人（二爻动）。",
        aiInterpreted: false,
        imagesBase64: [],
        history: [],
      };
      localStorage.setItem(
        "shushu_v5_history",
        JSON.stringify([movingSession, staticSession])
      );
      localStorage.setItem("shushu_v5_app_mode_v1", "guide");
    });

    await page.goto("/");
    await page.getByTestId("v5-nav-archive").click();

    // 1) Open STATIC hexagram report -> Prompt tab -> expand all directions -> verify 动爻爻辞与变象 is NOT recommended and NOT checked!
    await page.getByTestId("v5-history-item-rep_dayan_static_e2e").click();
    await page.getByRole("tab", { name: "提示词" }).click();
    const moreBtnStatic = page.getByTestId("v5-prompt-directions-more-toggle");
    if (await moreBtnStatic.isVisible().catch(() => false)) {
      await moreBtnStatic.click();
    }
    const staticMovingChip = page.locator('[data-direction="动爻爻辞与变象"]');
    await expect(staticMovingChip).toHaveAttribute("data-recommended", "false");
    await expect(staticMovingChip).toHaveAttribute("data-ineligible", "true");
    await expect(staticMovingChip).toHaveAttribute("aria-pressed", "false");
    await expect(staticMovingChip).toBeDisabled();

    const staticPrompt = page.getByLabel("提示词预览与编辑");
    await expect(staticPrompt).toHaveAttribute("data-prompt-ready", "true", { timeout: 15000 });
    const staticVal = await staticPrompt.inputValue();
    expect(staticVal).not.toContain("动爻爻辞与变象");
    expect(staticVal).not.toContain("本卦与变卦象意");
    expect(staticVal).not.toContain("动爻义理与处境映射");
    expect(staticVal).toContain("本卦卦辞与上下卦象");
    expect(staticVal).toContain("静卦义理与处境映射");

    // 2) Go back -> Open MOVING hexagram report ([2]) -> Prompt tab -> verify 动爻爻辞与变象 IS recommended & checked!
    await page.getByRole("button", { name: "返回" }).click();
    await page.getByTestId("v5-history-item-rep_dayan_moving_e2e").click();
    await page.getByRole("tab", { name: "提示词" }).click();
    const movingChip = page.locator('[data-direction="动爻爻辞与变象"]');
    await expect(movingChip).toHaveAttribute("data-recommended", "true");
    await expect(movingChip).toHaveAttribute("data-ineligible", "false");
    await expect(movingChip).toHaveAttribute("aria-pressed", "true");
    await expect(movingChip).toContainText("推荐");

    const movingPrompt = page.getByLabel("提示词预览与编辑");
    await expect(movingPrompt).toHaveAttribute("data-prompt-ready", "true", { timeout: 15000 });
    const movingVal = await movingPrompt.inputValue();
    expect(movingVal).toContain("本卦与变卦象意");
    expect(movingVal).toContain("动爻义理与处境映射");

    // 3) Uncheck 动爻爻辞与变象 -> switch tab and back -> verify it stays unchecked (no auto-reselect!) while 推荐 badge remains
    await movingChip.click();
    await expect(movingChip).toHaveAttribute("aria-pressed", "false");
    await page.getByRole("tab", { name: "命盘" }).click();
    await page.getByRole("tab", { name: "提示词" }).click();
    await expect(movingChip).toHaveAttribute("aria-pressed", "false");
    await expect(movingChip).toContainText("推荐");
  });
});
