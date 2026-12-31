import { test, expect } from "@playwright/test";

// Exercise the same report through both display modes without recasting.
for (const width of [390, 1366]) {
  test("S9 mode parity, offline copy and zoom at " + width, async ({page, context}) => {
    await page.setViewportSize({width, height: 844});
    // Keep parallel workers from replacing one another's system clipboard.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { value: {
        writeText: async (value: string) => { (window as any).__lastCopy = value; }
      }});
    });
    await page.goto("/");
    await page.getByTestId("v5-nav-explore").click();
    await page.getByTestId("v5-explore-search").fill("四柱八字");
    await page.getByTestId("v5-open-skill-bazi").click();
    await page.getByRole("button", { name: "仅离线秒出盘" }).click();
    const toggle = page.getByTestId("report-mode-toggle");
    const chart = page.locator(".chart-tools");
    const editor = page.getByLabel("提示词预览与编辑");
    const snapshot = () => page.evaluate(() => {
      const reports = JSON.parse(localStorage.getItem("shushu_v5_history") || "[]");
      return reports.map(({id, contextJson}: {id:string; contextJson:unknown}) => ({id, contextJson}));
    });
    await expect(toggle).toContainText("专业");
    await expect(editor).toHaveAttribute("data-prompt-ready", "true");
    const original = await snapshot();
    expect(original).toHaveLength(1);
    expect(Object.keys(original[0].contextJson).length).toBeGreaterThan(0);
    await context.setOffline(true);
    const previewAndCopy = async () => {
      if (width === 390) await page.getByRole("tab", {name:"提示词"}).click();
      await expect(editor).toHaveAttribute("data-prompt-ready", "true");
      const text = await editor.inputValue();
      expect(text.length).toBeGreaterThan(100);
      await page.evaluate(() => { (window as any).__lastCopy = null; });
      await page.getByTestId("v5-s4-fixed-copy-btn").click();
      await expect.poll(() => page.evaluate(() => (window as any).__lastCopy)).toBe(text);
      if (width === 390) await page.getByRole("tab", {name:"命盘"}).click();
      return text;
    };
    const guide = await previewAndCopy();
    await chart.getByLabel("放大").click();
    await expect(chart.getByLabel("还原比例")).toHaveText("125%");
    await chart.getByLabel("还原比例").click();
    await toggle.click();
    await expect(toggle).toContainText("智能");
    expect(await previewAndCopy()).toBe(guide);
    expect(await snapshot()).toEqual(original);
    await toggle.click();
    await expect(toggle).toContainText("专业");
    expect(await previewAndCopy()).toBe(guide);
    expect(await snapshot()).toEqual(original);
  });
}
