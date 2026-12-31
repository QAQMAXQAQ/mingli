import { expect, test } from "@playwright/test";

test.describe("V5 S3 Offline Smart Recommendation & P1 Quality E2E", () => {
  test("V5-S3-E2E-01: Flagship work split (Interview -> Liuyao vs Long Career -> Bazi -> No-birth-time toggle -> Numerology), Browser Back/Forward retention, and prompt propagation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    // 1. Same opening "最近工作很不顺" -> Short-Term Interview
    const opening = "最近工作很不顺";
    await page.getByTestId("v5-question-input").fill(opening);
    await page.getByTestId("v5-start-clarify").click();

    await expect(page.getByTestId("v5-s2-round-1")).toBeVisible();
    await page.getByTestId("v5-s2-opt-career_interview").click();
    await expect(page.getByTestId("v5-s2-round-2")).toBeVisible();
    await page.getByTestId("v5-s2-opt-time_days").click();

    // 2. Confirm -> open S3 Offline Recommendation
    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    const interviewConfirmed = await page.getByTestId("v5-s2-confirmed-input").inputValue();
    await page.getByTestId("v5-s2-confirm-go-recommend").click();

    // 3. Verify S3 recommends Liuyao primary + Meihua & Tarot alts (1 primary + <=2 alts)
    const recRoot = page.getByTestId("v5-s3-recommendation");
    await expect(recRoot).toBeVisible();
    await expect(recRoot).toHaveAttribute("data-decision-mode", "recommend");
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveAttribute("data-skill-id", "liuyao-divination");
    await expect(page.getByTestId("v5-s3-alt-card-meihua-yishu")).toBeVisible();
    await expect(page.getByTestId("v5-s3-alt-card-tarot")).toBeVisible();
    await expect(page.getByTestId("v5-s3-confirmed-question")).toContainText(interviewConfirmed);

    // Zero horizontal overflow on 390px
    const overflow390 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow390).toBeLessThanOrEqual(1);

    // 4. Enter primary recommended skill (Liuyao) -> confirmed question propagates to form & report prompt
    await page.getByTestId("v5-s3-use-primary").click();
    await expect(page.getByPlaceholder("例如：下个月这个新合作项目是否适合推进？")).toHaveValue(interviewConfirmed);
    await page.getByRole("button", { name: "仅离线起卦" }).click();
    await page.getByRole("tab", { name: "提示词" }).click();
    const liuyaoPrompt = page.getByLabel("提示词预览与编辑");
    await expect(liuyaoPrompt).toHaveValue(new RegExp(interviewConfirmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    await expect(liuyaoPrompt).not.toHaveValue(/领域深度解析/);

    // 5. Real Browser Back: Report -> CastScreen -> Recommendation preserved!
    await page.goBack();
    await expect(page.getByRole("button", { name: "仅离线起卦" })).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId("v5-s3-recommendation")).toBeVisible();
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveAttribute("data-skill-id", "liuyao-divination");

    // 6. Edit Question -> switch branch via manual edit (P1-1 live re-evaluation!) to Long-Term Career
    await page.getByTestId("v5-s3-edit-question-btn").click();
    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    const editedLong = "改一下，我不问近期面试了，我想看未来几年适合什么长期职业方向，我有准确出生时间";
    await page.getByTestId("v5-s2-confirmed-input").fill(editedLong);

    // Live post-edit re-evaluation updates track badge & negated chips BEFORE submitting!
    await expect(page.getByTestId("v5-s2-track-badge")).toHaveAttribute("data-track", "long_personal");
    await expect(page.getByTestId("v5-s2-reeval-badge")).toBeVisible();
    await expect(page.getByTestId("v5-s2-negated-chips")).toContainText("近期面试");

    await page.getByTestId("v5-s2-confirm-go-recommend").click();
    await expect(page.getByTestId("v5-s3-recommendation")).toBeVisible();
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveAttribute("data-skill-id", "bazi");
    await expect(page.getByTestId("v5-s3-alt-card-ziwei")).toBeVisible();

    // 7. Toggle material checklist to "仅有出生日期（无准确时辰）" -> live switches from Bazi to Numerology with no-noon notice!
    await page.getByTestId("v5-s3-mat-birth-notime").click();
    await expect(page.getByTestId("v5-s3-recommendation")).toHaveAttribute("data-decision-mode", "missing_materials_fallback");
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveAttribute("data-skill-id", "numerology");
    await expect(page.getByTestId("v5-s3-notices")).toContainText("严禁擅自填入正午");
    await expect(page.getByTestId("v5-s3-alt-card-mayan-tzolkin")).toBeVisible();

    // 8. Manual override to Explore shows all 41 modules with transparent adaptation status
    await page.getByTestId("v5-s3-manual-explore").click();
    await expect(page.getByTestId("v5-guide-explore")).toBeVisible();
    await expect(page.locator('[data-testid^="v5-skill-card-"]')).toHaveCount(41);
    await expect(page.getByTestId("v5-rec-status-bazi")).toHaveText("已适配推荐");
    await expect(page.getByTestId("v5-rec-status-yapai-shenshu")).toHaveText("仅手动选用");
    await expect(page.getByTestId("v5-rec-status-tenpai-kanxiang")).toHaveText("仅手动选用");
  });

  test("V5-S3-E2E-02: Multi-intent Round 1, Classics direct tool, Out-of-scope refusal, Date selection, Relationship fallback, and 320px/1280px layout", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    // 1. Complex multi-intent -> Round 1 asks which focus first -> pick date_occasion -> recommends zeri-huangli
    const multiQ = "我想挑个下个月开业的好日子，顺便看看自己未来几年适不适合创业";
    await page.getByTestId("v5-question-input").fill(multiQ);
    await page.getByTestId("v5-start-clarify").click();

    await expect(page.getByTestId("v5-s2-round-1")).toBeVisible();
    await expect(page.getByTestId("v5-s2-round-1")).toContainText("多个关注方向");
    await page.getByTestId("v5-s2-opt-date_occasion").click();
    await expect(page.getByTestId("v5-s2-round-2")).toBeVisible();
    await page.getByTestId("v5-s2-opt-date_1m").click();

    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    await page.getByTestId("v5-s2-confirm-go-recommend").click();
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveAttribute("data-skill-id", "zeri-huangli");
    await expect(page.getByTestId("v5-s3-notices")).toContainText("不会被当作个人出生时间");

    // Zero horizontal overflow at 320px on Recommendation screen
    const overflow320 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow320).toBeLessThanOrEqual(1);

    // 2. Classic study -> 0 rounds straight to confirm -> direct Classics Library CTA (no personal birth data!)
    await page.goto("/");
    await page.getByTestId("v5-clear-draft").click();
    await page.getByTestId("v5-question-input").fill("我想研究一段《滴天髓》和《周易》里关于甲木的古籍原文");
    await page.getByTestId("v5-start-clarify").click();
    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    await page.getByTestId("v5-s2-confirm-go-recommend").click();
    await expect(page.getByTestId("v5-s3-recommendation")).toHaveAttribute("data-decision-mode", "direct_classics");
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveCount(0);
    await expect(page.getByTestId("v5-s3-open-classics")).toBeVisible();
    await page.getByTestId("v5-s3-open-classics").click();
    await expect(page.getByTestId("v5-s3-recommendation")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: "古籍藏书阁" })).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId("v5-s3-recommendation")).toBeVisible();
    await expect(page.getByTestId("v5-s3-recommendation")).toHaveAttribute("data-decision-mode", "direct_classics");

    // 3. Out-of-scope medical refusal -> 0 recommended modules
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await page.getByTestId("v5-clear-draft").click();
    await page.getByTestId("v5-question-input").fill("我连续两周胸闷发烧，帮我算一下是什么病以及该吃什么药");
    await page.getByTestId("v5-start-clarify").click();
    await expect(page.getByTestId("v5-s2-confirm-card")).toBeVisible();
    await page.getByTestId("v5-s2-confirm-go-recommend").click();
    await expect(page.getByTestId("v5-s3-recommendation")).toHaveAttribute("data-decision-mode", "out_of_scope");
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveCount(0);
    await expect(page.getByTestId("v5-s3-honest-boundary")).toContainText("医疗");

    // 4. Relationship without partner birth data -> honest fallback (never xiuyao-hehun / vedic-synastry)
    await page.goto("/");
    await page.getByTestId("v5-clear-draft").click();
    await page.getByTestId("v5-question-input").fill("很想和暧昧对象合盘看我们合不合适，但我完全不知道对方的出生日期和时间");
    await page.getByTestId("v5-start-clarify").click();
    await page.getByTestId("v5-s2-skip-all").click();
    await page.getByTestId("v5-s2-confirm-go-recommend").click();
    await expect(page.getByTestId("v5-s3-recommendation")).toHaveAttribute("data-decision-mode", "missing_materials_fallback");
    await expect(page.getByTestId("v5-s3-primary-card")).toHaveAttribute("data-skill-id", "tarot");
    await expect(page.getByTestId("v5-s3-notices")).toContainText("暂缺对方出生资料");

    // 5. P1-3 UI check: Tarot report shows compiled digest boundary (NEVER 古籍原典精解!)
    await page.getByTestId("v5-s3-use-primary").click();
    await page.getByRole("button", { name: "离线抽牌出图" }).click();
    const workspace = page.getByRole("region", { name: "提示词工作区" });
    await expect(workspace).toBeVisible();
    const tarotPrompt = workspace.getByLabel("提示词预览与编辑");
    await expect(tarotPrompt).toBeInViewport();
    await expect(tarotPrompt).toHaveValue(/【古籍原文边界说明】/);
    await expect(tarotPrompt).toHaveValue(/【参考体系整理词条与释义（非原书逐字原文，严禁当作古籍原典引文）】/);
    await expect(tarotPrompt).not.toHaveValue(/【参考古籍原典精解】/);
  });
});
