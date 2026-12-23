import { ArrowRight } from "lucide-react";
import { Card, CardTitle, SyntheticBadge } from "@atlas/ui";

const SIDES = {
  causes: ["A shift ends before the record is finished", "Two systems ask for the same facts in different ways", "Nobody owns the final check"],
  prevent: ["Set aside time for records before handover", "Agree one source for each required field", "Name a role that signs off each record"],
  detect: ["Look for records still open after a set number of days", "Compare a sample with the event log each month"],
  effects: ["Totals change after they are published", "A cost claim lacks support", "A follow-up action is forgotten"],
  verify: ["Correct the record and keep the earlier version", "Recount and publish the reason for the change", "A second person confirms the file is complete"],
};
function Col({ title, items, tone }: { title: string; items: string[]; tone: string }) {
  return <div className="min-w-0"><h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</h3><ul className="mt-2 space-y-2">{items.map((t) => <li key={t} className="rounded-md border border-line bg-surface p-2.5 text-sm" style={{ borderLeft: `4px solid var(${tone})` }}>{t}</li>)}</ul></div>;
}
/** A bow-tie: causes on the left, effects on the right, with the checks that sit between them and the event. */
export function BowTie() {
  const arrow = <ArrowRight aria-hidden className="mx-auto rotate-90 self-center text-muted lg:rotate-0" />;
  return (
    <Card>
      <CardTitle sub="Read from left to right: what can cause a gap, what prevents it, what may follow, and how a fix is confirmed.">Bow-tie: incomplete documentation <SyntheticBadge label="Generic example" /></CardTitle>
      <div className="grid gap-3 lg:grid-cols-[1fr_auto_1fr_auto_minmax(150px,0.8fr)_auto_1fr_auto_1fr]">
        <Col title="Possible causes" items={SIDES.causes} tone="--series-4" />{arrow}
        <Col title="Preventive checks" items={SIDES.prevent} tone="--series-3" />{arrow}
        <div className="self-center rounded-xl border-2 border-fg bg-surface-2 p-3 text-center"><p className="text-xs text-muted">Event</p><p className="font-semibold">Incomplete documentation</p><p className="mt-2 text-xs text-muted">Found by</p><ul className="mt-1 space-y-1 text-left text-xs">{SIDES.detect.map((d) => <li key={d}>{d}</li>)}</ul></div>{arrow}
        <Col title="Possible consequences" items={SIDES.effects} tone="--series-2" />{arrow}
        <Col title="Recovery verification" items={SIDES.verify} tone="--series-1" />
      </div>
      <p className="mt-3 text-xs text-muted">The diagram shows possible links. It gives no probabilities and does not describe a real organization.</p>
    </Card>
  );
}
