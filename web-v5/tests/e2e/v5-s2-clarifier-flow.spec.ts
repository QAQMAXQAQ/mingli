import { expect, test } from "@playwright/test";

test.describe("V5 S2 Offline Question Clarification & Structuring E2E", () => {
  test("V5-S2-E2E-01: Work confusion -> Short-Term Interview (2 rounds, edit confirm) -> Explore manual selection -> Liuyao report prompt", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    // 1. Enter vague work confusion on Guide Home
    const opening = "最近工作很不顺";
    await page.getByTestId("v5-question-input").fill(opening);
    await page.getByTestId("v5-start-clarify").click();

    // 2. Round 1 asks goal (career) with interview / compare / long-term / social options
    await expect(page.getByTestId("v5-s2-clarifier")).toBeVisible();
    await expect(page.getByTestId("v5-s2-round-1")).toBeVisible();
    await expect(page.getByTestId("v5-s2-original-question")).toContainText(opening);
    await page.getByTestId("v5-s2-opt-career_interview").click();

    // 3. Round 2 asks time range for the interview
    await expect(page.getByTestId("v5-s2-round-2")).toBeVisible();
    await page.getByTestId("v5-s2-opt-time_days").click();

    // 4. Confirm step: verify track=short_event, original words preserved, no S3 auto-recommendation, edit confirmed text
    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    await expect(page.getByTestId("v5-s2-track-badge")).toHaveAttribute("data-track", "short_event");
    const confirmInput = page.getByTestId("v5-s2-confirmed-input");
    const autoText = await confirmInput.inputValue();
    expect(autoText).toContain(opening);
    expect(autoText).toContain("近期面试与反馈");
    expect(autoText).toContain("几天内 / 本周至下周");

    const editedConfirmed = `${autoText}，想了解下周反馈与我能做的准备`;
    await confirmInput.fill(editedConfirmed);

    // Ensure transparent S3 notice and zero monetization copy
    const clarifierText = await page.getByTestId("v5-s2-clarifier").innerText();
    expect(clarifierText).toContain("1 个首选 + 最多 2 个备选");
    expect(clarifierText).not.toMatch(/开通\s*VIP|立即充值|平台额度/);

    // 5. Direct manual Explore option still works cleanly and carries confirmed edited question
    await page.getByTestId("v5-s2-confirm-go-explore").click();
    await expect(page.getByTestId("v5-guide-explore")).toBeVisible();
    await expect(page.getByTestId("v5-explore-confirmed-question")).toContainText(editedConfirmed);
    await expect(page.getByTestId("v5-explore-clarified-track")).toHaveAttribute("data-track", "short_event");
    await expect(page.getByTestId("v5-explore-draft-banner")).toContainText("探索页手动选择术数模式");

    // 6. Manually pick Liuyao -> CastScreen receives confirmed edited question -> Report Prompt includes it cleanly
    await page.getByTestId("v5-explore-search").fill("六爻");
    await page.getByTestId("v5-open-skill-liuyao-divination").click();
    await expect(page.getByPlaceholder("例如：下个月这个新合作项目是否适合推进？")).toHaveValue(editedConfirmed);
    await page.getByRole("button", { name: "仅离线起卦" }).click();

    await expect(page.getByRole("tab", { name: "提示词" })).toBeVisible();
    await page.getByRole("tab", { name: "提示词" }).click();
    const promptArea = page.getByLabel("提示词预览与编辑");
    await expect(promptArea).toHaveValue(new RegExp(editedConfirmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    const promptVal = await promptArea.inputValue();
    expect(promptVal).not.toContain("领域深度解析");
    expect(promptVal).not.toContain("距今前后 5 年");
  });

  test("V5-S2-E2E-02: Same work confusion -> Long-Term Career + goBack/goForward recovery + explicit skip + unsure/skip non-fabrication + 320px layout", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    // 1. Same opening "最近工作很不顺" -> Long-Term Career Direction
    const opening = "最近工作很不顺";
    await page.getByTestId("v5-question-input").fill(opening);
    await page.getByTestId("v5-start-clarify").click();

    // Verify zero horizontal overflow on 320px inside S2 clarifier
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    await page.getByTestId("v5-s2-opt-career_long_term").click();
    await expect(page.getByTestId("v5-s2-round-2")).toBeVisible();
    await page.getByTestId("v5-s2-opt-long_fit_industry").click();

    // Confirm step shows long_personal track and honest birth-time material note (never fill noon)
    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    await expect(page.getByTestId("v5-s2-track-badge")).toHaveAttribute("data-track", "long_personal");
    await expect(page.getByTestId("v5-s2-material-notes")).toContainText("勿擅自填入正午");

    // 2. Real Browser goBack / goForward across S2 rounds restores selections without loops
    await page.goBack();
    await expect(page.getByTestId("v5-s2-round-2")).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId("v5-s2-round-1")).toBeVisible();
    await page.goForward();
    await expect(page.getByTestId("v5-s2-round-2")).toBeVisible();
    await page.goForward();
    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();

    const longConfirmed = await page.getByTestId("v5-s2-confirmed-input").inputValue();
    await page.getByTestId("v5-s2-confirm-go-explore").click();
    await expect(page.getByTestId("v5-explore-clarified-track")).toHaveAttribute("data-track", "long_personal");

    // Manually pick Bazi -> verified confirmed long-term career question enters Bazi report prompt
    await page.getByTestId("v5-explore-search").fill("八字");
    await page.getByTestId("v5-open-skill-bazi").click();
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();
    await page.getByRole("tab", { name: "提示词" }).click();
    const baziPromptArea = page.getByLabel("提示词预览与编辑");
    await expect(baziPromptArea).toHaveValue(new RegExp(longConfirmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    await expect(baziPromptArea).toHaveValue(/距今前后 5 年/);

    // 3. Already-explicit question skips redundant rounds straight to Confirm!
    await page.getByRole("button", { name: "返回上一页" }).click();
    await page.getByRole("button", { name: "返回", exact: true }).click();
    await page.getByTestId("v5-nav-home").click();
    await page.getByTestId("v5-clear-draft").click();

    const explicitQ = "我上周参加了技术面试，想了解下周能否拿到二面通知，以及我能提前做什么准备？";
    await page.getByTestId("v5-question-input").fill(explicitQ);
    await page.getByTestId("v5-start-clarify").click();

    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    await expect(page.getByTestId("v5-s2-explicit-skipped")).toBeVisible();
    await expect(page.getByTestId("v5-s2-confirmed-input")).toHaveValue(explicitQ);

    // 4. Unsure + Skip preserves pure original words without fabricating facts
    await page.goBack();
    await expect(page.getByTestId("v5-guide-home")).toBeVisible();
    await page.getByTestId("v5-clear-draft").click();
    const vagueQ = "最近心里有点乱";
    await page.getByTestId("v5-question-input").fill(vagueQ);
    await page.getByTestId("v5-start-clarify").click();

    await expect(page.getByTestId("v5-s2-round-1")).toBeVisible();
    await page.getByTestId("v5-s2-unsure-goal").click();
    await expect(page.getByTestId("v5-s2-round-2")).toBeVisible();
    await page.getByTestId("v5-s2-skip-timeRange").click();

    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    await expect(page.getByTestId("v5-s2-confirmed-input")).toHaveValue(vagueQ);
  });
});
