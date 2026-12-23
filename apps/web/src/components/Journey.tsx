"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, Printer, RotateCcw } from "lucide-react";
import { Badge, Button, Callout, Card, CardTitle, ErrorState, Loading, SyntheticBadge, cx } from "@atlas/ui";
import { useApi } from "@/lib/client";
import { useUrlState } from "@/lib/urlstate";
import Link from "./Link";

export type Change = { counter: string; before: number | null; after: number | null; changed: boolean };
export type JourneyData = { title: string; notice: string; branch: string; branch_label: string; branch_explanation: string; branches: { id: string; label: string; explanation: string }[]; comparison: Change[]; steps: any[]; final: any; scenario_version: string; [k: string]: any };
export const PERSPECTIVES = [["resident", "Resident"], ["coordinator", "Service coordinator"], ["analyst", "Analyst"]] as const;

/** Playback state for a scenario. Branch, step and perspective are in the address, so any moment can be linked to. */
export function useJourney(path: string) {
  const [u, set] = useUrlState({ branch: "baseline", step: "", view: "resident" });
  const d = useApi<JourneyData>(`${path}?branch=${encodeURIComponent(u.branch)}`);
  const last = d.data ? d.data.steps.length - 1 : 0;
  const step = u.step === "" ? 0 : Math.min(last, Math.max(0, Math.floor(Number(u.step)) || 0));
  const [playing, setPlaying] = useState(false);
  const ready = !!d.data && !d.loading && d.data.branch === u.branch;
  // The address updates a moment after a key press. Remember where the last press was heading, so quick presses all count.
  const target = useRef(step);
  useEffect(() => { target.current = step; }, [step, u.branch]);
  const go = (n: number, replace = false) => { if (!ready) return; const to = Math.min(last, Math.max(0, n)); target.current = to; set({ step: to === 0 ? "" : String(to) }, { replace }); };
  const move = (by: number) => go(target.current + by);
  useEffect(() => {
    if (!playing) return;
    if (step >= last) { setPlaying(false); return; }
    const t = setTimeout(() => go(step + 1, true), 1600);
    return () => clearTimeout(t);
  }); // re-armed on every step
  return { u, set, d, step, last, ready, playing, setPlaying, go, move };
}
type J = ReturnType<typeof useJourney>;

export function JourneyFrame({ j, stepText, stepLabel, children }: { j: J; stepText: (i: number) => string; stepLabel: (i: number) => string; children: (d: JourneyData) => ReactNode }) {
  const { u, set, d, step, last, ready, playing, setPlaying, go, move } = j;
  if (d.loading && !d.data) return <Loading label="Loading the scenario" rows={3} />;
  if (d.error || !d.data) return <ErrorState message={d.error ?? "Scenario unavailable"} onRetry={() => (u.branch === "baseline" ? d.reload() : set({ branch: "baseline", step: "" }))} />;
  const data = d.data;
  const reset = () => { setPlaying(false); set({ branch: "baseline", step: "", view: "resident" }); };
  return (
    <div className="space-y-5">
      <Card className="no-print">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div><p className="mb-1.5 text-xs font-medium text-muted">What if something changes?</p><div role="group" aria-label="Branch" className="flex flex-wrap gap-1.5">{data.branches.map((b) => <button key={b.id} type="button" aria-pressed={b.id === data.branch} onClick={() => { setPlaying(false); set({ branch: b.id, step: "" }); }} className={cx("min-h-6 rounded-full border px-2.5 py-1 text-xs font-medium", b.id === data.branch ? "border-transparent bg-accent text-accent-fg" : "border-line bg-surface text-muted hover:text-fg")}>{b.label}</button>)}</div></div>
          <div><p className="mb-1.5 text-xs font-medium text-muted">Seen by</p><div role="group" aria-label="Perspective" className="flex flex-wrap gap-1.5">{PERSPECTIVES.map(([k, l]) => <button key={k} type="button" aria-pressed={u.view === k} onClick={() => set({ view: k })} className={cx("min-h-6 rounded-full border px-2.5 py-1 text-xs font-medium", u.view === k ? "border-transparent bg-accent text-accent-fg" : "border-line bg-surface text-muted hover:text-fg")}>{l}</button>)}</div></div>
        </div>
        <p className="mt-3 text-sm text-muted"><span className="font-medium text-fg">{data.branch_label}: </span>{data.branch_explanation}</p>
      </Card>
      <Card>
        <div role="group" aria-label="Playback. Use the left and right arrow keys to move." className="no-print flex flex-wrap items-center gap-2" onKeyDown={(e) => { if ((e.target as HTMLElement).tagName === "INPUT") return; if (e.key === "ArrowRight") { e.preventDefault(); setPlaying(false); move(1); } if (e.key === "ArrowLeft") { e.preventDefault(); setPlaying(false); move(-1); } }}>
          <Button disabled={!ready || step === 0} onClick={() => { setPlaying(false); move(-1); }}><ChevronLeft size={16} aria-hidden />Previous</Button>
          <Button variant="primary" disabled={!ready || step >= last} onClick={() => { setPlaying(false); move(1); }}>Next<ChevronRight size={16} aria-hidden /></Button>
          <Button disabled={step >= last && !playing} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}{playing ? "Pause" : "Play"}</Button>
          <Button onClick={reset}><RotateCcw size={15} aria-hidden />Reset</Button>
          <Button onClick={() => window.print()}><Printer size={15} aria-hidden />Print</Button>
          <label className="flex min-w-40 flex-1 items-center gap-2 text-xs text-muted">Step<input type="range" className="h-6 w-full accent-[var(--accent)]" min={0} max={last} disabled={!ready} value={step} aria-valuetext={stepLabel(step)} onChange={(e) => { setPlaying(false); go(Number(e.target.value), true); }} /><span className="num whitespace-nowrap">{step} of {last}</span></label>
        </div>
        <div aria-live={playing ? "off" : "polite"} className="mt-4 rounded-lg bg-surface-2 p-4"><p className="text-xs font-medium text-muted">{stepLabel(step)}</p><p className="mt-1 text-lg">{stepText(step)}</p></div>
      </Card>
      {children(data)}
      <Callout tone="synthetic" title="Fictional scenario">{data.notice} Scenario version {data.scenario_version}.</Callout>
    </div>
  );
}
export function Counters({ items, before }: { items: { key: string; label: string; value: number | null | undefined; unit?: string }[]; before?: Record<string, any> }) {
  return <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{items.map((c) => { const changed = before && before[c.key] !== c.value; return <div key={c.key} className={cx("rounded-lg border p-3", changed ? "border-accent bg-accent-soft" : "border-line bg-surface")}><dt className="text-xs text-muted">{c.label}</dt><dd className="num mt-0.5 text-2xl font-semibold">{c.value ?? <span className="text-base font-normal text-muted">Not yet</span>}{c.unit && c.value != null && <span className="ml-1 text-sm font-normal text-muted">{c.unit}</span>}</dd></div>; })}</dl>;
}
export function BranchComparison({ d, labels }: { d: JourneyData; labels: Record<string, string> }) {
  if (d.branch === "baseline") return <Card><CardTitle>Compare with a change</CardTitle><p className="text-sm text-muted">Choose a branch above to see what it does to the final counts.</p></Card>;
  const rows = d.comparison.filter((c) => labels[c.counter]);
  const n = rows.filter((c) => c.changed).length;
  return <Card><CardTitle sub={n ? `${n} final count${n === 1 ? "" : "s"} changed.` : "No final count changed."}>Baseline and “{d.branch_label}” <SyntheticBadge label="Fictional" /></CardTitle>
    <table className="w-full text-sm"><caption className="sr-only">Final counts in the baseline and this branch</caption><thead className="text-xs text-muted"><tr><th scope="col" className="py-1 text-left">Count</th><th scope="col" className="py-1 text-right">Baseline</th><th scope="col" className="py-1 text-right">This branch</th></tr></thead><tbody>{rows.map((c) => <tr key={c.counter} className={cx("border-t border-line", c.changed && "bg-accent-soft font-semibold")}><th scope="row" className="py-1.5 text-left font-[inherit]">{labels[c.counter]}{c.changed && <span className="sr-only"> (changed)</span>}</th><td className="num py-1.5 text-right">{c.before ?? "None"}</td><td className="num py-1.5 text-right">{c.after ?? "None"}</td></tr>)}</tbody></table></Card>;
}
export function JourneyTerms({ terms }: { terms: [string, string, string][] }) {
  return <Card><CardTitle>Words used here</CardTitle><dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">{terms.map(([t, b, href]) => <div key={t}><dt className="font-medium"><Link className="link" href={href}>{t}</Link></dt><dd className="text-muted">{b}</dd></div>)}</dl></Card>;
}
export function Outcome({ outcome }: { outcome: string }) { return outcome === "accepted" ? <Badge tone="positive">Accepted</Badge> : /dup|acknow/.test(outcome) ? <Badge>Duplicate, acknowledged</Badge> : <Badge tone="caution">Rejected</Badge>; }
