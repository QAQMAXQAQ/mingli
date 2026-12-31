import { expect, test } from "@playwright/test";

test.describe("V5 S1.1 Browser Real Back/Forward, Modal Priority & State Restoration E2E", () => {
  test("V5-S1.1-E2E-01: Browser goBack/goForward closes modals first, restores Report/Form/Explore search/Home draft without loops or redraw, and exits cleanly from Home", async ({
    page,
  }) => {
    // 1. Start from an external page so we can verify browser Back at Home exits the app normally
    await page.goto("data:text/html,<!doctype html><title>OutsidePrevPage</title><h1>External Origin</h1>");
    await expect(page).toHaveTitle("OutsidePrevPage");

    // 2. Enter V5 web app
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();
    await expect(page.getByTestId("v5-guide-home")).toBeVisible();

    // 3. Write Home draft question
    const homeDraft = "下周二技术面试能否顺利拿到录用通知？";
    await page.getByTestId("v5-question-input").fill(homeDraft);
    await page.getByTestId("v5-category-career").click();

    // 4. Go to Explore, type search query, open Liuyao form
    await page.getByTestId("v5-go-explore-with-draft").click();
    await expect(page.getByTestId("v5-guide-explore")).toBeVisible();
    await page.getByTestId("v5-explore-search").fill("六爻");
    await expect(page.getByTestId("v5-skill-card-liuyao-divination")).toBeVisible();
    await page.getByTestId("v5-open-skill-liuyao-divination").click();

    // 5. Modify question in CastScreen form & cast offline
    const editedFormQuestion = `${homeDraft} 重点看自我介绍和薪资沟通`;
    const formTextarea = page.getByPlaceholder("例如：下个月这个新合作项目是否适合推进？");
    await expect(formTextarea).toHaveValue(homeDraft);
    await formTextarea.fill(editedFormQuestion);
    await page.getByRole("button", { name: "仅离线起卦" }).click();

    // 6. Report opens: capture exact deterministic hexagram & switch to Prompt tab
    await expect(page.getByRole("tab", { name: "提示词" })).toBeVisible();
    await page.getByRole("tab", { name: "提示词" }).click();
    const promptArea = page.getByLabel("提示词预览与编辑");
    // A static cast has no changed hexagram. Preserve either complete line across navigation.
    const hexLine = /本卦变卦：\p{Script=Han}+ → \p{Script=Han}+|本卦卦象：\p{Script=Han}+（静卦，无动爻与变卦）/u;
    await expect(promptArea).toHaveValue(hexLine);
    const initialPromptText = await promptArea.inputValue();
    const hexMatch = initialPromptText.match(hexLine);
    expect(hexMatch, "Prompt must include deterministic hexagram").not.toBeNull();
    const originalHexLine = hexMatch![0];

    // 7. Open External Follow-up modal -> Browser Back MUST close modal FIRST without leaving Report
    await page.getByRole("button", { name: "外部 AI 追问" }).click();
    await expect(page.getByText("外部 AI 追问生成器（离线免密钥）")).toBeVisible();
    // Verify S1.1 clean wording inside external follow-up modal for Liuyao
    const followupPreview = await page.locator("textarea[readonly]").inputValue();
    expect(followupPreview).not.toMatch(/人生六领域|大运流年|大运|流年|前后\s*5\s*年|本人出生本命/);

    await page.goBack();
    await expect(page.getByText("外部 AI 追问生成器（离线免密钥）")).toHaveCount(0);
    await expect(page.getByRole("tab", { name: "提示词" })).toBeVisible();

    // 8. Switch to Chart tab, open Details sheet -> Browser Back closes Details sheet FIRST
    await page.getByRole("tab", { name: "命盘" }).click();
    await page.getByRole("button", { name: "详情" }).click();
    await expect(page.getByLabel("关闭详情")).toBeVisible();
    await page.goBack();
    await expect(page.getByLabel("关闭详情")).toHaveCount(0);
    await expect(page.getByRole("tab", { name: "命盘" })).toBeVisible();

    // 9. Browser Back leaves Report -> returns to CastScreen with edited form intact
    await page.goBack();
    await expect(page.getByRole("tab", { name: "命盘" })).toHaveCount(0);
    await expect(formTextarea).toHaveValue(editedFormQuestion);

    // 10. Browser Forward returns to the EXACT SAME Report (NO re-draw!)
    await page.goForward();
    await expect(page.getByRole("tab", { name: "提示词" })).toBeVisible();
    await page.getByRole("tab", { name: "提示词" }).click();
    await expect(promptArea).toHaveValue(new RegExp(originalHexLine.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

    // 11. Browser Back -> CastScreen -> Browser Back -> Explore (search restored!) -> Browser Back -> Home (draft restored!)
    await page.goBack();
    await expect(formTextarea).toHaveValue(editedFormQuestion);

    await page.goBack();
    await expect(page.getByTestId("v5-guide-explore")).toBeVisible();
    await expect(page.getByTestId("v5-explore-search")).toHaveValue("六爻");

    // Verify Forward back into CastScreen restores cached edited form question
    await page.goForward();
    await expect(formTextarea).toHaveValue(editedFormQuestion);
    await page.goBack();
    await expect(page.getByTestId("v5-guide-explore")).toBeVisible();

    await page.goBack();
    await expect(page.getByTestId("v5-guide-home")).toBeVisible();
    await expect(page.getByTestId("v5-question-input")).toHaveValue(homeDraft);

    // 12. One more Browser Back from Home MUST exit the app cleanly to the external prior page (zero history trap!)
    await page.goBack();
    await expect(page).toHaveTitle("OutsidePrevPage");
  });

  test("V5-S1.1-E2E-02: Explore scroll position restores on goBack, Tarot never redraws across in-app Back + goForward, and Settings modal closes on goBack", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 740 });
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    // 1. Go to Explore and scroll down significantly
    await page.getByTestId("v5-nav-explore").click();
    await expect(page.getByTestId("v5-guide-explore")).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 480));
    await page.waitForTimeout(80);
    const scrolledBefore = await page.evaluate(() => window.scrollY);
    expect(scrolledBefore).toBeGreaterThanOrEqual(300);

    // Navigate to Archive, then Browser Back -> Explore scroll position must restore!
    await page.getByTestId("v5-nav-archive").click();
    await expect(page.getByTestId("v5-guide-archive")).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId("v5-guide-explore")).toBeVisible();
    await page.waitForFunction(() => window.scrollY >= 250, { timeout: 3000 });

    // 2. Open Tarot, cast offline, record exact random seed & cards, use IN-APP Back then BROWSER Forward -> ZERO redraw!
    await page.getByTestId("v5-explore-search").fill("塔罗");
    await page.getByTestId("v5-open-skill-tarot").click();
    await page.getByRole("button", { name: "离线抽牌出图" }).click();
    await expect(page.getByRole("tab", { name: "提示词" })).toBeVisible();
    await page.getByRole("tab", { name: "提示词" }).click();
    const tarotPromptArea = page.getByLabel("提示词预览与编辑");
    await expect(tarotPromptArea).toHaveAttribute("data-prompt-ready", "true");
    await expect(tarotPromptArea).toHaveValue(/├塔罗抽牌明细/);
    const tarotPrompt = await tarotPromptArea.inputValue();
    expect(tarotPrompt).toContain("├塔罗抽牌明细");

    // In-app Back from Report -> TarotScreen
    await page.getByRole("button", { name: "返回上一页" }).click();
    await expect(page.getByRole("button", { name: "离线抽牌出图" })).toBeVisible();

    // Browser Forward -> exact same Tarot Report (identical cards, zero redraw!)
    await page.goForward();
    await expect(page.getByRole("tab", { name: "提示词" })).toBeVisible();
    await page.getByRole("tab", { name: "提示词" }).click();
    await expect(tarotPromptArea).toHaveAttribute("data-prompt-ready", "true");
    await expect(tarotPromptArea).toHaveValue(tarotPrompt);

    // 3. Go to Me -> open Appearance Settings modal -> Browser Back closes modal cleanly back to Me
    await page.goBack();
    await page.goBack();
    await expect(page.getByTestId("v5-guide-explore")).toBeVisible();
    await page.getByTestId("v5-nav-me").click();
    await page.getByTestId("v5-me-group-appearance").click();
    await expect(page.getByRole("group", { name: "选择字号" })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("group", { name: "选择字号" })).toHaveCount(0);
    await expect(page.getByTestId("v5-guide-me")).toBeVisible();
  });
});
