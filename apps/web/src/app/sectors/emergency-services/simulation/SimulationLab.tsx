"use client";
import { useEffect, useState } from "react";
import type { ParamValue, SimulationRun } from "@atlas/types";
import { Badge, Button, Callout, Card, CardTitle, ErrorState, Loading, Select, SyntheticBadge, cx, inputClass } from "@atlas/ui";
import { downloadBlob } from "@atlas/visualizations";
import { LineChart } from "@/components/charts";
import Link from "@/components/Link";
import { MetricList, type Model, NetworkPicture, ParamFields, RunChart, decodeParams, defaults, encodeParams, runCsv } from "@/components/SimRun";
import { apiSend, useApi } from "@/lib/client";
import { useUrlState } from "@/lib/urlstate";

type Sens = { parameter: string; parameter_label: string; metric: string; metric_label: string; unit: string | null; points: { x: number; y: number | null }[]; seed: number; notice: string };
export function SimulationLab() {
  const [u, setU] = useUrlState({ model: "reports-versus-incidents", seed: "42", p: "" });
  const list = useApi<{ models: Model[]; notice: string }>("/simulations");
  const model = list.data?.models.find((m) => m.slug === u.model) ?? list.data?.models[0];
  const [params, setParams] = useState<Record<string, ParamValue>>({});
  const [seed, setSeed] = useState(42);
  const [run, setRun] = useState<SimulationRun | null>(null);
  const [sens, setSens] = useState<Sens | null>(null);
  const [vary, setVary] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function execute(m: Model, p: Record<string, ParamValue>, sd: number) {
    setBusy(true); setError(null); setSens(null);
    try { setRun(await apiSend<SimulationRun>("POST", `/simulations/${m.slug}/run`, { params: p, seed: sd })); } catch (e: any) { setRun(null); setError(e.message); } finally { setBusy(false); }
  }
  // The address holds the model, its settings and the seed. Opening it, or going Back, repeats that run.
  useEffect(() => {
    if (!model) return;
    const p = decodeParams(model, u.p), sd = Math.max(0, Math.floor(Number(u.seed))) || 0;
    setParams(p); setSeed(sd); setVary(model.parameters.find((x) => x.type !== "boolean" && x.type !== "enum")?.name ?? "");
    execute(model, p, sd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model?.slug, u.p, u.seed]);

  if (list.loading && !list.data) return <Loading label="Loading models" />;
  if (list.error || !model) return <ErrorState message={list.error ?? "No models are available"} onRetry={list.reload} />;
  const encoded = encodeParams(model, params), pending = encoded !== encodeParams(model, decodeParams(model, u.p)) || String(seed) !== u.seed;
  const numeric = model.parameters.filter((p) => p.type === "integer" || p.type === "number");
  async function sensitivity() { setBusy(true); setError(null); try { setSens(await apiSend<Sens>("POST", `/simulations/${model!.slug}/sensitivity`, { params, seed, parameter: vary })); } catch (e: any) { setError(e.message); } finally { setBusy(false); } }
  const x = model.details;
  return (
    <div className="space-y-5">
      <div className="no-print sm:hidden"><Select label="Model" value={model.slug} onChange={(v) => setU({ model: v, p: "", seed: "42" })} options={list.data!.models.map((m) => ({ value: m.slug, label: m.name }))} /></div>
      <div role="group" aria-label="Model" className="no-print hidden gap-2 sm:grid sm:grid-cols-2 xl:grid-cols-4">{list.data!.models.map((m) => <button key={m.slug} type="button" aria-pressed={m.slug === model.slug} onClick={() => setU({ model: m.slug, p: "", seed: "42" })} className={cx("rounded-lg border px-3 py-2 text-left text-sm", m.slug === model.slug ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-accent")}><span className="block font-semibold">{m.name}</span><span className="block text-xs text-muted">{m.category}</span></button>)}</div>
      <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card><SyntheticBadge label="Fictional" /><h2 className="mt-2 text-lg font-semibold">{model.name}</h2>{x.question && <p className="mt-1 font-medium">{x.question}</p>}<p className="mt-1 text-sm text-muted">{model.summary}</p>
            {x.learning_goal && <p className="mt-2 text-sm"><span className="font-medium">Goal: </span>{x.learning_goal}</p>}{x.try_this && <p className="mt-2 text-sm"><span className="font-medium">Try this: </span>{x.try_this}</p>}</Card>
          <Card><form onSubmit={(e) => { e.preventDefault(); if (pending) setU({ p: encoded, seed: String(seed) }); else execute(model, params, seed); }}>
            <h2 className="mb-3 text-base font-semibold">Settings</h2>
            <ParamFields model={model} values={params} onChange={(n, v) => setParams((s) => ({ ...s, [n]: v }))} />
            <label className="mt-3 block text-sm font-medium">Seed<input type="number" min={0} max={2147483647} className={cx(inputClass, "mt-1 font-normal")} value={seed} onChange={(e) => setSeed(Math.max(0, Math.floor(Number(e.target.value) || 0)))} /></label>
            <div className="mt-4 flex flex-wrap gap-2"><Button type="submit" variant="primary" disabled={busy}>{busy ? "Running…" : "Run"}</Button><Button disabled={busy} onClick={() => { setParams(defaults(model)); setSeed(42); setU({ p: "", seed: "42" }); }}>Reset</Button></div></form></Card>
        </div>
        <div className="min-w-0 space-y-5">
          <div role="status" className="sr-only">{busy ? "Running the model" : run ? "Results ready" : ""}</div>
          {error && <ErrorState message={error} />}{!run && !error && <Loading label="Running the model" rows={2} />}
          {run && <>
            {pending && <p className="rounded-md bg-caution-soft px-3 py-2 text-sm">The settings have changed. Select Run to update these results.</p>}
            <Card><CardTitle sub={`Model version ${run.model_version}, seed ${run.seed}`} action={<><Button size="sm" onClick={() => downloadBlob(`fictional-${run.model}-seed${run.seed}.csv`, new Blob([runCsv(run)], { type: "text/csv" }))}>CSV</Button><Button size="sm" onClick={() => downloadBlob(`fictional-${run.model}-seed${run.seed}.json`, new Blob([JSON.stringify(run, null, 2)], { type: "application/json" }))}>JSON</Button></>}>Result <SyntheticBadge label="Fictional" /></CardTitle>
              <MetricList run={run} /><p className="mt-3 max-w-[75ch] text-[0.95rem]">{run.explanation}</p>
              <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium text-accent">Checks, assumptions and limits</summary><div className="mt-2 space-y-2 text-muted">
                <ul className="space-y-0.5">{run.checks.map((c) => <li key={c.label}><Badge tone={c.ok ? "positive" : "danger"}>{c.ok ? "Holds" : "Fails"}</Badge> {c.label}</li>)}</ul>
                <ul className="list-disc space-y-0.5 pl-5">{run.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>{x.how_to_read && <p>{x.how_to_read}</p>}{x.limits && <p><span className="font-medium text-fg">Limits: </span>{x.limits}</p>}</div></details></Card>
            <div className="grid gap-5 2xl:grid-cols-2">{run.charts.map((c) => <RunChart key={c.id} c={c} />)}</div>
            {run.network && <NetworkPicture net={run.network} />}
            {numeric.length > 0 && <Card className="space-y-3"><CardTitle sub="Move one setting through its range and keep the others fixed.">Which setting matters?</CardTitle>
              <div className="no-print flex flex-wrap items-end gap-2"><Select label="Setting to vary" value={vary} onChange={setVary} options={numeric.map((p) => ({ value: p.name, label: p.title }))} /><Button disabled={busy} onClick={sensitivity}>Show the effect</Button></div>
              {sens && <LineChart title={`${sens.metric_label} as ${sens.parameter_label.toLowerCase()} changes (fictional)`} source="Fictional model output" unit={sens.unit ?? undefined} xName={sens.parameter_label} yName={sens.unit ?? undefined} zeroBased height={250} series={[{ name: sens.metric_label, slot: 0, data: sens.points.map((p) => [String(p.x), p.y] as [string, number | null]) }]} />}</Card>}
            <Callout tone="synthetic" title="Fictional result">{run.notice} <Link className="link" href={`/scenario-comparison?model=${model.slug}`}>Compare this model with a change.</Link></Callout></>}
        </div>
      </div>
    </div>
  );
}
