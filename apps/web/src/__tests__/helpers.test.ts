import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { formatCompact, formatPeriod, formatValue, suppressionLabel } from "../../../../packages/ui/src/format";
import { classBreaks, classIndex } from "../../../../packages/visualizations/src/ChoroplethMap";
import { inkOn } from "../../../../packages/visualizations/src/options";
import { toCsv } from "../../../../packages/visualizations/src/theme";
import { isLibrary } from "../lib/library";
import { stripBase, withBase } from "../lib/routes";
import { DISCIPLINES } from "../lib/disciplines";
import { decodeParams, encodeParams, type Model } from "../components/SimRun";
import { EXTRA_LINKS, NAV, findModule } from "../lib/nav";

describe("formatValue", () => {
  it("renders missing values as a dash, never as zero", () => {
    expect(formatValue(null)).toBe("—");
    expect(formatValue(undefined, "USD")).toBe("—");
    expect(formatValue(0)).toBe("0");
  });
  it("formats currency, percentages and large counts", () => {
    expect(formatValue(901_000_000_000, "USD")).toBe("$901 billion");
    expect(formatValue(10.2, "percent")).toBe("10.2%");
    expect(formatValue(10.2, "percent", { signed: true })).toBe("+10.2%");
    expect(formatValue(-1.7, "percent")).toBe("-1.7%");
    expect(formatValue(14961, "establishments")).toBe("14,961");
    expect(formatCompact(423_600_000)).toBe("423.6 million");
  });
  it("keeps each observation's own reporting period readable", () => {
    expect(formatPeriod("2026-10")).toBe("Oct 2026");
    expect(formatPeriod("2017/2022", "interval")).toBe("2017 to 2022");
    expect(formatPeriod("2023")).toBe("2023");
  });
  it("explains why a value is missing", () => {
    expect(suppressionLabel("suppressed_by_source")).toMatch(/source/i);
    expect(suppressionLabel("suppressed_by_platform")).toMatch(/small cell/i);
    expect(suppressionLabel("none")).toBe("");
  });
});

describe("choropleth classes", () => {
  it("builds increasing quantile breaks and ignores non-finite values", () => {
    const b = classBreaks([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, NaN, Infinity], false);
    expect(b.length).toBeGreaterThan(0);
    expect([...b].sort((x, y) => x - y)).toEqual(b);
    expect(new Set(b).size).toBe(b.length);
    expect(classIndex(1, b)).toBe(0);
    expect(classIndex(10, b)).toBe(b.length);
  });
  it("collapses duplicate breaks when most values are equal", () => {
    expect(classBreaks([0, 0, 0, 0, 0, 0, 0, 5], false).length).toBeLessThanOrEqual(1);
    expect(classBreaks([], false)).toEqual([]);
  });
  it("uses breaks symmetric around zero for change maps", () => {
    const b = classBreaks([-30, -12, -4, -1, 0, 2, 5, 9, 14, 40], true);
    expect(b).toHaveLength(4);
    expect(b[0]).toBe(-b[3]);
    expect(b[1]).toBe(-b[2]);
    expect(classIndex(0, b)).toBe(2);
  });
});

describe("chart helpers", () => {
  it("chooses readable ink for light and dark fills", () => {
    expect(inkOn("#f2a600")).toBe("#0b1a30");
    expect(inkOn("#0e3d7e")).toBe("#ffffff");
  });
  it("escapes CSV cells and leaves missing values empty", () => {
    expect(toCsv(["a", "b"], [["x,y", null], ['say "hi"', 0]])).toBe('a,b\n"x,y",\n"say ""hi""",0');
  });
});

describe("navigation", () => {
  const modules = NAV.flatMap((g) => g.modules);
  const app = fileURLToPath(new URL("../app/sectors/emergency-services", import.meta.url));
  it("has a public group for every area and no duplicate routes", () => {
    expect(NAV.map((g) => g.title)).toEqual(expect.arrayContaining(["Explore", "Disciplines", "Services", "Intelligence", "Protection", "Practice", "Learn", "Evidence"]));
    expect(new Set(modules.map((m) => m.href)).size).toBe(modules.length);
  });
  it("links only to routes that exist", () => {
    for (const m of [...modules, ...EXTRA_LINKS]) {
      const [section, slug] = m.href.slice(1).split("/");
      const fixed = existsSync(`${app}/${m.href === "/" ? "" : m.href.slice(1) + "/"}page.tsx`);
      expect(fixed || DISCIPLINES.some((d) => d.slug === section) || (isLibrary(section) && (slug === undefined || slug.length > 0)), m.href).toBe(true);
    }
  });
  it("resolves detail pages to their module", () => {
    expect(findModule("/public-works")?.module.href).toBe("/public-works");
    expect(findModule("/services/ems-response-services")?.module.href).toBe("/services");
    expect(findModule("/nope")).toBeNull();
  });
});

describe("sector routes", () => {
  it("adds and removes the canonical prefix without doubling it", () => {
    expect(withBase("/atlas?metric=x")).toBe("/sectors/emergency-services/atlas?metric=x");
    expect(withBase("/")).toBe("/sectors/emergency-services");
    expect(stripBase("/sectors/emergency-services")).toBe("/");
    expect(stripBase("/sectors/emergency-services/atlas")).toBe("/atlas");
    expect(stripBase(withBase("/glossary?term=psap"))).toBe("/glossary?term=psap");
  });
  it("leaves outside links alone", () => { expect(withBase("https://example.org/x")).toBe("https://example.org/x"); });
});

describe("simulation parameters in links", () => {
  it("survive a round trip", () => { 
    const m = { parameters: [{ name: "reports", default: 3, type: "integer", min: 1, max: 20 }, { name: "share", default: 0.5, type: "number", min: 0, max: 1 }] } as unknown as Model;
    const text = encodeParams(m, { reports: 7, share: 0.5 });
    expect(text).toBe("reports:7");
    expect(decodeParams(m, text)).toEqual({ reports: 7, share: 0.5 });
  });
});
