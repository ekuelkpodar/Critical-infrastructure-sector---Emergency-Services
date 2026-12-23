import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading, SyntheticBadge } from "@atlas/ui";
import { NextSteps, ScenarioNotice } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { IncidentRecordViewer } from "@/components/sections";
import { IncidentJourney } from "./IncidentJourney";

export const metadata: Metadata = { title: "Follow an incident", description: "Replay a fictional storm: three reports, one incident, two participating disciplines and one completed task." };
export default function Page() {
  return (
    <div className="space-y-5">
      <PageHeader title="Follow an incident" question="Why can three reports be one incident?" crumbs={crumbsFor("/follow-an-incident")} badges={<SyntheticBadge label="Fictional" />} description="After a storm, three people report a fallen tree. Step through the records to see what is counted at each moment, then change one thing and compare." />
      <ScenarioNotice />
      <Suspense fallback={<Loading label="Loading the scenario" rows={3} />}><IncidentJourney /></Suspense>
      <IncidentRecordViewer />
      <NextSteps items={[{ href: "/follow-a-request", label: "Follow a request for supplies" }, { href: "/incident-reporting", label: "See how records become statistics" }, { href: "/academy/incident-deduplication", label: "Take the course on duplicate reports" }]} />
    </div>
  );
}
