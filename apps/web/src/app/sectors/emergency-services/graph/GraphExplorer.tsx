"use client";
import { useEffect, useMemo, useState } from "react";
import type { GraphPayload } from "@atlas/types";
import { Badge, Button, Callout, Card, CardTitle, DataTable, EmptyState, ErrorState, Loading, Select, cx, humanize, inputClass } from "@atlas/ui";
import { GRAPH_FAMILIES, GraphView, familyOf, useChartTheme } from "@atlas/visualizations";
import Link from "@/components/Link";
import { relText } from "@/components/content";
import { useApi } from "@/lib/client";
import { useUrlState } from "@/lib/urlstate";

const KIND: Record<string, [string, "positive" | "neutral" | "synthetic"]> = { sourced: ["From a source", "positive"], inferred: ["Editorial inference", "neutral"], synthetic: ["Fictional", "synthetic"] };
const typeName = (t: string) => t.replace(/([a-z])([A-Z])/g, "$1 $2");

export function GraphExplorer() {
  const [s, set] = useUrlState({ families: "", rels: "", kinds: "", q: "", center: "", depth: "1", path: "", node: "", layout: "cose" });
  const theme = useChartTheme();
  const [draft, setDraft] = useState(s.q);
  useEffect(() => setDraft(s.q), [s.q]);
  // With nothing chosen, start from disciplines and services: the whole graph at once is unreadable.
  const fams = s.families ? s.families.split(",") : s.center || s.q || s.path ? [] : ["discipline", "service"];
  const types = fams.flatMap((f) => GRAPH_FAMILIES.find((x) => x.key === f)?.types ?? []);
  const qs = new URLSearchParams();
  if (s.path) qs.set("path", s.path);
  else {
    if (types.length) qs.set("types", types.join(","));
    if (s.rels) qs.set("rels", s.rels);
    if (s.q) qs.set("q", s.q);
    if (s.center) { qs.set("center", s.center); qs.set("depth", s.depth); }
  }
  if (s.kinds) qs.set("kinds", s.kinds);
  qs.set("limit", "300");
  const g = useApi<GraphPayload>(`/graph?${qs}`);
  const selected = s.node || s.center || "";
  const node = useApi<any>(selected ? `/graph/node?key=${encodeURIComponent(selected)}` : null);
  const meta = g.data?.meta, nodes = g.data?.nodes ?? [], edges = g.data?.edges ?? [];
  const label = useMemo(() => new Map(nodes.map((n) => [n.key, n.label])), [g.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const highlight = useMemo(() => g.data?.highlight ?? [], [g.data]);
  const toggleFamily = (k: string) => set({ families: (fams.includes(k) ? fams.filter((f) => f !== k) : [...fams, k]).join(","), path: "" });
  const pick = (k: string) => set({ node: k });
  const nodeBtn = (k: string) => <button type="button" aria-pressed={selected === k} className={cx("link text-left", selected === k && "font-semibold")} onClick={() => pick(k)}>{label.get(k) ?? k}</button>;

  return (
    <div className="space-y-5">
      <Card className="no-print space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <form className="flex min-w-56 flex-1 items-end gap-2" onSubmit={(e) => { e.preventDefault(); set({ q: draft.trim(), path: "", center: "", node: "" }); }}>
            <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-muted">Find<input className={inputClass} type="search" placeholder="For example: dispatch, mutual aid, FEMA" value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
            <Button type="submit" variant="primary">Search</Button>
          </form>
          <Select label="Relationship" value={s.rels} onChange={(v) => set({ rels: v, path: "" })} options={[{ value: "", label: "All relationships" }, ...Object.entries(meta?.rels ?? {}).map(([k, n]) => ({ value: k, label: `${relText(k, "out")} (${n})` }))]} />
          <Select label="Basis" value={s.kinds} onChange={(v) => set({ kinds: v })} options={[{ value: "", label: "Any basis" }, ...Object.entries(KIND).map(([value, [l]]) => ({ value, label: l }))]} />
          <Select label="Layout" value={s.layout} onChange={(v) => set({ layout: v })} options={[{ value: "cose", label: "Natural" }, { value: "concentric", label: "Rings" }, { value: "breadthfirst", label: "Levels" }, { value: "circle", label: "Circle" }]} />
          <Button onClick={() => set({ families: "", rels: "", kinds: "", q: "", center: "", path: "", node: "", depth: "1", layout: "cose" })}>Reset</Button>
        </div>
        <div role="group" aria-label="Record types" className="flex flex-wrap items-center gap-1.5"><span className="mr-1 text-xs font-medium text-muted">Show</span>
          {GRAPH_FAMILIES.map((f) => { const on = fams.includes(f.key); return (
            <button key={f.key} type="button" aria-pressed={on} onClick={() => toggleFamily(f.key)} className={cx("inline-flex min-h-6 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium", on ? "border-fg bg-surface-2 text-fg" : "border-line bg-surface text-muted hover:text-fg")}><span aria-hidden className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: theme.series[f.slot] }} />{f.label}<span className="num">{f.types.reduce((a, t) => a + (meta?.types[t] ?? 0), 0)}</span></button>); })}
        </div>
        {meta && <div className="flex flex-wrap items-center gap-2"><span className="text-xs font-medium text-muted">Guided paths</span>
          {meta.guided_paths.map((p) => <button key={p.slug} type="button" aria-pressed={s.path === p.slug} onClick={() => set({ path: s.path === p.slug ? "" : p.slug, node: "", center: "", q: "" })} className={cx("min-h-6 rounded-full border px-2.5 py-1 text-xs font-medium", s.path === p.slug ? "border-transparent bg-accent text-accent-fg" : "border-line bg-surface text-muted hover:text-fg")}>{p.title}</button>)}</div>}
      </Card>

      {g.data?.path && <Card><h2 className="font-semibold">{g.data.path.title}</h2><p className="mt-1 text-sm text-muted">{g.data.path.description}</p>
        <ol className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">{g.data.path.keys.map((k, i) => <li key={k} className="flex items-center gap-1.5">{i > 0 && <span aria-hidden className="text-muted">→</span>}{nodeBtn(k)}</li>)}</ol></Card>}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardTitle sub={g.data ? `${nodes.length} records and ${edges.length} links shown, of ${meta!.total_nodes} and ${meta!.total_edges}.${g.data.truncated ? " Narrow the filters to see the rest." : ""}` : undefined}
            action={<a className="rounded border border-line bg-surface px-2 py-1 text-sm font-medium hover:bg-surface-2" href={`/api/v1/graph/export${types.length || s.rels ? `?${new URLSearchParams({ ...(types.length ? { types: types.join(",") } : {}), ...(s.rels ? { rels: s.rels } : {}) })}` : ""}`} download>Export JSON</a>}>{s.center ? "Neighborhood" : s.path ? "Guided path" : "Graph"}</CardTitle>
          {g.loading && !g.data ? <Loading label="Loading graph" rows={3} /> : g.error ? <ErrorState message={g.error} onRetry={g.reload} /> : !nodes.length ? <EmptyState title="Nothing matches these filters">Reset the filters or search for another word.</EmptyState>
            : <GraphView title="Emergency services knowledge graph" nodes={nodes} edges={edges} highlight={highlight} selected={selected || null} onSelect={(k) => set({ node: k ?? "" })} layout={s.layout as any} />}
          <p className="mt-2 text-xs text-muted">Arrows show direction. Color and shape show the type. Drag to move, scroll to zoom. The tables below hold the same records and links and work with a keyboard.</p>
        </Card>
        <Card aria-live="polite">
          {!selected ? (
            <div className="text-sm text-muted"><h2 className="mb-1 text-base font-semibold text-fg">Details</h2><p>Choose a record in the graph or the tables to see its links and their evidence.</p>
              <h3 className="mt-4 text-sm font-semibold text-fg">Key</h3><ul className="mt-1 space-y-1">{GRAPH_FAMILIES.map((f) => <li key={f.key} className="flex items-center gap-2"><span aria-hidden className="inline-block h-3 w-3 rounded-sm" style={{ background: theme.series[f.slot] }} />{f.label} <span className="text-xs">({f.shape.replace("-", " ")})</span></li>)}</ul></div>
          ) : node.loading ? <Loading label="Loading record" rows={2} /> : node.error || !node.data ? <ErrorState message={node.error ?? "Not found"} onRetry={node.reload} /> : (
            <div>
              <div className="flex flex-wrap items-center gap-1.5"><Badge>{typeName(node.data.type)}</Badge>{node.data.classification === "synthetic" && <Badge tone="synthetic">Fictional</Badge>}</div>
              <h2 className="mt-2 text-lg font-semibold">{node.data.label}</h2>
              {node.data.summary && <p className="mt-1 text-sm text-muted">{node.data.summary}</p>}
              <div className="no-print mt-3 flex flex-wrap gap-2">
                {node.data.route && <Link href={node.data.route} className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-fg">Open page</Link>}
                {s.center === node.data.key ? <Button size="sm" onClick={() => set({ depth: s.depth === "1" ? "2" : "1" })}>{s.depth === "1" ? "Expand to 2 steps" : "Back to 1 step"}</Button> : <Button size="sm" onClick={() => set({ center: node.data.key, node: "", path: "", q: "", families: "", depth: "1" })}>Show neighborhood</Button>}
              </div>
              <h3 className="mt-4 text-sm font-semibold">Links ({node.data.relationships.length})</h3>
              <ul className="mt-1 max-h-[28rem] space-y-2 overflow-y-auto pr-1 text-sm" tabIndex={0} aria-label="Links and evidence">{node.data.relationships.map((r: any) => { const k = KIND[r.link_kind] ?? KIND.inferred; return (
                <li key={r.id} className="rounded-md border border-line p-2"><p><span className="text-muted">{relText(r.rel, r.direction)} </span><button type="button" className="link text-left" onClick={() => pick(r.other.key)}>{r.other.label}</button></p>
                  <p className="mt-1 flex flex-wrap gap-1"><Badge tone={k[1]}>{k[0]}</Badge><Badge>Confidence: {r.confidence}</Badge></p>
                  <details className="mt-1 text-xs text-muted"><summary className="cursor-pointer">Evidence</summary><dl className="mt-1 space-y-0.5">{([["Evidence", r.evidence], ["Source", r.source_identifier && (r.citation_url ? <a className="link" href={r.citation_url} target="_blank" rel="noreferrer noopener">{r.source_identifier}</a> : r.source_identifier)], ["Why this confidence", r.confidence_rationale], ["Scope", r.scope], ["Valid", r.valid_from || r.valid_to ? `${r.valid_from ?? "earlier"} to ${r.valid_to ?? "now"}` : null], ["Review", r.review_state && humanize(r.review_state)], ["Published", r.publication_date], ["Check status", r.verification_status && humanize(r.verification_status)]] as [string, any][]).filter(([, v]) => v).map(([t, v]) => <div key={t}><dt className="inline font-medium text-fg">{t}: </dt><dd className="inline">{v}</dd></div>)}</dl></details></li>); })}</ul>
            </div>
          )}
        </Card>
      </div>
      {nodes.length > 0 && <div className="grid gap-5 xl:grid-cols-2">
        <Card><CardTitle sub="Choosing a record here selects it in the graph.">Records shown</CardTitle><DataTable caption="Records shown in the graph" rows={nodes} pageSize={15} dense initialSort={{ key: "label", dir: "asc" }} columns={[
          { key: "label", header: "Record", cell: (n) => nodeBtn(n.key), value: (n) => n.label }, { key: "type", header: "Type", value: (n) => familyOf(n.type).label }, { key: "deg", header: "Links shown", align: "right", value: (n) => edges.filter((e) => e.source === n.key || e.target === n.key).length }]} /></Card>
        <Card><CardTitle sub="Read each row as a sentence, from left to right.">Links shown</CardTitle><DataTable caption="Links shown in the graph" rows={edges} pageSize={15} dense columns={[
          { key: "source", header: "From", cell: (e) => nodeBtn(e.source), value: (e) => label.get(e.source) ?? e.source }, { key: "rel", header: "Relationship", value: (e) => relText(e.rel, "out") }, { key: "target", header: "To", cell: (e) => nodeBtn(e.target), value: (e) => label.get(e.target) ?? e.target }, { key: "kind", header: "Basis", value: (e) => (KIND[e.link_kind ?? "inferred"] ?? KIND.inferred)[0] }]} /></Card>
      </div>}
      <Callout title="What a line does not mean">A link shows that two ideas are related. It does not show how much one depends on the other, and it names no real place or organization as critical.</Callout>
    </div>
  );
}
