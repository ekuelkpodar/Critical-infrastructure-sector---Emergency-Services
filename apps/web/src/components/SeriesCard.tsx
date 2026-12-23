import { Badge, Card, CardTitle, formatValue, suppressionLabel } from "@atlas/ui";
import { apiOrNull } from "@/lib/api";
import { LineChart, BarChart } from "./charts";
import { EvidenceDrawer } from "./EvidenceDrawer";
import Link from "./Link";

type Point = { period: string; value: number | null; suppression_status: string; quality_flag: string | null; partial: boolean; note: string | null };
export type SeriesResult = {
  metric: string; name: string; unit: string; entity: { key: string; label: string }; region_name?: string; points: Point[];
  break: { at: string; label: string; explanation: string } | null; growth: any; coverage_warning: any; coverage: string | null; provenance: any;
};
export const getSeries = (metric: string, entity: string, region = "US") =>
  apiOrNull<SeriesResult>(`/series?metric=${metric}&entity=${encodeURIComponent(entity)}&region=${region}`);

/** Text of a growth result. A blocked or unknown change shows its reason, not a number. */
export function growthText(g: any): string | null {
  if (!g) return null;
  if (g.blocked || g.value === null) return `Change not calculated. ${g.reason ?? ""}`.trim();
  return `Change ${g.from} to ${g.to}: ${formatValue(g.value, "percent", { signed: true })}.${g.missing_years?.length ? ` Years without a value: ${g.missing_years.join(", ")}.` : ""}${g.note ? ` ${g.note}` : ""}`;
}

/** One measure, one or more groups, over time. It carries its unit, area, years, source and limits. */
export async function SeriesCard({ metric, entities, region = "US", title, note, height = 260 }: { metric: string; entities: string[]; region?: string; title?: string; note?: string; height?: number }) {
  const all = (await Promise.all(entities.map((e) => getSeries(metric, e, region)))).filter((x): x is SeriesResult => !!x && x.points.length > 0);
  if (!all.length) return <Card><CardTitle>{title ?? metric}</CardTitle><p className="text-sm text-muted">No published values are loaded for this measure and area. That is a gap in the data, not a zero.</p></Card>;
  const a = all[0], p = a.provenance;
  const m = { name: a.name, unit: a.unit, definition: p?.metric?.definition ?? "", limitations: p?.metric?.limitations ?? null };
  const src = p ? `${p.source.publisher}, ${p.dataset.name}, edition ${p.version.label}` : undefined;
  const periods = Array.from(new Set(all.flatMap((s) => s.points.filter((x) => !x.partial).map((x) => x.period))));
  const partial = all.flatMap((s) => s.points).filter((x) => x.partial).map((x) => x.period);
  const missing = all.flatMap((s) => s.points.filter((x) => x.value === null).map((x) => `${s.entity.label}, ${x.period}: ${suppressionLabel(x.suppression_status)}`));
  const name = title ?? m.name, scope = a.region_name ?? "United States";
  const common = { title: `${name}, ${scope}`, unit: m.unit, source: src, height, description: m.definition };
  return (
    <Card>
      <CardTitle sub={`${scope} · ${periods[0]}${periods.length > 1 ? ` to ${periods[periods.length - 1]}` : ""} · ${m.unit}`} action={<span className="flex items-center gap-3">{p && <EvidenceDrawer name={name} scope={scope} coverage={a.coverage} p={p} entity={all.length === 1 ? a.entity : undefined} region={region} />}<Link className="link text-sm" href={`/statistics?metric=${metric}`}>Explore</Link></span>}>{name}</CardTitle>
      {periods.length > 2
        ? <LineChart {...common} zeroBased markX={a.break ? [{ x: a.break.at, label: a.break.label }] : undefined} series={all.map((s, i) => ({ name: s.entity.label, slot: i, data: s.points.filter((x) => !x.partial).map((x) => [x.period, x.value] as [string, number | null]) }))} />
        : <BarChart {...common} horizontal labels height={Math.max(150, all.length * 44 + 50)} categories={all.map((s) => s.entity.label)} series={periods.map((per, i) => ({ name: per, slot: i, data: all.map((s) => s.points.find((x) => x.period === per)?.value ?? null) }))} />}
      <div className="mt-2 space-y-1 text-xs text-muted">
        <p>{m.definition} {a.coverage && <><span className="font-medium text-fg">Who is counted: </span>{a.coverage}</>}</p>
        {all.length === 1 && growthText(a.growth) && <p className="text-fg">{growthText(a.growth)}</p>}
        {note && <p>{note}</p>}
        {a.break && <p><Badge tone="caution">Series break</Badge> {a.break.explanation}</p>}
        {partial.length > 0 && <p>Partial year not drawn: {Array.from(new Set(partial)).join(", ")}.</p>}
        {a.coverage_warning && !a.growth?.blocked && <p><Badge tone="caution">Coverage changed</Badge> {a.coverage_warning.message}</p>}
        {missing.length > 0 && <p>Missing: {missing.slice(0, 4).join("; ")}{missing.length > 4 ? ` and ${missing.length - 4} more` : ""}.</p>}
        {m.limitations && <p><span className="font-medium text-fg">Limits: </span>{m.limitations}</p>}
      </div>
    </Card>
  );
}
