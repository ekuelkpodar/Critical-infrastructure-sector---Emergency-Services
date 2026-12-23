"""Census Bureau: public employment (ASPEP), state and local finances, and resident population. Published tables only."""
from __future__ import annotations

import csv
import re
from datetime import date
from pathlib import Path
from typing import Any

import openpyxl

from .core import ObservationRecord as Obs
from .core import Snapshot, download, expect, http_client, raw_path, sha256_file
from .regions import ABBREV_TO_FIPS, NAME_TO_FIPS

W2 = "https://www2.census.gov/programs-surveys"
APES = {y: f"{W2}/apes/datasets/{y}/{y}_state_and_local.xlsx" for y in ("2022", "2023")}
FIN = {"2021": f"{W2}/gov-finances/tables/2021/21slsstab1%20Revised.xlsx", "2022": f"{W2}/gov-finances/tables/2022/22slsstab1.xlsx"}
POP = f"{W2}/popest/datasets/2020-2025/state/totals/NST-EST2025-ALLDATA.csv"

FUNCTIONS = {  # published function name -> entity
    "Police Protection Total": ("function:police", "Police protection"), "Police Protection - Persons with Power of Arrest": ("function:police-arrest", "Police protection, persons with power of arrest"),
    "Fire Protection Total": ("function:fire", "Fire protection"), "Fire Protection - Firefighters": ("function:firefighters", "Fire protection, firefighters"),
    "Highways": ("function:highways", "Highways"), "Sewerage": ("function:sewerage", "Sewerage"), "Solid Waste Management": ("function:solid-waste", "Solid waste management"),
}
SPENDING = {"Police protection": ("function:police", "Police protection"), "Fire protection": ("function:fire", "Fire protection"), "Highways": ("function:highways", "Highways"),
            "Sewerage": ("function:sewerage", "Sewerage"), "Solid waste management": ("function:solid-waste", "Solid waste management")}


def rows_of(path: Path) -> list[tuple[Any, ...]]:
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    return list(wb.worksheets[0].iter_rows(values_only=True))


def parse_apes(rows: list[tuple[Any, ...]], year: str) -> list[Obs]:
    head = next((i for i, r in enumerate(rows) if r and r[0] == "State" and r[1] == "Government Function"), None)
    expect(head is not None, "ASPEP header row not found")
    # Editions differ: a census year has no coefficient-of-variation columns. Columns are found by their stacked heading.
    titles = [" ".join(str(rows[head - k][c]) for k in (3, 2, 1, 0) if rows[head - k][c]) for c in range(len(rows[head]))]
    want = {"fte": "Full-Time Equivalent Employment", "all": "Total Full-Time and Part-Time Employment"}
    cols = {k: next((c for c, t in enumerate(titles) if t == v), None) for k, v in want.items()}
    expect(None not in cols.values(), f"ASPEP column headings changed: {titles}")
    cvs = {k: c + 1 if c + 1 < len(titles) and "Variation" in titles[c + 1] or "CV" in titles[min(c + 1, len(titles) - 1)] else None for k, c in cols.items()}
    out, seen = [], set()
    for r in rows[head + 1:]:
        name = str(r[1] or "").strip()
        if name not in FUNCTIONS or (r[0] != "US" and r[0] not in ABBREV_TO_FIPS):
            continue
        key, label = FUNCTIONS[name]
        reg = "US" if r[0] == "US" else ABBREV_TO_FIPS[r[0]]
        seen.add(reg)
        base = dict(entity_type="function", entity_key=key, entity_label=label, region_code=reg, period=year, coverage="State and local governments combined, March reference month. Federal employment is not included.")
        for metric, k, unit in (("public-employment-fte", "fte", "FTE"), ("public-employment-headcount", "all", "employees")):
            v, c = r[cols[k]], r[cvs[k]] if cvs[k] is not None else None
            if not isinstance(v, (int, float)):
                out.append(Obs(metric=metric, value=None, unit=unit, suppression_status="not_available", note=f"Source shows {v!r}.", **base))
                continue
            weak = isinstance(c, (int, float)) and c >= 30
            out.append(Obs(metric=metric, value=float(v), unit=unit, suppression_status="unreliable" if weak else "none", quality_flag=None if c is None else f"CV {c}%", **base))
    expect(len(seen) == 52, f"expected 52 areas, found {len(seen)}")
    return out


def parse_finance(rows: list[tuple[Any, ...]], year: str) -> list[Obs]:
    names = next((i for i, r in enumerate(rows) if r and r[1] == "Description" and r[2] == "United States Total"), None)
    expect(names is not None, "finance table header changed")
    heads, sub = rows[names], [" ".join(str(rows[names + k][c] or "").strip() for k in (1, 2, 3)) for c in range(len(rows[names]))]
    cols, area = {}, None
    for c in range(2, len(heads)):
        if heads[c]:
            area = "US" if heads[c] == "United States Total" else NAME_TO_FIPS.get(str(heads[c]).strip())
        if area and area not in cols and sub[c].startswith("State & local") and "amount" in sub[c]:
            cols[area] = c
    expect(len(cols) == 52, f"expected 52 areas, found {len(cols)}")
    start = next((i for i, r in enumerate(rows) if str(r[1] or "").strip() == "Direct general expenditure"), None)
    expect(start is not None, "direct general expenditure line missing")
    out, done = [], set()
    for r in rows[start:]:
        label = str(r[1] or "").strip()
        if label in SPENDING and label not in done:
            done.add(label)
            key, name = SPENDING[label]
            for reg, c in cols.items():
                v = r[c]
                ok = isinstance(v, (int, float))
                out.append(Obs(metric="government-direct-expenditure", entity_type="function", entity_key=key, entity_label=name, region_code=reg, period=year, value=float(v) * 1000 if ok else None, unit="USD",
                               suppression_status="none" if ok else "not_available", coverage="State and local governments combined. Direct general expenditure, operating and capital. Fiscal years ending in the survey year."))
    expect(done == set(SPENDING), f"missing lines: {set(SPENDING) - done}")
    return out


def parse_population(lines: list[str]) -> list[Obs]:
    rd = csv.DictReader(lines)
    years = [c[-4:] for c in rd.fieldnames or [] if re.fullmatch(r"POPESTIMATE20\d\d", c)]
    expect(len(years) >= 5, "population columns changed")
    out = []
    for r in rd:
        code = "US" if r["SUMLEV"] == "010" else r["STATE"] if r["SUMLEV"] in ("040", "050") else None
        if code is None or (code != "US" and code not in ABBREV_TO_FIPS.values()):
            continue
        for y in years:
            v = r[f"POPESTIMATE{y}"]
            out.append(Obs(metric="resident-population", entity_type="population", entity_key="population:resident", entity_label="Resident population", region_code=code, period=y,
                           value=int(v) if v.isdigit() else None, unit="people", suppression_status="none" if v.isdigit() else "not_available", quality_flag="estimated", coverage="July 1 estimate."))
    return out


def fetch_employment() -> Snapshot:
    today, obs, sums = date.today(), [], {}
    with http_client() as c:
        for y, url in APES.items():
            p = download(c, url, raw_path("census", f"apes-{y}.xlsx"))
            sums[y] = sha256_file(p)
            obs += parse_apes(rows_of(p), y)
    return Snapshot(dataset="census-public-employment", adapter="census-employment", version_label="2022-2023", retrieved_at=today, source_urls=list(APES.values()), raw_checksums=sums, records=obs, release_date="2023 table: May 2024 (preliminary)",
                    locator="State and local government, by state and by function", coverage="50 states and DC. 2022 is a census of governments; 2023 is a sample survey.",
                    notes=["Summary tables for 2024 and 2025 were not found on the public file server on 2026-12-23. The individual unit files are a sample, so the Atlas does not add them up into state totals."])


def fetch_finance() -> Snapshot:
    today, obs, sums = date.today(), [], {}
    with http_client() as c:
        for y, url in FIN.items():
            p = download(c, url, raw_path("census", f"finance-{y}.xlsx"))
            sums[y] = sha256_file(p)
            obs += parse_finance(rows_of(p), y)
    return Snapshot(dataset="census-government-finance", adapter="census-finance", version_label="2021-2022", retrieved_at=today, source_urls=list(FIN.values()), raw_checksums=sums, records=obs, release_date="See source",
                    locator="Table 1, State and local amounts, direct general expenditure lines", coverage="50 states and DC. 2022 is a census of governments; 2021 is a sample survey.",
                    notes=["Published in thousands of dollars and converted to dollars.", "Summary tables for 2023 and 2024 were not found on the public file server on 2026-12-23."])


def fetch_population() -> Snapshot:
    today = date.today()
    with http_client() as c:
        p = download(c, POP, raw_path("census", "nst-est2025.csv"))
    return Snapshot(dataset="census-population", adapter="census-population", version_label="vintage-2025", retrieved_at=today, source_urls=[POP], raw_checksums={"csv": sha256_file(p)}, release_date="Vintage 2025",
                    locator="POPESTIMATE columns", coverage="United States, states, DC and Puerto Rico.", records=parse_population(p.read_text(encoding="latin-1").splitlines()), notes=["Used only as a denominator with a matching year and area."])
