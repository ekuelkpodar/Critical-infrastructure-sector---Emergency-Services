# Reference parity

| | Repository | Commit |
|---|---|---|
| Reference, read-only | `Critical-infrastructure-sector---Chemical` | `0e6da46af1c7aa02f3da303b85891f81779b7b4b` |
| Target at the start | `Critical-infrastructure-sector---Emergency-Services` | `1808e0ca137582017849d49f74a82ca4811da492` (a README heading only) |

**How the reference was studied.** By reading its source, documents, tests and committed screenshots. It was not run, so nothing here claims to have compared the two in operation. It was kept in a separate checkout and not changed.

**What was reused.** Both repositories have the same owner, who asked for this adaptation. General code was adapted: page shell, component library, publication workflow, account code and chart wrappers. Chemical content, data, databases, screenshots and Git history were left out. A test searches the database for Chemical content.

**Status.** *Verified* means that an automated test opens or uses the page here. `R` = `tests/e2e/routes.spec.ts`, `F` = `flows.spec.ts`, `M` = `mobile.spec.ts`, `A` = `tests/api`.

## Routes

Source paths are under `apps/web/src/app/`. Target paths are under `apps/web/src/app/sectors/emergency-services/`. "Library" means the shared handlers `[section]` and `[section]/[slug]`.

| Reference route | User task | Target route and path | Adaptation | Status | Evidence |
|---|---|---|---|---|---|
| `/` | Start, and choose a first step | `/` (page.tsx) | Opens with a question and three actions. Six dated figures, map, five disciplines | Verified | R F M |
| `/overview` | See national figures | `/overview` (overview) | Activity, workforce and funding series kept separate | Verified | R M |
| `/ecosystem` | See how the sector fits together | `/ecosystem` (ecosystem) | Five disciplines, shared capabilities and a crosswalk of concepts | Verified | R M |
| `/ecosystem/[slug]` | Open one part of the ecosystem | `/capabilities/[slug] and discipline pages` (library) | Disciplines have full dashboards | Verified | R A |
| `/industries` | Browse industry codes | `/ecosystem#crosswalk` (ecosystem) | Discipline, service, organization, occupation and activity crosswalk instead of NAICS | Verified | R |
| `/industries/[code]` | Read one code | `/ecosystem?concept=` (ecosystem) | Shows why one occupation works in several industries | Verified | R |
| `/chemicals` | Browse the encyclopedia | `/services`, `/workforce`, `/equipment`, `/technology`, `/archetypes` (library) | 59 profiles of services, roles, equipment and places | Verified | R M A |
| `/chemicals/[slug]` | Read one profile | `/services/[slug] and others` (library) | Five-layer record viewer replaces the 3D molecule | Verified | R A |
| `/browse/[group]` | Browse by group | Filters in each library (library) | Filters are kept in the address | Verified | R |
| `/segments/[slug]` | Read one segment | `/law-enforcement`, `/fire-rescue`, `/emergency-medical-services`, `/emergency-management`, `/public-works` (library) | Five full discipline dashboards | Verified | R M A |
| `/fertilizer` | Study one segment in depth | `/911` (911) | The shared 911 capability in depth | Verified | R M |
| `/facilities` | Browse generic facility types | `/archetypes` (library) | Function only, no layouts | Verified | R M |
| `/facilities/[slug]` | Read one facility type | `/archetypes/[slug]` (library) | As above | Verified | A |
| `/organizations` | Browse organizations | `/organizations` (library) | 22 bodies, with their role | Verified | R M |
| `/organizations/[slug]` | Read one organization | `/organizations/[slug]` (library) | Same structure, new content | Verified | A |
| `/supply-chain` | Follow materials | `/logistics`, `/follow-a-request` (library, follow-a-request) | One fictional request from start to issue | Verified | R F M A |
| `/raw-materials` | Browse inputs | `/equipment` (library) | Equipment categories and stewardship | Verified | R M |
| `/raw-materials/[slug]` | Read one input | `/equipment/[slug]` (library) | Same structure, new content | Verified | R A |
| `/statistics` | Explore figures | `/statistics` (statistics) | Reasons for missing values, series breaks and blocked growth | Verified | R M A |
| `/trade` | See trade flows | `/funding` (library) | Federal grant obligations. The sector has no trade figures | Verified | R M |
| `/economy` | See economic figures | `/public-spending`, `/workforce-trends` (public-spending, workforce-trends) | Spending and jobs by function, with scope notes | Verified | R M |
| `/environment` | See releases | `/incident-reporting` (library) | No equivalent. NFIRS and NERIS reporting takes this place | Verified | R M |
| `/atlas` | Compare states | `/atlas` (atlas) | Counts, rates and shares by state and territory. Table works without the map | Verified | R F M A |
| `/graph` | Trace relationships | `/graph` (graph) | Three kinds of link, guided paths, tables, export | Verified | R F M A |
| `/cross-sector` | See dependencies | `/cross-sector` (cross-sector) | 15 sectors, both directions, strength in words | Verified | R M A |
| `/technology` | Browse IT and OT | `/technology`, `/communications` (library, communications) | Dispatch, records and alerting at concept level | Verified | R M |
| `/technology/[slug]` | Read one technology | `/technology/[slug]` (library) | Same structure, new content | Verified | A |
| `/emerging-tech` | Browse new technology | `/technology` (library) | Merged into the technology library | Verified | R |
| `/emerging-tech/[slug]` | Read one | `/technology/[slug]` (library) | Same structure, new content | Verified | A |
| `/cyber` | Learn threat categories | `/privacy`, `/cyber-defense` (library) | Defensive practice and privacy, with no threat catalog | Verified | R M |
| `/cyber/[slug]` | Read one category | `/privacy/[slug]` (library) | Same structure, new content | Verified | A |
| `/cyber-defense` | Browse controls | `/cyber-defense` (library) | 51 controls across six functions | Verified | R M A |
| `/cyber-defense/[slug]` | Read one control | `/cyber-defense/[slug]` (library) | Owner, checklist, evidence, metric, review interval | Verified | A |
| `/physical-security` | Learn site protection | `/facility-safety` (library) | Governance level only | Verified | R M |
| `/physical-security/[slug]` | Read one topic | `/facility-safety/[slug]` (library) | Same structure, new content | Verified | A |
| `/process-safety` | Learn barrier thinking | `/responder-safety`, `/continuity` (library) | Bow-tie about incomplete records | Verified | R M |
| `/process-safety/[slug]` | Read one topic | `/responder-safety/[slug]` (library) | Same structure, new content | Verified | A |
| `/incidents` | Browse cases | `/cases` (library) | 14 historical and 4 fictional cases, labelled | Verified | R M A |
| `/incidents/[slug]` | Read one case | `/cases/[slug]` (library) | Chronology, findings, recommendations and follow-up kept apart | Verified | R A |
| `/regulations` | Browse rules | `/regulations` (library) | Law, regulation, guidance, grant terms, codes and policy kept apart | Verified | R M A |
| `/regulations/[slug]` | Read one rule | `/regulations/[slug]` (library) | Authority, version and uncertainty | Verified | R A |
| `/emergency` | Learn preparedness | `/preparedness`, `/recovery` (library) | Same structure, new content | Verified | R M |
| `/emergency/[slug]` | Read one topic | `/preparedness/[slug]` (library) | Same structure, new content | Verified | A |
| `/resilience` | Learn resilience | `/continuity` (library) | Same structure, new content | Verified | R M |
| `/resilience/[slug]` | Read one topic | `/continuity/[slug]` (library) | Same structure, new content | Verified | A |
| `/assessment` | Rate one's own practice | `/assessment` (assessment) | 13 domains, separate unknown state, fictional demos, 30/90/365-day plan | Verified | R F M A |
| `/simulation` | Run a model | `/simulation`, `/scenario-comparison` (simulation, scenario-comparison) | Eight labs with fixed answers, seeds and checksums | Verified | R F M A |
| `/research` | Find publications | `/research` (research) | Research, government and standards shelves | Verified | R M A |
| `/academy` | Choose a course | `/academy` (academy) | 24 courses, six tracks, five learning paths | Verified | R F M A |
| `/academy/[slug]` | Take a course | `/academy/[slug]` (academy/[slug]) | Five questions with explanations. No certificate | Verified | R F A |
| `/reports` | Make a brief | `/reports` (reports) | Works without an account. Prints question, source and caveat | Verified | R F M |
| `/collections/[token]` | Open a shared list | `/collections/[token]` (collections/[token]) | Public pages only | Verified | F A |
| `/data` | See datasets | `/data`, `/sources`, `/definitions`, `/revisions`, `/coverage`, `/downloads` (one folder each) | Split into six evidence pages | Verified | R M A |
| `/search` | Search | `/search` (search) | Same structure, new content | Verified | R A |
| `/account` | Sign in or out | `/account` (account) | Adds account deletion | Verified | R F M A |
| `/admin` | Review and publish | `/admin` (admin) | Adds correction, retraction and edition rollback | Verified | R F M A |

Added here, with no reference route: `/follow-an-incident`, `/tabletop`, `/comparison`, `/scenario-comparison`, `/volunteering`, `/glossary`, `/assistant` as a page, and `/methodology`.

## Workflows

| Workflow | Reference | Here | Status | Evidence |
|---|---|---|---|---|
| Figure to source | Expanding card | Evidence drawer with edition, checksum, stored rows and CSV | Verified | F |
| Compare two profiles | Not present | Side by side, with shared and different fields | Verified for loading and accessibility | R |
| Block an unsafe comparison | Not present | Reason shown in place of a result | Verified | F A |
| Replay with corrections | Not present | Append-only events, five branches | Verified | F A |
| Publish, correct, retract | Workflow with roles | Same, tested after caches are warm | Verified in the API. The admin screens are checked only for loading and access | A F |
| Private assessment | Owner-only | Two accounts, anonymous access, account switch and ended session | Verified | F A |
| Ingest and stage an edition | Command line | Adds dry run, difference report and layout-change stop | Verified. Live runs were on 2026-12-23 | A |
| Assistant without a key | Cited passages | Same, with emergency check and tested sums | Verified | F A |
| Assistant with a model | Optional | Optional | **Not run.** No key was available | None |
| Themes, phone, print, reduced motion | Tested | Tested | Verified by automation, with visual review of selected pages | R M |

## Genuine gaps

- The reference was not run, so its visual match was judged from its screenshots and styles.
- No model of a molecule or a trade map has an equivalent, by design.
- The reference has a published project page. Here the static showcase is [docs/SCREENSHOTS.md](docs/SCREENSHOTS.md), and nothing has been published.
