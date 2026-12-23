"""Scoring for the educational self-assessment. Pure functions: nothing here stores or logs responses.

Answer states
- scored (0-5): 0 is a *confirmed absence*, so it counts in the average.
- unknown: applicable, but nobody has checked. Left out of the average, counted against coverage.
- not_applicable: left out of both the average and coverage.
- unanswered: no response. Treated like unknown for coverage and reported separately.
"""
from __future__ import annotations

from datetime import date, timedelta
from typing import Any

LEVELS = ["Confirmed absence", "Initial", "Developing", "Defined", "Managed", "Continuously improving"]
STATES = ("scored", "unknown", "not_applicable")
TARGET = 3  # "Defined" is an illustrative baseline, not a requirement


def _state(r: dict[str, Any] | None) -> tuple[str, int | None]:
    if not r:
        return "unanswered", None
    state = r.get("answer_state") or ("scored" if r.get("level") is not None else "unanswered")
    if state == "scored":
        if r.get("level") is None:
            return "unanswered", None
        return "scored", max(0, min(5, int(r["level"])))
    return state, None


def score(template: dict[str, Any], responses: dict[str, dict[str, Any]], today: date | None = None) -> dict[str, Any]:
    today = today or date.today()
    domains, actions = [], []
    totals = dict.fromkeys(("scored", "unknown", "not_applicable", "unanswered", "practices", "evidence_confirmed"), 0)
    for d in template["domains"]:
        levels, counts = [], dict.fromkeys(("scored", "unknown", "not_applicable", "unanswered"), 0)
        for p in d["practices"]:
            r = responses.get(p["key"])
            state, lvl = _state(r)
            counts[state] += 1
            totals[state] += 1
            totals["practices"] += 1
            base = {"domain": d["name"], "domain_key": d["key"], "practice_key": p["key"], "practice": p["text"], "level": lvl, "answer_state": state,
                    "level_name": LEVELS[lvl] if lvl is not None else None, "evidence": p.get("evidence"), "responsible_role": p.get("responsible_role"),
                    "success_measure": p.get("success_measure"), "read_more": d.get("read_more")}
            if state == "scored":
                levels.append(lvl)
                checked = bool((r or {}).get("evidence_checked"))
                totals["evidence_confirmed"] += checked
                if lvl <= 1:
                    actions.append(base | {"horizon": 30, "reason": "Absent or informal practice.", "gap": TARGET - lvl})
                elif lvl < TARGET:
                    actions.append(base | {"horizon": 90, "reason": "Partial practice to complete and approve.", "gap": TARGET - lvl})
                elif not checked:
                    actions.append(base | {"horizon": 365, "reason": "Rated Defined or higher, but the evidence has not been checked.", "gap": 0})
            elif state == "unknown":
                actions.append(base | {"horizon": 30, "reason": "Unknown. Find out before choosing a score.", "gap": 0})
        applicable = len(d["practices"]) - counts["not_applicable"]
        mean = round(sum(levels) / len(levels), 2) if levels else None
        domains.append({"key": d["key"], "name": d["name"], "mean": mean, "status": "scored" if levels else "not_applicable" if applicable == 0 else "unscored",
                        "scored": len(levels), "applicable": applicable, "practices": len(d["practices"]), "coverage": round(len(levels) / applicable, 4) if applicable else None,
                        "counts": counts, "read_more": d.get("read_more")})
    for a in actions:
        a["review_date"] = (today + timedelta(days=a["horizon"])).isoformat()
    actions.sort(key=lambda a: (a["horizon"], -a["gap"], a["domain"]))
    means = [d["mean"] for d in domains if d["mean"] is not None]
    applicable = totals["practices"] - totals["not_applicable"]
    return {
        "domains": domains, "overall": round(sum(means) / len(means), 2) if means else None, "domains_scored": len(means),
        "completion": totals | {"applicable": applicable, "coverage": round(totals["scored"] / applicable, 4) if applicable else None},
        "plan": {str(h): [a for a in actions if a["horizon"] == h] for h in (30, 90, 365)},
        "target_level": TARGET, "levels": LEVELS, "disclaimer": template.get("disclaimer"),
        "aggregation": template.get("aggregation") or "Each domain mean averages its scored answers with equal weight. The overall figure averages the scored domains with equal weight.",
    }
