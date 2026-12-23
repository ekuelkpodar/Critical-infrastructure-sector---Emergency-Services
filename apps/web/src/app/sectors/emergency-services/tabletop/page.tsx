import type { Metadata } from "next";
import { SyntheticBadge } from "@atlas/ui";
import { NextSteps, ScenarioNotice } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { getDetail } from "@/components/content";
import { notFound } from "next/navigation";
import { Tabletop } from "./Tabletop";

export const metadata: Metadata = { title: "Tabletop exercise", description: "A fictional exercise about recovery records that disagree, with an after-action worksheet." };
export default async function Page() {
  const d = await getDetail("exercises", "recovery-records-out-of-sync");
  if (!d) notFound();
  return (
    <div className="space-y-5">
      <PageHeader title={d.name} question="What do you do when records disagree?" crumbs={crumbsFor("/tabletop", d.name)} badges={<SyntheticBadge label="Fictional exercise" />} description={d.summary} />
      <ScenarioNotice>The community, records and quantities are invented. Do not type names, agency identifiers or details of real events.</ScenarioNotice>
      <Tabletop slug={d.slug} x={d.details as any} />
      <NextSteps items={[{ href: "/cases", label: "Read real after-action reviews" }, { href: "/academy/after-action-learning", label: "Take the after-action course" }]} />
    </div>
  );
}
