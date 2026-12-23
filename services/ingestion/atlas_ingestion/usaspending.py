"""USAspending: prime grant obligations by recipient state for programs that fund emergency services."""
from __future__ import annotations

from datetime import date
from typing import Any

from .core import ObservationRecord as Obs
from .core import RateLimiter, Snapshot, expect, http_client, request_with_retry
from .regions import ABBREV_TO_FIPS

URL = "https://api.usaspending.gov/api/v2/search/spending_by_geography/"
PROGRAMS = {"97.044": ("program:afg", "Assistance to Firefighters Grants (97.044)"), "97.083": ("program:safer", "SAFER grants (97.083)"), "97.042": ("program:empg", "Emergency Management Performance Grants (97.042)"),
            "97.067": ("program:hsgp", "Homeland Security Grant Program (97.067)"), "16.710": ("program:cops", "COPS Office grants (16.710)")}
FISCAL_YEARS = range(2020, 2026)


def parse(body: dict[str, Any], program: str, fy: int) -> list[Obs]:
    expect("results" in body, "USAspending response changed")
    key, label = PROGRAMS[program]
    out, total = [], 0.0
    for r in body["results"]:
        code = ABBREV_TO_FIPS.get(r["shape_code"] or "")
        if code is None:
            continue
        v = float(r["aggregated_amount"])
        total += v
        neg = v < 0
        out.append(Obs(metric="federal-grant-obligations", entity_type="program", entity_key=key, entity_label=label, region_code=code, period=f"FY{fy}", period_type="fiscal", value=round(v, 2), unit="USD",
                       quality_flag="net negative" if neg else None, note="Deobligations exceeded new obligations." if neg else None, coverage="Net prime-award obligations by recipient location. Subawards are not separated."))
    out.append(Obs(metric="federal-grant-obligations", entity_type="program", entity_key=key, entity_label=label, region_code="US", period=f"FY{fy}", period_type="fiscal", value=round(total, 2), unit="USD",
                   coverage="Sum of the states, DC and territories shown. Awards without a state are not included."))
    return out


def fetch() -> Snapshot:
    today, obs, limiter = date.today(), [], RateLimiter(2)
    with http_client() as c:
        for prog in PROGRAMS:
            for fy in FISCAL_YEARS:
                limiter.wait()
                q = {"scope": "recipient_location", "geo_layer": "state", "filters": {"time_period": [{"start_date": f"{fy - 1}-10-01", "end_date": f"{fy}-09-30"}], "award_type_codes": ["02", "03", "04", "05"], "program_numbers": [prog]}}
                obs += parse(request_with_retry(c, "POST", URL, json=q).json(), prog, fy)
    return Snapshot(dataset="usaspending-grants", adapter="usaspending", version_label=today.isoformat(), retrieved_at=today, source_urls=[URL], records=obs, release_date="continuous", locator="spending_by_geography, recipient_location, award types 02-05",
                    coverage="Federal fiscal years 2020-2025; states, DC and territories.", notes=["Obligations are commitments, not outlays.", "A state can pass funds on to local agencies, so recipient location is not the place of use.", "Recipient names were not requested."])
