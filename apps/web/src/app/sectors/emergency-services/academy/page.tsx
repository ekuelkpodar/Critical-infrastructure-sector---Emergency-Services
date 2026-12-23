import type { Metadata } from "next";
import { Badge, Callout } from "@atlas/ui";
import { getList } from "@/components/content";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { CourseGrid } from "./CourseGrid";

export const metadata: Metadata = { title: "Academy", description: "Short free courses on emergency services, counting, coordination, data, protection and research." };
export default async function Page() {
  const list = await getList("learning_courses");
  return (
    <div className="space-y-5">
      <PageHeader title="Academy" question="Where should I start learning?" crumbs={crumbsFor("/academy")} badges={<><Badge>{list.items.length} courses</Badge><Badge>No account needed</Badge></>} description="Short courses with a worked example and a quiz. Pick a path that fits your role, or open any course." />
      <Callout title="Learning, not certification">Finishing a course gives no certificate, license or authority to act in an emergency service.</Callout>
      <CourseGrid courses={list.items as any} />
      <NextSteps items={[{ href: "/glossary", label: "Look up a term" }, { href: "/follow-an-incident", label: "Practice with a scenario" }]} />
    </div>
  );
}
