"""Synthetic journeys, teaching labs, the tabletop exercise and the read-only assistant."""
from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select

from atlas_research import assistant as assistant_mod
from atlas_simulation.models import (
    MAX_TRIALS,
    MODELS,
    NOTICE,
    compare,
    parameter_schema,
    run_model,
    sensitivity,
)
from sector_core import models as m
from sector_core.disclosure import public_filter
from sector_emergency_services.scenarios import incident_journey, mutual_aid

from ..deps import Db, strict_limit

router = APIRouter()
Perspective = Literal["resident", "coordinator", "analyst"]


# ----------------------------------------------------------------------------- journeys (typed contracts)
class Branch(BaseModel):
    id: str
    label: str
    explanation: str


class CounterChange(BaseModel):
    counter: str
    before: float | None
    after: float | None
    changed: bool


class JourneyEvent(BaseModel):
    event_id: str
    event_type: str
    effective_minute: int
    recorded_minute: int
    subject: str
    link_target: str | None
    discipline: str | None
    status: str
    supersedes: str | None
    summary: str
    perspectives: dict[str, str]
    terms: list[str]


class Arrival(BaseModel):
    event_id: str
    outcome: str
    reason: str | None


class ReportState(BaseModel):
    id: str
    received_minute: int
    incident: str | None


class IncidentState(BaseModel):
    id: str
    status: str
    closed_minute: int | None
    reports: list[str]
    first_report_minute: int | None
    record_span_minutes: int | None


class TaskState(BaseModel):
    id: str
    incident: str
    discipline: str | None
    created_minute: int
    completed_minute: int | None
    status: str
    task_minutes: int | None


class ParticipationState(BaseModel):
    incident: str
    discipline: str | None
    minute: int


class JourneyCounters(BaseModel):
    reports: int
    unlinked_reports: int
    incidents: int
    closed_incidents: int
    open_incidents: int
    disciplines: int
    participations: int
    tasks: int
    completed_tasks: int
    task_minutes: int | None
    record_span_minutes: int | None


class Rejection(BaseModel):
    event_id: str
    reason: str


class JourneyState(BaseModel):
    counters: JourneyCounters
    reports: list[ReportState]
    incidents: list[IncidentState]
    tasks: list[TaskState]
    participations: list[ParticipationState]
    rejections: list[Rejection]
    superseded: list[str]


class JourneyStep(BaseModel):
    step: int
    arrival: Arrival | None
    minute: int
    state: JourneyState


class ScenarioBase(BaseModel):
    contract: str
    scenario_id: str
    scenario_version: str
    title: str
    classification: str
    notice: str
    branch: str
    branch_label: str
    branch_explanation: str
    branches: list[Branch]
    comparison: list[CounterChange]


class IncidentJourney(ScenarioBase):
    why_not_response_time: str
    events: list[JourneyEvent]
    intake: list[Arrival]
    steps: list[JourneyStep]
    final: JourneyState
    earlier_edition: JourneyState


class LedgerState(BaseModel):
    requested: int
    committed: int
    shipped: int
    delivered: int
    accepted: int
    pending_review: int
    issued: int
    returned: int
    cancelled: int
    undelivered: int
    awaiting_inspection: int
    on_hand: int
    delivery_fulfillment_percent: float | None
    acceptance_percent: float | None
    issuance_percent: float | None
    balances: bool


class LedgerRow(BaseModel):
    entry_id: str
    entry_type: str
    day: int
    quantity: int
    unit: str
    party: str
    reference: str | None
    summary: str
    role: str
    document: str
    evidence: str


class LedgerStep(BaseModel):
    step: int
    entry_id: str | None
    outcome: str | None
    reason: str | None
    state: LedgerState


class MutualAidJourney(ScenarioBase):
    unit: str
    entries: list[LedgerRow]
    steps: list[LedgerStep]
    final: LedgerState


@router.get("/journeys/incident", tags=["journeys"], response_model=IncidentJourney)
def incident(branch: str = Query("baseline", max_length=40)) -> Any:
    try:
        return incident_journey(branch)
    except KeyError as exc:
        raise HTTPException(404, "Unknown branch") from exc


@router.get("/journeys/mutual-aid", tags=["journeys"], response_model=MutualAidJourney)
def aid(branch: str = Query("baseline", max_length=40)) -> Any:
    try:
        return mutual_aid(branch)
    except KeyError as exc:
        raise HTTPException(404, "Unknown branch") from exc


# ----------------------------------------------------------------------------- labs
class RunRequest(BaseModel):
    params: dict[str, Any] = Field(default_factory=dict, max_length=20)
    seed: int = Field(42, ge=0, le=2**31 - 1)


class CompareRequest(RunRequest):
    intervention: dict[str, Any] = Field(default_factory=dict, max_length=20)


@router.get("/simulations", tags=["simulation"])
def simulations(db: Db) -> dict:
    out = [{"slug": r.slug, "name": r.name, "category": r.category, "summary": r.summary, "details": r.details, "classification": r.classification, "version": MODELS[r.slug].version,
            "parameters": parameter_schema(r.slug), "intervention": MODELS[r.slug].intervention}
           for r in db.scalars(select(m.SimulationModel).where(public_filter(m.SimulationModel)).order_by(m.SimulationModel.id)) if r.slug in MODELS]
    return {"models": out, "notice": NOTICE, "max_trials": MAX_TRIALS}


def _guarded(slug: str, fn, *args) -> dict:
    if slug not in MODELS:
        raise HTTPException(404, "Unknown lab")
    try:
        return fn(slug, *args)
    except ValidationError as exc:
        raise HTTPException(422, [{"field": ".".join(str(x) for x in e["loc"]) or "settings", "message": e["msg"].removeprefix("Value error, ")} for e in exc.errors()]) from exc


@router.post("/simulations/{slug}/run", tags=["simulation"], dependencies=[Depends(strict_limit("sim", 60))])
def simulate(slug: str, req: RunRequest, db: Db) -> dict:
    result = _guarded(slug, run_model, req.params, req.seed)
    db.add(m.SimulationRun(model_slug=slug, params=result["params"], seed=req.seed, model_version=result["model_version"], result_checksum=result["checksum"], summary={"headline": result["headline"]}))
    db.commit()
    return result


@router.post("/simulations/{slug}/compare", tags=["simulation"], dependencies=[Depends(strict_limit("sim", 60))])
def simulate_compare(slug: str, req: CompareRequest) -> dict:
    return _guarded(slug, compare, req.params, req.intervention or (MODELS[slug].intervention if slug in MODELS else {}), req.seed)


@router.post("/simulations/{slug}/sensitivity", tags=["simulation"], dependencies=[Depends(strict_limit("sens", 20))])
def simulate_sensitivity(slug: str, req: RunRequest) -> dict:
    return _guarded(slug, sensitivity, req.params, req.seed)


# ----------------------------------------------------------------------------- tabletop
FIELDS = ("observed_issue", "evidence", "responsible_role", "due_date", "follow_up_measure")


class WorksheetRow(BaseModel):
    issue: str = Field(..., max_length=80)
    action: str | None = Field(None, max_length=80)
    observed_issue: str = Field("", max_length=600)
    evidence: str = Field("", max_length=600)
    responsible_role: str = Field("", max_length=120)
    due_date: str = Field("", max_length=20)
    follow_up_measure: str = Field("", max_length=600)


class Worksheet(BaseModel):
    rows: list[WorksheetRow] = Field(default_factory=list, max_length=20)


def _exercise(db, slug: str) -> m.Exercise:
    ex = db.scalar(select(m.Exercise).where(m.Exercise.slug == slug, public_filter(m.Exercise)))
    if ex is None:
        raise HTTPException(404, "Not found")
    return ex


@router.post("/tabletop/{slug}/score", tags=["simulation"], dependencies=[Depends(strict_limit("sim", 60))])
def tabletop_score(slug: str, sheet: Worksheet, db: Db) -> dict:
    """Score documentation completeness. The worksheet is not stored or logged, and time is never scored."""
    ex = _exercise(db, slug)
    given = {r.issue: r for r in sheet.rows}
    rows = []
    for issue in ex.details["issues"]:
        r = given.get(issue["key"])
        filled = {f: bool(r and getattr(r, f).strip()) for f in FIELDS}
        chosen = next((a for a in issue["actions"] if r and a["key"] == r.action), None)
        keeps = bool(chosen and chosen["quality"] == "strong")
        rows.append({"issue": issue["key"], "title": issue["title"], "filled": filled, "missing": [f.replace("_", " ") for f, ok in filled.items() if not ok], "action": chosen["key"] if chosen else None,
                     "action_feedback": chosen["feedback"] if chosen else "Choose an action.", "keeps_history": keeps, "points": sum(filled.values()) + keeps, "possible": len(FIELDS) + 1})
    points, possible = sum(r["points"] for r in rows), sum(r["possible"] for r in rows)
    return {"exercise": slug, "rows": rows, "points": points, "possible": possible, "percent": round(points / possible * 100) if possible else None,
            "basis": "Documentation completeness and whether each action keeps the record history. Speed and field tactics are not scored.", "stored": False}


# ----------------------------------------------------------------------------- assistant
class AskRequest(BaseModel):
    question: str = Field(..., min_length=3, max_length=assistant_mod.MAX_QUESTION)
    mode: str = Field("beginner", pattern="^(beginner|advanced)$")


@router.get("/assistant/status", tags=["assistant"])
def assistant_status() -> dict:
    gen = assistant_mod.generative_available()
    return {"mode": "generative" if gen else "extractive", "generative": gen, "emergency_notice": assistant_mod.EMERGENCY,
            "description": ("An AI model writes answers from the Atlas passages shown below each one." if gen else
                            "No AI model is configured. Answers come from tested calculations and from passages in the Atlas."),
            "examples": ["Why are three calls not necessarily three incidents?", "Why are 17 kits still on hand?", "Can I compare these NFIRS and NERIS years?", "Are activations the same as patients?",
                         "Why is public works included?", "What does an emergency manager do?", "What is the difference between a PSAP and an ECC?"]}


@router.post("/assistant/ask", tags=["assistant"], dependencies=[Depends(strict_limit("ask", 30))])
def ask(req: AskRequest, db: Db) -> dict:
    return assistant_mod.answer(db, req.question, req.mode)
