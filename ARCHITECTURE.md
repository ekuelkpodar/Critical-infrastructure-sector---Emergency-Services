# Architecture

## Shape

```
Browser ── Next.js (apps/web, port 3000) ── /api proxied ── FastAPI (apps/api, port 8000) ── SQLite or PostgreSQL
                                                              │
      analytics · knowledge-graph · simulation · research · ingestion (Python packages in services/)
```

Pages render on the server from the API. The browser calls the same API through the web origin, so session cookies stay on one site and no key reaches the browser.

## Routes

`/sectors/emergency-services` is the one public address. `/`, `/sectors/07`, older sector names and short paths such as `/atlas` redirect to it through `apps/web/src/lib/routes.ts`. An unknown sector or page returns 404. Aliases are redirects, never copies of records.

`apps/web/src/lib/nav.ts` is the registry for navigation, breadcrumbs, search and route tests. Library sections share one handler (`[section]` and `[section]/[slug]`), and purpose-built pages have their own files. Links in components are relative to the sector, and `components/Link.tsx` adds the base.

There is no `loading.tsx` or root Suspense boundary, on purpose. Either would start the response before the record is found, and an unknown address would then answer 200.

The API serves one configured sector (`ATLAS_SECTOR`). No request can change it.

## Data model

- **Content tables**, one per type (services, roles, controls, cases, courses and so on), share a publication mixin: status, classification, review state and sources.
- **`statistical_observations`** holds every figure: metric, entity, area, period, value, unit, reason if missing, coverage and dataset edition. Constraints require a reason for every missing value and allow no area below a state or territory.
- **`datasets`, `dataset_versions`, `sources`** record provenance. An edition is never overwritten. A new one is added, reviewed and published.
- **Graph tables** hold typed nodes and directed edges with evidence, basis (sourced, inferred or synthetic), scope and review state.
- **Private tables** (assessments, learning progress, sessions) have an owner. Search, graph, assistant and exports do not read them.

## Publication

`draft → validated → reviewed → approved → published → archived`. No step can be skipped, and each move needs a role. Classification is separate from status. Public queries require both a public classification and a published status. This rule is in one function that list, detail, search, graph, export and assistant queries use before any caching or paging.

Seeded text is published with `review_state: pending_editorial_review`. The local preview shows it with a label. With `ATLAS_LOCAL_PREVIEW=false` it disappears from every public surface.

## Shared calculations

`packages/sector-emergency-services` holds the arithmetic, the incident event reducer and the supply ledger. Pages, labs, exports and the assistant call the same functions, so a tested number is the number shown.

- **Incident journey.** An append-only event list. The reducer rejects a repeated ID with different content, ignores an exact replay, orders by effective time, and handles a correction as a new event that points to the old one.
- **Ledger.** Each entry has a type, quantity and unit. Different units are never added. At every step, accepted on hand + issued + awaiting review = delivered, less returns.
- **Labs.** Each run returns its model version, inputs, seed and result checksum. Comparisons use the same random draws for both sides.

Contracts are versioned in `contracts.py`. They have no field for a name, address, place or phone number.

## Ingestion

`atlas ingest <adapter>` fetches with conditional requests, checks the layout, normalizes, removes duplicates, applies disclosure rules, writes a snapshot with a manifest, compares it with the last edition and queues it for review. If a source changes its layout, the run stops and the last approved edition stays public.

## Graph export

`/api/v1/graph/export` returns versioned JSON with stable IDs, aliases and evidence. A test loads the export back and compares it. `atlas_kg` includes an adapter from synthetic graphs to NetworkX. Integration with an outside engine is planned and not built.

## Choices that differ from the reference

| Choice | Reason |
|---|---|
| Sector rules in their own package | The reference mixes sector rules with shared code |
| Library pages from one registry-driven handler | Fewer duplicate route files |
| An SVG layer viewer instead of 3Dmol | The subject is a record, not a molecule |
| Separate rate limits for page rendering | Server rendering would otherwise use up one visitor's limit |
| TypeScript 5.9 in `packages/types` only | The OpenAPI generator does not support TypeScript 7 |
