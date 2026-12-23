"""Load the committed synthetic scenarios (data/synthetic) and build each public branch."""
from __future__ import annotations

import json
from functools import lru_cache
from typing import Any

from sector_core.settings import get_settings

from . import journey, ledger
from .contracts import INCIDENT_CONTRACT, LEDGER_CONTRACT, LedgerEntry, ScenarioEvent, ScenarioFile


@lru_cache
def load(name: str) -> ScenarioFile:
    f = ScenarioFile.model_validate(json.loads((get_settings().synthetic_dir / f"{name}.json").read_text()))
    if f.contract not in (INCIDENT_CONTRACT, LEDGER_CONTRACT):
        raise ValueError(f"unsupported contract {f.contract}")
    return f


def _rows(f: ScenarioFile, branch: str) -> list[dict[str, Any]]:
    b = f.branches[branch]
    rows = [dict(r) for r in f.baseline]
    key = "event_id" if f.contract == INCIDENT_CONTRACT else "entry_id"
    if b.get("order"):
        by = {r[key]: r for r in rows}
        rows = [by[i] for i in b["order"]]
    pos = b.get("insert_after")
    extra = [({**next(r for r in f.baseline if r[key] == x["repeat"]), **x.get("change", {})} if "repeat" in x else x) for x in b.get("append", [])]
    if pos:
        i = next(n for n, r in enumerate(rows) if r[key] == pos) + 1
        return rows[:i] + extra + rows[i:]
    return rows + extra


def incident_journey(branch: str = "baseline") -> dict[str, Any]:
    f = load("incident-journey")
    if branch not in f.branches:
        raise KeyError(branch)
    result = journey.play([ScenarioEvent(**r) for r in _rows(f, branch)])
    base = result if branch == "baseline" else journey.play([ScenarioEvent(**r) for r in _rows(f, "baseline")])
    return {"contract": f.contract, "scenario_id": f.scenario_id, "scenario_version": f.version, "title": f.title, "classification": f.classification, "notice": f.notice,
            "branch": branch, "branch_label": f.branches[branch]["label"], "branch_explanation": f.branches[branch]["explanation"],
            "branches": [{"id": k, "label": v["label"], "explanation": v["explanation"]} for k, v in f.branches.items()],
            "why_not_response_time": journey.WHY_NOT_RESPONSE_TIME, "comparison": journey.diff(base["final"], result["final"]), "earlier_edition": base["final"], **result}


def mutual_aid(branch: str = "baseline") -> dict[str, Any]:
    f = load("mutual-aid-ledger")
    if branch not in f.branches:
        raise KeyError(branch)
    result = ledger.play([LedgerEntry(**r) for r in _rows(f, branch)], f.unit or "kits")
    base = result if branch == "baseline" else ledger.play([LedgerEntry(**r) for r in _rows(f, "baseline")], f.unit or "kits")
    keys = [k for k in base["final"] if k != "balances"]
    return {"contract": f.contract, "scenario_id": f.scenario_id, "scenario_version": f.version, "title": f.title, "classification": f.classification, "notice": f.notice,
            "branch": branch, "branch_label": f.branches[branch]["label"], "branch_explanation": f.branches[branch]["explanation"],
            "branches": [{"id": k, "label": v["label"], "explanation": v["explanation"]} for k, v in f.branches.items()],
            "comparison": [{"counter": k, "before": base["final"][k], "after": result["final"][k], "changed": base["final"][k] != result["final"][k]} for k in keys], **result}
