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

test.describe("V5-S6-C.3 Multi-System Synthesis Guided Mode, Isolation & Full-Chain Parity Mobile E2E", () => {
  test("V5-S6-C3-E2E-01: Mobile job-change synthesis guided focuses, lossless Guide<->Pro toggle, back/restore without re-draw, copy===preview===mock AI send & both follow-ups (390px)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installClipboardSpy(page);

    // Mock OpenAI-compatible endpoint to capture both initial interpret & built-in follow-up payloads
    const capturedRequests: Array<{ messages: Array<{ role: string; content: string }> }> = [];
    await page.route("https://mock-s6c3-llm.example.test/v1/chat/completions", async (route) => {
      const body = route.request().postDataJSON() as { messages: Array<{ role: string; content: string }> };
      capturedRequests.push(body);
      const isFollowup = capturedRequests.length > 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          choices: [
            {
              message: {
                content: isFollowup
                  ? "【模拟内置追问回复】已按分章核对长期八字与近期六爻边界。"
                  : "【模拟内置AI解读】已分章独立拆解八字长期方向与六爻下周面试。",
              },
            },
          ],
        }),
      });
    });

    await page.goto("/");
    await page.evaluate(() => {
      window.localStorage.clear();
      window.localStorage.setItem("shushu_v5_app_mode", "guide");
    });
    await page.reload();

    // 1. Enter flagship job-change flow -> S5 smart cross-system workbench -> generate offline report (no API Key)
    const jobQ = "最近想换工作，既想了解未来几年的长期职业方向，又关心下周面试能不能拿到好结果";
    await page.getByTestId("v5-question-input").fill(jobQ);
    await page.getByTestId("v5-start-clarify").click();
    await page.getByTestId("v5-s2-skip-all").click();
    await page.getByTestId("v5-s2-confirm-go-recommend").click();
    await page.getByTestId("v5-s5-enter-combo-btn").click();
    await page.getByRole("button", { name: "离线生成证据包" }).click();

    // 2. Verify Cross-System Guided Panel renders both isolated sub-charts with zero horizontal overflow
    await expect(page.getByTestId("v5-s6c3-cross-guided-panel")).toBeVisible();
    await expect(page.getByTestId("v5-s6c3-subchart-bazi")).toBeVisible();
    await expect(page.getByTestId("v5-s6c3-subchart-liuyao-divination")).toBeVisible();
    await expect(page.getByTestId("v5-s6c3-person-scope-bazi")).toContainText("单人");
    await expect(page.getByTestId("v5-s6c3-person-scope-liuyao-divination")).toContainText("单事起课");

    const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflowX).toBeLessThanOrEqual(2);

    // Capture locked Liuyao hexagram text so we can verify zero re-draw across mode toggle & back/restore
    const lockedLiuyaoCard = await page.getByTestId("v5-s5-evidence-card-liuyao-divination").innerText();
    expect(lockedLiuyaoCard).toMatch(/本卦变卦：\p{Script=Han}+ → \p{Script=Han}+|本卦卦象：\p{Script=Han}+（静卦，无动爻与变卦）/u);

    // 3. Select focuses from BOTH subsystems independently & verify actual basis field tracing
    await expect(page.getByTestId("v5-s6c3-focus-basis-panel-bazi-0")).toContainText("本子盘实际字段依据");
    await page.getByTestId("v5-s6c3-focus-toggle-bazi-0").click();
    await expect(page.getByTestId("v5-s6c3-focus-toggle-bazi-0")).toContainText("已选 · 取消");

    await page.getByTestId("v5-s6c3-focus-toggle-liuyao-divination-0").click();
    await expect(page.getByTestId("v5-s6c3-focus-toggle-liuyao-divination-0")).toContainText("已选 · 取消");
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toContainText("2 项");

    // 4. Open Bazi focus classics modal -> attach verbatim excerpt -> close
    await page.getByTestId("v5-s6c3-focus-cite-btn-bazi-0").click();
    const attachFullBtn = page.locator('[data-testid^="citation-attach-full-"]').first();
    await expect(attachFullBtn).toBeVisible();
    await attachFullBtn.click();
    await expect(attachFullBtn).toContainText("已加入 · 取消");
    await page.getByRole("button", { name: "关闭出处弹窗" }).click();
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toContainText("3 项");

    // 5. Lossless switch Guide -> Pro -> Guide (keeps 3 selections & identical hexagram)
    await page.getByTestId("report-mode-toggle").click();
    await expect(page.getByTestId("v5-s6c3-cross-guided-panel")).toHaveCount(0);
    await expect(page.getByTestId("v5-s5-evidence-card-liuyao-divination")).toBeVisible();
    expect(await page.getByTestId("v5-s5-evidence-card-liuyao-divination").innerText()).toBe(lockedLiuyaoCard);

    // 6. Verify Prompt tab preview === Clipboard Copy (offline, zero API Key)
    await page.getByRole("tab", { name: "提示词" }).click();
    const promptArea = page.getByLabel("提示词预览与编辑");
    await expect(promptArea).toHaveValue(/【用户点选的盘面分析重点/);
    await expect(promptArea).toHaveValue(/【用户自选附带的古籍原文/);
    await expect(promptArea).toHaveValue(/严格按/);
    await expect(promptArea).toHaveValue(/严禁/);
    await expect(promptArea).toHaveValue(/不得/);
    await expect(promptArea).toHaveValue(/必须/);
    const previewPrompt = await promptArea.inputValue();

    await page.getByTestId("v5-s4-fixed-copy-btn").click();
    const copiedPrompt = await page.evaluate(() => ((window as any).__copiedTexts as string[]).at(-1) || "");
    expect(copiedPrompt).toBe(previewPrompt);

    // 7. External Follow-up modal (100% offline, no Key) carries split-chapter boundaries & bound attachments
    await page.getByRole("button", { name: "外部 AI 追问" }).click();
    await expect(page.getByText("外部 AI 追问生成器（离线免密钥）")).toBeVisible();
    const extPreview = page.locator("textarea[readonly]").last();
    await expect(extPreview).toHaveValue(/合参分章作用域与边界/);
    await expect(extPreview).toHaveValue(/已选盘面重点与整理释义/);
    await expect(extPreview).toHaveValue(/已附带本体系古籍原文/);
    await page.getByRole("button", { name: "一键复制外部追问提示词" }).click();
    const copiedExtFollowup = await page.evaluate(() => ((window as any).__copiedTexts as string[]).at(-1) || "");
    expect(copiedExtFollowup).toContain("合参分章作用域与边界");
    await page.getByRole("button", { name: "关闭外部追问生成器" }).click();

    // 8. Configure mock API key in localStorage -> send built-in AI interpret & built-in follow-up -> verify payloads
    await page.evaluate(() => {
      const s = JSON.parse(window.localStorage.getItem("shushu_v5_settings") || "{}");
      window.localStorage.setItem(
        "shushu_v5_settings",
        JSON.stringify({
          ...s,
          llmProvider: "openai_compat",
          llmBaseUrl: "https://mock-s6c3-llm.example.test/v1",
          llmApiKey: "mock-key-s6c3-never-real",
          llmModel: "mock-s6c3-model",
        })
      );
    });

    await page.getByTestId("v5-s4-open-ai-preview-btn").click();
    await expect(page.getByTestId("v5-s4-preview-textarea")).toHaveValue(previewPrompt);
    await page.getByTestId("v5-s4-confirm-send-ai").click();
    await expect(page.getByText("【模拟内置AI解读】")).toBeVisible();

    expect(capturedRequests.length).toBe(1);
    expect(capturedRequests[0].messages[1].content).toBe(previewPrompt);

    // Built-in follow-up preview & send request
    const followupInput = page.getByPlaceholder("输入追问，例如：今年下半年适合跳槽吗？");
    await followupInput.fill("请对比八字长期与六爻面试的分歧点");
    await page.getByTestId("v5-s4-followup-preview-btn").click();
    await expect(page.getByTestId("v5-s4-preview-textarea")).toHaveValue(/合参分章作用域与独立证据/);
    await page.getByTestId("v5-s4-confirm-send-ai").click();
    await expect(page.getByText("【模拟内置追问回复】")).toBeVisible();

    expect(capturedRequests.length).toBe(2);
    const followupPayload = capturedRequests[1].messages[1].content;
    expect(followupPayload).toContain("合参分章作用域与独立证据");
    expect(followupPayload).toContain("四柱八字");
    expect(followupPayload).toContain("六爻纳甲");
    expect(followupPayload).toContain("重点/释义");
    expect(followupPayload).toContain("古籍原文");

    // 9. Back to Archive -> reopen same report -> Guided mode restores all 3 items & same locked hexagram!
    await page.getByRole("tab", { name: "命盘" }).click();
    await page.getByTestId("report-mode-toggle").click();
    await expect(page.getByTestId("v5-s6c3-cross-guided-panel")).toBeVisible();

    await page.getByRole("button", { name: "返回" }).click();
    await expect(page.getByTestId("v5-cross-system-screen")).toBeVisible();
    await page.getByRole("button", { name: "返回" }).click();
    // Back from CrossSystemScreen lands on S3/S5 recommendation view; return once more to nav shell
    if (await page.getByTestId("v5-s5-combo-section").isVisible().catch(() => false)) {
      await page.getByRole("button", { name: /返回|回首页/ }).first().click();
    }
    await page.getByTestId("v5-nav-archive").click();
    await page.locator('[data-testid^="v5-history-item-"]').first().locator("button").first().click();

    await expect(page.getByTestId("v5-s6c3-cross-guided-panel")).toBeVisible();
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toContainText("3 项");
    expect(await page.getByTestId("v5-s5-evidence-card-liuyao-divination").innerText()).toBe(lockedLiuyaoCard);
  });

  test("V5-S6-C3-E2E-02: Same-name two-person synthesis (林清甲 Shanghai vs 林清乙 New York) isolates scopes and cancel/replace leaves zero stale focuses", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.evaluate(() => {
      window.localStorage.clear();
      window.localStorage.setItem("shushu_v5_app_mode", "guide");
      const profiles = [
        {
          id: "prof_same_a",
          name: "林清",
          gender: "female",
          solar_date: "1990-05-12",
          time_str: "08:30",
          city: "上海",
          latitude: 31.23,
          longitude: 121.47,
          timezone: "Asia/Shanghai",
          use_true_solar_time: true,
        },
        {
          id: "prof_same_b",
          name: "林清",
          gender: "male",
          solar_date: "1992-11-08",
          time_str: "21:15",
          city: "纽约",
          latitude: 40.71,
          longitude: -74.01,
          timezone: "America/New_York",
          use_true_solar_time: true,
        },
      ];
      window.localStorage.setItem("shushu_v5_profiles", JSON.stringify(profiles));
      window.localStorage.setItem("shushu_v5_active_profile", "prof_same_a");
    });
    await page.reload();

    // Open Cross-System manually via Explore
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-cross-btn").click();

    // Ensure bazi + vedic-synastry are selected (default is bazi + ziwei; active chips have border-gold)
    const ziweiChip = page.getByTestId("v5-s5-sys-chip-ziwei");
    if ((await ziweiChip.getAttribute("class") || "").includes("border-gold")) {
      await ziweiChip.click();
    }
    const baziChip = page.getByTestId("v5-s5-sys-chip-bazi");
    if (!(await baziChip.getAttribute("class") || "").includes("border-gold")) {
      await baziChip.click();
    }
    await page.getByTestId("v5-s5-sys-chip-vedic-synastry").click();
    await page.locator("textarea").first().fill("我们两人相处模式与我自身长期特点");
    await page.getByRole("button", { name: "离线生成证据包" }).click();

    // Verify same-name disambiguation in Guided Cross-System Panel
    await expect(page.getByTestId("v5-s6c3-cross-guided-panel")).toBeVisible();
    await expect(page.getByTestId("v5-s6c3-person-scope-bazi")).toContainText("单人");
    await expect(page.getByTestId("v5-s6c3-person-scope-bazi")).not.toContainText("乙方");
    await expect(page.getByTestId("v5-s6c3-person-scope-vedic-synastry")).toContainText("同名区分");
    await expect(page.getByTestId("v5-s6c3-person-scope-vedic-synastry")).toContainText("Asia/Shanghai");
    await expect(page.getByTestId("v5-s6c3-person-scope-vedic-synastry")).toContainText("America/New_York");

    // Select a Vedic synastry focus, then go back and replace vedic-synastry with tarot
    await page.getByTestId("v5-s6c3-focus-toggle-vedic-synastry-0").click();
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toContainText("1 项");

    await page.getByRole("button", { name: "返回" }).click();
    await page.getByTestId("v5-s5-sys-chip-vedic-synastry").click(); // deselect
    await page.getByTestId("v5-s5-sys-chip-tarot").click(); // replace with tarot
    await page.getByRole("button", { name: "离线生成证据包" }).click();

    // New report must NOT carry stale vedic-synastry focus!
    await expect(page.getByTestId("v5-s6c3-subchart-tarot")).toBeVisible();
    await expect(page.getByTestId("v5-s6c3-subchart-vedic-synastry")).toHaveCount(0);
    await expect(page.getByTestId("v5-s6c1-selected-bar")).toHaveCount(0);
  });
});
