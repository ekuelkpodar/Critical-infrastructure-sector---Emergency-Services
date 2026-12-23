import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading, SyntheticBadge } from "@atlas/ui";
import { NextSteps, ScenarioNotice } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { ScenarioComparison } from "./ScenarioComparison";

export const metadata: Metadata = { title: "Scenario comparison", description: "Run a fictional baseline and a change side by side with the same random draws." };
export default function Page() {
  return (
    <div className="space-y-5">
      <PageHeader title="Scenario comparison" question="How do a baseline and a change compare?" crumbs={crumbsFor("/scenario-comparison")} badges={<SyntheticBadge label="Fictional" />} description="Both runs use the same random draws, so a difference comes from the settings and not from luck." />
      <ScenarioNotice />
      <Suspense fallback={<Loading />}><ScenarioComparison /></Suspense>
      <NextSteps items={[{ href: "/simulation", label: "Explore one model in depth" }, { href: "/continuity", label: "Read about continuity" }]} />
    </div>
  );
}
