"use client";
import { useMemo } from "react";
import type { ObservationRow } from "@atlas/types";
import { Badge, Button, Callout, Card, CardTitle, EmptyState, ErrorState, Loading, Select, buttonClass, cx } from "@atlas/ui";
import { useApi } from "@/lib/client";
import { DISCIPLINES, SERVICE_FILTERS, TOPICS, matchesFilter } from "@/lib/disciplines";
import { useUrlState } from "@/lib/urlstate";
import { BarChart, LineChart } from "./charts";
import Link from "./Link";
import { ObsTable } from "./tables";

type Metric = { slug: string; name: string; definition: string; unit: string; domain: string; methodology: string | null; limitations: string | null; observations: number; entities: { key: string; label: string }[]; levels: string[]; periods: string[]; datasets?: string[]; break: { at: string; label: string; explanation: string } | null };
type Obs = { count: number; truncated: boolean; rows: ObservationRow[]; provenance: Record<string, any> };
type Region = { code: string; name: string };
const MAX_SERIES = 6;
const isPartial = (r: ObservationRow) => /partial/.test(r.quality_flag ?? "") || /[–(]/.test(r.period);

/** Explore published observations for one measure and one area. Datasets are never mixed in one chart. */
export function StatExplorer({ regions, sources }: { regions: Region[]; sources: { dataset: string; source: string }[] }) {
  const [s, set] = useUrlState({ metric: "", dataset: "", series: "", entity: "", region: "US", discipline: "", service: "", model: "", topic: "", source: "", from: "" });
  const metrics = useApi<{ metrics: Metric[] }>("/metrics");
  const filters = { discipline: s.discipline, service: s.service, model: s.model };
  const all = useMemo(() => (metrics.data?.metrics ?? []).filter((m) => m.observations > 0), [metrics.data]);
  const avail = all.filter((m) => (!s.topic || m.domain === s.topic) && m.entities.some((e) => matchesFilter(m.slug, e.key, filters)) && (!s.source || !m.datasets || m.datasets.some((d) => sources.find((x) => x.dataset === d)?.source === s.source)));
  const metric = avail.find((m) => m.slug === s.metric) ?? avail.find((m) => m.slug === "fires-estimated") ?? avail[0];
  const hasStates = metric?.levels.some((l) => l !== "nation");
  const region = metric && !hasStates ? "US" : s.region;
  const obs = useApi<Obs>(metric ? `/observations?metric=${metric.slug}&region=${region}&limit=5000` : null);

  const datasets = useMemo(() => Array.from(new Set((obs.data?.rows ?? []).map((r) => r.dataset))), [obs.data]);
  const dataset = datasets.includes(s.dataset) ? s.dataset : datasets[0];
  const rows = (obs.data?.rows ?? []).filter((r) => r.dataset === dataset);
  const entities = useMemo(() => { const m = new Map<string, string>(); for (const r of rows) m.set(r.entity_key, r.entity_label ?? r.entity_key); return [...m.entries()]; }, [obs.data, dataset]); // eslint-disable-line react-hooks/exhaustive-deps
  const offered = metric ? entities.filter(([k]) => matchesFilter(metric.slug, k, filters)) : [];
  const wanted = (s.series || s.entity).split(",").filter((k) => offered.some(([e]) => e === k));
  const active = wanted.length ? wanted : offered.slice(0, 4).map(([k]) => k);
  const allPeriods = Array.from(new Set(rows.filter((r) => active.includes(r.entity_key)).map((r) => r.period))).sort();
  const shown = rows.filter((r) => active.includes(r.entity_key) && (!s.from || !allPeriods.includes(s.from) || r.period >= s.from));
  const periods = allPeriods.filter((p) => !s.from || !allPeriods.includes(s.from) || p >= s.from);
  const partial = Array.from(new Set(shown.filter(isPartial).map((r) => r.period)));
  const full = periods.filter((p) => !partial.includes(p));
  const missing = shown.filter((r) => r.value === null).length;
  const prov = dataset ? obs.data?.provenance[dataset] : null;
  const regionName = region === "US" ? "United States" : regions.find((r) => r.code === region)?.name ?? region;
  const toggle = (k: string) => { const next = active.includes(k) ? active.filter((x) => x !== k) : [...active, k].slice(-MAX_SERIES); set({ series: next.join(","), entity: "" }); };
  const anyFilter = s.discipline || s.service || s.model || s.topic || s.source;

  if (metrics.loading && !metrics.data) return <Loading label="Loading measures" />;
  if (metrics.error) return <ErrorState message={metrics.error} onRetry={metrics.reload} />;
  const src = prov ? `${prov.source.publisher ?? prov.source.name}, ${prov.dataset.name}, edition ${prov.version.label}` : undefined;
  // The colour slot is fixed by the position in the full list, so toggling a series never repaints the others.
  const slotOf = (k: string) => entities.findIndex(([e]) => e === k) % 8;
  const label = (k: string) => entities.find(([e]) => e === k)?.[1] ?? k;
  const reset = { metric: "", series: "", entity: "", dataset: "", from: "" };

  return (
    <div className="space-y-5">
      <Card className="no-print">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select label="Discipline" value={s.discipline} onChange={(v) => set({ ...reset, discipline: v })} options={[{ value: "", label: "All disciplines" }, ...DISCIPLINES.map((d) => ({ value: d.slug as string, label: d.name as string }))]} />
          <Select label="Service" value={s.service} onChange={(v) => set({ ...reset, service: v })} options={[{ value: "", label: "All services" }, ...SERVICE_FILTERS.map(({ value, label }) => ({ value, label }))]} />
          <Select label="Topic" value={s.topic} onChange={(v) => set({ ...reset, topic: v })} options={[{ value: "", label: "All topics" }, ...Object.entries(TOPICS).map(([value, label]) => ({ value, label }))]} />
          <Select label="Workforce model" value={s.model} onChange={(v) => set({ ...reset, model: v })} options={[{ value: "", label: "Any" }, { value: "paid", label: "Paid jobs" }, { value: "sworn", label: "Sworn officers" }, { value: "volunteer", label: "Volunteers" }]} />
          <Select label="Publisher" value={s.source} onChange={(v) => set({ ...reset, source: v })} options={[{ value: "", label: "All publishers" }, ...Array.from(new Set(sources.map((x) => x.source))).sort().map((x) => ({ value: x, label: x }))]} />
          {metric && <Select label="Measure" value={metric.slug} onChange={(v) => set({ ...reset, metric: v })} options={avail.map((m) => ({ value: m.slug, label: m.name }))} />}
          {metric && <Select label="Area" value={region} onChange={(v) => set({ region: v })} options={[{ value: "US", label: "United States" }, ...(hasStates ? regions.map((r) => ({ value: r.code, label: r.name })) : [])]} />}
          {allPeriods.length > 2 && <Select label="From year" value={allPeriods.includes(s.from) ? s.from : ""} onChange={(v) => set({ from: v })} options={[{ value: "", label: `First year (${allPeriods[0]})` }, ...allPeriods.slice(1, -1).map((p) => ({ value: p, label: p }))]} />}
          {datasets.length > 1 && <Select label="Dataset (never mixed)" value={dataset} onChange={(v) => set({ dataset: v, series: "" })} options={datasets.map((d) => ({ value: d, label: obs.data?.provenance[d]?.dataset.name ?? d }))} />}
        </div>
        {anyFilter && <div className="mt-3"><Button size="sm" variant="ghost" onClick={() => set({ ...reset, discipline: "", service: "", model: "", topic: "", source: "" })}>Clear filters</Button></div>}
      </Card>
      {!metric ? (s.model === "volunteer"
        ? <EmptyState title="No published volunteer series is loaded">Employment surveys count paid jobs only. This is a gap in the data, not a count of zero. <Link className="link" href="/volunteering">Read what is known about volunteers.</Link></EmptyState>
        : <EmptyState title="No measure matches these filters">Clear one filter and try again.</EmptyState>) : (<>
      <Card>
        <CardTitle sub={`${regionName} · ${periods[0] ?? ""}${periods.length > 1 ? ` to ${periods[periods.length - 1]}` : ""} · ${metric.unit}`}
          action={<><a className={buttonClass("secondary", "sm")} href={`/api/v1/observations?metric=${metric.slug}&region=${region}&dataset=${dataset}&format=csv&limit=5000`} download>Download CSV</a>
            {hasStates && <Link className={buttonClass("secondary", "sm")} href={`/atlas?metric=${metric.slug}${active[0] ? `&entity=${active[0]}` : ""}`}>See by state</Link>}</>}>{metric.name}</CardTitle>
        <p className="mb-3 text-sm text-muted">{metric.definition}</p>
        {offered.length > 1 && (
          <div role="group" aria-label="Series" className="no-print mb-3 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-muted">Series (up to {MAX_SERIES})</span>
            {offered.map(([k, l]) => <button key={k} type="button" aria-pressed={active.includes(k)} onClick={() => toggle(k)} className={cx("min-h-6 rounded-full border px-2.5 py-1 text-xs font-medium", active.includes(k) ? "border-transparent bg-accent text-accent-fg" : "border-line bg-surface text-muted hover:text-fg")}>{l}</button>)}
          </div>
        )}
        {obs.loading && !obs.data ? <Loading rows={2} /> : obs.error ? <ErrorState message={obs.error} onRetry={obs.reload} /> : shown.length === 0 ? <EmptyState title={`No values are loaded for ${regionName}`}>The source did not publish this measure here, or it is not loaded. That does not mean the value is zero.</EmptyState>
          : full.length > 2
            ? <LineChart title={`${metric.name}, ${regionName}`} description={metric.definition} unit={metric.unit} source={src} zeroBased markX={metric.break ? [{ x: metric.break.at, label: metric.break.label }] : undefined}
                series={active.map((k) => ({ name: label(k), slot: slotOf(k), data: shown.filter((r) => r.entity_key === k && !isPartial(r)).map((r) => [r.period, r.value] as [string, number | null]) }))} />
            : <BarChart title={`${metric.name}, ${regionName}`} description={metric.definition} unit={metric.unit} source={src} horizontal labels height={Math.max(160, active.length * 50 + 60)} categories={active.map(label)}
                series={full.map((p, i) => ({ name: p, slot: i, data: active.map((k) => shown.find((r) => r.entity_key === k && r.period === p)?.value ?? null) }))} />}
        {partial.length > 0 && <p className="mt-2 text-xs text-muted">Partial year, listed in the table but not drawn: {partial.join(", ")}.</p>}
        {missing > 0 && <p className="mt-2 text-xs text-muted">{missing} of {shown.length} values are missing or withheld. The table shows the reason for each.</p>}
      </Card>
      {metric.break && <Callout tone="caution" title={`Series break: ${metric.break.label}`}>{metric.break.explanation}</Callout>}
      <Card>
        <CardTitle sub="Each value keeps its own year and source flag. A missing value is labeled and never shown as zero.">Values</CardTitle>
        <ObsTable caption={`${metric.name}, ${regionName}`} rows={[...shown].reverse().map((r) => ({ label: r.entity_label ?? r.entity_key, period: r.period, value: r.value, unit: r.unit, suppression_status: r.suppression_status, quality_flag: r.quality_flag }))} />
      </Card>
      {prov && (
        <Card>
          <CardTitle>Source and limits</CardTitle>
          <div className="grid gap-4 text-sm md:grid-cols-2">
            <div className="space-y-2">
              <p><span className="font-medium">Source: </span><a className="link" href={prov.source.url} target="_blank" rel="noreferrer noopener">{prov.source.name}</a>, {prov.source.publisher}</p>
              <p><span className="font-medium">Edition: </span>{prov.dataset.name}, {prov.version.label}. Data years: {allPeriods[0]}{allPeriods.length > 1 ? ` to ${allPeriods[allPeriods.length - 1]}` : ""}.{prov.version.released && ` Released ${prov.version.released}.`} Retrieved {prov.version.retrieved_at}.</p>
              {prov.dataset.coverage && <p><span className="font-medium">Who is counted: </span>{prov.dataset.coverage}</p>}
              <p className="flex flex-wrap gap-1.5"><Badge>Updates: {prov.dataset.update_frequency ?? "irregular"}</Badge><Badge>{prov.source.license}</Badge></p>
            </div>
            <div className="space-y-2">
              {(prov.dataset.methodology || metric.methodology) && <p><span className="font-medium">Method: </span>{prov.dataset.methodology ?? metric.methodology}</p>}
              <p><span className="font-medium">Limits: </span>{[metric.limitations, prov.dataset.limitations].filter(Boolean).join(" ") || "None recorded."}</p>
            </div>
          </div>
        </Card>
      )}</>)}
    </div>
  );
}
