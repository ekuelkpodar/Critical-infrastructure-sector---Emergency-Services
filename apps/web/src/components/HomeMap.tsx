"use client";
import { Card, CardTitle, ErrorState, Loading } from "@atlas/ui";
import { ChoroplethMap } from "@atlas/visualizations";
import { useRouter } from "next/navigation";
import { useApi } from "@/lib/client";
import { withBase } from "@/lib/routes";
import Link from "./Link";

const Q = "metric=disaster-declarations&entity=declaration:dr&period=2025";
export function HomeMap() {
  const router = useRouter();
  const d = useApi<any>(`/atlas/data?${Q}`);
  return (
    <Card>
      <CardTitle sub="Calendar year 2025 · by state, DC in the table · FEMA. A state with a count of zero had no major disaster declaration. It may still have had emergencies." action={<Link className="link text-sm" href={`/atlas?${Q}`}>Open the state atlas</Link>}>Major disaster declarations by state</CardTitle>
      {d.error ? <ErrorState message={d.error} onRetry={d.reload} /> : !d.data ? <Loading rows={3} label="Loading map" /> :
        <><ChoroplethMap rows={d.data.rows} unit="declarations" title="Major disaster declarations by state, 2025" height={360} onSelect={(c) => router.push(withBase(`/atlas?${Q}&state=${c}`))} />
          <p className="mt-2 text-xs text-muted">United States: {d.data.national?.value} distinct declarations. Source: {d.data.provenance.source.publisher}, edition {d.data.provenance.version.label}. A declaration is a legal step. It does not measure how severe an event was. The same values are in <Link className="link" href={`/atlas?${Q}`}>the atlas table</Link>.</p></>}
    </Card>
  );
}
