import type { Metadata } from "next";
import { Badge, Callout, Card, CardTitle, DefinitionList, humanize } from "@atlas/ui";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { api } from "@/lib/api";

export const metadata: Metadata = { title: "Dataset catalog", description: "Datasets loaded in the Atlas, with edition, coverage, checksum, method and limits." };
export default async function Page({ searchParams }: { searchParams: Promise<{ dataset?: string }> }) {
  const { dataset } = await searchParams, r = await api<any>("/data/registry");
  const list = dataset ? [...r.datasets].sort((a: any, b: any) => Number(b.slug === dataset) - Number(a.slug === dataset)) : r.datasets;
  return (
    <div className="space-y-5">
      <PageHeader title="Dataset catalog" question="Which datasets are loaded, and in which edition?" crumbs={crumbsFor("/data")} badges={<Badge>{r.datasets.length} datasets</Badge>} description="Every published number belongs to one edition of one dataset. The checksum identifies the exact file that was loaded." />
      <div className="space-y-4">{list.map((d: any) => { const v = d.versions[0], q = v?.quality ?? {}; return (
        <Card key={d.slug} className={d.slug === dataset ? "!border-accent" : ""}><div id={d.slug} className="scroll-mt-20" /><CardTitle sub={d.description} action={v ? <Badge tone="positive">Loaded</Badge> : <Badge tone="caution">Not loaded</Badge>}>{d.name}</CardTitle>
          <div className="grid gap-5 lg:grid-cols-2"><DefinitionList items={[["Publisher", d.publisher], ["Edition", v?.label], ["Released", v?.released ?? "Not stated by the source"], ["Retrieved", v?.retrieved_at], ["Records", v?.row_count?.toLocaleString("en-US")], ["Coverage", v?.coverage ?? d.coverage], ["Updates", d.update_frequency], ["License", d.license], ["Review", v?.review_state && humanize(v.review_state)]]} />
            <div className="space-y-2 text-sm"><p><span className="font-medium">Method: </span>{d.methodology}</p><p><span className="font-medium">Limits: </span>{d.limitations}</p>
              <details><summary className="cursor-pointer font-medium text-accent">Checks and files</summary><div className="mt-2 space-y-1.5 text-xs text-muted">{q.rows_read !== undefined && <p>{q.rows_read.toLocaleString("en-US")} rows read, {q.rows_valid?.toLocaleString("en-US")} valid, {q.rows_rejected ?? 0} rejected, {q.missing_values ?? 0} without a value.</p>}{(q.notes ?? []).map((n: string) => <p key={n}>{n}</p>)}{v?.checksum && <p className="break-all">Checksum: <code>{v.checksum}</code></p>}{v?.transformation_version && <p>Transformation: {v.transformation_version}</p>}{v?.locator && <p>Where in the source: {v.locator}</p>}{(v?.source_urls ?? []).slice(0, 4).map((u: string) => <p key={u} className="break-all"><a className="link" href={u} target="_blank" rel="noreferrer noopener">{u}</a></p>)}</div></details>{d.versions.length > 1 && <p className="text-xs text-muted">Earlier editions: {d.versions.slice(1).map((e: any) => e.label).join(", ")}</p>}</div></div></Card>); })}</div>
      <Callout title="Three different states">A source can be listed, a parser can be tested on a small sample, and an edition can be loaded from the real publisher. Only editions marked Loaded supply numbers on this site.</Callout>
      <NextSteps items={[{ href: "/downloads", label: "Download the data" }, { href: "/coverage", label: "See the gaps" }, { href: "/revisions", label: "See what changed" }]} />
    </div>
  );
}
