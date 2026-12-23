"""Published reference content: profiles, disciplines, courses, search, research and route resolution."""
from __future__ import annotations

from collections import Counter
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import func, or_, select

from atlas_analytics import observations as obs
from atlas_research.index import get_index
from sector_core import models as m
from sector_core.disclosure import public_filter, scrub
from sector_core.registry import CONTENT_TYPES, PREFIX_TO_TYPE, PROFILE_TABLES
from sector_core.settings import get_settings
from sector_emergency_services.config import CONTINUITY_CONTROLS, DISCIPLINE_GAPS, DISCIPLINE_METRICS

from ..deps import Db

router = APIRouter()
DETAILED_LISTS = ("glossary_terms", "measure_definitions", "concepts", "security_controls")


def source_list(db, slugs: list[str]) -> list[dict]:
    if not slugs:
        return []
    rows = {s.slug: s for s in db.scalars(select(m.Source).where(m.Source.slug.in_(slugs)))}
    return [{"slug": s, "name": rows[s].name, "publisher": rows[s].publisher, "url": rows[s].url or None, "license": rows[s].license} for s in slugs if s in rows]


def list_item(ct, rec) -> dict:
    d = {"slug": rec.slug, "name": rec.name, "category": rec.category, "summary": rec.summary, "route": ct.route_for(rec), "classification": rec.classification,
         "review_state": rec.review_state, "last_verified": rec.last_verified.isoformat() if rec.last_verified else None, "disciplines": (rec.extra or {}).get("disciplines") or []}
    for col in ct.columns:
        d[col] = getattr(rec, col)
    if ct.table in DETAILED_LISTS:
        d["details"] = rec.details or {}
    if ct.table == "learning_courses":
        d.update(lessons=len(rec.modules), questions=len(rec.quizzes), duration=(rec.details or {}).get("duration"), audience=(rec.details or {}).get("audience"),
                 objective=(rec.details or {}).get("objective"))
    if ct.table == "organizations":
        d["parent"] = rec.parent_slug
    return d


def _type(table: str):
    ct = CONTENT_TYPES.get(table)
    if ct is None:
        raise HTTPException(404, "Unknown content type")
    return ct


@router.get("/site", tags=["content"])
def site(db: Db) -> dict:
    """Counts and preview state shown in the page frame."""
    counts = {t: db.scalar(select(func.count()).select_from(ct.model).where(public_filter(ct.model))) or 0 for t, ct in CONTENT_TYPES.items()}
    reviewed = sum(db.scalar(select(func.count()).select_from(ct.model).where(public_filter(ct.model), ct.model.review_state == "human_reviewed")) or 0 for ct in CONTENT_TYPES.values())
    return {"local_preview": get_settings().local_preview, "counts": counts, "records": sum(counts.values()), "human_reviewed": reviewed,
            "profiles": sum(counts[t] for t in PROFILE_TABLES)}


@router.get("/content/{table}", tags=["content"])
def list_content(table: str, db: Db, q: str | None = Query(None, max_length=120), category: str | None = None, module: str | None = None,
                 doc_type: str | None = None, kind: str | None = None, track: str | None = None, discipline: str | None = None) -> dict:
    ct = _type(table)
    everything = list(db.scalars(select(ct.model).where(public_filter(ct.model)).order_by(ct.model.id)))
    rows = everything
    for attr, value in (("category", category), ("module", module), ("doc_type", doc_type), ("kind", kind), ("track", track)):
        if value and hasattr(ct.model, attr):
            rows = [r for r in rows if getattr(r, attr) == value]
    if discipline:
        rows = [r for r in rows if discipline in ((r.extra or {}).get("disciplines") or [])]
    if q:
        ql = q.lower()
        rows = [r for r in rows if ql in r.name.lower() or ql in (r.summary or "").lower()]
    cats = Counter(r.category for r in everything if r.category)
    return scrub({"type": table, "label": ct.label, "count": len(rows), "categories": [{"name": k, "count": v} for k, v in cats.items()], "items": [list_item(ct, r) for r in rows]})


def related_records(db, key: str) -> list[dict]:
    """Links come from the graph in both directions, so each one resolves to a public record. Citations are listed separately."""
    edges = list(db.scalars(select(m.KnowledgeGraphEdge).where(or_(m.KnowledgeGraphEdge.source_key == key, m.KnowledgeGraphEdge.target_key == key), public_filter(m.KnowledgeGraphEdge))))
    keys = [e.target_key if e.source_key == key else e.source_key for e in edges]
    nodes = {n.key: n for n in db.scalars(select(m.KnowledgeGraphNode).where(m.KnowledgeGraphNode.key.in_(keys), public_filter(m.KnowledgeGraphNode)))}
    out, seen = [], set()
    for e, other in zip(edges, keys):
        n = nodes.get(other)
        if n is None or n.type == "Evidence" or other in seen:
            continue
        seen.add(other)
        out.append({"key": other, "prefix": other.split(":")[0], "label": n.label, "type": n.type, "route": n.route, "rel": e.rel_type, "direction": "out" if e.source_key == key else "in",
                    "confidence": e.confidence, "link_kind": e.link_kind})
    return out


@router.get("/content/{table}/{slug}", tags=["content"])
def get_content(table: str, slug: str, db: Db) -> dict:
    ct = _type(table)
    rec = db.scalar(select(ct.model).where(ct.model.slug == slug, public_filter(ct.model)))
    if rec is None:
        raise HTTPException(404, "Not found")
    key = f"{ct.prefix}:{slug}"
    out: dict[str, Any] = list_item(ct, rec) | {"key": key, "type": table, "type_label": ct.label, "details": rec.details or {}, "sources": source_list(db, rec.source_refs or []),
                                                "related": related_records(db, key), "corrections": (rec.extra or {}).get("corrections") or []}
    if table == "regulatory_documents":
        out["versions"] = [{"label": v.label, "date": v.date, "change_summary": v.change_summary} for v in rec.versions]
    elif table == "case_studies":
        out["lessons"] = [{"lesson": x.lesson, "kind": x.kind, "evidence_status": x.evidence_status} for x in rec.lessons]
    elif table == "learning_courses":
        out["modules"] = [{"slug": x.slug, "title": x.title, "body": x.body, "key_terms": x.key_terms, "see_also": x.see_also} for x in rec.modules]
        out["quiz"] = [{"id": x.id, "question": x.question, "options": x.options} for x in rec.quizzes]  # answers are checked on the server
    return scrub(out)


@router.post("/courses/{slug}/check", tags=["content"])
def check_quiz(slug: str, answers: dict[str, int], db: Db) -> dict:
    """Score a quiz attempt. Nothing is stored here; signed-in progress uses /me/progress."""
    course = db.scalar(select(m.LearningCourse).where(m.LearningCourse.slug == slug, public_filter(m.LearningCourse)))
    if course is None:
        raise HTTPException(404, "Not found")
    results, correct = [], 0
    for q in course.quizzes:
        chosen = answers.get(str(q.id))
        ok = chosen == q.answer_index
        correct += ok
        results.append({"id": q.id, "chosen": chosen, "correct": ok, "answer_index": q.answer_index, "explanation": q.explanation})
    total = len(course.quizzes)
    return {"course": slug, "correct": correct, "total": total, "passed": total > 0 and correct / total >= 0.7, "results": results,
            "note": "Learning feedback only. This is not a certification, licence or professional qualification."}


@router.get("/disciplines/{slug}/dashboard", tags=["content"])
def discipline_dashboard(slug: str, db: Db) -> dict:
    record = get_content("disciplines", slug, db)
    keys = [x.member_key for x in db.scalars(select(m.DisciplineMembership).where(m.DisciplineMembership.discipline_slug == slug))]
    members: dict[str, list] = {}
    for key in keys:
        prefix, _, s = key.partition(":")
        ct = PREFIX_TO_TYPE[prefix]
        rec = db.scalar(select(ct.model).where(ct.model.slug == s, public_filter(ct.model)))
        if rec is not None:
            members.setdefault(ct.table, []).append(list_item(ct, rec))
    # Continuity controls apply to every discipline, so they are read by function instead of by membership.
    controls = [list_item(CONTENT_TYPES["security_controls"], c) for c in db.scalars(select(m.SecurityControl).where(public_filter(m.SecurityControl)).order_by(m.SecurityControl.id))
                if c.slug in CONTINUITY_CONTROLS]
    # Terms linked in the graph to the discipline or its members, the most connected first.
    hub = {f"discipline:{slug}", *keys}
    hits = Counter(term for e in db.scalars(select(m.KnowledgeGraphEdge).where(public_filter(m.KnowledgeGraphEdge), or_(m.KnowledgeGraphEdge.source_key.like("term:%"), m.KnowledgeGraphEdge.target_key.like("term:%"))))
                   for term, other in ((e.source_key, e.target_key), (e.target_key, e.source_key)) if term.startswith("term:") and other in hub)
    top = [k.split(":")[1] for k, _ in sorted(hits.items(), key=lambda kv: (-kv[1], kv[0]))[:12]]
    terms = [list_item(CONTENT_TYPES["glossary_terms"], t) for t in db.scalars(select(m.GlossaryTerm).where(public_filter(m.GlossaryTerm), m.GlossaryTerm.slug.in_(top)).order_by(m.GlossaryTerm.name))]
    return {"record": record, "members": members, "continuity": controls, "terms": terms, "gap": DISCIPLINE_GAPS.get(slug),
            "series": [x for x in (obs.series(db, metric, entity) for metric, entity in DISCIPLINE_METRICS.get(slug, ())) if x]}


@router.get("/search", tags=["search"])
def search(db: Db, q: str = Query(..., min_length=1, max_length=120), limit: int = Query(20, ge=1, le=50), types: str | None = None) -> dict:
    hits = get_index(db).search(q, limit=limit, types=set(types.split(",")) if types else None)
    return {"query": q, "count": len(hits), "results": [{"key": d.key, "type": d.type, "type_label": d.type_label, "title": d.title, "summary": d.summary[:260], "route": d.route,
                                                         "score": round(s, 4)} for d, s in hits]}


def _paper(p: m.ResearchPublication) -> dict:
    return {"id": p.openalex_id, "title": p.title, "year": p.year, "venue": p.venue, "authors": p.authors, "cited_by_count": p.cited_by_count, "topics": p.topics, "type": p.work_type,
            "is_open_access": p.is_open_access, "license": p.license, "url": p.url, "doi": p.doi, "theme": p.theme, "peer_review_status": p.peer_review_status, "evidence_class": p.evidence_class,
            "correction_status": "Checked on retrieval; works marked as retracted are excluded." , "openalex_url": f"https://openalex.org/{p.openalex_id}"}


@router.get("/research", tags=["research"])
def research(db: Db, q: str | None = Query(None, max_length=160), theme: str | None = None, year_from: int | None = None, work_type: str | None = None, open_access: bool | None = None,
             limit: int = Query(60, ge=1, le=200)) -> dict:
    query = select(m.ResearchPublication).where(public_filter(m.ResearchPublication), m.ResearchPublication.is_retracted.is_(False))
    if theme:
        query = query.where(m.ResearchPublication.theme == theme)
    if year_from:
        query = query.where(m.ResearchPublication.year >= year_from)
    if work_type:
        query = query.where(m.ResearchPublication.work_type == work_type)
    if open_access is not None:
        query = query.where(m.ResearchPublication.is_open_access.is_(open_access))
    if q:
        query = query.where(or_(func.lower(m.ResearchPublication.title).like(f"%{q.lower()}%"), m.ResearchPublication.openalex_id == q))
    rows = list(db.scalars(query.order_by(m.ResearchPublication.cited_by_count.desc()).limit(limit)))
    base = public_filter(m.ResearchPublication)
    retrieved = db.scalar(select(func.max(m.ResearchPublication.retrieved_at)))
    ct = CONTENT_TYPES["regulatory_documents"]
    docs = [list_item(ct, r) | {"sources": source_list(db, r.source_refs or [])} for r in db.scalars(select(ct.model).where(public_filter(ct.model)))]
    sims = [list_item(CONTENT_TYPES["simulation_models"], r) for r in db.scalars(select(m.SimulationModel).where(public_filter(m.SimulationModel)))]
    cases = [list_item(CONTENT_TYPES["case_studies"], r) | {"sources": source_list(db, r.source_refs or [])} for r in db.scalars(select(m.CaseStudy).where(public_filter(m.CaseStudy), m.CaseStudy.kind == "historical"))]
    return {"count": len(rows), "retrieved_at": retrieved.isoformat() if retrieved else None, "items": [_paper(p) for p in rows],
            "themes": [{"name": k, "count": v} for k, v in Counter(db.scalars(select(m.ResearchPublication.theme).where(base))).items() if k],
            "work_types": [{"name": k, "count": v} for k, v in Counter(db.scalars(select(m.ResearchPublication.work_type).where(base))).items() if k],
            "government_evidence": cases, "standards": docs, "synthetic_models": sims, "sources": source_list(db, ["openalex"]),
            "note": "Academic records are bibliographic metadata from OpenAlex, selected by fixed searches and ranked by citations. Inclusion is automated and is not an endorsement. Peer review has not been verified."}


@router.get("/resolve", tags=["search"])
def resolve(db: Db, paths: str = Query(..., max_length=4000)) -> dict:
    """Resolve application paths to public titles and summaries (used by collections and briefs)."""
    wanted = [p.strip() for p in paths.split(",") if p.strip()][:40]
    nodes = {n.route: n for n in db.scalars(select(m.KnowledgeGraphNode).where(m.KnowledgeGraphNode.route.in_(wanted), public_filter(m.KnowledgeGraphNode)))}
    out = []
    for p in wanted:
        n = nodes.get(p)
        item: dict[str, Any] = {"path": p, "found": n is not None}
        if n is not None:
            item.update(title=n.label, type=n.type, summary=n.summary)
            prefix, _, slug = n.key.partition(":")
            ct = PREFIX_TO_TYPE.get(prefix)
            rec = db.scalar(select(ct.model).where(ct.model.slug == slug, public_filter(ct.model))) if ct else None
            if rec is not None:
                item["sources"] = source_list(db, rec.source_refs or [])
        out.append(item)
    return {"items": out}
