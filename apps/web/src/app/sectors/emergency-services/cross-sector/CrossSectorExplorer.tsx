"use client";
import { Badge, Callout, Card, CardTitle, DefinitionList, EmptyState, SourceList, cx } from "@atlas/ui";
import { SankeyChart } from "@/components/charts";
import { BulletList } from "@/components/content";
import { useUrlState } from "@/lib/urlstate";

type Rel = { strength: string; strength_rationale: string; provides: string[]; receives: string[]; scope: string; uncertainty: string; evidence: string; continuity_practices: string[]; statistical_note: string | null; link_kind: string; confidence: string; sources: any[] };
type Sector = { slug: string; name: string; srma: string; relationship: Rel };
const chip = (on: boolean) => cx("min-h-6 rounded-full border px-2.5 py-1 text-xs font-medium", on ? "border-transparent bg-accent text-accent-fg" : "border-line bg-surface text-muted hover:text-fg");

export function CrossSectorExplorer({ sectors }: { sectors: Sector[] }) {
  const [s, set] = useUrlState({ sector: "" });
  const sel = sectors.find((x) => x.slug === s.sector) ?? null;
  const nodes = [{ name: "es", label: "Emergency services", depth: 1, slot: 0 }];
  const links: any[] = [];
  for (const x of sel ? [sel] : sectors) {
    if (x.relationship.receives.length) { nodes.push({ name: `in:${x.slug}`, label: x.name, depth: 0, slot: 2 }); links.push({ source: `in:${x.slug}`, target: "es", value: 1, sourceLabel: x.name, targetLabel: "Emergency services", label: x.relationship.receives.join("; ") }); }
    if (x.relationship.provides.length) { nodes.push({ name: `out:${x.slug}`, label: x.name, depth: 2, slot: 1 }); links.push({ source: "es", target: `out:${x.slug}`, value: 1, sourceLabel: "Emergency services", targetLabel: x.name, label: x.relationship.provides.join("; ") }); }
  }
  const pick = (slug: string) => set({ sector: slug === s.sector ? "" : slug });
  const r = sel?.relationship;
  return (
    <div className="space-y-5">
      <div role="group" aria-label="Choose a sector" className="no-print flex flex-wrap gap-1.5"><button type="button" aria-pressed={!sel} onClick={() => set({ sector: "" })} className={chip(!sel)}>All sectors</button>{sectors.map((x) => <button key={x.slug} type="button" aria-pressed={sel?.slug === x.slug} onClick={() => pick(x.slug)} className={chip(sel?.slug === x.slug)}>{x.name}</button>)}</div>
      {s.sector && !sel && <EmptyState title="Unknown sector">No sector has the identifier “{s.sector}”. Choose one above.</EmptyState>}
      {sel && r && <Card>
        <CardTitle sub={`Federal lead (sector risk management agency): ${sel.srma}`}>Emergency services and {sel.name}</CardTitle>
        <div className="mb-3 flex flex-wrap gap-1.5"><Badge tone="accent">Strength: {r.strength}</Badge><Badge>{r.link_kind === "inferred" ? "Editorial inference" : r.link_kind}</Badge><Badge>Confidence: {r.confidence}</Badge></div>
        <div className="grid gap-5 md:grid-cols-2"><div><h3 className="mb-1.5 font-semibold">Emergency services provide</h3><BulletList items={r.provides} /></div><div><h3 className="mb-1.5 font-semibold">Emergency services receive</h3><BulletList items={r.receives} /></div></div>
        <div className="mt-4"><DefinitionList items={[["Why this strength", r.strength_rationale], ["Scope", r.scope], ["Evidence", r.evidence], ["Uncertainty", r.uncertainty], ["Counting note", r.statistical_note]]} /></div>
        <h3 className="mb-1.5 mt-4 font-semibold">Practices that keep service going</h3><BulletList items={r.continuity_practices} />
        <div className="mt-4 border-t border-line pt-3"><SourceList sources={r.sources} /></div></Card>}
      <Card><CardTitle sub="Left: what emergency services receive. Right: what they provide. All bands have the same width because no quantity is measured.">{sel ? `Exchange with ${sel.name}` : "Both directions at a glance"}</CardTitle>
        <SankeyChart title={sel ? `Exchange between emergency services and ${sel.name}` : "Emergency services and fifteen other sectors"} nodes={nodes} links={links} height={sel ? 200 : 560}
          onSelect={(kind, id) => { const slug = (kind === "edge" ? id.split(">").find((p) => p !== "es") ?? "" : id).replace(/^(in|out):/, ""); if (slug && slug !== "es") set({ sector: slug }); }} /></Card>
      <Card><CardTitle sub="Every sector, in words.">Matrix</CardTitle>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Cross-sector matrix"><table className="w-full min-w-[760px] text-sm"><caption className="sr-only">What emergency services provide to and receive from fifteen sectors</caption><thead className="text-left text-xs text-muted"><tr>{["Sector", "Strength", "Provide", "Receive"].map((h) => <th key={h} scope="col" className="py-2 pr-3">{h}</th>)}</tr></thead>
          <tbody>{sectors.map((x) => <tr key={x.slug} className="border-t border-line align-top"><th scope="row" className="py-2 pr-3 text-left font-medium"><button type="button" className="link text-left" onClick={() => pick(x.slug)}>{x.name}</button></th><td className="py-2 pr-3">{x.relationship.strength}</td><td className="py-2 pr-3">{x.relationship.provides.join("; ")}</td><td className="py-2">{x.relationship.receives.join("; ")}</td></tr>)}</tbody></table></div></Card>
      <Callout title="Transport is not hospital care">Emergency medical services treat and move people before they reach a hospital. Hospital care belongs to the Healthcare and Public Health sector. A person moved by ambulance and then admitted appears in both systems, so their counts are never added.</Callout>
    </div>
  );
}
