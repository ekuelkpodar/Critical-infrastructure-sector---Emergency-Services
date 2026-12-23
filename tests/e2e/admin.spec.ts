import { expect, test } from "@playwright/test";

// Retracts a record and corrects another, so it runs only against a throwaway database whose API was started with
// ATLAS_BOOTSTRAP_ADMIN_EMAIL equal to ATLAS_E2E_ADMIN_EMAIL.
const ADMIN = process.env.ATLAS_E2E_ADMIN_EMAIL;
const BASE = "/sectors/emergency-services";

test.skip(!ADMIN, "Set ATLAS_E2E_ADMIN_EMAIL to run this against a throwaway database");

test("an administrator corrects a page, then retracts one from every public surface", async ({ page, request }) => {
  await page.goto(`${BASE}/account`);
  await page.getByRole("tab", { name: "Create account" }).click();
  await page.getByLabel("Email").fill(ADMIN!);
  await page.getByLabel("Password").fill("e2e-only-password-123");
  await page.locator("form").getByRole("button", { name: /create account/i }).click();
  await page.getByRole("link", { name: "Administration" }).last().click();
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
  await page.getByLabel("Record type").selectOption("services");
  const list = page.getByRole("list", { name: "Content records" });
  await expect(list.locator("li a").first()).toHaveAttribute("href", /\/services\//);
  const names = await list.getByRole("listitem").evaluateAll((els) => els.map((e) => e.querySelector("a")?.getAttribute("href")));
  const [first, second, third] = names.filter(Boolean) as string[];
  expect((await request.get(second)).status()).toBe(200);

  const open = async (href: string) => { const li = list.getByRole("listitem").filter({ has: page.locator(`a[href="${href}"]`) }); await li.locator("button").first().click(); return li; };
  let li = await open(first);
  await li.getByLabel("Corrected summary").fill("A corrected summary written by an automated test.");
  await li.getByLabel("Reason").fill("Automated test of the correction path");
  await li.getByRole("button", { name: /correction/i }).click();
  await expect(li.getByLabel("Corrected summary")).toHaveCount(0);   // the form closes once the change is stored
  await page.goto(first);
  await expect(page.getByText("A corrected summary written by an automated test.").first()).toBeVisible();

  await page.goto(`${BASE}/admin`);
  await page.getByLabel("Record type").selectOption("services");
  li = await open(second);
  await expect(li.getByRole("button", { name: /archived/i })).toBeDisabled();
  await li.getByLabel("Reason").fill("Automated test of the retraction path");
  await li.getByRole("button", { name: /archived/i }).click();
  await expect(page.getByText(/: Archived\./)).toBeVisible();
  expect((await request.get(second)).status()).toBe(404);
  li = await open(third);
  await li.getByLabel("Reason").fill("Automated test of the confirmation path");
  await li.getByRole("button", { name: "Confirm my review" }).click();
  await li.getByRole("button", { name: /^Yes, I read it/ }).click();
  await expect(page.getByText(/: review confirmed\./)).toBeVisible();
  const slug = second.split("/").pop()!;
  expect(await (await request.get("/api/v1/graph/export")).text()).not.toContain(`"service:${slug}"`);
});
