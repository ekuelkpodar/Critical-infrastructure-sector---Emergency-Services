"""Ingestion pipeline core.

Source discovery -> ingestion -> validation -> normalization -> aggregation -> disclosure review ->
entity resolution -> storage -> (review) -> publication.

An adapter downloads from an official source and returns a `Snapshot`: a normalised, already aggregated,
source-faithful extract. Snapshots are written to data/seeds/emergency-services/snapshots/<dataset>/<label>.json so every
load is reproducible offline. Loading a snapshot creates a new immutable dataset version; it never
overwrites earlier versions. Freshly ingested versions are stored as `validated` and placed in the review
queue. Snapshots committed to the repository are loaded as `published` with review_state
`pending_editorial_review`: they were machine-checked against the source, and no person has signed them off.
"""
from __future__ import annotations

import hashlib
import json
import math
import time
from collections import Counter
from datetime import date
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import httpx
import yaml
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from sector_core import models as m
from sector_core.disclosure import ALLOWED_OBSERVATION_ENTITIES
from sector_core.publication import utcnow
from sector_core.settings import REPO_ROOT, get_settings

SUPPRESSION = ("none", "suppressed_by_source", "suppressed_by_platform", "not_available", "unreliable", "not_applicable")
TRANSFORMATION_VERSION = "1.0.0"

NET_AMOUNTS = {"federal-grant-obligations", "public-assistance-obligated"}   # deobligations can make a net amount negative


class SchemaDrift(RuntimeError):
    """The source no longer looks the way the parser expects. The file is quarantined and the last edition stays in use."""


def expect(condition: Any, message: str) -> None:
    if not condition:
        raise SchemaDrift(message)


class ObservationRecord(BaseModel):
    metric: str
    entity_type: str
    entity_key: str
    entity_label: str | None = None
    region_code: str = "US"
    period: str
    period_type: str = "year"
    value: float | None = None
    unit: str
    suppression_status: str = "none"
    quality_flag: str | None = None
    coverage: str | None = None
    note: str | None = None
    verification_status: str = "source_checked"

    @field_validator("value")
    @classmethod
    def _finite(cls, v: float | None) -> float | None:
        if v is not None and not math.isfinite(v):
            raise ValueError("value must be finite")
        return v

    def key(self) -> tuple[str, str, str, str]:
        return (self.metric, self.entity_key, self.region_code, self.period)


class Snapshot(BaseModel):
    dataset: str
    adapter: str
    version_label: str
    retrieved_at: date
    retrieved_time: str | None = None     # UTC time of a live run; absent for editions made before it was recorded
    source_urls: list[str] = Field(default_factory=list)
    raw_checksums: dict[str, str] = Field(default_factory=dict)
    notes: list[str] = Field(default_factory=list)
    records: list[ObservationRecord] = Field(default_factory=list)
    release_date: str | None = None       # when the publisher released the edition (kept apart from the data year)
    locator: str | None = None            # table, sheet, page or endpoint inside the source
    coverage: str | None = None
    transformation_version: str = TRANSFORMATION_VERSION
    extra: dict[str, Any] = Field(default_factory=dict)  # adapter-specific non-observation payload

    def path(self) -> Path:
        return get_settings().seeds_dir / "snapshots" / self.dataset / f"{self.version_label}.json"

    def write(self) -> Path:
        p = self.path()
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(self.model_dump(mode="json", exclude_none=True), indent=None, separators=(",", ":")) + "\n")
        self.write_manifest()
        return p

    def manifest_path(self) -> Path:
        return get_settings().seeds_dir / "manifests" / self.dataset / f"{self.version_label}.json"

    def write_manifest(self) -> Path:
        """A small, readable record of where an edition came from, committed beside it."""
        p = self.manifest_path()
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(self.manifest(self.registered_source()), indent=1) + "\n")
        return p

    def registered_source(self) -> Any:
        """Publisher and terms from the source registry, so the committed manifest stands on its own."""
        reg = yaml.safe_load((get_settings().seeds_dir / "sources.yaml").read_text())
        slug = next((d["source"] for d in reg["datasets"] if d["slug"] == self.dataset), None)
        return next((SimpleNamespace(publisher=x.get("publisher"), license=x.get("license")) for x in reg["sources"] if x["slug"] == slug), None)

    def content_checksum(self) -> str:
        body = json.dumps([r.model_dump(mode="json", exclude_none=True) for r in self.records] or self.extra, sort_keys=True, separators=(",", ":"))
        return hashlib.sha256(body.encode()).hexdigest()

    def manifest(self, source: Any = None) -> dict[str, Any]:
        return {"dataset": self.dataset, "edition": self.version_label, "publisher": getattr(source, "publisher", None), "license": getattr(source, "license", None),
                "urls": self.source_urls, "locator": self.locator, "retrieved_at": self.retrieved_at.isoformat(), "retrieved_time": self.retrieved_time, "released": self.release_date, "coverage": self.coverage,
                "raw_checksums": self.raw_checksums, "content_checksum": self.content_checksum(), "transformation_version": self.transformation_version,
                "record_count": len(self.records) or len(self.extra.get("works") or []), "quality_notes": self.notes, "adapter": self.adapter}

    @classmethod
    def read(cls, path: Path) -> Snapshot:
        return cls.model_validate_json(path.read_text())


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


class RateLimiter:
    """Minimum interval between requests to one host (polite client)."""

    def __init__(self, per_second: float) -> None:
        self.interval = 1.0 / per_second
        self._last = 0.0

    def wait(self) -> None:
        delta = time.monotonic() - self._last
        if delta < self.interval:
            time.sleep(self.interval - delta)
        self._last = time.monotonic()


def http_client(timeout: float = 120.0) -> httpx.Client:
    return httpx.Client(timeout=timeout, follow_redirects=True, headers={"User-Agent": get_settings().http_user_agent})


def request_with_retry(client: httpx.Client, method: str, url: str, *, retries: int = 3, backoff: float = 2.0, **kw) -> httpx.Response:
    last: Exception | None = None
    for attempt in range(retries):
        try:
            r = client.request(method, url, **kw)
            if r.status_code in (429, 500, 502, 503, 504):
                raise httpx.HTTPStatusError(f"retryable status {r.status_code}", request=r.request, response=r)
            r.raise_for_status()
            return r
        except (httpx.TransportError, httpx.HTTPStatusError) as exc:
            last = exc
            if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code not in (429, 500, 502, 503, 504):
                raise
            time.sleep(backoff * (attempt + 1))
    assert last is not None
    raise last


def raw_path(*parts: str) -> Path:
    return get_settings().raw_dir.joinpath(*parts)


def download(client: httpx.Client, url: str, dest: Path) -> Path:
    """Conditional download to data/raw (transient, git-ignored).

    The validators (ETag, Last-Modified) of the last response are stored beside the file and sent back, so an unchanged
    source costs one 304 response. When the source is offline the cached copy is used.
    """
    dest.parent.mkdir(parents=True, exist_ok=True)
    meta = dest.with_suffix(dest.suffix + ".meta.json")
    if dest.exists() and dest.stat().st_size > 0:
        saved = json.loads(meta.read_text()) if meta.exists() else {}
        cond = {k: v for k, v in (("If-None-Match", saved.get("etag")), ("If-Modified-Since", saved.get("last_modified"))) if v}
        if not cond:
            return dest
        try:
            if client.head(url, headers=cond).status_code == 304:
                return dest
        except httpx.TransportError:
            return dest
    for attempt in range(3):
        try:
            with client.stream("GET", url) as r:
                r.raise_for_status()
                tmp = dest.with_suffix(dest.suffix + ".part")
                with tmp.open("wb") as fh:
                    for chunk in r.iter_bytes(1 << 16):
                        fh.write(chunk)
                tmp.rename(dest)
                meta.write_text(json.dumps({"url": url, "etag": r.headers.get("etag"), "last_modified": r.headers.get("last-modified")}))
            return dest
        except httpx.TransportError:
            if attempt == 2:
                raise
            time.sleep(3 * (attempt + 1))
    return dest


# --------------------------------------------------------------------------- validation
def validate_records(session: Session, records: list[ObservationRecord]) -> tuple[list[ObservationRecord], dict]:
    """Schema/domain validation, duplicate detection and a data-quality report."""
    metrics = {x.slug: x for x in session.scalars(select(m.Metric))}
    regions = {x.code for x in session.scalars(select(m.GeographicRegion))}
    seen: set[tuple] = set()
    good: list[ObservationRecord] = []
    rejected: Counter[str] = Counter()
    examples: dict[str, str] = {}

    def reject(reason: str, rec: ObservationRecord) -> None:
        rejected[reason] += 1
        examples.setdefault(reason, "/".join(rec.key()))

    for rec in records:
        if rec.metric not in metrics:
            reject("unknown_metric", rec)
        elif rec.region_code not in regions:
            reject("region_not_permitted", rec)  # includes anything finer than state
        elif rec.entity_type not in ALLOWED_OBSERVATION_ENTITIES:
            reject("entity_type_not_permitted", rec)
        elif rec.suppression_status not in SUPPRESSION:
            reject("bad_suppression_status", rec)
        elif rec.value is None and rec.suppression_status == "none":
            reject("missing_value_without_reason", rec)
        elif rec.value is not None and rec.suppression_status in ("suppressed_by_source", "suppressed_by_platform", "not_available", "not_applicable"):
            reject("suppressed_but_has_value", rec)
        elif rec.value is not None and rec.value < 0 and rec.metric not in NET_AMOUNTS:
            reject("negative_value", rec)
        elif rec.unit != metrics[rec.metric].unit:
            reject("unit_mismatch", rec)
        elif rec.key() in seen:
            reject("duplicate", rec)
        else:
            seen.add(rec.key())
            good.append(rec)

    report = {
        "rows_read": len(records),
        "rows_valid": len(good),
        "rows_rejected": int(sum(rejected.values())),
        "rejections": dict(rejected),
        "rejection_examples": examples,
        "missing_values": sum(1 for r in good if r.value is None),
        "by_metric": dict(Counter(r.metric for r in good)),
        "periods": sorted({r.period for r in good})[:3] + (["..."] if len({r.period for r in good}) > 6 else []) + sorted({r.period for r in good})[-3:],
        "regions": len({r.region_code for r in good}),
    }
    return good, report


def load_snapshot(session: Session, snap: Snapshot, *, publish: bool, snapshot_path: Path | None = None) -> m.DatasetVersion | None:
    """Store a snapshot as a new dataset version. Returns None when that version is already loaded."""
    dataset = session.scalar(select(m.Dataset).where(m.Dataset.slug == snap.dataset))
    if dataset is None:
        raise ValueError(f"dataset {snap.dataset!r} is not in the registry (sources.yaml)")
    existing = session.scalar(select(m.DatasetVersion).where(
        m.DatasetVersion.dataset_id == dataset.id, m.DatasetVersion.version_label == snap.version_label))
    if existing is not None:
        return None

    job = m.IngestionJob(adapter=snap.adapter, dataset_slug=snap.dataset, status="running")
    session.add(job)
    session.flush()
    try:
        good, report = validate_records(session, snap.records)
        report["notes"] = snap.notes
        root = REPO_ROOT
        # A drifted or half-parsed source must not replace a good edition.
        if snap.records and len(good) < 0.9 * len(snap.records):
            raise SchemaDrift(f"{len(snap.records) - len(good)} of {len(snap.records)} rows failed validation: {report['rejections']}")
        version = m.DatasetVersion(
            dataset_id=dataset.id, version_label=snap.version_label, retrieved_at=snap.retrieved_at,
            verified_at=None, release_date=snap.release_date, transformation_version=snap.transformation_version, manifest=snap.manifest(dataset.source),
            source_url="\n".join(snap.source_urls), checksum=snap.content_checksum(),
            snapshot_path=str(snapshot_path.relative_to(root)) if snapshot_path and snapshot_path.is_relative_to(root) else None,
            row_count=len(good), quality_report=report,
            status="published" if publish else "validated", classification="public_statistical",
        )
        session.add(version)
        session.flush()
        metric_ids = {x.slug: x.id for x in session.scalars(select(m.Metric))}
        session.bulk_insert_mappings(m.StatisticalObservation, [
            {
                "metric_id": metric_ids[r.metric], "entity_type": r.entity_type, "entity_key": r.entity_key,
                "entity_label": r.entity_label, "region_code": r.region_code, "period": r.period,
                "period_type": r.period_type, "value": r.value, "unit": r.unit,
                "suppression_status": r.suppression_status, "quality_flag": r.quality_flag, "coverage": r.coverage,
                "note": r.note, "verification_status": r.verification_status if publish else "unverified",
                "dataset_version_id": version.id, "source_id": dataset.source_id,
                "status": "published" if publish else "validated", "classification": "public_statistical",
            } for r in good
        ])
        job.status, job.rows_read, job.rows_loaded = "succeeded", report["rows_read"], len(good)
        job.rows_rejected, job.quality_report, job.finished_at = report["rows_rejected"], report, utcnow()
        if not publish:
            session.add(m.ReviewItem(item_type="dataset_version", item_ref=str(version.id),
                                     title=f"{dataset.name} - version {snap.version_label} ({len(good)} observations)"))
        session.add(m.AuditLog(action="ingestion.load", target=f"dataset_version:{version.id}",
                               detail={"dataset": snap.dataset, "rows": len(good), "published": publish}))
        return version
    except Exception as exc:
        job.status, job.message, job.finished_at = "failed", str(exc)[:2000], utcnow()
        raise


def compare_snapshots(old: Snapshot | None, new: Snapshot) -> dict[str, Any]:
    """Difference report between two editions: added, removed and changed observations."""
    a = {r.key(): r for r in old.records} if old else {}
    b = {r.key(): r for r in new.records}
    changed = [{"key": "/".join(k), "before": a[k].value, "after": b[k].value} for k in a.keys() & b.keys() if (a[k].value, a[k].suppression_status) != (b[k].value, b[k].suppression_status)]
    return {"dataset": new.dataset, "from": old.version_label if old else None, "to": new.version_label, "added": len(b.keys() - a.keys()), "removed": len(a.keys() - b.keys()),
            "changed": len(changed), "unchanged": len(a.keys() & b.keys()) - len(changed), "examples": sorted(changed, key=lambda c: c["key"])[:20]}


def latest_snapshot(dataset: str) -> Snapshot | None:
    files = sorted((get_settings().seeds_dir / "snapshots" / dataset).glob("*.json"))
    return Snapshot.read(files[-1]) if files else None


def quarantine(dataset: str, reason: str) -> Path:
    p = raw_path("quarantine", f"{dataset}-{date.today().isoformat()}.json")
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps({"dataset": dataset, "at": utcnow().isoformat(), "reason": reason, "action": "The last approved edition stays in use."}, indent=1))
    return p
