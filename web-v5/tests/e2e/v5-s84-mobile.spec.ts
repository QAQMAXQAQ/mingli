import { test, expect } from "@playwright/test";

test("S8.4 phone: controls fit, editor jump, copy parity, no per-keystroke settings read", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => {
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (key === "shushu_v5_settings") performance.mark("settings-read");
      return get.call(this, key);
    };
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.getByTestId("v5-nav-explore").click();
  await page.getByTestId("v5-explore-search").fill("四柱八字");
  await page.getByTestId("v5-open-skill-bazi").click();
  await page.getByRole("button", { name: "仅离线秒出盘" }).click();
  const shell = page.locator("[data-compact-report]");
  await expect(shell).toBeVisible();
  await expect(shell.getByRole("button", {name:"复制报告摘要"})).toBeInViewport();
  await page.getByRole("tab", { name: "提示词" }).click();
  const editor = page.getByLabel("提示词预览与编辑");
  const copy = page.getByTestId("v5-s4-fixed-copy-btn");
  await expect(editor).toHaveAttribute("data-prompt-ready", "true");
  for (const [width, height] of [[320, 640], [390, 844], [430, 932]]) {
    await page.setViewportSize({ width, height });
    await page.getByRole("button", { name: "预览编辑", exact: true }).click();
    await expect(editor).toBeInViewport();
    await expect(copy).toBeInViewport({ ratio: 0.99 });
    const overflow = await shell.locator("header, .report-tabs, .phone-prompt-tools, .prompt-layout .report-dock")
      .evaluateAll(nodes => nodes.some(el => el.scrollWidth > el.clientWidth + 1));
    expect(overflow).toBe(false);
    await page.getByRole("button", {name:"定制选项", exact:true}).click();
    await expect(page.getByRole("heading", {name:"定制提示词"})).toBeInViewport();
  }
  await page.getByRole("button", {name:"预览编辑", exact:true}).click();
  await editor.fill("手动编辑");
  await page.evaluate(() => performance.clearMarks("settings-read"));
  await editor.pressSequentially("12345678901234567890");
  expect(await page.evaluate(() => performance.getEntriesByName("settings-read").length)).toBeLessThan(5);
  await copy.click();
  await expect(copy).toContainText("已复制");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await editor.inputValue());
  await editor.fill("新草稿");
  await expect(copy).toContainText("复制完整提示词");
  await page.getByRole("tab", {name:"命盘"}).click();
  await page.getByRole("tab", {name:"提示词"}).click();
  await expect(editor).toHaveValue("新草稿");
});
