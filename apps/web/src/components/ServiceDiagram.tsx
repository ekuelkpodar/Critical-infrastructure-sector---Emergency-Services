import { DISCIPLINES } from "@/lib/disciplines";
import Link from "./Link";

const POS: Record<string, [number, number]> = { "law-enforcement": [110, 70], "fire-rescue": [110, 190], "emergency-medical-services": [590, 70], "emergency-management": [590, 190], "public-works": [350, 268] };
const ROLE: Record<string, string> = { "law-enforcement": "safety and records at the scene", "fire-rescue": "rescue, fire and medical support", "emergency-medical-services": "care and transport", "emergency-management": "planning, coordination and recovery", "public-works": "access and restored services" };
/** Five disciplines around the communications center. Lines are generic working relationships, not a chain of command. */
export function ServiceDiagram() {
  return (
    <div className="grid items-center gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <svg viewBox="0 0 700 320" className="w-full" role="img" aria-label="Diagram. A 911 or emergency communications center in the middle connects to law enforcement, fire and rescue, emergency medical services, emergency management and public works. The list beside it gives the same information.">
        {Object.entries(POS).map(([k, [x, y]]) => <line key={k} x1="350" y1="140" x2={x} y2={y} stroke="var(--muted)" strokeWidth="1.5" />)}
        <path d="M110 100V160M590 100V160M200 200Q260 250 270 262M500 200Q440 250 430 262" fill="none" stroke="var(--muted)" strokeDasharray="4 4" />
        <rect x="255" y="108" width="190" height="64" rx="12" fill="var(--surface-2)" stroke="var(--fg)" strokeWidth="1.5" /><text x="350" y="136" textAnchor="middle" fill="var(--fg)" fontSize="15" fontWeight="600">911 and emergency</text><text x="350" y="155" textAnchor="middle" fill="var(--fg)" fontSize="15" fontWeight="600">communications</text>
        {DISCIPLINES.map((d) => { const [x, y] = POS[d.slug]; return <g key={d.slug}><rect x={x - 95} y={y - 26} width="190" height="52" rx="10" fill="var(--surface)" stroke={`var(--series-${d.slot + 1})`} strokeWidth="2.5" /><text x={x} y={y + 5} textAnchor="middle" fill="var(--fg)" fontSize="14.5" fontWeight="500">{d.slug === "emergency-medical-services" ? "Emergency medical" : d.name}</text></g>; })}
      </svg>
      <div className="text-sm"><ul className="space-y-1.5">{DISCIPLINES.map((d) => <li key={d.slug} className="flex items-baseline gap-2"><span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: `var(--series-${d.slot + 1})` }} /><span><Link className="link" href={`/${d.slug}`}>{d.name}</Link>: {ROLE[d.slug]}</span></li>)}</ul><p className="mt-3 text-xs text-muted">Solid lines: requests and updates pass through the communications center. Dashed lines: disciplines also work together directly. No line means command.</p></div>
    </div>
  );
}
