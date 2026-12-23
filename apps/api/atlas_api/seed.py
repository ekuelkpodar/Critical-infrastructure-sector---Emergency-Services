"""Load reference content and committed data snapshots into the database (idempotent).

Reference content (YAML under data/seeds and data/synthetic) is the source of truth for encyclopedia-style records, so
those tables are rebuilt on every run. Editorial decisions survive the rebuild: a retracted record stays retracted, and a
record keeps its human review only while its text is unchanged. Statistical dataset versions are append-only: a version that is already
loaded is skipped, and nothing is ever overwritten. User-owned tables are never touched.
"""
from __future__ import annotations

import hashlib
import json
import logging
from datetime import date
from pathlib import Path
from typing import Any

import yaml
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from atlas_ingestion.core import Snapshot, load_snapshot
from atlas_ingestion.regions import CENSUS_REGIONS, STATE_FIPS, TERRITORY_FIPS
from atlas_kg.build import build_graph
from sector_core import models as m
from sector_core.registry import CONTENT_TYPES, MEMBER_TABLES
from sector_core.sectors import SECTOR_CONFIGS, SECTORS
from sector_core.settings import REPO_ROOT, get_settings

log = logging.getLogger("atlas.seed")


def _date(v: Any) -> date | None:
    if isinstance(v, date):
        return v
    if isinstance(v, str) and len(v) >= 10:
        try:
            return date.fromisoformat(v[:10])
        except ValueError:
            return None
    return None


def _s(v: Any) -> str | None:
    return None if v is None else str(v)


def _upsert(session: Session, model: type, slug: str, **values: Any):
    obj = session.scalar(select(model).where(model.slug == slug))
    if obj is None:
        obj = model(slug=slug, **values)
        session.add(obj)
    else:
        for k, v in values.items():
            setattr(obj, k, v)
    return obj


def seed_core(session: Session) -> None:
    cfg = SECTOR_CONFIGS[get_settings().sector]
    for i, (slug, name, srma) in enumerate(SECTORS, start=1):
        primary = slug == cfg.slug
        _upsert(session, m.Sector, slug, number=i, name=name, srma=srma, is_primary=primary,
                description=cfg.description if primary else None, source_refs=["cisa-sectors"])

    def region(code: str, **v: Any) -> None:
        r = session.scalar(select(m.GeographicRegion).where(m.GeographicRegion.code == code))
        if r is None:
            session.add(m.GeographicRegion(code=code, **v))
    region("US", abbrev="US", name="United States", level="nation")
    for r in CENSUS_REGIONS:
        region(f"R-{r}", name=f"{r} (Census region)", level="region", parent_code="US")
    for fips, (ab, name, reg) in STATE_FIPS.items():
        region(fips, abbrev=ab, name=name, level="state", parent_code="US", census_region=reg)
    for fips, (ab, name) in TERRITORY_FIPS.items():
        region(fips, abbrev=ab, name=name, level="territory", parent_code="US")
    session.flush()


def seed_registry(session: Session, extra_sources: list[dict] | None = None) -> None:
    data = yaml.safe_load((get_settings().seeds_dir / "sources.yaml").read_text())
    for s in data["sources"] + (extra_sources or []):
        s = dict(s)
        _upsert(session, m.Source, s.pop("slug"), **{k: s.get(k) for k in ("name", "publisher", "url", "license", "access_method", "notes")})
    session.flush()
    src = {s.slug: s.id for s in session.scalars(select(m.Source))}
    for d in data["datasets"]:
        d = dict(d)
        _upsert(session, m.Dataset, d.pop("slug"), source_id=src[d.pop("source")], **d)
    for mt in data["metrics"]:
        mt = dict(mt)
        _upsert(session, m.Metric, mt.pop("slug"), **mt)
    session.flush()


def _load_content_file(session: Session, path: Path, sector_id: int, report: dict, prior: dict[tuple[str, str], tuple[str, str, str]]) -> None:
    doc = yaml.safe_load(path.read_text())
    ct = CONTENT_TYPES[doc["table"]]
    seen: set[str] = set()
    for item in doc.get("items") or []:
        slug = item["slug"]
        if slug in seen:
            report["warnings"].append(f"{path.name}: duplicate slug {slug} skipped")
            continue
        seen.add(slug)
        digest = hashlib.sha256(json.dumps(item, sort_keys=True, default=str).encode()).hexdigest()
        status, review = "published", "pending_editorial_review"
        old = prior.get((ct.table, slug))
        if old:
            old_status, old_review, old_digest = old
            if old_status != "published":
                status, review = old_status, old_review
            elif old_digest == digest:
                review = old_review
        fictional = ct.table in ("simulation_models", "exercises") or (ct.table == "case_studies" and item.get("kind") == "fictional")
        values: dict[str, Any] = dict(
            sector_id=sector_id, name=item["name"], category=item.get("category"), summary=item.get("summary"), details=item.get("details") or {},
            source_refs=item.get("sources") or [], related=item.get("related") or [], last_verified=_date(item.get("last_verified")), status=status, review_state=review,
            classification=item.get("classification", "synthetic" if fictional else "public_educational"),
            extra={k: item[k] for k in ct.extras if item.get(k) is not None} | {"disciplines": item.get("disciplines") or [], "checksum": digest},
        )
        for col in ct.columns:
            v = item.get(col)
            if col in ("publication_date", "revision_date", "effective_date", "date"):
                v = _s(v)
            if v is not None or col not in ("module", "level", "position", "kind"):
                values[col] = v
        if ct.table == "organizations":
            values["parent_slug"] = item.get("parent")
        obj = ct.model(slug=slug, **values)
        if ct.table == "regulatory_documents":
            obj.versions = [m.RegulatoryVersion(position=i, label=str(v.get("label")), date=_s(v.get("date")), change_summary=v.get("change_summary"))
                            for i, v in enumerate(item.get("versions") or [])]
        elif ct.table == "case_studies":
            obj.lessons = [m.CaseLesson(position=i, lesson=x["lesson"], kind=x.get("kind", "teaching_point"), evidence_status=x.get("evidence_status", "editorial"))
                           for i, x in enumerate(item.get("lessons") or [])]
        elif ct.table == "learning_courses":
            obj.modules = [m.LearningModule(position=i, slug=mod["slug"], title=mod["title"], body=mod.get("body") or [],
                                            key_terms=mod.get("key_terms") or [], see_also=mod.get("see_also") or [])
                           for i, mod in enumerate(item.get("modules") or [])]
            obj.quizzes = [m.Quiz(position=i, question=q["q"], options=q["options"], answer_index=int(q["answer"]), explanation=q.get("explain"))
                           for i, q in enumerate(item.get("quiz") or []) if 0 <= int(q["answer"]) < len(q["options"])]
        session.add(obj)
        report["content"][ct.table] = report["content"].get(ct.table, 0) + 1
    session.flush()


def seed_content(session: Session, report: dict) -> None:
    settings = get_settings()
    sector = session.scalar(select(m.Sector).where(m.Sector.is_primary.is_(True)))
    files = sorted((settings.seeds_dir / "content").glob("*.yaml")) + sorted(settings.synthetic_dir.glob("*.content.yaml"))
    rel = settings.seeds_dir / "relationships.yaml"
    extra_sources: dict[str, dict] = {}
    for f in [*files, *([rel] if rel.exists() else [])]:
        for src in yaml.safe_load(f.read_text()).get("sources") or []:
            extra_sources.setdefault(src["slug"], src)
    seed_registry(session, list(extra_sources.values()))

    # Reference tables are rebuilt from the files (children cascade through the ORM).
    prior = {(ct.table, r.slug): (r.status, r.review_state, (r.extra or {}).get("checksum", "")) for ct in CONTENT_TYPES.values() for r in session.scalars(select(ct.model))}
    for model in (m.KnowledgeGraphEdge, m.KnowledgeGraphNode, m.RegulatoryVersion, m.CaseLesson, m.LearningModule, m.Quiz, m.SectorRelationship, m.DisciplineMembership):
        session.execute(delete(model))
    for ct in CONTENT_TYPES.values():
        session.execute(delete(ct.model))
    session.flush()
    session.expunge_all()
    sector = session.scalar(select(m.Sector).where(m.Sector.is_primary.is_(True)))
    for f in files:
        _load_content_file(session, f, sector.id, report, prior)

    slugs = set(session.scalars(select(m.Discipline.slug)))
    for table in MEMBER_TABLES:
        ct = CONTENT_TYPES[table]
        for rec in session.scalars(select(ct.model)):
            for d in dict.fromkeys(rec.extra.get("disciplines") or []):
                if d in slugs:
                    session.add(m.DisciplineMembership(discipline_slug=d, member_key=f"{ct.prefix}:{rec.slug}"))
                else:
                    report["warnings"].append(f"{table}/{rec.slug}: unknown discipline {d}")

    if rel.exists():
        names = {s.slug: s.name for s in session.scalars(select(m.Sector))}
        for cs in yaml.safe_load(rel.read_text()).get("cross_sector") or []:
            other = cs["sector"]
            if other not in names or other == sector.slug:
                report["warnings"].append(f"relationships.yaml: unknown sector {other}")
                continue
            session.add(m.SectorRelationship(
                kind="cross_sector", from_key=f"sector:{sector.slug}", from_label=names[sector.slug], to_key=f"sector:{other}", to_label=names[other], rel_type="EXCHANGES_WITH",
                exchanged="; ".join((cs.get("provides") or [])[:1] + (cs.get("receives") or [])[:1])[:400], description=cs.get("scope"), confidence=cs.get("confidence", "medium"),
                evidence_status=cs.get("link_kind", "inferred"), source_refs=cs.get("sources") or [],
                details={"sector": other} | {k: cs.get(k) for k in ("strength", "strength_rationale", "provides", "receives", "scope", "uncertainty", "evidence", "continuity_practices", "statistical_note", "link_kind")},
                status="published", classification="public_educational"))
            report["content"]["sector_relationships"] = report["content"].get("sector_relationships", 0) + 1
    session.flush()

    known = {s.slug for s in session.scalars(select(m.Source))}
    for ct in CONTENT_TYPES.values():
        for rec in session.scalars(select(ct.model)):
            bad = [x for x in (rec.source_refs or []) if x not in known]
            if bad:
                report["warnings"].append(f"{ct.table}/{rec.slug}: unknown source slugs {bad} removed")
                rec.source_refs = [x for x in rec.source_refs if x in known]
            if not rec.source_refs:
                report["warnings"].append(f"{ct.table}/{rec.slug}: no source reference")


def seed_statistics(session: Session, report: dict) -> None:
    for p in sorted((get_settings().seeds_dir / "snapshots").glob("*/*.json")):
        snap = Snapshot.read(p)
        if snap.adapter == "openalex":
            report["statistics"][f"openalex:{snap.version_label}"] = apply_openalex(session, snap)
            _ensure_version(session, snap, p)
            continue
        v = load_snapshot(session, snap, publish=True, snapshot_path=p)
        report["statistics"][f"{snap.dataset}:{snap.version_label}"] = "already loaded" if v is None else v.row_count
        if v is not None and v.quality_report.get("rows_rejected"):
            report["warnings"].append(f"{snap.dataset}: {v.quality_report['rows_rejected']} rows rejected {v.quality_report['rejections']}")


def _ensure_version(session: Session, snap: Snapshot, path: Path) -> None:
    ds = session.scalar(select(m.Dataset).where(m.Dataset.slug == snap.dataset))
    if ds is None or session.scalar(select(m.DatasetVersion).where(m.DatasetVersion.dataset_id == ds.id, m.DatasetVersion.version_label == snap.version_label)):
        return
    session.add(m.DatasetVersion(dataset_id=ds.id, version_label=snap.version_label, retrieved_at=snap.retrieved_at, source_url="\n".join(snap.source_urls), row_count=len(snap.extra.get("works") or []),
                                 checksum=snap.content_checksum(), transformation_version=snap.transformation_version, manifest=snap.manifest(ds.source), quality_report={"notes": snap.notes},
                                 snapshot_path=str(path.relative_to(REPO_ROOT)) if path.is_relative_to(REPO_ROOT) else None, status="published", classification="public_educational"))


def apply_openalex(session: Session, snap: Snapshot) -> int:
    n = 0
    for w in snap.extra.get("works") or []:
        if session.scalar(select(m.ResearchPublication).where(m.ResearchPublication.openalex_id == w["openalex_id"])) is None:
            session.add(m.ResearchPublication(**w, retrieved_at=snap.retrieved_at, status="published", classification="public_educational"))
            n += 1
    return n


def run_seed(session: Session) -> dict:
    report: dict = {"content": {}, "statistics": {}, "warnings": []}
    seed_core(session)
    seed_content(session, report)
    seed_statistics(session, report)
    kg = build_graph(session)
    report["graph"] = {"nodes": kg["nodes"], "edges": kg["edges"], "dangling_references": len(kg["dangling"])}
    report["warnings"].extend(f"graph: dropped {d}" for d in kg["dangling"])
    session.add(m.AuditLog(action="seed.run", detail={k: report[k] for k in ("content", "graph")}))
    return report
