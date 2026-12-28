import { expect, test } from "@playwright/test";

test.describe("V4.1 Bazi/Ziwei Chart Interaction & Prashna/KP249 Isolation E2E", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("shushu_v5_app_mode", "pro");
    });
  });

  test("V4.1-E2E-01: Bazi interactive chart (pillars & DaYun) and short-term vs long-term 5-year prompt consistency", async ({ page }) => {
    await page.goto("/");

    // Open Bazi from home chart tab
    await page.getByText("四柱八字（问真细盘）").click();
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();

    // Verify Bazi interactive pillars & DaYun section renders
    await expect(page.getByText(/年柱/).first()).toBeVisible();
    await expect(page.getByText(/大运/).first()).toBeVisible();

    // Click a DaYun step to verify interactive selection
    const daYunBtns = page.locator("button", { hasText: /岁/ });
    if ((await daYunBtns.count()) > 0) {
      await daYunBtns.first().click();
    }

    // Switch to 提示词 tab and verify long-term default includes 距今前后 5 年
    await page.getByRole("tab", { name: "提示词" }).click();
    const preview = page.getByLabel("提示词预览与编辑");
    await expect(page.getByLabel("距今前后 5 年走势解读")).toBeChecked();
    await expect(preview).toHaveValue(/距今前后 5 年大运与流年走势解读/);

    // Change question to a short-term single question and verify 5-year defaults OFF in UI & preview
    await page.getByPlaceholder("补充你的具体提问（选填）").fill("明天面试能顺利通过吗？");
    await expect(page.getByLabel("距今前后 5 年走势解读")).not.toBeChecked();
    await expect(preview).not.toHaveValue(/距今前后 5 年/);
  });

  test("V4.1-E2E-02: Ziwei 12-palace interactive chart (三方四正 linkage & dual-layer citation)", async ({ page }) => {
    await page.goto("/");

    // Open Ziwei from home chart tab
    await page.getByText("紫微斗数（吉真飞星方盘）").click();
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();

    // Verify 12-palace chart renders and click 官禄 palace to trigger 三方四正 highlight
    await expect(page.getByText("命宫").first()).toBeVisible();
    const careerPalace = page.locator("button", { hasText: "官禄" }).first();
    await expect(careerPalace).toBeVisible();
    await careerPalace.click();

    // Click a linked classic focus chip in the active report view to open Dual-Layer Citation sheet
    const focusChip = page.locator("button", { hasText: /命宫主星|生年四化|紫微局数/ }).first();
    await expect(focusChip).toBeVisible();
    await focusChip.click();
    await expect(page.getByText("命中依据")).toBeVisible();
    await page.getByRole("button", { name: "关闭出处弹窗" }).click();
  });

  test("V4.1-E2E-03: Vedic Prashna isolates Classical Tajika vs KP249 and never leaks 大运许可", async ({ page }) => {
    await page.goto("/");

    // Switch to 吠陀占星 tab and open 吠陀卜卦（Prashna）
    await page.getByRole("tab", { name: /吠陀占星/ }).click();
    await page.getByText("吠陀卜卦（Prashna）").click();

    // 1. Cast Classical Prashna (default mode)
    await page.getByRole("button", { name: "仅离线起盘" }).click();
    await page.getByRole("tab", { name: "提示词" }).click();
    const classicalPreview = page.getByLabel("提示词预览与编辑");
    await expect(classicalPreview).toHaveValue(/五十六颂/);
    await expect(classicalPreview).not.toHaveValue(/大运许可/);
    await expect(classicalPreview).not.toHaveValue(/克里希那穆提体系/);

    // 2. Return to form, switch to KP 1-249 mode, verify illegal value rejection, then cast #42
    await page.getByRole("button", { name: "返回上一页" }).click();
    await page.getByRole("button", { name: /KP 1–249/ }).click();
    const numInput = page.locator('input[type="number"]');

    // Illegal KP number (250) must be rejected
    await numInput.fill("250");
    await page.getByRole("button", { name: "仅离线起盘" }).click();
    await expect(page.getByText("KP 报数须为 1 到 249 之间的整数")).toBeVisible();

    // Valid KP #42 (The Times Horary Astrology p.184: Gemini 0°00′00″ - 1°53′20″, Star Lord Mars, Sub Lord Mercury)
    await numInput.fill("42");
    await page.getByRole("button", { name: "仅离线起盘" }).click();

    // Verify chart pane displays KP #42 Ascendant accurately (never instant Ascendant)
    const kpCard = page.getByTestId("kp249-ascendant-card");
    await expect(kpCard).toBeVisible();
    await expect(kpCard).toContainText("KP #42 报数上升：双子座 0°00′00″");
    await expect(kpCard).toContainText("区间 0°00′00″–1°53′20″");
    await expect(kpCard).toContainText("星座主：Mercury (水星)");
    await expect(kpCard).toContainText("宿主：Mars (火星)（Mrigashira）");
    await expect(kpCard).toContainText("子主：Mercury (水星)");

    // Click KP #42 focus chip -> citation modal must show 0 classics + separate project compiled rule box
    await page.locator("button", { hasText: "KP #42 报数上升" }).first().click();
    await expect(page.getByRole("button", { name: "原典精解 (0)" })).toBeVisible();
    await expect(page.getByTestId("project-compiled-rules-box")).toBeVisible();
    await expect(page.getByTestId("project-compiled-rules-box")).toContainText("项目整理规则 · 非古籍原典");
    await expect(page.getByText("第一层 · 原典原句")).toHaveCount(0);
    await page.getByRole("button", { name: "关闭出处弹窗" }).click();

    // Verify 古籍 tab separates project rule from authentic classics
    await page.getByRole("tab", { name: "古籍" }).click();
    await expect(page.getByText("暂未自动命中特定卷章")).toBeVisible();
    await expect(page.getByTestId("report-project-rules-card")).toBeVisible();
    await expect(page.getByTestId("report-project-rules-card")).toContainText("项目整理规则 · 非古籍原典");

    // Verify 提示词 tab has exact KP #42 data, project rule note, NO fabricated classic, NO 五十六颂, NO 大运许可
    await page.getByRole("tab", { name: "提示词" }).click();
    const kpPreview = page.getByLabel("提示词预览与编辑");
    const kpPromptVal = await kpPreview.inputValue();
    expect(kpPromptVal).toContain("报数编号：第 42 号");
    expect(kpPromptVal).toContain("双子座 0°00′00″ 至 1°53′20″");
    expect(kpPromptVal).toContain("星座主 Mercury (水星) ｜ 宿主 Mars (火星)（Mrigashira） ｜ 子主 Mercury (水星)");
    expect(kpPromptVal).toContain("【古籍匹配说明】");
    expect(kpPromptVal).toContain("【项目整理规则说明（非古籍原典，严禁当作古籍引文引用）】");
    expect(kpPromptVal).not.toContain("【参考古籍原典精解】");
    expect(kpPromptVal).not.toContain("《克里希那穆提体系");
    expect(kpPromptVal).not.toContain("五十六颂");
    expect(kpPromptVal).not.toContain("大运许可");
  });

  test("V4.1-E2E-04: Rare Shushu Treasury (Yanqin) displays field-triggered project rules with hit reason, 0 fabricated classics, and attaches as chart factor (not classic quote)", async ({ page }) => {
    await page.goto("/");

    // Switch to 冷门藏经阁 tab and open 演禽（二十八宿）
    await page.getByRole("tab", { name: /冷门|藏经阁/ }).click();
    await page.getByText(/演禽/).first().click();
    await page.getByRole("button", { name: /仅离线/ }).click();

    // Open focus citation modal -> must show 0 classics + field-triggered project rules with 命中依据
    const focusBtn = page.locator("button", { hasText: /主禽/ }).first();
    await expect(focusBtn).toBeVisible();
    await focusBtn.click();

    await expect(page.getByRole("button", { name: "原典精解 (0)" })).toBeVisible();
    const rulesBox = page.getByTestId("project-compiled-rules-box");
    await expect(rulesBox).toBeVisible();
    await expect(rulesBox).toContainText("命中依据：");
    await expect(rulesBox).toContainText("项目整理规则 · 非古籍原典");

    // Attach first project rule -> must attach as analysis focus (chart_factor), NOT classic_quote
    await rulesBox.getByRole("button", { name: "加分析重点" }).first().click();
    await expect(rulesBox.getByRole("button", { name: "已加分析重点" }).first()).toBeVisible();
    await page.getByRole("button", { name: "关闭出处弹窗" }).click();

    // Switch to 提示词 tab -> verify attached under 【用户点选的盘面分析重点】 & project rules with 命中依据, NO 【参考古籍原典精解】
    await page.getByRole("tab", { name: "提示词" }).click();
    const preview = page.getByLabel("提示词预览与编辑");
    const val = await preview.inputValue();
    expect(val).toContain("【用户点选的盘面分析重点");
    expect(val).toContain("[项目规则]");
    expect(val).not.toContain("【用户自选附带的古籍原文");
    expect(val).toContain("【项目整理规则说明（非古籍原典，严禁当作古籍引文引用）】");
    expect(val).toContain("命中依据：");
    expect(val).not.toContain("【参考古籍原典精解】");
  });
});
