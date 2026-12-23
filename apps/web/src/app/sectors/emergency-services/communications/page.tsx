import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Callout, Card, CardTitle } from "@atlas/ui";
import Link from "@/components/Link";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { DetailSections, LinkCard, RecordMeta, SourcesCard, getDetail, getList } from "@/components/content";

export const metadata: Metadata = { title: "Communications", description: "Interoperability between agencies and accessible information for the public, at a conceptual level." };
const WANT = ["radio-interoperability", "computer-aided-dispatch", "next-generation-911", "alerting-and-notification-systems", "geographic-information-systems", "records-management-systems"];
export default async function Page() {
  const [i, a, tech] = await Promise.all([getDetail("capabilities", "interoperability"), getDetail("capabilities", "accessible-public-information"), getList("technologies")]);
  if (!i || !a) notFound();
  return (
    <div className="space-y-5">
      <PageHeader title="Communications" question="How do agencies talk to each other and to the public?" description="Agencies must share facts with each other, and communities must be able to understand what they are told. Both depend on agreements as much as on equipment." crumbs={crumbsFor("/communications")} badges={<RecordMeta d={i} />} />
      <Card><CardTitle>Three kinds of message</CardTitle><ol className="grid gap-3 text-sm md:grid-cols-3">{[["Public to agency", "A person asks for help or reports a problem."], ["Agency to agency", "Teams share status, needs and decisions in terms they all understand."], ["Agency to public", "Officials explain what is known, in several formats and languages."]].map(([t, b], n) => <li key={t} className="rounded-md border border-line p-3"><span className="num text-xs text-muted">{n + 1}</span><p className="font-medium">{t}</p><p className="text-muted">{b}</p></li>)}</ol></Card>
      <div className="grid gap-5 lg:grid-cols-2">{[i, a].map((d) => <Card key={d.slug}><CardTitle sub={d.summary} action={<Link className="link text-sm" href={`/capabilities/${d.slug}`}>Full page</Link>}>{d.name}</CardTitle><DetailSections heading="h3" details={d.details} only={["how_it_works", "who_takes_part", "common_misunderstandings"]} /></Card>)}</div>
      <section><h2 className="mb-2 text-lg font-semibold">Systems that carry messages</h2><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{tech.items.filter((t) => WANT.includes(t.slug)).map((t) => <LinkCard key={t.slug} href={t.route} title={t.name}>{t.summary}</LinkCard>)}</div></section>
      <Callout title="What this page leaves out">No radio frequencies, talk groups, call routing or real configurations appear in the Atlas.</Callout>
      <div className="grid gap-5 lg:grid-cols-2"><SourcesCard d={i} /><SourcesCard d={a} /></div>
      <NextSteps items={[{ href: "/simulation?model=accessible-public-information", label: "Count reach across two channels" }, { href: "/academy/accessible-information", label: "Take the course on accessible information" }]} />
    </div>
  );
}
