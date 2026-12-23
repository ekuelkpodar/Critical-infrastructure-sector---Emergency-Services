"use client";
import { useRouter } from "next/navigation";
import { Badge, Callout, Card, CardTitle, ErrorState, Loading, ProvenanceDetails, Select, formatValue, suppressionLabel } from "@atlas/ui";
import { useApi } from "@/lib/client";
import { withBase } from "@/lib/routes";
import { useUrlState } from "@/lib/urlstate";

const GROUP: Record<string, string> = { discipline: "Disciplines", service: "Services", role: "Roles", equipment: "Equipment", technology: "Technology", archetype: "Archetypes" };
export function PairPicker({ options, a, b }: { options: { value: string; label: string; group: string }[]; a: string; b: string }) {
  const router = useRouter();
  const go = (x: string, y: string) => router.push(withBase(`/comparison?a=${x}&b=${y}`), { scroll: false });
  const pick = (label: string, v: string, on: (v: string) => void) => <label className="flex flex-col gap-1 text-xs font-medium text-muted">{label}<select className="w-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-sm font-normal text-fg" value={v} onChange={(e) => on(e.target.value)}>{Object.entries(GROUP).map(([g, l]) => <optgroup key={g} label={l}>{options.filter((o) => o.group === g).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</optgroup>)}</select></label>;
  return <Card className="no-print"><div className="grid gap-3 sm:grid-cols-2">{pick("First profile", a, (v) => go(v, b))}{pick("Second profile", b, (v) => go(a, v))}</div></Card>;
}

type M = { slug: string; name: string; unit: string; entities: { key: string; label: string }[]; periods: string[]; levels: string[] };
const EXAMPLES: [string, string, string][] = [["Fires, 2015 and 2024", "fires-estimated|discipline:fire-rescue|US|2015", "fires-estimated|discipline:fire-rescue|US|2024"], ["Fires, before and after the system change", "fires-estimated|discipline:fire-rescue|US|2024", "fires-estimated|discipline:fire-rescue|US|2026"], ["EMS records, 2024 and 2025", "ems-activation-records|discipline:emergency-medical-services|US|2024", "ems-activation-records|discipline:emergency-medical-services|US|2025"], ["911 calls and EMS records", "reported-911-calls|service:911|US|2022", "ems-activation-records|discipline:emergency-medical-services|US|2023"]];
export function FigurePicker({ metrics, regions }: { metrics: M[]; regions: { code: string; name: string }[] }) {
  const [u, set] = useUrlState({ mode: "disciplines", m1: EXAMPLES[0][1], m2: EXAMPLES[0][2] });
  const r = useApi<any>(`/compare?a=${encodeURIComponent(u.m1)}&b=${encodeURIComponent(u.m2)}`);
  return (
    <div className="space-y-5">
      <Card className="no-print"><p className="mb-1.5 text-xs font-medium text-muted">Examples</p><div className="flex flex-wrap gap-1.5">{EXAMPLES.map(([l, a, b]) => <button key={l} type="button" aria-pressed={u.m1 === a && u.m2 === b} onClick={() => set({ m1: a, m2: b })} className="min-h-6 rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium hover:border-accent aria-pressed:border-transparent aria-pressed:bg-accent aria-pressed:text-accent-fg">{l}</button>)}</div></Card>
      <div className="no-print grid gap-5 lg:grid-cols-2"><Fig title="First figure" v={u.m1} metrics={metrics} regions={regions} on={(v) => set({ m1: v })} /><Fig title="Second figure" v={u.m2} metrics={metrics} regions={regions} on={(v) => set({ m2: v })} /></div>
      <Card aria-live="polite">
        {r.loading && !r.data ? <Loading rows={2} /> : r.error ? <><CardTitle>Comparison blocked</CardTitle><Callout tone="caution" title="These figures cannot be compared">{r.error}</Callout></> : r.data && <>
          <CardTitle>{r.data.result.allowed ? "These figures can be compared" : "Comparison blocked"}</CardTitle>
          <div className="grid gap-4 md:grid-cols-2">{[r.data.a, r.data.b].map((o: any, i: number) => <div key={i} className="rounded-lg border border-line p-4"><p className="text-sm text-muted">{o.metric.name}</p><p className="num mt-1 text-2xl font-semibold">{o.value === null ? suppressionLabel(o.suppression_status) : formatValue(o.value, o.unit)}</p><p className="text-sm">{o.entity.label}, {o.region.name}, {o.period}</p><details className="mt-2 text-sm"><summary className="cursor-pointer text-accent">Source and coverage</summary><div className="mt-2"><ProvenanceDetails o={o} /></div></details></div>)}</div>
          {r.data.result.allowed ? <p className="mt-4 text-lg">Difference: <strong className="num">{formatValue(r.data.result.difference, r.data.a.unit, { signed: true })}</strong>{r.data.result.percent !== null && <> or <strong className="num">{formatValue(r.data.result.percent, "percent", { signed: true })}</strong></>}</p> : <div className="mt-4"><Callout tone="caution" title="Why it is blocked">{r.data.result.reason}</Callout></div>}
          {r.data.result.caveats?.length > 0 && <ul className="mt-3 space-y-1 text-sm">{r.data.result.caveats.map((c: string) => <li key={c}><Badge tone="caution">Take care</Badge> {c}</li>)}</ul>}</>}
      </Card>
    </div>
  );
}
function Fig({ title, v, metrics, regions, on }: { title: string; v: string; metrics: M[]; regions: { code: string; name: string }[]; on: (v: string) => void }) {
  const [ms, e, rg, p] = v.split("|"), m = metrics.find((x) => x.slug === ms) ?? metrics[0], put = (a: string[]) => on(a.join("|"));
  const periods = m.periods.includes(p) || !p ? m.periods : [...m.periods, p];
  return <Card><h2 className="mb-3 font-semibold">{title}</h2><div className="grid gap-3 sm:grid-cols-2">
    <Select label="Measure" value={m.slug} onChange={(x) => { const n = metrics.find((k) => k.slug === x)!; put([x, n.entities[0].key, "US", n.periods[n.periods.length - 1]]); }} options={metrics.map((x) => ({ value: x.slug, label: x.name }))} />
    <Select label="Group" value={e} onChange={(x) => put([m.slug, x, rg, p])} options={m.entities.map((x) => ({ value: x.key, label: x.label }))} />
    <Select label="Area" value={rg} onChange={(x) => put([m.slug, e, x, p])} options={[{ value: "US", label: "United States" }, ...(m.levels.some((l) => l !== "nation") ? regions.map((x) => ({ value: x.code, label: x.name })) : [])]} />
    <Select label="Year" value={p} onChange={(x) => put([m.slug, e, rg, x])} options={periods.map((x) => ({ value: x, label: x }))} /></div></Card>;
}
