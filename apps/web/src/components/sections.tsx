import type { ReactNode } from "react";
import { Callout, Card, CardTitle, DefinitionList } from "@atlas/ui";
import { LayeredRecordViewer } from "@atlas/visualizations";
import { BowTie } from "./BowTie";
import Link from "./Link";
import { SeriesCard } from "./SeriesCard";
import { LinkCard, getList } from "./content";

const RECORD_LAYERS = [
  { key: "reports", label: "Reports", hint: "Messages received", slot: 1, text: "Reports R1, R2 and R3 arrive at minutes 0, 2 and 4. Each is a message from a person. Three messages do not make three events." },
  { key: "incident", label: "Incident", hint: "The event itself", slot: 2, text: "A reviewer decides that all three reports describe one obstruction and links them to incident I1. If the reviewer was wrong, a new link replaces the old one and both stay in the history." },
  { key: "participation", label: "Participating services", hint: "Who took part", slot: 3, text: "Fire and rescue and public works each have one participation record. Two agencies at one incident are two participations, not two incidents." },
  { key: "outcome", label: "Tasks and outcome", hint: "What was done", slot: 7, text: "Public works completes one task, W1, from minute 8 to minute 38. The record closes at minute 45. Neither span is a response time." },
];
/** The conceptual incident record, opened into its layers. */
export function IncidentRecordViewer() {
  return <Card><CardTitle sub="Fictional record. The same event looks different depending on the layer you count.">One incident record, taken apart</CardTitle><LayeredRecordViewer title="Conceptual incident record" layers={RECORD_LAYERS} /></Card>;
}
export function TransitionTable() {
  const rows = [["Period covered", "Incidents through calendar year 2025", "Incidents from the move to the new system onward"], ["Way of describing an incident", "Its own set of fields and codes", "A new schema with different fields and lists"], ["Published totals in the Atlas", "USFA national estimates, 2015 to 2024", "None. No public national totals were found"], ["Can the two be joined?", "Only with a documented field and coverage crosswalk", "No published crosswalk was found"]];
  return (
    <Card><CardTitle sub="Two reporting systems, not two names for one system">NFIRS and NERIS</CardTitle>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Differences between NFIRS and NERIS"><table className="w-full min-w-[520px] text-sm"><caption className="sr-only">Differences between NFIRS and NERIS</caption><thead className="text-left text-xs text-muted"><tr><th scope="col" className="py-1.5 pr-3">Question</th><th scope="col" className="py-1.5 pr-3">NFIRS</th><th scope="col" className="py-1.5">NERIS</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r[0]} className="border-t border-line align-top"><th scope="row" className="py-2 pr-3 text-left font-medium">{r[0]}</th><td className="py-2 pr-3">{r[1]}</td><td className="py-2">{r[2]}</td></tr>)}</tbody></table></div>
      <p className="mt-3 text-xs text-muted">A line that crosses the change would mix two definitions, so the Atlas marks a break and calculates no growth across it. A gap in reporting never means that nothing happened. <Link className="link" href="/regulations">Sources</Link> and <Link className="link" href="/academy/fire-reporting-transition">a short course</Link> give more detail.</p></Card>
  );
}
async function RecordStrip({ table, filter, title, sub }: { table: string; filter: (i: any) => boolean; title: string; sub?: string }) {
  const items = (await getList(table)).items.filter(filter);
  return items.length ? <section><h2 className="text-lg font-semibold">{title}</h2>{sub && <p className="text-sm text-muted">{sub}</p>}<div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{items.slice(0, 9).map((i) => <LinkCard key={i.slug} href={i.route} title={i.name}>{i.summary}</LinkCard>)}</div></section> : null;
}
const FEDERAL = ["program:afg", "program:safer", "program:cops", "program:empg", "program:hsgp"];

export function sectionExtras(section: string): { before?: ReactNode; after?: ReactNode } | null {
  switch (section) {
    case "incident-reporting": return { before: <IncidentRecordViewer />, after: <><TransitionTable /><div className="grid gap-5 xl:grid-cols-2"><SeriesCard metric="fires-estimated" entities={["discipline:fire-rescue"]} /><SeriesCard metric="ems-activation-records" entities={["discipline:emergency-medical-services"]} note="An activation is one record for one responding unit. It is not a patient." /></div></> };
    case "funding": return { before: <><SeriesCard metric="federal-grant-obligations" entities={FEDERAL} title="Federal grant obligations, five programs" height={320} note="An obligation is a commitment to pay. An outlay is money paid. A subaward is passed on by the first recipient. The three never add up." />
      <Callout title="Unit costs need context">A fictional program costs $600,000 a year and completes 12,000 support transactions, so each costs $50. That figure needs the costs included, the fiscal period and the share of overhead beside it. <Link className="link" href="/methodology#worked-examples">See the worked example.</Link></Callout></> };
    case "volunteering": return { before: <Card><CardTitle>What the published data can and cannot show</CardTitle><DefinitionList items={[
      ["Counted here", "Paid jobs in fire protection, police protection and ambulance services; public employment by function; sworn officers in 2018."],
      ["Not counted here", "Volunteer firefighters, volunteer EMS clinicians, community emergency response team members and search and rescue volunteers."],
      ["Why it matters", "In an area served mainly by volunteers, a paid-job count can be small while many people take part. A low figure is not a sign of low service."],
      ["What would fill the gap", "A published registry or survey with a clear definition of an active member, its coverage and its year."]]} /></Card> };
    case "preparedness": return { before: <SeriesCard metric="disaster-declarations" entities={["declaration:dr", "declaration:em", "declaration:fm"]} height={300} note="A declaration, an incident and a population receiving help are three different things. One storm can lead to many declarations, or none." /> };
    case "recovery": return { before: <SeriesCard metric="public-assistance-obligated" entities={["program:public-assistance"]} title="Public assistance obligated, by year of declaration" note="Recent years are incomplete because obligations continue for years after a declaration. A lower recent value does not mean less damage." /> };
    case "responder-safety": return { before: <BowTie /> };
    case "privacy": return { after: <><RecordStrip table="regulatory_documents" title="Rules and guidance on privacy" filter={(i) => /privacy|public records|cybersecurity and records/i.test(i.category ?? "")} /><RecordStrip table="security_controls" title="Controls that protect personal information" filter={(i) => /privacy|minimi[sz]|retention|least|access-review/.test(i.slug)} /></> };
    case "continuity": return { after: <RecordStrip table="security_controls" title="Controls that support continuity" sub="Shared by all five disciplines" filter={(i) => /continuity|fallback|restore|backup|dependency/.test(i.slug)} /> };
    case "logistics": return { before: <Card><CardTitle sub="Each stage has its own record. Adding them together would count the same kits several times.">Five stages of one flow</CardTitle>
      <ol className="grid gap-2 sm:grid-cols-5">{[["Request", "What someone says they need"], ["Commitment", "What a partner agrees to send"], ["Shipment", "What leaves the partner"], ["Receipt", "What arrives and is inspected"], ["Issue", "What is handed over for use"]].map(([t, b], i) => <li key={t} className="rounded-md border border-line p-3"><span className="num text-xs text-muted">{i + 1}</span><p className="font-medium">{t}</p><p className="text-sm text-muted">{b}</p></li>)}</ol></Card> };
    case "regulations": return { before: <Callout title="Not every responder follows the same rules">A statute is law. A regulation carries out a statute. A grant condition binds those who accept the money. A voluntary standard binds nobody until a law, contract or local policy adopts it. Adoption differs by state and by type of organization.</Callout> };
    case "workforce": return { before: <Callout title="A role is not an industry">A paramedic can work for a fire department, a hospital or a private ambulance company. Occupation counts and industry counts overlap and cannot be added. <Link className="link" href="/ecosystem#crosswalk">See the crosswalk.</Link></Callout> };
    default: return null;
  }
}
