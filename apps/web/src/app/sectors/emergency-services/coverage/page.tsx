import type { Metadata } from "next";
import { Callout, Card, CardTitle } from "@atlas/ui";
import Link from "@/components/Link";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { api } from "@/lib/api";

export const metadata: Metadata = { title: "Coverage", description: "Which years, areas and values are loaded, which are missing, and why." };
const GAPS = [["State 911 call and fee tables", "The publisher refused automated access. National figures come from one report."], ["National NERIS totals", "None were found. NFIRS stops at 2025, and no value is shown for 2026."], ["Volunteer firefighters", "No loaded employment series counts volunteers."], ["Emergency management staffing", "No national count was found in an open source."], ["Occupation wages", "The publisher refused automated access."], ["Training participation", "No open national series was found."], ["Public employment and spending after 2023", "Newer Census files were not loaded."]];
export default async function Page() {
  const c = await api<any>("/coverage");
  return (
    <div className="space-y-5">
      <PageHeader title="Coverage" question="What is missing?" crumbs={crumbsFor("/coverage")} description={c.note} />
      <Card><CardTitle sub="A cell is one measure for one group, area and year.">Loaded measures</CardTitle><div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Coverage by measure"><table className="w-full min-w-[760px] text-sm"><caption className="sr-only">Years, areas and missing values by measure</caption><thead className="text-left text-xs text-muted"><tr>{["Measure", "Years", "Areas", "With a value", "Without a value, and why"].map((h) => <th key={h} scope="col" className="py-1.5 pr-3">{h}</th>)}</tr></thead><tbody>{c.items.map((i: any) => { const ok = i.states.none ?? 0, pct = Math.round((100 * ok) / Math.max(1, i.cells)); return <tr key={i.metric + i.dataset} className="border-t border-line align-top"><th scope="row" className="py-2 pr-3 text-left font-medium"><Link className="link" href={`/statistics?metric=${i.metric}`}>{i.name}</Link><span className="block text-xs font-normal text-muted">{i.dataset_name}</span></th><td className="num whitespace-nowrap py-2 pr-3">{i.first}{i.last !== i.first ? ` to ${i.last}` : ""}</td><td className="py-2 pr-3">{[i.areas.nation && "Nation", i.areas.state && `${i.areas.state} of 51 (states and DC)`, i.areas.territory && `${i.areas.territory} territories`].filter(Boolean).join(", ")}</td><td className="py-2 pr-3"><span className="num">{ok.toLocaleString("en-US")} of {i.cells.toLocaleString("en-US")}</span><span aria-hidden className="mt-1 block h-1.5 w-28 rounded bg-surface-2"><span className="block h-1.5 rounded" style={{ width: `${pct}%`, background: "var(--series-1)" }} /></span></td><td className="py-2">{Object.entries(i.states).filter(([k]) => k !== "none").map(([k, n]) => `${c.states[k] ?? k}: ${(n as number).toLocaleString("en-US")}`).join("; ") || "None"}</td></tr>; })}</tbody></table></div></Card>
      <Card><CardTitle>Known gaps</CardTitle><dl className="grid gap-3 sm:grid-cols-2">{GAPS.map(([t, b]) => <div key={t} className="rounded-md border border-line p-3"><dt className="font-medium">{t}</dt><dd className="mt-0.5 text-sm text-muted">{b}</dd></div>)}</dl></Card>
      <Callout title="Coverage is not service">Low coverage means that few agencies reported or that a file is not loaded. It says nothing about how well people are served.</Callout>
      <NextSteps items={[{ href: "/data", label: "Read about each dataset" }, { href: "/academy/geographic-coverage", label: "Learn to read coverage" }]} />
    </div>
  );
}
