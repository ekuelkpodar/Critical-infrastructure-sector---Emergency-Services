import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading, SyntheticBadge } from "@atlas/ui";
import { NextSteps, ScenarioNotice } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { SimulationLab } from "./SimulationLab";

export const metadata: Metadata = { title: "Simulation lab", description: "Eight small fictional models about counting, supplies, records, training, public information, recovery, restoration and networks." };
export default function Page() {
  return (
    <div className="space-y-5">
      <PageHeader title="Simulation lab" question="What happens if one assumption changes?" crumbs={crumbsFor("/simulation")} badges={<SyntheticBadge label="All results are fictional" />} description="Pick a small model, change its settings and run it. The same settings and seed always give the same answer." />
      <ScenarioNotice>Every model uses an invented community. Results say nothing about a real agency and are not planning advice.</ScenarioNotice>
      <Suspense fallback={<Loading label="Loading models" />}><SimulationLab /></Suspense>
      <NextSteps items={[{ href: "/scenario-comparison", label: "Compare a baseline with a change" }, { href: "/tabletop", label: "Work through a tabletop exercise" }, { href: "/academy/queue-models", label: "Learn how queue models work" }]} />
    </div>
  );
}
