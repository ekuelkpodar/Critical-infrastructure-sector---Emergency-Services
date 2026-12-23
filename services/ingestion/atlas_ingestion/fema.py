"""OpenFEMA: disaster declarations and obligated public assistance.

The declarations table has one row per designated area. `femaDeclarationString` identifies the declaration, so rows are
reduced to distinct keys before anything is counted. Applicant names are never requested.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import date
from typing import Any

from .core import ObservationRecord as Obs
from .core import RateLimiter, Snapshot, expect, http_client, request_with_retry
from .regions import ABBREV_TO_FIPS

BASE = "https://www.fema.gov/api/open"
DECL = f"{BASE}/v2/DisasterDeclarationsSummaries"
SUMM = f"{BASE}/v1/FemaWebDisasterSummaries"
FIRST_YEAR = 2005
TYPES = {"DR": ("declaration:dr", "Major disaster declarations"), "EM": ("declaration:em", "Emergency declarations"), "FM": ("declaration:fm", "Fire management assistance declarations")}
FIELDS = {"femaDeclarationString", "disasterNumber", "state", "declarationType", "declarationDate", "designatedArea"}
# Freely associated states receive some declarations but are not U.S. states or territories in this atlas.
OTHER_AREAS = {"FM", "MH", "PW"}


def parse_declarations(rows: list[dict[str, Any]], last_year: int) -> tuple[list[Obs], dict[str, Any]]:
    expect(rows and FIELDS <= rows[0].keys(), f"declaration fields changed: {sorted(rows[0].keys()) if rows else 'no rows'}")
    seen: dict[str, tuple[str, str, int]] = {}
    areas: dict[tuple[str, int], set[tuple[str, str]]] = defaultdict(set)
    skipped = 0
    for r in rows:
        year, st, typ = int(r["declarationDate"][:4]), r["state"], r["declarationType"]
        if typ not in TYPES or not FIRST_YEAR <= year <= last_year:
            continue
        if st not in ABBREV_TO_FIPS:
            expect(st in OTHER_AREAS, f"unknown state code {st}")
            skipped += 1
            continue
        fips = ABBREV_TO_FIPS[st]
        seen[r["femaDeclarationString"]] = (fips, typ, year)
        areas[(fips, year)].add((r["femaDeclarationString"], r["designatedArea"]))
        areas[("US", year)].add((r["femaDeclarationString"], r["designatedArea"]))
    counts: dict[tuple[str, str, int], int] = defaultdict(int)
    for fips, typ, year in seen.values():
        for reg in (fips, "US"):
            counts[(reg, typ, year)] += 1
            counts[(reg, "ALL", year)] += 1
    out = []
    regions = ["US", *sorted(set(ABBREV_TO_FIPS.values()))]
    cov = "All declarations in the FEMA registry with a declaration date in the calendar year."
    for year in range(FIRST_YEAR, last_year + 1):
        for reg in regions:
            for typ, (key, label) in (TYPES | {"ALL": ("declaration:all", "All declarations")}).items():
                # The registry is complete, so no declaration is a true zero rather than missing data.
                out.append(Obs(metric="disaster-declarations", entity_type="declaration", entity_key=key, entity_label=label, region_code=reg, period=str(year), value=counts[(reg, typ, year)], unit="declarations", coverage=cov))
            out.append(Obs(metric="declaration-area-associations", entity_type="declaration", entity_key="declaration:all", entity_label="All declarations", region_code=reg, period=str(year), value=len(areas[(reg, year)]), unit="area associations",
                           coverage="Distinct declaration and designated-area pairs."))
    return out, {"rows": len(rows), "distinct": len(seen), "skipped_other_areas": skipped, "state_of": {int(k.split("-")[1]): v for k, v in seen.items() if v[1] in ("DR", "EM")}}


def parse_public_assistance(rows: list[dict[str, Any]], state_of: dict[int, tuple[str, str, int]], first_year: int, last_year: int, as_of: str) -> list[Obs]:
    expect(rows and {"disasterNumber", "totalObligatedAmountPa"} <= rows[0].keys(), "disaster summary fields changed")
    total: dict[tuple[str, int], float] = defaultdict(float)
    for r in rows:
        hit = state_of.get(int(r["disasterNumber"]))
        if hit is None or r["totalObligatedAmountPa"] is None:
            continue
        fips, _, year = hit
        total[(fips, year)] += float(r["totalObligatedAmountPa"])
        total[("US", year)] += float(r["totalObligatedAmountPa"])
    return [Obs(metric="public-assistance-obligated", entity_type="program", entity_key="program:public-assistance", entity_label="FEMA Public Assistance", region_code=reg, period=str(y), value=round(v, 2), unit="USD",
                quality_flag="cumulative", note=f"Obligated to date for declarations made in {y}, as published on {as_of}. Later years are still growing.")
            for (reg, y), v in sorted(total.items()) if first_year <= y <= last_year]


def _all(client, url: str, entity: str, select: str) -> list[dict[str, Any]]:
    limiter, rows, skip = RateLimiter(2), [], 0
    while True:
        limiter.wait()
        page = request_with_retry(client, "GET", url, params={"$select": select, "$top": 10000, "$skip": skip, "$orderby": "id"}).json()
        got = page.get(entity)
        expect(got is not None, f"no {entity} in response")
        rows += got
        if len(got) < 10000:
            return rows
        skip += 10000


def fetch() -> Snapshot:
    today = date.today()
    with http_client() as c:
        decl = _all(c, DECL, "DisasterDeclarationsSummaries", ",".join(sorted(FIELDS)))
        summ = _all(c, SUMM, "FemaWebDisasterSummaries", "disasterNumber,totalObligatedAmountPa")
    last = today.year - 1
    obs, info = parse_declarations(decl, last)
    pa = parse_public_assistance(summ, info["state_of"], 2015, last, today.isoformat())
    return Snapshot(dataset="fema-declarations", adapter="fema", version_label=today.isoformat(), retrieved_at=today, source_urls=[DECL, SUMM], release_date="continuous",
                    locator="femaDeclarationString (distinct key), declarationDate, totalObligatedAmountPa", coverage="Calendar years 2005 onward; states, DC and five territories.",
                    notes=[f"{info['rows']:,} rows reduced to {info['distinct']:,} distinct declarations in scope.", f"{info['skipped_other_areas']} rows for freely associated states were left out.",
                           f"Calendar year {today.year} is incomplete and is not loaded.", "This product uses the FEMA OpenFEMA API but is not endorsed by FEMA."], records=obs + pa)
