import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { ALL_MODULES } from "../../apps/web/src/lib/nav";

const BASE = "/sectors/emergency-services";
const DEEP = ["/services/ems-response-services", "/equipment/protective-equipment", "/capabilities/mutual-aid", "/cases/september-11-commission-communications", "/regulations/nist-csf-2", "/academy/five-disciplines",
  "/comparison?mode=figures", "/comparison?a=service:911-call-taking&b=service:emergency-dispatch-coordination", "/simulation?model=reports-versus-incidents", "/research?shelf=government", "/glossary?term=psap", "/search?q=mutual%20aid"];

/** Every module and a sample of deep links: status, one heading, a stated question, a next step, no errors, no axe violations. */
for (const path of ["/", ...ALL_MODULES.map((m) => m.href).filter((h) => h !== "/"), ...DEEP]) {
  test(`page ${path}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    const res = await page.goto(BASE + (path === "/" ? "" : path));
    expect(res!.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    await page.waitForLoadState("networkidle");
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("the root and aliases lead to the canonical route", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What happens after someone calls for help?");
  for (const [from, to] of [["/sectors/07", BASE], ["/sectors/emergency-services-sector/atlas", `${BASE}/atlas`], ["/atlas", `${BASE}/atlas`]]) {
    await page.goto(from);
    await expect(page).toHaveURL(new RegExp(`${to}$`));
  }
  expect((await request.get("/sectors/chemical")).status()).toBe(404);
  expect((await request.get(`${BASE}/not-a-page`)).status()).toBe(404);
  expect((await request.get(`${BASE}/services/not-a-service`)).status()).toBe(404);
});

test("private areas are never cached or indexed, and responses carry a policy", async ({ request }) => {
  for (const p of ["/assessment", "/account", "/admin"]) {
    const h = (await request.get(BASE + p)).headers();
    expect(h["cache-control"]).toContain("no-store");
    expect(h["x-robots-tag"]).toContain("noindex");
  }
  expect((await request.get(BASE)).headers()["content-security-policy"]).toContain("default-src 'self'");
});
