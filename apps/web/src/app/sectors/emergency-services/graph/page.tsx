import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, Loading } from "@atlas/ui";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { GraphExplorer } from "./GraphExplorer";

export const metadata: Metadata = { title: "Knowledge graph", description: "How disciplines, services, roles, systems, rules, cases and courses connect, with the evidence for each link." };
export default function Page() {
  return (
    <div className="space-y-5">
      <PageHeader title="Knowledge graph" question="How is one idea connected to another?" crumbs={crumbsFor("/graph")} badges={<><Badge>Published records only</Badge><Badge tone="accent">Each link says where it comes from</Badge></>}
        description="Points are ideas and records, never real stations or people. A solid line comes from a source, a dashed line is an editorial inference, and a dotted line is fictional." />
      <Suspense fallback={<Loading label="Loading graph" />}><GraphExplorer /></Suspense>
      <NextSteps items={[{ href: "/academy/network-science-basics", label: "Learn to read a network" }, { href: "/cross-sector", label: "See links to other sectors" }]} />
    </div>
  );
}
