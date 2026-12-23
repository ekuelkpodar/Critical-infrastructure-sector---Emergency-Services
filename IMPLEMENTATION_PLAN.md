# Implementation plan and results

Last updated 2026-12-23. Start commit: `1808e0ca137582017849d49f74a82ca4811da492`, which held only a README heading.

## Milestones

| Milestone | Result |
|---|---|
| M0 Baseline, commits, parity matrix, sources | Done. The reference was read, not run |
| M1 One figure to its source, full incident journey, browser test | Done |
| M2 Discipline dashboards, 911, encyclopedia, geography, statistics | Done |
| M3 Ledger, graph, controls, rules, cases, assessment | Done |
| M4 Labs, tabletop, courses, research, assistant, reports, workflow | Done |
| M5 Validation | Done, except containers |

## Measured counts

| Item | Count |
|---|---|
| Pages in the navigation, including private ones | 56 |
| API paths | 62 |
| Encyclopedia profiles | 59: 20 services, 12 roles, 16 equipment and technology categories, 11 facility types |
| Shared capabilities, organizations | 12, 22 |
| Cyber controls | 51 |
| Legal and standards entries | 27 |
| Cases | 18: 14 historical, 4 fictional |
| Courses, with five questions each | 24 |
| Glossary terms | 82 |
| Simulation labs, tabletop exercises | 8, 1 |
| Knowledge graph | 592 records, 3,123 links: 717 sourced, 2,323 inferred, 83 synthetic |
| Registered sources, datasets | 177, 11 |
| Stored observations | 16,527 |
| Records reviewed by a person | **0** |

## Test results

Run on 2026-12-23 with Python 3.13, Node 22 and Chromium.

| Check | Result |
|---|---|
| Python tests on SQLite | 101 passed |
| Same tests on PostgreSQL 16 | 101 passed |
| Vitest | 15 passed |
| Type check, four packages | Passed |
| Ruff | Passed |
| Production build | Passed |
| Playwright, every page at desktop width, light theme, with axe | 69 passed |
| Playwright, 320 px, dark theme, reduced motion, print, with axe | 57 passed |
| Playwright, main tasks | 17 passed |
| Playwright, administration on a throwaway database | 1 passed |

| Validation | Result |
|---|---|
| Clean install from a fresh clone | Passed. Package downloads were already cached on the machine |
| Upgrade of a copy, revision 0001 to 0002 | Passed. All rows were kept. Revision 0003 was tested by a fresh PostgreSQL install and makes no change on SQLite |
| Seeding three times | Passed. Only the audit log grew, by one entry a run |
| Start, main tasks and restart with no network at all | Passed |
| Containers | **Not run.** No Docker daemon was available |
| Hosted CI | **Not run.** The workflow file has only been checked as valid YAML |

Automated accessibility checks find only some problems. No one has tested the app with a screen reader.

## Status of the work

**Implemented and verified.** All pages, both journeys, ledger, eight labs, tabletop, statistics safeguards, state atlas, graph and export, controls, private assessment, courses and progress, collections and briefs, search, assistant without a key, publication workflow, retraction, PostgreSQL, offline use.

**Partly verified.**

- Ingestion ran live once on 2026-12-23 for all 11 datasets. Later refreshes and changed layouts are covered only by tests with fixed input.
- Historical cases: 12 of 14 rest on documents that were read directly. See [METHODOLOGY.md](METHODOLOGY.md#written-content).
- Several FEMA, OSHA, HHS and FCC pages are cited from search results, because the sites refused automated access.
- Themes and layouts were looked at on selected pages, not all of them.

**Awaiting review.** All 406 written records. The app labels each one.

**Blocked.**

| Gap | Cause | Way forward |
|---|---|---|
| State 911 tables | fcc.gov and 911.gov refused automated access | Download the fee report by hand and add a parser for its tables |
| Wages by occupation | bls.gov refused automated access | Register for the BLS API, or download the OEWS files by hand |
| NERIS totals | No public national release found | Add an adapter when USFA publishes one. Do not join it to NFIRS |
| Containers | No Docker daemon | Run `docker compose up --build` on a machine with Docker |
| Assistant with a model | No key | Set `ATLAS_ANTHROPIC_API_KEY` and test the answers |

**Planned, not built.** Integration with the outside Network Dynamics Engine (a JSON export and a NetworkX adapter exist), a shared rate-limit store for several API processes, password reset by email, and later public employment and finance editions.

## Defects found by validation and fixed

- PostgreSQL rejected a release note longer than its column. SQLite had hidden this.
- The request page labelled shares of the request as shares of deliveries.
- Corrected and retracted pages could stay visible for 30 seconds or more, because the web server kept a cache.
- Administration crashed when opened directly, and confirming a review always failed.
- Unknown addresses showed a "not found" page with a success status.
- NEMSIS coverage had missed the count of states and territories.
- Edition manifests lacked the publisher and terms.

## Next steps

1. Have a person review the written records, starting with legal entries and historical cases.
2. Run the containers and hosted CI.
3. Load state 911 tables and occupational wages by hand.
4. Test with a screen reader.
