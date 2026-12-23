// Shared data contracts between the API (Pydantic / SQLAlchemy) and the web application.
// Request bodies and paths are generated from OpenAPI into ./openapi.d.ts (`pnpm types:generate`);
// the response shapes below mirror the JSON the API returns.

export type Classification = "public_educational" | "public_statistical" | "synthetic" | "private_organizational" | "restricted" | "rejected";
export type SuppressionStatus = "none" | "suppressed_by_source" | "suppressed_by_platform" | "not_available" | "unreliable" | "not_applicable";

export interface SourceRef { slug: string; name: string; publisher: string | null; url: string | null; license?: string | null }

export interface MetricInfo { slug: string; name: string; definition: string; unit: string; domain: string; methodology: string | null; limitations: string | null }

export interface Provenance {
  metric: MetricInfo;
  source: SourceRef;
  dataset: { slug: string; name: string; methodology: string | null; limitations: string | null; coverage: string | null; update_frequency: string | null };
  version: { id: number; label: string; retrieved_at: string; released?: string | null; last_verified: string | null; locator?: string | null; source_url?: string | null; checksum?: string | null; transformation_version?: string | null; row_count?: number | null; review_state?: string | null };
}

/** One statistical observation with complete provenance. `value: null` means missing, never zero. */
export interface Observation extends Provenance {
  id: number;
  value: number | null;
  unit: string;
  period: string;
  period_type: "year" | "month" | "interval" | "cycle" | "fiscal" | "partial";
  entity: { type: string; key: string; label: string | null };
  region: { code: string; name: string; level: "nation" | "region" | "state" | "territory" | null };
  suppression_status: SuppressionStatus;
  quality_flag: string | null;
  coverage: string | null;
  note: string | null;
  verification_status: string;
}

export interface ObservationRow {
  metric: string; entity_key: string; entity_label: string | null; region: string; region_name: string; period: string;
  value: number | null; unit: string; suppression_status: SuppressionStatus; quality_flag: string | null; dataset: string; version: string;
}

export interface Kpi { id: string; label: string; group?: string; prefix?: string | null; note: string | null; route?: string | null; observation: Observation }

export interface ContentListItem {
  slug: string; name: string; category: string | null; summary: string | null; route: string; classification: Classification; last_verified: string | null; review_state?: string; disciplines?: string[];
  [extra: string]: unknown;
}
export interface ContentList { type: string; label: string; count: number; categories: { name: string; count: number }[]; items: ContentListItem[] }

/** How a graph link is known: stated by a source, inferred by an editor, or part of a fictional teaching example. */
export type LinkKind = "sourced" | "inferred" | "synthetic";
export interface RelatedEntity { key: string; label: string; type: string; route: string | null; rel: string; direction: "in" | "out"; confidence: string; prefix?: string; link_kind?: LinkKind }

export interface ContentDetail extends ContentListItem {
  key: string; type: string; type_label: string;
  details: Record<string, string | string[] | unknown>;
  sources: SourceRef[];
  related: RelatedEntity[];
  corrections?: { at: string; summary: string; reason?: string }[];
}

export interface GraphNode { key: string; type: string; label: string; route: string | null; classification: Classification }
export interface GraphEdge { id: number; source: string; target: string; rel: string; confidence: string; verification_status: string; link_kind: LinkKind }
export interface GraphPayload {
  nodes: GraphNode[]; edges: GraphEdge[]; truncated: boolean; highlight: string[];
  meta: { types: Record<string, number>; rels: Record<string, number>; kinds: Record<string, number>; total_nodes: number; total_edges: number; guided_paths: { slug: string; title: string; description: string }[] };
  path: { slug: string; title: string; description: string; keys: string[] } | null;
}

export interface AtlasRow { code: string; abbrev: string; name: string; level?: string; value: number | null; raw_value?: number | null; population?: number | null; suppression_status: SuppressionStatus; quality_flag: string | null; detail: string | null }

export interface SimulationParam { name: string; title: string; unit: string | null; type: "integer" | "number" | "boolean" | "enum"; default: number | boolean | string; minimum: number | null; maximum: number | null; options: string[] | null }
export type ParamValue = number | boolean | string;
export interface SimulationChart {
  id: string; title: string; kind: "line" | "bar" | "stacked" | "gantt"; x_label: string; y_label: string; x: (string | number)[]; note: string;
  series: { name: string; data: (number | null)[]; lower?: number[]; upper?: number[] }[];
}
export interface SimulationMetric { key: string; label: string; value: number | string | null; unit: string | null; note: string | null }
export interface SimulationRun {
  contract: string; model: string; model_version: string; seed: number; params: Record<string, ParamValue>; headline: string; checksum: string; classification: string; notice: string;
  metrics: SimulationMetric[]; charts: SimulationChart[]; explanation: string; checks: { label: string; ok: boolean }[]; assumptions: string[]; network?: { services: number; resources: number; links: number };
}
export interface SimulationComparison {
  model: string; seed: number; matched_draws: boolean; baseline: SimulationRun; intervention: SimulationRun; notice: string; changed: Record<string, [ParamValue, ParamValue]>;
  rows: { key: string; label: string; unit: string | null; baseline: number | string | null; intervention: number | string | null; difference: number | null; note: string | null }[];
}
