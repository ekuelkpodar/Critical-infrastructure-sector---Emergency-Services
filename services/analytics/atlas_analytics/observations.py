"""Query helpers for statistical observations.

Rules enforced here for every public read:
- only published rows with a public classification (server-side disclosure filter);
- by default only the latest published version of each dataset, so a refresh never silently mixes
  vintages - earlier versions remain queryable by id;
- NULL values are returned as null with their suppression status; they are never coerced to zero.
"""
from __future__ import annotations

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from sector_core import models as m
from sector_core.disclosure import ALLOWED_GEO_LEVELS, public_filter
from sector_emergency_services.arithmetic import change_with_coverage, growth
from sector_emergency_services.config import PER_CAPITA, REPORTER_METRIC, SERIES_BREAKS


def latest_version_ids(session: Session) -> list[int]:
    rows = session.execute(
        select(m.DatasetVersion.dataset_id, m.DatasetVersion.id, m.DatasetVersion.retrieved_at)
        .where(public_filter(m.DatasetVersion)).order_by(m.DatasetVersion.retrieved_at, m.DatasetVersion.id)
    ).all()
    latest: dict[int, int] = {}
    for dataset_id, vid, _ in rows:
        latest[dataset_id] = vid
    return list(latest.values())


def observation_query(session: Session, *, metric: str | None = None, entity_key: str | None = None, region: str | None = None,
                      region_level: str | None = None, period: str | None = None, dataset: str | None = None,
                      version_id: int | None = None, domain: str | None = None):
    q = (select(m.StatisticalObservation).join(m.Metric)
         .join(m.GeographicRegion, m.GeographicRegion.code == m.StatisticalObservation.region_code)
         .join(m.DatasetVersion, m.DatasetVersion.id == m.StatisticalObservation.dataset_version_id)
         .join(m.Dataset, m.Dataset.id == m.DatasetVersion.dataset_id)
         .where(public_filter(m.StatisticalObservation), public_filter(m.DatasetVersion), m.GeographicRegion.level.in_(ALLOWED_GEO_LEVELS)))
    if version_id is not None:
        q = q.where(m.StatisticalObservation.dataset_version_id == version_id)
    else:
        q = q.where(m.StatisticalObservation.dataset_version_id.in_(latest_version_ids(session)))
    if metric:
        q = q.where(m.Metric.slug == metric)
    if domain:
        q = q.where(m.Metric.domain == domain)
    if entity_key:
        q = q.where(m.StatisticalObservation.entity_key == entity_key)
    if region:
        q = q.where(m.StatisticalObservation.region_code == region)
    if region_level:
        q = q.where(m.GeographicRegion.level == region_level)
    if period:
        q = q.where(m.StatisticalObservation.period == period)
    if dataset:
        q = q.where(m.Dataset.slug == dataset)
    return q


_EAGER = (joinedload(m.StatisticalObservation.metric), joinedload(m.StatisticalObservation.source),
          joinedload(m.StatisticalObservation.dataset_version).joinedload(m.DatasetVersion.dataset))


def fetch(session: Session, limit: int | None = None, order: bool = True, **filters: Any) -> list[m.StatisticalObservation]:
    q = observation_query(session, **filters).options(*_EAGER)
    if order:
        q = q.order_by(m.StatisticalObservation.period, m.StatisticalObservation.region_code, m.StatisticalObservation.entity_key)
    if limit:
        q = q.limit(limit)
    return list(session.scalars(q).unique())


def latest(session: Session, metric: str, entity_key: str, region: str = "US", dataset: str | None = None, with_value: bool = True) -> m.StatisticalObservation | None:
    q = observation_query(session, metric=metric, entity_key=entity_key, region=region, dataset=dataset).options(*_EAGER)
    if with_value:
        q = q.where(m.StatisticalObservation.value.is_not(None))
    return session.scalars(q.order_by(m.StatisticalObservation.period.desc()).limit(1)).unique().first()


def region_names(session: Session) -> dict[str, m.GeographicRegion]:
    return {r.code: r for r in session.scalars(select(m.GeographicRegion))}


def provenance(o: m.StatisticalObservation) -> dict[str, Any]:
    v, ds, src, mt = o.dataset_version, o.dataset_version.dataset, o.source, o.metric
    return {
        "metric": {"slug": mt.slug, "name": mt.name, "definition": mt.definition, "unit": mt.unit, "domain": mt.domain,
                   "methodology": mt.methodology, "limitations": mt.limitations},
        "source": {"slug": src.slug, "name": src.name, "publisher": src.publisher, "url": src.url, "license": src.license},
        "dataset": {"slug": ds.slug, "name": ds.name, "methodology": ds.methodology, "limitations": ds.limitations, "coverage": ds.coverage,
                    "update_frequency": ds.update_frequency},
        "version": {"id": v.id, "label": v.version_label, "retrieved_at": v.retrieved_at.isoformat(), "released": v.release_date,
                    "last_verified": v.verified_at.isoformat() if v.verified_at else None, "locator": (v.manifest or {}).get("locator"),
                    "source_url": v.source_url, "checksum": v.checksum, "transformation_version": v.transformation_version, "row_count": v.row_count, "review_state": v.review_state},
    }


def full(o: m.StatisticalObservation, regions: dict[str, m.GeographicRegion] | None = None) -> dict[str, Any]:
    """Observation with complete provenance (definition, value, unit, period, scope, source, verification, methodology, limitations)."""
    r = regions.get(o.region_code) if regions else None
    return {
        "id": o.id, "value": o.value, "unit": o.unit, "period": o.period, "period_type": o.period_type,
        "entity": {"type": o.entity_type, "key": o.entity_key, "label": o.entity_label},
        "region": {"code": o.region_code, "name": r.name if r else o.region_code, "level": r.level if r else None},
        "suppression_status": o.suppression_status, "quality_flag": o.quality_flag, "coverage": o.coverage, "note": o.note,
        "verification_status": o.verification_status, **provenance(o),
    }


def compact(o: m.StatisticalObservation) -> dict[str, Any]:
    return {"metric": o.metric.slug, "entity_key": o.entity_key, "entity_label": o.entity_label, "region": o.region_code, "period": o.period,
            "value": o.value, "unit": o.unit, "suppression_status": o.suppression_status, "quality_flag": o.quality_flag,
            "dataset": o.dataset_version.dataset.slug, "version": o.dataset_version.version_label}


def distinct_dimensions(session: Session) -> list[dict[str, Any]]:
    """Which metric x entity x region-level x period combinations exist (drives filters and the atlas)."""
    q = (select(m.Metric.slug, m.StatisticalObservation.entity_key, func.max(m.StatisticalObservation.entity_label), m.GeographicRegion.level,
                m.StatisticalObservation.period, m.StatisticalObservation.period_type, m.Dataset.slug, func.count())
         .join(m.DatasetVersion, m.DatasetVersion.id == m.StatisticalObservation.dataset_version_id)
         .join(m.Dataset, m.Dataset.id == m.DatasetVersion.dataset_id)
         .join(m.Metric, m.Metric.id == m.StatisticalObservation.metric_id)
         .join(m.GeographicRegion, m.GeographicRegion.code == m.StatisticalObservation.region_code)
         .where(public_filter(m.StatisticalObservation), m.StatisticalObservation.dataset_version_id.in_(latest_version_ids(session)))
         .group_by(m.Metric.slug, m.StatisticalObservation.entity_key, m.GeographicRegion.level, m.StatisticalObservation.period, m.StatisticalObservation.period_type, m.Dataset.slug))
    return [dict(metric=a, entity_key=b, entity_label=c, level=d, period=e, period_type=f, dataset=ds, n=g) for a, b, c, d, e, f, ds, g in session.execute(q)]



# ------------------------------------------------------------------------------------- comparison rules
MEASURE_STATES = {
    "none": "Published value", "suppressed_by_source": "Withheld by the source", "suppressed_by_platform": "Withheld by the Atlas to protect a small group",
    "not_available": "Not available", "unreliable": "Published but flagged as unreliable", "not_applicable": "Not applicable here",
}


def year_of(period: str) -> str:
    """Data year behind a period label: '2022', 'FY2022' and '2026 (Jan-Nov)' all name one year."""
    return period.removeprefix("FY")[:4]


def is_partial(o: m.StatisticalObservation) -> bool:
    return o.period_type == "interval"


def populations(session: Session, period: str) -> dict[str, float]:
    rows = fetch(session, metric="resident-population", entity_key="population:resident", period=year_of(period))
    return {o.region_code: o.value for o in rows if o.value}


def series(session: Session, metric: str, entity_key: str, region: str = "US") -> dict[str, Any] | None:
    """One series with its break, coverage warning and a growth figure that is blocked when it would mislead."""
    rows = fetch(session, metric=metric, entity_key=entity_key, region=region)
    if not rows:
        return None
    brk = SERIES_BREAKS.get(metric)
    full_years = [(o.period, o.value, "after-break" if brk and year_of(o.period) >= brk["at"] else "current") for o in rows if not is_partial(o) and o.suppression_status in ("none", "unreliable")]
    g = growth(full_years)
    warning = None
    rep = REPORTER_METRIC.get(metric)
    if rep:
        counts = {o.period: o.value for o in fetch(session, metric=rep, entity_key=entity_key, region=region)}
        usable = [(p, v) for p, v, _ in full_years if v is not None]
        if len(usable) > 1:
            (p0, v0), (p1, v1) = usable[-2], usable[-1]
            c = change_with_coverage(v0, v1, int(counts[p0]) if counts.get(p0) else None, int(counts[p1]) if counts.get(p1) else None)
            if c["coverage_warning"]:
                warning = c | {"from": p0, "to": p1}
                g = {"value": None, "blocked": True, "reason": c["message"]}
    last = next((o for o in reversed(rows) if not is_partial(o)), rows[-1])
    return {"metric": metric, "name": last.metric.name, "unit": last.unit, "entity": {"key": entity_key, "label": last.entity_label}, "region": region,
            "points": [{"period": o.period, "value": o.value, "suppression_status": o.suppression_status, "quality_flag": o.quality_flag, "partial": is_partial(o), "note": o.note} for o in rows],
            "break": brk, "growth": g, "coverage_warning": warning, "coverage": last.coverage, "provenance": provenance(last)}


def compare(session: Session, a: m.StatisticalObservation, b: m.StatisticalObservation) -> dict[str, Any]:
    """Compare two observations, or say exactly why they cannot be compared."""
    def blocked(reason: str) -> dict[str, Any]:
        return {"allowed": False, "reason": reason, "difference": None, "percent": None, "caveats": []}

    ya, yb = year_of(a.period), year_of(b.period)
    brk = SERIES_BREAKS.get(a.metric.slug)
    if a.metric_id != b.metric_id:
        return blocked(f"These are different measures ({a.metric.name} and {b.metric.name}). Each has its own universe and reporting system, so a difference would have no meaning.")
    if a.unit != b.unit:
        return blocked(f"The units differ ({a.unit} and {b.unit}).")
    if a.entity_key != b.entity_key:
        return blocked("The two selections cover different groups. Read them side by side; the Atlas does not subtract one from the other.")
    if brk and (ya < brk["at"]) != (yb < brk["at"]):
        return blocked(brk["explanation"])
    if is_partial(a) != is_partial(b):
        return blocked("One selection covers part of a year and the other covers a full year.")
    if a.value is None or b.value is None:
        return blocked("At least one value is " + " or ".join(sorted({MEASURE_STATES.get(o.suppression_status, o.suppression_status).lower() for o in (a, b) if o.value is None})) + ". A missing value is not zero.")
    if a.region_code != b.region_code and a.period != b.period:
        return blocked("Change one thing at a time: the areas and the periods both differ.")
    caveats = []
    if a.region_code != b.region_code and a.metric.slug in PER_CAPITA:
        caveats.append("Areas differ in population. Use the per-resident view before comparing them.")
    if a.source_id == b.source_id and a.metric.limitations:
        caveats.append(a.metric.limitations)
    rep = REPORTER_METRIC.get(a.metric.slug)
    if rep and a.period != b.period:
        ca, cb = (fetch(session, metric=rep, entity_key=o.entity_key, region=o.region_code, period=o.period) for o in (a, b))
        c = change_with_coverage(a.value, b.value, int(ca[0].value) if ca and ca[0].value else None, int(cb[0].value) if cb and cb[0].value else None)
        if c["coverage_warning"]:
            return blocked(c["message"])
    diff = b.value - a.value
    return {"allowed": True, "reason": None, "difference": diff, "percent": None if not a.value else round(diff / a.value * 100, 1), "caveats": caveats}


def coverage_table(session: Session) -> list[dict[str, Any]]:
    """How many areas and periods each measure covers, and how many cells are withheld or unavailable."""
    q = (select(m.Metric.slug, m.Metric.name, m.StatisticalObservation.suppression_status, m.GeographicRegion.level, func.count(), func.count(func.distinct(m.StatisticalObservation.region_code)),
                func.min(m.StatisticalObservation.period), func.max(m.StatisticalObservation.period), func.max(m.Dataset.slug), func.max(m.Dataset.name))
         .join(m.Metric, m.Metric.id == m.StatisticalObservation.metric_id).join(m.GeographicRegion, m.GeographicRegion.code == m.StatisticalObservation.region_code)
         .join(m.DatasetVersion, m.DatasetVersion.id == m.StatisticalObservation.dataset_version_id).join(m.Dataset, m.Dataset.id == m.DatasetVersion.dataset_id)
         .where(public_filter(m.StatisticalObservation), m.StatisticalObservation.dataset_version_id.in_(latest_version_ids(session)))
         .group_by(m.Metric.slug, m.Metric.name, m.StatisticalObservation.suppression_status, m.GeographicRegion.level))
    out: dict[str, dict[str, Any]] = {}
    for slug, name, state, level, n, areas, first, last, ds, ds_name in session.execute(q):
        e = out.setdefault(slug, {"metric": slug, "name": name, "dataset": ds, "dataset_name": ds_name, "first": first, "last": last, "cells": 0, "states": {}, "areas": {}})
        e["cells"] += n
        e["states"][state] = e["states"].get(state, 0) + n
        e["areas"][level] = max(e["areas"].get(level, 0), areas)
        e["first"], e["last"] = min(e["first"], first), max(e["last"], last)
    return sorted(out.values(), key=lambda x: x["name"])
