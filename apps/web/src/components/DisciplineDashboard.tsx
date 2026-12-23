import { notFound } from "next/navigation";
import { Badge, Callout, Card, CardTitle } from "@atlas/ui";
import { apiOrNull } from "@/lib/api";
import { DISCIPLINES } from "@/lib/disciplines";
import { Icon } from "./Icon";
import Link from "./Link";
import { NextSteps, ScenarioNotice } from "./Notices";
import { PageHeader, crumbsFor } from "./PageHeader";
import { SeriesCard } from "./SeriesCard";
import { BulletList, Labelled, LinkCard, Prose, RecordMeta, SourcesCard } from "./content";

const NAV = [["overview", "Overview"], ["roles", "Roles"], ["lifecycle", "Lifecycle"], ["counting", "What is counted"], ["measures", "Measures"], ["workforce", "Workforce"], ["technology", "Technology"], ["dependencies", "Dependencies"], ["continuity", "Continuity"], ["cases", "Case"], ["terms", "Terms"], ["practice", "Scenario and lesson"]];
const H = ({ id, children, sub }: { id: string; children: string; sub?: string }) => <div className="mb-3"><h2 id={id} className="scroll-mt-20 text-lg font-semibold">{children}</h2>{sub && <p className="text-sm text-muted">{sub}</p>}</div>;

/** One page per discipline with the same twelve parts, so any two can be compared part by part. */
export async function DisciplineDashboard({ slug }: { slug: string }) {
  const dash = await apiOrNull<any>(`/disciplines/${slug}/dashboard`);
  if (!dash) notFound();
  const d = dash.record, x = d.details, m = dash.members, meta = DISCIPLINES.find((k) => k.slug === slug)!;
  const cases = (m.case_studies ?? []).filter((c: any) => c.kind === "historical"), courses = m.learning_courses ?? [];
  const bySeries = new Map<string, string[]>();
  for (const s of dash.series) bySeries.set(s.metric, [...(bySeries.get(s.metric) ?? []), s.entity.key]);
  const grid = (items: any[], n = 6) => <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{items.slice(0, n).map((i) => <LinkCard key={i.slug} href={i.route} title={i.name}>{i.summary}</LinkCard>)}</div>;
  return (
    <article className="space-y-8">
      <PageHeader title={d.name} question={x.question} description={d.summary} crumbs={crumbsFor(`/${slug}`)} badges={<RecordMeta d={d} />}>
        <nav aria-label="On this page" className="no-print mt-4 flex flex-wrap gap-1.5">{NAV.map(([id, l]) => <a key={id} href={`#${id}`} className="inline-flex min-h-6 items-center rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium text-muted hover:border-accent hover:text-fg">{l}</a>)}</nav>
      </PageHeader>
      <section aria-labelledby="overview" className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card><div className="flex items-start gap-3"><span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-lg" style={{ background: `color-mix(in srgb, var(--series-${meta.slot + 1}) 22%, var(--surface))` }}><Icon name={meta.icon} size={22} /></span><div className="min-w-0"><H id="overview">Mission</H><Prose text={x.mission} /></div></div>
          <h3 className="mb-1.5 mt-5 font-semibold">How organizations are set up</h3><BulletList items={x.organizational_models} /></Card>
        <SourcesCard d={d} />
      </section>
      <section aria-labelledby="roles"><H id="roles" sub="Duties by role. Titles and assignments vary by organization.">Role map</H>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{x.role_map.map((r: string) => { const [t, ...b] = r.split(": "); return <li key={r} className="rounded-lg border border-line bg-surface p-3" style={{ borderTop: `3px solid var(--series-${meta.slot + 1})` }}><p className="font-medium">{t}</p><p className="mt-0.5 text-sm text-muted">{b.join(": ")}</p></li>; })}</ul></section>
      <section aria-labelledby="lifecycle"><H id="lifecycle">Service lifecycle</H>
        <ol className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">{x.lifecycle.map((r: string, i: number) => <li key={r} className="flex gap-3 rounded-lg border border-line bg-surface p-3 text-sm"><span aria-hidden className="num grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold">{i + 1}</span><span><Labelled text={r} /></span></li>)}</ol></section>
      <section aria-labelledby="counting" className="grid gap-5 lg:grid-cols-2">
        <Card><H id="counting">What is being counted</H><BulletList items={x.counting_terms} /></Card>
        <Card><h2 className="mb-3 text-lg font-semibold">Common mix-ups</h2><ul className="space-y-3 text-sm">{x.misconceptions.map((r: string) => { const [a, b] = r.split(" -> "); return <li key={r}><p className="text-muted">You may hear: “{a}”</p><p className="mt-0.5">{b}</p></li>; })}</ul></Card>
      </section>
      <section aria-labelledby="measures"><H id="measures" sub="National figures. None of them rates the quality or readiness of any agency.">Published measures</H>
        <div className="grid gap-5 xl:grid-cols-2">{[...bySeries.entries()].map(([metric, ents]) => <SeriesCard key={metric} metric={metric} entities={ents} />)}</div>
        {dash.gap && <div className="mt-4"><Callout tone="caution" title="Known gap">{dash.gap}</Callout></div>}</section>
      <section aria-labelledby="workforce"><H id="workforce">Workforce</H><Card><Prose text={x.workforce} /></Card><div className="mt-3">{grid(m.workforce_roles ?? [])}</div></section>
      <section aria-labelledby="technology"><H id="technology">Technology and services</H><Card><Prose text={x.technology} /></Card><div className="mt-3">{grid([...(m.services ?? []), ...(m.technologies ?? [])], 9)}</div></section>
      <section className="grid gap-5 lg:grid-cols-2">
        <Card><H id="dependencies">Dependencies</H><BulletList items={x.dependencies} /><p className="mt-3 text-sm"><Link className="link" href="/cross-sector">See all 15 sector relationships</Link></p></Card>
        <Card><H id="continuity">Continuity</H><BulletList items={x.continuity} /><h3 className="mt-4 text-sm font-semibold">Shared controls</h3><ul className="mt-1 text-sm">{dash.continuity.map((c: any) => <li key={c.slug}><Link className="link" href={c.route}>{c.name}</Link></li>)}</ul></Card>
      </section>
      <section aria-labelledby="cases"><H id="cases" sub="Published reviews of past events. They do not describe how agencies perform today.">From official reviews</H>{grid(cases, 3)}</section>
      <section aria-labelledby="terms"><H id="terms">Terms to know</H><dl className="grid gap-x-6 gap-y-3 rounded-lg border border-line bg-surface p-4 text-sm sm:grid-cols-2">{dash.terms.slice(0, 10).map((t: any) => <div key={t.slug}><dt className="font-medium"><Link className="link" href={t.route}>{t.name}</Link></dt><dd className="mt-0.5 text-muted">{t.summary}</dd></div>)}</dl></section>
      <section aria-labelledby="practice" className="space-y-3"><H id="practice">Scenario and lesson</H><ScenarioNotice /><Card><CardTitle>Think it through</CardTitle><Prose text={x.scenario} /></Card>{grid(courses, 3)}</section>
      <Callout title="What this page leaves out">{x.boundaries}</Callout>
      <Card><h2 className="mb-1.5 text-base font-semibold">Try this next</h2><Prose text={x.next_step} /><p className="mt-2"><Badge>Tip</Badge> <span className="text-sm text-muted">The scenario above uses invented places and people.</span></p></Card>
      <NextSteps items={[{ href: `/comparison?a=discipline:${slug}`, label: "Compare with another discipline" }, { href: `/graph?center=discipline:${slug}`, label: "Open in the knowledge graph" }, { href: "/follow-an-incident", label: "See disciplines work one incident" }]} />
    </article>
  );
}
