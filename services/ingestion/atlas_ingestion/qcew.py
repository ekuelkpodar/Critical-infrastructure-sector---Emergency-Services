"""BLS Quarterly Census of Employment and Wages: annual averages for three industries. Paid jobs only; volunteers are not counted."""
from __future__ import annotations

import csv
from datetime import date

from .core import ObservationRecord as Obs
from .core import RateLimiter, Snapshot, download, expect, http_client, raw_path, sha256_file
from .regions import STATE_FIPS, TERRITORY_FIPS

YEARS = range(2016, 2026)
SERIES = {  # (industry, ownership code) -> entity
    ("922120", "3"): ("industry:922120-local", "Police protection, local government"), ("922160", "3"): ("industry:922160-local", "Fire protection, local government"),
    ("621910", "5"): ("industry:621910-private", "Ambulance services, private"), ("621910", "3"): ("industry:621910-local", "Ambulance services, local government"),
}
MEASURES = (("covered-establishments", "annual_avg_estabs", "establishments"), ("covered-employment", "annual_avg_emplvl", "jobs"), ("average-annual-pay", "avg_annual_pay", "USD"))
_AREAS = {"US000": "US"} | {f"{f}000": f for f in (*STATE_FIPS, *TERRITORY_FIPS)}


def parse(lines: list[str], industry: str) -> list[Obs]:
    rd = csv.DictReader(lines)
    expect({"area_fips", "own_code", "disclosure_code", "annual_avg_emplvl"} <= set(rd.fieldnames or []), "QCEW columns changed")
    out = []
    for r in rd:
        reg, ent = _AREAS.get(r["area_fips"]), SERIES.get((industry, r["own_code"]))
        if reg is None or ent is None or r["industry_code"] != industry:
            continue        # county and metropolitan rows are discarded here and never stored
        hidden = r["disclosure_code"] == "N"
        for metric, col, unit in MEASURES:
            withheld = hidden and metric != "covered-establishments"
            out.append(Obs(metric=metric, entity_type="industry", entity_key=ent[0], entity_label=ent[1], region_code=reg, period=r["year"], value=None if withheld else float(r[col]), unit=unit,
                           suppression_status="suppressed_by_source" if withheld else "none", coverage="Jobs covered by unemployment insurance, annual average."))
    return out


def protect_complements(obs: list[Obs]) -> tuple[list[Obs], int]:
    """If exactly one state is withheld, the national total minus the others would reveal it. Withhold the national value too."""
    groups: dict[tuple[str, str, str], list[Obs]] = {}
    for o in obs:
        groups.setdefault((o.metric, o.entity_key, o.period), []).append(o)
    out, n = [], 0
    for rows in groups.values():
        hidden = [o for o in rows if o.region_code != "US" and o.suppression_status == "suppressed_by_source"]
        for o in rows:
            if o.region_code == "US" and len(hidden) == 1 and o.unit != "USD":
                o = o.model_copy(update={"value": None, "suppression_status": "suppressed_by_platform", "note": "Withheld by the Atlas because one state is withheld and could otherwise be found by subtraction."})
                n += 1
            out.append(o)
    return out, n


def fetch() -> Snapshot:
    today, obs, sums, urls, limiter = date.today(), [], {}, [], RateLimiter(2)
    with http_client() as c:
        for ind in ("922120", "922160", "621910"):
            for y in YEARS:
                url = f"https://data.bls.gov/cew/data/api/{y}/a/industry/{ind}.csv"
                limiter.wait()
                p = download(c, url, raw_path("qcew", f"{ind}-{y}.csv"))
                urls.append(url)
                sums[f"{ind}-{y}"] = sha256_file(p)
                obs += parse(p.read_text().splitlines(), ind)
    obs, n = protect_complements(obs)
    return Snapshot(dataset="bls-qcew", adapter="qcew", version_label="2016-2025", retrieved_at=today, source_urls=urls, raw_checksums=sums, records=obs, release_date="Annual averages through 2025",
                    locator="Annual averages by industry, ownership codes 3 and 5", coverage="United States, states, DC, Puerto Rico and U.S. Virgin Islands where published.",
                    notes=["Cells marked N by BLS stay withheld.", f"{n} national cells were withheld by the Atlas to stop recovery by subtraction.", "County and metropolitan rows were discarded during parsing."])
