# Disclosure policy

The Atlas explains emergency services in general terms. It should never help someone locate, watch, overload or disrupt a real service, or learn about a person.

## Published

- National, regional, state and territory totals that a public body has already released.
- Generic services, roles, equipment and facility types.
- Published guidance, laws and after-action findings, summarized with their source.
- Fictional scenarios, always labelled.

## Never held or published

- Station, center or unit locations, coordinates, coverage gaps or service boundaries.
- Frequencies, network or system configurations, live incident feeds or real-time movements.
- Response performance, readiness or vulnerability scores for a named agency.
- Patient, caller, victim, suspect or employee records.
- Building interiors, field tactics, medical or triage instructions, or dispatch advice.
- Exploit steps, scanning tools, or ways to maximize disruption.

## How the software enforces it

- The database rejects areas smaller than a state or territory.
- Loaders reject unknown entity types and fields. Synthetic scenario contracts have no field for personal details.
- Cells the Atlas computes from fewer than three reporting units are withheld (`ATLAS_MIN_CELL_SIZE`). If one hidden cell could be found by subtraction, a second is hidden too.
- Withheld, unavailable, unreliable, not applicable and zero are separate states in the API, charts and CSV files.
- The network lab generates its own unnamed graph. It accepts no import and does not name critical points.
- The assistant uses published records only. It refuses requests for dispatch, medical decisions, private assessments and rankings of real agencies.
- Tests check these rules, including a scan of all content for coordinates and contact details.

## Reviewing additions

Ask three questions. Is it already public, from the original publisher? Is it an aggregate or a generic description? Would it still be acceptable if combined with everything else here? If any answer is no, do not add it.

Historical cases describe what an official review found at the time. They leave out personal details and do not suggest that a weakness still exists.

## Private assessments

The self-assessment asks about practice, never about names, exact staffing or inventories. Only the owner can open a result. Results never enter search, the graph, the assistant, analytics or links.

## Corrections

Report a concern to the repository owner. A reviewer can archive a record or an edition, and it leaves every public surface at once.
