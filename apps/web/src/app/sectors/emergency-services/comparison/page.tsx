import type { Metadata } from "next";
import { Suspense } from "react";
import { Callout, Card, CardTitle, Loading, cx } from "@atlas/ui";
import Link from "@/components/Link";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { Labelled, getDetail, getList } from "@/components/content";
import { api } from "@/lib/api";
import { DISCIPLINES } from "@/lib/disciplines";
import { FigurePicker, PairPicker } from "./Pickers";

export const metadata: Metadata = { title: "Comparison", description: "Compare the five disciplines, two profiles or two published figures. Figures that cannot be compared are blocked, with a reason." };
const TABLE: Record<string, string> = { discipline: "disciplines", service: "services", role: "workforce_roles", equipment: "equipment_categories", technology: "technologies", archetype: "archetypes" };
const LABEL: Record<string, string> = { mission: "Mission", organizational_models: "How it is organized", counting_terms: "What is counted", workforce: "Workforce", technology: "Technology", dependencies: "Depends on", continuity: "Continuity", boundaries: "Limits", purpose: "Purpose", organizational_context: "Where it sits", inputs: "What goes in", outputs: "What comes out", units: "Units", workforce_categories: "People", governance: "Governance", lifecycle: "Lifecycle", interoperability: "Exchange", privacy: "Privacy", safety: "Safety", resilience: "Resilience", standards: "Standards", limits: "Limits" };
const D_ROWS = ["mission", "organizational_models", "counting_terms", "workforce", "technology", "dependencies", "continuity"];
const P_ROWS = ["purpose", "organizational_context", "inputs", "outputs", "units", "workforce_categories", "governance", "lifecycle", "interoperability", "privacy", "safety", "resilience", "standards", "limits"];
const Cell = ({ v }: { v: any }) => Array.isArray(v) ? <ul className="list-disc space-y-1 pl-4">{v.map((t, i) => <li key={i}><Labelled text={String(t)} /></li>)}</ul> : v ? <>{String(v)}</> : <span className="text-muted">Not described</span>;
function Matrix({ caption, cols, rows, min }: { caption: string; cols: any[]; rows: string[]; min: number }) {
  return <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={caption}><table className="w-full text-sm" style={{ minWidth: min }}><caption className="sr-only">{caption}</caption><thead><tr><th scope="col" className="w-32 py-2 pr-3 text-left text-xs text-muted">Topic</th>{cols.map((c) => <th key={c.key ?? c.slug} scope="col" className="py-2 pr-4 text-left align-bottom"><Link className="link" href={c.route}>{c.name}</Link></th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r} className="border-t border-line align-top"><th scope="row" className="py-3 pr-3 text-left font-medium">{LABEL[r]}</th>{cols.map((c) => <td key={c.key ?? c.slug} className="py-3 pr-4"><Cell v={c.details[r]} /></td>)}</tr>)}</tbody></table></div>;
}
const find = async (key?: string) => { const [p, s] = (key ?? "").split(":"); return TABLE[p] && s ? getDetail(TABLE[p], s) : null; };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const mode = q.mode === "figures" || q.mode === "profiles" ? q.mode : q.a || q.b ? "profiles" : "disciplines";
  const tab = (m: string, l: string) => <Link key={m} href={m === "disciplines" ? "/comparison" : `/comparison?mode=${m}`} aria-current={mode === m ? "page" : undefined} className={cx("rounded-md px-3 py-1.5 text-sm font-medium", mode === m ? "bg-accent text-accent-fg" : "border border-line bg-surface")}>{l}</Link>;
  return (
    <div className="space-y-5">
      <PageHeader title="Comparison" question="How do two disciplines, profiles or figures differ?" crumbs={crumbsFor("/comparison")} description="Compare descriptions side by side, or test whether two published figures can be compared at all." />
      <nav aria-label="What to compare" className="no-print flex flex-wrap gap-2">{tab("disciplines", "Five disciplines")}{tab("profiles", "Two profiles")}{tab("figures", "Two figures")}</nav>
      {mode === "disciplines" && <Disciplines />}
      {mode === "profiles" && <Profiles a={q.a} b={q.b} />}
      {mode === "figures" && <Suspense fallback={<Loading />}><Figures /></Suspense>}
      <NextSteps items={[{ href: "/follow-an-incident", label: "See disciplines work together" }, { href: "/methodology#worked-examples", label: "See worked calculations" }]} />
    </div>
  );
}
async function Disciplines() {
  const cols = (await Promise.all(DISCIPLINES.map((d) => getDetail("disciplines", d.slug)))).filter(Boolean) as any[];
  return <Card><CardTitle sub="Read across a row. On a small screen, scroll the table sideways.">Five disciplines side by side</CardTitle><Matrix caption="Five disciplines compared" cols={cols} rows={D_ROWS} min={1250} /></Card>;
}
async function Profiles({ a, b }: { a?: string; b?: string }) {
  const lists = await Promise.all(Object.entries(TABLE).map(async ([p, t]) => (await getList(t)).items.map((i) => ({ value: `${p}:${i.slug}`, label: i.name, group: p }))));
  const [ra, rb] = await Promise.all([find(a ?? "service:ems-response-services"), find(b ?? (a?.startsWith("discipline:") ? (a === "discipline:fire-rescue" ? "discipline:emergency-medical-services" : "discipline:fire-rescue") : "service:fire-based-ems"))]);
  const cols = [ra, rb].filter(Boolean) as any[], disc = cols.length === 2 && cols.every((c) => c.key.startsWith("discipline:"));
  const mixed = cols.length === 2 && cols[0].key.split(":")[0] !== cols[1].key.split(":")[0];
  return <><Suspense fallback={<Loading />}><PairPicker options={lists.flat()} a={ra?.key ?? ""} b={rb?.key ?? ""} /></Suspense>
    {cols.length < 2 ? <Callout tone="caution" title="Choose two profiles">One of the identifiers in the address was not found.</Callout> : <>{mixed && <Callout title="Two different kinds of record">These profiles describe different kinds of things. The rows still line up, but read them as context and not as alternatives.</Callout>}<Card><CardTitle sub="Same headings for both, so gaps are easy to see.">{cols[0].name} and {cols[1].name}</CardTitle><Matrix caption={`${cols[0].name} compared with ${cols[1].name}`} cols={cols} rows={disc ? D_ROWS : P_ROWS} min={640} /></Card></>}</>;
}
async function Figures() {
  const [m, o] = await Promise.all([api<any>("/metrics"), api<any>("/atlas/options")]);
  return <FigurePicker metrics={m.metrics.filter((x: any) => x.observations > 0)} regions={o.regions} />;
}
