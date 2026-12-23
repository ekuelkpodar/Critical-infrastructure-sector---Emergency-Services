import type { Kpi } from "@atlas/types";
import { StatCard } from "@atlas/ui";
import { EvidenceDrawer } from "./EvidenceDrawer";
import Link from "./Link";

/** Published figures from separate sources. Each card carries its own year, source and coverage, and a link to the full series. */
export function Indicators({ items, heading }: { items: Kpi[]; heading?: string }) {
  return <>{heading && <h2 className="mb-2 text-lg font-semibold">{heading}</h2>}<ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{items.map((k) => <li key={k.id} className="flex flex-col"><StatCard kpi={k} className="flex-1" evidence={<EvidenceDrawer name={k.label} scope={k.observation.region.name} coverage={k.observation.coverage} p={k.observation} entity={k.observation.entity} region={k.observation.region.code} />} />{k.route && <p className="mt-1.5 text-sm"><Link className="link" href={k.route}>See the full series<span className="sr-only"> for {k.label}</span></Link></p>}</li>)}</ul></>;
}
