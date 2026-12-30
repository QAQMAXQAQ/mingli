import { expect, test } from "@playwright/test";

test.describe("V5 S5 Smart Cross-System Mobile Browser E2E", () => {
  test("V5-S5-E2E-01: Job-change split chapters, cancel/replace, offline cast & copy, Preview===Copy===Mock Send parity, retry locks same hexagram/ID, and Archive reload recovery (390px)", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    // 1. Flagship job-change opening -> clarify -> confirm -> S3/S5 recommendation
    const jobQ = "最近想换工作，既想了解未来几年的长期职业方向，又关心下周面试能不能拿到好结果";
    await page.getByTestId("v5-question-input").fill(jobQ);
    await page.getByTestId("v5-start-clarify").click();
    await expect(page.getByTestId("v5-s2-round-1")).toBeVisible();
    await page.getByTestId("v5-s2-skip-all").click();
    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    await page.getByTestId("v5-s2-confirm-go-recommend").click();

    // 2. Verify optional S5 smart combo section with explicit roles, inputs, time scales, zero overflow
    const combo = page.getByTestId("v5-s5-combo-section");
    await expect(combo).toBeVisible();
    await expect(combo).toHaveAttribute("data-scenario-type", "job_change_dual_horizon");
    await expect(page.getByTestId("v5-s5-slot-slot_career_long")).toHaveAttribute("data-skill-id", "bazi");
    await expect(page.getByTestId("v5-s5-slot-slot_career_long")).toContainText("长期职业方向与阶段节奏");
    await expect(page.getByTestId("v5-s5-slot-slot_career_long")).toContainText("所需输入");
    await expect(page.getByTestId("v5-s5-slot-slot_career_long")).toContainText("时间尺度");
    await expect(page.getByTestId("v5-s5-slot-slot_career_immediate")).toHaveAttribute(
      "data-skill-id",
      "liuyao-divination"
    );
    await expect(page.getByTestId("v5-s5-slot-slot_career_immediate")).toContainText("眼前面试与近期变动事件");

    const overflow390 = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow390).toBeLessThanOrEqual(1);

    // 3. Cancel entire optional combo -> not forced; restore cleanly
    await page.getByTestId("v5-s5-cancel-combo-btn").click();
    await expect(page.getByTestId("v5-s5-combo-dismissed-notice")).toBeVisible();
    await page.getByTestId("v5-s5-restore-combo-btn").click();
    await expect(page.getByTestId("v5-s5-slot-slot_career_long")).toBeVisible();

    // 4. Cancel 1 slot -> falls back cleanly to single skill option (no forced 2nd system), then restore
    await page.getByTestId("v5-s5-remove-slot-slot_career_long").click();
    await expect(page.getByTestId("v5-s5-single-fallback-banner")).toBeVisible();
    await expect(page.getByTestId("v5-s5-launch-remaining-single")).toContainText("六爻");
    await page.getByTestId("v5-s5-reset-combo-btn").click();
    await expect(page.getByTestId("v5-s5-slot-slot_career_long")).toHaveAttribute("data-skill-id", "bazi");

    // 5. Replace slot 1 (bazi -> ziwei -> bazi) and slot 2 (liuyao -> meihua -> liuyao)
    await page.getByTestId("v5-s5-replace-slot_career_long-ziwei").click();
    await expect(page.getByTestId("v5-s5-slot-slot_career_long")).toHaveAttribute("data-skill-id", "ziwei");
    await page.getByTestId("v5-s5-replace-slot_career_long-bazi").click();
    await expect(page.getByTestId("v5-s5-slot-slot_career_long")).toHaveAttribute("data-skill-id", "bazi");

    await page.getByTestId("v5-s5-replace-slot_career_immediate-meihua-yishu").click();
    await expect(page.getByTestId("v5-s5-slot-slot_career_immediate")).toHaveAttribute("data-skill-id", "meihua-yishu");
    await page.getByTestId("v5-s5-replace-slot_career_immediate-liuyao-divination").click();
    await expect(page.getByTestId("v5-s5-slot-slot_career_immediate")).toHaveAttribute(
      "data-skill-id",
      "liuyao-divination"
    );

    // 6. Toggle optional consensus mode and enter smart cross-system workbench
    await page.getByTestId("v5-s5-mode-independent_only").click();
    await page.getByTestId("v5-s5-mode-independent_then_compare").click();
    await page.getByTestId("v5-s5-enter-combo-btn").click();
    await expect(page.getByTestId("v5-s5-workbench-plan")).toBeVisible();

    // Pre-warm offline classics/books assets while online so offline casting has full local classics
    await page.evaluate(async () => {
      await Promise.all([
        fetch("./classics/classics_db.json"),
        fetch("./skills/knowledge_index.json"),
        fetch("./books/catalog.json"),
        fetch("./books/ditiansui.json"),
        fetch("./books/qiongtongbaojian.json"),
        fetch("./books/sanmingtonghui.json"),
        fetch("./books/zengshanbuyi.json"),
        fetch("./books/zhouyi.json"),
      ]);
    });

    // 7. True offline cast -> split-chapter evidence cards + isolated classics + copy
    await context.setOffline(true);
    try {
      await page.getByRole("button", { name: "离线生成证据包" }).click();

      await expect(page.getByTestId("v5-s5-report-roles")).toBeVisible();
      await expect(page.getByTestId("v5-s5-evidence-card-bazi")).toBeVisible();
      await expect(page.getByTestId("v5-s5-evidence-card-liuyao-divination")).toBeVisible();
      const lockedLiuyaoText = await page.getByTestId("v5-s5-evidence-card-liuyao-divination").innerText();
      expect(lockedLiuyaoText).toMatch(/本卦变卦：\p{Script=Han}+ → \p{Script=Han}+|本卦卦象：\p{Script=Han}+（静卦，无动爻与变卦）/u);

      // Switch to Prompt tab and verify split-chapter prompt, nine-step pass, and mode toggle
      await page.getByRole("tab", { name: "提示词" }).click();
      await expect(page.getByTestId("v5-s4-nine-step-bar")).toHaveAttribute("data-all-passed", "true");
      const promptArea = page.getByLabel("提示词预览与编辑");
      await expect(promptArea).toHaveValue(/长期职业方向与阶段节奏/);
      await expect(promptArea).toHaveValue(/眼前面试与近期变动事件/);
      await expect(promptArea).toHaveValue(/严禁跨体系补数据/);
      await expect(promptArea).toHaveValue(/严禁强行捏造统一结论/);
      await expect(promptArea).toHaveValue(/共同点与分歧/);
      await expect(promptArea).not.toHaveValue(/领域深度解析/);

      // Toggle to independent_only -> consensus/comparison disappears cleanly
      await page.getByRole("button", { name: "完全独立" }).click();
      await expect(promptArea).not.toHaveValue(/横向对照表/);
      await expect(promptArea).not.toHaveValue(/共同点与分歧/);

      // Toggle back to independent_then_compare & edit + copy offline
      await page.getByRole("button", { name: "独立后综合" }).click();
      await expect(promptArea).toHaveValue(/共同点与分歧/);
      const basePrompt = await promptArea.inputValue();
      const editedPrompt = `${basePrompt}\n\n【S5 手机端手改验证】仅核对两个时间尺度分章`;
      await promptArea.fill(editedPrompt);

      await page.getByTestId("v5-s4-fixed-copy-btn").click();
      await expect(page.getByTestId("v5-s4-fixed-copy-btn")).toContainText("已复制");
      const copiedText = await page.evaluate(() => navigator.clipboard.readText());
      expect(copiedText.replace(/\r\n/g, "\n")).toBe(editedPrompt.replace(/\r\n/g, "\n"));

      // Verify offline AI preview blocks network send gracefully
      await page.getByTestId("v5-s4-open-ai-preview-btn").click();
      await expect(page.getByTestId("v5-s4-ai-preview-modal")).toBeVisible();
      await expect(page.getByTestId("v5-s4-confirm-send-ai")).toBeDisabled();
      await page.getByRole("button", { name: "关闭发送前预览" }).click();

      // 8. Re-enable network, mock built-in AI (fail 500 first -> retry preserves exact hexagram/ID -> succeed with exact edited prompt!)
      await context.setOffline(false);
      await page.evaluate(() => {
        const raw = window.localStorage.getItem("shushu_v5_settings");
        const cur = raw ? JSON.parse(raw) : {};
        window.localStorage.setItem(
          "shushu_v5_settings",
          JSON.stringify({
            ...cur,
            llmProvider: "openai_compat",
            llmBaseUrl: "http://127.0.0.1:4190/mock-s5-llm/v1",
            llmApiKey: "sk-s5-e2e-mock",
            llmModel: "mock-s5-model",
          })
        );
      });

      let llmAttempts = 0;
      const capturedPrompts: string[] = [];
      await page.route("**/mock-s5-llm/v1/chat/completions", async (route) => {
        llmAttempts += 1;
        const body = JSON.parse(route.request().postData() || "{}");
        const userMsg = (body.messages || []).find((m: any) => m.role === "user")?.content || "";
        capturedPrompts.push(userMsg);
        if (llmAttempts === 1) {
          await route.fulfill({ status: 500, body: "Mock S5 transient failure" });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            choices: [
              {
                message: {
                  content:
                    "## 分章独立解读\n- **长期职业（八字）**：依四柱大运独立推演。\n- **眼前面试（六爻）**：依当次卦象独立推演。\n- **共识与分歧**：保留时间尺度差异，不强造统一结论。",
                },
              },
            ],
          }),
        });
      });

      const lockedReportId = await page.evaluate(() => {
        const list = JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]");
        return list[0]?.id || "";
      });
      expect(lockedReportId).toBeTruthy();

      // Open preview & send -> attempt 1 fails with 500
      await page.getByTestId("v5-s4-open-ai-preview-btn").click();
      await expect(page.getByTestId("v5-s4-preview-textarea")).toHaveValue(editedPrompt);
      await page.getByTestId("v5-s4-confirm-send-ai").click();
      await page.getByRole("tab", { name: "AI 解读" }).click();
      await expect(page.getByTestId("v5-s4-ai-retry-btn")).toBeVisible();
      expect(llmAttempts).toBe(1);
      expect(capturedPrompts[0]).toBe(editedPrompt);

      // Confirm Liuyao hexagram & report ID did NOT change after AI failure
      await page.getByRole("tab", { name: "命盘" }).click();
      const afterFailLiuyao = await page.getByTestId("v5-s5-evidence-card-liuyao-divination").innerText();
      expect(afterFailLiuyao).toBe(lockedLiuyaoText);

      // Retry -> attempt 2 succeeds with exact edited prompt and same chart & report ID!
      await page.getByRole("tab", { name: "AI 解读" }).click();
      await page.getByTestId("v5-s4-ai-retry-btn").click();
      await expect(page.getByTestId("v5-s4-ai-status-badge")).toContainText("已由内置 AI 解读");
      expect(llmAttempts).toBe(2);
      expect(capturedPrompts[1]).toBe(editedPrompt);
      const afterRetryReportId = await page.evaluate(() => {
        const list = JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]");
        return list[0]?.id || "";
      });
      expect(afterRetryReportId).toBe(lockedReportId);

      // 9. Reload page -> open Archive -> reopen saved smart cross-system report -> all restored intact!
      await page.reload();
      await page.getByTestId("v5-nav-archive").click();
      await page.getByText(/智能合参/).first().click();
      await expect(page.getByTestId("v5-s4-ai-status-badge")).toContainText("已由内置 AI 解读");
      await page.getByRole("tab", { name: "命盘" }).click();
      await expect(page.getByTestId("v5-s5-report-roles")).toBeVisible();
      await expect(page.getByTestId("v5-s5-evidence-card-liuyao-divination")).toBeVisible();
      const recoveredLiuyao = await page.getByTestId("v5-s5-evidence-card-liuyao-divination").innerText();
      expect(recoveredLiuyao).toBe(lockedLiuyaoText);
      await page.getByRole("tab", { name: "提示词" }).click();
      await expect(page.getByLabel("提示词预览与编辑")).toHaveValue(/S5 手机端手改验证/);
    } finally {
      await context.setOffline(false);
    }
  });

  test("V5-S5-E2E-02: Negative exclusion, missing birth time/date fallback, single-exclusive non-forcing, legacy manual cross-system compatibility, and 320px layout", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    // 1. Negative exclusion on job change ("我不想看八字") -> long slot auto-selects ziwei, zero bazi anywhere!
    await page
      .getByTestId("v5-question-input")
      .fill("我不想看八字，最近想换工作，既想看长期职业发展也想看下周面试");
    await page.getByTestId("v5-start-clarify").click();
    await page.getByTestId("v5-s2-skip-all").click();
    await page.getByTestId("v5-s2-confirm-go-recommend").click();

    await expect(page.getByTestId("v5-s5-combo-section")).toBeVisible();
    await expect(page.getByTestId("v5-s5-slot-slot_career_long")).toHaveAttribute("data-skill-id", "ziwei");
    await expect(page.getByTestId("v5-s5-replace-slot_career_long-bazi")).toHaveCount(0);

    const overflow320 = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow320).toBeLessThanOrEqual(1);

    // 2. Toggle missing exact birth time -> switches long slot to numerology (never fabricates noon!)
    const noTimeBtn = page.locator('[data-testid="v5-s3-mat-birth-notime"], [data-testid="v5-s5-mat-birth-notime"]').first();
    await noTimeBtn.click();
    await expect(page.getByTestId("v5-s5-slot-slot_career_long")).toHaveAttribute("data-skill-id", "numerology");
    await expect(page.getByTestId("v5-s5-combo-section")).toContainText("严禁擅自填入正午");

    // 3. Toggle missing birth date -> ZERO birth-based systems in combo!
    const noDateBtn = page.locator('[data-testid="v5-s3-mat-birth-none"], [data-testid="v5-s5-mat-birth-none"]').first();
    await noDateBtn.click();
    const slotSkillIds = await page
      .locator('[data-testid^="v5-s5-slot-"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-skill-id")));
    for (const sid of ["bazi", "ziwei", "western-astro", "vedic-core", "numerology", "mayan-tzolkin", "human-design"]) {
      expect(slotSkillIds).not.toContain(sid);
    }

    // 4. Edit to single exclusive ("只想看紫微斗数") -> MUST NOT force cross-system!
    await page.getByTestId("v5-s3-edit-question-btn").click();
    await page.getByTestId("v5-s2-confirmed-input").fill("不想看八字，只想看紫微斗数了解自己的长期特点");
    await page.getByTestId("v5-s2-confirm-go-recommend").click();
    await expect(page.getByTestId("v5-s5-combo-section")).toHaveCount(0);
    await expect(page.getByTestId("v5-s5-combo-blocked")).toHaveAttribute(
      "data-blocked-reason",
      "exclusive_single_module"
    );
    await expect(page.getByTestId("v5-s5-combo-blocked")).toContainText("不强迫");

    // 5. Manual cross-system entry remains preserved & legacy 3-preset workflow runs cleanly
    await page.getByTestId("v5-s5-manual-cross-btn").click();
    await expect(page.getByTestId("v5-cross-system-screen")).toBeVisible();
    await expect(page.getByRole("button", { name: "重大决策占卜合参" })).toBeVisible();
    await page.getByRole("button", { name: "重大决策占卜合参" }).click();
    await page.getByRole("button", { name: "离线生成证据包" }).click();

    await page.getByRole("tab", { name: "提示词" }).click();
    await expect(page.getByTestId("v5-s4-nine-step-bar")).toHaveAttribute("data-all-passed", "true");
    await expect(page.getByLabel("提示词预览与编辑")).toHaveValue(/逐体系独立分析/);
    await expect(page.getByLabel("提示词预览与编辑")).toHaveValue(/严禁跨体系补数据/);
  });
});
