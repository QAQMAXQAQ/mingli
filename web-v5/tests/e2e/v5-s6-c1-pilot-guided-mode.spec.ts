import { expect, test, type Page } from "@playwright/test";

async function installClipboardSpy(page: Page) {
  await page.addInitScript(() => {
    (window as any).__copiedTexts = [];
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (txt: string) => {
          (window as any).__copiedTexts.push(String(txt));
        },
      },
    });
  });
}

async function resetToGuideMobile(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await installClipboardSpy(page);
  await page.goto("/");
  await page.evaluate(() => {
    window.localStorage.clear();
    window.localStorage.setItem("shushu_v5_app_mode", "guide");
  });
  await page.reload();
}

test.describe("V5-S6-C.1 6-Pilot Guided Explanation, Prompt/AI Sync & Lossless Mode Switching E2E", () => {
  test("V5-S6-C1-E2E-01: Mobile Bazi guided focuses, vernacular/basis inspection, select/cancel focus & citation, copy prompt, built-in AI preview sync, lossless Guide<->Pro toggle with scroll preservation, and zero cross-report contamination with Western Astro", async ({
    page,
  }) => {
    await resetToGuideMobile(page);

    // 1. Open Bazi from Guide Explore -> cast offline
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("四柱八字");
    await page.getByTestId("v5-open-skill-bazi").click();
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();

    // 2. Guide Mode panel renders dynamic focuses, vernacular explanations, and actual basis
    const guidedPanel = page.getByTestId("v5-s6c1-guided-panel");
    await expect(guidedPanel).toBeVisible();
    await expect(page.getByTestId("v5-s6c1-mode-banner")).toContainText("导游讲解模式");

    // Zero horizontal overflow at 390px
    const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflowX).toBeLessThanOrEqual(2);

    // First focus card has expanded actual basis & offline vernacular glossary
    const firstCard = page.getByTestId("pilot-focus-card-0");
    await expect(firstCard).toBeVisible();
    const firstFocusId = await firstCard.getAttribute("data-focus-id");
    expect(firstFocusId).toBeTruthy();
    await expect(page.getByTestId(`pilot-focus-basis-panel-${firstFocusId}`)).toContainText("实际盘面字段依据");
    await expect(page.getByTestId(`pilot-focus-basis-panel-${firstFocusId}`)).toContainText("离线白话术语讲解");

    // 3. Select first focus into prompt & AI context
    const toggleBtn = page.getByTestId(`pilot-focus-toggle-${firstFocusId}`);
    await toggleBtn.click();
    await expect(toggleBtn).toContainText("已选 · 取消");
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toContainText("1 项");

    // 4. Open classic provenance modal for first focus, verify vernacular basis + attach a verified excerpt
    await page.getByTestId(`pilot-focus-cite-btn-${firstFocusId}`).click();
    await expect(page.getByTestId("citation-sheet-pilot-basis")).toBeVisible();
    const attachExcerptBtn = page.locator('[data-testid^="citation-attach-full-"]').first();
    await expect(attachExcerptBtn).toBeVisible();
    await attachExcerptBtn.click();
    await expect(attachExcerptBtn).toContainText("已加入 · 取消");
    await page.getByRole("button", { name: "关闭出处弹窗" }).click();

    await expect(page.getByTestId("v5-s6c1-selected-bar")).toContainText("2 项");

    // 5. Wait for prompt rebuild, then copy live prompt directly from Guide Mode dock
    await page.waitForTimeout(300);
    await page.getByTestId("v5-s6c1-guide-copy-btn").click();
    await expect(page.getByTestId("v5-s6c1-guide-copy-btn")).toContainText("已复制提示词");
    const copied1 = await page.evaluate(() => ((window as any).__copiedTexts as string[]).at(-1) || "");
    expect(copied1).toContain("【用户点选的盘面分析重点");
    expect(copied1).toContain("【用户自选附带的古籍原文");
    expect(copied1).toContain("严禁");

    // 6. Scroll down in Guide Mode, then switch losslessly to Pro Mode on the SAME report
    const savedGuideScroll = await page.evaluate(() => {
      const box = document.querySelector(".report-scroll") as HTMLElement | null;
      if (box) {
        box.scrollTop = 220;
        return box.scrollTop;
      }
      return 0;
    });
    const baziHistoryBefore = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
    );
    const baziReportId = baziHistoryBefore[0].id;

    await page.getByTestId("report-mode-toggle").click();
    // Now in Pro Mode: GuidedPilotPanel hidden, pro chart visible, same report ID!
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toHaveCount(0);
    await expect(page.getByTestId("report-mode-toggle")).toContainText("导游讲解");

    // Verify Prompt tab & Built-in AI Send Preview BOTH carry our 2 selected items
    await page.getByRole("tab", { name: "提示词" }).click();
    const promptArea = page.getByLabel("提示词预览与编辑");
    await expect(promptArea).toHaveValue(/【用户点选的盘面分析重点/);
    await expect(promptArea).toHaveValue(/【用户自选附带的古籍原文/);
    await page.getByTestId("v5-s4-open-ai-preview-btn").click();
    await expect(page.getByTestId("v5-s4-preview-textarea")).toHaveValue(/【用户点选的盘面分析重点/);
    await expect(page.getByTestId("v5-s4-preview-textarea")).toHaveValue(/【用户自选附带的古籍原文/);
    await page.getByRole("button", { name: "关闭发送前预览" }).click();

    // Switch back to Pane 0 & back to Guide Mode -> scroll position & 2 selections preserved!
    await page.getByRole("tab", { name: "命盘" }).click();
    await page.getByTestId("report-mode-toggle").click();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible();
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toContainText("2 项");
    const restoredGuideScroll = await page.evaluate(() => {
      const box = document.querySelector(".report-scroll") as HTMLElement | null;
      return box ? box.scrollTop : 0;
    });
    if (savedGuideScroll > 0) {
      expect(restoredGuideScroll).toBeGreaterThanOrEqual(savedGuideScroll - 25);
    }

    // 7. Cancel the focus item -> immediately removed from copied prompt!
    await page.getByTestId(`pilot-focus-toggle-${firstFocusId}`).click();
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toContainText("1 项");
    await page.waitForTimeout(300);
    await page.getByTestId("v5-s6c1-guide-copy-btn").click();
    const copied2 = await page.evaluate(() => ((window as any).__copiedTexts as string[]).at(-1) || "");
    expect(copied2).not.toContain("【用户点选的盘面分析重点");
    expect(copied2).toContain("【用户自选附带的古籍原文");

    // Verify still the exact same Bazi report ID (no duplicate/re-cast)
    const baziHistoryAfter = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
    );
    expect(baziHistoryAfter.length).toBe(1);
    expect(baziHistoryAfter[0].id).toBe(baziReportId);

    // 8. Go back & open Western Astro -> ZERO cross-report contamination & compiled digest provenance
    await page.getByRole("button", { name: "返回上一页" }).click();
    await page.getByRole("button", { name: "返回", exact: true }).click();
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("西洋占星");
    await page.getByTestId("v5-open-skill-western-astro").click();
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();

    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toContainText("非原书逐字古籍原文");
    // Bazi's attached items MUST NOT leak into Western Astro!
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toHaveCount(0);
  });

  test("V5-S6-C1-E2E-02: Tarot guided explanation, Guide<->Pro toggle, back & archive reopen NEVER re-draw cards or change seed", async ({
    page,
  }) => {
    await resetToGuideMobile(page);

    // 1. Open Tarot from Guide Home / Explore & draw offline
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("塔罗");
    await page.getByTestId("v5-open-skill-tarot").click();
    await page.getByRole("button", { name: /离线抽牌出图/ }).click();

    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toContainText("非原书逐字古籍原文");

    const beforeHist = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
    );
    expect(beforeHist.length).toBe(1);
    const tarotId = beforeHist[0].id;
    const tarotSeed = beforeHist[0].contextJson.seed;
    const tarotCards = beforeHist[0].contextJson.cards.map((c: any) => `${c.name_zh}:${c.orientation}`);

    // 2. Select first card focus & open compiled digest citation modal
    const card0 = page.getByTestId("pilot-focus-card-0");
    const focusId = await card0.getAttribute("data-focus-id");
    expect(focusId).toBeTruthy();
    await page.getByTestId(`pilot-focus-toggle-${focusId}`).click();
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toContainText("1 项");

    await page.getByTestId(`pilot-focus-cite-btn-${focusId}`).click();
    await expect(page.getByText("体系整理词条 · 非原书逐字原文").first()).toBeVisible();
    await page.getByRole("button", { name: "关闭出处弹窗" }).click();

    // 3. Switch Guide -> Pro -> Guide -> wait for workspace save -> Back -> Reopen from Archive
    await page.getByTestId("report-mode-toggle").click();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toHaveCount(0);
    await page.getByTestId("report-mode-toggle").click();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible();
    await page.waitForTimeout(300);

    // Go back to Tarot screen then back to Explore -> open Archive -> reopen exact Tarot report
    await page.getByRole("button", { name: "返回上一页" }).click();
    await page.getByRole("button", { name: "返回", exact: true }).click();
    await page.getByTestId("v5-nav-archive").click();
    await page.getByTestId(`v5-history-item-${tarotId}`).locator("button").first().click();

    // Assert exact same Tarot cards, seed, report ID, AND preserved selected focus!
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible();
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toContainText("1 项");
    const afterHist = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
    );
    expect(afterHist.length).toBe(1);
    expect(afterHist[0].id).toBe(tarotId);
    expect(afterHist[0].contextJson.seed).toBe(tarotSeed);
    expect(afterHist[0].contextJson.cards.map((c: any) => `${c.name_zh}:${c.orientation}`)).toEqual(tarotCards);
  });

  test("V5-S6-C1-E2E-03: Report mode toggle is strictly limited to the 6 pilots (hidden on non-pilot Meihua) while Qimen pilot keeps full toggle/select/copy/classics/back parity", async ({
    page,
  }) => {
    await resetToGuideMobile(page);

    // 1. Open a non-pilot skill (meihua-yishu) while in Guide Mode
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("梅花易数");
    await page.getByTestId("v5-open-skill-meihua-yishu").click();
    await page.getByRole("button", { name: "仅离线起卦" }).click();

    // Mode toggle & GuidedPilotPanel MUST NOT appear on non-pilot reports!
    await expect(page.getByTestId("report-mode-toggle")).toHaveCount(0);
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toHaveCount(0);

    // 2. Navigate back and open a pilot skill (qimen-forecast) -> mode toggle & guided panel appear and work end-to-end
    await page.getByRole("button", { name: "返回上一页" }).click();
    await page.getByRole("button", { name: "返回", exact: true }).click();
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("奇门遁甲");
    await page.getByTestId("v5-open-skill-qimen-forecast").click();
    await page.getByRole("button", { name: "仅离线起卦" }).click();

    await expect(page.getByTestId("report-mode-toggle")).toBeVisible();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible();

    const firstCard = page.getByTestId("pilot-focus-card-0");
    const focusId = await firstCard.getAttribute("data-focus-id");
    expect(focusId).toBeTruthy();

    // Select focus, inspect grounded classic modal, copy live prompt, toggle Pro->Guide, cancel focus
    await page.getByTestId(`pilot-focus-toggle-${focusId}`).click();
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toContainText("1 项");
    await page.getByTestId(`pilot-focus-cite-btn-${focusId}`).click();
    await expect(page.getByTestId("citation-sheet-pilot-basis")).toBeVisible();
    await page.getByRole("button", { name: "关闭出处弹窗" }).click();

    await page.waitForTimeout(250);
    await page.getByTestId("v5-s6c1-guide-copy-btn").click();
    const copied = await page.evaluate(() => ((window as any).__copiedTexts as string[]).at(-1) || "");
    expect(copied).toContain("【用户点选的盘面分析重点");

    await page.getByTestId("report-mode-toggle").click();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toHaveCount(0);
    await page.getByTestId("report-mode-toggle").click();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible();
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toContainText("1 项");

    await page.getByTestId(`pilot-focus-toggle-${focusId}`).click();
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toHaveCount(0);
  });
});
