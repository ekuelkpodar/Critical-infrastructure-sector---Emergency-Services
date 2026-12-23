// Capture the documentation screenshots from the locally running app:  node scripts/capture-screenshots.mjs [name ...]
// Needs the API and the web app running. Set ATLAS_CHROMIUM_PATH to use a browser that is already installed.
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const BASE = `${process.env.ATLAS_E2E_URL ?? "http://localhost:3000"}/sectors/emergency-services`;
const OUT = new URL("../docs/screenshots/", import.meta.url).pathname;
const PHONE = { width: 390, height: 844 };
const end = async (page) => { await page.getByRole("slider").press("End"); await page.waitForTimeout(600); };
// name, path, theme, action before the shot, viewport, element to bring to the top
const SHOTS = [
  ["home", "", "light"],
  ["overview", "/overview", "light"],
  ["follow-an-incident", "/follow-an-incident?view=analyst", "light", end, null, '[aria-label="Playback"], section:has(input[type=range])'],
  ["follow-a-request", "/follow-a-request", "light", end, null, '[aria-label="Playback"], section:has(input[type=range])'],
  ["state-atlas", "/atlas", "light", null, null, "main form, main select"],
  ["service-profile", "/services/ems-response-services", "light", null, null, 'section:has(h2:text("Five layers"))'],
  ["knowledge-graph", "/graph?path=report-to-reconciliation", "light", async (p) => { await p.waitForTimeout(3000); }, null, 'section:has(canvas)'],
  ["cyber-defense", "/cyber-defense", "light"],
  ["assessment-demo", "/assessment", "light", async (p) => { await p.getByRole("button", { name: "County emergency office" }).click(); await p.waitForTimeout(1200); }, null, `section:has(h2:text("Example profile"))`],
  ["simulation-lab", "/simulation?model=documentation-backlog", "light", null, null, `main section:has([role="img"])`],
  ["academy", "/academy/five-disciplines", "light"],
  ["evidence-drawer", "", "light", async (p) => { await p.getByRole("button", { name: /^Evidence for/ }).nth(1).click(); await p.getByRole("dialog").getByRole("table").waitFor(); }],
  ["mobile", "/follow-an-incident", "light", null, PHONE],
  ["mobile-dark", "", "dark", null, PHONE],
  ["dark", "/fire-rescue", "dark"],
  ["dark-home", "", "dark", null, null, 'section:has(h2:text("Major disaster declarations by state"))'],
];

mkdirSync(OUT, { recursive: true });
const dies = (r, p) => { if (!r || r.status() !== 200) throw new Error(`${p} answered ${r?.status()}`); };
const only = process.argv.slice(2);
const browser = await chromium.launch(process.env.ATLAS_CHROMIUM_PATH ? { executablePath: process.env.ATLAS_CHROMIUM_PATH } : {});
async function shoot([name, path, theme, act, viewport, focus]) {
  const ctx = await browser.newContext({ viewport: viewport ?? { width: 1360, height: 850 }, deviceScaleFactor: 2, colorScheme: theme });
  await ctx.addInitScript((t) => { localStorage.setItem("atlas.theme", t); }, theme);
  const page = await ctx.newPage();
  dies(await page.goto(BASE + path, { waitUntil: "networkidle" }), path);
  await page.locator("h1").first().waitFor();
  if (act) await act(page);
  if (focus) await page.locator(focus).first().evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 90));
  await page.waitForTimeout(1500);   // charts, map and graph settle
  await page.screenshot({ path: `${OUT}${name}.png` });
  console.log("saved", name);
  await ctx.close();
}
const todo = SHOTS.filter(([n]) => !only.length || only.includes(n));
await Promise.all([0, 1, 2].map(async () => { for (let s; (s = todo.shift());) await shoot(s); }));
await browser.close();
