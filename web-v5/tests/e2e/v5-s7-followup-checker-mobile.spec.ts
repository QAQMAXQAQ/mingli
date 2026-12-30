import { test, expect } from "@playwright/test";

test.describe("V5-S7: 智能追问与外部回答本地检查（移动离线免密钥 + 塔罗不重抽 + 跨报告隔离）", () => {
  test("V5-S7-E2E-01: Offline no-key Tarot report generates editable follow-ups, checks pasted external answer locally, never auto-reads clipboard, and never redraws Tarot", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    // 监控是否非法自动调用 navigator.clipboard.readText()
    await page.addInitScript(() => {
      (window as any).__clipboardReadCount = 0;
      (window as any).__copiedTexts = [];
      const origClipboard = navigator.clipboard;
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          readText: async () => {
            (window as any).__clipboardReadCount += 1;
            return "UNAUTHORIZED_CLIPBOARD_SECRET";
          },
          writeText: async (text: string) => {
            (window as any).__copiedTexts.push(text);
            if (origClipboard?.writeText) {
              try {
                await origClipboard.writeText(text);
              } catch {
                // ignore headless permission errors
              }
            }
          },
        },
      });
    });

    await page.goto("/");
    await expect(page.getByTestId("v5-guide-home")).toBeVisible();

    // 进入塔罗离线抽牌（无需 API Key）
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("塔罗");
    await page.getByTestId("v5-open-skill-tarot").click();
    const qInput = page.locator("textarea, input[placeholder*='问'], input[placeholder*='问题']").first();
    if (await qInput.isVisible().catch(() => false)) {
      await qInput.fill("下周面试能否顺利拿到 offer？");
    }
    await page.getByRole("button", { name: "离线抽牌出图" }).click();

    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible({ timeout: 15000 });

    // 记录抽出的原始塔罗报告 ID、种子与牌面文本（用于核对追问与检查后绝不重抽）
    const beforeTarotState = await page.evaluate(() => {
      const h = JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]");
      return { id: h[0]?.id, seed: h[0]?.contextJson?.seed, cards: h[0]?.contextJson?.cards };
    });
    const beforeCardsText = await page.getByTestId("v5-s6c1-guided-focuses").innerText();
    expect(beforeCardsText.length).toBeGreaterThan(10);

    // 1) 在智能模式下打开「智能追问 / 检查回答」弹窗
    await page.getByTestId("v5-s7-guided-open-followup-btn").click();
    await expect(page.getByTestId("v5-s7-followup-modal")).toBeVisible();

    // 验证智能追问建议动态生成、可选择、可编辑、可复制
    await expect(page.getByTestId("v5-s7-suggestion-0")).toBeVisible();
    const editor = page.getByTestId("v5-s7-followup-editor");
    const initialFollowup = await editor.inputValue();
    expect(initialFollowup).toContain("严禁重抽");
    await editor.fill(`${initialFollowup}\n- 我的手动补充：请重点提示面试开场注意事项。`);
    await page.getByTestId("v5-s7-copy-followup-btn").click();

    const copiedAfterFollowup = await page.evaluate(() => (window as any).__copiedTexts as string[]);
    expect(copiedAfterFollowup.some((t) => t.includes("我的手动补充"))).toBe(true);

    // 2) 切换到「检查外部回答」标签，验证不会自动读取剪贴板
    await page.getByTestId("v5-s7-tab-checker").click();
    await expect(page.getByTestId("v5-s7-checker-pane")).toBeVisible();
    const pasteBox = page.getByTestId("v5-s7-paste-answer-input");
    expect(await pasteBox.inputValue()).toBe("");

    // 用户主动粘贴包含跨体系术语、否定句豁免、无依据年份与未收录古籍的外部回答
    const sampleExternalAnswer = [
      "本盘为塔罗问事，不含十神，也不套用紫微四化。",
      "从盘面看，你的大运走势很好，2035年适合直接创业。",
      "据《冷门手抄古本》载：「三牌成阵必见贵人」。",
    ].join("\n");
    await pasteBox.fill(sampleExternalAnswer);
    await page.getByTestId("v5-s7-run-check-btn").click();

    await expect(page.getByTestId("v5-s7-check-results")).toBeVisible();
    const resultsText = await page.getByTestId("v5-s7-check-results").innerText();
    expect(resultsText).toContain("明确矛盾");
    expect(resultsText).toContain("2035");
    expect(resultsText).toContain("大运");
    expect(resultsText).toContain("查无依据");
    expect(resultsText).not.toContain("已证实伪造");

    // 验证可操作纠正追问已生成并可复制
    const correctionEditor = page.getByTestId("v5-s7-correction-editor");
    const correctionText = await correctionEditor.inputValue();
    expect(correctionText).toContain("2035");
    expect(correctionText).toContain("严禁重抽");
    await page.getByTestId("v5-s7-copy-correction-btn").click();

    // 3) 关闭弹窗，核对绝无自动读剪贴板、绝无横向溢出、且塔罗牌面完全未重抽
    await page.getByRole("button", { name: "关闭外部追问生成器" }).click();
    await expect(page.getByTestId("v5-s7-followup-modal")).toHaveCount(0);

    const afterCardsText = await page.getByTestId("v5-s6c1-guided-focuses").innerText();
    expect(afterCardsText).toBe(beforeCardsText);
    const afterTarotState = await page.evaluate(() => {
      const h = JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]");
      return { id: h[0]?.id, seed: h[0]?.contextJson?.seed, cards: h[0]?.contextJson?.cards };
    });
    expect(afterTarotState).toEqual(beforeTarotState);

    const clipboardReads = await page.evaluate(() => (window as any).__clipboardReadCount as number);
    expect(clipboardReads).toBe(0);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(2);
  });

  test("V5-S7-E2E-02: Switching to another report isolates pasted external answer & check state (no cross-report bleed)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      localStorage.setItem(
        "shushu_v5_profiles_v1",
        JSON.stringify([
          {
            id: "prof_s7_bazi",
            name: "林清",
            gender: "female",
            solar_date: "1992-03-18",
            time_str: "10:15",
            city: "北京",
            latitude: 39.9,
            longitude: 116.4,
            timezone: "Asia/Shanghai",
            use_true_solar_time: true,
          },
        ])
      );
      localStorage.setItem("shushu_v5_active_profile_v1", "prof_s7_bazi");
    });

    await page.goto("/");
    // 报告 1：塔罗，粘贴并核查一段外部回答
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("塔罗");
    await page.getByTestId("v5-open-skill-tarot").click();
    await page.getByRole("button", { name: "离线抽牌出图" }).click();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible({ timeout: 15000 });

    await page.getByTestId("v5-s7-guided-open-followup-btn").click();
    await page.getByTestId("v5-s7-tab-checker").click();
    await page
      .getByTestId("v5-s7-paste-answer-input")
      .fill("报告一专属粘贴文本：2036年大运极佳。");
    await page.getByTestId("v5-s7-run-check-btn").click();
    await expect(page.getByTestId("v5-s7-check-results")).toBeVisible();
    await page.getByRole("button", { name: "关闭外部追问生成器" }).click();

    // 返回并进入报告 2：八字（Report -> TarotForm -> Explore）
    await page.getByRole("button", { name: "返回" }).last().click();
    await page.waitForTimeout(150);
    await page.getByRole("button", { name: "返回" }).last().click();
    await page.getByTestId("v5-explore-search").fill("八字");
    await page.getByTestId("v5-open-skill-bazi").click();
    await page.getByRole("button", { name: /仅离线秒出盘|开始排盘/ }).first().click();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible({ timeout: 15000 });

    // 切到专业四栏 -> 提示词页 -> 打开「智能追问 / 检查回答」
    await page.getByTestId("v5-s6c1-banner-switch-pro").click();
    await page.getByRole("tab", { name: /提示词/ }).click();
    await page.getByTestId("v5-s7-open-followup-btn").click();
    await expect(page.getByTestId("v5-s7-followup-modal")).toBeVisible();

    await page.getByTestId("v5-s7-tab-checker").click();
    const baziPasteValue = await page.getByTestId("v5-s7-paste-answer-input").inputValue();
    expect(baziPasteValue).toBe("");
    await expect(page.getByTestId("v5-s7-check-results")).toHaveCount(0);
  });

  test("V5-S7-E2E-03: Editing pasted answer immediately invalidates old check result, edited correction, copy state, and prevents stale restore on reopen", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      (window as any).__clipboardReadCount = 0;
      (window as any).__copiedTexts = [];
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          readText: async () => {
            (window as any).__clipboardReadCount += 1;
            return "UNAUTHORIZED_CLIPBOARD_SECRET";
          },
          writeText: async (text: string) => {
            (window as any).__copiedTexts.push(text);
          },
        },
      });
    });

    await page.goto("/");
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("塔罗");
    await page.getByTestId("v5-open-skill-tarot").click();
    const qInput = page.locator("textarea, input[placeholder*='问'], input[placeholder*='问题']").first();
    if (await qInput.isVisible().catch(() => false)) {
      await qInput.fill("下周面试能否顺利拿到 offer？");
    }
    await page.getByRole("button", { name: "离线抽牌出图" }).click();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible({ timeout: 15000 });

    const beforeTarotState = await page.evaluate(() => {
      const h = JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]");
      return { id: h[0]?.id, seed: h[0]?.contextJson?.seed, cards: h[0]?.contextJson?.cards };
    });

    // 1) 首次核查含 2038 与大运的外部回答
    await page.getByTestId("v5-s7-guided-open-followup-btn").click();
    await page.getByTestId("v5-s7-tab-checker").click();
    const pasteBox = page.getByTestId("v5-s7-paste-answer-input");
    await pasteBox.fill("你的大运在2038年开始。");
    await page.getByTestId("v5-s7-run-check-btn").click();

    await expect(page.getByTestId("v5-s7-check-results")).toBeVisible();
    const firstResultsText = await page.getByTestId("v5-s7-check-results").innerText();
    expect(firstResultsText).toContain("2038");
    expect(firstResultsText).toContain("大运");
    expect(await page.getByTestId("v5-s7-tab-checker").innerText()).toMatch(/\(\d+\)/);

    // 手动微调纠偏追问并触发一次复制（验证复制态与编辑态也会一并失效）
    const corrEditor = page.getByTestId("v5-s7-correction-editor");
    await corrEditor.fill(`${await corrEditor.inputValue()}\n- 人工追加：请删掉2038。`);
    await page.getByTestId("v5-s7-copy-correction-btn").click();
    await expect(page.getByTestId("v5-s7-copy-correction-btn")).toContainText("已复制纠偏追问");

    // 2) 未重新点击核查，直接修改粘贴文本为新内容
    await pasteBox.fill("下周面试建议着装得体。");

    // 立即断言旧 2038 结果、旧纠偏编辑框、旧复制按钮、旧角标全部失效消失
    await expect(page.getByTestId("v5-s7-check-results")).toHaveCount(0);
    await expect(page.getByTestId("v5-s7-correction-editor")).toHaveCount(0);
    await expect(page.getByTestId("v5-s7-copy-correction-btn")).toHaveCount(0);
    await expect(page.getByTestId("v5-s7-stale-invalidated-notice")).toBeVisible();
    expect(await page.getByTestId("v5-s7-tab-checker").innerText()).not.toMatch(/\(\d+\)/);
    const checkerPaneText = await page.getByTestId("v5-s7-checker-pane").innerText();
    expect(checkerPaneText).not.toContain("2038");
    expect(checkerPaneText).not.toContain("大运");

    // 3) 关闭并重新打开弹窗：保留正常输入草稿，绝不恢复已失效的旧 2038 结果
    await page.getByRole("button", { name: "关闭外部追问生成器" }).click();
    await expect(page.getByTestId("v5-s7-followup-modal")).toHaveCount(0);
    await page.getByTestId("v5-s7-guided-open-followup-btn").click();
    await expect(page.getByTestId("v5-s7-followup-modal")).toBeVisible();

    expect(await page.getByTestId("v5-s7-paste-answer-input").inputValue()).toBe(
      "下周面试建议着装得体。"
    );
    await expect(page.getByTestId("v5-s7-check-results")).toHaveCount(0);
    await expect(page.getByTestId("v5-s7-correction-editor")).toHaveCount(0);
    await expect(page.getByTestId("v5-s7-copy-correction-btn")).toHaveCount(0);

    // 4) 点击重新核查新内容，得到不含 2038/大运 的新结果，且不重抽塔罗、不自动读剪贴板
    await page.getByTestId("v5-s7-run-check-btn").click();
    await expect(page.getByTestId("v5-s7-check-results")).toBeVisible();
    const secondResultsText = await page.getByTestId("v5-s7-check-results").innerText();
    expect(secondResultsText).not.toContain("2038");
    expect(secondResultsText).not.toContain("大运");

    await page.getByRole("button", { name: "关闭外部追问生成器" }).click();
    const afterTarotState = await page.evaluate(() => {
      const h = JSON.parse(window.localStorage.getItem("shushu_v5_history") || "[]");
      return { id: h[0]?.id, seed: h[0]?.contextJson?.seed, cards: h[0]?.contextJson?.cards };
    });
    expect(afterTarotState).toEqual(beforeTarotState);
    expect(await page.evaluate(() => (window as any).__clipboardReadCount as number)).toBe(0);
  });

  test("V5-S7-E2E-04: In-flight async check edited, cleared, or closed never writes stale results back", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      localStorage.setItem(
        "shushu_v5_profiles_v1",
        JSON.stringify([
          {
            id: "prof_s7_race",
            name: "林清",
            gender: "female",
            solar_date: "1992-03-18",
            time_str: "10:15",
            city: "北京",
            latitude: 39.9,
            longitude: 116.4,
            timezone: "Asia/Shanghai",
            use_true_solar_time: true,
          },
        ])
      );
      localStorage.setItem("shushu_v5_active_profile_v1", "prof_s7_race");

      // 在 window.fetch 层精确控制三部八字公版全本 JSON 放行时机，不受 SW 影响，真实制造异步核查竞态
      const origFetch = window.fetch.bind(window);
      const gates: Record<string, { promise: Promise<void>; resolve: () => void }> = {};
      const ensureGate = (name: string) => {
        if (!gates[name]) {
          let resolve!: () => void;
          const promise = new Promise<void>((r) => {
            resolve = r;
          });
          gates[name] = { promise, resolve };
        }
        return gates[name];
      };
      (window as any).__releaseBookGate = (name: string) => {
        ensureGate(name).resolve();
      };
      window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        for (const name of ["ditiansui", "yuanhaiziping", "qiongtongbaojian"]) {
          if (url.includes(`books/${name}.json`)) {
            await ensureGate(name).promise;
          }
        }
        return origFetch(input, init);
      };
    });

    await page.goto("/");
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("八字");
    await page.getByTestId("v5-open-skill-bazi").click();
    await page.getByRole("button", { name: /仅离线秒出盘|开始排盘/ }).first().click();
    await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible({ timeout: 15000 });

    // 场景 A：异步核查进行中修改输入 -> 放行迟到响应 -> 绝不回写旧 2099 结果
    await page.getByTestId("v5-s7-guided-open-followup-btn").click();
    await page.getByTestId("v5-s7-tab-checker").click();
    const pasteBox = page.getByTestId("v5-s7-paste-answer-input");
    await pasteBox.fill("据《滴天髓》载：「春风吹过服务器。」2099年必然暴富。");
    await page.getByTestId("v5-s7-run-check-btn").click();
    await expect(page.getByTestId("v5-s7-run-check-btn")).toContainText("正在本地核查");

    await pasteBox.fill("请温和说明近期事业节奏。");
    await expect(page.getByTestId("v5-s7-run-check-btn")).toContainText("开始本地离线核查");

    await page.evaluate(() => (window as any).__releaseBookGate("ditiansui"));
    await page.waitForTimeout(350);

    await expect(page.getByTestId("v5-s7-check-results")).toHaveCount(0);
    const paneAfterRaceA = await page.getByTestId("v5-s7-checker-pane").innerText();
    expect(paneAfterRaceA).not.toContain("2099");
    expect(paneAfterRaceA).not.toContain("春风吹过服务器");

    // 场景 B：异步核查进行中点击清空 -> 放行迟到响应 -> 保持清空且绝不回写过期结果
    await pasteBox.fill("据《渊海子平》载：「星辰大海无限可能。」2098年必中大奖。");
    await page.getByTestId("v5-s7-run-check-btn").click();
    await expect(page.getByTestId("v5-s7-run-check-btn")).toContainText("正在本地核查");

    await page.getByTestId("v5-s7-clear-paste-btn").click();
    expect(await pasteBox.inputValue()).toBe("");
    await expect(page.getByTestId("v5-s7-run-check-btn")).toContainText("开始本地离线核查");

    await page.evaluate(() => (window as any).__releaseBookGate("yuanhaiziping"));
    await page.waitForTimeout(350);

    expect(await pasteBox.inputValue()).toBe("");
    await expect(page.getByTestId("v5-s7-check-results")).toHaveCount(0);

    // 场景 C：异步核查进行中关闭弹窗 -> 放行迟到响应 -> 重开后绝不回写过期结果
    await pasteBox.fill("据《穷通宝鉴》载：「紫气东来万里晴空。」2097年必然大发。");
    await page.getByTestId("v5-s7-run-check-btn").click();
    await expect(page.getByTestId("v5-s7-run-check-btn")).toContainText("正在本地核查");

    await page.getByRole("button", { name: "关闭外部追问生成器" }).click();
    await expect(page.getByTestId("v5-s7-followup-modal")).toHaveCount(0);

    await page.evaluate(() => (window as any).__releaseBookGate("qiongtongbaojian"));
    await page.waitForTimeout(350);

    await page.getByTestId("v5-s7-guided-open-followup-btn").click();
    await expect(page.getByTestId("v5-s7-followup-modal")).toBeVisible();
    await expect(page.getByTestId("v5-s7-check-results")).toHaveCount(0);
    expect(await page.getByTestId("v5-s7-paste-answer-input").inputValue()).toContain("2097年必然大发");
  });
});
