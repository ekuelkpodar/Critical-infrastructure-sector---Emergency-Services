"use client";
import { useEffect, useState } from "react";
import type { ParamValue, SimulationComparison } from "@atlas/types";
import { Badge, Button, Callout, Card, CardTitle, ErrorState, Loading, Select, SyntheticBadge } from "@atlas/ui";
import { downloadBlob, toCsv } from "@atlas/visualizations";
import { type Model, ParamFields, RunChart, decodeParams, defaults, encodeParams, fmt } from "@/components/SimRun";
import { apiSend, useApi } from "@/lib/client";
import { useUrlState } from "@/lib/urlstate";

export function ScenarioComparison() {
  const [u, setU] = useUrlState({ model: "service-restoration", a: "", b: "suggested", seed: "42" });
  const list = useApi<{ models: Model[] }>("/simulations");
  const model = list.data?.models.find((m) => m.slug === u.model) ?? list.data?.models[0];
  const [a, setA] = useState<Record<string, ParamValue>>({}), [b, setB] = useState<Record<string, ParamValue>>({});
  const [res, setRes] = useState<any>(null), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!model) return;
    const base = decodeParams(model, u.a), change = u.b === "suggested" ? { ...base, ...model.intervention } : decodeParams(model, u.b);
    setA(base); setB(change); setBusy(true); setError(null);
    let live = true;
    apiSend<SimulationComparison>("POST", `/simulations/${model.slug}/compare`, { params: base, intervention: change, seed: Number(u.seed) || 0 }).then((r) => live && setRes(r)).catch((e) => { if (live) { setRes(null); setError(e.message); } }).finally(() => live && setBusy(false));
    return () => { live = false; };
  }, [model?.slug, u.a, u.b, u.seed]); // eslint-disable-line react-hooks/exhaustive-deps
  if (list.loading && !list.data) return <Loading label="Loading models" />;
  if (list.error || !model) return <ErrorState message={list.error ?? "No models are available"} onRetry={list.reload} />;
  const title = (n: string) => model.parameters.find((p) => p.name === n)?.title ?? n;
  const changed = model.parameters.filter((p) => a[p.name] !== b[p.name]);
  const exportCsv = () => res && downloadBlob(`fictional-comparison-${model.slug}.csv`, new Blob([`# FICTIONAL SCENARIO. ${res.notice}\n` + toCsv(["measure", "unit", "baseline", "change", "difference"], res.rows.map((r: any) => [r.label, r.unit, r.baseline, r.intervention, r.difference]))], { type: "text/csv" }));
  return (
    <div className="space-y-5">
      <Card className="no-print"><Select label="Model" value={model.slug} onChange={(v) => setU({ model: v, a: "", b: "suggested" })} options={list.data!.models.map((m) => ({ value: m.slug, label: m.name }))} /><p className="mt-2 text-sm text-muted">{model.summary}</p></Card>
      <form className="no-print grid gap-5 lg:grid-cols-2" onSubmit={(e) => { e.preventDefault(); setU({ a: encodeParams(model, a), b: encodeParams(model, b) || "same" }); }}>
        <Card><h2 className="mb-3 text-base font-semibold">Baseline</h2><ParamFields idPrefix="a" model={model} values={a} onChange={(n, v) => setA((s) => ({ ...s, [n]: v }))} /></Card>
        <Card><h2 className="mb-3 text-base font-semibold">Change</h2><ParamFields idPrefix="b" model={model} values={b} compareTo={a} onChange={(n, v) => setB((s) => ({ ...s, [n]: v }))} /></Card>
        <div className="flex flex-wrap gap-2 lg:col-span-2"><Button type="submit" variant="primary" disabled={busy}>{busy ? "Running…" : "Compare"}</Button><Button onClick={() => { setA(defaults(model)); setU({ a: "", b: "suggested" }); }}>Reset to the suggested change</Button></div>
      </form>
      {error && <ErrorState message={error} />}{!res && !error && <Loading rows={2} />}
      {res && <div className="space-y-5" aria-live="polite">
        <Card><CardTitle sub={changed.length ? `Changed: ${changed.map((p) => `${title(p.name)} ${fmt(a[p.name])} to ${fmt(b[p.name])}`).join("; ")}` : "The two sides use the same settings."} action={<Button size="sm" onClick={exportCsv}>CSV</Button>}>Results <SyntheticBadge label="Fictional" /></CardTitle>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Comparison table"><table className="w-full min-w-[520px] text-sm"><caption className="sr-only">Baseline and change</caption><thead className="text-xs text-muted"><tr><th scope="col" className="py-1.5 pr-3 text-left">Measure</th>{["Baseline", "Change", "Difference"].map((h) => <th key={h} scope="col" className="py-1.5 pl-3 text-right">{h}</th>)}</tr></thead>
            <tbody>{res.rows.map((r: any) => <tr key={r.key} className="border-t border-line"><th scope="row" className="py-1.5 pr-3 text-left font-medium">{r.label}{r.unit && <span className="font-normal text-muted"> ({r.unit})</span>}</th><td className="num py-1.5 pl-3 text-right">{fmt(r.baseline)}</td><td className="num py-1.5 pl-3 text-right">{fmt(r.intervention)}</td><td className="num py-1.5 pl-3 text-right">{typeof r.difference === "number" ? `${r.difference > 0 ? "+" : ""}${fmt(r.difference)}` : r.difference ?? ""}</td></tr>)}</tbody></table></div>
          {res.matched_draws && <p className="mt-2 text-xs text-muted"><Badge>Same random draws</Badge> {typeof res.matched_draws === "string" ? res.matched_draws : "Both sides use one seed."}</p>}</Card>
        <div className="grid gap-5 xl:grid-cols-2"><section aria-label="Baseline charts" className="space-y-3"><h2 className="font-semibold">Baseline</h2>{res.baseline.charts.slice(0, 2).map((c: any) => <RunChart key={c.id} c={c} />)}</section><section aria-label="Charts after the change" className="space-y-3"><h2 className="font-semibold">Change</h2>{res.intervention.charts.slice(0, 2).map((c: any) => <RunChart key={c.id} c={c} />)}</section></div>
        <Callout tone="synthetic" title="Fictional result">{res.notice}</Callout></div>}
    </div>
  );
}
