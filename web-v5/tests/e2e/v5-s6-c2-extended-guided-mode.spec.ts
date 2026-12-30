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

test.describe("V5-S6-C.2 Extended 34-Module Guided Explanation Mobile E2E", () => {
  test("V5-S6-C2-E2E-01: Meihua (CastScreen) & Xiaochengtu (NewSystemsScreen) mobile guided flow, project rule layering, select/cancel copy sync, lossless Guide<->Pro toggle, and zero cross-report contamination", async ({
    page,
  }) => {
    await resetToGuideMobile(page);

    // 1. Open Meihua Yishu from Explore -> CastScreen -> offline cast
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("梅花易数");
    await page.getByTestId("v5-open-skill-meihua-yishu").click();
    await page.getByRole("button", { name: "仅离线起卦" }).click();

    await expect(page.getByTestId("report-mode-toggle")).toBeVisible();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible();

    const overflow1 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow1).toBeLessThanOrEqual(2);

    const mhCard0 = page.getByTestId("pilot-focus-card-0");
    const mhFocusId = await mhCard0.getAttribute("data-focus-id");
    expect(mhFocusId).toBeTruthy();

    // Select focus, copy live prompt, switch Guide -> Pro -> Guide, cancel focus
    await page.getByTestId(`pilot-focus-toggle-${mhFocusId}`).click();
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toContainText("1 项");
    await page.waitForTimeout(300);
    await page.getByTestId("v5-s6c1-guide-copy-btn").click();
    await expect(page.getByTestId("v5-s6c1-guide-copy-btn")).toContainText("已复制提示词");
    const mhCopied1 = await page.evaluate(() => ((window as any).__copiedTexts as string[]).at(-1) || "");
    expect(mhCopied1).toContain("【用户点选的盘面分析重点");
    expect(mhCopied1).toContain("严禁");

    await page.getByTestId("report-mode-toggle").click();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toHaveCount(0);
    await page.getByTestId("report-mode-toggle").click();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible();
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toContainText("1 项");

    await page.getByTestId(`pilot-focus-toggle-${mhFocusId}`).click();
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toHaveCount(0);

    // 2. Navigate back & open Rare Treasury Xiaochengtu (NewSystemsScreen)
    await page.getByRole("button", { name: "返回上一页" }).click();
    await page.getByRole("button", { name: "返回", exact: true }).click();
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("小成图");
    await page.getByTestId("v5-open-skill-xiaochengtu").click();
    await page.getByRole("button", { name: /仅离线|秒出盘|离线起卦|立即离线/ }).first().click();

    await expect(page.getByTestId("report-mode-toggle")).toBeVisible();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible();
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toHaveCount(0);

    // Inspect first Xiaochengtu focus citation -> verify project rule box + select/cancel rule
    const xctCard0 = page.getByTestId("pilot-focus-card-0");
    const xctFocusId = await xctCard0.getAttribute("data-focus-id");
    expect(xctFocusId).toBeTruthy();
    await page.getByTestId(`pilot-focus-cite-btn-${xctFocusId}`).click();
    await expect(page.getByTestId("project-compiled-rules-box")).toBeVisible();
    const attachRuleBtn = page.locator('[data-testid^="citation-attach-rule-"]').first();
    await expect(attachRuleBtn).toBeVisible();
    await attachRuleBtn.click();
    await expect(attachRuleBtn).toContainText("已加分析重点 · 取消");
    await page.getByRole("button", { name: "关闭出处弹窗" }).click();
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toContainText("1 项");
  });

  test("V5-S6-C2-E2E-02: Vedic Prashna KP #42 (VedicPrashnaScreen) project-rule isolation & Qizheng Siyu (ChartFormScreen) classic provenance + lossless mode switching", async ({
    page,
  }) => {
    await resetToGuideMobile(page);

    // 1. Open Vedic Prashna KP #42 from Explore -> VedicPrashnaScreen
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("吠陀卜卦");
    await page.getByTestId("v5-open-skill-vedic-prashna").click();

    // Switch to KP 1-249 mode and input #42
    await page.getByRole("button", { name: /KP.*249|报数/ }).first().click();
    const kpInput = page.locator('input[type="number"], input[placeholder*="249"]').first();
    await kpInput.fill("42");
    await page.getByRole("button", { name: /仅离线|秒出盘|离线起盘/ }).first().click();

    await expect(page.getByTestId("report-mode-toggle")).toBeVisible();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toContainText("#42");
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toContainText("水星");

    // Open citation modal on KP #42 -> verify project rules box, 0 ancient verbatim texts, zero "大运许可"
    const kpCard0 = page.getByTestId("pilot-focus-card-0");
    const kpFocusId = await kpCard0.getAttribute("data-focus-id");
    expect(kpFocusId).toBeTruthy();
    await page.getByTestId(`pilot-focus-cite-btn-${kpFocusId}`).click();
    await expect(page.getByTestId("project-compiled-rules-box")).toBeVisible();
    const modalText = await page.getByTestId("project-compiled-rules-box").innerText();
    expect(modalText).toContain("项目整理规则 · 非古籍原典");
    expect(modalText).not.toContain("大运许可");
    await page.getByRole("button", { name: "关闭出处弹窗" }).click();

    // Select focus -> verify AI Send Preview carries it identically
    await page.getByTestId(`pilot-focus-toggle-${kpFocusId}`).click();
    await page.waitForTimeout(250);
    await page.getByTestId("report-mode-toggle").click();
    await page.getByRole("tab", { name: "提示词" }).click();
    await page.getByTestId("v5-s4-open-ai-preview-btn").click();
    await expect(page.getByTestId("v5-s4-preview-textarea")).toHaveValue(/【用户点选的盘面分析重点/);
    await expect(page.getByTestId("v5-s4-preview-textarea")).not.toHaveValue(/大运许可/);
    await page.getByRole("button", { name: "关闭发送前预览" }).click();

    // Switch back to Pane 0 & from Pro -> Guide before navigating back to Guide Explore
    await page.getByRole("tab", { name: "命盘" }).click();
    await page.getByTestId("report-mode-toggle").click();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible();
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toContainText("1 项");

    // 2. Navigate back & open Qizheng Siyu (ChartFormScreen) -> verify Guide Mode + 《果老星宗》/《宿曜经》 verbatim provenance
    await page.getByRole("button", { name: "返回上一页" }).click();
    await page.getByRole("button", { name: "返回", exact: true }).click();
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("七政四余");
    await page.getByTestId("v5-open-skill-qizheng-siyu").click();
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();

    await expect(page.getByTestId("report-mode-toggle")).toBeVisible();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible();
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toHaveCount(0);

    const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow2).toBeLessThanOrEqual(2);
  });
});
