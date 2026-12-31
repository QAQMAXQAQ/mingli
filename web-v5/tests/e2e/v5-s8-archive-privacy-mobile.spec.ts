import { test, expect } from "@playwright/test";

test.describe("V5-S8: 事件档案、复盘提醒与隐私安全导入导出（移动端往返与反例）", () => {
  test("V5-S8-E2E-01: Full mobile round-trip — favorite, 4-category review + facts, opt-in/revocable due reminder, reload & mode switch without redraw, sanitized export (no API key), cascading delete, and re-import restore", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await page.addInitScript(() => {
      (window as any).__copiedBackups = [];
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            (window as any).__copiedBackups.push(text);
          },
          readText: async () => "SHOULD_NOT_BE_READ",
        },
      });
      // 预置一个个人 API Key，验证导出白名单严格排除且导入绝不覆盖
      if (!localStorage.getItem("shushu_v5_settings")) {
        localStorage.setItem(
          "shushu_v5_settings",
          JSON.stringify({
            theme: "paper",
            language: "zh-CN",
            fontSize: "md",
            llmProvider: "openai_compat",
            llmBaseUrl: "https://my-private-gateway.example/v1",
            llmApiKey: "sk-s8-top-secret-key-001",
            llmModel: "deepseek-chat",
            visionBaseUrl: "https://my-vision-gateway.example/v1",
            visionApiKey: "sk-s8-vision-secret-002",
            visionModel: "qwen-vl-max",
            defaultTone: "balanced",
            preferredAiChannel: "external_copy",
          })
        );
      }
    });

    await page.goto("/");
    await expect(page.getByTestId("v5-guide-home")).toBeVisible();

    // 1) 塔罗离线抽牌，记录原始种子与牌面
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("塔罗");
    await page.getByTestId("v5-open-skill-tarot").click();
    const qInput = page.locator("textarea, input[placeholder*='问'], input[placeholder*='问题']").first();
    if (await qInput.isVisible().catch(() => false)) {
      await qInput.fill("下周面试后能否顺利拿到理想 offer？");
    }
    await page.getByRole("button", { name: "离线抽牌出图" }).click();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible({ timeout: 15000 });

    const originalTarot = await page.evaluate(() => {
      const h = JSON.parse(localStorage.getItem("shushu_v5_history") || "[]");
      return { id: h[0]?.id as string, seed: h[0]?.contextJson?.seed, cards: h[0]?.contextJson?.cards };
    });
    expect(originalTarot.id).toBeTruthy();

    // 2) 在报告页收藏本报告 + 记录「部分符合」与事实笔记 + 主动开启今日到期本地提醒
    await page.getByTestId("v5-s8-report-fav-btn").click();
    await expect(page.getByTestId("v5-s8-report-fav-btn")).toHaveAttribute("aria-pressed", "true");

    await page.getByTestId("v5-s8-report-review-btn").click();
    await expect(page.getByTestId("v5-s8-review-sheet")).toBeVisible();
    await expect(page.getByTestId("v5-s8-no-accuracy-notice")).toContainText("预测准确率");

    await page.getByTestId("v5-s8-status-partially_matched").click();
    await page
      .getByTestId("v5-s8-facts-input")
      .fill("实际收到复试邀请，技术面重点考察了系统架构设计。");
    await page.getByTestId("v5-s8-save-review-btn").click();
    await expect(page.getByTestId("v5-s8-review-saved-msg")).toBeVisible();

    await page.getByRole("button", { name: "今天到期" }).click();
    await page.getByTestId("v5-s8-reminder-note").fill("确认最终面试反馈");
    await page.getByTestId("v5-s8-save-reminder-btn").click();
    await expect(page.getByTestId("v5-s8-reminder-saved-msg")).toBeVisible();
    await page.getByRole("button", { name: "关闭事件复盘弹窗" }).click();

    // 3) 切换模式（智能 -> 专业 -> 智能）与刷新页面，验证不重抽且事件档案、收藏、复盘、到期提醒全部保留
    await page.getByTestId("report-mode-toggle").click();
    await page.getByTestId("report-mode-toggle").click();
    await page.reload();

    // 刷新后首页应出现已到期的本地复盘提醒轻提示
    await expect(page.getByTestId("v5-s8-home-due-reminders")).toBeVisible();
    await expect(page.getByTestId("v5-s8-home-due-reminders")).toContainText("确认最终面试反馈");

    // 进入档案时间线验证复盘标签、事实笔记、提醒标签与收藏页
    await page.getByTestId("v5-nav-archive").click();
    await expect(page.getByTestId("v5-s8-archive-due-banner")).toBeVisible();
    await expect(page.getByTestId(`v5-s8-review-badge-${originalTarot.id}`)).toContainText("部分符合");
    await expect(page.getByTestId(`v5-history-item-${originalTarot.id}`)).toContainText(
      "系统架构设计"
    );

    // 验证收藏 Tab 同时展示收藏报告
    await page.getByTestId("v5-archive-tab-favorites").click();
    await expect(page.getByTestId(`v5-s8-fav-report-card-${originalTarot.id}`)).toBeVisible();
    await page.getByTestId("v5-archive-tab-history").click();

    // 4) 撤回本地提醒，到期提示立即消失
    await page.getByTestId(`v5-s8-due-revoke-btn-${originalTarot.id}`).click();
    await expect(page.getByTestId("v5-s8-archive-due-banner")).toHaveCount(0);

    // 5) 打开「隐私与数据管理」，复制脱敏备份并核验白名单严格排除 API Key 与网关地址
    await page.getByTestId("v5-s8-open-data-backup-btn").click();
    await expect(page.getByTestId("v5-s8-export-privacy-notice")).toBeVisible();
    await page.getByTestId("v5-s8-export-copy-btn").click();

    const exportedJson = await page.evaluate(() => {
      const list = (window as any).__copiedBackups as string[];
      return list[list.length - 1] || "";
    });
    expect(exportedJson).toContain("shushu-pocket-v5-archive-backup");
    expect(exportedJson).toContain(originalTarot.id);
    expect(exportedJson).toContain("系统架构设计");
    expect(exportedJson).not.toContain("sk-s8-top-secret-key-001");
    expect(exportedJson).not.toContain("sk-s8-vision-secret-002");
    expect(exportedJson).not.toContain("my-private-gateway.example");
    expect(exportedJson).not.toContain("my-vision-gateway.example");
    await page.getByRole("button", { name: "关闭设置弹窗" }).click();

    // 6) 删除该报告，验证关联收藏与复盘记录同步清理
    await page.getByRole("button", { name: /删除历史记录/ }).first().click();
    await page.getByTestId(`v5-s8-confirm-delete-${originalTarot.id}`).click();
    await expect(page.getByTestId("v5-archive-history-empty")).toBeVisible();

    const afterDeleteState = await page.evaluate(() => ({
      favs: JSON.parse(localStorage.getItem("shushu_v5_favorite_reports") || "[]"),
      reviews: JSON.parse(localStorage.getItem("shushu_v5_report_reviews") || "[]"),
      reminders: JSON.parse(localStorage.getItem("shushu_v5_review_reminders") || "[]"),
    }));
    expect(afterDeleteState.favs).toEqual([]);
    expect(afterDeleteState.reviews).toEqual([]);
    expect(afterDeleteState.reminders).toEqual([]);

    // 7) 重新导入刚才导出的脱敏 JSON，验证报告/收藏/复盘无损恢复、本机 API Key 完好、打开报告不重抽塔罗
    await page.getByTestId("v5-s8-open-data-backup-btn").click();
    await page.getByTestId("v5-s8-toggle-paste-import").click();
    await page.getByTestId("v5-s8-import-paste-input").fill(exportedJson);
    await page.getByTestId("v5-s8-import-preview-btn").click();
    await expect(page.getByTestId("v5-s8-import-preview")).toBeVisible();
    await page.getByTestId("v5-s8-import-confirm-btn").click();
    await expect(page.getByTestId("v5-s8-import-success")).toBeVisible();
    await page.getByRole("button", { name: "关闭设置弹窗" }).click();

    await expect(page.getByTestId(`v5-history-item-${originalTarot.id}`)).toBeVisible();
    await expect(page.getByTestId(`v5-s8-review-badge-${originalTarot.id}`)).toContainText("部分符合");

    // 验证本机 API Key 未被导入覆盖
    const afterImportKey = await page.evaluate(
      () => JSON.parse(localStorage.getItem("shushu_v5_settings") || "{}").llmApiKey
    );
    expect(afterImportKey).toBe("sk-s8-top-secret-key-001");

    // 点击恢复后的塔罗报告，牌面与种子与导出前完全一致（绝不重抽）
    await page
      .getByTestId(`v5-history-item-${originalTarot.id}`)
      .locator("button")
      .first()
      .click();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible({ timeout: 15000 });
    const restoredTarot = await page.evaluate(() => {
      const h = JSON.parse(localStorage.getItem("shushu_v5_history") || "[]");
      return { id: h[0]?.id, seed: h[0]?.contextJson?.seed, cards: h[0]?.contextJson?.cards };
    });
    expect(restoredTarot).toEqual(originalTarot);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(2);
  });

  test("V5-S8-E2E-02: Corrupted, prototype-pollution, and incompatible-version import payloads are rejected cleanly in UI without harming local data", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByTestId("v5-nav-me").click();
    await page.getByTestId("v5-me-group-data").click();
    await expect(page.getByTestId("v5-s8-data-panel")).toBeVisible();

    const beforeProfiles = await page.evaluate(() => localStorage.getItem("shushu_v5_profiles"));

    await page.getByTestId("v5-s8-toggle-paste-import").click();
    const pasteInput = page.getByTestId("v5-s8-import-paste-input");
    const previewBtn = page.getByTestId("v5-s8-import-preview-btn");

    // 1) 损坏截断 JSON
    await pasteInput.fill("{bad json");
    await previewBtn.click();
    await expect(page.getByTestId("v5-s8-import-error")).toContainText("JSON");
    await expect(page.getByTestId("v5-s8-import-preview")).toHaveCount(0);

    // 2) 原型污染载荷
    await pasteInput.fill('{"version":"v5","__proto__":{"polluted":true}}');
    await previewBtn.click();
    await expect(page.getByTestId("v5-s8-import-error")).toContainText("原型污染");

    // 3) 不兼容未来版本
    await pasteInput.fill(
      '{"schema":"shushu-pocket-v5-archive-backup","schemaVersion":99,"version":"v5"}'
    );
    await previewBtn.click();
    await expect(page.getByTestId("v5-s8-import-error")).toContainText("schemaVersion=99");

    const afterProfiles = await page.evaluate(() => localStorage.getItem("shushu_v5_profiles"));
    expect(afterProfiles).toBe(beforeProfiles);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(2);
  });

  test("V5-S8-E2E-03: S8.1 data safety — invalid calendar date rejected, nested secrets stripped, persistent write refusal shows WAL recovery banner & restores exact pre-import data, and UI stays consistent on mutation failure", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      if (!localStorage.getItem("shushu_v5_settings")) {
        localStorage.setItem(
          "shushu_v5_settings",
          JSON.stringify({
            theme: "paper",
            language: "zh-CN",
            fontSize: "md",
            llmProvider: "openai_compat",
            llmBaseUrl: "https://api.deepseek.com/v1",
            llmApiKey: "sk-s81-keep-me",
            llmModel: "deepseek-chat",
            visionBaseUrl: "",
            visionApiKey: "",
            visionModel: "",
            defaultTone: "balanced",
            preferredAiChannel: "external_copy",
          })
        );
      }
      if (!localStorage.getItem("shushu_v5_history")) {
        localStorage.setItem(
          "shushu_v5_history",
          JSON.stringify([
            {
              id: "rep_s81_orig",
              createdAt: "2026-12-30T08:00:00.000Z",
              skillId: "tarot",
              skillName: "塔罗牌",
              tone: "balanced",
              question: "导入前原始问题",
              contextJson: { seed: 777, cards: [{ position: "现状", name_zh: "星星", reversed: false }] },
              readingMarkdown: "",
              aiInterpreted: false,
              imagesBase64: [],
              history: [],
            },
          ])
        );
        localStorage.setItem("shushu_v5_favorite_reports", JSON.stringify(["rep_s81_orig"]));
      }
    });

    await page.goto("/");
    await page.getByTestId("v5-nav-archive").click();
    await expect(page.getByTestId("v5-history-item-rep_s81_orig")).toBeVisible();

    // 1) 模拟删除报告写入失败：界面不得把报告删掉，且弹出错误提示与存储一致
    await page.evaluate(() => {
      (window as any).__origSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function () {
        throw new DOMException("Refused", "QuotaExceededError");
      };
    });
    await page.getByRole("button", { name: /删除历史记录/ }).first().click();
    await page.getByTestId("v5-s8-confirm-delete-rep_s81_orig").click();
    await expect(page.getByTestId("v5-history-item-rep_s81_orig")).toBeVisible();
    await page.evaluate(() => {
      Storage.prototype.setItem = (window as any).__origSetItem;
    });

    // 2) 进入数据管理，验证 2026-02-31 非法日期被拒绝
    await page.getByTestId("v5-s8-open-data-backup-btn").click();
    await page.getByTestId("v5-s8-toggle-paste-import").click();
    const pasteInput = page.getByTestId("v5-s8-import-paste-input");
    const previewBtn = page.getByTestId("v5-s8-import-preview-btn");

    const badDateJson = JSON.stringify({
      schema: "shushu-pocket-v5-archive-backup",
      schemaVersion: 1,
      version: "v5",
      profiles: [
        {
          id: "p_bad",
          name: "测试",
          gender: "male",
          solar_date: "2026-02-31",
          time_str: "12:00",
          city: "北京",
          latitude: 39.9,
          longitude: 116.4,
          timezone: "Asia/Shanghai",
        },
      ],
    });
    await pasteInput.fill(badDateJson);
    await previewBtn.click();
    await expect(page.getByTestId("v5-s8-import-error")).toContainText("非法生辰日期");

    // 3) 模拟第 5 次起持续拒绝写入：导入失败严禁假报已回滚，显示事务恢复横幅，恢复可写后点击恢复还原原始报告
    const validIncoming = JSON.stringify({
      schema: "shushu-pocket-v5-archive-backup",
      schemaVersion: 1,
      version: "v5",
      settings: { theme: "obsidian" },
      history: [
        {
          id: "rep_s81_new",
          createdAt: "2026-12-31T08:00:00.000Z",
          skillId: "tarot",
          skillName: "塔罗牌",
          tone: "balanced",
          question: "新导入问题",
          contextJson: { seed: 888 },
          readingMarkdown: "",
          aiInterpreted: false,
          imagesBase64: [],
          history: [],
        },
      ],
    });
    await pasteInput.fill(validIncoming);
    await previewBtn.click();
    await expect(page.getByTestId("v5-s8-import-preview")).toBeVisible();
    await page.locator('input[name="v5-s8-import-strategy"][value="replace_all"]').check();

    await page.evaluate(() => {
      const orig = Storage.prototype.setItem;
      (window as any).__origSetItem2 = orig;
      let count = 0;
      Storage.prototype.setItem = function (k: string, v: string) {
        count += 1;
        if (count >= 5) {
          throw new DOMException("Persistent quota exceeded", "QuotaExceededError");
        }
        return orig.call(this, k, v);
      };
    });

    await page.getByTestId("v5-s8-import-confirm-btn").click();
    await expect(page.getByTestId("v5-s8-import-error")).toContainText("回滚受阻");
    await expect(page.getByTestId("v5-s8-pending-journal-banner")).toBeVisible();

    // 恢复存储可写并点击「从事务日志恢复导入前状态」
    await page.evaluate(() => {
      Storage.prototype.setItem = (window as any).__origSetItem2;
    });
    await page.getByTestId("v5-s8-recover-journal-btn").click();
    await expect(page.getByTestId("v5-s8-import-success")).toContainText("已从本地事务恢复日志完整还原");
    await expect(page.getByTestId("v5-s8-pending-journal-banner")).toHaveCount(0);

    const restoredIds = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("shushu_v5_history") || "[]").map((x: any) => x.id)
    );
    expect(restoredIds).toEqual(["rep_s81_orig"]);
  });

  test("V5-S82-E2E-04: S8.2 hardening — 6th-setItem failure blocks 2nd import without overwriting journal, committed-journal cleanup failure never rolls back on reload, and CE4 contextJson secrets/photos are stripped round-trip", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      if (!localStorage.getItem("shushu_v5_settings")) {
        localStorage.setItem(
          "shushu_v5_settings",
          JSON.stringify({
            theme: "paper",
            language: "zh-CN",
            fontSize: "md",
            llmProvider: "openai_compat",
            llmBaseUrl: "https://api.deepseek.com/v1",
            llmApiKey: "sk-s82-keep-me",
            llmModel: "deepseek-chat",
            visionBaseUrl: "",
            visionApiKey: "",
            visionModel: "",
            defaultTone: "balanced",
            preferredAiChannel: "external_copy",
          })
        );
      }
      if (!localStorage.getItem("shushu_v5_history")) {
        localStorage.setItem(
          "shushu_v5_history",
          JSON.stringify([
            {
              id: "rep_s82_orig",
              createdAt: "2026-12-30T08:00:00.000Z",
              skillId: "tarot",
              skillName: "塔罗牌",
              tone: "balanced",
              question: "S8.2原始报告",
              contextJson: { seed: 901, summary_zh: "原始摘要" },
              readingMarkdown: "",
              aiInterpreted: false,
              imagesBase64: [],
              history: [],
            },
          ])
        );
      }
    });

    await page.goto("/");
    await page.getByTestId("v5-nav-me").click();
    await page.getByTestId("v5-me-group-data").click();
    await expect(page.getByTestId("v5-s8-data-panel")).toBeVisible();
    await page.getByTestId("v5-s8-toggle-paste-import").click();

    const makePayload = (id: string, q: string) =>
      JSON.stringify({
        schema: "shushu-pocket-v5-archive-backup",
        schemaVersion: 1,
        version: "v5",
        settings: { theme: "obsidian" },
        history: [
          {
            id,
            createdAt: "2026-12-31T09:00:00.000Z",
            skillId: "tarot",
            skillName: "塔罗牌",
            tone: "balanced",
            question: q,
            contextJson: {
              seed: 902,
              summary_zh: "合法盘面摘要",
              key_points: ["星星正位"],
              openaiApiKey: "sk-ce4-e2e-openai-leak",
              clientSecret: "sec-ce4-e2e-client-leak",
              idToken: "tok-ce4-e2e-id-leak",
              facePhotoBase64: "FACE_CE4_E2E_BASE64_LEAK",
            },
            readingMarkdown: "",
            aiInterpreted: false,
            imagesBase64: [],
            history: [],
          },
        ],
      });

    // 1) 从第 6 次 setItem 起持续失败 -> 未恢复前二次导入必须被拒绝且不覆盖唯一日志
    await page.getByTestId("v5-s8-import-paste-input").fill(makePayload("rep_s82_fail1", "第一次失败导入"));
    await page.getByTestId("v5-s8-import-preview-btn").click();
    await page.locator('input[name="v5-s8-import-strategy"][value="replace_all"]').check();

    await page.evaluate(() => {
      const orig = Storage.prototype.setItem;
      (window as any).__s82OrigSetItem = orig;
      let count = 0;
      Storage.prototype.setItem = function (k: string, v: string) {
        count += 1;
        if (count >= 6) {
          throw new DOMException("Persistent fail from 6th", "QuotaExceededError");
        }
        return orig.call(this, k, v);
      };
    });
    await page.getByTestId("v5-s8-import-confirm-btn").click();
    await expect(page.getByTestId("v5-s8-import-error")).toContainText("回滚受阻");
    await expect(page.getByTestId("v5-s8-pending-journal-banner")).toBeVisible();

    const journalBeforeSecondImport = await page.evaluate(() =>
      localStorage.getItem("shushu_v5_archive_tx_journal")
    );
    expect(journalBeforeSecondImport).toBeTruthy();

    // 恢复写权限但不点击恢复，直接尝试二次导入 -> 必须被事务屏障拦截且日志不被覆盖
    await page.evaluate(() => {
      Storage.prototype.setItem = (window as any).__s82OrigSetItem;
    });
    await page.getByTestId("v5-s8-import-paste-input").fill(makePayload("rep_s82_second", "未恢复二次导入"));
    await page.getByTestId("v5-s8-import-preview-btn").click();
    await page.getByTestId("v5-s8-import-confirm-btn").click();
    await expect(page.getByTestId("v5-s8-import-error")).toContainText("拒绝二次导入");

    const journalAfterSecondImport = await page.evaluate(() =>
      localStorage.getItem("shushu_v5_archive_tx_journal")
    );
    expect(journalAfterSecondImport).toBe(journalBeforeSecondImport);

    // 点击恢复 -> 完整还原原始报告 rep_s82_orig
    await page.getByTestId("v5-s8-recover-journal-btn").click();
    await expect(page.getByTestId("v5-s8-import-success")).toContainText("完整还原");
    await expect(page.getByTestId("v5-s8-pending-journal-banner")).toHaveCount(0);

    // 2) 模拟成功提交后 removeItem 清理日志失败 -> 重启后绝不回退新报告，且 CE4 敏感字段被彻底过滤
    await page.getByTestId("v5-s8-import-paste-input").fill(makePayload("rep_s82_committed", "已提交新报告"));
    await page.getByTestId("v5-s8-import-preview-btn").click();
    await page.locator('input[name="v5-s8-import-strategy"][value="replace_all"]').check();

    await page.evaluate(() => {
      const origRm = Storage.prototype.removeItem;
      (window as any).__s82OrigRemoveItem = origRm;
      Storage.prototype.removeItem = function (k: string) {
        if (k === "shushu_v5_archive_tx_journal") {
          throw new DOMException("Cleanup removeItem refused", "SecurityError");
        }
        return origRm.call(this, k);
      };
    });
    await page.getByTestId("v5-s8-import-confirm-btn").click();
    await expect(page.getByTestId("v5-s8-import-success")).toContainText("已完成本地导入");
    await expect(page.getByTestId("v5-s8-pending-journal-banner")).toContainText("残留已提交日志");

    // 刷新页面（重启后 removeItem 恢复正常）：启动清理仅删除 committed 日志，新报告完好保留不回退！
    await page.reload();
    const afterReload = await page.evaluate(() => ({
      history: JSON.parse(localStorage.getItem("shushu_v5_history") || "[]"),
      journal: localStorage.getItem("shushu_v5_archive_tx_journal"),
      rawHistory: localStorage.getItem("shushu_v5_history") || "",
    }));
    expect(afterReload.history.map((h: any) => h.id)).toEqual(["rep_s82_committed"]);
    expect(afterReload.journal).toBeNull();
    expect(afterReload.rawHistory).toContain("合法盘面摘要");
    expect(afterReload.rawHistory).toContain("星星正位");
    expect(afterReload.rawHistory).not.toContain("sk-ce4-e2e-openai-leak");
    expect(afterReload.rawHistory).not.toContain("sec-ce4-e2e-client-leak");
    expect(afterReload.rawHistory).not.toContain("tok-ce4-e2e-id-leak");
    expect(afterReload.rawHistory).not.toContain("FACE_CE4_E2E_BASE64_LEAK");
  });

  test("V5-S82-E2E-05: Unresolved WAL blocks Settings API Key & Profile saves in UI without fake success or crash, and allows saving again after recovery", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      if (!localStorage.getItem("shushu_v5_settings")) {
        localStorage.setItem(
          "shushu_v5_settings",
          JSON.stringify({
            theme: "paper",
            language: "zh-CN",
            fontSize: "md",
            llmProvider: "openai_compat",
            llmBaseUrl: "https://api.deepseek.com/v1",
            llmApiKey: "sk-orig-before-wal",
            llmModel: "deepseek-chat",
            visionBaseUrl: "",
            visionApiKey: "",
            visionModel: "",
            defaultTone: "balanced",
            preferredAiChannel: "external_copy",
          })
        );
      }
    });

    await page.goto("/");
    await page.getByTestId("v5-nav-me").click();
    await page.getByTestId("v5-me-group-data").click();

    // 1) 注入未恢复的 preparing 事务日志（模拟第 6 次 setItem 失败后写权限恢复但尚未点击恢复日志）
    await page.evaluate(() => {
      const snap: Record<string, string | null> = {
        shushu_v5_settings: localStorage.getItem("shushu_v5_settings"),
        shushu_v5_profiles: localStorage.getItem("shushu_v5_profiles"),
        shushu_v5_active_profile: localStorage.getItem("shushu_v5_active_profile"),
      };
      localStorage.setItem(
        "shushu_v5_archive_tx_journal",
        JSON.stringify({
          version: 2,
          txId: "tx_import_e2e_block",
          operation: "import",
          state: "preparing",
          createdAt: "2026-12-31T00:00:00.000Z",
          updatedAt: "2026-12-31T00:00:00.000Z",
          snapshot: snap,
        })
      );
    });

    // 2) 切换到 AI 配置并尝试保存新 API Key：UI 绝不能假报“已保存到手机本地”，必须提示事务阻塞且不落盘
    await page.getByRole("button", { name: "显示与模型设置" }).click();
    await page.getByRole("button", { name: "AI 模型 主模型、视觉模型与连接测试" }).click();
    const apiKeyInput = page.locator('input[placeholder*="sk-"]').first();
    await apiKeyInput.fill("sk-blocked-new-key");
    await page.getByRole("button", { name: "保存配置" }).click();

    await expect(page.getByText("已保存到手机本地")).toHaveCount(0);
    await expect(page.getByText(/❌ 检测到未恢复的异常事务日志/)).toBeVisible();
    const keyAfterBlocked = await page.evaluate(
      () => JSON.parse(localStorage.getItem("shushu_v5_settings") || "{}").llmApiKey
    );
    expect(keyAfterBlocked).toBe("sk-orig-before-wal");

    // 3) 切换到生辰档案并尝试新增档案：UI 必须提示错误且不新增到存储
    await page.getByRole("button", { name: /^生辰档案 \(\d+\)$/ }).click();
    await page.getByTestId("v5-profile-name-input").fill("阻断测试档案");
    await page.getByTestId("v5-profile-add-btn").click();
    await expect(page.getByTestId("v5-profile-time-error")).toContainText("未恢复的异常事务日志");
    const profileNamesBlocked = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("shushu_v5_profiles") || "[]").map((p: any) => p.name)
    );
    expect(profileNamesBlocked).not.toContain("阻断测试档案");

    // 4) 回到数据管理，点击恢复事务日志
    const settingsTabBtn = page.getByRole("button", { name: "显示与模型设置" });
    await settingsTabBtn.scrollIntoViewIfNeeded();
    await settingsTabBtn.click();
    const settingsMenu = page.getByRole("navigation", { name: "设置分组菜单" });
    await settingsMenu.getByRole("button", { name: /数据管理/ }).click();
    await expect(page.getByTestId("v5-s8-pending-journal-banner")).toBeVisible();
    await page.getByTestId("v5-s8-recover-journal-btn").click();
    await expect(page.getByTestId("v5-s8-import-success")).toContainText("完整还原");

    // 5) 恢复后，保存新 API Key 与新增生辰档案均恢复正常并持久化
    await settingsTabBtn.scrollIntoViewIfNeeded();
    await settingsTabBtn.click();
    await settingsMenu.getByRole("button", { name: /AI 模型/ }).click();
    await page.locator('input[placeholder*="sk-"]').first().fill("sk-after-wal-recovered");
    await page.getByRole("button", { name: "保存配置" }).click();
    await expect(page.getByText("已保存到手机本地")).toBeVisible();
    const keyAfterRecovered = await page.evaluate(
      () => JSON.parse(localStorage.getItem("shushu_v5_settings") || "{}").llmApiKey
    );
    expect(keyAfterRecovered).toBe("sk-after-wal-recovered");

    await page.getByRole("button", { name: /^生辰档案 \(\d+\)$/ }).click();
    await page.getByTestId("v5-profile-name-input").fill("恢复后新档案");
    await page.getByTestId("v5-profile-add-btn").click();
    const profileNamesAfter = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("shushu_v5_profiles") || "[]").map((p: any) => p.name)
    );
    expect(profileNamesAfter).toContain("恢复后新档案");
  });
});
