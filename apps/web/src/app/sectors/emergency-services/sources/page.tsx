import type { Metadata } from "next";
import { Badge } from "@atlas/ui";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { api } from "@/lib/api";
import { SourceTable } from "./SourceTable";

export const metadata: Metadata = { title: "Sources", description: "Publishers and documents cited in the Atlas, with license and access notes." };
export default async function Page() {
  const r = await api<any>("/data/registry");
  return (
    <div className="space-y-5">
      <PageHeader title="Sources" question="Who published the evidence?" crumbs={crumbsFor("/sources")} badges={<Badge>{r.sources.length} sources</Badge>} description="Every source cited by a page or a dataset. The access note says whether the document was read directly or found only through a search result." />
      <SourceTable rows={r.sources.map((s: any) => ({ slug: s.slug, name: s.name, publisher: s.publisher, url: s.url, license: s.license, access: s.access_method, notes: s.notes, cited: s.content_records_citing, datasets: Array.isArray(s.datasets) ? s.datasets.length : s.datasets ?? 0 }))} />
      <NextSteps items={[{ href: "/data", label: "See the loaded datasets" }, { href: "/organizations", label: "Read about the publishers" }]} />
    </div>
  );
}
