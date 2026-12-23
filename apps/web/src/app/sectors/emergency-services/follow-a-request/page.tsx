import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading, SyntheticBadge } from "@atlas/ui";
import { NextSteps, ScenarioNotice } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { RequestJourney } from "./RequestJourney";

export const metadata: Metadata = { title: "Follow a request", description: "Track 100 fictional recovery kits from request to commitment, shipment, receipt, inspection and issue." };
export default function Page() {
  return (
    <div className="space-y-5">
      <PageHeader title="Follow a request" question="Where did the 100 kits go?" crumbs={crumbsFor("/follow-a-request")} badges={<SyntheticBadge label="Fictional" />} description="An invented community asks its neighbors for 100 recovery kits. Each stage has its own record, person and evidence. Follow the ledger until every kit is accounted for." />
      <ScenarioNotice />
      <Suspense fallback={<Loading label="Loading the scenario" rows={3} />}><RequestJourney /></Suspense>
      <NextSteps items={[{ href: "/simulation?model=mutual-aid-ledger", label: "Change the quantities yourself" }, { href: "/tabletop", label: "Fix a set of records that disagree" }, { href: "/academy/mutual-aid-accounting", label: "Take the course on mutual aid records" }]} />
    </div>
  );
}
