"""FCC 24-78 (NG911 order): 911 call and spending figures the Commission restates from its Fifteenth Annual 911 Fee Report."""
from __future__ import annotations

from datetime import date

from pypdf import PdfReader

from .core import ObservationRecord as Obs
from .core import Snapshot, download, expect, http_client, raw_path, sha256_file

URL = "https://docs.fcc.gov/public/attachments/FCC-24-78A1_Rcd.pdf"
_PART = "Only states and territories that reported calls by service type. The FCC notes that Delaware, Georgia, Tennessee and the U.S. Virgin Islands did not."
FACTS = (  # (text that must appear in the document, metric, entity, label, value, unit, flag, coverage)
    ("over 217 million calls", "reported-911-calls", "call_type:all", "All 911 calls", 217_000_000, "calls", "rounded: over", "States and territories that answered the FCC fee-report questionnaire."),
    ("21,194,035", "reported-911-calls", "call_type:wireline", "Wireline calls", 21_194_035, "calls", "partial coverage", _PART),
    ("157,999,298", "reported-911-calls", "call_type:wireless", "Wireless calls", 157_999_298, "calls", "partial coverage", _PART),
    ("12,262,577", "reported-911-calls", "call_type:voip", "VoIP calls", 12_262_577, "calls", "partial coverage", _PART),
    ("$512,168,670.94", "ng911-expenditure-reported", "program:ng911", "NG911 programs", 512_168_670.94, "USD", None, "Forty-four states, DC, Guam and Puerto Rico reported spending."),
)


def parse(text: str) -> list[Obs]:
    flat = " ".join(text.split())
    for needle, *_ in FACTS:
        expect(needle in flat or needle.replace(" ", "") in flat.replace(" ", ""), f"{needle!r} is not in the document")
    return [Obs(metric=mt, entity_type="program" if e.startswith("program") else "call_type", entity_key=e, entity_label=lb, period="2022", value=v, unit=u, quality_flag=fl, coverage=cov,
                note="Restated by the FCC in 2024 from its Fifteenth Annual 911 Fee Report.") for _, mt, e, lb, v, u, fl, cov in FACTS]


def fetch() -> Snapshot:
    today = date.today()
    with http_client() as c:
        p = download(c, URL, raw_path("fcc", "FCC-24-78A1.pdf"))
    text = "\n".join(pg.extract_text() for pg in PdfReader(p).pages)
    return Snapshot(dataset="fcc-911-fee-report", adapter="fcc911", version_label="2022-via-fcc-24-78", retrieved_at=today, source_urls=[URL], raw_checksums={"pdf": sha256_file(p)}, records=parse(text), release_date="2024-07",
                    locator="Paragraph 8, footnotes 15, 113 and 572", coverage="Calendar year 2022, national totals of state filings.",
                    notes=["The fee report and the National 911 Annual Report sit on fcc.gov and 911.gov, which refused automated access (HTTP 403) on 2026-12-23. State tables are therefore not loaded.",
                           "Recovery: download the FCC fee report by hand, save it under data/raw/fcc, and add a Table 3 parser to this module."])
