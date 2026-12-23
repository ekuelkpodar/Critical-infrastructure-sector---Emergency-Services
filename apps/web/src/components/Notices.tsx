"use client";
import { useEffect, useState } from "react";
import { Info } from "lucide-react";
import { Button, Callout } from "@atlas/ui";
import Link from "./Link";

export const EMERGENCY_TEXT = "This is an educational site. It cannot receive calls for help. In an emergency in the United States, call 911.";

/** Shown once per browser, above the first page a person opens. Plain text: there is no button that looks like a call. */
export function FirstVisitNotice() {
  const [show, setShow] = useState(false);
  useEffect(() => { try { setShow(localStorage.getItem("atlas.notice") !== "seen"); } catch { setShow(true); } }, []);
  if (!show) return null;
  return (
    <aside aria-label="About this site" className="no-print mb-5 flex flex-wrap items-center gap-3 rounded-lg border border-line bg-accent-soft px-4 py-3 text-sm">
      <Info size={18} aria-hidden className="shrink-0 text-accent" />
      <p className="min-w-0 flex-1 basis-64"><strong>For learning, not for emergencies.</strong> {EMERGENCY_TEXT} Applied Insight is an independent educational publisher.</p>
      <Button size="sm" onClick={() => { try { localStorage.setItem("atlas.notice", "seen"); } catch {} setShow(false); }}>Got it</Button>
    </aside>
  );
}

/** Label for every fictional scenario screen. It prints with the page. */
export function ScenarioNotice({ children }: { children?: React.ReactNode }) {
  return <Callout tone="synthetic" title="Fictional scenario">{children ?? "The community, records and quantities on this page are invented for teaching."} {EMERGENCY_TEXT}</Callout>;
}

/** What to read or do next. Every page ends with one. */
export function NextSteps({ items, title = "Next step" }: { items: { href: string; label: string; why?: string }[]; title?: string }) {
  return (
    <section aria-label={title} className="mt-6 rounded-lg border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      <ul className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((i) => <li key={i.href}><Link href={i.href} className="block h-full rounded-md border border-line p-3 hover:border-accent"><span className="text-sm font-medium text-accent">{i.label}</span>{i.why && <span className="mt-0.5 block text-sm text-muted">{i.why}</span>}</Link></li>)}
      </ul>
    </section>
  );
}
