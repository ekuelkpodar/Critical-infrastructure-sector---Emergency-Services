import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, Callout, DefinitionList, Loading } from "@atlas/ui";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { TermList } from "@/components/TermList";
import { getList } from "@/components/content";
import { api } from "@/lib/api";

export const metadata: Metadata = { title: "Definitions", description: "What a report, call, incident, response, activation, patient, transport and closure each count." };
export default async function Page() {
  const [list, m] = await Promise.all([getList("measure_definitions"), api<any>("/metrics")]);
  return (
    <div className="space-y-5">
      <PageHeader title="Definitions" question="What exactly is being counted?" crumbs={crumbsFor("/definitions")} badges={<Badge>{list.items.length} measures</Badge>} description="Most mistakes with emergency figures come from mixing words that sound alike. Each entry says what is counted and what the count does not mean." />
      <Suspense fallback={<Loading />}><TermList param="measure" noun="definitions" items={(list.items as any[]).map((i) => ({ slug: i.slug, name: i.name, text: `${i.summary} ${i.details.definition}`, body: <DefinitionList items={[["Definition", i.details.definition], ["Counts", i.details.counts], ["Does not mean", i.details.does_not_mean], ["Clock or basis", i.details.clock_or_basis], ["Can be used with", (i.details.compatible_with ?? []).join("; ")], ["Usual source", i.details.typical_source]]} /> }))} /></Suspense>
      <section><h2 className="mb-2 text-lg font-semibold">Published measures in the Atlas</h2><div className="overflow-x-auto rounded-lg border border-line bg-surface p-3" tabIndex={0} role="region" aria-label="Published measures"><table className="w-full min-w-[640px] text-sm"><caption className="sr-only">Published measures and their definitions</caption><thead className="text-left text-xs text-muted"><tr><th scope="col" className="py-1.5 pr-3">Measure</th><th scope="col" className="py-1.5 pr-3">Unit</th><th scope="col" className="py-1.5">Definition</th></tr></thead><tbody>{m.metrics.map((x: any) => <tr key={x.slug} className="border-t border-line align-top"><th scope="row" className="py-2 pr-3 text-left font-medium">{x.name}</th><td className="py-2 pr-3">{x.unit}</td><td className="py-2">{x.definition}</td></tr>)}</tbody></table></div></section>
      <Callout title="Do not add across definitions">A call, an incident, a response and a patient record can all come from one event. Their totals overlap.</Callout>
      <NextSteps items={[{ href: "/follow-an-incident", label: "See the definitions at work" }, { href: "/comparison?mode=figures", label: "Test two figures" }]} />
    </div>
  );
}
