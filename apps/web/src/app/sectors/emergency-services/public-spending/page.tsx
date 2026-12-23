import type { Metadata } from "next";
import { Callout, Card, CardTitle } from "@atlas/ui";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { SeriesCard } from "@/components/SeriesCard";

export const metadata: Metadata = { title: "Public spending", description: "State and local government direct spending by function, with definitions and limits." };
const KINDS = [["Operating budget", "Pays for one year of wages, fuel, supplies and services."], ["Capital budget", "Pays for vehicles, buildings and systems that last several years."], ["Grant obligation", "Money a federal agency has committed. It may be paid out over several years."], ["Shared support cost", "Dispatch, technology and human resources that several departments use."]];
export default function Page() {
  return (
    <div className="space-y-5">
      <PageHeader title="Public spending" question="What do state and local governments spend?" crumbs={crumbsFor("/public-spending")} description="Census figures cover state and local governments together, by function. A function is a kind of work and can sit in more than one department." />
      <SeriesCard metric="government-direct-expenditure" entities={["function:police", "function:fire", "function:highways", "function:sewerage", "function:solid-waste"]} title="Direct spending by function" note="Highways, sewerage and solid waste cover far more than emergency work. They show the wider budgets that public works teams belong to." height={420} />
      <div className="grid gap-5 xl:grid-cols-2"><SeriesCard metric="ng911-expenditure-reported" entities={["service:911"]} /><SeriesCard metric="fire-dollar-loss-estimated" entities={["discipline:fire-rescue"]} note="Loss is damage from fire. It is not spending by fire departments." /></div>
      <Card><CardTitle sub="Mixing these leads to double counting.">Four kinds of money</CardTitle><dl className="grid gap-3 sm:grid-cols-2">{KINDS.map(([t, b]) => <div key={t} className="rounded-md border border-line p-3"><dt className="font-medium">{t}</dt><dd className="mt-0.5 text-sm text-muted">{b}</dd></div>)}</dl></Card>
      <Callout tone="caution" title="Not available here">No open national source was found for ambulance service spending, the split between operating and capital budgets, fleet replacement or maintenance. The Atlas shows no estimate for them.</Callout>
      <NextSteps items={[{ href: "/funding", label: "See federal grants and budget guides" }, { href: "/atlas?metric=government-direct-expenditure", label: "See spending by state" }, { href: "/academy/workforce-and-funding", label: "Take the course on workforce and funding" }]} />
    </div>
  );
}
