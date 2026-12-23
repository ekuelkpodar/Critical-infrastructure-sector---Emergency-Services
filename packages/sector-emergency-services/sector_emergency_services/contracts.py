"""Versioned data contracts for synthetic scenarios. Bump the version when a field changes meaning.

The contracts deliberately have no field for a name, address, place, phone number, coordinate or unit identifier.
"""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

INCIDENT_CONTRACT = "incident-journey/1.0"
LEDGER_CONTRACT = "mutual-aid-ledger/1.0"
SIMULATION_CONTRACT = "simulation-run/1.0"

EventType = Literal["report_received", "report_linked", "participation_recorded", "task_created", "task_completed", "incident_closed"]
EntryType = Literal["request", "cancellation", "commitment", "shipment", "delivery", "acceptance", "review_hold", "review_release", "issue", "return"]
SyntheticId = Field(pattern=r"^[A-Z]{1,4}-?[0-9]{1,4}$")


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class ScenarioEvent(Strict):
    event_id: str = SyntheticId
    event_type: EventType
    effective_minute: int = Field(ge=0, le=100_000)   # when it happened inside the story
    recorded_minute: int = Field(ge=0, le=100_000)    # when the record of it was made
    subject: str = SyntheticId                         # the report, task or incident the event is about
    link_target: str | None = Field(None, pattern=r"^[A-Z]{1,4}-?[0-9]{1,4}$")
    discipline: str | None = None                      # for participation and task records
    status: Literal["recorded", "correction"] = "recorded"
    supersedes: str | None = None                      # event_id of the record this one corrects
    summary: str = ""
    perspectives: dict[Literal["resident", "coordinator", "analyst"], str] = Field(default_factory=dict)
    terms: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def _shape(self) -> ScenarioEvent:
        if self.recorded_minute < self.effective_minute:
            raise ValueError("an event cannot be recorded before it happens")
        if self.event_type in ("report_linked", "participation_recorded", "task_created") and not self.link_target:
            raise ValueError(f"{self.event_type} needs a link_target incident")
        if (self.status == "correction") != (self.supersedes is not None):
            raise ValueError("a correction must name the event it supersedes, and only a correction may")
        return self


class LedgerEntry(Strict):
    entry_id: str = SyntheticId
    entry_type: EntryType
    day: int = Field(ge=0, le=3650)
    quantity: int = Field(gt=0, le=1_000_000)
    unit: str = Field(min_length=1, max_length=40)
    party: str = Field("", max_length=60)              # fictional role label, never an organisation
    reference: str | None = None                       # the commitment or shipment this entry belongs to
    summary: str = ""
    role: str = ""
    document: str = ""
    evidence: str = ""


class ScenarioFile(Strict):
    contract: str
    scenario_id: str
    version: str
    title: str
    classification: Literal["synthetic"] = "synthetic"
    notice: str
    baseline: list[dict[str, Any]]
    branches: dict[str, dict[str, Any]] = Field(default_factory=dict)
    unit: str | None = None
