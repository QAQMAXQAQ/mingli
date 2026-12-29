import { expect, test, type Page } from "@playwright/test";

const MOCK_API_BASE = "https://mock-llm.local/v1";
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

async function seedV3Settings(page: Page) {
  await page.addInitScript((apiBase: string) => {
    window.localStorage.clear();
    window.localStorage.setItem("shushu_v5_app_mode", "pro");
    window.localStorage.setItem(
      "shushu_v5_settings",
      JSON.stringify({
        theme: "paper",
        language: "zh-CN",
        fontSize: "md",
        llmProvider: "openai_compat",
        llmBaseUrl: apiBase,
        llmApiKey: "sk-v3-mock-test-key",
        llmModel: "mock-model-v3",
        visionBaseUrl: apiBase,
        visionApiKey: "sk-v3-mock-vision-key",
        visionModel: "mock-vision-v3",
        defaultTone: "balanced",
      })
    );
  }, MOCK_API_BASE);
}

test.describe("S5.1 Mobile V3 Reliability E2E", () => {
  test("Tarot auto-draw locks spread & report ID on AI failure retry, changes only on explicit redraw", async ({
    page,
  }) => {
    await seedV3Settings(page);

    const seenSeeds: string[] = [];
    let callCount = 0;
    await page.route(`${MOCK_API_BASE}/**`, async (route) => {
      callCount += 1;
      const bodyText = route.request().postData() || "";
      const seedMatch = bodyText.match(/[0-9a-f]{8,16}/i);
      seenSeeds.push(seedMatch ? seedMatch[0] : bodyText.slice(0, 120));

      if (callCount === 1) {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: { message: "Simulated AI 500 failure" } }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          choices: [{ message: { content: "## 模拟塔罗 AI 解读\n\n本次重试成功。" } }],
        }),
      });
    });

    await page.goto("/");
    await expect(page).toHaveTitle(/术数口袋 V5/);

    await page.getByRole("tab", { name: /塔罗/ }).click();
    await page.getByText("塔罗抽牌与高清合图").click();
    await expect(page.getByRole("button", { name: "抽牌 + AI 深解" })).toBeVisible();

    // First attempt: AI fails with 500 -> draw must stay locked
    await page.getByRole("button", { name: "抽牌 + AI 深解" }).click();
    const lockBanner = page.getByText("已锁定本次抽牌结果（AI 重试将沿用同一牌面与报告 ID）");
    await expect(lockBanner).toBeVisible();

    const lockedInfoText = await lockBanner.locator("..").innerText();
    const seedMatch = lockedInfoText.match(/随机码\s+([0-9a-zA-Z_-]+)/);
    expect(seedMatch).not.toBeNull();
    const lockedSeed = seedMatch![1];

    // Retry: AI succeeds -> must reuse exact same seed & cards
    await page.getByRole("button", { name: "抽牌 + AI 深解" }).click();
    await expect(page.getByText("模拟塔罗 AI 解读")).toBeVisible();

    const historyAfterRetry = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
    );
    expect(historyAfterRetry.length).toBe(1);
    const firstReportId = historyAfterRetry[0].id;
    const firstSeed = historyAfterRetry[0].contextJson.seed;
    expect(firstSeed).toBe(lockedSeed);
    expect(callCount).toBe(2);
    expect(seenSeeds[0]).toBe(seenSeeds[1]);

    // Go back to Tarot screen, force another AI failure, then click explicit "重新抽牌"
    await page.locator("header").last().locator("button").first().click();
    await expect(page.getByRole("button", { name: "抽牌 + AI 深解" })).toBeVisible();

    callCount = 0; // next call returns 500 again
    await page.getByRole("button", { name: "抽牌 + AI 深解" }).click();
    await expect(lockBanner).toBeVisible();
    const secondLockedText = await lockBanner.locator("..").innerText();
    const secondLockedSeed = secondLockedText.match(/随机码\s+([0-9a-zA-Z_-]+)/)![1];

    await page.getByRole("button", { name: "重新抽牌（更换牌面）" }).click();
    // Explicit redraw enters report directly offline with a fresh seed and fresh report ID
    await expect(page.getByText("离线塔罗抽牌")).toBeVisible();
    const historyAfterRedraw = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
    );
    expect(historyAfterRedraw.length).toBe(2);
    expect(historyAfterRedraw[0].id).not.toBe(firstReportId);
    expect(historyAfterRedraw[0].contextJson.seed).not.toBe(secondLockedSeed);
  });

  test("Vedic Prashna late AI response after navigating back must NOT hijack screen", async ({ page }) => {
    await seedV3Settings(page);

    let responseSent = false;
    await page.route(`${MOCK_API_BASE}/**`, async (route) => {
      await new Promise((r) => setTimeout(r, 1200));
      responseSent = true;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          choices: [{ message: { content: "## 迟到的印度 Prashna 报告\n\n不应抢回页面。" } }],
        }),
      });
    });

    await page.goto("/");
    await page.getByRole("tab", { name: /吠陀占星/ }).click();
    await page.getByText("吠陀卜卦（Prashna）").click();
    await expect(page.getByRole("button", { name: "起盘 + AI 深解" })).toBeVisible();

    await page.getByRole("button", { name: "起盘 + AI 深解" }).click();
    await expect(page.getByText("AI 断盘中...")).toBeVisible();

    // Immediately exit back to home before delayed response arrives
    await page.locator("header").last().locator("button").first().click();
    await expect(page.getByText("吠陀卜卦（Prashna）")).toBeVisible();

    // Wait past the 1200ms delayed response
    await expect.poll(() => responseSent, { timeout: 8000 }).toBe(true);
    await page.waitForTimeout(250);

    // Must still be on Home, NOT hijacked into ReportChatScreen
    await expect(page.getByText("迟到的印度 Prashna 报告")).toHaveCount(0);
    await expect(page.getByText("吠陀卜卦（Prashna）")).toBeVisible();

    const history = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
    );
    expect(history.length).toBe(0);
  });

  test("ChartForm Vedic image reader late response after navigating back must NOT hijack screen", async ({
    page,
  }) => {
    await seedV3Settings(page);

    let responseSent = false;
    await page.route(`${MOCK_API_BASE}/**`, async (route) => {
      await new Promise((r) => setTimeout(r, 1200));
      responseSent = true;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          choices: [{ message: { content: "## 迟到的吠陀识图报告\n\n不应抢回页面。" } }],
        }),
      });
    });

    await page.goto("/");
    await page.getByRole("tab", { name: /吠陀占星/ }).click();
    await page.getByText("吠陀星盘识图解析").click();
    await expect(page.getByRole("button", { name: "上传识图并解读" })).toBeVisible();

    // Upload a tiny valid PNG image
    await page.locator('input[type="file"]').setInputFiles({
      name: "vedic-chart.png",
      mimeType: "image/png",
      buffer: Buffer.from(TINY_PNG_BASE64, "base64"),
    });
    await expect(page.getByText("vedic-chart.png")).toBeVisible();

    await page.getByRole("button", { name: "上传识图并解读" }).click();
    await expect(page.getByText("正在直连视觉模型解析...")).toBeVisible();

    // Immediately navigate back before delayed vision response arrives
    await page.locator("header").last().locator("button").first().click();
    await expect(page.getByText("吠陀星盘识图解析")).toBeVisible();

    await expect.poll(() => responseSent, { timeout: 8000 }).toBe(true);
    await page.waitForTimeout(250);

    await expect(page.getByText("迟到的吠陀识图报告")).toHaveCount(0);
    await expect(page.getByText("吠陀星盘识图解析")).toBeVisible();

    const history = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
    );
    expect(history.length).toBe(0);
  });

  test("Lenormand AI failure retry locks spread & report ID and keeps strict v3 storage isolation", async ({
    page,
  }) => {
    await seedV3Settings(page);

    const requestBodies: string[] = [];
    let callCount = 0;
    await page.route(`${MOCK_API_BASE}/**`, async (route) => {
      callCount += 1;
      requestBodies.push(route.request().postData() || "");
      if (callCount === 1) {
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: { message: "Simulated Lenormand 503" } }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          choices: [{ message: { content: "## 模拟雷诺曼 AI 解读\n\n锁定重连成功。" } }],
        }),
      });
    });

    await page.goto("/");
    await page.getByRole("tab", { name: /世界神谕/ }).click();
    await page.getByText("雷诺曼牌（36 牌连读）").click();

    await page.getByRole("button", { name: "起盘 + AI 深解" }).click();
    const lockBanner = page.getByText("已锁定本次起盘结果（AI 重试将沿用同一盘面与报告 ID）");
    await expect(lockBanner).toBeVisible();
    const lockedId = (await lockBanner.locator("..").innerText()).match(/sess_\d+/)?.[0];
    expect(lockedId).toBeTruthy();

    await page.getByRole("button", { name: "起盘 + AI 深解" }).click();
    await expect(page.getByText("模拟雷诺曼 AI 解读")).toBeVisible();

    expect(callCount).toBe(2);
    expect(requestBodies[0]).toBe(requestBodies[1]);

    const { history, keys } = await page.evaluate(() => ({
      history: JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]"),
      keys: Object.keys(window.localStorage),
    }));
    expect(history.length).toBe(1);
    expect(history[0].id).toBe(lockedId);
    expect(keys.every((k) => k.startsWith("shushu_v5_"))).toBe(true);
  });
});
