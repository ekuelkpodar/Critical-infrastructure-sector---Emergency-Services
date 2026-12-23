"use client";
import { useState } from "react";
import { DataTable, humanize, inputClass } from "@atlas/ui";

type Row = { slug: string; name: string; publisher: string | null; url: string | null; license: string | null; access: string | null; notes: string | null; cited: number; datasets: number };
export function SourceTable({ rows }: { rows: Row[] }) {
  const [q, setQ] = useState("");
  const shown = rows.filter((r) => `${r.name} ${r.publisher} ${r.access}`.toLowerCase().includes(q.toLowerCase()));
  return <div><label className="mb-3 block max-w-md"><span className="sr-only">Filter sources</span><input type="search" className={inputClass} placeholder="Filter by title or publisher" value={q} onChange={(e) => setQ(e.target.value)} /></label>
    <DataTable caption="Sources" rows={shown} pageSize={25} initialSort={{ key: "cited", dir: "desc" }} columns={[
      { key: "name", header: "Source", cell: (r) => <>{r.url ? <a className="link" href={r.url} target="_blank" rel="noreferrer noopener">{r.name}</a> : r.name}{r.notes && <span className="block text-xs text-muted">{r.notes}</span>}</>, value: (r) => r.name },
      { key: "publisher", header: "Publisher" }, { key: "access", header: "How it was read", value: (r) => r.access ? humanize(r.access) : "" }, { key: "license", header: "License" }, { key: "cited", header: "Cited by pages", align: "right" }]} /></div>;
}
