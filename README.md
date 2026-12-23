# Emergency Services Intelligence Atlas

**How emergency services work together before, during and after community disruptions.** Applied Insight, Sector 07.

A web application for learning about the U.S. Emergency Services Sector: its five disciplines, how one event becomes many records, what published figures do and do not say, and how organizations protect their work.

> **For learning, not for emergencies.** This site cannot receive calls for help, contact responders or give medical advice. In an emergency in the United States, call 911. Applied Insight is an independent educational publisher.

![Home page with the question "What happens after someone calls for help?"](docs/screenshots/home.png)

See the [screenshot tour](docs/SCREENSHOTS.md).

## Status

This is a working local application. **No person has reviewed its text.** Every written record says "Awaiting editorial review", and the app serves these records as a local preview. Set `ATLAS_LOCAL_PREVIEW=false` to serve only records that a reviewer has approved. [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) lists what is verified, partly verified, blocked and planned.

## Start

You need [uv](https://docs.astral.sh/uv/), Node 22 and pnpm.

```bash
pnpm run setup    # install, create the database, load the committed data
pnpm dev:api      # terminal 1: API on http://127.0.0.1:8000 (reference at /api/docs)
pnpm dev:web      # terminal 2: http://localhost:3000
```

Open <http://localhost:3000>. It leads to `/sectors/emergency-services`. (`pnpm setup` without `run` is a different, built-in pnpm command.)

You need no account, key or configuration. The database is a SQLite file, and all data comes from files in this repository. After installation the app works without a network.

For a production build, run `pnpm build`, then `uv run atlas serve` and `pnpm start:web`.

**PostgreSQL**

```bash
export ATLAS_DATABASE_URL=postgresql://localhost/atlas
uv run atlas migrate && uv run atlas seed
```

**Containers:** `docker compose up --build`. This has not been run. See the implementation plan.

**Administrator account:** set `ATLAS_BOOTSTRAP_ADMIN_EMAIL` before you register with that address, or run `uv run atlas set-role <email> administrator`.

**Written assistant answers (optional).** Without a key, the assistant returns cited passages from the Atlas. To have a model write answers from those passages, set `ATLAS_ANTHROPIC_API_KEY`. `ATLAS_ASSISTANT_MODEL` chooses the model. The default model needs an account with 30-day data retention.

All settings are in [.env.example](.env.example).

## What is in it

| Group | Contents |
|---|---|
| Explore | National overview, ecosystem and crosswalk, state atlas, comparison, knowledge graph, 15 cross-sector relationships |
| Disciplines | Law enforcement, fire and rescue, emergency medical services, emergency management, public works |
| Services | 911, communications, 12 shared capabilities, 20 services, 12 roles, 22 organizations, equipment, facility types, technology, logistics |
| Intelligence | Statistics explorer, incident reporting, funding, spending, workforce, volunteering, preparedness, recovery, methodology |
| Protection | 51 cyber controls, privacy, responder and facility safety, continuity, 18 cases, 27 legal and standards entries, private self-assessment |
| Practice | Follow an incident, follow a request, eight simulation labs, scenario comparison, tabletop exercise |
| Learn | 24 courses, 82 glossary terms, research library, cited assistant, printable briefs and collections |
| Evidence | Datasets, sources, definitions, revisions, coverage, downloads |

## Test

```bash
pnpm test:api                  # Python: rules, data, API, privacy
pnpm test:web                  # Vitest
pnpm typecheck
uv run ruff check .
pnpm exec playwright install chromium   # once
pnpm test:e2e                  # every page, main tasks, 320 px, accessibility checks
```

To run the Python tests on PostgreSQL, set `ATLAS_TEST_DATABASE_URL` to an empty database. Results from the last run are in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md#test-results).

## Layout

```
apps/api                             FastAPI application, `atlas` command, seed loader
apps/web                             Next.js application
packages/sector-core                 settings, database models, publication workflow, disclosure rules
packages/sector-emergency-services   event journey, supply ledger, arithmetic, sector configuration
packages/ui, types, visualizations   shared components, API types, charts, map and graph
services/                            ingestion, analytics, knowledge graph, simulation, research and assistant
data/seeds/emergency-services        written content, source registry, dated data editions and manifests
data/synthetic                       fictional scenarios, kept apart from real data
database/migrations                  Alembic migrations
```

## Documents

[Architecture](ARCHITECTURE.md) · [Reference parity](REFERENCE_PARITY.md) · [Implementation plan and results](IMPLEMENTATION_PLAN.md) · [Data sources](DATA_SOURCES.md) · [Data dictionary](DATA_DICTIONARY.md) · [Methodology](METHODOLOGY.md) · [Disclosure policy](DISCLOSURE_POLICY.md) · [Security](SECURITY.md) · [Migrations](docs/MIGRATIONS.md) · [Design system](docs/DESIGN_SYSTEM.md)

## Reuse

This repository and its reference, the [Chemical Intelligence Atlas](https://github.com/ekuelkpodar/Critical-infrastructure-sector---Chemical), have the same owner. Neither has a license file. Public data keeps its publisher's terms, listed in [DATA_SOURCES.md](DATA_SOURCES.md). State boundaries come from the U.S. Census Bureau through the `us-atlas` package.
