import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, Loading } from "@atlas/ui";
import Link from "@/components/Link";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { TermList } from "@/components/TermList";
import { getList } from "@/components/content";

export const metadata: Metadata = { title: "Glossary", description: "Plain definitions of emergency services terms and abbreviations." };
export default async function Page() {
  const items = (await getList("glossary_terms")).items as any[];
  return (
    <div className="space-y-5">
      <PageHeader title="Glossary" question="What does this term mean?" crumbs={crumbsFor("/glossary")} badges={<Badge>{items.length} terms</Badge>} description="Short definitions in plain words. Agencies and states may use some terms differently." />
      <Suspense fallback={<Loading />}><TermList param="term" noun="terms" items={[...items].sort((a, b) => a.name.localeCompare(b.name)).map((i) => ({ slug: i.slug, name: i.name, text: `${i.summary} ${(i.details?.also_known_as ?? []).join(" ")}`, body: <><p>{i.summary}</p>{i.details?.also_known_as?.length > 0 && <p className="mt-1 text-muted">Also called: {i.details.also_known_as.join(", ")}</p>}{i.details?.context && <p className="mt-1 text-muted">{i.details.context}</p>}<p className="mt-2 text-xs"><Link className="link" href={`/graph?center=term:${i.slug}`}>See links</Link></p></> }))} /></Suspense>
      <NextSteps items={[{ href: "/definitions", label: "Compare what each measure counts" }, { href: "/academy", label: "Learn the terms in context" }]} />
    </div>
  );
}
