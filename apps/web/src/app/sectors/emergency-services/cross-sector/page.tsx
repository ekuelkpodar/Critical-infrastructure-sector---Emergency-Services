import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, Loading } from "@atlas/ui";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { api } from "@/lib/api";
import { CrossSectorExplorer } from "./CrossSectorExplorer";

export const metadata: Metadata = { title: "Cross-sector relationships", description: "What emergency services provide to and receive from the other fifteen critical infrastructure sectors." };
export default async function Page() {
  const d = await api<any>("/cross-sector");
  return (
    <div className="space-y-5">
      <PageHeader title="Cross-sector relationships" question="What do emergency services give and receive?" crumbs={crumbsFor("/cross-sector")} badges={<><Badge>15 other sectors</Badge><Badge>Category level</Badge></>}
        description="Each row describes a general relationship. It names no real dependency, chokepoint or location, and its strength is a word, not a score." />
      <Suspense fallback={<Loading />}><CrossSectorExplorer sectors={d.sectors} /></Suspense>
      <NextSteps items={[{ href: "/simulation?model=synthetic-network-continuity", label: "Try a fictional network", why: "Fail one service and see what shared dependencies do." }, { href: "/continuity", label: "Plan for lost services" }]} />
    </div>
  );
}
