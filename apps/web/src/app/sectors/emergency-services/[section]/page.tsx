import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ContentListItem } from "@atlas/types";
import { Badge } from "@atlas/ui";
import { ContentBrowser } from "@/components/ContentBrowser";
import { DisciplineDashboard } from "@/components/DisciplineDashboard";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { detailMetadata, getList } from "@/components/content";
import { sectionExtras } from "@/components/sections";
import { DISCIPLINES } from "@/lib/disciplines";
import { LIBRARY, isLibrary } from "@/lib/library";

type P = { params: Promise<{ section: string }>; searchParams: Promise<Record<string, string | undefined>> };
const isDiscipline = (s: string) => DISCIPLINES.some((d) => d.slug === s);

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { section } = await params;
  if (isDiscipline(section)) return detailMetadata("disciplines", section);
  return isLibrary(section) ? { title: LIBRARY[section].title, description: LIBRARY[section].description } : { title: "Not found" };
}
export default async function Page({ params, searchParams }: P) {
  const { section } = await params;
  if (isDiscipline(section)) return <DisciplineDashboard slug={section} />;
  if (!isLibrary(section)) notFound();
  const c = LIBRARY[section], q = await searchParams, extras = sectionExtras(section);
  const list = await getList(c.table, c.qs);
  // Fields such as the CSF function live in `details`; lift the ones a filter needs.
  const items = list.items.map((i) => ({ ...i, csf_function: (i as any).details?.csf_function })) as ContentListItem[];
  const initial = Object.fromEntries((c.facets ?? []).map((f) => [f.key, q[f.key] ?? ""]));
  return (
    <div className="space-y-5">
      <PageHeader title={c.title} question={c.question} description={c.description} crumbs={crumbsFor(`/${section}`)} badges={<Badge>{items.length} {c.noun}</Badge>} />
      {extras?.before}
      <section aria-label={`All ${c.noun}`}><ContentBrowser items={items} noun={c.noun} facets={c.facets} metaKeys={c.metaKeys} initial={initial} compare={c.kind === "profile"} /></section>
      {extras?.after}
      <NextSteps items={c.next} />
    </div>
  );
}
