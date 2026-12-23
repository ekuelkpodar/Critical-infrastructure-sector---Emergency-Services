import type { Metadata } from "next";
import { Badge, Card } from "@atlas/ui";
import Link from "@/components/Link";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { api } from "@/lib/api";

export const metadata: Metadata = { title: "Revisions", description: "Dataset editions, corrections and retractions, newest first." };
export default async function Page() {
  const items = (await api<any>("/revisions")).items as any[];
  return (
    <div className="space-y-5">
      <PageHeader title="Revisions" question="What changed, and when?" crumbs={crumbsFor("/revisions")} badges={<Badge>{items.length} entries</Badge>} description="New editions, corrections and retractions. An earlier value stays on record when a new one replaces it." />
      <Card>{items.length ? <ol className="divide-y divide-line">{items.map((i, n) => <li key={n} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3"><span className="num w-24 text-sm text-muted">{String(i.at).slice(0, 10)}</span><Badge>{i.kind}</Badge><span className="min-w-0 flex-1 basis-60"><Link className="link font-medium" href={i.route}>{i.title}</Link><span className="block text-sm text-muted">{i.detail}</span></span></li>)}</ol> : <p>No changes are recorded yet.</p>}</Card>
      <NextSteps items={[{ href: "/data", label: "Inspect an edition" }, { href: "/methodology", label: "How corrections work" }]} />
    </div>
  );
}
