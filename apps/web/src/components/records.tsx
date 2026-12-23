import type { ContentDetail } from "@atlas/types";
import { Badge, Callout, Card, DefinitionList, SyntheticBadge } from "@atlas/ui";
import { LAYERS, LayeredRecordViewer } from "@atlas/visualizations";
import { DISCIPLINES, disciplineName } from "@/lib/disciplines";
import { DOC_TYPES, LIBRARY } from "@/lib/library";
import Link from "./Link";
import { ScenarioNotice } from "./Notices";
import { BulletList, DetailSections, ExternalLinkRow, Prose, RecordPage, SourcesCard } from "./content";

type Rec = ContentDetail & Record<string, any>;
const has = (d: Rec, keys: string[]) => keys.some((k) => { const v = d.details[k]; return v && (!Array.isArray(v) || v.length); });
function Block({ d, title, keys }: { d: Rec; title: string; keys: string[] }) {
  return has(d, keys) ? <Card><h2 className="mb-3 text-lg font-semibold">{title}</h2><DetailSections details={d.details} only={keys} heading="h3" /></Card> : null;
}
export function DisciplineBadges({ slugs }: { slugs?: string[] }) {
  if (!slugs?.length) return null;
  return <ul className="flex flex-wrap gap-1.5">{DISCIPLINES.filter((x) => slugs.includes(x.slug)).map((x) => <li key={x.slug}><Link href={`/${x.slug}`} className="inline-flex min-h-6 items-center gap-1.5 rounded border border-line px-2 text-xs font-medium hover:border-accent"><span aria-hidden className="h-2 w-2 rounded-sm" style={{ background: `var(--series-${x.slot + 1})` }} />{x.name}</Link></li>)}</ul>;
}
export const viewerLayers = (layers: Record<string, string>) => LAYERS.filter((l) => layers[l.key]).map((l) => ({ ...l, text: layers[l.key] }));

export function RecordView({ section, d }: { section: string; d: Rec }) {
  const c = LIBRARY[section], href = `/${section}`, x = d.details as Record<string, any>;
  const member = d.disciplines?.length ? <Card><h2 className="mb-2 text-base font-semibold">Disciplines</h2><DisciplineBadges slugs={d.disciplines} />{d.disciplines.length > 1 && <p className="mt-2 text-xs text-muted">One record, listed under {d.disciplines.length} disciplines. It is counted once.</p>}</Card> : null;
  switch (c.kind) {
    case "profile": return (
      <RecordPage d={d} moduleHref={href} next={c.next} aside={<>{member}
        <Card><h2 className="text-base font-semibold">Compare</h2><p className="mt-1 text-sm text-muted">Put this profile next to another one.</p><p className="mt-2"><Link className="link text-sm" href={`/comparison?a=${d.key}`}>Compare side by side</Link></p></Card></>}>
        <Block d={d} title="In plain language" keys={["purpose", "technical_description", "alternate_terms"]} />
        {x.layers && <Card><h2 className="text-lg font-semibold">Five layers</h2><p className="mb-3 mt-0.5 text-sm text-muted">Hide a layer to see what remains. The drawing uses generic symbols.</p><LayeredRecordViewer title={d.name} layers={viewerLayers(x.layers)} /></Card>}
        <Block d={d} title="Who is involved" keys={["discipline_relationships", "organizational_context", "workforce_categories", "governance"]} />
        <Block d={d} title="What goes in and what comes out" keys={["inputs", "outputs", "units", "lifecycle"]} />
        <Block d={d} title="Systems and exchange" keys={["associated_technologies", "interoperability"]} />
        <Block d={d} title="Privacy, safety and resilience" keys={["privacy", "safety", "resilience"]} />
        <Block d={d} title="Standards, lessons and limits" keys={["standards", "lessons", "limits"]} />
      </RecordPage>);
    case "control": return (
      <RecordPage d={d} moduleHref={href} next={c.next} badges={<><Badge tone="accent">{x.csf_function}</Badge>{x.csf_category && <Badge>{x.csf_category}</Badge>}</>} aside={<Card><h2 className="mb-2 text-base font-semibold">At a glance</h2><DefinitionList items={[["Owner role", x.owner_role], ["Review interval", x.review_interval], ["CSF 2.0 function", x.csf_function], ["CSF category", x.csf_category]]} /></Card>}>
        <Block d={d} title="Why this control exists" keys={["objective", "why_it_matters", "applicability"]} />
        <Block d={d} title="Checklist" keys={["checklist"]} />
        <Block d={d} title="Evidence and measurement" keys={["evidence", "metric"]} />
        <Block d={d} title="Limits" keys={["limits"]} />
      </RecordPage>);
    case "regulation": return (
      <RecordPage d={d} moduleHref={href} next={c.next} badges={<Badge tone="accent">{DOC_TYPES[d.doc_type] ?? d.doc_type}</Badge>} aside={<Card><h2 className="mb-2 text-base font-semibold">Document facts</h2>
        <DefinitionList items={[["Authority", d.issuing_authority], ["Jurisdiction", d.jurisdiction], ["Published", d.publication_date], ["Revised", d.revision_date], ["Effective", d.effective_date], ["Legal status", d.legal_status], ["Where to look", x.source_locator]]} />
        {d.official_url && <p className="mt-3"><ExternalLinkRow href={d.official_url}>Official text</ExternalLinkRow></p>}</Card>}>
        <Callout title="Not advice">This page explains a document. It does not say whether it applies to you. Ask counsel or the issuing authority.</Callout>
        <Block d={d} title="What it is about" keys={["what_it_covers", "key_points", "what_it_does_not_do"]} />
        <Block d={d} title="Who it may concern" keys={["who_it_may_apply_to", "relevance", "questions_to_ask"]} />
        <Block d={d} title="Uncertainty" keys={["uncertainty"]} />
        {d.versions?.length > 0 && <Card><h2 className="mb-2 text-lg font-semibold">Versions</h2><ol className="space-y-1.5 text-sm">{d.versions.map((v: any, i: number) => <li key={i}><span className="font-medium">{v.label}</span>{v.date && <span className="num text-muted"> · {v.date}</span>}{v.change_summary && <span className="block text-muted">{v.change_summary}</span>}</li>)}</ol></Card>}
      </RecordPage>);
    case "case": return d.kind === "fictional" ? (
      <RecordPage d={d} moduleHref={href} next={[{ href: "/tabletop", label: "Practice with the tabletop" }, ...c.next.slice(1)]} badges={<SyntheticBadge label="Fictional case" />} aside={member}>
        <ScenarioNotice />
        <Block d={d} title="What happened" keys={["chronology", "impacts"]} />
        <Block d={d} title="Who does what" keys={["responsibilities", "communications"]} />
        <Block d={d} title="Keeping and checking records" keys={["preservation", "restoration_verification"]} />
        <Block d={d} title="Learning" keys={["contributing_factors", "recommended_actions", "unknowns", "teaching_use"]} /><Lessons d={d} />
      </RecordPage>) : (
      <RecordPage d={d} moduleHref={href} next={c.next} aside={<>{member}<Card><h2 className="mb-2 text-base font-semibold">Case facts</h2><DefinitionList items={[["Date", d.date], ["Category", d.case_category], ["Review status", d.investigation_status], ["Where to look", x.source_locator]]} />{d.official_url && <p className="mt-3"><ExternalLinkRow href={d.official_url}>Official report</ExternalLinkRow></p>}</Card></>}>
        <Callout title="A past event, not a current rating">This describes what a published review said about one time and place. It says nothing about how any agency performs today.</Callout>
        <Block d={d} title="Confirmed sequence" keys={["chronology"]} />
        <Block d={d} title="Confirmed effects" keys={["impacts"]} />
        <Block d={d} title="Contributing factors the review named" keys={["contributing_factors"]} />
        <Lessons d={d} />
        <Block d={d} title="Actions the review recommended" keys={["recommended_actions"]} />
        <Block d={d} title="Follow-up that could be verified" keys={["verified_follow_up"]} />
        <Block d={d} title="What is not known" keys={["unknowns"]} />
        <Block d={d} title="Using this case" keys={["teaching_use"]} />
      </RecordPage>);
    case "organization": return (
      <RecordPage d={d} moduleHref={href} next={c.next} aside={<>{member}{d.website && <Card><ExternalLinkRow href={d.website}>Official website</ExternalLinkRow></Card>}</>}>
        <Card><DetailSections details={x} only={["role", "level_of_government", "relationship_to_sector", "what_it_publishes", "does_not_do"]} /></Card>
      </RecordPage>);
    case "capability": return (
      <RecordPage d={d} moduleHref={href} next={c.next} aside={member}>
        <Block d={d} title="Purpose" keys={["purpose"]} />
        <Block d={d} title="How it works" keys={["how_it_works", "who_takes_part", "coordination"]} />
        <Block d={d} title="Terms and records" keys={["key_terms", "records_and_measures"]} />
        <Block d={d} title="Fair access and continuity" keys={["accessibility_and_equity", "continuity"]} />
        <Block d={d} title="Common misunderstandings" keys={["common_misunderstandings"]} />
        <Block d={d} title="Limits" keys={["boundaries"]} />
      </RecordPage>);
    default: return (
      <RecordPage d={d} moduleHref={href} next={c.next} aside={member}>
        <Card><DetailSections details={x} only={["overview", "principles"]} /></Card>
        <Block d={d} title="Roles and checklist" keys={["roles", "checklist"]} />
        <Block d={d} title="Records and measures" keys={["records", "measures"]} />
        <Block d={d} title="Limits" keys={["limits"]} />
      </RecordPage>);
  }
}
const LESSON: Record<string, string> = { finding: "Finding", recommendation: "Recommendation", observation: "Observation" };
const STATUS: Record<string, [string, "positive" | "caution"]> = { verified: ["Read in the report", "positive"], reported: ["Reported, not read directly", "caution"] };
function Lessons({ d }: { d: Rec }) {
  if (!d.lessons?.length) return null;
  return <Card><h2 className="mb-2 text-lg font-semibold">Lessons</h2><ul className="space-y-2 text-[0.95rem]">{d.lessons.map((l: any, i: number) => { const s = STATUS[l.evidence_status]; return <li key={i} className="rounded-md border border-line p-3"><p className="mb-1 flex flex-wrap gap-1.5"><Badge>{LESSON[l.kind] ?? l.kind}</Badge>{s && <Badge tone={s[1]}>{s[0]}</Badge>}</p>{l.lesson}</li>; })}</ul></Card>;
}
export { BulletList, Prose, SourcesCard, disciplineName };
