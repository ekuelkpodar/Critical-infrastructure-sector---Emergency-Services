"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Printer } from "lucide-react";
import { Badge, Button, Callout, Card, CardTitle, ErrorState, Field, Loading, SyntheticBadge, cx, inputClass } from "@atlas/ui";
import { downloadBlob } from "@atlas/visualizations";
import { RadarChart } from "@/components/charts";
import { ConfirmButton } from "@/components/ConfirmButton";
import Link from "@/components/Link";
import { useApp } from "@/components/Providers";
import { apiGet, apiSend, useApi, useLocal } from "@/lib/client";

type Practice = { key: string; text: string; evidence?: string; responsible_role?: string; success_measure?: string };
type Template = { slug: string; name: string; summary: string; disclaimer: string; aggregation: string; scale: { level: number; name: string; description: string }[]; domains: { key: string; name: string; description: string; read_more: string | null; practices: Practice[] }[] };
type Resp = { answer_state: "scored" | "unknown" | "not_applicable"; level: number | null; evidence_checked: boolean; note?: string };
type Item = { domain: string; practice_key: string; practice: string; level: number | null; level_name: string | null; answer_state: string; evidence: string; responsible_role: string; success_measure: string; review_date: string; reason: string };
type Report = { domains: { key: string; name: string; mean: number | null; scored: number; applicable: number; practices: number; coverage: number | null; counts: Record<string, number>; read_more: string | null }[]; overall: number | null; domains_scored: number; completion: any; plan: Record<"30" | "90" | "365", Item[]>; target_level: number; levels: string[] };
const PLAN = [["30", "Next 30 days"], ["90", "Next 90 days"], ["365", "Within a year"]] as const;
const DEMOS = [["small", "Small volunteer department"], ["county", "County emergency office"]] as const;
/** Fictional answers with a fixed pattern. They describe an invented organization, never a visitor's. */
function demoAnswers(t: Template, which: string): Record<string, Resp> {
  const out: Record<string, Resp> = {}; let n = which === "small" ? 1 : 4;
  for (const d of t.domains) for (const p of d.practices) { n = (n * 7 + 3) % 23; const r = n % 9; if (r === 8) continue; out[p.key] = r === 7 ? { answer_state: "unknown", level: null, evidence_checked: false } : r === 6 && which === "small" ? { answer_state: "not_applicable", level: null, evidence_checked: false } : { answer_state: "scored", level: Math.min(5, which === "small" ? r % 4 : 1 + (r % 5)), evidence_checked: r % 3 === 0 }; }
  return out;
}

export function Assessment() {
  const { me } = useApp();
  const tpl = useApi<Template>("/assessment/template");
  const [guest, setGuest, ready] = useLocal<Record<string, Resp>>("atlas.assessment.guest", {});
  const [responses, setResponses] = useState<Record<string, Resp>>({});
  const [report, setReport] = useState<Report | null>(null);
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<number | null>(null);
  const [demo, setDemo] = useState<string | null>(null);
  const [title, setTitle] = useState("My assessment");
  const [status, setStatus] = useState<string | null>(null);
  const [history, setHistory] = useState<any[] | null>(null);
  const canSave = !!me?.authenticated && ["organization_assessment_user", "reviewer", "administrator"].includes(me.role);
  const mine = useApi<{ items: any[] }>(canSave ? "/assessments" : null);
  const seq = useRef(0), who = useRef<string | null>(null);
  const identity = me === null ? null : me.authenticated ? `u${me.id}` : "guest";

  // Signing in, signing out or switching accounts drops everything on screen, so one person never sees another's answers.
  useEffect(() => {
    if (identity === null || !ready || who.current === identity) return;
    who.current = identity;
    setSavedId(null); setHistory(null); setReport(null); setDemo(null); setTitle("My assessment"); setStatus(null);
    setResponses(identity === "guest" ? guest : {});
    if (canSave) mine.reload();
  }, [identity, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  // Only guest answers are kept in the browser. Signed-in answers are kept on the server, and only when saved.
  useEffect(() => { if (who.current === "guest" && identity === "guest" && !demo) setGuest(responses); }, [responses, demo]); // eslint-disable-line react-hooks/exhaustive-deps

  const payload = useMemo(() => Object.entries(responses).map(([question_key, r]) => ({ question_key, answer_state: r.answer_state, level: r.answer_state === "scored" ? r.level : null, evidence_checked: r.evidence_checked, note: r.note || null })), [responses]);
  useEffect(() => {
    if (!tpl.data) return;
    const id = ++seq.current;
    const t = setTimeout(() => { apiSend<Report>("POST", "/assessment/score", { responses: payload }).then((r) => { if (id === seq.current) { setReport(r); setScoreError(null); } }).catch((e) => { if (id === seq.current) setScoreError(e.message); }); }, 250);
    return () => clearTimeout(t);
  }, [payload, tpl.data]);

  if (tpl.loading && !tpl.data) return <Loading label="Loading the assessment" />;
  if (tpl.error || !tpl.data) return <ErrorState message={tpl.error ?? "The assessment is unavailable"} onRetry={tpl.reload} />;
  const t = tpl.data;
  const set = (key: string, patch: Partial<Resp> | null) => { setStatus(null); setResponses((s) => { const n = { ...s }; if (patch === null) delete n[key]; else n[key] = { ...(s[key] ?? { answer_state: "unknown", level: null, evidence_checked: false }), ...patch }; return n; }); };
  const fail = (what: string) => (e: any) => setStatus(e.status === 401 ? "Your session has ended. Sign in again to continue. Your answers are still on this page." : `${what}: ${e.message}`);
  async function save() {
    try { const body = { title: title.trim() || "My assessment", responses: payload }; const r = savedId ? await apiSend<any>("PUT", `/assessments/${savedId}`, body) : await apiSend<any>("POST", "/assessments", body); setSavedId(r.id); setStatus("Saved. Only you can open it."); mine.reload(); if (history) showHistory(r.id); } catch (e) { fail("Not saved")(e); }
  }
  async function load(id: number) { try { const r = await apiGet<any>(`/assessments/${id}`); setDemo(null); setHistory(null); setResponses(Object.fromEntries(r.responses.map((x: any) => [x.question_key, { answer_state: x.answer_state, level: x.level, evidence_checked: x.evidence_checked, note: x.note ?? "" }]))); setSavedId(r.id); setTitle(r.title); setStatus(`Opened “${r.title}”.`); } catch (e) { fail("Not opened")(e); } }
  async function remove(id: number) { try { await apiSend("DELETE", `/assessments/${id}`); if (savedId === id) { setSavedId(null); setResponses({}); setHistory(null); } mine.reload(); setStatus("Deleted."); } catch (e) { fail("Not deleted")(e); } }
  async function showHistory(id: number) { try { setHistory((await apiGet<any>(`/assessments/${id}/history`)).items); } catch (e) { fail("History unavailable")(e); } }
  async function exportSaved(id: number) { try { downloadBlob("private-assessment.json", new Blob([JSON.stringify(await apiGet(`/assessments/${id}/export`), null, 2)], { type: "application/json" })); } catch (e) { fail("Not exported")(e); } }
  const startNew = () => { setSavedId(null); setResponses({}); setTitle("My assessment"); setStatus(null); setHistory(null); };
  const openDemo = (k: string) => { setDemo(k); setSavedId(null); setHistory(null); setStatus(null); setResponses(demoAnswers(t, k)); };
  const closeDemo = () => { setDemo(null); setResponses(identity === "guest" ? guest : {}); };
  const answered = Object.keys(responses).length, total = t.domains.reduce((a, d) => a + d.practices.length, 0);

  return (
    <div className="space-y-5">
      <Callout tone="caution" title="Before you start">{t.disclaimer} Do not enter agency identifiers, staffing numbers, system details or names.</Callout>
      <Card className="no-print"><CardTitle sub="Two invented organizations show what a finished profile looks like.">See an example first</CardTitle><div className="flex flex-wrap gap-2">{DEMOS.map(([k, l]) => <Button key={k} aria-pressed={demo === k} onClick={() => openDemo(k)}>{l}</Button>)}{demo && <Button variant="primary" onClick={closeDemo}>Back to my answers</Button>}</div></Card>
      {demo && <Callout tone="synthetic" title="Fictional example">These answers belong to an invented organization. Your own answers are untouched, and changes here are not saved.</Callout>}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
        <div className="min-w-0 space-y-3">
          <Card><h2 className="text-base font-semibold">The scale</h2><dl className="mt-2 grid gap-x-5 gap-y-1.5 text-sm sm:grid-cols-2">{t.scale.map((s) => <div key={s.level}><dt className="inline font-medium">{s.level} {s.name}: </dt><dd className="inline text-muted">{s.description}</dd></div>)}</dl><p className="mt-2 text-sm"><strong>Unknown</strong> means nobody has checked. <strong>Not applicable</strong> means the practice does not fit your organization. Neither is a zero.</p></Card>
          {t.domains.map((d) => { const dr = report?.domains.find((x) => x.key === d.key), isOpen = open === d.key; return (
            <section key={d.key} className="rounded-lg border border-line bg-surface">
              <h2><button type="button" aria-expanded={isOpen} aria-controls={`dom-${d.key}`} onClick={() => setOpen(isOpen ? null : d.key)} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left"><span className="flex-1 font-semibold">{d.name}</span><span className="text-xs text-muted">{d.practices.filter((p) => responses[p.key]).length} of {d.practices.length} answered</span>{dr?.mean != null ? <Badge tone="accent">{dr.mean.toFixed(1)} of 5</Badge> : <Badge>No score</Badge>}</button></h2>
              <div id={`dom-${d.key}`} className={cx("border-t border-line px-4 py-3 print:block", !isOpen && "hidden")}><p className="mb-3 text-sm text-muted">{d.description}</p>
                <ul className="space-y-5">{d.practices.map((p) => { const r = responses[p.key]; const opt = (on: boolean, label: string, sr: string, fn: () => void, key: string) => <button key={key} type="button" role="radio" aria-checked={on} title={sr} onClick={fn} className={cx("h-8 min-w-8 rounded-md border px-2 text-sm font-medium", on ? "border-transparent bg-accent text-accent-fg" : "border-line text-muted hover:text-fg")}>{label}{sr !== label && <span className="sr-only"> {sr}</span>}</button>; return (
                  <li key={p.key}><p id={`q-${p.key}`} className="text-[0.95rem]">{p.text}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1" role="radiogroup" aria-labelledby={`q-${p.key}`}>{t.scale.map((s) => opt(r?.answer_state === "scored" && r.level === s.level, String(s.level), s.name, () => set(p.key, { answer_state: "scored", level: s.level }), String(s.level)))}{opt(r?.answer_state === "unknown", "Unknown", "Unknown", () => set(p.key, { answer_state: "unknown", level: null }), "u")}{opt(r?.answer_state === "not_applicable", "Not applicable", "Not applicable", () => set(p.key, { answer_state: "not_applicable", level: null, evidence_checked: false }), "n")}{r && <button type="button" className="link ml-1 min-h-6 text-xs" onClick={() => set(p.key, null)}>Clear</button>}</div>
                    <p className="mt-1 text-xs text-muted">{r ? r.answer_state === "scored" ? t.scale.find((s) => s.level === r.level)?.name : r.answer_state === "unknown" ? "Unknown. Checking this becomes an action in your plan." : "Not applicable. Left out of the score." : "Not answered"}</p>
                    {r?.answer_state === "scored" && <label className="mt-1.5 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={r.evidence_checked} onChange={(e) => set(p.key, { evidence_checked: e.target.checked })} /><span>We have looked at evidence{p.evidence ? <span className="text-muted">, for example: {p.evidence}</span> : null}</span></label>}</li>); })}</ul>
                {d.read_more && <p className="mt-3 text-sm"><Link className="link" href={d.read_more}>Read about this area</Link></p>}</div>
            </section>); })}
        </div>
        <div className="space-y-5">
          <Card><div aria-live="polite" className="sr-only">{report && `${answered} of ${total} practices answered`}</div>
            <CardTitle sub={`${answered} of ${total} practices answered`} action={<Button size="sm" onClick={() => window.print()}><Printer size={14} aria-hidden />Print</Button>}>{demo ? <>Example profile <SyntheticBadge label="Fictional" /></> : "Your profile"}</CardTitle>
            {scoreError && <p role="alert" className="text-sm text-danger">Scoring is unavailable: {scoreError}</p>}
            {report && report.overall === null && <p className="py-6 text-center text-sm text-muted">Open an area and rate a practice to see a profile.</p>}
            {report && report.overall !== null && <>
              <p className="num text-3xl font-semibold">{report.overall.toFixed(1)}<span className="ml-2 text-sm font-normal text-muted">of 5, average of {report.domains_scored} scored areas</span></p>
              <RadarChart title={demo ? "Fictional example: average by area" : "Average by area"} description="Average of scored answers in each area. Areas without a score are listed in the table." max={5} height={340} indicators={report.domains.map((d) => d.name)} series={[{ name: demo ? "Example" : "Your score", values: report.domains.map((d) => d.mean) }, { name: `Reference level ${report.target_level}`, slot: 2, values: report.domains.map(() => report.target_level) }]} />
              <div className="overflow-x-auto"><table className="mt-3 w-full text-sm"><caption className="sr-only">Score and coverage by area</caption><thead className="text-left text-xs text-muted"><tr><th scope="col" className="py-1">Area</th><th scope="col" className="py-1 text-right">Score</th><th scope="col" className="py-1 text-right">Coverage</th></tr></thead><tbody>{report.domains.map((d) => <tr key={d.key} className="border-t border-line"><th scope="row" className="py-1 text-left font-normal">{d.name}</th><td className="num py-1 text-right">{d.mean === null ? "None" : d.mean.toFixed(1)}</td><td className="num py-1 text-right">{d.scored} of {d.applicable}</td></tr>)}</tbody></table></div>
              <p className="mt-2 text-xs text-muted">{t.aggregation} The reference level is an example, not a requirement.</p></>}
          </Card>
          {report && PLAN.some(([k]) => report.plan[k].length > 0) && <Card><CardTitle sub="Based on the lowest and least certain answers. Use it to start a conversation.">{demo ? "Example plan" : "Your plan"}</CardTitle>
            {PLAN.map(([k, l]) => <section key={k} className="mb-4 last:mb-0"><h3 className="text-sm font-semibold">{l} <span className="font-normal text-muted">({report.plan[k].length})</span></h3>{!report.plan[k].length ? <p className="text-sm text-muted">Nothing here.</p> : <ul className="mt-1.5 space-y-2 text-sm">{report.plan[k].slice(0, 6).map((a) => <li key={a.practice_key} className="rounded-md border border-line p-2.5"><p>{a.practice}</p><dl className="mt-1 text-xs text-muted">{([["Why", a.reason], ["Who", a.responsible_role], ["Success looks like", a.success_measure], ["Review by", a.review_date]] as const).map(([x, y]) => y && <div key={x}><dt className="inline font-medium text-fg">{x}: </dt><dd className="inline">{y}</dd></div>)}</dl></li>)}{report.plan[k].length > 6 && <li className="text-xs text-muted">{report.plan[k].length - 6} more. Raise some of these and the list will update.</li>}</ul>}</section>)}</Card>}
          {!demo && <Card className="no-print"><CardTitle>Where your answers are kept</CardTitle>
            {canSave ? <div className="space-y-3"><p className="text-sm text-muted">{savedId ? "You are editing a saved assessment. Only you can open it." : "Not saved yet. Closing this page will lose your answers."}</p>
              <Field label="Title"><input className={inputClass} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
              <div className="flex flex-wrap gap-2"><Button variant="primary" onClick={save}>{savedId ? "Save changes" : "Save privately"}</Button><Button onClick={startNew}>Start new</Button>{savedId && <Button onClick={() => showHistory(savedId)}>History</Button>}</div>
              {history && <div><h3 className="text-sm font-semibold">Saved versions</h3><ul className="mt-1 divide-y divide-line text-sm">{history.map((h) => <li key={h.id} className="flex justify-between gap-3 py-1"><span>{String(h.saved_at).slice(0, 16).replace("T", " ")}</span><span className="num">{h.overall?.toFixed(1) ?? "No score"}, {h.scored} scored, {h.unknown} unknown</span></li>)}</ul></div>}
              {(mine.data?.items.length ?? 0) > 0 && <ul className="divide-y divide-line text-sm">{mine.data!.items.map((a) => <li key={a.id} className="flex flex-wrap items-center gap-2 py-1.5"><button type="button" className="link min-h-6 text-left" onClick={() => load(a.id)}>{a.title}</button><span className="text-xs text-muted">{String(a.updated_at).slice(0, 10)}</span><span className="ml-auto flex gap-2"><Button size="sm" onClick={() => exportSaved(a.id)}>Export<span className="sr-only"> {a.title}</span></Button><ConfirmButton confirmLabel="Delete for good" onConfirm={() => remove(a.id)}>Delete</ConfirmButton></span></li>)}</ul>}</div>
              : <div className="space-y-2 text-sm text-muted"><p><strong className="text-fg">Guest mode.</strong> Your answers stay in this browser. The server scores them and keeps no copy.</p><p>{me?.authenticated ? "This account type cannot save assessments." : <><Link className="link" href="/account">Create an assessment account</Link> to save privately.</>}</p><Button onClick={() => downloadBlob("private-assessment.json", new Blob([JSON.stringify({ template: t.slug, responses: payload, report }, null, 2)], { type: "application/json" }))}>Export my answers</Button> <ConfirmButton confirmLabel="Clear all answers" onConfirm={() => setResponses({})}>Clear my answers</ConfirmButton></div>}
            {status && <p role="status" className="mt-2 text-sm">{status}</p>}</Card>}
        </div>
      </div>
    </div>
  );
}
