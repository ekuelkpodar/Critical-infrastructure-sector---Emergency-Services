"""Authenticated endpoints: accounts, private assessments, shareable collections, bookmarks and administration.

Private assessment data is read and written only here, always filtered by the owner's user id on the server.
It is never added to the search index, the knowledge graph, exports, share links or the assistant's retrieval.
"""
from __future__ import annotations

import json
import secrets
from datetime import date
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, EmailStr, Field, model_validator
from sqlalchemy import delete, func, select

from atlas_analytics.assessment import score
from sector_core import models as m
from sector_core.disclosure import public_filter
from sector_core.publication import ROLES, WorkflowError, can_transition, has_role, required_role, utcnow
from sector_core.registry import CONTENT_TYPES
from sector_core.settings import get_settings
from sector_emergency_services.config import PUBLIC_PATH

from .. import editorial
from ..deps import (
    COOKIE,
    Db,
    Principal,
    User,
    Who,
    audit,
    create_session,
    hash_password,
    require_role,
    strict_limit,
    verify_password,
)

router = APIRouter()
SELF_SERVICE_ROLES = ("registered_learner", "organization_assessment_user")


# ----------------------------------------------------------------------------- accounts
class Register(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=10, max_length=200)
    display_name: str | None = Field(None, max_length=80)
    purpose: str = Field("registered_learner", pattern="^(registered_learner|organization_assessment_user)$")


class Login(BaseModel):
    email: EmailStr
    password: str = Field(..., max_length=200)


def _me(who) -> dict:
    if who.user is None:
        return {"authenticated": False, "role": "public"}
    u = who.user
    return {"authenticated": True, "id": u.id, "email": u.email, "display_name": u.display_name, "role": u.role, "csrf_token": who.session.csrf_token if who.session else None}


def _set_cookie(response: Response, token: str) -> None:
    s = get_settings()
    response.set_cookie(COOKIE, token, max_age=s.session_ttl_hours * 3600, httponly=True, samesite="lax", secure=s.cookie_secure, path="/")


@router.post("/auth/register", tags=["account"], dependencies=[Depends(strict_limit("auth"))])
def register(req: Register, db: Db, response: Response) -> dict:
    email = req.email.lower()
    if db.scalar(select(m.UserProfile).where(m.UserProfile.email == email)) is not None:
        raise HTTPException(409, "An account with this e-mail already exists")
    s = get_settings()
    role = req.purpose
    if s.bootstrap_admin_email and email == s.bootstrap_admin_email.lower() and not db.scalar(select(func.count()).select_from(m.UserProfile).where(m.UserProfile.role == "administrator")):
        role = "administrator"
    user = m.UserProfile(email=email, display_name=(req.display_name or "").strip() or None, password_hash=hash_password(req.password), role=role)
    db.add(user)
    db.flush()
    token, csrf = create_session(db, user)
    audit(db, None, "user.register", f"user:{user.id}", role=role)
    db.commit()
    _set_cookie(response, token)
    return {"authenticated": True, "id": user.id, "email": user.email, "display_name": user.display_name, "role": user.role, "csrf_token": csrf}


@router.post("/auth/login", tags=["account"], dependencies=[Depends(strict_limit("auth"))])
def login(req: Login, db: Db, response: Response) -> dict:
    user = db.scalar(select(m.UserProfile).where(m.UserProfile.email == req.email.lower()))
    # Verify against a dummy hash when the account is unknown so timing does not reveal which e-mails exist.
    ok = verify_password(req.password, user.password_hash if user else "scrypt$14$8$1$00$00")
    if user is None or not ok or not user.is_active:
        audit(db, None, "user.login_failed")
        db.commit()
        raise HTTPException(401, "Incorrect e-mail or password")
    token, csrf = create_session(db, user)
    audit(db, None, "user.login", f"user:{user.id}")
    db.commit()
    _set_cookie(response, token)
    return {"authenticated": True, "id": user.id, "email": user.email, "display_name": user.display_name, "role": user.role, "csrf_token": csrf}


@router.post("/auth/logout", tags=["account"])
def logout(who: Who, db: Db, response: Response) -> dict:
    if who.session is not None:
        db.delete(who.session)
        db.commit()
    response.delete_cookie(COOKIE, path="/")
    return {"authenticated": False}


@router.get("/auth/me", tags=["account"])
def me(who: Who) -> dict:
    return _me(who)


@router.delete("/me", tags=["account"])
def delete_account(who: User, db: Db, response: Response) -> dict:
    """Delete the account and everything owned by it (assessments, collections, bookmarks, sessions)."""
    uid = who.id
    db.execute(delete(m.SavedView).where(m.SavedView.user_id == uid))   # published collections carry the user's own notes
    db.delete(who.user)
    audit(db, None, "user.delete", f"user:{uid}")
    db.commit()
    response.delete_cookie(COOKIE, path="/")
    return {"deleted": True}


# ----------------------------------------------------------------------------- learning progress
class ProgressIn(BaseModel):
    lessons_done: list[str] = Field(default_factory=list, max_length=40)
    score: int | None = Field(None, ge=0, le=100)


def _progress_out(p: m.LearningProgress) -> dict:
    return {"course": p.course_slug, "lessons_done": p.lessons_done, "best_score": p.best_score, "updated_at": p.updated_at.isoformat()}


@router.get("/me/progress", tags=["account"])
def my_progress(who: User, db: Db) -> dict:
    return {"items": [_progress_out(p) for p in db.scalars(select(m.LearningProgress).where(m.LearningProgress.user_id == who.id))]}


@router.put("/me/progress/{course}", tags=["account"])
def save_progress(course: str, req: ProgressIn, who: User, db: Db) -> dict:
    rec = db.scalar(select(m.LearningCourse).where(m.LearningCourse.slug == course, public_filter(m.LearningCourse)))
    if rec is None:
        raise HTTPException(404, "Unknown course")
    valid = [x.slug for x in rec.modules]
    p = db.scalar(select(m.LearningProgress).where(m.LearningProgress.user_id == who.id, m.LearningProgress.course_slug == course))
    if p is None:
        p = m.LearningProgress(user_id=who.id, course_slug=course, lessons_done=[])
        db.add(p)
    p.lessons_done = [x for x in valid if x in set(req.lessons_done) | set(p.lessons_done)]
    if req.score is not None:
        p.best_score = max(req.score, p.best_score or 0)
    p.updated_at = utcnow()
    db.commit()
    return _progress_out(p)


# ----------------------------------------------------------------------------- assessment
def _template(db) -> m.AssessmentTemplate:
    t = db.scalar(select(m.AssessmentTemplate).where(public_filter(m.AssessmentTemplate)).order_by(m.AssessmentTemplate.id.desc()))
    if t is None:
        raise HTTPException(503, "No assessment template is loaded")
    return t


def _scale(details: dict) -> list[dict]:
    out = []
    for row in details.get("scale") or []:
        lvl, name, desc = [x.strip() for x in row.split("::")]
        out.append({"level": int(lvl), "name": name, "description": desc})
    return out


@router.get("/assessment/template", tags=["assessment"])
def assessment_template(db: Db) -> dict:
    t = _template(db)
    return {"slug": t.slug, "name": t.name, "summary": t.summary, "disclaimer": t.details.get("disclaimer"), "scale": _scale(t.details),
            "domains": t.details.get("domains") or [], "aggregation": t.details.get("aggregation"), "details": {k: v for k, v in t.details.items() if k not in ("domains", "scale", "disclaimer")}}


class ResponseIn(BaseModel):
    question_key: str = Field(..., max_length=120)
    answer_state: Literal["scored", "unknown", "not_applicable"] = "scored"   # an unanswered question is simply left out
    level: int | None = Field(None, ge=0, le=5)                                # 0 is a confirmed absence
    evidence_checked: bool = False
    note: str | None = Field(None, max_length=500)

    @model_validator(mode="after")
    def _level_matches_state(self) -> ResponseIn:
        if (self.answer_state == "scored") != (self.level is not None):
            raise ValueError("a scored answer needs a level from 0 to 5; unknown and not applicable answers have none")
        return self


class ScoreRequest(BaseModel):
    responses: list[ResponseIn] = Field(default_factory=list, max_length=200)


@router.post("/assessment/score", tags=["assessment"], dependencies=[Depends(strict_limit("score", 60))])
def assessment_score(req: ScoreRequest, db: Db) -> dict:
    """Stateless scoring for guest mode. The request body is not stored and not logged."""
    t = _template(db)
    return score(t.details, {r.question_key: r.model_dump() for r in req.responses})


def _require_assessor(who: User) -> User:
    if not (who.role == "organization_assessment_user" or has_role(who.role, "reviewer")):
        raise HTTPException(403, "Saving assessments requires an organization assessment account")
    return who


def _owned(db, who, assessment_id: int) -> m.PrivateAssessment:
    # Ownership is enforced in the query itself: another user's id simply does not exist for this caller.
    a = db.scalar(select(m.PrivateAssessment).where(m.PrivateAssessment.id == assessment_id, m.PrivateAssessment.user_id == who.id))
    if a is None:
        raise HTTPException(404, "Not found")
    return a


def _assessment_out(db, a: m.PrivateAssessment, with_report: bool = True) -> dict:
    responses = {r.question_key: {"question_key": r.question_key, "answer_state": r.answer_state, "level": r.level, "evidence_checked": r.evidence_checked, "note": r.note} for r in a.responses}
    out: dict[str, Any] = {"id": a.id, "title": a.title, "template": a.template_slug, "classification": a.classification,
                           "created_at": a.created_at.isoformat(), "updated_at": a.updated_at.isoformat(), "responses": list(responses.values())}
    if with_report:
        out["report"] = score(_template(db).details, responses)
    return out


class AssessmentIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    responses: list[ResponseIn] = Field(default_factory=list, max_length=200)


@router.get("/assessments", tags=["assessment"])
def my_assessments(who: User, db: Db) -> dict:
    _require_assessor(who)
    rows = db.scalars(select(m.PrivateAssessment).where(m.PrivateAssessment.user_id == who.id).order_by(m.PrivateAssessment.updated_at.desc()))
    return {"items": [{"id": a.id, "title": a.title, "updated_at": a.updated_at.isoformat(),
                       "overall": rep["overall"], "coverage": rep["completion"]["coverage"]}
                      for a in rows for rep in [_assessment_out(db, a)["report"]]]}


def _apply(db, a: m.PrivateAssessment, req: AssessmentIn) -> None:
    db.add(m.AssessmentRevision(assessment_id=a.id, responses=[r.model_dump() for r in req.responses]))
    valid = {p["key"]: d["key"] for d in _template(db).details["domains"] for p in d["practices"]}
    a.title = req.title.strip()
    a.updated_at = utcnow()
    a.responses.clear()
    db.flush()
    for r in req.responses:
        if r.question_key in valid:
            a.responses.append(m.AssessmentResponse(domain=valid[r.question_key], question_key=r.question_key, answer_state=r.answer_state, level=r.level,
                                                    evidence_checked=r.evidence_checked, note=(r.note or "").strip() or None))


@router.post("/assessments", tags=["assessment"])
def create_assessment(req: AssessmentIn, who: User, db: Db) -> dict:
    _require_assessor(who)
    if (db.scalar(select(func.count()).select_from(m.PrivateAssessment).where(m.PrivateAssessment.user_id == who.id)) or 0) >= 50:
        raise HTTPException(409, "Assessment limit reached; delete one first")
    a = m.PrivateAssessment(user_id=who.id, template_slug=_template(db).slug, title=req.title.strip())
    db.add(a)
    db.flush()
    _apply(db, a, req)
    audit(db, who, "assessment.create", f"assessment:{a.id}")  # the audit record never contains responses
    db.commit()
    return _assessment_out(db, a)


@router.get("/assessments/{assessment_id}", tags=["assessment"])
def get_assessment(assessment_id: int, who: User, db: Db) -> dict:
    return _assessment_out(db, _owned(db, who, assessment_id))


@router.put("/assessments/{assessment_id}", tags=["assessment"])
def update_assessment(assessment_id: int, req: AssessmentIn, who: User, db: Db) -> dict:
    a = _owned(db, who, assessment_id)
    _apply(db, a, req)
    audit(db, who, "assessment.update", f"assessment:{a.id}")
    db.commit()
    return _assessment_out(db, a)


@router.get("/assessments/{assessment_id}/history", tags=["assessment"])
def assessment_history(assessment_id: int, who: User, db: Db) -> dict:
    """Every saved version, newest first, scored with the same rules."""
    a = _owned(db, who, assessment_id)
    details = _template(db).details
    rows = db.scalars(select(m.AssessmentRevision).where(m.AssessmentRevision.assessment_id == a.id).order_by(m.AssessmentRevision.id.desc()).limit(50))
    out = []
    for r in rows:
        rep = score(details, {x["question_key"]: x for x in r.responses})
        out.append({"id": r.id, "saved_at": r.saved_at.isoformat(), "overall": rep["overall"], "coverage": rep["completion"]["coverage"], "scored": rep["completion"]["scored"],
                    "unknown": rep["completion"]["unknown"], "domains": [{"key": d["key"], "mean": d["mean"]} for d in rep["domains"]]})
    return {"items": out}


@router.get("/assessments/{assessment_id}/export", tags=["assessment"])
def export_assessment(assessment_id: int, who: User, db: Db) -> Response:
    a = _owned(db, who, assessment_id)
    body = {"notice": "Private assessment export. Store it where your organization allows.", "exported_on": date.today().isoformat(), **_assessment_out(db, a), "history": assessment_history(assessment_id, who, db)["items"]}
    audit(db, who, "assessment.export", f"assessment:{a.id}")
    db.commit()
    return Response(json.dumps(body, indent=1), media_type="application/json", headers={"Content-Disposition": f'attachment; filename="assessment-{a.id}.json"'})


@router.delete("/assessments/{assessment_id}", tags=["assessment"])
def delete_assessment(assessment_id: int, who: User, db: Db) -> dict:
    a = _owned(db, who, assessment_id)
    db.delete(a)
    audit(db, who, "assessment.delete", f"assessment:{assessment_id}")
    db.commit()
    return {"deleted": True}


# ----------------------------------------------------------------------------- shareable public collections
def is_public_path(path: str) -> bool:
    return bool(PUBLIC_PATH.match(path)) and len(path) <= 400


class CollectionItem(BaseModel):
    path: str = Field(..., max_length=400)
    title: str = Field(..., min_length=1, max_length=200)
    note: str | None = Field(None, max_length=300)


class CollectionIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    description: str | None = Field(None, max_length=500)
    items: list[CollectionItem] = Field(..., min_length=1, max_length=40)


@router.post("/collections", tags=["sharing"], dependencies=[Depends(strict_limit("share", 20))])
def create_collection(req: CollectionIn, who: User, db: Db) -> dict:
    bad = [i.path for i in req.items if not is_public_path(i.path)]
    if bad:
        raise HTTPException(422, f"These paths cannot be shared publicly: {', '.join(bad[:5])}")
    token = secrets.token_urlsafe(12)
    db.add(m.SavedView(token=token, user_id=who.id, title=req.title.strip(), description=(req.description or "").strip() or None,
                       items=[i.model_dump() for i in req.items]))
    audit(db, who, "collection.create", f"collection:{token}", items=len(req.items))
    db.commit()
    return {"token": token, "path": f"/collections/{token}"}


@router.get("/collections/mine", tags=["sharing"])
def my_collections(who: User, db: Db) -> dict:
    rows = db.scalars(select(m.SavedView).where(m.SavedView.user_id == who.id).order_by(m.SavedView.id.desc()))
    return {"items": [{"token": v.token, "title": v.title, "items": len(v.items), "created_at": v.created_at.isoformat()} for v in rows]}


@router.get("/collections/{token}", tags=["sharing"])
def get_collection(token: str, db: Db) -> dict:
    v = db.scalar(select(m.SavedView).where(m.SavedView.token == token))
    if v is None:
        raise HTTPException(404, "Not found")
    return {"token": v.token, "title": v.title, "description": v.description, "created_at": v.created_at.isoformat(),
            "items": [i for i in v.items if is_public_path(i.get("path", ""))]}


@router.delete("/collections/{token}", tags=["sharing"])
def delete_collection(token: str, who: User, db: Db) -> dict:
    n = db.execute(delete(m.SavedView).where(m.SavedView.token == token, m.SavedView.user_id == who.id)).rowcount
    if n:
        audit(db, who, "collection.delete", f"collection:{token}")
    db.commit()
    if not n:
        raise HTTPException(404, "Not found")
    return {"deleted": True}


# ----------------------------------------------------------------------------- administration (roles, queue, publishing, audit)
@router.get("/admin/review", tags=["administration"])
def review_queue(db: Db, who: Principal = Depends(require_role("reviewer"))) -> dict:
    items = []
    for it in db.scalars(select(m.ReviewItem).order_by(m.ReviewItem.state.desc(), m.ReviewItem.id.desc()).limit(100)):
        quality = None
        if it.item_type == "dataset_version":
            v = db.get(m.DatasetVersion, int(it.item_ref))
            quality = v.quality_report if v else None
        items.append({"id": it.id, "type": it.item_type, "ref": it.item_ref, "title": it.title, "state": it.state,
                      "submitted_at": it.submitted_at.isoformat(), "decided_at": it.decided_at.isoformat() if it.decided_at else None,
                      "notes": it.notes, "quality": quality})
    return {"items": items, "can_publish": has_role(who.role, "administrator")}


def _editorial(fn):
    try:
        return fn()
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    except WorkflowError as exc:
        raise HTTPException(409, str(exc)) from exc


@router.get("/admin/content", tags=["administration"])
def content_workflow(db: Db, table: str | None = None, state: str | None = None, who: Principal = Depends(require_role("reviewer"))) -> dict:
    items, counts = [], {}
    for name, ct in CONTENT_TYPES.items():
        for r in db.scalars(select(ct.model).order_by(ct.model.name)):
            key = "retracted" if r.status == "archived" else r.review_state if r.status == "published" else r.status
            counts[key] = counts.get(key, 0) + 1
            if (table and table != name) or (state and state != key):
                continue
            items.append({"table": name, "type_label": ct.label, "slug": r.slug, "name": r.name, "summary": r.summary, "status": r.status, "review_state": r.review_state, "classification": r.classification,
                          "route": ct.route_for(r), "next": [t for t in ("draft", "validated", "reviewed", "approved", "published", "archived") if can_transition(r.status, t) and has_role(who.role, required_role(t))]})
    return {"items": items[:400], "total": len(items), "counts": counts, "tables": [{"table": k, "label": v.label} for k, v in CONTENT_TYPES.items()]}


class ContentAction(BaseModel):
    action: Literal["transition", "confirm_review", "correct"]
    target: str | None = Field(None, max_length=20)
    summary: str | None = Field(None, min_length=10, max_length=2000)
    reason: str = Field(..., min_length=5, max_length=1000)


@router.post("/admin/content/{table}/{slug}", tags=["administration"])
def content_action(table: str, slug: str, req: ContentAction, db: Db, who: Principal = Depends(require_role("reviewer"))) -> dict:
    if req.action == "confirm_review":
        rec = _editorial(lambda: editorial.confirm_review(db, table, slug, req.reason, who.id, who.role))
    elif req.action == "correct":
        if not req.summary:
            raise HTTPException(422, "A correction needs the new summary")
        rec = _editorial(lambda: editorial.correct(db, table, slug, req.summary, req.reason, who.id, who.role))
    else:
        rec = _editorial(lambda: editorial.move(db, table, slug, req.target or "", req.reason, who.id, who.role))
    db.commit()
    return {"table": table, "slug": slug, "status": rec.status, "review_state": rec.review_state}


@router.get("/admin/ingestion", tags=["administration"])
def ingestion(db: Db, who: Principal = Depends(require_role("reviewer"))) -> dict:
    jobs = [{"id": j.id, "adapter": j.adapter, "dataset": j.dataset_slug, "status": j.status, "started_at": j.started_at.isoformat(), "rows_read": j.rows_read, "rows_loaded": j.rows_loaded,
             "rows_rejected": j.rows_rejected, "message": j.message} for j in db.scalars(select(m.IngestionJob).order_by(m.IngestionJob.id.desc()).limit(50))]
    editions = [{"id": v.id, "dataset": v.dataset.slug, "name": v.dataset.name, "label": v.version_label, "status": v.status, "retrieved_at": v.retrieved_at.isoformat(), "row_count": v.row_count}
                for v in db.scalars(select(m.DatasetVersion).order_by(m.DatasetVersion.dataset_id, m.DatasetVersion.id.desc()))]
    return {"jobs": jobs, "editions": editions, "note": "Fetching runs from the command line (atlas ingest). This page never contacts a source."}


class Reason(BaseModel):
    reason: str = Field(..., min_length=5, max_length=1000)


@router.post("/admin/editions/{version_id}/retract", tags=["administration"])
def retract_edition(version_id: int, req: Reason, db: Db, who: Principal = Depends(require_role("administrator"))) -> dict:
    v = _editorial(lambda: editorial.rollback_version(db, version_id, req.reason, who.id, who.role))
    db.commit()
    return {"id": v.id, "status": v.status}


class Decision(BaseModel):
    approve: bool
    notes: str | None = Field(None, max_length=1000)


@router.post("/admin/review/{item_id}", tags=["administration"])
def decide(item_id: int, req: Decision, db: Db, who: Principal = Depends(require_role("reviewer"))) -> dict:
    # Publication is an administrator action; reviewers may reject but not publish.
    if req.approve and not has_role(who.role, "administrator"):
        raise HTTPException(403, "Only an administrator can approve for publication")
    item = _editorial(lambda: editorial.decide_review(db, item_id, req.approve, who.id, who.role, req.notes))
    db.commit()
    return {"id": item.id, "state": item.state}


@router.get("/admin/audit", tags=["administration"])
def audit_log(db: Db, who: Principal = Depends(require_role("administrator")), limit: int = 100) -> dict:
    rows = db.scalars(select(m.AuditLog).order_by(m.AuditLog.id.desc()).limit(min(limit, 500)))
    return {"items": [{"id": a.id, "at": a.at.isoformat(), "actor_id": a.actor_id, "actor_role": a.actor_role, "action": a.action, "target": a.target, "detail": a.detail} for a in rows]}


@router.get("/admin/users", tags=["administration"])
def users(db: Db, who: Principal = Depends(require_role("administrator"))) -> dict:
    return {"roles": [r for r in ROLES if r != "public"],
            "items": [{"id": u.id, "email": u.email, "display_name": u.display_name, "role": u.role, "created_at": u.created_at.isoformat()}
                      for u in db.scalars(select(m.UserProfile).order_by(m.UserProfile.id))]}


class RoleChange(BaseModel):
    role: str


@router.put("/admin/users/{user_id}/role", tags=["administration"])
def change_role(user_id: int, req: RoleChange, db: Db, who: Principal = Depends(require_role("administrator"))) -> dict:
    if req.role not in ROLES or req.role == "public":
        raise HTTPException(422, "Unknown role")
    u = db.get(m.UserProfile, user_id)
    if u is None:
        raise HTTPException(404, "Not found")
    if u.id == who.id and req.role != "administrator":
        raise HTTPException(409, "Administrators cannot demote themselves")
    u.role = req.role
    audit(db, who, "user.set_role", f"user:{u.id}", role=req.role)
    db.commit()
    return {"id": u.id, "role": u.role}
