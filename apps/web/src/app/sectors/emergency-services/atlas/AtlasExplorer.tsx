"use client";
import { useMemo } from "react";
import type { AtlasRow } from "@atlas/types";
import { Badge, Button, Callout, Card, CardTitle, DataTable, EmptyState, ErrorState, Loading, Select, formatValue, suppressionLabel } from "@atlas/ui";
import { ChoroplethMap, downloadBlob, toCsv } from "@atlas/visualizations";
import { LineChart } from "@/components/charts";
import Link from "@/components/Link";
import { useApi } from "@/lib/client";
import { DISCIPLINES, TOPICS, matchesFilter } from "@/lib/disciplines";
import { useUrlState } from "@/lib/urlstate";

type Layer = { metric: string; name: string; unit: string; domain: string; definition: string; limitations: string | null; per_capita: number | null; share: boolean; periods: string[]; entities: { key: string; label: string }[] };
type Data = { unit: string; period: string; entity: { key: string; label: string }; rows: (AtlasRow & { abbrev?: string; level: string; raw_value: number | null; population: number | null })[]; national: AtlasRow | null; coverage: string | null; blocked_reason: string | null; caveat: string | null; provenance: any; coverage_panel: { areas_with_value: number; areas_listed: number; states: Record<string, number> } };
const VIEWS: Record<string, string> = { absolute: "Total", per_capita: "Per resident", share: "Share of national total" };

export function AtlasExplorer() {
  const [s, set] = useUrlState({ metric: "disaster-declarations", entity: "", period: "", view: "absolute", state: "", discipline: "" });
  const opts = useApi<{ layers: Layer[]; geography: string }>("/atlas/options");
  const layers = (opts.data?.layers ?? []).filter((l) => l.entities.some((e) => matchesFilter(l.metric, e.key, { discipline: s.discipline })));
  const layer = layers.find((l) => l.metric === s.metric) ?? layers[0];
  const entities = (layer?.entities ?? []).filter((e) => matchesFilter(layer!.metric, e.key, { discipline: s.discipline }));
  const entity = entities.find((e) => e.key === s.entity)?.key ?? entities[0]?.key;
  const period = layer ? (layer.periods.includes(s.period) ? s.period : layer.periods[layer.periods.length - 1]) : "";
  const data = useApi<Data>(layer && entity && period ? `/atlas/data?metric=${layer.metric}&entity=${encodeURIComponent(entity)}&period=${encodeURIComponent(period)}&view=${s.view}` : null);
  const region = useApi<any>(s.state ? `/atlas/region/${s.state}` : null);
  const d = data.data, unit = d?.unit ?? layer?.unit ?? "";
  const ranked = useMemo(() => (d ? [...d.rows].filter((r) => r.value !== null).sort((a, b) => (b.value as number) - (a.value as number)) : []), [d]);

  if (opts.loading && !opts.data) return <Loading label="Loading map layers" />;
  if (opts.error || !opts.data) return <ErrorState message={opts.error ?? "No layers available"} onRetry={opts.reload} />;
  const exportCsv = () => d && layer && downloadBlob(`atlas-${layer.metric}-${s.view}-${d.period}.csv`, new Blob([toCsv(
    ["code", "area", "level", "value", "unit", "view", "published_value", "population_used", "status", "source_flag", "period", "group", "metric", "reporting_system", "who_is_counted", "source", "edition", "retrieved"],
    d.rows.map((r) => [r.code, r.name, r.level, r.value, unit, VIEWS[s.view], r.raw_value, r.population, r.value === null ? suppressionLabel(r.suppression_status) : "published", r.quality_flag, d.period, d.entity.label, layer.name, d.provenance?.dataset?.name, d.coverage, d.provenance?.source?.name, d.provenance?.version?.label, d.provenance?.version?.retrieved_at]))], { type: "text/csv" }));

  return (
    <div className="space-y-5">
      <Card className="no-print">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Select label="Discipline" value={s.discipline} onChange={(v) => set({ discipline: v, metric: "", entity: "", period: "" })} options={[{ value: "", label: "All disciplines" }, ...DISCIPLINES.map((x) => ({ value: x.slug as string, label: x.name as string }))]} />
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">Measure
            <select className="w-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-sm font-normal text-fg" value={layer?.metric ?? ""} onChange={(e) => set({ metric: e.target.value, period: "", entity: "", view: "absolute" })}>
              {Object.entries(TOPICS).map(([dom, l]) => { const ls = layers.filter((x) => x.domain === dom); return ls.length ? <optgroup key={dom} label={l}>{ls.map((x) => <option key={x.metric} value={x.metric}>{x.name}</option>)}</optgroup> : null; })}
            </select></label>
          <Select label="Group" value={entity ?? ""} onChange={(v) => set({ entity: v })} options={entities.map((e) => ({ value: e.key, label: e.label }))} />
          <Select label="Year" value={period} onChange={(v) => set({ period: v })} options={(layer?.periods ?? []).map((p) => ({ value: p, label: p }))} />
          <Select label="Show as" value={s.view} onChange={(v) => set({ view: v })} options={Object.entries(VIEWS).filter(([k]) => k === "absolute" || (k === "per_capita" ? layer?.per_capita : layer?.share)).map(([value, label]) => ({ value, label }))} />
        </div>
      </Card>
      {!layer ? <EmptyState title="No state measure for this discipline">State tables that cover it are not loaded. <Link className="link" href="/coverage">See the coverage page.</Link></EmptyState> : <>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardTitle sub={d ? `${d.entity.label} · ${d.period} · ${unit}` : undefined} action={<Button size="sm" onClick={exportCsv} disabled={!d}>Download CSV</Button>}>{layer.name}</CardTitle>
          {data.loading && !d ? <Loading label="Loading map data" rows={2} /> : data.error ? <ErrorState message={data.error} onRetry={data.reload} />
            : d && (d.blocked_reason ? <Callout tone="caution" title="This view is not available">{d.blocked_reason}</Callout>
            : <ChoroplethMap rows={d.rows} unit={unit} title={`${layer.name}, ${d.entity.label}, ${d.period}, ${VIEWS[s.view]}`} selected={s.state || null} onSelect={(code) => set({ state: code === s.state ? "" : code })} />)}
          {d && <div className="mt-2 space-y-1 text-xs text-muted">
            {d.national?.value != null && <p>United States: <span className="num font-medium text-fg">{formatValue(d.national.value, unit)}</span> {unit}.</p>}
            <p>Source: {d.provenance?.source?.publisher}, {d.provenance?.dataset?.name}, edition {d.provenance?.version?.label}. {d.caveat}</p></div>}
        </Card>
        <div className="space-y-5">
          {d && <Card><h2 className="text-base font-semibold">Coverage</h2><p className="mt-1 text-sm"><span className="num font-semibold">{d.coverage_panel.areas_with_value}</span> of <span className="num">{d.coverage_panel.areas_listed}</span> areas have a value.</p>
            <ul className="mt-2 space-y-1 text-sm">{Object.entries(d.coverage_panel.states).map(([k, n]) => <li key={k} className="flex justify-between gap-3"><span className="text-muted">{k === "none" ? "Published value" : suppressionLabel(k)}</span><span className="num">{n}</span></li>)}</ul>
            {d.coverage && <p className="mt-2 text-xs text-muted"><span className="font-medium text-fg">Who is counted: </span>{d.coverage}</p>}</Card>}
          <Card aria-live="polite">
            {!s.state ? (<>
              <CardTitle sub="Ten largest published values. A rank shows size, not quality.">Ranked values</CardTitle>
              {ranked.length ? <ol className="space-y-1 text-sm">{ranked.slice(0, 10).map((r, i) => <li key={r.code}><button type="button" className="flex min-h-6 w-full items-baseline gap-2 rounded px-1 py-0.5 text-left hover:bg-surface-2" onClick={() => set({ state: r.code })}><span className="num w-5 text-xs text-muted">{i + 1}</span><span className="flex-1">{r.name}</span><span className="num font-medium">{formatValue(r.value, unit)}</span></button></li>)}</ol> : <p className="text-sm text-muted">No published values for this selection.</p>}
            </>) : region.loading ? <Loading label="Loading state" rows={2} /> : region.error || !region.data ? <ErrorState message={region.error ?? "Not found"} onRetry={region.reload} /> : <RegionPanel data={region.data} onClose={() => set({ state: "" })} />}
          </Card>
        </div>
      </div>
      {d && !d.blocked_reason && <Card>
        <CardTitle sub="The same values as the map, with DC and territories where the source reports them.">Table</CardTitle>
        <DataTable caption={`${layer.name} by area, ${d.period}, ${VIEWS[s.view]}`} rows={d.rows} pageSize={60} dense initialSort={{ key: "value", dir: "desc" }} columns={[
          { key: "name", header: "Area", cell: (r) => <button type="button" className="link" onClick={() => set({ state: r.code })}>{r.name}</button>, value: (r) => r.name },
          { key: "value", header: unit, align: "right", cell: (r) => r.value === null ? <span className="text-muted">{suppressionLabel(r.suppression_status) || "Not available"}</span> : formatValue(r.value, unit, { compact: false }), value: (r) => r.value },
          ...(s.view !== "absolute" ? [{ key: "raw_value", header: `Published total (${layer.unit})`, align: "right" as const, cell: (r: any) => r.raw_value === null ? "" : formatValue(r.raw_value, layer.unit, { compact: false }), value: (r: any) => r.raw_value }] : []),
          { key: "quality_flag", header: "Source flag" },
        ]} />
      </Card>}
      <Callout title="Reading this map">{layer.definition} {layer.limitations} {opts.data.geography} Gray means that no value is available. It never means zero.</Callout></>}
    </div>
  );
}

function RegionPanel({ data, onClose }: { data: any; onClose: () => void }) {
  const items: any[] = data.items.filter((i: any) => i.latest);
  const trend = items.filter((i) => (i.series ?? []).filter((p: any) => p.value !== null).length > 3).slice(0, 2);
  return (
    <div>
      <div className="mb-2 flex items-start justify-between gap-2"><h2 className="text-base font-semibold">{data.region.name}</h2><Button size="sm" variant="ghost" onClick={onClose}>Back to ranks</Button></div>
      <div className="max-h-96 overflow-y-auto" tabIndex={0} role="region" aria-label={`Published figures for ${data.region.name}`}><dl className="divide-y divide-line text-sm">{items.map(({ latest: o }) => (
        <div key={o.id} className="flex items-baseline justify-between gap-3 py-1.5"><dt className="text-muted">{o.metric.name}<span className="block text-xs">{o.entity.label}, {o.period}</span></dt>
          <dd className="num text-right font-medium">{o.value === null ? <span className="font-normal text-muted">{suppressionLabel(o.suppression_status) || "Not available"}</span> : <>{formatValue(o.value, o.unit)}{o.unit !== "USD" && <span className="block text-xs font-normal text-muted">{o.unit}</span>}</>}</dd></div>))}</dl></div>
      {trend.map((h) => <div key={h.latest.id} className="mt-4"><LineChart title={`${h.latest.metric.name}, ${h.latest.entity.label}, ${data.region.name}`} unit={h.latest.unit} height={150} source={h.latest.source?.publisher} series={[{ name: h.latest.entity.label, data: h.series.map((p: any) => [p.period, p.value]) }]} /></div>)}
      <p className="mt-3"><Badge>Not a rating</Badge> <span className="text-xs text-muted">Each figure has its own year and source.</span></p>
    </div>
  );
}
