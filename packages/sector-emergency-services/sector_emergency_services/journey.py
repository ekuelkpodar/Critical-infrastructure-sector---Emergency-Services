"""Follow an incident: replay a fictional event log into counts that a reader can check by hand.

Rules
- The log is append-only. A correction is a new event that names the event it supersedes.
- The same event id with the same content is a duplicate: acknowledged, never counted twice.
- The same event id with different content is a conflict: rejected, the first record stands.
- State is computed from effective order, so late or out-of-order arrival does not change the result.
- An open incident has no closure duration. The value is None (unknown), never zero.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from .contracts import ScenarioEvent

_ORDER = {"report_received": 0, "report_linked": 1, "participation_recorded": 2, "task_created": 3, "task_completed": 4, "incident_closed": 5}


class InvalidEvent(ValueError):
    pass


@dataclass
class Intake:
    accepted: list[ScenarioEvent] = field(default_factory=list)
    log: list[dict[str, Any]] = field(default_factory=list)     # one line per arrival, in arrival order


def intake(arrivals: list[ScenarioEvent]) -> Intake:
    """Apply the identity rules to arrivals in the order they came in."""
    out, seen = Intake(), {}
    for ev in arrivals:
        prior = seen.get(ev.event_id)
        if prior is None:
            seen[ev.event_id] = ev
            out.accepted.append(ev)
            out.log.append({"event_id": ev.event_id, "outcome": "accepted", "reason": None})
        elif prior == ev:
            out.log.append({"event_id": ev.event_id, "outcome": "duplicate", "reason": "Same event ID and same content. Acknowledged; counts do not change."})
        else:
            out.log.append({"event_id": ev.event_id, "outcome": "rejected", "reason": "Same event ID with different content. The first record stands; send a correction instead."})
    return out


def _effective(events: list[ScenarioEvent]) -> list[ScenarioEvent]:
    return sorted(events, key=lambda e: (e.effective_minute, _ORDER[e.event_type], e.recorded_minute, e.event_id))


def fold(events: list[ScenarioEvent]) -> dict[str, Any]:
    """Compute the state of the record from accepted events."""
    superseded = {e.supersedes for e in events if e.supersedes}
    by_id = {e.event_id: e for e in events}
    rejections: list[dict[str, str]] = []
    reports: dict[str, dict[str, Any]] = {}
    incidents: dict[str, dict[str, Any]] = {}
    tasks: dict[str, dict[str, Any]] = {}
    participations: dict[tuple[str, str], dict[str, Any]] = {}

    def reject(e: ScenarioEvent, why: str) -> None:
        rejections.append({"event_id": e.event_id, "reason": why})

    def incident(iid: str) -> dict[str, Any]:
        return incidents.setdefault(iid, {"id": iid, "status": "open", "closed_minute": None, "reports": []})

    for e in _effective(events):
        if e.supersedes:
            target = by_id.get(e.supersedes)
            if target is None or target.event_type != e.event_type or target.subject != e.subject:
                reject(e, "The correction does not match the event it supersedes.")
                continue
        if e.event_id in superseded:
            continue  # kept in the ledger, no longer current
        if e.event_type == "report_received":
            reports[e.subject] = {"id": e.subject, "received_minute": e.effective_minute, "incident": None}
        elif e.event_type == "report_linked":
            if e.subject not in reports:
                reject(e, "The report being linked has not been received.")
                continue
            if reports[e.subject]["incident"] is not None:
                reject(e, "The report already has a current link. Send a correction that supersedes it.")
                continue
            reports[e.subject]["incident"] = e.link_target
            incident(e.link_target)["reports"].append(e.subject)
        elif e.event_type == "participation_recorded":
            if e.link_target not in incidents:
                reject(e, "Participation refers to an incident that does not exist.")
                continue
            participations.setdefault((e.link_target, e.discipline or "unspecified"), {"incident": e.link_target, "discipline": e.discipline, "minute": e.effective_minute})
        elif e.event_type == "task_created":
            if e.link_target not in incidents:
                reject(e, "The task refers to an incident that does not exist.")
            elif incidents[e.link_target]["status"] == "closed":
                reject(e, "A task cannot be created on a closed incident.")
            elif e.subject in tasks:
                reject(e, "The task already exists.")
            else:
                tasks[e.subject] = {"id": e.subject, "incident": e.link_target, "discipline": e.discipline, "created_minute": e.effective_minute, "completed_minute": None, "status": "open"}
        elif e.event_type == "task_completed":
            t = tasks.get(e.subject)
            if t is None:
                reject(e, "The task was never created.")
            elif t["status"] == "completed":
                reject(e, "The task is already complete.")
            else:
                t.update(status="completed", completed_minute=e.effective_minute)
        elif e.event_type == "incident_closed":
            i = incidents.get(e.subject)
            if i is None:
                reject(e, "The incident does not exist.")
            elif i["status"] == "closed":
                reject(e, "The incident is already closed.")
            elif any(t["incident"] == e.subject and t["status"] == "open" for t in tasks.values()):
                reject(e, "An open task remains. Complete or cancel it before administrative closure.")
            else:
                i.update(status="closed", closed_minute=e.effective_minute)

    for i in incidents.values():
        first = min((reports[r]["received_minute"] for r in i["reports"]), default=None)
        i["first_report_minute"] = first
        i["record_span_minutes"] = None if i["closed_minute"] is None or first is None else i["closed_minute"] - first
    for t in tasks.values():
        t["task_minutes"] = None if t["completed_minute"] is None else t["completed_minute"] - t["created_minute"]
    done = [t["task_minutes"] for t in tasks.values() if t["task_minutes"] is not None]
    unlinked = [r["id"] for r in reports.values() if r["incident"] is None]
    counters = {
        "reports": len(reports), "unlinked_reports": len(unlinked), "incidents": len(incidents),
        "closed_incidents": sum(i["status"] == "closed" for i in incidents.values()), "open_incidents": sum(i["status"] == "open" for i in incidents.values()),
        "disciplines": len({p["discipline"] for p in participations.values()}), "participations": len(participations),
        "tasks": len(tasks), "completed_tasks": len(done), "task_minutes": sum(done) if done else None,
        "record_span_minutes": next((i["record_span_minutes"] for i in incidents.values() if i["record_span_minutes"] is not None), None),
    }
    return {"counters": counters, "reports": list(reports.values()), "incidents": list(incidents.values()), "tasks": list(tasks.values()),
            "participations": list(participations.values()), "rejections": rejections, "superseded": sorted(superseded & set(by_id))}


def play(arrivals: list[ScenarioEvent]) -> dict[str, Any]:
    """State after each arrival, for the step-through viewer. The last step is the final state."""
    steps = []
    for n in range(len(arrivals) + 1):
        got = intake(arrivals[:n])
        steps.append({"step": n, "arrival": got.log[-1] if got.log else None, "minute": max((e.recorded_minute for e in arrivals[:n]), default=0), "state": fold(got.accepted)})
    final = intake(arrivals)
    return {"events": [e.model_dump() for e in arrivals], "intake": final.log, "steps": steps, "final": steps[-1]["state"]}


def diff(before: dict[str, Any], after: dict[str, Any]) -> list[dict[str, Any]]:
    a, b = before["counters"], after["counters"]
    return [{"counter": k, "before": a[k], "after": b[k], "changed": a[k] != b[k]} for k in a]


WHY_NOT_RESPONSE_TIME = (
    "The 30 task minutes run from the creation of a work record to its completion. The 45 minutes run from the first report to an administrative closure. "
    "Neither starts and ends at the points a response-time measure uses (for example, assignment and arrival on one shared clock), so neither can be read as one."
)
