import type { ReactNode } from "react";
import type { Metadata } from "next";
import { ArrowRight, ExternalLink } from "lucide-react";
import type { ContentDetail, ContentList, RelatedEntity } from "@atlas/types";
import { Badge, Card, ClassificationBadge, SourceList, cx, humanize } from "@atlas/ui";
import { api, apiOrNull } from "@/lib/api";
import Link from "./Link";
import { NextSteps } from "./Notices";
import { PageHeader, crumbsFor } from "./PageHeader";

export const getList = (table: string, qs = "") => api<ContentList>(`/content/${table}${qs}`);
export const getDetail = (table: string, slug: string) => apiOrNull<ContentDetail & Record<string, any>>(`/content/${table}/${slug}`);

export async function detailMetadata(table: string, slug: string): Promise<Metadata> {
  const d = await getDetail(table, slug).catch(() => null);
  if (!d) return { title: "Not found" };
  return { title: d.name, description: d.summary ?? undefined, openGraph: { title: d.name, description: d.summary ?? undefined, type: "article" } };
}

/** Graph edges are directed. Each relationship has a wording for both directions. */
export const REL_LABEL: Record<string, [string, string]> = {
  BELONGS_TO: ["part of", "includes"], PROVIDES: ["provides", "provided by"], PARTICIPATES_IN: ["takes part in", "involves"], COORDINATES_WITH: ["coordinates with", "coordinates with"],
  SUPPORTS: ["supports", "supported by"], DOCUMENTS: ["documents", "documented by"], REQUIRES_CATEGORY: ["requires", "required by"], FUNDED_BY: ["funded by", "funds"], MEASURED_BY: ["measured by", "measures"],
  GOVERNED_BY: ["guided or governed by", "guides or governs"], MITIGATED_BY: ["risk reduced by", "reduces risk to"], EVIDENCED_BY: ["evidence in", "is evidence for"], RELATED_TO: ["related to", "related to"],
  TEACHES: ["teaches", "taught in"], EXERCISES: ["practices", "practiced in"], USES: ["uses", "used by"], EXCHANGES_WITH: ["exchanges with", "exchanges with"], EDITION_OF: ["edition of", "has edition"],
};
export const relText = (rel: string, dir: "in" | "out") => (REL_LABEL[rel] ?? [rel.toLowerCase().replace(/_/g, " "), rel.toLowerCase().replace(/_/g, " ")])[dir === "out" ? 0 : 1];
// Grouped by record type (the graph key prefix), which is finer than the node type.
const PREFIX_PLURAL: Record<string, string> = {
  discipline: "Disciplines", capability: "Shared capabilities", service: "Services", role: "Workforce roles", equipment: "Equipment", technology: "Technology", archetype: "Facility archetypes", org: "Organizations",
  concept: "Concepts", measure: "Definitions", term: "Glossary", control: "Controls", guidance: "Guidance topics", regulation: "Rules and standards", case: "Cases", course: "Courses", simulation: "Simulations",
  exercise: "Exercises", dataset: "Datasets", metric: "Published measures", sector: "Other sectors", source: "Sources",
};

/** Related records come from the knowledge graph, so every link resolves to a published record. */
export function RelatedPanel({ related, title = "Related in the Atlas", graphKey }: { related: RelatedEntity[]; title?: string; graphKey?: string }) {
  const seen = new Set<string>();
  const items = related.filter((r) => r.route && !seen.has(r.key) && seen.add(r.key));
  if (!items.length) return null;
  const groups = new Map<string, RelatedEntity[]>();
  for (const r of items) { const k = r.prefix ?? r.key.split(":")[0]; groups.set(k, [...(groups.get(k) ?? []), r]); };
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {graphKey && <Link href={`/graph?center=${encodeURIComponent(graphKey)}`} className="link no-print text-sm">Open in the knowledge graph</Link>}
      </div>
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {[...groups.entries()].map(([type, rs]) => (
          <div key={type}>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{PREFIX_PLURAL[type] ?? humanize(type)}</h3>
            <ul className="mt-1 text-sm">
              {rs.slice(0, 12).map((r) => (
                <li key={r.key}><Link href={r.route!} className="link">{r.label}</Link>{r.rel !== "RELATED_TO" && <span className="text-xs text-muted"> · {relText(r.rel, r.direction)}</span>}</li>
              ))}
              {rs.length > 12 && <li className="text-xs text-muted">and {rs.length - 12} more</li>}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">Most links are editorial inferences. Open the knowledge graph to see the evidence and confidence for each one.</p>
    </Card>
  );
}

const HIDDEN = new Set(["layers", "next_step", "question"]);

export function Prose({ text }: { text: string }) { return <p className="max-w-[75ch] text-[0.95rem] leading-relaxed">{text}</p>; }

/** "Term: explanation" reads better with the term in bold. Longer openings are ordinary sentences and stay as they are. */
export function Labelled({ text }: { text: string }) {
  const i = text.indexOf(": ");
  return i > 0 && i <= 48 ? <><span className="font-medium">{text.slice(0, i)}: </span>{text.slice(i + 2)}</> : <>{text}</>;
}
export function BulletList({ items, ordered = false }: { items: string[]; ordered?: boolean }) {
  const T = ordered ? "ol" : "ul";
  return <T className={cx("max-w-[75ch] space-y-1 pl-5 text-[0.95rem]", ordered ? "list-decimal" : "list-disc")}>{items.map((x, i) => <li key={i}><Labelled text={x} /></li>)}</T>;
}

const TITLES: Record<string, string> = { counting_terms: "What is being counted", role_map: "Who does what", how_it_works: "How it works", who_takes_part: "Who takes part", does_not_do: "What it does not do", what_it_publishes: "What it publishes",
  accessibility_and_equity: "Accessibility and fair access", clock_or_basis: "Clock or basis", source_locator: "Where to look in the source", limits: "Limits of this page" };
/** Render a record's structured `details` as headed sections. Lists stay lists; nothing is reordered within a list. */
export function DetailSections({ details, only, skip = [], heading = "h2" }: { details: Record<string, any>; only?: string[]; skip?: string[]; heading?: "h2" | "h3" }) {
  const keys = (only ?? Object.keys(details)).filter((k) => !HIDDEN.has(k) && !skip.includes(k));
  const H = heading;
  return (
    <div className="space-y-5">
      {keys.map((k) => {
        const v = details[k];
        if (v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length) || (typeof v === "object" && !Array.isArray(v))) return null;
        return (
          <section key={k}>
            <H className={cx("mb-1.5 font-semibold", heading === "h2" ? "text-base" : "text-sm")}>{TITLES[k] ?? humanize(k)}</H>
            {Array.isArray(v) ? <BulletList items={v.map((x) => (typeof x === "string" ? x : JSON.stringify(x)))} ordered={["lifecycle", "chronology", "how_it_works"].includes(k)} /> : <Prose text={String(v)} />}
          </section>
        );
      })}
    </div>
  );
}

const REVIEW: Record<string, [string, "caution" | "positive"]> = { pending_editorial_review: ["Awaiting editorial review", "caution"], human_reviewed: ["Reviewed by an editor", "positive"] };
export function ReviewBadge({ state }: { state?: string }) { const r = REVIEW[state ?? ""]; return r ? <Badge tone={r[1]}>{r[0]}</Badge> : null; }
export function RecordMeta({ d }: { d: ContentDetail }) {
  return <>{d.category && <Badge>{d.category}</Badge>}<ClassificationBadge value={d.classification} /><ReviewBadge state={d.review_state} /></>;
}

export function ExternalLinkRow({ href, children }: { href: string; children: ReactNode }) {
  return <a className="link inline-flex items-center gap-1 text-sm" href={href} target="_blank" rel="noreferrer noopener">{children}<ExternalLink size={12} aria-hidden /></a>;
}

export function SourcesCard({ d }: { d: ContentDetail }) {
  return <Card><SourceList sources={d.sources} /><p className="mt-3 text-xs text-muted">Educational summary written for the Atlas{d.review_state === "pending_editorial_review" ? ". It has not been reviewed by a human editor yet" : ""}. Check the cited sources for authoritative detail.</p>
    {d.corrections?.length ? <div className="mt-3 border-t border-line pt-3"><h2 className="text-sm font-semibold">Corrections</h2><ul className="mt-1 space-y-1 text-xs text-muted">{d.corrections.map((c, i) => <li key={i}>{String(c.at).slice(0, 10)}: {c.summary}{c.reason ? ` (${c.reason})` : ""}</li>)}</ul></div> : null}</Card>;
}
/** Record page frame shared by every library section. */
export function RecordPage({ d, moduleHref, badges, aside, children, next }: { d: ContentDetail; moduleHref: string; badges?: ReactNode; aside?: ReactNode; children: ReactNode; next?: { href: string; label: string; why?: string }[] }) {
  const step = typeof d.details.next_step === "string" ? d.details.next_step : null;
  return (
    <article>
      <PageHeader title={d.name} question={typeof d.details.question === "string" ? d.details.question : undefined} description={d.summary} crumbs={crumbsFor(moduleHref, d.name)} badges={<><RecordMeta d={d} />{badges}</>} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          {children}
          {step && <Card><h2 className="mb-1.5 text-base font-semibold">Try this next</h2><Prose text={step} /></Card>}
          <RelatedPanel related={d.related} graphKey={d.key} />
        </div>
        <aside className="space-y-4">{aside}<SourcesCard d={d} /></aside>
      </div>
      {next && <NextSteps items={next} />}
    </article>
  );
}

export function LinkCard({ href, title, children, meta, icon }: { href: string; title: string; children?: ReactNode; meta?: ReactNode; icon?: ReactNode }) {
  return (
    <Link href={href} className="group flex h-full flex-col rounded-lg border border-line bg-surface p-4 transition-colors hover:border-accent">
      <span className="flex items-start gap-2.5">
        {icon && <span className="mt-0.5 shrink-0 text-accent">{icon}</span>}
        <span className="min-w-0 font-semibold text-fg group-hover:text-accent">{title}</span>
        <ArrowRight size={14} aria-hidden className="ml-auto mt-1 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
      </span>
      {children && <span className="mt-1.5 line-clamp-3 text-sm text-muted">{children}</span>}
      {meta && <span className="mt-auto flex flex-wrap gap-1.5 pt-3">{meta}</span>}
    </Link>
  );
}
