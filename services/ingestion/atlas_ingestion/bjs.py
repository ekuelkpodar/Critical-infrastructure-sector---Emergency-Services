"""BJS Census of State and Local Law Enforcement Agencies, 2018: Table 3 (states) and Figure 2 totals."""
from __future__ import annotations

import re
from datetime import date

from pypdf import PdfReader

from .core import ObservationRecord as Obs
from .core import Snapshot, download, expect, http_client, raw_path, sha256_file
from .regions import NAME_TO_FIPS

URL = "https://bjs.ojp.gov/document/csllea18st.pdf"
COV = "Publicly funded agencies with at least one full-time-equivalent sworn officer. Census with nonresponse adjustment."
METRICS = (("law-enforcement-agencies", "agencies"), ("law-enforcement-full-time-employees", "employees"), ("law-enforcement-sworn-officers", "officers"))
_N = r"([\d,]+)"
# agencies, total employees, per-100,000 rate, sworn officers, per-100,000 rate
_ROW = re.compile(rf"^\s*(U\.S\. total|[A-Z][A-Za-z. ]+?)\s+{_N}\s+{_N}\s+(\d{{2,3}})\s+{_N}\s+(\d{{2,3}})\b", re.M)


def parse_table3(text: str) -> list[Obs]:
    text = re.sub(r"(?<=\d,)\s+(?=\d{3}(?!\d))", "", text)   # the PDF splits some numbers after the comma
    out, seen = [], set()
    num = lambda s: int(s.replace(",", ""))  # noqa: E731
    for m in _ROW.finditer(text):
        name = " ".join(m.group(1).split())
        code = "US" if name == "U.S. total" else NAME_TO_FIPS.get(name)
        if code is None or code in seen:
            continue
        seen.add(code)
        agencies, emp, _, sworn, _ = (num(m.group(i)) for i in range(2, 7))
        expect(sworn < emp, f"{name}: sworn exceeds total")
        for (metric, unit), v in zip(METRICS, (agencies, emp, sworn)):
            out.append(Obs(metric=metric, entity_type="agency_type", entity_key="agency_type:all", entity_label="All state and local law enforcement agencies", region_code=code, period="2018", value=v, unit=unit, coverage=COV))
    expect(len(seen) == 52, f"expected 51 states and a total, found {len(seen)}")
    by = {(o.metric, o.region_code): o.value for o in out}
    for metric, _ in METRICS:   # published detail may miss the total by rounding
        s = sum(v for (mt, r), v in by.items() if mt == metric and r != "US")
        expect(abs(s - by[(metric, "US")]) <= 60, f"{metric}: states add to {s}, total is {by[(metric, 'US')]}")
    return out


HISTORY = {"1996": (921_978, 663_535), "2008": (1_133_915, 765_246)}   # transcribed from Table 2 / Figure 1 text; checked against the PDF at fetch time


def fetch() -> Snapshot:
    today = date.today()
    with http_client() as c:
        p = download(c, URL, raw_path("bjs", "csllea18st.pdf"))
    pages = [pg.extract_text(extraction_mode="layout") for pg in PdfReader(p).pages]
    obs = parse_table3("\n".join(t for t in pages if "by state, 2018" in t))
    everything = "\n".join(pages)
    for year, vals in HISTORY.items():
        for (metric, unit), v in zip(METRICS[1:], vals):
            expect(f"{v:,}" in everything, f"{year} value {v:,} is not in the report")
            obs.append(Obs(metric=metric, entity_type="agency_type", entity_key="agency_type:all", entity_label="All state and local law enforcement agencies", period=year, value=v, unit=unit, coverage=COV))
    return Snapshot(dataset="bjs-csllea", adapter="bjs", version_label="2018-edition", retrieved_at=today, source_urls=[URL], raw_checksums={"pdf": sha256_file(p)}, records=obs, release_date="2022-10",
                    locator="Table 3; employment totals for 1996 and 2008", coverage="50 states and DC.", notes=["Data year 2018, released October 2022. This is the most recent edition found on 2026-12-23."])
