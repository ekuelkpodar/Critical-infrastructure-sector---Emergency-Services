import type { Metadata } from "next";
import { Badge, Callout, Card, CardTitle, buttonClass } from "@atlas/ui";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { api } from "@/lib/api";

export const metadata: Metadata = { title: "Download center", description: "Public data files with definitions, sources, editions and missing-value labels." };
export default async function Page() {
  const d = await api<any>("/downloads");
  return (
    <div className="space-y-5">
      <PageHeader title="Download center" question="How do I get the data?" crumbs={crumbsFor("/downloads")} badges={<Badge>{d.items.length} files</Badge>} description={d.note} />
      <Card><CardTitle>Files</CardTitle><ul className="divide-y divide-line">{d.items.map((i: any) => <li key={i.href} className="flex flex-wrap items-center gap-3 py-2.5"><span className="min-w-0 flex-1 basis-64"><span className="font-medium">{i.title}</span><span className="block text-sm text-muted">{i.description}</span></span><a className={buttonClass("secondary", "sm")} href={i.href} download aria-label={`Download ${i.title} as ${i.format}`}>{i.format}</a></li>)}</ul></Card>
      <Callout title="What is not here">Private assessments, accounts and unpublished records are never part of a download.</Callout>
      <NextSteps items={[{ href: "/definitions", label: "Read the definitions first" }, { href: "/data", label: "Check editions and licenses" }]} />
    </div>
  );
}
