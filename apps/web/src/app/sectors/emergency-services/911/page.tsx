import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Callout, Card, CardTitle } from "@atlas/ui";
import { LayeredRecordViewer } from "@atlas/visualizations";
import { EMERGENCY_TEXT, NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { SeriesCard } from "@/components/SeriesCard";
import { DetailSections, LinkCard, RecordMeta, SourcesCard, getDetail } from "@/components/content";
import { viewerLayers } from "@/components/records";

export const metadata: Metadata = { title: "911", description: "What happens inside a 911 center, how systems connect and what a call count means." };
export default async function Page() {
  const [d, svc] = await Promise.all([getDetail("capabilities", "911-emergency-communications"), getDetail("services", "911-call-taking")]);
  if (!d) notFound();
  const x = d.details as any, layers = (svc?.details as any)?.layers;
  const links = [["/technology/next-generation-911", "Next Generation 911", "Internet-based 911 that can carry text, data and better location."], ["/technology/computer-aided-dispatch", "Computer-aided dispatch", "The system that logs requests and assignments."], ["/technology/geographic-information-systems", "Geographic information systems", "Maps and address data that route a call to the right center."], ["/archetypes", "Public safety answering point", "The kind of place where 911 calls are answered."], ["/workforce", "Telecommunicators", "The people who answer, ask and coordinate."], ["/academy/911-terminology", "Course: 911 terms", "Learn the words in a few minutes."]];
  return (
    <div className="space-y-5">
      <PageHeader title="911" question="What happens inside a 911 center?" description={d.summary} crumbs={crumbsFor("/911")} badges={<RecordMeta d={d} />} />
      <Callout tone="caution" title="This page cannot take a call">{EMERGENCY_TEXT}</Callout>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]"><div className="min-w-0 space-y-5">
        <Card><DetailSections details={x} only={["purpose", "how_it_works", "who_takes_part"]} /></Card>
        {layers && <Card><CardTitle sub="Generic example. No real center, route or system is shown.">Five layers of call taking</CardTitle><LayeredRecordViewer title="911 call taking" layers={viewerLayers(layers)} /></Card>}
        <Card><DetailSections details={x} only={["key_terms", "coordination", "records_and_measures"]} /></Card></div><aside><SourcesCard d={d} /></aside></div>
      <div className="grid gap-5 xl:grid-cols-2"><SeriesCard metric="reported-911-calls" entities={["service:911"]} note="A call is not an incident. Several people may call about one event, and some calls are accidental." /><SeriesCard metric="ng911-expenditure-reported" entities={["service:911"]} /></div>
      <Card><DetailSections details={x} only={["accessibility_and_equity", "continuity", "common_misunderstandings", "boundaries"]} /></Card>
      <section><h2 className="mb-2 text-lg font-semibold">Go deeper</h2><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{links.map(([h, t, b]) => <LinkCard key={h + t} href={h} title={t}>{b}</LinkCard>)}</div></section>
      <NextSteps items={[{ href: "/follow-an-incident", label: "Watch three reports become one incident" }, { href: "/graph?path=report-to-reconciliation", label: "Trace a report to the final record" }]} />
    </div>
  );
}
