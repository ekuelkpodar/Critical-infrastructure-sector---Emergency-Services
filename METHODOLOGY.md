# Methodology

The app has a reader's version of this at `/methodology`.

## Rules for figures

1. Every figure shows its unit, area, period, source and coverage. The Evidence button opens the edition it came from and its stored rows.
2. A missing value is never zero. The reason is kept: withheld by the source, withheld by the Atlas, not available, not applicable or unreliable.
3. Two figures are compared only when their measure, group, unit, period and area allow it. Otherwise the app says why not.
4. Growth is not calculated across a change in definition, or when the set of reporting agencies changed enough to explain the difference.
5. A partial year is never drawn as a full year or used for growth or coverage.
6. Rates use a population for the same area and year. Without one, there is no rate.
7. Percentages from different bases are combined from their counts, never averaged. Published percentiles are not averaged.
8. A count describes reporting. It does not rank readiness, need or quality.

## Terms that are easy to confuse

| Term | Counts | Does not count |
|---|---|---|
| Report or call | One contact asking for help | Incidents. Several reports can describe one |
| Incident | One event in a records system | Agencies or units that took part |
| Participation | One discipline's part in one incident | Incidents. Adding participations counts one incident several times |
| EMS activation | One unit asked to respond, as documented by one agency | Patients |
| Declaration | One legal act | Counties covered, people affected or storms |
| Obligation | A commitment to spend | Money paid out |
| Record span | First report to administrative closure | Response time |

## Worked examples

These are calculated by the code and checked by tests. The app shows them at `/methodology#worked-examples`.

| Example | Result |
|---|---|
| 2,400 events and 120,000 residents | 20 per 1,000 |
| 90 of 100, and 5 of 10 | 95 of 110, or 86.36% |
| Three county rows for one declaration | 1 declaration, 3 areas |
| Reports rise from 100 to 130 while reporters rise from 10 to 15 | Coverage warning, no growth claim |
| $600,000 and 12,000 transactions | $50 each, with cost scope stated |

## NFIRS and NERIS

These are two reporting systems with different fields and participation. USFA ended NFIRS in 2026. The Atlas holds no fire figure for calendar year 2026, marks the break on charts and does not calculate change across it. No NERIS value is loaded, because no public national release was found.

## How sources were checked

| Level | Meaning | Which |
|---|---|---|
| Live-verified adapter | The adapter fetched the public source on 2026-12-23 and produced the committed edition | All 11 datasets |
| Parser test | Fixed input with a known answer, no network | Runs in the normal test suite |
| Read for citation | The document itself was opened | Most sources for historical cases |
| Search only | The page refused automated access. Its title and address came from search results | Several FEMA, OSHA, HHS and FCC pages |

"Matches source file" on a card means that the stored value equals the value in the fetched file. It does not mean a person has reviewed it.

Three limits are worth knowing:

- NEMSIS reporting agencies are printed as 13,909 (2023), 21,043 (2024) and 14,756 (2025). The 2024 figure is in the source. Because the reporting set moved so much, the Atlas does not calculate growth in activations.
- USFA does not state the price basis of its dollar-loss series on the page used.
- Small QCEW cells withheld by the publisher stay withheld. When one hidden cell in a group could be found by subtraction, the Atlas hides another.

## Written content

Text was drafted for this project from public sources and general knowledge, with a source list on each record. **No person has reviewed it.** "Last verified" dates record when a source was checked by software or while drafting.

Sourcing is thin in places and needs an editor's attention first: the EMS licensure compact, victim-assistance funding, COPS programs, planning guide CPG 101, exercise doctrine (HSEEP), criminal justice information rules, OSHA state plans and 988.

Some rules were changing at the time of writing: web accessibility dates under the ADA, OSHA's proposed emergency response standard, grant rules in 2 CFR 200, and possible FEMA reform. Check the current authority.

Of the 14 historical cases, 12 rest on documents that were read directly. For the 2018 Atlanta case the public record is partial. For the Boston Marathon case only search results were available, so its lessons are marked as reported. Whether recommendations were later carried out is mostly unverified.

## Knowledge graph

The graph is rebuilt from records on every seed. An edge is **sourced** when a cited document states it, **inferred** when an editor linked two records, and **synthetic** when either end is fictional. No edge claims a cause, and none has a numeric weight. Most edges (2,323 of 3,123) are inferred.

## Simulations

Every lab is a teaching model with fictional inputs. The default inputs reproduce hand-checked answers. Random variation is seeded, comparisons use matched draws, and results return a checksum. No lab predicts a response time or suggests staffing.

## Self-assessment

Practices are rated 0 to 5. Zero means that someone checked and the practice is absent. Unknown, unanswered and not applicable are separate. Domain means use only rated practices with equal weight, and coverage is shown beside each mean. A domain with no ratings has no score. Scores 2, 4, unknown and not applicable give a mean of 3 with coverage of 2 of 3.

## Assistant

It searches published records with TF-IDF and returns cited passages. Sums come from the same tested functions as the pages. With a key, a model may write an answer from those passages only. Text that looks like a live emergency gets the 911 notice before any search.

## Research library

OpenAlex metadata for 135 works, without duplicate DOIs. Peer-review status is not verified and is labelled that way. Government reports and standards are on separate shelves.
