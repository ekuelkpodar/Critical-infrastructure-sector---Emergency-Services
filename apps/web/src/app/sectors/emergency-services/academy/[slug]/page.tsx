import { notFound } from "next/navigation";
import { Badge, Card } from "@atlas/ui";
import Link from "@/components/Link";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { RelatedPanel, ReviewBadge, SourcesCard, detailMetadata, getDetail, getList } from "@/components/content";
import { CoursePlayer } from "./CoursePlayer";

type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P) { return detailMetadata("learning_courses", (await params).slug); }
export default async function Page({ params }: P) {
  const { slug } = await params;
  const [d, terms] = await Promise.all([getDetail("learning_courses", slug), getList("glossary_terms")]);
  if (!d) notFound();
  const x = d.details as any, w = x.worked_example, g = x.diagram;
  return (
    <article>
      <PageHeader title={d.name} question={x.objective} description={d.summary} crumbs={crumbsFor("/academy", d.name)} badges={<><Badge tone="accent">{d.track}</Badge><Badge>{d.level}</Badge><Badge>{d.duration}</Badge><Badge>{d.modules.length} lessons</Badge><ReviewBadge state={d.review_state} /></>} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-5">
          <CoursePlayer slug={d.slug} name={d.name} modules={d.modules} quiz={d.quiz} />
          {g && <Card><h2 className="text-lg font-semibold">{g.title}</h2><ol className="mt-3 flex flex-wrap items-stretch gap-2">{g.nodes.map((n: string) => <li key={n} className="flex min-h-14 min-w-32 flex-1 items-center justify-center rounded-lg border-2 border-line bg-surface-2 p-3 text-center text-sm font-medium">{n}</li>)}</ol><p className="mt-3 max-w-[75ch] text-sm text-muted">{g.text_alternative}</p></Card>}
          {w && <Card><h2 className="text-lg font-semibold">Worked example: {w.title}</h2><ol className="mt-2 max-w-[75ch] list-decimal space-y-1.5 pl-5">{w.steps.map((s: string) => <li key={s}>{s}</li>)}</ol><p className="mt-3 font-medium">{w.result}</p><p className="mt-1 text-sm text-muted">{w.caution}</p></Card>}
          <RelatedPanel related={d.related} graphKey={d.key} />
        </div>
        <aside className="space-y-4">
          <Card><h2 className="mb-2 text-base font-semibold">Terms in this course</h2><dl className="space-y-2 text-sm">{(x.glossary ?? []).map((s: string) => terms.items.find((t) => t.slug === s)).filter(Boolean).map((t: any) => <div key={t.slug}><dt><Link className="link font-medium" href={t.route}>{t.name}</Link></dt><dd className="text-muted">{t.summary}</dd></div>)}</dl></Card>
          <SourcesCard d={d} />
          <Card><p className="text-sm">{x.not_certification}</p></Card>
        </aside>
      </div>
    </article>
  );
}
