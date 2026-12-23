import type { Metadata } from "next";
import { Badge } from "@atlas/ui";
import { NextSteps } from "@/components/Notices";
import { PageHeader } from "@/components/PageHeader";
import { Assessment } from "./Assessment";

export const metadata: Metadata = { title: "Self-assessment", description: "A private self-assessment of 13 practice areas, with 30, 90 and 365 day plans.", robots: { index: false, follow: false } };
export default function Page() {
  return (
    <div className="space-y-5">
      <PageHeader title="Self-assessment" question="Where could our own practice improve?" crumbs={[{ href: "/", label: "Home" }, { label: "Protection" }, { label: "Self-assessment" }]} actions={false} badges={<><Badge tone="caution">Private to you</Badge><Badge>Not a certification</Badge></>}
        description="Rate practices in 13 areas from 0 to 5. The result is a private profile and a plan. Nothing is published, ranked or shared." />
      <Assessment />
      <NextSteps items={[{ href: "/cyber-defense", label: "Browse the controls" }, { href: "/continuity", label: "Read about continuity" }]} />
    </div>
  );
}
