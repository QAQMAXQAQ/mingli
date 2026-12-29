import { expect, test } from "@playwright/test";

test.describe("V5 S5.1 Fengshui, Zeri, Two-Person Archive & Invalidation Mobile Browser E2E", () => {
  test("V5-S5.1-E2E-01: Pure fengshui blocks forced zeri/签约/九运午向; explicit fengshui+date enforces required inputs, blocks 坐南朝北八运 vs 九运坐子向午 contradiction and over-limit zeri truncation, and generates exact 8运坐午向子 + 7-day 入宅 report (390px)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    // 1. Ask pure "家里风水怎么样" -> must NOT recommend zeri-huangli or force smart combo!
    await page.getByTestId("v5-question-input").fill("家里风水怎么样");
    await page.getByTestId("v5-start-clarify").click();
    await page.getByTestId("v5-s2-confirm-go-recommend").click();

    await expect(page.getByTestId("v5-s3-primary-card")).toHaveAttribute("data-skill-id", "xuankong-feixing");
    await expect(page.getByTestId("v5-s3-alt-card-zeri-huangli")).toHaveCount(0);
    await expect(page.getByTestId("v5-s5-combo-section")).toHaveCount(0);
    await expect(page.getByTestId("v5-s5-combo-blocked")).toHaveAttribute(
      "data-blocked-reason",
      "missing_materials_no_pair"
    );

    // 2. Edit to explicit facing+period WITHOUT date need ("坐南朝北八运落成，家里风水怎么样") -> still NO forced zeri!
    await page.getByTestId("v5-s3-edit-question-btn").click();
    await page.getByTestId("v5-s2-confirmed-input").fill("坐南朝北八运落成，家里风水怎么样");
    await page.getByTestId("v5-s2-confirm-go-recommend").click();
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveAttribute("data-skill-id", "xuankong-feixing");
    await expect(page.getByTestId("v5-s3-alt-card-zeri-huangli")).toHaveCount(0);
    await expect(page.getByTestId("v5-s5-combo-section")).toHaveCount(0);
    await expect(page.getByTestId("v5-s5-combo-blocked")).toContainText("传统择日");

    // 3. Edit to explicit fengshui + explicit move-in date need -> optional environment_date_cross offered!
    await page.getByTestId("v5-s3-edit-question-btn").click();
    await page
      .getByTestId("v5-s2-confirmed-input")
      .fill("坐南朝北八运落成，家里风水怎么样，顺便想挑个搬家入宅的好日子");
    await page.getByTestId("v5-s2-confirm-go-recommend").click();

    await expect(page.getByTestId("v5-s5-combo-section")).toBeVisible();
    await expect(page.getByTestId("v5-s5-combo-section")).toHaveAttribute(
      "data-scenario-type",
      "environment_date_cross"
    );
    await page.getByTestId("v5-s5-enter-combo-btn").click();
    await expect(page.getByTestId("v5-s5-xuankong-inputs")).toBeVisible();
    await expect(page.getByTestId("v5-s5-zeri-inputs")).toBeVisible();

    // Verify ZERO defaults (no 九运, no 午向, no 签约, no today+30d)
    await expect(page.getByTestId("v5-s5-xk-period-9")).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("v5-s5-xk-facing-select")).toHaveValue("");
    await expect(page.getByTestId("v5-s5-zeri-event-签约")).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("v5-s5-zeri-start-date")).toHaveValue("");
    await expect(page.getByTestId("v5-s5-zeri-end-date")).toHaveValue("");

    // Clicking cast with empty required inputs MUST block with explicit error
    await page.getByRole("button", { name: "离线生成证据包" }).click();
    await expect(page.getByTestId("v5-s5-error-banner")).toContainText("元运");
    await expect(page.getByTestId("v5-s5-error-banner")).toContainText("坐向");
    await expect(page.getByTestId("v5-s5-error-banner")).toContainText("择吉事项");

    // 4. Contradiction negative test: pick 9运 + 午向 (坐子向午=坐北朝南) against "坐南朝北八运落成" -> MUST BLOCK!
    await page.getByTestId("v5-s5-xk-period-9").click();
    await page.getByTestId("v5-s5-xk-facing-select").selectOption("午");
    await expect(page.getByTestId("v5-s5-xk-validation-error")).toContainText("元运矛盾");
    await expect(page.getByTestId("v5-s5-xk-validation-error")).toContainText("坐向矛盾");

    // Also test Zeri over-60-day range (81 days) -> MUST BLOCK with no silent truncation!
    await page.getByTestId("v5-s5-zeri-event-入宅").click();
    await page.getByTestId("v5-s5-zeri-start-date").fill("2026-05-01");
    await page.getByTestId("v5-s5-zeri-end-date").fill("2026-07-20");
    await expect(page.getByTestId("v5-s5-zeri-validation-error")).toContainText("静默截断");

    await page.getByRole("button", { name: "离线生成证据包" }).click();
    await expect(page.getByTestId("v5-s5-error-banner")).toContainText("坐向矛盾");
    await expect(page.getByTestId("v5-s5-error-banner")).toContainText("静默截断");

    // 5. Fix to valid real inputs: 8运 + 坐午向子 (子) + 2016落成 + 0° + 入宅 + 2026-05-01..2026-05-07 (7 days)
    await page.getByTestId("v5-s5-xk-period-8").click();
    await page.getByTestId("v5-s5-xk-facing-select").selectOption("子");
    await page.getByTestId("v5-s5-xk-build-year").fill("2016");
    await page.getByTestId("v5-s5-xk-compass-deg").fill("0");
    await page.getByTestId("v5-s5-zeri-end-date").fill("2026-05-07");

    await expect(page.getByTestId("v5-s5-xk-validation-error")).toHaveCount(0);
    await expect(page.getByTestId("v5-s5-zeri-validation-error")).toHaveCount(0);

    await page.getByRole("button", { name: "离线生成证据包" }).click();

    // 6. Verify real report evidence & generated prompt (exact 8运坐午向子, exact 入宅 7 days, zero 九运/坐子向午/签约/无关生辰)
    const xkCard = page.getByTestId("v5-s5-evidence-card-xuankong-feixing");
    const zrCard = page.getByTestId("v5-s5-evidence-card-zeri-huangli");
    await expect(xkCard).toContainText("8运 · 坐午向子");
    await expect(xkCard).not.toContainText("坐子向午");
    await expect(xkCard).not.toContainText("9运");
    await expect(zrCard).toContainText("入宅");
    await expect(zrCard).toContainText("2026-05-01 至 2026-05-07（共扫描 7 天）");
    await expect(zrCard).not.toContainText("签约");

    await page.getByRole("tab", { name: "提示词" }).click();
    await expect(page.getByTestId("v5-s4-nine-step-bar")).toHaveAttribute("data-all-passed", "true");
    const promptVal = await page.getByLabel("提示词预览与编辑").inputValue();
    expect(promptVal).toContain("8运 · 坐午向子");
    expect(promptVal).toContain("传统择日（入宅 · 2026-05-01 至 2026-05-07（共扫描 7 天））");
    expect(promptVal).not.toContain("坐子向午");
    expect(promptVal).not.toContain("领域深度解析");
    expect(promptVal).not.toContain("距今前后 5 年");
  });

  test("V5-S5.1-E2E-02: Real two-person Archive add/switch, same-person block, separate birth time/lat/lon/timezone passing, unrelated chapter non-leakage, input-change draft invalidation vs same-question AI retry lock, and reload recovery (390px)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    // 1. Real Archive flow: add 2nd profile ("伴侣东京乙", 1994-11-08 06:45, Tokyo 35.6762, 139.6503, Asia/Tokyo)
    await page.getByTestId("v5-nav-archive").click();
    await page.getByTestId("v5-archive-tab-profiles").click();
    await page.getByTestId("v5-archive-manage-profiles").click();

    await page.getByTestId("v5-profile-name-input").fill("伴侣东京乙");
    await page.getByTestId("v5-profile-gender-select").selectOption("female");
    await page.getByTestId("v5-birth-year-select").selectOption("1994");
    await page.getByTestId("v5-birth-month-select").selectOption("11");
    await page.getByTestId("v5-birth-day-select").selectOption("8");
    await page.getByTestId("v5-birth-hour-select").selectOption("6");
    await page.getByTestId("v5-birth-minute-select").selectOption("45");
    await page.getByTestId("v5-birth-city-search").fill("东京");
    await page.getByTestId("v5-city-opt-东京").click();

    await expect(page.getByTestId("v5-birth-tz-select")).toHaveValue("Asia/Tokyo");
    await page.getByTestId("v5-profile-add-btn").click();

    // Switch active profile back to original Beijing profile inside the modal, then close modal
    await page.getByTestId("v5-profile-row-default-self").click();
    await page.getByRole("button", { name: "关闭设置弹窗" }).click();

    // 2. Enter manual Cross-System Workbench from Explore
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-cross-btn").click();
    await expect(page.getByTestId("v5-cross-system-screen")).toBeVisible();

    // Select vedic-synastry + liuyao-divination first, then deselect unused defaults so exactly [bazi, vedic-synastry, liuyao-divination] remain
    await page.getByTestId("v5-s5-sys-chip-ziwei").click();
    await page.getByTestId("v5-s5-sys-chip-qizheng-siyu").click();
    await page.getByTestId("v5-s5-sys-chip-western-astro").click();
    await page.getByTestId("v5-s5-sys-chip-vedic-synastry").click();
    await page.getByTestId("v5-s5-sys-chip-liuyao-divination").click();
    await page.getByTestId("v5-s5-sys-chip-vedic-core").click();

    await expect(page.getByTestId("v5-s5-profile-a-box")).toBeVisible();
    await expect(page.getByTestId("v5-s5-partner-profile-box")).toBeVisible();

    // 3. Same-person block: choose Profile A as Partner B -> MUST block with clear warning!
    const profileAId = await page.getByTestId("v5-s5-profile-a-select").inputValue();
    await page.getByTestId("v5-s5-partner-profile-select").selectOption(profileAId);
    await expect(page.getByTestId("v5-s5-same-person-error")).toBeVisible();
    await page.getByRole("button", { name: "离线生成证据包" }).click();
    await expect(page.getByTestId("v5-s5-error-banner")).toContainText("同一档案");

    // 4. Switch Partner B to "伴侣东京乙"
    const partnerOptionVal = await page
      .getByTestId("v5-s5-partner-profile-select")
      .locator("option", { hasText: "伴侣东京乙" })
      .getAttribute("value");
    expect(partnerOptionVal).toBeTruthy();
    await page.getByTestId("v5-s5-partner-profile-select").selectOption(partnerOptionVal!);
    await expect(page.getByTestId("v5-s5-same-person-error")).toHaveCount(0);

    // 5. Configure mock local LLM to test:
    //    (a) fail 500 -> locked draft reportId1
    //    (b) change question -> locked draft MUST invalidate immediately (cannot reuse old cast!)
    //    (c) fail 500 on new question -> locks new reportId2 (!== reportId1)
    //    (d) retry SAME question -> succeeds with EXACT reportId2 (同问题AI重试不换盘!)
    await page.evaluate(() => {
      const raw = window.localStorage.getItem("shushu_v5_settings");
      const cur = raw ? JSON.parse(raw) : {};
      window.localStorage.setItem(
        "shushu_v5_settings",
        JSON.stringify({
          ...cur,
          llmProvider: "openai_compat",
          llmBaseUrl: "http://127.0.0.1:4190/mock-s51-pair-llm/v1",
          llmApiKey: "sk-s51-mock",
          llmModel: "mock-s51-model",
        })
      );
    });

    let llmCalls = 0;
    const sentPrompts: string[] = [];
    await page.route("**/mock-s51-pair-llm/v1/chat/completions", async (route) => {
      llmCalls += 1;
      const body = JSON.parse(route.request().postData() || "{}");
      const userMsg = (body.messages || []).find((m: any) => m.role === "user")?.content || "";
      sentPrompts.push(userMsg);
      if (llmCalls <= 2) {
        await route.fulfill({ status: 500, body: `Mock S5.1 transient fail #${llmCalls}` });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          choices: [{ message: { content: "## 模拟双人合参解读\n\n已严格分章独立推演并隔离双方资料。" } }],
        }),
      });
    });

    const q1 = "双人合盘初版问题：我们近期沟通如何？";
    const q2 = "双人合盘改写问题：我们长期磨合差异与下周沟通重点是什么？";
    await page.getByTestId("v5-s5-question-input").fill(q1);

    // Attempt 1 (fails 500) -> locks draft #1
    await page.getByRole("button", { name: "AI 深度合参解读" }).click();
    await expect(page.getByTestId("v5-s5-locked-banner")).toBeVisible();
    const lockedBanner1 = await page.getByTestId("v5-s5-locked-banner").innerText();
    const idMatch1 = lockedBanner1.match(/cross_\d+/);
    expect(idMatch1).not.toBeNull();
    const lockedId1 = idMatch1![0];

    // Mutate question -> locked draft MUST invalidate immediately!
    await page.getByTestId("v5-s5-question-input").fill(q2);
    await expect(page.getByTestId("v5-s5-locked-banner")).toHaveCount(0);

    // Attempt 2 on q2 (fails 500) -> creates fresh draft #2 with NEW reportId !== lockedId1
    await page.getByRole("button", { name: "AI 深度合参解读" }).click();
    await expect(page.getByTestId("v5-s5-locked-banner")).toBeVisible();
    const lockedBanner2 = await page.getByTestId("v5-s5-locked-banner").innerText();
    const idMatch2 = lockedBanner2.match(/cross_\d+/);
    expect(idMatch2).not.toBeNull();
    const lockedId2 = idMatch2![0];
    expect(lockedId2).not.toBe(lockedId1);

    // Attempt 3 retry on SAME q2 -> succeeds & preserves EXACT lockedId2 and exact locked prompt!
    await page.getByRole("button", { name: "AI 深度合参解读" }).click();
    await expect(page.getByTestId("v5-s4-ai-status-badge")).toContainText("已由内置 AI 解读");
    expect(llmCalls).toBe(3);
    expect(sentPrompts[2]).toBe(sentPrompts[1]);

    // Confirm saved report ID equals lockedId2
    const savedId = await page.evaluate(() => {
      const list = JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]");
      return list[0]?.id || "";
    });
    expect(savedId).toBe(lockedId2);

    // 6. Inspect Report Tab 0 (命盘) evidence cards: separate A & B params in vedic-synastry, ZERO Partner B in liuyao & bazi!
    await page.getByRole("tab", { name: "命盘" }).click();
    const synCard = page.getByTestId("v5-s5-evidence-card-vedic-synastry");
    const lyCard = page.getByTestId("v5-s5-evidence-card-liuyao-divination");
    const bzCard = page.getByTestId("v5-s5-evidence-card-bazi");

    await expect(synCard).toContainText("Asia/Shanghai");
    await expect(synCard).toContainText("116.41°");
    await expect(synCard).toContainText("伴侣东京乙");
    await expect(synCard).toContainText("1994-11-08 06:45");
    await expect(synCard).toContainText("139.65°");
    await expect(synCard).toContainText("Asia/Tokyo");

    const lyText = await lyCard.innerText();
    const bzText = await bzCard.innerText();
    for (const leaked of ["伴侣东京乙", "1994-11-08", "06:45", "Asia/Tokyo", "139.65"]) {
      expect(lyText).not.toContain(leaked);
      expect(bzText).not.toContain(leaked);
    }

    // Check Tab 1 (提示词) passes 9/9 and contains real prompt evidence
    await page.getByRole("tab", { name: "提示词" }).click();
    await expect(page.getByTestId("v5-s4-nine-step-bar")).toHaveAttribute("data-all-passed", "true");
    const promptVal = await page.getByLabel("提示词预览与编辑").inputValue();
    expect(promptVal).toContain("伴侣东京乙");
    expect(promptVal).toContain("Asia/Tokyo");
    expect(promptVal).toContain("Asia/Shanghai");
    expect(promptVal).toContain("严禁跨体系补数据");

    // 7. Reload page & restore from Archive -> verify report ID, AI reading, and exact evidence cards persist intact!
    await page.reload();
    await page.getByTestId("v5-nav-archive").click();
    await page.getByTestId(`v5-history-item-${lockedId2}`).locator("button").first().click();
    await expect(page.getByTestId("v5-s4-ai-status-badge")).toContainText("已由内置 AI 解读");
    await page.getByRole("tab", { name: "命盘" }).click();
    await expect(page.getByTestId("v5-s5-evidence-card-vedic-synastry")).toContainText("Asia/Tokyo");
    const recoveredLyText = await page.getByTestId("v5-s5-evidence-card-liuyao-divination").innerText();
    expect(recoveredLyText).toBe(lyText);
  });
});
