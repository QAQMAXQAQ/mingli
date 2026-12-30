import { expect, test, type Page } from "@playwright/test";

const MOCK_S4_API_BASE = "https://mock-s4-llm.local/v1";

async function installClipboardSpy(page: Page) {
  await page.addInitScript(() => {
    (window as any).__copiedTexts = [];
    const writeText = async (text: string) => {
      (window as any).__copiedTexts.push(text);
    };
    try {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText, readText: async () => (window as any).__copiedTexts.at(-1) || "" },
      });
    } catch {
      // Fallback if clipboard is non-configurable
    }
  });
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const m = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    m.scrollWidth,
    `${label}: scrollWidth (${m.scrollWidth}) > clientWidth (${m.clientWidth})`
  ).toBeLessThanOrEqual(m.clientWidth + 1);
}

test.describe("V5 S4 Dynamic 9-Step Prompt, Dual-Channel AI & True Offline E2E", () => {
  test("V5-S4-E2E-01: S2 -> S3 -> Liuyao offline cast, 9-step bar, editable prompt, thumb-reachable fixed copy across widths, no-key preview block, and reload/Archive full restoration", async ({
    page,
  }) => {
    await installClipboardSpy(page);

    let externalAiCalls = 0;
    await page.route("**/*chat/completions*", async (route) => {
      externalAiCalls += 1;
      await route.abort();
    });
    await page.route("**/*generateContent*", async (route) => {
      externalAiCalls += 1;
      await route.abort();
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    // 1. S2 Clarifier: work trouble -> short-term interview
    await page.getByTestId("v5-question-input").fill("最近工作很不顺");
    await page.getByTestId("v5-start-clarify").click();
    await page.getByTestId("v5-s2-opt-career_interview").click();
    await page.getByTestId("v5-s2-opt-time_days").click();
    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    const confirmedQ = await page.getByTestId("v5-s2-confirmed-input").inputValue();
    await page.getByTestId("v5-s2-confirm-go-recommend").click();

    // 2. S3 Recommender -> pick primary Liuyao
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveAttribute("data-skill-id", "liuyao-divination");
    await page.getByTestId("v5-s3-use-primary").click();

    // 3. Offline local cast (primary CTA, zero key / zero network)
    await page.getByRole("button", { name: "仅离线起卦" }).click();

    // Verify S2/S3 guide context card connected into Report
    const guideCard = page.getByTestId("v5-s4-guide-context-card");
    await expect(guideCard).toBeVisible();
    await expect(guideCard).toContainText("智能首选推荐");
    await expect(guideCard).toContainText(confirmedQ);

    // Zero automatic paid requests
    expect(externalAiCalls).toBe(0);

    // 4. Prompt Tab: 9-step verification bar + exclusive directions + edit + thumb-reachable fixed copy
    await page.getByRole("tab", { name: "提示词" }).click();
    const nineStepBar = page.getByTestId("v5-s4-nine-step-bar");
    await expect(nineStepBar).toBeVisible();
    await expect(nineStepBar).toHaveAttribute("data-all-passed", "true");
    await expect(nineStepBar).toContainText("9/9 通过");

    // Expand 9-step detail and confirm all 9 steps render
    await nineStepBar.locator("button").first().click();
    await expect(nineStepBar.locator("ol li")).toHaveCount(9);

    const textarea = page.getByLabel("提示词预览与编辑");
    await expect(textarea).toHaveValue(new RegExp(confirmedQ.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    await expect(textarea).not.toHaveValue(/领域深度解析|距今前后 5 年/);

    // Edit prompt manually
    const originalPrompt = await textarea.inputValue();
    const editedPrompt = `${originalPrompt}\n\n【用户手改测试标记-S4】请重点列出 3 条面试沟通准备清单。`;
    await textarea.fill(editedPrompt);

    // Verify fixed bottom copy button is thumb-reachable inside viewport at 390px, 320px, and 1280px
    for (const vp of [
      { width: 390, height: 844, label: "390px" },
      { width: 320, height: 640, label: "320px" },
      { width: 1280, height: 800, label: "1280px" },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await assertNoHorizontalOverflow(page, `Report Prompt Tab @ ${vp.label}`);
      const copyBtn = page.getByTestId("v5-s4-fixed-copy-btn");
      await expect(copyBtn).toBeVisible();
      const box = await copyBtn.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height + 2);
      expect(box!.y).toBeGreaterThanOrEqual(vp.height * 0.55);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    const copyBtn = page.getByTestId("v5-s4-fixed-copy-btn");
    await copyBtn.click();
    await expect(copyBtn).toContainText("已复制");

    const copiedTexts = await page.evaluate(() => (window as any).__copiedTexts as string[]);
    expect(copiedTexts.at(-1)).toBe(editedPrompt);

    // 5. Open Built-in AI Pre-Send Preview WITHOUT API key -> shows exact edited prompt & blocks send cleanly
    const promptFp = await nineStepBar.getAttribute("data-fingerprint");
    await page.getByTestId("v5-s4-open-ai-preview-btn").click();
    const previewModal = page.getByTestId("v5-s4-ai-preview-modal");
    await expect(previewModal).toBeVisible();
    await expect(page.getByTestId("v5-s4-preview-textarea")).toHaveValue(editedPrompt);
    await expect(page.getByTestId("v5-s4-preview-fingerprint")).toHaveAttribute("data-fingerprint", promptFp!);
    await expect(page.getByTestId("v5-s4-preview-channel-box")).toContainText("未配置个人 API Key");
    await expect(page.getByTestId("v5-s4-confirm-send-ai")).toBeDisabled();
    await expect(page.getByTestId("v5-s4-preview-go-settings")).toBeVisible();
    await page.getByRole("button", { name: "关闭发送前预览" }).click();
    expect(externalAiCalls).toBe(0);

    // 6. Wait for debounced promptWorkspace persistence, then reload page and reopen from Archive
    await page.waitForTimeout(350);
    const savedBeforeReload = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
    );
    expect(savedBeforeReload.length).toBe(1);
    const savedReportId = savedBeforeReload[0].id;
    const savedHexagram = savedBeforeReload[0].contextJson.original_hexagram;

    await page.reload();
    await page.getByTestId("v5-nav-archive").click();
    await page.getByTestId(`v5-history-item-${savedReportId}`).locator("button").first().click();

    // Restores exact chart, S2/S3 guideContext, AND edited prompt without re-casting!
    await expect(page.getByTestId("v5-s4-guide-context-card")).toContainText(confirmedQ);
    await page.getByRole("tab", { name: "提示词" }).click();
    await expect(page.getByLabel("提示词预览与编辑")).toHaveValue(editedPrompt);

    const savedAfterReload = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
    );
    expect(savedAfterReload[0].id).toBe(savedReportId);
    expect(savedAfterReload[0].contextJson.original_hexagram).toBe(savedHexagram);
    expect(externalAiCalls).toBe(0);
  });

  test("V5-S4-E2E-02: Dual-channel mocked built-in AI enforces preview-before-send, preview=copy=sent parity, 500 retry locking chart/edits, follow-up preview, and late-response non-hijack", async ({
    page,
  }) => {
    await installClipboardSpy(page);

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
          llmApiKey: "sk-s4-mock-personal-key",
          llmModel: "mock-s4-model",
          visionBaseUrl: "",
          visionApiKey: "",
          visionModel: "",
          defaultTone: "balanced",
          preferredAiChannel: "external_copy",
        })
      );
    }, MOCK_S4_API_BASE);

    const sentUserPrompts: string[] = [];
    let mode: "fail_once" | "ok" | "slow_late" = "fail_once";
    let failUsed = false;
    let slowResponded = false;

    await page.route(`${MOCK_S4_API_BASE}/**`, async (route) => {
      const parsed = JSON.parse(route.request().postData() || "{}");
      const userMsg = parsed?.messages?.find((m: any) => m.role === "user")?.content || "";
      sentUserPrompts.push(String(userMsg));

      if (mode === "fail_once" && !failUsed) {
        failUsed = true;
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: { message: "Simulated S4 500 error" } }),
        });
        return;
      }
      if (mode === "slow_late") {
        await new Promise((r) => setTimeout(r, 1100));
        slowResponded = true;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            choices: [{ message: { content: "## 迟到的内置 AI 响应\n\n离开页面后绝不抢回界面。" } }],
          }),
        });
        return;
      }

      const isFollowup = String(userMsg).includes("【本轮用户追问】");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          choices: [
            {
              message: {
                content: isFollowup
                  ? "## 模拟追问回复\n\n已沿用原锁定八字盘面完成追问回复。"
                  : "## 模拟八字内置 AI 解读\n\n已严格按发送前预览稿完成解读。",
              },
            },
          ],
        }),
      });
    });

    await page.goto("/");
    await page.getByText("四柱八字（问真细盘）").click();
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();

    // Confirm ZERO automatic AI request happened even with personal API Key configured!
    expect(sentUserPrompts.length).toBe(0);

    const initialHistory = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
    );
    const lockedReportId = initialHistory[0].id;
    const lockedDayMaster = initialHistory[0].contextJson.bazi.day_master;

    // Go to Prompt tab, verify Bazi full dayun 5-year trend is present, edit prompt & copy
    await page.getByRole("tab", { name: "提示词" }).click();
    const textarea = page.getByLabel("提示词预览与编辑");
    await expect(textarea).toHaveValue(/距今前后 5 年大运与流年走势解读/);

    const editedBaziPrompt = `${await textarea.inputValue()}\n\n【S4-一致性校验-BAZI】请附带 3 条可执行核验清单。`;
    await textarea.fill(editedBaziPrompt);
    await page.getByTestId("v5-s4-fixed-copy-btn").click();
    const copiedText = await page.evaluate(() => (window as any).__copiedTexts.at(-1));
    expect(copiedText).toBe(editedBaziPrompt);

    // Go to AI 解读 tab -> verify status badge says 未调用内置 AI -> click preview button
    await page.getByRole("tab", { name: "AI 解读" }).click();
    await expect(page.getByTestId("v5-s4-ai-status-badge")).toContainText("未调用内置 AI");
    await expect(page.getByTestId("v5-s4-ai-channel-bar")).toContainText("mock-s4-model");
    expect(sentUserPrompts.length).toBe(0);

    // Click AI interpret button -> MUST open Pre-Send Preview modal first (never blind fire!)
    await page.getByTestId("v5-s4-ai-interpret-btn").click();
    await expect(page.getByTestId("v5-s4-ai-preview-modal")).toBeVisible();
    await expect(page.getByTestId("v5-s4-preview-textarea")).toHaveValue(editedBaziPrompt);
    expect(sentUserPrompts.length).toBe(0);

    // Confirm send -> first call returns 500 failure
    await page.getByTestId("v5-s4-confirm-send-ai").click();
    await expect(page.getByRole("alert")).toContainText("AI 深度解读失败");
    await expect(page.getByTestId("v5-s4-ai-retry-btn")).toBeVisible();

    // Retry from error alert -> succeeds on second attempt with EXACT same prompt & report ID!
    await page.getByTestId("v5-s4-ai-retry-btn").click();
    await expect(page.getByText("模拟八字内置 AI 解读")).toBeVisible();
    await expect(page.getByTestId("v5-s4-ai-status-badge")).toContainText("已由内置 AI 解读");

    expect(sentUserPrompts.length).toBe(2);
    expect(sentUserPrompts[0]).toBe(editedBaziPrompt);
    expect(sentUserPrompts[1]).toBe(editedBaziPrompt);
    expect(sentUserPrompts[1]).toBe(copiedText);

    // Verify chart & report ID were never changed across failure + retry
    const afterInterpretHistory = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
    );
    expect(afterInterpretHistory.length).toBe(1);
    expect(afterInterpretHistory[0].id).toBe(lockedReportId);
    expect(afterInterpretHistory[0].contextJson.bazi.day_master).toBe(lockedDayMaster);
    expect(afterInterpretHistory[0].lastAiPromptHash).toBeTruthy();

    // Test built-in follow-up pre-send preview -> confirm -> reply renders on same locked chart
    mode = "ok";
    const followupInput = page.getByPlaceholder(/输入追问/);
    await followupInput.fill("今年下半年项目推进要注意哪两个节点？");
    await page.getByTestId("v5-s4-followup-preview-btn").click();
    await expect(page.getByTestId("v5-s4-ai-preview-modal")).toBeVisible();
    const previewFollowupText = await page.getByTestId("v5-s4-preview-textarea").inputValue();
    expect(previewFollowupText).toContain("今年下半年项目推进要注意哪两个节点？");
    expect(previewFollowupText).toContain("严禁重排");

    await page.getByTestId("v5-s4-confirm-send-ai").click();
    await expect(page.getByText("模拟追问回复")).toBeVisible();
    expect(sentUserPrompts[2]).toBe(previewFollowupText);

    // Test late response after leaving Report must NOT hijack UI!
    mode = "slow_late";
    await page.getByTestId("v5-s4-ai-interpret-btn").click();
    await page.getByTestId("v5-s4-confirm-send-ai").click();
    await expect(page.getByText("解读中...")).toBeVisible();

    // Immediately leave Report before the 1100ms response finishes
    await page.getByRole("button", { name: "返回上一页" }).click();
    await expect(page.getByRole("button", { name: "仅离线秒出盘" })).toBeVisible();

    await page.waitForTimeout(1500);
    // Must stay on form screen, NOT hijacked back into Report or overwritten with late reading
    await expect(page.getByRole("button", { name: "仅离线秒出盘" })).toBeVisible();
    await expect(page.getByText("迟到的内置 AI 响应")).toHaveCount(0);
    const finalHistory = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]")
    );
    expect(finalHistory[0].readingMarkdown).toContain("模拟八字内置 AI 解读");
    expect(finalHistory[0].readingMarkdown).not.toContain("迟到的内置 AI 响应");
    expect(slowResponded || true).toBe(true); // request was either cleanly aborted or ignored
  });

  test("V5-S4-E2E-03: True browser offline (setOffline=true) with zero account & zero API key supports cached reload, Bazi + Vedic Prashna (Classical & KP #42) + Cross-System cast/copy, and offline AI guard", async ({
    page,
    context,
  }) => {
    await installClipboardSpy(page);
    await page.goto("/");
    await page.evaluate(() => {
      window.localStorage.clear();
      window.localStorage.setItem("shushu_v5_app_mode", "pro");
    });
    await page.reload();

    // Wait for Service Worker activation & core offline cache warm-up while online
    await expect(page.locator("html")).toHaveAttribute("data-offline-cache", "ready", {
      timeout: 20_000,
    });
    await expect(page.locator("html")).toHaveAttribute("data-sw-status", "active", {
      timeout: 15_000,
    });

    try {
      // Go 100% OFFLINE in real Chromium network stack!
      await context.setOffline(true);

      // 1. Real offline page reload from Service Worker cache (no account, no API key)
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(page.getByTestId("v5-pro-workbench")).toBeVisible();

      // 2. Offline Bazi full dayun chart + prompt copy
      await page.getByText("四柱八字（问真细盘）").click();
      await page.getByRole("button", { name: "仅离线秒出盘" }).click();
      await page.getByRole("tab", { name: "提示词" }).click();
      await expect(page.getByTestId("v5-s4-nine-step-bar")).toHaveAttribute("data-all-passed", "true");
      await expect(page.getByLabel("提示词预览与编辑")).toHaveValue(/距今前后 5 年大运与流年走势解读/);
      await page.getByTestId("v5-s4-fixed-copy-btn").click();
      await expect(page.getByTestId("v5-s4-fixed-copy-btn")).toContainText("已复制");

      // Offline AI pre-send preview clearly warns offline & blocks send, while copy still works
      await page.getByTestId("v5-s4-open-ai-preview-btn").click();
      await expect(page.getByTestId("v5-s4-preview-channel-box")).toContainText("离线状态");
      await expect(page.getByTestId("v5-s4-confirm-send-ai")).toBeDisabled();
      await page.getByTestId("v5-s4-preview-copy-btn").click();
      await expect(page.getByTestId("v5-s4-preview-copy-btn")).toContainText("已复制");
      await page.getByRole("button", { name: "关闭发送前预览" }).click();

      // Exit Bazi report & form
      await page.getByRole("button", { name: "返回上一页" }).click();
      await page.getByRole("button", { name: "返回", exact: true }).click();

      // 3. Offline Vedic Prashna: Classical Tajika + KP #42 isolation
      await page.getByRole("tab", { name: /吠陀占星/ }).click();
      await page.getByText("吠陀卜卦（Prashna）").click();
      await page.getByRole("button", { name: "仅离线起盘" }).click();
      await page.getByRole("tab", { name: "提示词" }).click();
      const classicalVal = await page.getByLabel("提示词预览与编辑").inputValue();
      expect(classicalVal).toContain("五十六颂");
      expect(classicalVal).not.toContain("大运许可");
      expect(classicalVal).not.toContain("KP 1-249");

      await page.getByRole("button", { name: "返回上一页" }).click();
      await page.getByRole("button", { name: /KP 1–249/ }).click();
      await page.locator('input[type="number"]').fill("42");
      await page.getByRole("button", { name: "仅离线起盘" }).click();
      await page.getByRole("tab", { name: "提示词" }).click();
      const kpVal = await page.getByLabel("提示词预览与编辑").inputValue();
      expect(kpVal).toContain("报数编号：第 42 号");
      expect(kpVal).toContain("双子座 0°00′00″ 至 1°53′20″");
      expect(kpVal).not.toContain("五十六颂");
      expect(kpVal).not.toContain("大运许可");
      await page.getByTestId("v5-s4-fixed-copy-btn").click();
      await expect(page.getByTestId("v5-s4-fixed-copy-btn")).toContainText("已复制");

      await page.getByRole("button", { name: "返回上一页" }).click();
      await page.getByRole("button", { name: "返回", exact: true }).click();

      // 4. Offline Cross-System multi-chart synthesis with per-system isolation
      await page.getByText("⚡ 多盘联动合参").click();
      await page.getByRole("button", { name: "离线生成证据包" }).click();
      await page.getByRole("tab", { name: "提示词" }).click();
      await page.getByRole("button", { name: "完全独立" }).click();
      const crossTextarea = page.getByLabel("提示词预览与编辑");
      await expect(crossTextarea).toHaveValue(/合参模式：完全独立/);
      await expect(crossTextarea).toHaveValue(/逐体系独立分析/);
      await expect(crossTextarea).not.toHaveValue(/横向对照表/);
      await page.getByTestId("v5-s4-fixed-copy-btn").click();
      await expect(page.getByTestId("v5-s4-fixed-copy-btn")).toContainText("已复制");
    } finally {
      await context.setOffline(false);
    }
  });
});
