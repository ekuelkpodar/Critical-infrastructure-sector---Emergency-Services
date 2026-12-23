import { ArrowRight } from "lucide-react";
import type { Kpi } from "@atlas/types";
import { Callout, Card, CardTitle, buttonClass } from "@atlas/ui";
import { HomeMap } from "@/components/HomeMap";
import { Indicators } from "@/components/Indicators";
import { Icon } from "@/components/Icon";
import Link from "@/components/Link";
import { ServiceDiagram } from "@/components/ServiceDiagram";
import { LinkCard } from "@/components/content";
import { api } from "@/lib/api";
import { DISCIPLINES } from "@/lib/disciplines";

const ACTIONS = [
  { href: "/follow-an-incident", label: "Follow an incident", primary: true },
  { href: "/comparison", label: "Compare the five disciplines" },
  { href: "/simulation?model=service-restoration", label: "Run a continuity exercise" },
];
const PATH = [
  { href: "/academy/sector-organization", title: "1. Learn the shape of the sector", body: "One short course on who does what." },
  { href: "/follow-an-incident", title: "2. Watch three reports become one incident", body: "Replay a fictional storm, minute by minute." },
  { href: "/statistics", title: "3. Trace a figure to its source", body: "Open a published number and check its definition." },
  { href: "/follow-a-request", title: "4. Account for 100 kits", body: "See where a request, a delivery and an issue differ." },
  { href: "/assessment", title: "5. Leave with a plan", body: "Score a fictional demo, then your own practice in private." },
];
export default async function Home() {
  const o = await api<{ indicators: Kpi[]; disciplines: any[]; sector: any; note: string }>("/overview");
  return (
    <div className="space-y-8">
      <section className="rounded-xl bg-nav px-5 py-8 text-white sm:px-9 sm:py-11">
        <p className="text-sm text-nav-fg">Emergency Services Intelligence Atlas · Applied Insight</p>
        <h1 className="mt-2 max-w-3xl text-3xl font-semibold leading-tight sm:text-4xl">What happens after someone calls for help?</h1>
        <p className="mt-3 max-w-2xl text-nav-fg">How emergency services work together before, during and after community disruptions.</p>
        <ul className="mt-6 flex flex-wrap gap-3">{ACTIONS.map((a) => <li key={a.href}><Link href={a.href} className={a.primary ? "inline-flex items-center gap-2 rounded-md bg-[#5fd3bd] px-4 py-2.5 font-semibold text-[#06231d] hover:opacity-90" : "inline-flex items-center gap-2 rounded-md border border-white/40 px-4 py-2.5 font-medium text-white hover:bg-white/10"}>{a.label}<ArrowRight size={16} aria-hidden /></Link></li>)}</ul>
        <p className="mt-6 max-w-2xl text-sm text-nav-fg">For learning only. This site cannot receive calls for help. In an emergency in the United States, call 911.</p>
      </section>
      <section aria-labelledby="ind"><div className="mb-3 flex flex-wrap items-end justify-between gap-2"><div><h2 id="ind" className="text-xl font-semibold">Six published figures</h2><p className="text-sm text-muted">Each comes from a different source, with its own year and coverage. They cannot be added together.</p></div><Link className="link text-sm" href="/overview">Open the national overview</Link></div>
        <Indicators items={o.indicators} /></section>
      <HomeMap />
      <section aria-labelledby="disc"><h2 id="disc" className="mb-3 text-xl font-semibold">Five disciplines</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{o.disciplines.map((d) => { const m = DISCIPLINES.find((x) => x.slug === d.slug)!; return (
          <Link key={d.slug} href={`/${d.slug}`} className="group flex h-full flex-col rounded-lg border border-line bg-surface p-4 hover:border-accent" style={{ borderTop: `4px solid var(--series-${m.slot + 1})` }}><Icon name={m.icon} size={22} className="text-fg" /><span className="mt-2 font-semibold group-hover:text-accent">{d.name}</span><span className="mt-1 line-clamp-5 text-sm text-muted">{d.summary}</span></Link>); })}</div></section>
      <Card><CardTitle sub="A simplified picture of who works with whom. Local arrangements differ.">How the services relate</CardTitle><ServiceDiagram /></Card>
      <section aria-labelledby="path"><h2 id="path" className="mb-3 text-xl font-semibold">A guided path</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{PATH.map((p) => <LinkCard key={p.href} href={p.href} title={p.title}>{p.body}</LinkCard>)}</div></section>
      <Callout title="What these pages do not do">The Atlas shows no live activity, station locations, response performance or readiness scores. {o.note} <Link className={buttonClass("ghost", "sm")} href="/methodology#disclosure">Read the disclosure policy</Link></Callout>
    </div>
  );
}
