"""Editorial workflow for reference content and dataset editions.

Classification says who may see a record. Status says where it is in the workflow. Review state says whether a person has
checked it. The three change separately. Every change writes a revision and an audit entry in the same transaction, and the
derived graph is rebuilt, so a withdrawn record leaves search, the assistant, the graph and exports at the same moment.
"""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from atlas_kg.build import build_graph
from sector_core import models as m
from sector_core.publication import WorkflowError, has_role, transition, utcnow
from sector_core.registry import CONTENT_TYPES


def _find(db: Session, table: str, slug: str):
    ct = CONTENT_TYPES.get(table)
    rec = db.scalar(select(ct.model).where(ct.model.slug == slug)) if ct else None
    if rec is None:
        raise LookupError("no such record")
    return ct, rec


def _record(db: Session, action: str, ref: str, before: str, after: str, reason: str, actor_id: int | None, role: str, item_type: str = "content") -> None:
    db.add(m.PublicationRevision(item_type=item_type, item_ref=ref, from_status=before, to_status=after, reason=reason, actor_id=actor_id, actor_role=role))
    db.add(m.AuditLog(actor_id=actor_id, actor_role=role, action=f"publication.{action}", target=ref, detail={"from": before, "to": after}))
    db.flush()


def move(db: Session, table: str, slug: str, target: str, reason: str, actor_id: int | None, role: str):
    ct, rec = _find(db, table, slug)
    before = rec.status
    transition(rec, target, role)
    if target == "archived":
        rec.review_state = "pending_editorial_review"   # a restored record starts its review again
    db.flush()
    _record(db, "retract" if target == "archived" else "transition", f"{table}/{slug}", before, target, reason, actor_id, role)
    build_graph(db)
    return rec


def confirm_review(db: Session, table: str, slug: str, reason: str, actor_id: int | None, role: str):
    """A person states that they have read a published record against its sources."""
    if not has_role(role, "reviewer"):
        raise WorkflowError(f"role {role} may not confirm an editorial review")
    if actor_id is None:
        raise WorkflowError("a review must be signed by an account")
    _, rec = _find(db, table, slug)
    if rec.status != "published":
        raise WorkflowError("only a published record can be confirmed; use the workflow for other states")
    rec.review_state, rec.last_verified = "human_reviewed", utcnow().date()
    _record(db, "review", f"{table}/{slug}", rec.status, "review", reason, actor_id, role)
    build_graph(db)
    return rec


def correct(db: Session, table: str, slug: str, summary: str, note: str, actor_id: int | None, role: str):
    """Replace a summary and keep a public note of what changed. The record needs review again."""
    if not has_role(role, "reviewer"):
        raise WorkflowError(f"role {role} may not correct a record")
    _, rec = _find(db, table, slug)
    extra = dict(rec.extra or {})
    extra["corrections"] = [*(extra.get("corrections") or []), {"date": utcnow().date().isoformat(), "note": note}]
    rec.summary, rec.extra, rec.review_state = summary, extra, "pending_editorial_review"
    _record(db, "correct", f"{table}/{slug}", rec.status, "correction", note, actor_id, role)
    build_graph(db)
    return rec


def rollback_version(db: Session, version_id: int, reason: str, actor_id: int | None, role: str) -> m.DatasetVersion:
    """Archive an edition. Public reads fall back to the newest edition that is still published."""
    v = db.get(m.DatasetVersion, version_id)
    if v is None:
        raise LookupError("no such edition")
    before = v.status
    transition(v, "archived", role)
    _record(db, "retract", f"{v.dataset.slug}/{v.version_label}", before, "archived", reason, actor_id, role, "dataset_version")
    return v


def decide_review(db: Session, item_id: int, approve: bool, actor_id: int | None, role: str, notes: str | None) -> m.ReviewItem:
    """Approve or reject a staged dataset edition."""
    item = db.get(m.ReviewItem, item_id)
    if item is None or item.state != "pending":
        raise LookupError("no pending review item with that id")
    v = db.get(m.DatasetVersion, int(item.item_ref))
    rows = list(db.scalars(select(m.StatisticalObservation).where(m.StatisticalObservation.dataset_version_id == v.id)))
    before = v.status
    if approve:
        for target in ("reviewed", "approved", "published"):
            transition(v, target, role)
        v.verified_at = utcnow().date()
        for o in rows:
            o.status, o.verification_status, o.review_state = "published", "source_checked", "human_reviewed"
    else:
        v.classification, v.status = "rejected", "archived"
        for o in rows:
            o.classification, o.status = "rejected", "archived"
    item.state, item.decided_at, item.decided_by, item.notes = "approved" if approve else "rejected", utcnow(), actor_id, notes
    db.add(m.AuditLog(actor_id=actor_id, actor_role=role, action="review.approve" if approve else "review.reject", target=f"dataset_version:{v.id}", detail={}))
    if approve:   # a rejected edition was never public, so it gets no public revision
        _record(db, "transition", f"{v.dataset.slug}/{v.version_label}", before, "published", notes or "Edition approved.", actor_id, role, "dataset_version")
    return item
