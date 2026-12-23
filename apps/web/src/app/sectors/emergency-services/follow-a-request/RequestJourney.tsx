"use client";
import { Card, CardTitle, Callout, cx } from "@atlas/ui";
import { BranchComparison, Counters, JourneyFrame, JourneyTerms, Outcome, useJourney } from "@/components/Journey";

const LABELS: Record<string, string> = { requested: "Requested", committed: "Committed", shipped: "Shipped", delivered: "Delivered", accepted: "Accepted", pending_review: "Awaiting review", issued: "Issued", returned: "Returned", on_hand: "On hand", undelivered: "Not delivered", delivery_fulfillment_percent: "Delivered, as a share of requested", acceptance_percent: "Accepted, as a share of requested", issuance_percent: "Issued, as a share of requested" };
const TYPE: Record<string, string> = { request: "Request", commitment: "Commitment", shipment: "Shipment", delivery: "Receipt", acceptance: "Acceptance", review_hold: "Held for review", review_release: "Released from review", issue: "Issue", return: "Return", cancellation: "Cancellation" };
const VIEW: Record<string, Record<string, string>> = {
  request: { resident: "You hear that kits have been asked for. None are here yet.", analyst: "A request is a stated need. Do not count it as supply." },
  commitment: { resident: "A neighboring partner has promised help. Nothing has moved.", analyst: "A commitment is a promise. It can be larger than what arrives." },
  shipment: { resident: "Kits are on their way.", analyst: "A shipment has left the partner. It is not yet a receipt." },
  delivery: { resident: "Kits have arrived, but staff must check them first.", analyst: "Receipt is what was counted at the door. Compare it with the shipment." },
  acceptance: { resident: "The checked kits are ready to hand out.", analyst: "Only accepted kits enter usable stock." },
  review_hold: { resident: "A few kits are set aside until someone checks them.", analyst: "Held kits were delivered but are not usable. Keep them in their own column." },
  review_release: { resident: "The held kits passed the check and can be used.", analyst: "Stock rises, but deliveries do not. The kits only changed status." },
  issue: { resident: "People who need a kit receive one.", analyst: "Issue reduces stock. It does not prove that every need was met." },
  return: { resident: "Some unused kits go back to a partner.", analyst: "A return lowers stock and leaves the delivery record as it was." },
  cancellation: { resident: "The community no longer needs part of its request.", analyst: "A cancellation lowers the request. It never removes a delivery." },
};
const TERMS: [string, string, string][] = [["Mutual aid", "Help between communities under an agreement.", "/capabilities/mutual-aid"], ["Commitment", "A partner’s promise to supply a stated quantity.", "/glossary?q=commitment"], ["Receipt", "What was counted on arrival.", "/glossary?q=receipt"], ["Reconciliation", "Checking that all records agree and explaining each gap.", "/glossary?q=reconciliation"]];

export function RequestJourney() {
  const j = useJourney("/journeys/mutual-aid");
  const d = j.d.data;
  const entry = (i: number) => d?.entries.find((e: any) => e.entry_id === d.steps[i]?.entry_id);
  const label = (i: number) => (!d || i === 0 || !entry(i)) ? "Before the request" : `Step ${i}. Day ${entry(i).day}. ${TYPE[entry(i).entry_type] ?? entry(i).entry_type}`;
  const text = (i: number) => {
    if (!d || i === 0) return "A community is recovering from a disruption and counts what it needs. Select Next to begin.";
    const s = d.steps[i], e = entry(i);
    if (s.outcome !== "accepted") return s.reason ?? "This entry was not added to the ledger.";
    return j.u.view === "coordinator" ? `${e.summary} The ${e.role.toLowerCase()} records it on the ${e.document.toLowerCase()}.` : `${VIEW[e.entry_type]?.[j.u.view] ?? e.summary}`;
  };
  return (
    <JourneyFrame j={j} stepLabel={label} stepText={text}>{(data) => {
      const st = data.steps[j.step].state, prev = j.step > 0 ? data.steps[j.step - 1].state : undefined;
      const FLOW = ["requested", "committed", "shipped", "delivered", "accepted", "issued"], max = Math.max(...FLOW.map((k) => data.final[k] ?? 0), ...data.steps.map((s: any) => s.state.requested), 1);
      return <>
        <section aria-label="Quantities at this step"><Counters before={prev} items={["requested", "committed", "delivered", "accepted", "pending_review", "issued", "on_hand", "undelivered"].map((k) => ({ key: k, label: LABELS[k], value: st[k], unit: "kits" }))} /></section>
        <div className="grid gap-5 xl:grid-cols-2">
          <Card><CardTitle sub="Recovery kits. Each bar is a separate record of the same flow, so the bars are never added.">From request to issue</CardTitle>
            <dl className="space-y-2.5">{FLOW.map((k, i) => <div key={k} className="grid grid-cols-[90px_minmax(0,1fr)_40px] items-center gap-2 text-sm"><dt>{LABELS[k]}</dt><dd aria-hidden className="h-5 rounded bg-surface-2"><div className="h-5 rounded-r" style={{ width: `${(100 * st[k]) / max}%`, background: `var(--series-${i + 1})` }} /></dd><dd className="num text-right font-medium">{st[k]}</dd></div>)}</dl>
            <p className="mt-3 text-sm">{st.accepted} accepted − {st.issued} issued{st.returned ? ` − ${st.returned} returned` : ""} = <strong className="num">{st.on_hand} on hand</strong></p></Card>
          <Card><CardTitle sub="All three use the 100 kits requested as the base. A share is undefined until something is requested.">Three ratios</CardTitle>
            <dl className="space-y-3 text-sm">{["delivery_fulfillment_percent", "acceptance_percent", "issuance_percent"].map((k) => <div key={k} className="flex items-baseline justify-between gap-3 border-b border-line pb-2"><dt>{LABELS[k]}</dt><dd className="num text-lg font-semibold">{st[k] === null ? <span className="text-sm font-normal text-muted">Not defined yet</span> : `${st[k]}%`}</dd></div>)}</dl>
            <p className="mt-3 text-sm text-muted">{st.balances ? "The ledger balances: every kit is accounted for." : "The ledger does not balance. Look for a missing or duplicate record."}</p></Card>
        </div>
        <Card><CardTitle sub="Who recorded each stage, on which document and with what evidence">Ledger</CardTitle>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Ledger"><table className="w-full min-w-[860px] text-sm"><caption className="sr-only">Ledger entries in order</caption><thead className="text-left text-xs text-muted"><tr>{["Step", "Day", "Stage", "Quantity", "Who", "Document", "Evidence", "Result"].map((h) => <th key={h} scope="col" className="py-1.5 pr-3">{h}</th>)}</tr></thead>
            <tbody>{data.steps.slice(1).map((s: any, i: number) => { const e = data.entries.find((v: any) => v.entry_id === s.entry_id), n = i + 1, now = n === j.step; return (
              <tr key={n} aria-current={now ? "step" : undefined} className={cx("border-t border-line align-top", now && "bg-accent-soft", n > j.step && "text-muted")}><td className="num py-2 pl-1 pr-3"><button type="button" className="link min-h-6 min-w-6" aria-label={`Go to step ${n}`} onClick={() => j.go(n)}>{n}</button></td><td className="num py-2 pr-3">{e?.day}</td><td className="py-2 pr-3 font-medium">{e ? TYPE[e.entry_type] ?? e.entry_type : s.entry_id}<span className="block text-xs font-normal text-muted">{e?.party}</span></td><td className="num py-2 pr-3">{e?.quantity} <span className="text-xs">{e?.unit === "recovery kits" ? "kits" : e?.unit}</span></td><td className="py-2 pr-3">{e?.role}</td><td className="py-2 pr-3">{e?.document}</td><td className="py-2 pr-3">{e?.evidence}{s.reason && <span className="mt-0.5 block text-xs">{s.reason}</span>}</td><td className="py-2">{n <= j.step ? <Outcome outcome={s.outcome} /> : "Still to come"}</td></tr>); })}</tbody></table></div></Card>
        <div className="grid gap-5 xl:grid-cols-2"><BranchComparison d={data} labels={LABELS} /><Callout title="Days in this ledger are not a response time">The days show when each record was made. They do not share one clock with the need itself, so they do not say how quickly anyone was helped.</Callout></div>
        <JourneyTerms terms={TERMS} />
        <details className="rounded-lg border border-line bg-surface p-4"><summary className="cursor-pointer font-medium text-accent">Full text of this branch</summary><ol className="mt-3 list-decimal space-y-2 pl-6 text-sm">{data.steps.slice(1).map((s: any, i: number) => { const e = data.entries.find((v: any) => v.entry_id === s.entry_id); return <li key={i}>Day {e?.day}. {e?.summary} {s.reason ?? ""} <span className="text-muted">On hand: {s.state.on_hand} kits.</span></li>; })}</ol></details>
      </>;
    }}</JourneyFrame>
  );
}
