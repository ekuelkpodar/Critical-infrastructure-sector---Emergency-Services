"""Follow a mutual-aid request: an append-only quantity ledger for one fictional resource category.

Invariant checked after every entry:   accepted on hand + issued + pending review + returned = delivered
Commitment, delivery and issue are stages of the same flow. They are never added together.
"""
from __future__ import annotations

from typing import Any

from .contracts import LedgerEntry

STAGES = ("requested", "committed", "shipped", "delivered", "accepted", "pending_review", "issued", "returned")


class LedgerRejection(ValueError):
    pass


def _blank() -> dict[str, int]:
    return dict.fromkeys(STAGES, 0) | {"cancelled": 0}


def _apply(s: dict[str, int], e: LedgerEntry, unit: str) -> None:
    q = e.quantity
    if e.unit != unit:
        raise LedgerRejection(f"The ledger counts {unit}. An entry in {e.unit} cannot be added without a documented conversion.")
    if e.entry_type == "request":
        s["requested"] += q
    elif e.entry_type == "cancellation":
        if q > s["requested"] - s["committed"]:
            raise LedgerRejection("Only the part of a request that no partner has committed to can be cancelled here.")
        s["requested"] -= q
        s["cancelled"] += q
    elif e.entry_type == "commitment":
        if s["committed"] + q > s["requested"]:
            raise LedgerRejection("The commitment is larger than the open request.")
        s["committed"] += q
    elif e.entry_type == "shipment":
        if s["shipped"] + q > s["committed"]:
            raise LedgerRejection("More would be shipped than was committed.")
        s["shipped"] += q
    elif e.entry_type == "delivery":
        if s["delivered"] + q > s["shipped"]:
            raise LedgerRejection("More would be received than was shipped.")
        s["delivered"] += q
    elif e.entry_type in ("acceptance", "review_hold"):
        if s["accepted"] + s["pending_review"] + q > s["delivered"]:
            raise LedgerRejection("More would be inspected than was delivered.")
        s["accepted" if e.entry_type == "acceptance" else "pending_review"] += q
    elif e.entry_type == "review_release":
        if q > s["pending_review"]:
            raise LedgerRejection("More would be released than is held for review.")
        s["pending_review"] -= q
        s["accepted"] += q
    elif e.entry_type == "issue":
        if q > s["accepted"] - s["issued"] - s["returned"]:
            raise LedgerRejection("More would be issued than is accepted and on hand.")
        s["issued"] += q
    elif e.entry_type == "return":
        if q > s["accepted"] - s["issued"] - s["returned"]:
            raise LedgerRejection("More would be returned than is accepted and on hand.")
        s["returned"] += q


def view(s: dict[str, int]) -> dict[str, Any]:
    on_hand = s["accepted"] - s["issued"] - s["returned"]
    uninspected = s["delivered"] - s["accepted"] - s["pending_review"]

    def pct(n: int) -> float | None:
        return round(n / s["requested"] * 100, 1) if s["requested"] else None
    return {
        **s, "undelivered": s["committed"] - s["delivered"], "awaiting_inspection": uninspected, "on_hand": on_hand,
        "delivery_fulfillment_percent": pct(s["delivered"]), "acceptance_percent": pct(s["accepted"]), "issuance_percent": pct(s["issued"]),
        "balances": on_hand + s["issued"] + s["pending_review"] + s["returned"] + uninspected == s["delivered"],
    }


def play(entries: list[LedgerEntry], unit: str) -> dict[str, Any]:
    """Apply entries in order. Duplicates are acknowledged, invalid entries are rejected; neither changes a quantity."""
    s, seen, steps = _blank(), {}, [{"step": 0, "entry_id": None, "outcome": None, "reason": None, "state": view(_blank())}]
    for n, e in enumerate(entries, start=1):
        outcome, reason = "accepted", None
        prior = seen.get(e.entry_id)
        if prior is not None:
            outcome, reason = (("duplicate", "This entry was already recorded. It is acknowledged and the quantities do not change.") if prior == e else
                               ("rejected", "The entry ID was already used for different content."))
        else:
            trial = dict(s)
            try:
                _apply(trial, e, unit)
                s, seen[e.entry_id] = trial, e
            except LedgerRejection as exc:
                outcome, reason = "rejected", str(exc)
        steps.append({"step": n, "entry_id": e.entry_id, "outcome": outcome, "reason": reason, "state": view(s)})
    return {"unit": unit, "entries": [e.model_dump() for e in entries], "steps": steps, "final": steps[-1]["state"]}
