"""Statistics, the state atlas, comparison rules and the public evidence register."""
from __future__ import annotations

import csv
import io
from collections import Counter, defaultdict
from typing import Any

from fastapi import APIRouter, HTTPException, Query, Response
from sqlalchemy import select

from atlas_analytics import observations as obs
from sector_core import models as m
from sector_core.disclosure import public_filter
from sector_core.registry import CONTENT_TYPES
from sector_core.settings import get_settings
from sector_emergency_services.arithmetic import ComparisonBlocked, per_capita
from sector_emergency_services.config import (
    BASE_PATH,
    HOME_INDICATORS,
    PER_CAPITA,
    SERIES_BREAKS,
    SHARE_METRICS,
)
from sector_emergency_services.worked import worked_examples

from ..deps import Db
from .content import source_list

router = APIRouter()


def safe_cell(value: Any) -> Any:
    """Spreadsheets run text that starts with = + - @ as a formula. Prefix such text; leave numbers alone."""
    return f"'{value}" if isinstance(value, str) and value[:1] in ("=", "+", "-", "@", "\t", "\r") else value


def to_csv(header: list[str], rows: list[list[Any]]) -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(header)
    w.writerows([[safe_cell(c) for c in r] for r in rows])
    return buf.getvalue()


@router.get("/overview", tags=["statistics"])
def overview(db: Db) -> dict:
    regions = obs.region_names(db)
    sector = db.scalar(select(m.Sector).where(m.Sector.is_primary.is_(True)))
    indicators = []
    for i in HOME_INDICATORS:
        rows = [o for o in obs.fetch(db, metric=i.metric, entity_key=i.entity, region="US") if o.value is not None and not obs.is_partial(o)]
        indicators.append({"id": i.id, "label": i.label, "discipline": i.discipline, "prefix": i.prefix, "note": i.note, "route": f"/statistics?metric={i.metric}&entity={i.entity}",
                           "observation": obs.full(rows[-1], regions) if rows else None})
    disciplines = [{"slug": d.slug, "name": d.name, "summary": d.summary, "route": f"/{d.slug}", "position": d.position}
                   for d in db.scalars(select(m.Discipline).where(public_filter(m.Discipline)).order_by(m.Discipline.position))]
    return {"sector": {"slug": sector.slug, "name": sector.name, "number": sector.number, "description": sector.description, "srma": sector.srma, "sources": source_list(db, ["cisa-ess"])},
            "indicators": indicators, "disciplines": disciplines,
            "note": "Each figure comes from its own source, year and reporting system. They are not combined, and none measures how well any service performs."}


@router.get("/metrics", tags=["statistics"])
def metrics(db: Db) -> dict:
    by: dict[str, dict[str, Any]] = {}
    for d in obs.distinct_dimensions(db):
        e = by.setdefault(d["metric"], {"entities": {}, "levels": set(), "periods": set(), "datasets": set(), "n": 0})
        e["entities"][d["entity_key"]] = d["entity_label"]
        e["levels"].add(d["level"])
        e["periods"].add(d["period"])
        e["datasets"].add(d["dataset"])
        e["n"] += d["n"]
    out = []
    for mt in db.scalars(select(m.Metric).order_by(m.Metric.domain, m.Metric.name)):
        e = by.get(mt.slug)
        out.append({"slug": mt.slug, "name": mt.name, "definition": mt.definition, "unit": mt.unit, "domain": mt.domain, "methodology": mt.methodology, "limitations": mt.limitations,
                    "observations": e["n"] if e else 0, "entities": [{"key": k, "label": v} for k, v in sorted(e["entities"].items())] if e else [],
                    "levels": sorted(e["levels"]) if e else [], "periods": sorted(e["periods"]) if e else [], "datasets": sorted(e["datasets"]) if e else [], "per_capita": PER_CAPITA.get(mt.slug), "share": mt.slug in SHARE_METRICS,
                    "break": SERIES_BREAKS.get(mt.slug)})
    return {"metrics": out, "states": obs.MEASURE_STATES}


CSV_HEADER = ["metric", "metric_definition", "entity_key", "entity_label", "region_code", "region_name", "period", "period_type", "value", "unit", "measure_state", "quality_flag", "coverage", "note",
              "source", "source_url", "dataset", "source_edition", "released", "retrieved_at", "verification", "methodology", "limitations"]


@router.get("/observations", tags=["statistics"])
def observations(db: Db, metric: str | None = None, entity: str | None = None, region: str | None = None, level: str | None = None, period: str | None = None, dataset: str | None = None,
                 domain: str | None = None, version: int | None = None, format: str = Query("json", pattern="^(json|csv)$"), limit: int = Query(2000, ge=1, le=20000)) -> Any:
    rows = obs.fetch(db, limit=limit, metric=metric, entity_key=entity, region=region, region_level=level, period=period, dataset=dataset, domain=domain, version_id=version)
    regions = obs.region_names(db)
    if format == "csv":
        body = []
        for o in rows:
            v, ds = o.dataset_version, o.dataset_version.dataset
            # An empty value means missing or withheld (see measure_state). It is never written as 0.
            value = "" if o.value is None else int(o.value) if o.value == int(o.value) else o.value
            body.append([o.metric.slug, o.metric.definition, o.entity_key, o.entity_label, o.region_code, regions[o.region_code].name, o.period, o.period_type, value, o.unit, o.suppression_status,
                         o.quality_flag or "", o.coverage or "", o.note or "", o.source.name, o.source.url or "", ds.slug, v.version_label, v.release_date or "", v.retrieved_at.isoformat(),
                         o.verification_status, ds.methodology or "", ds.limitations or ""])
        name = "-".join(filter(None, ["atlas", metric, entity.replace(":", "-") if entity else None, period])) or "atlas-observations"
        name = "".join(c for c in name if c.isalnum() or c == "-")
        return Response(to_csv(CSV_HEADER, body), media_type="text/csv; charset=utf-8", headers={"Content-Disposition": f'attachment; filename="{name}.csv"'})
    prov: dict[str, dict] = {}
    for o in rows:
        prov.setdefault(o.dataset_version.dataset.slug, obs.provenance(o) | {"metric": None})
    return {"count": len(rows), "truncated": len(rows) == limit, "rows": [obs.compact(o) | {"region_name": regions[o.region_code].name} for o in rows], "provenance": prov}


@router.get("/observations/{obs_id}", tags=["statistics"])
def observation(obs_id: int, db: Db) -> dict:
    o = db.scalar(select(m.StatisticalObservation).where(m.StatisticalObservation.id == obs_id, public_filter(m.StatisticalObservation)))
    if o is None or o.dataset_version.status != "published":
        raise HTTPException(404, "Not found")
    return obs.full(o, obs.region_names(db))


@router.get("/series", tags=["statistics"])
def series(db: Db, metric: str, entity: str, region: str = "US") -> dict:
    s = obs.series(db, metric, entity, region)
    if s is None:
        raise HTTPException(404, "No published values for this measure, group and area")
    return s | {"region_name": obs.region_names(db)[region].name}


@router.get("/compare", tags=["statistics"])
def compare(db: Db, a: str = Query(..., max_length=300, description="metric|entity|region|period"), b: str = Query(..., max_length=300)) -> dict:
    regions = obs.region_names(db)
    picked = []
    for label, spec in (("a", a), ("b", b)):
        parts = spec.split("|")
        if len(parts) != 4:
            raise HTTPException(422, f"Selection {label} needs a metric, group, area and period separated by |")
        rows = obs.fetch(db, metric=parts[0], entity_key=parts[1], region=parts[2], period=parts[3])
        if not rows:
            brk = SERIES_BREAKS.get(parts[0])
            if brk and parts[3][:4] >= brk["at"]:
                raise HTTPException(409, brk["explanation"])
            raise HTTPException(404, f"Selection {label} has no published value")
        picked.append(rows[0])
    return {"a": obs.full(picked[0], regions), "b": obs.full(picked[1], regions), "result": obs.compare(db, picked[0], picked[1])}


@router.get("/worked-examples", tags=["statistics"])
def examples() -> dict:
    return {"items": worked_examples(), "note": "Fictional numbers, computed by the same functions the Atlas uses for real figures."}


@router.get("/coverage", tags=["data"])
def coverage(db: Db) -> dict:
    return {"items": obs.coverage_table(db), "states": obs.MEASURE_STATES,
            "note": "A count of areas shows where a source publishes a value. It does not show that every local organization in that area reported."}


# ----------------------------------------------------------------------------- state atlas
@router.get("/atlas/options", tags=["atlas"])
def atlas_options(db: Db) -> dict:
    metrics_ = {x.slug: x for x in db.scalars(select(m.Metric))}
    layers: dict[str, dict] = {}
    for d in obs.distinct_dimensions(db):
        if d["level"] != "state":
            continue
        mt = metrics_[d["metric"]]
        layer = layers.setdefault(d["metric"], {"metric": mt.slug, "name": mt.name, "unit": mt.unit, "domain": mt.domain, "definition": mt.definition, "limitations": mt.limitations,
                                                "per_capita": PER_CAPITA.get(mt.slug), "share": mt.slug in SHARE_METRICS, "periods": set(), "entities": {}})
        layer["periods"].add(d["period"])
        layer["entities"][d["entity_key"]] = d["entity_label"]
    out = []
    for layer in layers.values():
        layer["periods"] = sorted(layer["periods"])
        layer["entities"] = [{"key": k, "label": v} for k, v in sorted(layer["entities"].items())]
        out.append(layer)
    regions = [{"code": r.code, "name": r.name, "level": r.level} for r in db.scalars(select(m.GeographicRegion).where(m.GeographicRegion.level.in_(["state", "territory"])).order_by(m.GeographicRegion.name))]
    return {"layers": sorted(out, key=lambda x: (x["domain"], x["name"])), "regions": regions, "geography": "States and the District of Columbia, with territories in the table where a source covers them. The Atlas publishes nothing below state level."}


@router.get("/atlas/data", tags=["atlas"])
def atlas_data(db: Db, metric: str, period: str, entity: str, view: str = Query("absolute", pattern="^(absolute|per_capita|share)$")) -> dict:
    regions = obs.region_names(db)
    data = obs.fetch(db, metric=metric, entity_key=entity, period=period)
    if not data:
        raise HTTPException(404, "No published values for this measure, group and period")
    sample = data[0]
    pops: dict[str, float] = {}
    unit, per, blocked, caveat = sample.unit, PER_CAPITA.get(metric), None, None
    if view == "per_capita":
        if per is None:
            blocked = "This measure is an average, a share or a count that has no meaningful resident denominator."
        else:
            pops = obs.populations(db, period)
            if not pops:
                blocked = f"No resident population estimate for {obs.year_of(period)} is loaded, so the numerator and denominator would cover different years."
            unit = f"{sample.unit} per {'resident' if per == 1 else f'{per:,} residents'}"
            caveat = "Divided by the resident population of the same area and year." + (" The estimate is for 1 July, inside the federal fiscal year." if period.startswith("FY") else "")
    national_row = next((o for o in data if o.region_code == "US"), None)
    if view == "share":
        unit = "percent of the national total"
        if metric not in SHARE_METRICS:
            blocked = "The areas do not add up to the national figure for this measure, so a share would mislead."
        elif national_row is None or not national_row.value:
            blocked = "The national total is not published for this selection."
        caveat = "Each area as a percentage of the published national total."
    rows, national = [], None
    for o in data:
        r = regions[o.region_code]
        value, state = o.value, o.suppression_status
        if blocked:
            value, state = None, "not_applicable"
        elif view == "per_capita" and value is not None:
            pop = pops.get(o.region_code)
            if pop is None:
                value, state = None, "not_available"
            else:
                try:
                    value = round(per_capita(value, pop, per=per or 1, event_period=obs.year_of(period), population_period=obs.year_of(period), event_geography=r.code, population_geography=r.code)["value"], 2)
                except ComparisonBlocked as exc:  # pragma: no cover - the arguments above always match
                    raise HTTPException(409, str(exc)) from exc
        elif view == "share" and value is not None:
            value = round(value / national_row.value * 100, 2)
        row = {"code": o.region_code, "abbrev": r.abbrev, "name": r.name, "level": r.level, "value": value, "raw_value": o.value, "population": pops.get(o.region_code), "suppression_status": state,
               "quality_flag": o.quality_flag, "detail": o.note}
        if r.level == "nation":
            national = row
        else:
            rows.append(row)
    p = obs.provenance(sample)
    states = Counter(r["suppression_status"] for r in rows)
    return {"metric": p["metric"], "period": period, "entity": {"key": entity, "label": sample.entity_label}, "view": view, "unit": unit, "blocked_reason": blocked, "caveat": caveat, "rows": rows,
            "national": national, "coverage": sample.coverage, "provenance": p, "break": SERIES_BREAKS.get(metric),
            "coverage_panel": {"areas_with_value": sum(1 for r in rows if r["value"] is not None), "areas_listed": len(rows), "states": dict(states)}}


@router.get("/atlas/region/{code}", tags=["atlas"])
def atlas_region(code: str, db: Db) -> dict:
    regions = obs.region_names(db)
    r = regions.get(code)
    if r is None or r.level == "region":
        raise HTTPException(404, "Unknown area")
    by: dict[tuple[str, str], list] = defaultdict(list)
    for o in obs.fetch(db, region=code):
        by[(o.metric.slug, o.entity_key)].append(o)
    items = []
    for rows in by.values():
        last = rows[-1]
        items.append({"latest": obs.full(last, regions), "series": [{"period": x.period, "value": x.value, "suppression_status": x.suppression_status} for x in rows]})
    return {"region": {"code": r.code, "abbrev": r.abbrev, "name": r.name, "level": r.level, "census_region": r.census_region},
            "items": sorted(items, key=lambda x: (x["latest"]["metric"]["domain"], x["latest"]["metric"]["name"], x["latest"]["entity"]["label"] or "")),
            "note": "Blank cells are withheld or unavailable, not zero. State totals do not describe any single community or agency."}


# ----------------------------------------------------------------------------- evidence
PIPELINE = ["Discovery", "Conditional fetch", "Checksum", "Schema validation", "Normalization", "Duplicate handling", "Disclosure review", "Staging", "Approval", "Publication", "Revision or rollback"]


@router.get("/data/registry", tags=["data"])
def registry(db: Db) -> dict:
    datasets = []
    for ds in db.scalars(select(m.Dataset).order_by(m.Dataset.name)):
        versions = [{"id": v.id, "label": v.version_label, "released": v.release_date, "retrieved_at": v.retrieved_at.isoformat(), "last_verified": v.verified_at.isoformat() if v.verified_at else None,
                     "review_state": v.review_state, "row_count": v.row_count, "checksum": v.checksum, "transformation_version": v.transformation_version, "locator": (v.manifest or {}).get("locator"),
                     "coverage": (v.manifest or {}).get("coverage"), "source_urls": (v.source_url or "").split("\n") if v.source_url else [], "snapshot_path": v.snapshot_path,
                     "quality": {k: v.quality_report.get(k) for k in ("rows_read", "rows_valid", "rows_rejected", "rejections", "missing_values", "notes") if k in (v.quality_report or {})}}
                    for v in db.scalars(select(m.DatasetVersion).where(m.DatasetVersion.dataset_id == ds.id, public_filter(m.DatasetVersion)).order_by(m.DatasetVersion.retrieved_at, m.DatasetVersion.id))]
        datasets.append({"slug": ds.slug, "name": ds.name, "description": ds.description, "methodology": ds.methodology, "limitations": ds.limitations, "coverage": ds.coverage,
                         "update_frequency": ds.update_frequency, "source": ds.source.slug, "publisher": ds.source.publisher, "license": ds.source.license, "versions": versions, "loaded": bool(versions)})
    used: Counter[str] = Counter()
    for ct in CONTENT_TYPES.values():
        for refs in db.scalars(select(ct.model.source_refs).where(public_filter(ct.model))):
            used.update(refs or [])
    sources = [{"slug": s.slug, "name": s.name, "publisher": s.publisher, "url": s.url or None, "license": s.license, "access_method": s.access_method, "notes": s.notes,
                "content_records_citing": used.get(s.slug, 0), "datasets": [d["slug"] for d in datasets if d["source"] == s.slug]}
               for s in db.scalars(select(m.Source).order_by(m.Source.publisher, m.Source.name))]
    return {"sources": sources, "datasets": datasets, "pipeline": PIPELINE, "classifications": ["public_educational", "public_statistical", "synthetic", "private_organizational", "restricted", "rejected"],
            "workflow": ["draft", "validated", "reviewed", "approved", "published", "archived"], "disclosure": {"min_cell_size": get_settings().min_cell_size, "finest_geography": "state"}}


@router.get("/revisions", tags=["data"])
def revisions(db: Db) -> dict:
    """Public history of editions, corrections and retractions. Actor identities are left out."""
    items = [{"at": v.retrieved_at.isoformat(), "kind": "Dataset edition", "title": f"{v.dataset.name}: edition {v.version_label}", "detail": f"{v.row_count or 0:,} records loaded.", "route": f"/data?dataset={v.dataset.slug}"}
             for v in db.scalars(select(m.DatasetVersion).where(public_filter(m.DatasetVersion)))]
    for r in db.scalars(select(m.PublicationRevision).order_by(m.PublicationRevision.id.desc()).limit(200)):
        kind = {"archived": "Retraction", "correction": "Correction", "review": "Editorial review"}.get(r.to_status, "Publication" if r.to_status == "published" else None)
        if kind:
            items.append({"at": r.at.date().isoformat(), "kind": kind, "title": r.item_ref, "detail": r.reason or "", "route": None})
    return {"items": sorted(items, key=lambda x: x["at"], reverse=True)}


@router.get("/downloads", tags=["data"])
def downloads(db: Db) -> dict:
    out = [{"title": mt.name, "format": "CSV", "description": mt.definition, "href": f"/api/v1/observations?metric={mt.slug}&format=csv&limit=20000"}
           for mt in db.scalars(select(m.Metric).order_by(m.Metric.name)) if any(True for _ in obs.fetch(db, metric=mt.slug, limit=1))]
    out.append({"title": "Public knowledge graph", "format": "JSON", "description": "Published nodes and links with evidence identifiers and a schema version.", "href": "/api/v1/graph/export"})
    out.append({"title": "Research library metadata", "format": "CSV", "description": "Bibliographic metadata with DOI, type, year and open-access status.", "href": "/api/v1/research/export"})
    return {"items": out, "base": BASE_PATH, "note": "Every file carries its source edition and retrieval date. Text cells that look like formulas are escaped."}


@router.get("/research/export", tags=["research"])
def research_export(db: Db) -> Response:
    rows = [[p.title, "; ".join(p.authors or []), p.year, p.venue, p.work_type, p.doi, p.license, p.is_open_access, p.theme, p.peer_review_status, p.retrieved_at]
            for p in db.scalars(select(m.ResearchPublication).where(public_filter(m.ResearchPublication), m.ResearchPublication.is_retracted.is_(False)).order_by(m.ResearchPublication.title))]
    return Response(to_csv(["title", "authors", "year", "venue", "type", "doi", "license", "open_access", "theme", "peer_review_status", "retrieved_at"], rows), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": 'attachment; filename="atlas-research-library.csv"'})
