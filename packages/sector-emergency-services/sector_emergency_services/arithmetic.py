"""Tested arithmetic shared by charts, reports, labs and the assistant.

Every function returns its inputs and caveats beside the number, and refuses (raises ComparisonBlocked) when the
inputs are not comparable. Unknown stays None; nothing here turns a missing value into zero.
"""
from __future__ import annotations

from collections.abc import Iterable, Sequence
from typing import Any


class ComparisonBlocked(ValueError):
    """The requested calculation would combine measures that do not mean the same thing."""


def per_capita(events: float | None, population: float | None, *, per: int = 1000, event_period: str | None = None, population_period: str | None = None,
               event_geography: str | None = None, population_geography: str | None = None) -> dict[str, Any]:
    if event_period and population_period and event_period != population_period:
        raise ComparisonBlocked(f"period mismatch: events are for {event_period}, population is for {population_period}")
    if event_geography and population_geography and event_geography != population_geography:
        raise ComparisonBlocked(f"geography mismatch: events cover {event_geography}, population covers {population_geography}")
    value = None if events is None or not population else events / population * per
    return {"value": value, "per": per, "numerator": events, "denominator": population,
            "caveat": "A rate of reported events. It does not count unique people served."}


def pooled_ratio(parts: Sequence[tuple[float, float]]) -> dict[str, Any]:
    """Combine numerators and denominators. Averaging the percentages would weight small groups too heavily."""
    if any(n < 0 or d < 0 or n > d for n, d in parts):
        raise ValueError("each part needs 0 <= numerator <= denominator")
    num, den = sum(n for n, _ in parts), sum(d for _, d in parts)
    simple = [n / d for n, d in parts if d]
    return {"numerator": num, "denominator": den, "value": num / den if den else None,
            "percent": round(num / den * 100, 2) if den else None,
            "unweighted_mean_percent": round(sum(simple) / len(simple) * 100, 2) if simple else None,
            "caveat": "The pooled ratio is correct. The unweighted mean is shown only to explain the error."}


def average_percentiles(*_: float) -> None:
    raise ComparisonBlocked("Published percentiles cannot be averaged. Combine the underlying records or report each percentile separately.")


def distinct_declarations(rows: Iterable[dict[str, Any]], key: str = "femaDeclarationString", area: str = "designatedArea") -> dict[str, int]:
    """OpenFEMA publishes one row per designated area. The documented declaration key identifies the declaration."""
    rows = list(rows)
    return {"declarations": len({r[key] for r in rows}), "geographic_associations": len({(r[key], r.get(area)) for r in rows}), "rows": len(rows)}


def change_with_coverage(old: float, new: float, old_entities: int | None, new_entities: int | None) -> dict[str, Any]:
    """Change in a reported count, with a warning when the set of reporters also changed."""
    pct = None if not old else (new - old) / old * 100
    warn = old_entities is not None and new_entities is not None and old_entities != new_entities
    unknown = old_entities is None or new_entities is None
    return {
        "reported_change_percent": None if pct is None else round(pct, 2), "comparable": not warn and not unknown, "coverage_warning": warn or unknown,
        "per_reporting_entity": [old / old_entities if old_entities else None, new / new_entities if new_entities else None],
        "message": (f"Reporting entities went from {old_entities:,} to {new_entities:,}. The change in reports mixes demand with coverage, so it is not evidence that "
                    "demand rose. Use a panel of the same reporters." if warn else
                    "The number of reporting entities is not known for both periods, so coverage cannot be ruled out as the cause." if unknown else
                    "The number of reporting entities did not change. Confirm they are the same entities before drawing a conclusion."),
    }


def growth(series: Sequence[tuple[str, float | None, str]]) -> dict[str, Any]:
    """Percent change across (period, value, definition_id) points. Blocked when the definition changes on the way."""
    pts = [p for p in series if p[1] is not None]
    if len(pts) < 2:
        return {"value": None, "blocked": True, "reason": "Fewer than two published values."}
    defs = {d for _, _, d in series}
    if len(defs) > 1:
        return {"value": None, "blocked": True, "reason": f"The series spans different reporting definitions ({', '.join(sorted(defs))}). No crosswalk is documented."}
    first, last = pts[0], pts[-1]
    have = {int(d) for p, _, _ in pts if len(d := p.removeprefix("FY")[:4]) == 4 and d.isdigit()}
    missing = sorted(set(range(min(have), max(have) + 1)) - have) if have else []
    return {"value": None if not first[1] else round((last[1] - first[1]) / first[1] * 100, 1), "blocked": False, "from": first[0], "to": last[0], "reason": None, "missing_years": missing,
            "note": f"{len(missing)} years between the first and last value have no published figure, so the path between them is unknown." if missing else None}


def cost_per_transaction(total_cost: float, completed: int, *, included: Sequence[str], fiscal_period: str, overhead: str) -> dict[str, Any]:
    return {"value": total_cost / completed if completed else None, "total_cost": total_cost, "completed": completed, "included_costs": list(included),
            "fiscal_period": fiscal_period, "overhead_allocation": overhead,
            "caveat": "An average of included costs over completed transactions. It is not a marginal cost, a price or a measure of value."}


def union_bounds(total: int, a: int, b: int, overlap: int | None = None) -> dict[str, Any]:
    """How many of `total` are in at least one of two groups, exactly when the overlap is known and as bounds when not."""
    if not (0 <= a <= total and 0 <= b <= total):
        raise ValueError("group sizes must be between 0 and the total")
    lo, hi = max(a, b), min(total, a + b)
    if overlap is None:
        return {"at_least_one": None, "neither": None, "bounds": [lo, hi], "neither_bounds": [total - hi, total - lo]}
    if not (max(0, a + b - total) <= overlap <= min(a, b)):
        raise ValueError(f"overlap must be between {max(0, a + b - total)} and {min(a, b)}")
    u = a + b - overlap
    return {"at_least_one": u, "neither": total - u, "bounds": [lo, hi], "neither_bounds": [total - hi, total - lo]}
