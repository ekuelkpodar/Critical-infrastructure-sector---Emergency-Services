// Fixed colour slot and icon for each discipline, so a discipline looks the same on every page.
export const DISCIPLINES = [
  { slug: "law-enforcement", name: "Law enforcement", short: "Law enforcement", slot: 0, icon: "Landmark" },
  { slug: "fire-rescue", name: "Fire and rescue", short: "Fire and rescue", slot: 1, icon: "Flame" },
  { slug: "emergency-medical-services", name: "Emergency medical services", short: "EMS", slot: 2, icon: "HeartPulse" },
  { slug: "emergency-management", name: "Emergency management", short: "Emergency mgmt.", slot: 6, icon: "ClipboardList" },
  { slug: "public-works", name: "Public works", short: "Public works", slot: 3, icon: "HardHat" },
] as const;
export const disciplineName = (slug: string) => DISCIPLINES.find((d) => d.slug === slug)?.name ?? slug.replace(/-/g, " ");
export const DISCIPLINE_FACET = { key: "disciplines", label: "Discipline", values: DISCIPLINES.map((d) => ({ value: d.slug as string, label: d.short as string })) };

/** Which discipline a statistical group belongs to. Broad groups are listed under each discipline they touch. */
export function disciplinesOfEntity(metric: string, entity: string): string[] {
  if (/police|922120|agency_type|law-enforcement/.test(`${metric} ${entity}`) || entity === "program:cops") return ["law-enforcement"];
  if (/function:fire|922160|discipline:fire|response_type|program:(afg|safer)/.test(entity)) return ["fire-rescue"];
  if (/62191|emergency-medical/.test(entity)) return ["emergency-medical-services"];
  if (/declaration|program:(empg|hsgp|public-assistance)/.test(entity)) return ["emergency-management"];
  if (/highways|sewerage|solid-waste/.test(entity)) return ["public-works"];
  return DISCIPLINES.map((d) => d.slug);
}
/** What kind of work arrangement a figure counts. Volunteers are in none of the loaded series. */
export function workforceModelOf(metric: string): "sworn" | "paid" | "none" {
  if (metric === "law-enforcement-sworn-officers") return "sworn";
  return /employ|pay|fte|headcount/.test(metric) ? "paid" : "none";
}

/** Services that a published series can be filtered by. */
export const SERVICE_FILTERS: { value: string; label: string; test: RegExp }[] = [
  { value: "911", label: "911 services", test: /911-call|ng911/ }, { value: "police", label: "Police protection", test: /police|922120|law-enforcement|program:cops/ },
  { value: "fire", label: "Fire protection", test: /function:fire|922160|discipline:fire-rescue|response_type|program:(afg|safer)/ }, { value: "ems", label: "Ambulance and EMS", test: /62191|discipline:emergency-medical/ },
  { value: "coordination", label: "Declarations and assistance", test: /declaration|program:(empg|hsgp|public-assistance)/ }, { value: "highways", label: "Highways", test: /highways/ },
  { value: "sewerage", label: "Sewerage", test: /sewerage/ }, { value: "solid-waste", label: "Solid waste", test: /solid-waste/ },
];
export function matchesFilter(metric: string, entity: string, f: { discipline?: string; service?: string; model?: string }): boolean {
  if (f.discipline && !disciplinesOfEntity(metric, entity).includes(f.discipline)) return false;
  if (f.service && !SERVICE_FILTERS.find((s) => s.value === f.service)?.test.test(`${metric} ${entity}`)) return false;
  return !f.model || workforceModelOf(metric) === f.model;
}
export const TOPICS: Record<string, string> = { activity: "Activity", workforce: "Workforce", finance: "Money", preparedness: "Declarations", population: "Population" };
