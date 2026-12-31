import { test, expect, type Page } from "@playwright/test";

async function openReport(page: Page) {
  await page.goto("/");
  await page.getByTestId("v5-nav-explore").click();
  await page.getByTestId("v5-explore-search").fill("塔罗");
  await page.getByTestId("v5-open-skill-tarot").click();
  await page.getByRole("button", { name: "离线抽牌出图" }).click();
  await expect(page.locator(".report-shell")).toBeVisible();
}

test("S8.3 desktop: independent panes, navigation, draft and copy parity", async ({ page, context }) => {
  await page.setViewportSize({ width: 1366, height: 820 });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openReport(page);
  const rail = page.locator(".desk-rail");
  const editor = page.getByLabel("提示词预览与编辑");
  const copy = page.getByTestId("v5-s4-fixed-copy-btn");
  await expect(editor).toHaveAttribute("data-prompt-ready", "true");
  await expect(rail).toBeVisible();
  const chart = page.locator(".report-shell .chart-tools");
  for (const width of [1180, 1440, 1920]) {
    await page.setViewportSize({ width, height: 768 });
    const [left, center, right] = await Promise.all([rail,chart,editor].map(x=>x.boundingBox()));
    expect(left!.x + left!.width).toBeLessThanOrEqual(center!.x + 1);
    expect(center!.x + center!.width).toBeLessThanOrEqual(right!.x);
    expect(right!.x + right!.width).toBeLessThanOrEqual(width);
    await expect(copy).toBeInViewport();
  }
  const draft = "保留本次牌面，不要重新抽牌。";
  await editor.fill(draft);
  await page.getByRole("button", {name:"定制选项"}).click();
  await expect(page.getByRole("heading",{name:"定制提示词"})).toBeVisible();
  await page.locator(".desk-toolbar").getByText("编辑").click();
  for (const name of ["古籍","AI 解读","命盘"]) {
    await rail.getByRole("button",{name,exact:true}).click();
    await expect(editor).toHaveValue(draft);
  }
  await chart.getByText("智能讲解").click();
  await expect(page.getByTestId("v5-s6c1-guided-panel")).toBeVisible();
  await chart.getByText("返回盘面").click();
  await chart.getByText("全屏",{exact:true}).click();
  await expect(editor).toBeHidden();
  await chart.getByText("退出全屏").click();
  await copy.click();
  await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toBe(draft);
  await page.setViewportSize({width:390,height:844});
  await expect(rail).toBeHidden();
  await page.getByRole("tab",{name:"提示词"}).click();
  await expect(editor).toHaveValue(draft);
  await page.setViewportSize({width:1280,height:800});
  await expect(editor).toHaveValue(draft);
  await expect(chart).toBeVisible();
  await rail.getByText("档案",{exact:true}).click();
  await expect(page.locator(".report-shell")).toHaveCount(0);
  await expect(page.getByTestId("v5-nav-archive")).toHaveAttribute("aria-current","page");
});

test("S8.3 native shell retains original four tabs even at desktop width",async ({page})=>{
  await page.setViewportSize({width:1366,height:820});
  await page.addInitScript(()=>Object.assign(window,{Capacitor:{isNativePlatform:()=>true}}));
  await openReport(page);
  await expect(page.locator(".desk-rail")).toHaveCount(0);
  await expect(page.getByRole("tablist",{name:"报告分栏"}).getByRole("tab")).toHaveCount(4);
  await expect(page.getByLabel("提示词预览与编辑")).toBeHidden();
});
