import type { Metadata } from "next";
import { Callout, Card, CardTitle } from "@atlas/ui";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { SeriesCard } from "@/components/SeriesCard";

export const metadata: Metadata = { title: "Workforce trends", description: "Paid employment, pay, public employment and sworn officers, each from its own source." };
const IND = ["industry:922120-local", "industry:922160-local", "industry:621910-private", "industry:621910-local"];
export default function Page() {
  return (
    <div className="space-y-5">
      <PageHeader title="Workforce trends" question="How is paid employment changing?" crumbs={crumbsFor("/workforce-trends")} description="Three surveys count three different things: jobs in an industry, public employees by function and sworn officers in one census year. They overlap, so they are shown apart." />
      <div className="grid gap-5 xl:grid-cols-2">
        <SeriesCard metric="covered-employment" entities={IND} title="Jobs covered by unemployment insurance" />
        <SeriesCard metric="average-annual-pay" entities={IND} title="Average annual pay" note="Pay is total wages divided by average jobs. It is not a salary for a job title, and it is not adjusted for inflation." />
        <SeriesCard metric="public-employment-fte" entities={["function:police", "function:fire", "function:highways", "function:sewerage", "function:solid-waste"]} title="State and local employees, full-time equivalent" />
        <SeriesCard metric="law-enforcement-sworn-officers" entities={["agency_type:all"]} title="Sworn officers, 2018 census" />
      </div>
      <Card><CardTitle>Career, volunteer and combination</CardTitle><dl className="grid gap-3 text-sm sm:grid-cols-3">{[["Career", "Staff are paid for their work. They appear in payroll data."], ["Volunteer", "Members serve without a wage, though some receive a small payment. Payroll data misses most of them."], ["Combination", "Paid staff and volunteers work side by side. A payroll count shows only part of the team."]].map(([t, b]) => <div key={t} className="rounded-md border border-line p-3"><dt className="font-medium">{t}</dt><dd className="mt-0.5 text-muted">{b}</dd></div>)}</dl></Card>
      <Callout tone="caution" title="Not available here">No national figure is loaded for volunteer firefighters, emergency management staff, training participation or occupation-level wages. The Bureau of Labor Statistics page with occupation wages refused automated access, so it was not loaded.</Callout>
      <NextSteps items={[{ href: "/workforce", label: "Read about the roles" }, { href: "/volunteering", label: "Understand the volunteer gap" }, { href: "/atlas?metric=covered-employment", label: "See jobs by state" }]} />
    </div>
  );
}
