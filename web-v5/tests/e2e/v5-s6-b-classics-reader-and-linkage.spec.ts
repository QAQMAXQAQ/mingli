import { expect, test, type Page } from "@playwright/test";

async function setupProMode(page: Page) {
  await page.goto("/");
  await page.evaluate(() => {
    window.localStorage.clear();
    window.localStorage.setItem("shushu_v5_app_mode", "pro");
  });
  await page.reload();
}

test.describe("V5-S6-B Classics Library, Provenance & Chart Linkage E2E", () => {
  test("Classics Library shows 21 readable full books + 1 honest missing record, verified Sanmingtonghui 12 vols, Yuanhaiziping 8 parts, Huangjijingshi, and Heluolishu missing notice", async ({
    page,
  }) => {
    await setupProMode(page);

    // Navigate to Classics Library from pro home
    await page.getByRole("button", { name: /古籍藏书阁|藏书阁/ }).first().click();
    await expect(page.getByText(/公版典籍 21 部（完整全本 14 · 部分\/整理本 7/)).toBeVisible();
    await expect(page.getByText(/标缺 1/)).toBeVisible();

    // 1. Open 三命通会 -> 13 ordered chapters (SKQS 提要 + 卷一..卷十二) & provenance bar
    const smthCard = page.getByTestId("fullbook-card-sanmingtonghui");
    await expect(smthCard).toBeVisible();
    await expect(smthCard).toContainText("已核验全本");
    await smthCard.click();

    const provBar = page.getByTestId("fullbook-provenance-bar");
    await expect(provBar).toBeVisible();
    await expect(provBar).toContainText("已核验公版全本原文");
    await expect(provBar).toContainText("四库全书");
    await expect(provBar).toContainText("维基文库底本");

    const chapterSelect = page.locator("select").first();
    const optionCount = await chapterSelect.locator("option").count();
    expect(optionCount).toBe(13);
    const firstOpt = await chapterSelect.locator("option").nth(0).textContent();
    const secondOpt = await chapterSelect.locator("option").nth(1).textContent();
    const lastOpt = await chapterSelect.locator("option").nth(12).textContent();
    expect(firstOpt || "").toContain("提要");
    expect(secondOpt || "").toMatch(/卷一|卷01/);
    expect(lastOpt || "").toMatch(/卷十二|卷12/);

    // Switch to Vol 12 (previously missing!) and verify real text renders
    await chapterSelect.selectOption("12");
    await expect(page.locator("article")).toContainText("第 1 /");

    // Back to bookshelf
    await page.getByRole("button", { name: "返回书架" }).click();

    // 2. Open 渊海子平 -> 8 structured parts & honest unverified compiled edition disclosure
    const yhzpCard = page.getByTestId("fullbook-card-yuanhaiziping");
    await expect(yhzpCard).toContainText("公版整理本·待校");
    await yhzpCard.click();
    await expect(page.getByTestId("fullbook-provenance-bar")).toContainText("公版汇辑整理本（版本待校·非完整原编）");
    await expect(page.getByTestId("fullbook-provenance-bar")).toContainText(/No source|五卷/);
    expect(await page.locator("select").first().locator("option").count()).toBe(8);
    await page.getByRole("button", { name: "返回书架" }).click();

    // 2b. Verify partial book 紫微斗数全书 shows 部分卷目·已标缺 (never fake 全本)
    const zwCard = page.getByTestId("fullbook-card-ziweiquanshu");
    await expect(zwCard).toContainText("部分卷目·已标缺");
    await zwCard.click();
    await expect(page.getByTestId("fullbook-provenance-bar")).toContainText("公版部分卷目原文（已标缺）");
    await page.getByRole("button", { name: "返回书架" }).click();

    // 2c. Verify 协纪辨方书 shows 卷目齐·缺排表 (partial missing_tables — NEVER 已核验全本 and NEVER 部分卷目)
    const xjCard = page.getByTestId("fullbook-card-xiejibianfang");
    await expect(xjCard).toContainText("卷目齐·缺排表");
    await expect(xjCard).not.toContainText("已核验全本");
    await expect(xjCard).not.toContainText("部分卷目");
    await xjCard.click();
    const xjProvBar = page.getByTestId("fullbook-provenance-bar");
    await expect(xjProvBar).toBeVisible();
    await expect(xjProvBar).toContainText("公版原文（卷目齐全·缺排表）");
    await expect(xjProvBar).toContainText("已标缺附表（卷目齐全、未补造）");
    await expect(xjProvBar).not.toContainText("已核验公版全本");
    expect(await page.locator("select").first().locator("option").count()).toBe(37);
    await page.getByRole("button", { name: "返回书架" }).click();

    // 3. Open 皇极经世书 -> readable 28 chapters
    const hjCard = page.getByTestId("fullbook-card-huangjijingshi");
    await expect(hjCard).toBeVisible();
    await hjCard.click();
    await expect(page.getByTestId("fullbook-provenance-bar")).toBeVisible();
    expect(await page.locator("select").first().locator("option").count()).toBe(28);
    await page.getByRole("button", { name: "返回书架" }).click();

    // 4. Open 河洛理数 -> honest missing notice (zero crash, zero fake text)
    const hlCard = page.getByTestId("fullbook-card-heluolishu");
    await expect(hlCard).toContainText("公版标缺");
    await hlCard.click();
    const missingBox = page.getByTestId("fullbook-missing-notice");
    await expect(missingBox).toBeVisible();
    await expect(missingBox).toContainText("公版全本标缺说明");
    await page.getByRole("button", { name: "返回古籍书架" }).click();

    // 5. Digest tab distinguishes 整理词条 vs 原典精解
    await page.getByRole("button", { name: /原典精解 \(/ }).click();
    await expect(page.getByText("整理词条").first()).toBeVisible();
  });

  test("Bazi report Classics pane & Citation Sheet show matchReason, edition/source provenance, and strict isolation", async ({
    page,
  }) => {
    await setupProMode(page);

    await page.getByText("四柱八字（问真细盘）").click();
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();

    // Switch to Pane 3 (古籍 / 本盘典籍)
    await page.getByRole("tab", { name: /古籍/ }).click();
    await expect(page.getByText("本盘典籍")).toBeVisible();
    await expect(page.getByText(/匹配说明：盘面要素/).first()).toBeVisible();
    await expect(page.getByText(/紫微斗数全书/)).toHaveCount(0);

    // Open full citation sheet from Pane 3
    await page.getByRole("button", { name: /全部 \(/ }).click();
    await expect(
      page.locator("span", { hasText: /^(公版全本原文|公版部分卷目原文·已标缺|公版汇辑整理本·版本待校)$/ }).first()
    ).toBeVisible();
    await expect(page.getByText(/底本出处/).first()).toBeVisible();
    await expect(page.getByText(/匹配说明：盘面要素/).first()).toBeVisible();
    await page.getByRole("button", { name: "关闭出处弹窗" }).click();
  });
});
