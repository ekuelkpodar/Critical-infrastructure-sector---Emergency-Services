"""Eight synthetic teaching labs.

Every lab is a pure function of (validated parameters, seed). Results carry the model version, units, inputs, seed and a
checksum so a reader can reproduce them. Baseline and intervention runs use the same random draws (common random numbers).
Nothing here reads real schedules, networks, staffing or locations, and no lab produces a recommendation for a real service.
"""
from __future__ import annotations

import hashlib
import json
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Literal

import networkx as nx
import numpy as np
from pydantic import BaseModel, ConfigDict, Field, model_validator

from sector_emergency_services import ledger
from sector_emergency_services.arithmetic import union_bounds
from sector_emergency_services.contracts import SIMULATION_CONTRACT, LedgerEntry
from sector_emergency_services.scenarios import incident_journey

NOTICE = "Fictional output from a teaching model. It does not describe or predict any real service, place or event."
MAX_TRIALS = 500


class Params(BaseModel):
    model_config = ConfigDict(extra="forbid")


def F(default: Any, title: str, unit: str = "", **kw: Any) -> Any:  # noqa: N802
    return Field(default, title=title, json_schema_extra={"unit": unit}, **kw)


def metric(key: str, label: str, value: float | int | None, unit: str, note: str | None = None) -> dict[str, Any]:
    return {"key": key, "label": label, "value": None if value is None else round(float(value), 4) if isinstance(value, float) else value, "unit": unit, "note": note}


def chart(id_: str, title: str, kind: str, x_label: str, y_label: str, x: list, series: list[dict[str, Any]], note: str = "") -> dict[str, Any]:
    return {"id": id_, "title": title, "kind": kind, "x_label": x_label, "y_label": y_label, "x": x, "series": series, "note": note}


# ------------------------------------------------------------------------------------------- 1 reports vs incidents
class ReportsParams(Params):
    branch: Literal["baseline", "replay-r2", "correct-r3", "out-of-order", "conflicting-id", "invalid-transition"] = F("baseline", "Version of the event log")


def reports_vs_incidents(p: ReportsParams, seed: int) -> dict[str, Any]:
    j = incident_journey(p.branch)
    c = j["final"]["counters"]
    steps = [s for s in j["steps"]]
    return {
        "metrics": [metric("reports", "Reports", c["reports"], "reports"), metric("incidents", "Incidents", c["incidents"], "incidents"),
                    metric("open_incidents", "Open incidents", c["open_incidents"], "incidents"), metric("participations", "Discipline participations", c["participations"], "participations"),
                    metric("task_minutes", "Task duration", c["task_minutes"], "minutes", "From task creation to completion."),
                    metric("record_span_minutes", "Record span of the closed incident", c["record_span_minutes"], "minutes", "From first report to administrative closure.")],
        "charts": [chart("counts", "Counts after each arrival", "line", "Arrival", "Count", [s["step"] for s in steps],
                         [{"name": "Reports", "data": [s["state"]["counters"]["reports"] for s in steps]}, {"name": "Incidents", "data": [s["state"]["counters"]["incidents"] for s in steps]},
                          {"name": "Participations", "data": [s["state"]["counters"]["participations"] for s in steps]}])],
        "explanation": j["branch_explanation"] + " " + j["why_not_response_time"],
        "checks": [{"label": "Every report counted once", "ok": c["reports"] == 3}, {"label": "Incidents never exceed reports", "ok": c["incidents"] <= c["reports"]}],
        "assumptions": ["Links between reports and incidents are made by a fictional reviewer.", "State is computed from effective time, not arrival order."],
    }


# ------------------------------------------------------------------------------------------- 2 mutual-aid ledger
class LedgerParams(Params):
    requested: int = F(100, "Requested", "kits", ge=1, le=10_000)
    delivered_a: int = F(55, "Delivered by partner A", "kits", ge=0, le=10_000)
    delivered_b: int = F(35, "Delivered by partner B", "kits", ge=0, le=10_000)
    held: int = F(3, "Held for review", "kits", ge=0, le=10_000)
    issued: int = F(70, "Issued", "kits", ge=0, le=10_000)
    release_held: bool = F(False, "Release held kits into inventory")
    duplicate_notice: bool = F(False, "Send partner A's delivery notice twice")

    @model_validator(mode="after")
    def _fits(self) -> LedgerParams:
        total = self.delivered_a + self.delivered_b
        if total > self.requested:
            raise ValueError("deliveries cannot exceed the request in this lab")
        if self.held > total:
            raise ValueError("more kits are held than were delivered")
        if self.issued > total - self.held + (self.held if self.release_held else 0):
            raise ValueError("more kits are issued than are accepted")
        return self


def mutual_aid_ledger(p: LedgerParams, seed: int) -> dict[str, Any]:
    rows: list[tuple[str, int]] = [("request", p.requested)]
    a = min(max(p.delivered_a, round(p.requested * 0.6)), p.requested - p.delivered_b)
    b = p.requested - a
    rows += [("commitment", a), ("commitment", b), ("shipment", p.delivered_a), ("shipment", p.delivered_b), ("delivery", p.delivered_a), ("delivery", p.delivered_b),
             ("acceptance", p.delivered_a + p.delivered_b - p.held), ("review_hold", p.held)]
    if p.release_held:
        rows.append(("review_release", p.held))
    rows.append(("issue", p.issued))
    entries = [LedgerEntry(entry_id=f"S-{i:02d}", entry_type=t, day=i, quantity=q, unit="kits") for i, (t, q) in enumerate(rows, 1) if q > 0]
    if p.duplicate_notice:
        dup = next((e for e in entries if e.entry_type == "delivery"), None)
        if dup:
            entries.append(dup)
    r = ledger.play(entries, "kits")
    s = r["final"]
    stages = [("Requested", s["requested"]), ("Committed", s["committed"]), ("Delivered", s["delivered"]), ("Accepted", s["accepted"]), ("Issued", s["issued"]), ("On hand", s["on_hand"]), ("Pending review", s["pending_review"])]
    return {
        "metrics": [metric("delivered", "Delivered", s["delivered"], "kits"), metric("undelivered", "Undelivered", s["undelivered"], "kits"), metric("accepted", "Accepted", s["accepted"], "kits"),
                    metric("pending_review", "Awaiting review", s["pending_review"], "kits"), metric("issued", "Issued", s["issued"], "kits"), metric("on_hand", "Accepted on hand", s["on_hand"], "kits"),
                    metric("delivery_fulfillment_percent", "Delivery fulfillment", s["delivery_fulfillment_percent"], "percent of requested"),
                    metric("acceptance_percent", "Acceptance relative to demand", s["acceptance_percent"], "percent of requested"),
                    metric("issuance_percent", "Issuance relative to demand", s["issuance_percent"], "percent of requested")],
        "charts": [chart("stages", "Quantity at each stage", "bar", "Stage", "Kits", [n for n, _ in stages], [{"name": "Kits", "data": [v for _, v in stages]}],
                         "Stages describe the same flow. Do not add them together.")],
        "explanation": "On hand plus issued plus pending review equals delivered. A second copy of a delivery notice is acknowledged and changes nothing.",
        "checks": [{"label": "On hand + issued + pending review = delivered", "ok": s["on_hand"] + s["issued"] + s["pending_review"] == s["delivered"]},
                   {"label": "No entry was rejected", "ok": all(x["outcome"] != "rejected" for x in r["steps"])}],
        "assumptions": ["One resource category and one unit.", "Partners commit the full request.", "No returns in this lab."],
    }


# ------------------------------------------------------------------------------------------- 3 documentation backlog
class BacklogParams(Params):
    opening: int = F(40, "Open records at the start", "records", ge=0, le=5000)
    arrivals: int = F(18, "New records per day", "records/day", ge=0, le=1000)
    capacity: int = F(13, "Records processed per day at first", "records/day", ge=0, le=1000)
    first_days: int = F(4, "Days at the first rate", "days", ge=0, le=60)
    later_capacity: int = F(28, "Records processed per day afterwards", "records/day", ge=0, le=1000)
    variability: float = F(0.0, "Day-to-day variation in arrivals", "share", ge=0, le=0.5)
    trials: int = F(200, "Trials when variation is on", "trials", ge=1, le=MAX_TRIALS)
    horizon: int = F(60, "Longest period to simulate", "days", ge=5, le=365)


def _backlog(p: BacklogParams, arrivals: np.ndarray) -> list[int]:
    q, path = p.opening, [p.opening]
    for d in range(p.horizon):
        q += int(arrivals[d])                                             # arrivals are logged before completions
        q -= min(q, p.capacity if d < p.first_days else p.later_capacity)  # a queue is never negative
        path.append(q)
    return path


def documentation_backlog(p: BacklogParams, seed: int) -> dict[str, Any]:
    base = _backlog(p, np.full(p.horizon, p.arrivals))
    cleared = next((d for d in range(p.first_days, p.horizon + 1) if base[d] == 0), None)
    show = min(p.horizon, (cleared or p.horizon) + 3)
    series: list[dict[str, Any]] = [{"name": "Open records", "data": base[: show + 1]}]
    metrics = [metric("after_first_phase", f"Open after day {p.first_days}", base[min(p.first_days, p.horizon)], "records"),
               metric("further_days_to_clear", "Further days to clear", None if cleared is None else cleared - p.first_days, "days", "Not cleared within the period." if cleared is None else None),
               metric("peak", "Largest backlog", max(base), "records")]
    share = None
    if p.variability > 0:
        u = np.random.default_rng(seed).uniform(-1, 1, (p.trials, p.horizon))
        arr = np.maximum(0, np.rint(p.arrivals * (1 + p.variability * u)))
        paths = np.array([_backlog(p, a) for a in arr])
        lo, mid, hi = np.percentile(paths[:, : show + 1], [10, 50, 90], axis=0)
        series.append({"name": "Median across trials", "data": [float(x) for x in mid], "lower": [float(x) for x in lo], "upper": [float(x) for x in hi]})
        share = float(np.mean((paths[:, p.first_days:] == 0).any(axis=1)))
        metrics.append(metric("share_cleared", "Trials that clear within the period", share, "share"))
    return {
        "metrics": metrics, "charts": [chart("queue", "Open records at the end of each day", "line", "Day", "Open records", list(range(show + 1)), series, "The band covers the middle 80% of trials." if share is not None else "")],
        "explanation": (f"With {p.arrivals} arriving and {p.later_capacity} processed each day, the backlog falls by {p.later_capacity - p.arrivals} a day." if p.later_capacity > p.arrivals else
                        "Capacity after the first phase does not exceed arrivals, so the backlog does not clear."),
        "checks": [{"label": "The queue is never negative", "ok": min(base) >= 0}],
        "assumptions": ["Arrivals are added before completions each day.", "Every record takes the same effort.", "This counts paperwork, not emergencies."],
    }


# ------------------------------------------------------------------------------------------- 4 and 5 overlap labs
class TrainingParams(Params):
    volunteers: int = F(120, "Fictional volunteers", "people", ge=1, le=100_000)
    module_a: int = F(75, "Completed module A", "people", ge=0, le=100_000)
    module_b: int = F(65, "Completed module B", "people", ge=0, le=100_000)
    both: int = F(40, "Completed both", "people", ge=0, le=100_000)
    overlap_known: bool = F(True, "The overlap was recorded")

    @model_validator(mode="after")
    def _ok(self) -> TrainingParams:
        union_bounds(self.volunteers, self.module_a, self.module_b, self.both if self.overlap_known else None)
        return self


def training_participation(p: TrainingParams, seed: int) -> dict[str, Any]:
    u = union_bounds(p.volunteers, p.module_a, p.module_b, p.both if p.overlap_known else None)
    bars = ([("Only A", p.module_a - p.both), ("Both", p.both), ("Only B", p.module_b - p.both), ("Neither", u["neither"])] if p.overlap_known else
            [("Lower bound", u["bounds"][0]), ("Upper bound", u["bounds"][1])])
    return {
        "metrics": [metric("at_least_one", "Completed at least one", u["at_least_one"], "people", None if p.overlap_known else f"Between {u['bounds'][0]} and {u['bounds'][1]}. The overlap was not recorded."),
                    metric("neither", "Completed neither", u["neither"], "people", None if p.overlap_known else f"Between {u['neither_bounds'][0]} and {u['neither_bounds'][1]}."),
                    metric("lower_bound", "Lowest possible total", u["bounds"][0], "people"), metric("upper_bound", "Highest possible total", u["bounds"][1], "people")],
        "charts": [chart("groups", "People by completion" if p.overlap_known else "Range for people who completed at least one", "bar", "Group", "People", [b[0] for b in bars], [{"name": "People", "data": [b[1] for b in bars]}])],
        "explanation": "Adding the two modules counts people who finished both twice. Subtract the overlap once. Without it, only a range can be reported.",
        "checks": [{"label": "The total sits inside the bounds", "ok": u["at_least_one"] is None or u["bounds"][0] <= u["at_least_one"] <= u["bounds"][1]}],
        "assumptions": ["Completion records are accurate.", "Completion does not show skill, readiness or certification."],
    }


class ReachParams(Params):
    residents: int = F(1000, "Fictional residents", "people", ge=1, le=1_000_000)
    channel_a: int = F(700, "Reached by the first channel", "people", ge=0, le=1_000_000)
    channel_b: int = F(450, "Reached by the second channel", "people", ge=0, le=1_000_000)
    both: int = F(250, "Reached by both", "people", ge=0, le=1_000_000)

    @model_validator(mode="after")
    def _ok(self) -> ReachParams:
        union_bounds(self.residents, self.channel_a, self.channel_b, self.both)
        return self


def accessible_public_information(p: ReachParams, seed: int) -> dict[str, Any]:
    u = union_bounds(p.residents, p.channel_a, p.channel_b, p.both)
    bars = [("First only", p.channel_a - p.both), ("Both", p.both), ("Second only", p.channel_b - p.both), ("Not reached", u["neither"])]
    return {
        "metrics": [metric("reached", "Reached by at least one channel", u["at_least_one"], "people"), metric("unreached", "Not reached", u["neither"], "people"),
                    metric("added_by_second", "Added by the second channel", u["at_least_one"] - p.channel_a, "people")],
        "charts": [chart("reach", "Residents by channel", "bar", "Group", "People", [b[0] for b in bars], [{"name": "People", "data": [b[1] for b in bars]}])],
        "explanation": "Reach counts who could have received a message. It does not show that anyone read it, understood it, could use the format or acted on it.",
        "checks": [{"label": "Groups add up to all residents", "ok": sum(b[1] for b in bars) == p.residents}],
        "assumptions": ["Reach is known for each channel and for the overlap.", "No message is sent. The lab has no notification function."],
    }


# ------------------------------------------------------------------------------------------- 6 recovery dependencies
class ProjectParams(Params):
    review: int = F(2, "Review", "days", ge=0, le=60)
    task_a: int = F(3, "Administrative task A", "days", ge=0, le=60)
    task_b: int = F(5, "Administrative task B", "days", ge=0, le=60)
    approval: int = F(1, "Approval", "days", ge=0, le=60)
    variability: float = F(0.0, "Variation in each duration", "share", ge=0, le=0.5)
    trials: int = F(200, "Trials when variation is on", "trials", ge=1, le=MAX_TRIALS)


_EDGES = (("Review", "Task A"), ("Review", "Task B"), ("Task A", "Approval"), ("Task B", "Approval"))


def _schedule(dur: dict[str, float]) -> tuple[dict[str, tuple[float, float]], float, list[str]]:
    g = nx.DiGraph(_EDGES)
    times: dict[str, tuple[float, float]] = {}
    for n in nx.topological_sort(g):
        start = max((times[q][1] for q in g.predecessors(n)), default=0)
        times[n] = (start, start + dur[n])
    end = max(t[1] for t in times.values())
    path, cur = [], max(times, key=lambda n: times[n][1])
    while cur:
        path.insert(0, cur)
        cur = max(g.predecessors(cur), key=lambda n: times[n][1], default=None)
    return times, end, path


def recovery_dependencies(p: ProjectParams, seed: int) -> dict[str, Any]:
    dur = {"Review": p.review, "Task A": p.task_a, "Task B": p.task_b, "Approval": p.approval}
    times, end, path = _schedule(dur)
    names = list(dur)
    metrics = [metric("elapsed_days", "Elapsed days", end, "days"), metric("task_days", "Task-days", sum(dur.values()), "task-days"),
               metric("slack", "Slack in the shorter parallel task", abs(p.task_a - p.task_b), "days")]
    if p.variability > 0:
        u = np.random.default_rng(seed).uniform(-1, 1, (p.trials, 4))
        ends = [_schedule({n: d * (1 + p.variability * x) for (n, d), x in zip(dur.items(), row)})[1] for row in u]
        lo, mid, hi = np.percentile(ends, [10, 50, 90])
        metrics += [metric("p50", "Median elapsed days", float(mid), "days"), metric("p10_p90", "Width of the middle 80%", float(hi - lo), "days")]
    return {
        "metrics": metrics,
        "charts": [chart("schedule", "When each task runs", "gantt", "Day", "Task", names, [{"name": "Start", "data": [times[n][0] for n in names]}, {"name": "Duration", "data": [dur[n] for n in names]}])],
        "explanation": f"The longest chain is {' → '.join(path)}. Only a change on that chain moves the finish date.",
        "checks": [{"label": "Elapsed days never exceed task-days", "ok": end <= sum(dur.values())}],
        "assumptions": ["Tasks A and B can run at the same time.", "Each task starts as soon as the tasks before it finish."],
    }


# ------------------------------------------------------------------------------------------- 7 service restoration
class RestorationParams(Params):
    demand: int = F(100, "Demand each day", "service units", ge=0, le=100_000)
    day1: int = F(60, "Fulfilled on day 1", "service units", ge=0, le=100_000)
    day2: int = F(80, "Fulfilled on day 2", "service units", ge=0, le=100_000)
    day3: int = F(90, "Fulfilled on day 3", "service units", ge=0, le=100_000)
    day4: int = F(100, "Fulfilled on day 4", "service units", ge=0, le=100_000)

    @model_validator(mode="after")
    def _ok(self) -> RestorationParams:
        if max(self.day1, self.day2, self.day3, self.day4) > self.demand:
            raise ValueError("fulfillment cannot exceed demand; extra supply does not serve past days")
        return self


def service_restoration(p: RestorationParams, seed: int) -> dict[str, Any]:
    got = [p.day1, p.day2, p.day3, p.day4]
    total, need = sum(got), p.demand * 4
    return {
        "metrics": [metric("fulfilled", "Fulfilled over four days", total, "service unit-days"), metric("demand", "Demand over four days", need, "service unit-days"),
                    metric("fulfillment_percent", "Aggregate fulfillment", None if need == 0 else round(total / need * 100, 2), "percent", "Not applicable when demand is zero." if need == 0 else None),
                    metric("unmet", "Unmet", need - total, "service unit-days")],
        "charts": [chart("days", "Fulfilled and unmet by day", "stacked", "Day", "Service units", ["Day 1", "Day 2", "Day 3", "Day 4"], [{"name": "Fulfilled", "data": got}, {"name": "Unmet", "data": [p.demand - g for g in got]}])],
        "explanation": "The four-day figure divides total fulfilled by total demand. The final day alone would hide the units that were missed earlier.",
        "checks": [{"label": "Fulfilled plus unmet equals demand", "ok": total + (need - total) == need}],
        "assumptions": ["Service units are abstract and interchangeable.", "Unmet demand does not carry over to the next day."],
    }


# ------------------------------------------------------------------------------------------- 8 synthetic network
class NetworkParams(Params):
    services: int = F(8, "Services", "nodes", ge=1, le=20)
    resources: int = F(6, "Support resources", "nodes", ge=1, le=20)
    links_per_service: int = F(1, "Support links per service", "links", ge=1, le=4)
    availability: float = F(0.85, "Chance each resource is available", "probability", ge=0, le=1)
    demand_per_service: int = F(10, "Demand per service", "units", ge=0, le=100)
    spare_capacity: float = F(1.6, "Total capacity relative to demand", "ratio", ge=1, le=4)
    trials: int = F(200, "Trials", "trials", ge=1, le=MAX_TRIALS)


def _support_graph(p: NetworkParams, seed: int) -> list[list[int]]:
    """Each service's resource preference order is fixed by the seed, so adding links extends the same network."""
    rng = np.random.default_rng([seed, 1])
    return [list(map(int, rng.permutation(p.resources)[: min(p.links_per_service, p.resources)])) for _ in range(p.services)]


def _served(p: NetworkParams, links: list[list[int]], up: np.ndarray, capacity: int) -> int:
    g = nx.DiGraph()
    for s, rs in enumerate(links):
        g.add_edge("source", f"s{s}", capacity=p.demand_per_service)
        for r in rs:
            if up[r]:
                g.add_edge(f"s{s}", f"r{r}", capacity=p.demand_per_service)
                g.add_edge(f"r{r}", "sink", capacity=capacity)
    return int(nx.maximum_flow_value(g, "source", "sink")) if "sink" in g else 0


def synthetic_network_continuity(p: NetworkParams, seed: int) -> dict[str, Any]:
    links = _support_graph(p, seed)
    demand = p.services * p.demand_per_service
    # Capacity covers the services attached to each resource, so with everything available all demand is met.
    attached = max(sum(r in ls for ls in links) for r in range(p.resources)) * p.demand_per_service
    capacity = max(attached, int(np.ceil(demand * p.spare_capacity / p.resources)))
    draws = np.random.default_rng([seed, 2]).uniform(size=(p.trials, 20))[:, : p.resources]   # same draws for every design
    ratios = None if demand == 0 else np.array([_served(p, links, d < p.availability, capacity) / demand for d in draws])
    full = None if demand == 0 else _served(p, links, np.ones(p.resources, bool), capacity) / demand
    hist, edges = (np.zeros(10, int), np.linspace(0, 1, 11)) if ratios is None else np.histogram(ratios, bins=10, range=(0, 1))
    return {
        "metrics": [metric("mean_fulfillment", "Average fulfillment", None if ratios is None else float(ratios.mean()), "share of demand", "Not applicable when demand is zero." if ratios is None else None),
                    metric("low_fulfillment", "10th percentile of trials", None if ratios is None else float(np.percentile(ratios, 10)), "share of demand"),
                    metric("all_available", "Fulfillment with everything available", full, "share of demand"), metric("demand", "Total demand", demand, "units")],
        "charts": [chart("distribution", "Trials by share of demand met", "bar", "Share of demand met", "Trials", [f"{a:.1f}–{b:.1f}" for a, b in zip(edges[:-1], edges[1:])], [{"name": "Trials", "data": [int(h) for h in hist]}])],
        "explanation": "Resources drop out at random. A second support link lets a service use another resource when the first is unavailable.",
        "checks": [{"label": "Every ratio is between 0 and 1", "ok": ratios is None or bool((ratios >= 0).all() and (ratios <= 1).all())}, {"label": "Everything available means full fulfillment", "ok": full in (None, 1.0)}],
        "assumptions": ["The network is generated at random and unlabeled.", "Resources fail independently.", "The lab does not rank nodes or search for weak points, and it accepts no imported networks."],
        "network": {"services": p.services, "resources": p.resources, "links": sum(len(x) for x in links)},
    }


# ------------------------------------------------------------------------------------------- registry
@dataclass(frozen=True)
class Lab:
    params: type[Params]
    run: Callable[[Any, int], dict[str, Any]]
    version: str
    headline: str
    lever: tuple[str, list[Any]]        # parameter and values for the sensitivity chart
    intervention: dict[str, Any]        # default comparison


MODELS: dict[str, Lab] = {
    "reports-versus-incidents": Lab(ReportsParams, reports_vs_incidents, "1.0.0", "incidents", ("branch", ["baseline", "replay-r2", "correct-r3", "out-of-order"]), {"branch": "correct-r3"}),
    "mutual-aid-ledger": Lab(LedgerParams, mutual_aid_ledger, "1.0.0", "on_hand", ("issued", [50, 55, 60, 65, 70, 75, 80]), {"release_held": True}),
    "documentation-backlog": Lab(BacklogParams, documentation_backlog, "1.0.0", "further_days_to_clear", ("later_capacity", [20, 22, 24, 26, 28, 32, 36, 40]), {"later_capacity": 38}),
    "training-participation": Lab(TrainingParams, training_participation, "1.0.0", "at_least_one", ("both", [20, 30, 40, 50, 60, 65]), {"overlap_known": False}),
    "accessible-public-information": Lab(ReachParams, accessible_public_information, "1.0.0", "reached", ("both", [150, 200, 250, 300, 350, 450]), {"both": 200}),
    "recovery-dependencies": Lab(ProjectParams, recovery_dependencies, "1.0.0", "elapsed_days", ("task_b", [1, 2, 3, 4, 5, 6, 7]), {"task_a": 1}),
    "service-restoration": Lab(RestorationParams, service_restoration, "1.0.0", "fulfillment_percent", ("day1", [40, 50, 60, 70, 80, 90, 100]), {"day1": 75, "day2": 85}),
    "synthetic-network-continuity": Lab(NetworkParams, synthetic_network_continuity, "1.0.0", "mean_fulfillment", ("availability", [0.5, 0.6, 0.7, 0.8, 0.9, 1.0]), {"links_per_service": 2}),
}


def parameter_schema(slug: str) -> list[dict[str, Any]]:
    props = MODELS[slug].params.model_json_schema()["properties"]
    out = []
    for name, s in props.items():
        out.append({"name": name, "title": s.get("title", name), "unit": s.get("unit") or None, "type": "enum" if "enum" in s else s["type"], "default": s.get("default"),
                    "minimum": s.get("minimum"), "maximum": s.get("maximum"), "options": s.get("enum")})
    return out


def run_model(slug: str, params: dict[str, Any], seed: int = 42) -> dict[str, Any]:
    lab = MODELS[slug]
    p = lab.params(**params)
    body = lab.run(p, seed)
    inputs = p.model_dump()
    digest = hashlib.sha256(json.dumps({"model": slug, "version": lab.version, "seed": seed, "inputs": inputs, "metrics": body["metrics"], "charts": body["charts"]}, sort_keys=True).encode()).hexdigest()
    return {"contract": SIMULATION_CONTRACT, "model": slug, "model_version": lab.version, "seed": seed, "params": inputs, "headline": lab.headline, "checksum": digest,
            "classification": "synthetic", "notice": NOTICE, **body}


def compare(slug: str, baseline: dict[str, Any], intervention: dict[str, Any], seed: int = 42) -> dict[str, Any]:
    a, b = run_model(slug, baseline, seed), run_model(slug, baseline | intervention, seed)
    other = {x["key"]: x for x in b["metrics"]}
    rows = []
    for x in a["metrics"]:
        y = other.get(x["key"])
        if y is None:
            continue
        known = x["value"] is not None and y["value"] is not None
        rows.append({"key": x["key"], "label": x["label"], "unit": x["unit"], "baseline": x["value"], "intervention": y["value"], "difference": round(y["value"] - x["value"], 4) if known else None,
                     "note": y.get("note") or x.get("note")})
    return {"model": slug, "seed": seed, "matched_draws": True, "baseline": a, "intervention": b, "rows": rows, "notice": NOTICE,
            "changed": {k: [a["params"][k], b["params"][k]] for k in a["params"] if a["params"][k] != b["params"][k]}}


def sensitivity(slug: str, params: dict[str, Any], seed: int = 42) -> dict[str, Any]:
    lab = MODELS[slug]
    name, values = lab.lever
    base = lab.params(**params)
    if hasattr(base, "trials"):
        params = params | {"trials": min(base.trials, 100)}
    pts, label, unit = [], "", ""
    for v in values:
        try:
            r = run_model(slug, params | {name: v}, seed)
        except ValueError:          # the combination is impossible (for example, more issued than accepted)
            continue
        h = next(x for x in r["metrics"] if x["key"] == lab.headline)
        label, unit = h["label"], h["unit"]
        pts.append({"x": v, "y": h["value"]})
    title = lab.params.model_fields[name].title
    return {"model": slug, "parameter": name, "parameter_label": title, "metric": lab.headline, "metric_label": label, "unit": unit, "points": pts, "seed": seed, "notice": NOTICE}
