"use client";
import { useState } from "react";
import { Badge, Button, Callout, Card, CardTitle, EmptyState, ErrorState, Field, Loading, Select, cx, humanize, inputClass } from "@atlas/ui";
import Link from "@/components/Link";
import { ConfirmButton } from "@/components/ConfirmButton";
import { useApp } from "@/components/Providers";
import { apiSend, useApi } from "@/lib/client";

export function Admin() {
  const { me } = useApp();
  const staff = !!me?.authenticated && ["reviewer", "administrator"].includes(me.role);
  const admin = me?.role === "administrator";
  const queue = useApi<{ items: any[]; can_publish: boolean }>(staff ? "/admin/review" : null);
  const users = useApi<{ roles: string[]; items: any[] }>(admin ? "/admin/users" : null);
  const audit = useApi<{ items: any[] }>(admin ? "/admin/audit?limit=60" : null);
  const [msg, setMsg] = useState<string | null>(null);
  if (me === null) return <Loading label="Checking session" rows={1} />;
  if (!staff) return <EmptyState title="Reviewer access required" action={<Link href="/account" className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-fg">Go to account</Link>}>This area is for reviewers and administrators. Roles are granted by an administrator, or from the command line with <code>atlas set-role</code>.</EmptyState>;

  async function decide(id: number, approve: boolean) { setMsg(null); try { await apiSend("POST", `/admin/review/${id}`, { approve }); queue.reload(); audit.reload(); setMsg(approve ? "Approved and published." : "Rejected."); } catch (e: any) { setMsg(e.message); } }
  async function setRole(id: number, role: string) { setMsg(null); try { await apiSend("PUT", `/admin/users/${id}/role`, { role }); users.reload(); audit.reload(); setMsg("Role updated."); } catch (e: any) { setMsg(e.message); } }

  return (
    <div className="space-y-5">
      <Callout title="Keep the record honest">Confirm a review only after a person has read the page and checked its sources. The Atlas shows the review state to every reader.</Callout>
      {msg && <p role="status" className="rounded-md bg-surface-2 p-2 text-sm">{msg}</p>}
      <Card>
        <CardTitle sub="New dataset versions wait here in the Validated state. Publishing makes them visible on the public site; rejecting keeps them out permanently.">Review queue</CardTitle>
        {queue.loading ? <Loading rows={1} /> : queue.error ? <ErrorState message={queue.error} onRetry={queue.reload} /> : queue.data!.items.length === 0 ? <p className="text-sm text-muted">The queue is empty. Run an ingestion command (for example <code>atlas ingest fema</code>) to create an item.</p> : (
          <ul className="space-y-3">
            {queue.data!.items.map((it) => (
              <li key={it.id} className="rounded-lg border border-line p-3">
                <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{it.title}</span><Badge tone={it.state === "pending" ? "caution" : it.state === "approved" ? "positive" : "danger"}>{it.state}</Badge><span className="text-xs text-muted">submitted {String(it.submitted_at).slice(0, 16).replace("T", " ")}</span></div>
                {it.quality && <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">{Object.entries(it.quality).filter(([, v]) => typeof v !== "object").map(([k, v]) => <div key={k}><dt className="inline">{k.replace(/_/g, " ")}: </dt><dd className="num inline font-medium text-fg">{String(v)}</dd></div>)}</dl>}
                {it.quality?.rejections && Object.keys(it.quality.rejections).length > 0 && <p className="mt-1 text-xs text-caution">Rejected rows: {Object.entries(it.quality.rejections).map(([k, v]) => `${k} ${v}`).join(", ")}</p>}
                {it.notes && <p className="mt-1 text-xs text-muted">Notes: {it.notes}</p>}
                {it.state === "pending" && <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="primary" disabled={!queue.data!.can_publish} title={queue.data!.can_publish ? undefined : "Only an administrator can publish"} onClick={() => decide(it.id, true)}>Approve and publish</Button><Button size="sm" onClick={() => decide(it.id, false)}>Reject</Button></div>}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <ContentWorkflow admin={admin} onDone={(m) => { setMsg(m); audit.reload(); }} />
      <Ingestion admin={admin} onDone={(m) => { setMsg(m); audit.reload(); }} />
      {admin && (
        <>
          <Card>
            <CardTitle sub="Self-registration grants only learner or assessment roles. Elevated roles are assigned here.">Users and roles</CardTitle>
            {users.loading ? <Loading rows={1} /> : users.error ? <ErrorState message={users.error} onRetry={users.reload} /> : (
              <div className="overflow-x-auto"><table className="w-full text-sm"><caption className="sr-only">Users</caption><thead className="text-left text-xs text-muted"><tr><th scope="col" className="py-1.5 pr-3">Email</th><th scope="col" className="py-1.5 pr-3">Name</th><th scope="col" className="py-1.5 pr-3">Role</th><th scope="col" className="py-1.5">Joined</th></tr></thead>
                <tbody>{users.data!.items.map((u) => <tr key={u.id} className="border-t border-line"><td className="py-1.5 pr-3">{u.email}</td><td className="py-1.5 pr-3">{u.display_name ?? "Not set"}</td>
                  <td className="py-1.5 pr-3"><label><span className="sr-only">Role for {u.email}</span><select className="rounded border border-line bg-surface px-2 py-1 text-sm" value={u.role} disabled={u.id === me!.id} onChange={(e) => setRole(u.id, e.target.value)}>{users.data!.roles.map((r) => <option key={r} value={r}>{r.replace(/_/g, " ")}</option>)}</select></label></td>
                  <td className="py-1.5 text-muted">{String(u.created_at).slice(0, 10)}</td></tr>)}</tbody></table></div>
            )}
          </Card>
          <Card>
            <CardTitle sub="Security-relevant actions. Private answers are never written to this log.">Audit log</CardTitle>
            {audit.loading ? <Loading rows={1} /> : audit.error ? <ErrorState message={audit.error} onRetry={audit.reload} /> : (
              <ul className="max-h-96 divide-y divide-line overflow-y-auto text-sm">{audit.data!.items.map((a) => <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 py-1.5"><span className="num text-xs text-muted">{String(a.at).slice(0, 19).replace("T", " ")}</span><span className={cx("font-mono text-xs", /failed|reject|delete/.test(a.action) && "text-caution")}>{a.action}</span><span className="text-muted">{a.target ?? ""}</span><span className="ml-auto text-xs text-muted">{a.actor_role ?? "system"}{a.actor_id ? ` #${a.actor_id}` : ""}</span></li>)}</ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function ContentWorkflow({ admin, onDone }: { admin: boolean; onDone: (m: string) => void }) {
  const [table, setTable] = useState(""), [state, setState] = useState(""), [open, setOpen] = useState<string | null>(null), [form, setForm] = useState({ summary: "", reason: "" });
  const qs = new URLSearchParams({ ...(table ? { table } : {}), ...(state ? { state } : {}) });
  const d = useApi<any>(`/admin/content${qs.size ? `?${qs}` : ""}`);
  async function act(i: any, body: any, done: string) { try { await apiSend("POST", `/admin/content/${i.table}/${i.slug}`, body); setOpen(null); setForm({ summary: "", reason: "" }); d.reload(); onDone(done); } catch (e: any) { onDone(e.message); } }
  const ready = form.reason.trim().length >= 5;
  const tables: string[] = Array.isArray(d.data?.tables) ? d.data.tables.map((t: any) => t.table ?? t) : Object.keys(d.data?.tables ?? {});
  return <Card><CardTitle sub="Draft, check, approve, publish, correct or retract a page. A correction keeps the earlier text and shows a note to readers.">Content workflow</CardTitle>
    <div className="mb-3 grid gap-3 sm:grid-cols-2"><Select label="Record type" value={table} onChange={setTable} options={[{ value: "", label: "All types" }, ...tables.map((t) => ({ value: t, label: humanize(t) }))]} /><Select label="State" value={state} onChange={setState} options={[{ value: "", label: "All states" }, ...Object.keys(d.data?.counts ?? {}).map((k) => ({ value: k, label: `${humanize(k)} (${d.data.counts[k]})` }))]} /></div>
    {d.loading && !d.data ? <Loading rows={1} /> : d.error ? <ErrorState message={d.error} onRetry={d.reload} /> : <><p className="mb-2 text-xs text-muted">Showing {d.data.items.length} of {d.data.total}</p><ul className="max-h-[30rem] divide-y divide-line overflow-y-auto" tabIndex={0} aria-label="Content records">{d.data.items.map((i: any) => { const id = `${i.table}/${i.slug}`; return <li key={id} className="py-2.5"><div className="flex flex-wrap items-center gap-2"><Link className="link font-medium" href={i.route ?? "/"}>{i.name}</Link><Badge>{i.type_label}</Badge><Badge>{humanize(i.status)}</Badge><Badge tone={i.review_state === "human_reviewed" ? "positive" : "caution"}>{humanize(i.review_state)}</Badge><Button size="sm" className="ml-auto" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>Change</Button></div>
      {open === id && <div className="mt-3 space-y-3 rounded-md bg-surface-2 p-3"><Field label="Reason" hint="Required for every change. It is kept in the revision history."><input className={inputClass} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field><div className="flex flex-wrap gap-2">{i.next.map((n: string) => <Button key={n} size="sm" disabled={!ready} onClick={() => act(i, { action: "transition", target: n, reason: form.reason }, `${i.name}: ${humanize(n)}.`)}>Move to {humanize(n).toLowerCase()}</Button>)}{i.review_state !== "human_reviewed" && <ConfirmButton disabled={!ready} confirmLabel="Yes, I read it and checked the sources" onConfirm={() => act(i, { action: "confirm_review", reason: form.reason }, `${i.name}: review confirmed.`)}>Confirm my review</ConfirmButton>}</div>
        <Field label="Corrected summary"><textarea className={inputClass} rows={2} value={form.summary} placeholder={i.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></Field><Button size="sm" variant="primary" disabled={!admin || !form.summary.trim() || !form.reason.trim()} onClick={() => act(i, { action: "correct", ...form }, `${i.name}: correction published.`)}>Publish correction</Button></div>}</li>; })}</ul></>}</Card>;
}
function Ingestion({ admin, onDone }: { admin: boolean; onDone: (m: string) => void }) {
  const d = useApi<any>("/admin/ingestion"), [reason, setReason] = useState<Record<string, string>>({});
  return <Card><CardTitle sub={d.data?.note}>Data loading and editions</CardTitle>{d.loading && !d.data ? <Loading rows={1} /> : d.error ? <ErrorState message={d.error} onRetry={d.reload} /> : <ul className="divide-y divide-line text-sm">{d.data.editions.map((e: any) => <li key={e.id} className="flex flex-wrap items-center gap-2 py-2"><span className="min-w-0 flex-1 basis-60"><span className="font-medium">{e.dataset_name ?? e.dataset}</span> <span className="text-muted">{e.label}</span></span><Badge>{humanize(e.status ?? e.state ?? "")}</Badge>{admin && /publish/i.test(e.status ?? e.state ?? "") && <><label><span className="sr-only">Reason to retract {e.label}</span><input className={cx(inputClass, "!w-48 !py-1 text-xs")} placeholder="Reason to retract" value={reason[e.id] ?? ""} onChange={(v) => setReason({ ...reason, [e.id]: v.target.value })} /></label><ConfirmButton confirmLabel="Retract this edition" onConfirm={async () => { try { await apiSend("POST", `/admin/editions/${e.id}/retract`, { reason: reason[e.id] || "" }); d.reload(); onDone("Edition retracted."); } catch (x: any) { onDone(x.message); } }}>Retract</ConfirmButton></>}</li>)}</ul>}</Card>;
}
