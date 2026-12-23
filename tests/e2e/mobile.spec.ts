import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { ALL_MODULES } from "../../apps/web/src/lib/nav";

const BASE = "/sectors/emergency-services";
test.use({ viewport: { width: 320, height: 720 }, reducedMotion: "reduce", colorScheme: "dark" } as any);

for (const path of ALL_MODULES.map((m) => m.href)) {
  test(`320 px wide ${path}`, async ({ page }) => {
    await page.goto(BASE + (path === "/" ? "" : path));
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
  });
}
test("navigation drawer opens, follows a link and closes", async ({ page }) => {
  await page.goto(BASE);
  await page.getByRole("button", { name: "Open navigation" }).click();
  const d = page.getByRole("dialog", { name: "Navigation" });
  await d.getByRole("link", { name: "State atlas" }).click();
  await expect(page).toHaveURL(/\/atlas$/);
  await expect(d).toHaveCount(0);
});
test("the interface does not animate when the reader asked for less motion", async ({ page }) => {
  await page.goto(`${BASE}/follow-an-incident`);
  const slow = await page.evaluate(() => [...document.querySelectorAll("*")].filter((e) => { const s = getComputedStyle(e); return Math.max(...s.animationDuration.split(",").map(parseFloat), ...s.transitionDuration.split(",").map(parseFloat)) > 0.05; }).length);
  expect(slow).toBe(0);
});
test("print hides controls and keeps the notice and the ledger", async ({ page }) => {
  await page.goto(`${BASE}/follow-a-request`);
  await expect(page.getByRole("region", { name: "Ledger" })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeHidden();
  await expect(page.getByText("Fictional scenario").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Ledger" })).toBeVisible();
});
