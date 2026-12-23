"use client";
import type { ParamValue, SimulationChart, SimulationParam, SimulationRun } from "@atlas/types";
import { Badge, Card, CardTitle, SyntheticBadge, cx, inputClass } from "@atlas/ui";
import { toCsv } from "@atlas/visualizations";
import { BarChart, LineChart } from "./charts";

export const fmt = (v: unknown) => typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : 2 }) : v === true ? "Yes" : v === false ? "No" : v === null || v === undefined ? "Not defined" : String(v);
const BRANCH_LABEL: Record<string, string> = { baseline: "Baseline", "replay-r2": "Report R2 sent twice", "correct-r3": "Report R3 linked to a new incident", "out-of-order": "Records arrive out of order", "conflicting-id": "Two different events share an identifier", "invalid-transition": "A step that is not allowed" };
const SRC = "Fictional model output, Emergency Services Intelligence Atlas";
export type Model = { slug: string; name: string; category: string; summary: string; version: string; details: { question?: string; learning_goal?: string; assumptions?: string[]; how_to_read?: string; limits?: string; try_this?: string }; parameters: SimulationParam[]; intervention: Record<string, ParamValue> };
export const defaults = (m: Model) => Object.fromEntries(m.parameters.map((p) => [p.name, p.default])) as Record<string, ParamValue>;

/** Settings travel in the address as "name:value,name:value", so a run can be shared and repeated. */
export const encodeParams = (m: Model, v: Record<string, ParamValue>) => m.parameters.filter((p) => v[p.name] !== undefined && v[p.name] !== p.default).map((p) => `${p.name}:${v[p.name]}`).join(",");
export function decodeParams(m: Model, text: string): Record<string, ParamValue> {
  const out = defaults(m);
  for (const kv of text.split(",")) {
    const i = kv.indexOf(":"); const p = m.parameters.find((x) => x.name === kv.slice(0, i)); const raw = kv.slice(i + 1);
    if (i < 1 || !p) continue;
    if (p.type === "boolean") out[p.name] = raw === "true";
    else if (p.type === "enum") { if (p.options?.includes(raw)) out[p.name] = raw; }
    else { const n = Number(raw); if (raw !== "" && Number.isFinite(n)) out[p.name] = Math.min(p.maximum ?? n, Math.max(p.minimum ?? n, p.type === "integer" ? Math.round(n) : n)); }
  }
  return out;
}

export function ParamFields({ model, values, onChange, idPrefix = "p", compareTo }: { model: Model; values: Record<string, ParamValue>; onChange: (name: string, v: ParamValue) => void; idPrefix?: string; compareTo?: Record<string, ParamValue> }) {
  return <div className="space-y-3">{model.parameters.map((p) => {
    const id = `${idPrefix}-${p.name}`, v = values[p.name] ?? p.default, diff = compareTo && compareTo[p.name] !== v;
    const title = <>{p.title}{p.unit ? <span className="font-normal text-muted"> ({p.unit})</span> : null}{diff && <Badge tone="accent">Changed</Badge>}</>;
    if (p.type === "boolean") return <label key={p.name} className="flex items-center gap-2 text-sm font-medium"><input id={id} type="checkbox" checked={!!v} onChange={(e) => onChange(p.name, e.target.checked)} />{title}</label>;
    if (p.type === "enum") return <label key={p.name} className="block text-sm font-medium">{title}<select id={id} className={cx(inputClass, "mt-1 font-normal")} value={String(v)} onChange={(e) => onChange(p.name, e.target.value)}>{(p.options ?? []).map((o) => <option key={o} value={o}>{BRANCH_LABEL[o] ?? o.replace(/[-_]/g, " ")}</option>)}</select></label>;
    // A slider over a range of thousands cannot be set precisely, so large ranges get a number field.
    if ((p.maximum ?? 0) > 1000) return <label key={p.name} className="block text-sm font-medium">{title}<input id={id} type="number" className={cx(inputClass, "mt-1 font-normal")} min={p.minimum ?? 0} max={p.maximum ?? undefined} step={1} value={Number(v)} onChange={(e) => onChange(p.name, Math.max(p.minimum ?? 0, Math.min(p.maximum ?? Infinity, Math.round(Number(e.target.value) || 0))))} /></label>;
    const step = p.type === "integer" ? 1 : (p.maximum ?? 1) - (p.minimum ?? 0) <= 2 ? 0.05 : 0.5;
    return <div key={p.name}><label htmlFor={id} className="flex items-baseline justify-between gap-2 text-sm font-medium"><span>{title}</span><span className="num font-normal text-muted">{fmt(v)}</span></label><input id={id} type="range" className="mt-1 h-6 w-full accent-[var(--accent)]" min={p.minimum ?? 0} max={p.maximum ?? 100} step={step} value={Number(v)} onChange={(e) => onChange(p.name, Number(e.target.value))} /></div>;
  })}</div>;
}

export function MetricList({ run }: { run: SimulationRun }) {
  return <dl className="grid gap-x-6 text-sm sm:grid-cols-2">{run.metrics.map((m) => <div key={m.key} className={cx("grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 border-b border-line py-2", m.key === run.headline && "font-semibold")}><dt className={m.key === run.headline ? "" : "text-muted"}>{m.label}</dt><dd className="num text-right">{fmt(m.value)}{m.unit && <span className="ml-1 text-xs font-normal text-muted">{m.unit}</span>}</dd>{m.note && <dd className="col-span-2 mt-0.5 text-xs font-normal text-muted">{m.note}</dd>}</div>)}</dl>;
}
export function RunChart({ c }: { c: SimulationChart }) {
  const common = { title: `${c.title} (fictional)`, source: SRC, unit: c.y_label };
  const x = c.x.map(String);
  return (
    <Card><CardTitle sub={`${c.y_label} by ${c.x_label.toLowerCase()}`}>{c.title} <SyntheticBadge label="Fictional" /></CardTitle>
      {c.kind === "line" ? <LineChart {...common} height={270} zeroBased xName={c.x_label} yName={c.y_label} series={c.series.map((s, i) => ({ name: s.name, slot: i, data: x.map((t, k) => [t, s.data[k] ?? null] as [string, number | null]), band: s.lower && s.upper ? { low: s.lower, high: s.upper } : undefined }))} />
        // In a Gantt chart the first series is the wait before a task starts. It is drawn as a pale offset.
        : <BarChart {...common} categories={x} horizontal={c.kind === "gantt" || x.length > 6 || x.some((t) => t.length > 14)} stacked={c.kind !== "bar"} labels={c.kind === "bar" && c.series.length === 1} series={c.series.map((s, i) => ({ name: s.name, slot: c.kind === "gantt" ? (i === 0 ? 7 : 0) : i, data: s.data }))} />}
      {c.note && <p className="mt-2 text-xs text-muted">{c.note}</p>}
    </Card>
  );
}
export function NetworkPicture({ net }: { net: NonNullable<SimulationRun["network"]> }) {
  // Only counts are drawn: the model has no named services, so the picture shows shape, not identity.
  const S = Math.min(net.services, 20), R = Math.min(net.resources, 20), h = Math.max(S, R) * 26 + 30, y = (i: number, n: number) => 24 + (i + 0.5) * ((h - 30) / n), per = Math.max(1, Math.round(net.links / net.services));
  return <Card><CardTitle sub={`${net.services} invented services, ${net.resources} invented resources and ${net.links} links. The drawing shows the pattern of links, not a real system.`}>Shape of the fictional network <SyntheticBadge label="Fictional" /></CardTitle>
    <svg viewBox={`0 0 600 ${h}`} className="mx-auto w-full max-w-xl" role="img" aria-label={`Fictional network with ${net.services} services on the left, ${net.resources} resources on the right and ${net.links} links between them.`}>
      <text x="120" y="14" textAnchor="middle" fontSize="13" fill="var(--fg)">Services</text><text x="480" y="14" textAnchor="middle" fontSize="13" fill="var(--fg)">Resources</text>
      {Array.from({ length: S }, (_, s) => Array.from({ length: per }, (_, k) => <line key={`${s}-${k}`} x1="120" y1={y(s, S)} x2="480" y2={y((s + k) % R, R)} stroke="var(--muted)" strokeWidth="1.2" />))}
      {Array.from({ length: S }, (_, i) => <circle key={i} cx="120" cy={y(i, S)} r="7" fill="var(--series-1)" stroke="var(--surface)" strokeWidth="2" />)}{Array.from({ length: R }, (_, i) => <rect key={i} x="473" y={y(i, R) - 7} width="14" height="14" rx="3" fill="var(--series-3)" stroke="var(--surface)" strokeWidth="2" />)}
    </svg></Card>;
}
export function runCsv(run: SimulationRun): string {
  const rows: (string | number | null)[][] = run.metrics.map((m) => ["metric", m.label, "", "", typeof m.value === "number" ? m.value : fmt(m.value), m.unit ?? ""]);
  for (const c of run.charts) for (const s of c.series) s.data.forEach((v, i) => rows.push(["chart", c.title, s.name, String(c.x[i]), v, c.y_label]));
  return `# FICTIONAL SCENARIO. ${run.notice}\n# Model ${run.model} ${run.model_version}, seed ${run.seed}, checksum ${run.checksum}\n# Settings: ${JSON.stringify(run.params)}\n` + toCsv(["kind", "name", "series", "position", "value", "unit"], rows);
}
