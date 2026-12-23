"use client";
import { EmptyState, inputClass } from "@atlas/ui";
import { useUrlState } from "@/lib/urlstate";
import { useEffect, useState, type ReactNode } from "react";

/** Searchable A to Z list. The search text is kept in the address. `slug` opens and highlights one entry. */
export function TermList({ items, param, noun }: { items: { slug: string; name: string; text: string; body: ReactNode }[]; param: "term" | "measure"; noun: string }) {
  const [u, set] = useUrlState({ q: "", term: "", measure: "" });
  const [q, setQ] = useState(u.q);
  useEffect(() => setQ(u.q), [u.q]);
  const sel = u[param], one = items.find((i) => i.slug === sel);
  const shown = one ? [one] : items.filter((i) => `${i.name} ${i.text}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-center gap-3"><label className="w-full max-w-md"><span className="sr-only">Filter {noun}</span><input type="search" className={inputClass} placeholder={`Filter ${noun}`} value={one ? one.name : q} onChange={(e) => { setQ(e.target.value); if (sel) set({ [param]: "" }); }} onBlur={() => !sel && set({ q }, { replace: true })} /></label>{one && <button type="button" className="link text-sm" onClick={() => { setQ(""); set({ [param]: "", q: "" }); }}>Show all {noun}</button>}<p role="status" className="text-xs text-muted">{shown.length} of {items.length}</p></div>
      {sel && !one && <p className="mb-3 text-sm text-caution">Nothing here has the identifier “{sel}”.</p>}
      {!shown.length ? <EmptyState title="No match">Try a shorter word.</EmptyState> : <dl className="grid gap-3 lg:grid-cols-2">{shown.map((i) => <div key={i.slug} id={i.slug} className="rounded-lg border border-line bg-surface p-4"><dt className="font-semibold">{i.name}</dt><dd className="mt-1 text-sm">{i.body}</dd></div>)}</dl>}
    </div>
  );
}
