// One place knows where this sector lives. API routes and content links stay sector-relative ("/services/x");
// `withBase` adds the prefix for the browser and `stripBase` removes it again for the API, bookmarks and collections.
export const SECTOR = "emergency-services";
export const BASE = `/sectors/${SECTOR}`;

/** Other identifiers that resolve to this sector. They redirect; they never create a second copy of a record. */
export const SECTOR_ALIASES = ["07", "7", "sector-07", "emergency", "emergency-services-sector", "ess"];

export function withBase(href: string): string {
  if (!href.startsWith("/") || href.startsWith("//") || /^\/(sectors|api)(\/|$)/.test(href)) return href;
  return href === "/" ? BASE : `${BASE}${href}`;
}
export function stripBase(path: string): string {
  if (path === BASE) return "/";
  return path.startsWith(`${BASE}/`) || path.startsWith(`${BASE}?`) ? path.slice(BASE.length) : path;
}
/** Where an address outside the canonical base should go, or null when it is not ours. */
export function resolveAlias(segments: string[], known: (section: string) => boolean): string | null {
  if (segments[0] === "sectors") {
    if (segments.length === 1) return BASE;
    if (!SECTOR_ALIASES.includes(segments[1])) return null;
    return [BASE, ...segments.slice(2)].join("/");
  }
  return known(segments[0]) ? `${BASE}/${segments.join("/")}` : null;
}
