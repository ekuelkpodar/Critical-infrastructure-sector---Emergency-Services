"use client";
import { useId, useRef, useState } from "react";
import { FileSearch, X } from "lucide-react";
import type { Observation } from "@atlas/types";
import { DefinitionList, formatValue } from "@atlas/ui";
import { useApi } from "@/lib/client";
import Link from "./Link";

type Provenance = Pick<Observation, "metric" | "source" | "dataset" | "version">;
type Row = { region: string; period: string; entity_label: string; value: number | null; unit: string; suppression_status: string };
type Props = { name: string; scope: string; coverage?: string | null; p: Provenance; entity?: { key: string; label: string | null }; region: string };

/** From a figure to the edition it came from: what it means, who is counted, where it was found, and the stored rows to reproduce it. */
export function EvidenceDrawer({ name, ...rest }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const show = () => { setOpen(true); ref.current?.showModal(); };
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={show} className="no-print ml-auto inline-flex min-h-6 items-center gap-1 whitespace-nowrap rounded text-xs font-medium text-accent hover:underline"><FileSearch size={14} aria-hidden />Evidence<span className="sr-only"> for {name}</span></button>
      <dialog ref={ref} aria-labelledby={id} onClose={() => setOpen(false)} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
        className="no-print fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-md overflow-y-auto border-l border-line bg-surface p-0 text-left text-fg shadow-xl backdrop:bg-black/50">
        {open && <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-xs font-medium text-muted">Evidence</p><h2 id={id} className="text-lg font-semibold">{name}</h2></div>
            <button type="button" autoFocus onClick={() => ref.current?.close()} className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-fg" aria-label="Close evidence"><X size={18} aria-hidden /></button>
          </div>
          <Body {...rest} />
        </div>}
      </dialog>
    </>
  );
}

function Body({ scope, coverage, p, entity, region }: Omit<Props, "name">) {
  const { metric: m, source: s, dataset: d, version: v } = p;
  const query = `metric=${m.slug}&region=${region}&dataset=${d.slug}${entity ? `&entity=${encodeURIComponent(entity.key)}` : ""}`;
  const rows = useApi<{ rows: Row[] }>(`/observations?${query}&limit=60`);
  const list = rows.data?.rows ?? [];
  const h = "mt-5 text-sm font-semibold";
  return (
    <div className="text-sm">
      <h3 className={h}>What it means</h3>
      <p className="mt-1">{m.definition}</p>
      {coverage && <p className="mt-2"><span className="font-medium">Who is counted: </span>{coverage}</p>}
      <h3 className={h}>Where it comes from</h3>
      <div className="mt-2"><DefinitionList items={[
        ["Publisher", s.publisher ?? s.name], ["Source", s.url ? <a key="s" className="link" href={s.url} target="_blank" rel="noreferrer">{s.name}</a> : s.name], ["Edition", v.label], ["Released", v.released ?? "Not stated"], ["Retrieved", v.retrieved_at],
        ["Found at", v.locator ?? "See the source"], ["Terms", s.license ?? "See the source"], ["Rows in edition", v.row_count == null ? "Not stated" : v.row_count.toLocaleString("en-US")],
        ["Editorial review", v.review_state === "human_reviewed" ? "Reviewed by a person" : "Awaiting review by a person"], ["Checksum", v.checksum ? <code key="c" className="break-all text-xs">{v.checksum}</code> : "None"],
      ]} /></div>
      <h3 className={h}>Reproduce it</h3>
      <p className="mt-1 text-muted">Stored values for {entity?.label ?? "every group"}, {scope}. The CSV repeats the source and limits on every row.</p>
      {rows.error ? <p role="alert" className="mt-2">The stored rows could not be loaded.</p> : !rows.data ? <p className="mt-2 text-muted">Loading stored rows</p> :
        <div className="mt-2 max-h-56 overflow-auto rounded border border-line" tabIndex={0} role="region" aria-label="Stored values"><table className="w-full text-xs"><thead><tr className="border-b border-line text-left"><th className="p-2 font-medium">Year</th>{!entity && <th className="p-2 font-medium">Group</th>}<th className="p-2 text-right font-medium">Value ({m.unit})</th></tr></thead>
          <tbody>{list.map((r, i) => <tr key={i} className="border-b border-line last:border-0"><td className="p-2">{r.period}</td>{!entity && <td className="p-2">{r.entity_label}</td>}<td className="num p-2 text-right">{r.value === null ? "Not available" : formatValue(r.value, r.unit, { compact: false })}</td></tr>)}</tbody></table></div>}
      <p className="mt-2 flex flex-wrap gap-4"><a className="link" href={`/api/v1/observations?${query}&format=csv`}>Download these rows (CSV)</a><Link className="link" href="/methodology">How figures are checked</Link></p>
      {(m.limitations || d.limitations) && <><h3 className={h}>Limits</h3><p className="mt-1">{[m.limitations, d.limitations].filter(Boolean).join(" ")}</p></>}
    </div>
  );
}
