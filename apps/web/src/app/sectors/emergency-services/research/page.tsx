import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, Callout, Card, Loading, SourceList, buttonClass, cx } from "@atlas/ui";
import Link from "@/components/Link";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { LinkCard } from "@/components/content";
import { api } from "@/lib/api";
import { ResearchList } from "./ResearchList";

export const metadata: Metadata = { title: "Research library", description: "Academic work, government evidence, standards and teaching models, kept apart." };
const TABS = [["academic", "Academic work"], ["government", "Government evidence"], ["standards", "Standards and rules"], ["models", "Teaching models"]] as const;
export default async function Page({ searchParams }: { searchParams: Promise<{ shelf?: string }> }) {
  const shelf = (await searchParams).shelf ?? "academic";
  const d = await api<any>("/research?limit=200");
  const other: Record<string, [any[], string]> = { government: [d.government_evidence, "Official reviews and investigations of past events."], standards: [d.standards, "Laws, rules, voluntary standards and guidance. Each page says which kind it is."], models: [d.synthetic_models, "Small fictional models built for teaching. They are not evidence about the real world."] };
  return (
    <div className="space-y-5">
      <PageHeader title="Research library" question="What has been published?" crumbs={crumbsFor("/research")} badges={<>{d.retrieved_at && <Badge>Index read on {d.retrieved_at}</Badge>}</>} description="Four shelves hold four kinds of evidence. A study, an official review, a standard and a teaching model answer different questions." />
      <nav aria-label="Shelf" className="no-print flex flex-wrap items-center gap-2">{TABS.map(([k, l]) => <Link key={k} href={k === "academic" ? "/research" : `/research?shelf=${k}`} aria-current={shelf === k ? "page" : undefined} className={cx("rounded-md px-3 py-1.5 text-sm font-medium", shelf === k ? "bg-accent text-accent-fg" : "border border-line bg-surface")}>{l}</Link>)}<a className={cx(buttonClass("secondary", "sm"), "ml-auto")} href="/api/v1/research/export" download>Export academic list (CSV)</a></nav>
      {other[shelf] ? <><p className="text-sm text-muted">{other[shelf][1]}</p><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{other[shelf][0].map((i: any) => <LinkCard key={i.slug} href={i.route} title={i.name} meta={shelf === "models" ? <Badge tone="synthetic">Fictional</Badge> : undefined}>{i.summary}</LinkCard>)}</div></>
        : <><h2 className="sr-only">Academic work</h2><Callout title="How this list is built">{d.note}</Callout><Suspense fallback={<Loading />}><ResearchList items={d.items} themes={d.themes} /></Suspense><Card><SourceList sources={d.sources} /></Card></>}
      <NextSteps items={[{ href: "/cases", label: "Read official reviews" }, { href: "/reports", label: "Save pages and build a brief" }]} />
    </div>
  );
}
