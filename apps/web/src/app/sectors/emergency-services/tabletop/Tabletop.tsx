"use client";
import { useState } from "react";
import { Printer } from "lucide-react";
import { Badge, Button, Callout, Card, CardTitle, SyntheticBadge, cx, inputClass } from "@atlas/ui";
import { downloadBlob, toCsv } from "@atlas/visualizations";
import { ConfirmButton } from "@/components/ConfirmButton";
import { BulletList } from "@/components/content";
import { apiSend } from "@/lib/client";

type Issue = { key: string; title: string; exhibit: string; actions: { key: string; text: string }[] };
const FIELDS: [string, string, string][] = [["observed_issue", "What did you observe?", "Say which records disagree"], ["evidence", "What evidence supports it?", "Name the exhibit"], ["responsible_role", "Which role is responsible?", "A role, not a person"], ["due_date", "Due date", ""], ["follow_up_measure", "How will you know it worked?", "Something you can check"]];
type Row = Record<string, string>;
export function Tabletop({ slug, x }: { slug: string; x: any }) {
  const issues = x.issues as Issue[];
  const [role, setRole] = useState<string>(x.roles[0].key);
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [score, setScore] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const put = (i: string, f: string, v: string) => { setRows((r) => ({ ...r, [i]: { ...r[i], [f]: v } })); setScore(null); };
  const body = () => issues.map((i) => ({ issue: i.key, action: rows[i.key]?.action || null, ...Object.fromEntries(FIELDS.map(([f]) => [f, rows[i.key]?.[f] || ""])) }));
  async function submit(e: React.FormEvent) { e.preventDefault(); setError(null); try { setScore(await apiSend("POST", `/tabletop/${slug}/score`, { rows: body() })); } catch (err: any) { setError(err.message); } }
  const exportCsv = () => downloadBlob("fictional-after-action-worksheet.csv", new Blob([`# FICTIONAL EXERCISE. ${x.notice}\n` + toCsv(["issue", "action", ...FIELDS.map(([, l]) => l)], issues.map((i) => [i.title, i.actions.find((a) => a.key === rows[i.key]?.action)?.text ?? "", ...FIELDS.map(([f]) => rows[i.key]?.[f] ?? "")]))], { type: "text/csv" }));
  return (
    <div className="space-y-5">
      <Card><CardTitle>1. The situation <SyntheticBadge label="Fictional" /></CardTitle><p className="max-w-[75ch]">{x.situation}</p></Card>
      <Card><CardTitle sub="Each role sees a different part of the problem.">2. Choose a role</CardTitle><div role="group" aria-label="Role" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{x.roles.map((r: any) => <button key={r.key} type="button" aria-pressed={role === r.key} onClick={() => setRole(r.key)} className={cx("rounded-lg border p-3 text-left text-sm", role === r.key ? "border-accent bg-accent-soft" : "border-line hover:border-accent")}><span className="font-semibold">{r.name}</span><span className="mt-1 block text-muted">{r.brief}</span></button>)}</div></Card>
      <Card><CardTitle>3. Read the exhibits</CardTitle><div className="grid gap-3 sm:grid-cols-2">{x.exhibits.map((e: any) => <section key={e.key} id={e.key} className="rounded-lg border border-line p-3"><h3 className="font-semibold">{e.title}</h3><p className="mt-1 text-sm">{e.text}</p></section>)}</div></Card>
      <form onSubmit={submit} className="space-y-5">
        <Card><CardTitle sub="The score checks whether the worksheet is complete. It does not judge how fast or how well anyone responded.">4. Complete the after-action worksheet</CardTitle>
          <div className="space-y-6">{issues.map((i, n) => { const r = score?.rows.find((k: any) => k.issue === i.key); return (
            <fieldset key={i.key} className="rounded-lg border border-line p-4"><legend className="px-1 font-semibold">{n + 1}. {i.title}</legend>
              <p className="text-sm text-muted">Exhibit: <a className="link" href={`#${i.exhibit}`}>{x.exhibits.find((e: any) => e.key === i.exhibit)?.title}</a></p>
              <div className="mt-2 space-y-1.5" role="radiogroup" aria-label={`Action for: ${i.title}`}>{i.actions.map((a) => <label key={a.key} className={cx("flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 text-sm", rows[i.key]?.action === a.key ? "border-accent bg-accent-soft" : "border-line")}><input type="radio" name={i.key} className="mt-1" checked={rows[i.key]?.action === a.key} onChange={() => put(i.key, "action", a.key)} />{a.text}</label>)}</div>
              {r?.action_feedback && <p className="mt-2 text-sm"><Badge tone={r.keeps_history ? "positive" : "caution"}>{r.keeps_history ? "Keeps the history" : "Loses some history"}</Badge> {r.action_feedback}</p>}
              <div className="mt-3 grid gap-3 sm:grid-cols-2">{FIELDS.map(([f, l, h]) => <label key={f} className="block text-sm font-medium">{l}<input className={cx(inputClass, "mt-1 font-normal")} type={f === "due_date" ? "date" : "text"} maxLength={300} placeholder={h} value={rows[i.key]?.[f] ?? ""} onChange={(e) => put(i.key, f, e.target.value)} />{r?.missing?.includes(f) && <span className="mt-0.5 block text-xs font-normal text-caution">Still empty</span>}</label>)}</div>
            </fieldset>); })}</div>
          {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
          <div className="no-print mt-4 flex flex-wrap gap-2"><Button type="submit" variant="primary">Check my worksheet</Button><Button onClick={exportCsv}>Export CSV</Button><Button onClick={() => window.print()}><Printer size={15} aria-hidden />Print</Button><ConfirmButton confirmLabel="Clear everything" onConfirm={() => { setRows({}); setScore(null); }}>Clear</ConfirmButton></div>
          <p className="mt-2 text-xs text-muted">Your answers stay on this page. Checking sends them for scoring and nothing is stored.</p></Card>
      </form>
      {score && <Card aria-live="polite"><CardTitle sub={score.basis}>Documentation complete: <span className="num">{score.points} of {score.possible}</span></CardTitle><div className="h-2 overflow-hidden rounded-full bg-surface-2"><div className="h-full bg-positive" style={{ width: `${score.percent}%` }} /></div><p className="mt-3 text-sm">{score.percent === 100 ? "Every field is filled in. Now ask whether a reader outside the room could follow it." : "Fill in the empty fields and check again."}</p></Card>}
      <Card><CardTitle>5. Talk it through</CardTitle><BulletList items={x.debrief} /></Card>
      {x.limits && <Callout title="Limits">{Array.isArray(x.limits) ? x.limits.join(" ") : x.limits}</Callout>}
    </div>
  );
}
