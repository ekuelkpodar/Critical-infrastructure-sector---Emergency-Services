import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, Loading } from "@atlas/ui";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { AtlasExplorer } from "./AtlasExplorer";

export const metadata: Metadata = { title: "State atlas", description: "Published emergency services statistics by state and territory, with missing values and coverage shown." };
export default function Page() {
  return (
    <div className="space-y-5">
      <PageHeader title="State atlas" question="How do published figures differ by state?" crumbs={crumbsFor("/atlas")} badges={<><Badge tone="accent">State level only</Badge><Badge>Published totals</Badge></>}
        description="The map shows published totals by state. It has no station locations, service boundaries, local gaps or response performance. A high or low value does not rate a state." />
      <Suspense fallback={<Loading label="Loading map" />}><AtlasExplorer /></Suspense>
      <NextSteps items={[{ href: "/statistics", label: "Follow one measure over time" }, { href: "/comparison?mode=figures", label: "Compare two figures" }, { href: "/academy/geographic-coverage", label: "Learn why coverage matters" }]} />
    </div>
  );
}
