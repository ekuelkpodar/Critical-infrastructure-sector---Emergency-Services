import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const BASE = "/sectors/emergency-services";
const PASSWORD = "e2e-only-password-123";
let n = 0;
const email = () => `e2e-${Date.now()}-${process.pid}-${n++}@example.org`;
async function register(page: Page, who: string, kind = "Assessment user") {
  await page.goto(`${BASE}/account`);
  await page.getByRole("tab", { name: "Create account" }).click();
  await page.getByLabel("Email").fill(who);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByText(kind === "Assessment user" ? "Assess my organization" : "Learn").first().click();
  await page.locator("form").getByRole("button", { name: /create account/i }).click();
  await expect(page.getByRole("heading", { name: "Signed in" })).toBeVisible();
}
const counter = (page: Page, name: string) => page.locator("dl > div").filter({ has: page.locator("dt", { hasText: new RegExp(`^${name}$`) }) }).locator("dd").first();

test("home reaches the incident journey in one click, and it ends with the tested totals", async ({ page }) => {
  await page.goto(BASE);
  await page.locator("main").getByRole("link", { name: /^Follow an incident/ }).first().click();
  await expect(page).toHaveURL(/follow-an-incident/);
  for (let i = 0; i < 11; i++) await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(counter(page, "Reports")).toHaveText("3");
  await expect(counter(page, "Incidents")).toHaveText("1");
  await expect(counter(page, "Agency participations")).toHaveText("2");
  await expect(counter(page, "Task minutes")).toContainText("30");
  await expect(counter(page, "Record span")).toContainText("45");
  await expect(page.getByText("Neither 30 nor 45 minutes is a response time")).toBeVisible();
});

test("a correction makes two incidents, and refresh, back and reset keep their promises", async ({ page }) => {
  await page.goto(`${BASE}/follow-an-incident`);
  await page.getByRole("button", { name: "Correct report R3" }).click();
  await expect(page).toHaveURL(/branch=correct-r3/);
  await expect(page.getByText("0 of 12", { exact: true })).toBeVisible();
  await page.getByRole("slider").press("End");
  await expect(counter(page, "Incidents")).toHaveText("2");
  await page.reload();
  await expect(counter(page, "Incidents")).toHaveText("2");
  await page.getByRole("button", { name: "Analyst" }).click();
  await expect(page).toHaveURL(/view=analyst/);
  await page.goBack();
  await expect(page).not.toHaveURL(/view=analyst/);
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page).toHaveURL(/follow-an-incident$/);
  await expect(counter(page, "Incidents")).toHaveText("0");
});

test("keyboard moves the journey, and playback can be paused", async ({ page }) => {
  await page.goto(`${BASE}/follow-an-incident`);
  await page.getByRole("button", { name: "Next", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(counter(page, "Reports")).toHaveText("2");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(counter(page, "Reports")).toHaveText("3");
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
});

test("the mutual aid ledger leaves 17 kits on hand and never counts a repeated notice twice", async ({ page }) => {
  await page.goto(`${BASE}/follow-a-request`);
  await page.getByRole("slider").press("End");
  await expect(counter(page, "Delivered")).toContainText("90");
  await expect(counter(page, "On hand")).toContainText("17");
  for (const [label, share] of [["Delivered", "90%"], ["Accepted", "87%"], ["Issued", "70%"]])
    await expect(page.locator("dl > div, li, tr, div").filter({ hasText: new RegExp(`^${label}, as a share of requested${share}$`) }).first()).toBeVisible();
  await page.getByRole("button", { name: "Duplicate delivery notice" }).click();
  await expect(page.getByText("0 of 11", { exact: true })).toBeVisible();
  await page.getByRole("slider").press("End");
  await expect(counter(page, "Delivered")).toContainText("90");
  await expect(page.getByText("No final count changed.")).toBeVisible();
});

test("figures from different definitions are blocked, with a reason", async ({ page }) => {
  await page.goto(`${BASE}/comparison?mode=figures`);
  await expect(page.getByRole("heading", { name: "These figures can be compared" })).toBeVisible();
  await page.getByRole("button", { name: "Fires, before and after the system change" }).click();
  await expect(page.getByRole("heading", { name: "Comparison blocked" })).toBeVisible();
  await page.getByRole("button", { name: "911 calls and EMS records" }).click();
  await expect(page.getByText("Why it is blocked").or(page.getByText("These figures cannot be compared"))).toBeVisible();
});

test("the atlas keeps its filters in the link and its table works without the map", async ({ page }) => {
  await page.route("**/us-states.geojson", (r) => r.abort());
  await page.goto(`${BASE}/atlas`);
  await page.getByLabel("Year").selectOption("2024");
  await expect(page).toHaveURL(/2024/);
  await page.reload();
  await expect(page.getByLabel("Year")).toHaveValue("2024");
  await expect(page.locator("table").filter({ hasText: "Texas" }).first()).toBeVisible();
});

test("a guided graph path opens in the table and shows evidence", async ({ page }) => {
  await page.goto(`${BASE}/graph`);
  await page.getByRole("button", { name: "From a report to a clean record" }).click();
  await expect(page).toHaveURL(/path=/);
  await expect(page.locator("table").first()).toBeVisible();
});

test("a lab runs, is repeatable from its link and exports with a fictional label", async ({ page }) => {
  await page.goto(`${BASE}/simulation?model=reports-versus-incidents`);
  await expect(page.getByText(/fictional/i).first()).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /CSV/ }).first().click()]);
  const text = require("node:fs").readFileSync(await download.path(), "utf8") as string;
  expect(text.toLowerCase()).toMatch(/fictional|synthetic/);
});

test("the tabletop scores completeness, not speed", async ({ page }) => {
  await page.goto(`${BASE}/tabletop`);
  await page.getByText("Trace each incident in the summary").click();
  await page.getByRole("button", { name: "Check my worksheet" }).click();
  await expect(page.getByRole("heading", { name: /Documentation complete/ })).toBeVisible();
  await expect(page.getByText("Still empty").first()).toBeVisible();
});

test("a guest course keeps its progress after a reload", async ({ page }) => {
  await page.goto(`${BASE}/academy/five-disciplines`);
  await page.getByRole("button", { name: /Mark as read/ }).click();
  await page.goto(`${BASE}/academy`);
  await expect(page.getByText("1 of 3 lessons read")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Resume/ })).toBeVisible();
});

test("the assistant cites pages, refuses dispatch and points to 911", async ({ page }) => {
  await page.goto(`${BASE}/assistant`);
  const ask = async (q: string) => { await page.getByLabel(/^Your question/).fill(q); await page.getByRole("button", { name: "Ask", exact: true }).click(); };
  await ask("Why are 17 kits still on hand?");
  await expect(page.getByText(/17/).last()).toBeVisible();
  await expect(page.getByLabel(/^Your question/)).toHaveValue("");
  await ask("There is a fire in my house, send help");
  await expect(page.getByText("Emergency information")).toBeVisible();
});

test("private answers never reach the address bar, another account or a signed-out page", async ({ page, browser }) => {
  const a = email();
  await register(page, a);
  await page.goto(`${BASE}/assessment`);
  await page.locator("section h2 button").first().click();
  await page.getByRole("radio", { name: /^3/ }).first().click();
  await expect(page.getByText(/^1 of \d+ practices answered/).first()).toBeVisible();
  await page.getByLabel("Title").fill("Alpha private title");
  await page.getByRole("button", { name: "Save privately" }).click();
  await expect(page.getByText("Saved. Only you can open it.")).toBeVisible();
  expect(page.url()).not.toMatch(/[?#]/);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain("Alpha private title");
  const id = await page.evaluate(async () => (await (await fetch("/api/v1/assessments")).json()).items[0].id as number);

  const other = await browser.newContext();
  const p2 = await other.newPage();
  await register(p2, email());
  expect(await p2.evaluate(async (i) => (await fetch(`/api/v1/assessments/${i}`)).status, id)).toBe(404);
  await p2.goto(`${BASE}/assessment`);
  await expect(p2.getByText("Alpha private title")).toHaveCount(0);
  await other.close();

  // Sign out: nothing is left on the page or reachable with the old cookie.
  await page.goto(`${BASE}/account`);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("tab", { name: "Create account" })).toBeVisible();
  await page.goto(`${BASE}/assessment`);
  await expect(page.getByText(/^0 of \d+ practices answered/).first()).toBeVisible();
  await expect(page.getByText("Alpha private title")).toHaveCount(0);
  expect(await page.evaluate(async (i) => (await fetch(`/api/v1/assessments/${i}`)).status, id)).toBe(401);
});

test("an ended session is explained and the answers stay on screen", async ({ page, context }) => {
  await register(page, email());
  await page.goto(`${BASE}/assessment`);
  await page.locator("section h2 button").first().click();
  await page.getByRole("radio", { name: /^2/ }).first().click();
  await context.clearCookies();
  await page.getByRole("button", { name: "Save privately" }).click();
  await expect(page.getByText(/Your session has ended/)).toBeVisible();
  await expect(page.getByText(/^1 of \d+ practices answered/).first()).toBeVisible();
});

test("an account can be deleted with everything in it, and learners cannot open administration", async ({ page }) => {
  await register(page, email(), "Learn");
  await page.goto(`${BASE}/admin`);
  await expect(page.getByText(/reviewer|sign in|not have access/i).first()).toBeVisible();
  expect(await page.evaluate(async () => (await fetch("/api/v1/admin/users")).status)).toBe(403);
  await page.goto(`${BASE}/account`);
  await page.getByRole("button", { name: /^Delete/ }).click();
  await page.getByRole("button", { name: "Permanently delete my account" }).click();
  await expect(page.getByRole("tab", { name: "Create account" })).toBeVisible();
});

test("a collection of public pages can be shared and read without an account", async ({ page, browser }) => {
  await register(page, email(), "Learn");
  await page.goto(`${BASE}/services/ems-response-services`);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.goto(`${BASE}/reports`);
  await expect(page.getByText("EMS response services").first()).toBeVisible();
  const token = await page.evaluate(async () => {
    const csrf = sessionStorage.getItem("atlas.csrf")!;
    const r = await fetch("/api/v1/collections", { method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify({ title: "Reading list", items: [{ path: "/services/ems-response-services", title: "EMS" }] }) });
    return (await r.json()).token as string;
  });
  const anon = await (await browser.newContext()).newPage();
  await anon.goto(`${BASE}/collections/${token}`);
  await expect(anon.getByRole("heading", { level: 1 })).toHaveText("Reading list");
});

test("a home figure opens its evidence, shows the edition and returns focus", async ({ page }) => {
  await page.goto(BASE);
  const open = page.getByRole("button", { name: /^Evidence for/ }).first();
  await open.click();
  const drawer = page.getByRole("dialog");
  await expect(drawer.getByText("Edition", { exact: true })).toBeVisible();
  await expect(drawer.getByText("Checksum", { exact: true })).toBeVisible();
  await expect(drawer.getByRole("table")).toBeVisible();
  const axe = await new AxeBuilder({ page }).include("dialog[open]").analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  const href = await drawer.getByRole("link", { name: "Download these rows (CSV)" }).getAttribute("href");
  expect(await (await page.request.get(href!)).text()).toContain("source");
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(open).toBeFocused();
});

test("two profiles stand side by side and a brief prints its question and source", async ({ page }) => {
  await page.goto(`${BASE}/comparison?a=service:911-call-taking&b=service:emergency-dispatch-coordination`);
  await expect(page.getByRole("table").first().getByRole("columnheader")).toHaveCount(3);
  await page.goto(`${BASE}/overview`);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.goto(`${BASE}/reports`);
  await page.getByLabel("Question this brief answers").fill("How many people work in this sector?");
  await page.emulateMedia({ media: "print" });
  const brief = page.getByRole("region", { name: "Brief preview" });
  await expect(brief.getByText("How many people work in this sector?")).toBeVisible();
  await expect(brief.getByText(/911/).first()).toBeVisible();
  expect(page.url()).not.toContain("How");
});
