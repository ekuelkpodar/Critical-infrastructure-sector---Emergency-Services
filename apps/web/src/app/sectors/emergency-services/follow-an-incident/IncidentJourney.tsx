"use client";
import { Card, CardTitle, Callout, cx } from "@atlas/ui";
import { BranchComparison, Counters, JourneyFrame, JourneyTerms, Outcome, useJourney } from "@/components/Journey";
import { disciplineName } from "@/lib/disciplines";

const LABELS: Record<string, string> = { reports: "Reports", unlinked_reports: "Reports not yet linked", incidents: "Incidents", open_incidents: "Open incidents", closed_incidents: "Closed incidents", disciplines: "Disciplines", participations: "Agency participations", tasks: "Tasks", completed_tasks: "Completed tasks", task_minutes: "Task minutes", record_span_minutes: "Record span" };
const TYPE: Record<string, string> = { report_received: "Report received", report_linked: "Report linked", participation_recorded: "Participation recorded", task_created: "Task created", task_completed: "Task completed", incident_closed: "Incident closed" };
const TERMS: [string, string, string][] = [["Report", "One message that something may have happened.", "/definitions?measure=report"], ["Incident", "The event itself, after related reports are linked.", "/definitions?measure=incident"], ["Agency participation", "One agency taking part in one incident.", "/definitions?measure=agency-participation"], ["Administrative closure", "The moment the record is closed. Work may have ended earlier.", "/definitions?measure=administrative-closure"]];

export function IncidentJourney() {
  const j = useJourney("/journeys/incident");
  const d = j.d.data;
  const event = (i: number) => d?.events.find((e: any) => e.event_id === d.steps[i]?.arrival?.event_id);
  const label = (i: number) => (!d || i === 0 || !event(i)) ? "Before the first report" : `Step ${i}. Minute ${event(i).effective_minute}. ${TYPE[event(i).event_type] ?? event(i).event_type}`;
  const text = (i: number) => {
    if (!d || i === 0) return "A storm has passed. Nothing has been reported yet. Select Next to begin.";
    const a = d.steps[i].arrival, e = event(i);
    if (a.outcome !== "accepted") return a.reason ?? "This record was not added to the counts.";
    return e?.perspectives?.[j.u.view] ?? e?.summary ?? "";
  };
  return (
    <JourneyFrame j={j} stepLabel={label} stepText={text}>{(data) => {
      const st = data.steps[j.step].state, prev = j.step > 0 ? data.steps[j.step - 1].state.counters : undefined;
      const keys = ["reports", "unlinked_reports", "incidents", "participations", "tasks", "completed_tasks", "task_minutes", "record_span_minutes"];
      return <>
        <section aria-label="Counts at this step"><Counters before={prev} items={keys.map((k) => ({ key: k, label: LABELS[k], value: st.counters[k], unit: /minutes/.test(k) ? "min" : undefined }))} /></section>
        <div className="grid gap-5 xl:grid-cols-2">
          <Card><CardTitle sub="Minutes since the first report, on the scenario’s own clock">Timeline</CardTitle><Timeline data={data} step={j.step} onPick={(i) => j.go(i)} /></Card>
          <Card><CardTitle sub="What is linked to what at this step">Service graph</CardTitle><ServiceGraph st={st} /></Card>
        </div>
        <Card><CardTitle sub="Records are added and never erased. A correction is a new record that points to the old one.">Event ledger</CardTitle>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Event ledger"><table className="w-full min-w-[720px] text-sm"><caption className="sr-only">Records in the order they arrived</caption><thead className="text-left text-xs text-muted"><tr>{["Step", "Minute", "Record", "What happened", "Result"].map((h) => <th key={h} scope="col" className="py-1.5 pr-3">{h}</th>)}</tr></thead>
            <tbody>{data.steps.slice(1).map((s: any, i: number) => { const e = data.events.find((x: any) => x.event_id === s.arrival.event_id), n = i + 1, now = n === j.step; return (
              <tr key={n} aria-current={now ? "step" : undefined} className={cx("border-t border-line align-top", now && "bg-accent-soft", n > j.step && "text-muted")}><td className="num py-2 pl-1 pr-3"><button type="button" className="link min-h-6 min-w-6" aria-label={`Go to step ${n}`} onClick={() => j.go(n)}>{n}</button></td><td className="num py-2 pr-3">{e?.effective_minute ?? s.minute}</td><td className="py-2 pr-3">{e ? TYPE[e.event_type] ?? e.event_type : s.arrival.event_id}<span className="block text-xs text-muted">{e?.subject}{e?.link_target ? ` to ${e.link_target}` : ""}{e?.supersedes ? `, replaces ${e.supersedes}` : ""}</span></td><td className="py-2 pr-3">{e?.summary}{s.arrival.reason && <span className="block text-xs text-muted">{s.arrival.reason}</span>}</td><td className="py-2">{n <= j.step ? <Outcome outcome={s.arrival.outcome} /> : "Still to come"}</td></tr>); })}</tbody></table></div></Card>
        <div className="grid gap-5 xl:grid-cols-2"><BranchComparison d={data} labels={LABELS} /><Callout title="Neither 30 nor 45 minutes is a response time">{data.why_not_response_time}</Callout></div>
        <JourneyTerms terms={TERMS} />
        <details className="rounded-lg border border-line bg-surface p-4 print:block"><summary className="cursor-pointer font-medium text-accent">Full text of this branch</summary><ol className="mt-3 list-decimal space-y-2 pl-6 text-sm">{data.steps.slice(1).map((s: any, i: number) => { const e = data.events.find((x: any) => x.event_id === s.arrival.event_id); return <li key={i}>Minute {e?.effective_minute ?? s.minute}. {e?.summary} {s.arrival.reason ?? ""} <span className="text-muted">Counts now: {s.state.counters.reports} reports, {s.state.counters.incidents} incidents, {s.state.counters.participations} participations, {s.state.counters.completed_tasks} completed tasks.</span></li>; })}</ol></details>
      </>;
    }}</JourneyFrame>
  );
}

function Timeline({ data, step, onPick }: { data: any; step: number; onPick: (i: number) => void }) {
  const LANES = [["Reports", /report_received/], ["Links", /report_linked/], ["Participation", /participation/], ["Task", /task/], ["Closure", /closed/]] as const;
  const x = (m: number) => 105 + m * 9.6;
  const evs = data.steps.slice(1).map((s: any, i: number) => ({ n: i + 1, e: data.events.find((v: any) => v.event_id === s.arrival.event_id), ok: s.arrival.outcome === "accepted" })).filter((v: any) => v.e);
  const t0 = evs.find((v: any) => v.ok && v.e.event_type === "task_created"), t1 = evs.find((v: any) => v.ok && v.e.event_type === "task_completed" && v.e.subject === t0?.e.subject);
  return <svg viewBox="0 0 560 215" className="w-full" role="img" aria-label="Timeline of the records. The event ledger below lists the same records in text.">
    {[0, 10, 20, 30, 40].map((m) => <g key={m}><line x1={x(m)} x2={x(m)} y1="12" y2="182" stroke="var(--line)" /><text x={x(m)} y="202" textAnchor="middle" fontSize="12" fill="var(--muted)">{m} min</text></g>)}
    {LANES.map(([l], i) => <text key={l} x="0" y={34 + i * 36} fontSize="12.5" fill="var(--fg)">{l}</text>)}
    {t0 && t1 && t0.n <= step && <line x1={x(t0.e.effective_minute)} x2={x(t1.n <= step ? t1.e.effective_minute : t0.e.effective_minute)} y1="138" y2="138" stroke="var(--series-4)" strokeWidth="5" />}
    {evs.map((v: any) => { const lane = LANES.findIndex(([, r]) => r.test(v.e.event_type)), same = evs.filter((w: any) => w.n < v.n && w.e.effective_minute === v.e.effective_minute && LANES[lane][1].test(w.e.event_type)).length, on = v.n <= step; return <g key={v.n} onClick={() => onPick(v.n)} className="cursor-pointer"><circle cx={x(v.e.effective_minute) + same * 7} cy={30 + lane * 36} r={v.n === step ? 8 : 6} fill={on ? (v.ok ? `var(--series-${lane + 1})` : "var(--surface)") : "var(--surface)"} stroke={on ? "var(--fg)" : "var(--muted)"} strokeWidth={v.n === step ? 2.5 : 1.2} strokeDasharray={v.ok ? undefined : "2 2"} /></g>; })}
  </svg>;
}
function ServiceGraph({ st }: { st: any }) {
  const inc = st.incidents as any[], rep = st.reports as any[], right = [...st.participations.map((p: any) => ({ id: `${p.incident}-${p.discipline}`, incident: p.incident, text: disciplineName(p.discipline ?? "") })), ...st.tasks.map((t: any) => ({ id: t.id, incident: t.incident, text: t.completed_minute != null ? "Task complete" : "Task open" }))];
  const y = (i: number, n: number) => (i + 0.5) * (210 / Math.max(1, n));
  if (!rep.length) return <p className="py-16 text-center text-sm text-muted">No records yet.</p>;
  const iy = (id: string) => y(inc.findIndex((k) => k.id === id), inc.length);
  const sum = `${rep.length} reports. ${inc.map((k) => `Incident ${k.id} is ${k.status} and has reports ${k.reports.join(", ") || "none"}`).join(". ")}. ${right.map((r) => `${r.id}: ${r.text}`).join(". ")}`;
  return <svg viewBox="0 0 560 215" className="w-full" role="img" aria-label={`Service graph. ${sum}.`}>
    {rep.map((r, i) => r.incident && <line key={r.id} x1="86" y1={y(i, rep.length)} x2="215" y2={iy(r.incident)} stroke="var(--muted)" strokeWidth="1.8" />)}
    {right.map((r, i) => inc.some((k) => k.id === r.incident) && <line key={r.id} x1="315" y1={iy(r.incident)} x2="385" y2={y(i, right.length)} stroke="var(--muted)" strokeWidth="1.8" />)}
    {rep.map((r, i) => <g key={r.id}><rect x="6" y={y(i, rep.length) - 17} width="80" height="34" rx="8" fill="var(--surface)" stroke="var(--series-1)" strokeWidth="2" /><text x="46" y={y(i, rep.length) + 5} textAnchor="middle" fontSize="13" fill="var(--fg)">Report {r.id.replace("R", "")}</text></g>)}
    {inc.map((k, i) => <g key={k.id}><rect x="215" y={y(i, inc.length) - 26} width="100" height="52" rx="10" fill="var(--surface-2)" stroke="var(--fg)" strokeWidth="2" /><text x="265" y={y(i, inc.length) - 2} textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--fg)">Incident {k.id.replace("I", "")}</text><text x="265" y={y(i, inc.length) + 15} textAnchor="middle" fontSize="12" fill="var(--muted)">{k.status}</text></g>)}
    {right.map((r, i) => <g key={r.id}><rect x="385" y={y(i, right.length) - 17} width="170" height="34" rx="8" fill="var(--surface)" stroke="var(--series-3)" strokeWidth="2" /><text x="470" y={y(i, right.length) + 5} textAnchor="middle" fontSize="13" fill="var(--fg)">{r.text}</text></g>)}
  </svg>;
}
