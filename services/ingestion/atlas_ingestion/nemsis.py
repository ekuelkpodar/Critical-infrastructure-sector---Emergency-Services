"""NEMSIS monthly activity reports: records submitted to the national EMS database. One record is an activation, not a patient."""
from __future__ import annotations

import re
from datetime import date

from pypdf import PdfReader

from .core import ObservationRecord as Obs
from .core import Snapshot, download, expect, http_client, raw_path, sha256_file

_UP = "https://nemsis.org/wp-content/uploads"
REPORTS = {
    "2023": f"{_UP}/2024/04/NEMSIS-Monthly-Report-December-2023.pdf",
    "2024": f"{_UP}/2025/01/NEMSIS-Activity-Report-December-2024.pdf",
    "2025": f"{_UP}/2026/01/NEMSIS-Activity-Report-December-2025.pdf",
    "2026": f"{_UP}/2026/12/NEMSIS-Activity-Report-November-2026.pdf",
}

HEADLINES = {"total": r"Database \(Total\)\*?", "ytd": r"Year-to-Date Events\*?", "states": r"States/Territories", "agencies": r"Reporting Agencies"}


def parse(text: str, year: str) -> dict[str, int | str]:
    """Read the four headline numbers and the reporting month from the first page."""
    flat = " ".join(text.split())
    m = re.search(rf"\b(JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER) {year}\b", flat, re.I)
    expect(m, f"no reporting month for {year}")
    found = {k: re.search(p + r"\s+([\d,]+)", flat, re.I) for k, p in HEADLINES.items()}
    missing = [k for k, v in found.items() if not v]
    expect(not missing, f"headline figures not found for {year}: {missing}")
    n = {k: int(v.group(1).replace(",", "")) for k, v in found.items()}
    expect(30 <= n["states"] <= 60, f"implausible number of states for {year}: {n['states']}")
    return {"month": m.group(1).title(), **n}


def records(year: str, h: dict[str, int | str]) -> list[Obs]:
    partial = h["month"] != "December"
    cov = f"{h['agencies']:,} agencies in {h['states']} states and territories submitted records. Participation changes from year to year."
    common = dict(entity_type="discipline", entity_key="discipline:emergency-medical-services", entity_label="EMS records submitted to NEMSIS", coverage=cov,
                  period=f"{year} (Jan–{str(h['month'])[:3]})" if partial else year, period_type="interval" if partial else "year", quality_flag="partial year" if partial else None)
    return [Obs(metric="ems-activation-records", value=h["ytd"], unit="records", note="Year-to-date events in the December report." if not partial else "Year to date. Do not compare with a full year.", **common),
            Obs(metric="ems-reporting-agencies", value=h["agencies"], unit="agencies", **common)]


def fetch() -> Snapshot:
    today, out, sums = date.today(), [], {}
    with http_client() as c:
        for year, url in REPORTS.items():
            p = download(c, url, raw_path("nemsis", url.rsplit("/", 1)[1]))
            sums[year] = sha256_file(p)
            out += records(year, parse(PdfReader(p).pages[0].extract_text(), year))
    return Snapshot(dataset="nemsis-activity", adapter="nemsis", version_label=today.isoformat(), retrieved_at=today, source_urls=list(REPORTS.values()), raw_checksums=sums, records=out, release_date="monthly",
                    locator="Page 1 headline figures", coverage="States, territories and agencies that submitted to NEMSIS v3.", notes=["Aggregate headline figures only. No record-level EMS data was requested."])
