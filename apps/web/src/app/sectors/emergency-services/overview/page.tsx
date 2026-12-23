import type { Metadata } from "next";
import type { Kpi } from "@atlas/types";
import { Badge, Callout, SourceList, Card } from "@atlas/ui";
import { Indicators } from "@/components/Indicators";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { SeriesCard } from "@/components/SeriesCard";
import { api } from "@/lib/api";

export const metadata: Metadata = { title: "National overview", description: "Published national figures on calls, EMS records, fires, declarations, sworn officers and public employment." };
export default async function Page() {
  const o = await api<{ indicators: Kpi[]; sector: any; note: string }>("/overview");
  return (
    <div className="space-y-5">
      <PageHeader title="National overview" question="What do published numbers say about the sector?" crumbs={crumbsFor("/overview")} badges={<><Badge>United States</Badge><Badge>Separate sources and years</Badge></>} description={o.sector.description} />
      <Callout title="Read each figure on its own">{o.note}</Callout>
      <section aria-label="Indicators"><Indicators items={o.indicators} heading="Latest published figures" /></section>
      <section aria-label="Trends" className="grid gap-5 xl:grid-cols-2">
        <SeriesCard metric="covered-employment" entities={["industry:922120-local", "industry:922160-local", "industry:621910-private", "industry:621910-local"]} title="Paid jobs in three industries" note="Jobs, not people. A person with two jobs counts twice, and volunteers are not counted." />
        <SeriesCard metric="fires-estimated" entities={["discipline:fire-rescue"]} />
        <SeriesCard metric="ems-activation-records" entities={["discipline:emergency-medical-services"]} note="An activation is one record for one responding unit. It is not a patient." />
        <SeriesCard metric="disaster-declarations" entities={["declaration:dr", "declaration:em", "declaration:fm"]} />
        <SeriesCard metric="public-employment-fte" entities={["function:police", "function:fire", "function:highways", "function:sewerage", "function:solid-waste"]} title="State and local public employment by function" />
        <SeriesCard metric="federal-grant-obligations" entities={["program:afg", "program:safer", "program:cops", "program:empg", "program:hsgp"]} title="Federal grant obligations" note="These are net amounts. A year falls below zero when cancelled awards are larger than new ones." />
      </section>
      <Card><SourceList sources={o.sector.sources} title="About the sector" /></Card>
      <NextSteps items={[{ href: "/statistics", label: "Explore any measure" }, { href: "/atlas", label: "See the figures by state" }, { href: "/coverage", label: "Check what is missing" }]} />
    </div>
  );
}
