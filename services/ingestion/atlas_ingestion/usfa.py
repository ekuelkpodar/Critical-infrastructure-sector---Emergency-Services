"""USFA fire statistics page: national estimates and 2024 percentage tables. Estimates are not submitted-record counts."""
from __future__ import annotations

import re
from datetime import date
from html import unescape

from .core import ObservationRecord as Obs
from .core import Snapshot, download, expect, http_client, raw_path, sha256_file

URL = "https://www.usfa.fema.gov/statistics/"
_ROWS = {"Fires": ("fires-estimated", "fires"), "Deaths": ("fire-deaths-estimated", "deaths"), "Injuries": ("fire-injuries-estimated", "injuries")}
COV = "National estimate for fires reported to fire departments. Estimates combine NFIRS data with other sources."

LOSS_NOTE = ("The page does not state the price basis. Its notes give about $23 billion for 2017 while this table shows $28.6 billion, so the table appears to be adjusted for inflation. "
             "Treat the trend with caution.")


def _cells(html: str) -> list[list[str]]:
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", html, re.S)
    return [[unescape(re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<t[hd][^>]*>(.*?)</t[hd]>", r, re.S)] for r in rows]


def parse(html: str) -> list[Obs]:
    tables = [(m.start(), _cells(m.group(0))) for m in re.finditer(r"<table.*?</table>", html, re.S)]
    out: list[Obs] = []

    def add(metric: str, key: str, label: str, year: str, value: float, unit: str, etype: str, note: str | None = None) -> None:
        # NFIRS holds no calendar-year 2026 incidents; a later column here would mean the page changed systems.
        expect(int(year) <= 2025, f"unexpected fire data year {year}")
        out.append(Obs(metric=metric, entity_type=etype, entity_key=key, entity_label=label, period=year, value=value, unit=unit, quality_flag="estimated", coverage=COV, note=note))

    for name, (metric, unit) in _ROWS.items():
        t = next((t for _, t in tables if len(t) == 2 and t[1][0] == name and len(t[0]) == len(t[1])), None)
        expect(t, f"the {name.lower()} table was not found")
        years, vals = t[0][1:], [v.replace(",", "") for v in t[1][1:]]
        expect(len(years) >= 5 and all(re.fullmatch(r"20\d\d", y) for y in years) and all(v.isdigit() for v in vals), f"the {name.lower()} table changed shape")
        for y, v in zip(years, vals):
            add(metric, "discipline:fire-rescue", "Fires reported to fire departments", y, int(v), unit, "discipline")
    loss = next((t for _, t in tables if t and t[0][:2] == ["Year", "Dollar loss"] and len(t) > 5 and t[1][1].isdigit()), None)
    expect(loss, "the dollar-loss table was not found")
    for y, v in loss[1:]:
        add("fire-dollar-loss-estimated", "discipline:fire-rescue", "Fires reported to fire departments", y, int(v), "USD", "discipline", LOSS_NOTE)
    m = re.search(r'id="incidentTypeData">(.*?)</table>', html, re.S)
    expect(m, "the response-type table was not found")
    cap = re.search(r"\((20\d\d)\)", m.group(1))
    expect(cap, "response-type year missing")
    total = 0.0
    for r in _cells(m.group(1)):
        if len(r) == 2 and re.fullmatch(r"[\d.]+", r[1]):
            total += float(r[1])
            add("fire-department-response-share", "response_type:" + re.sub(r"[^a-z]+", "-", r[0].lower()).strip("-"), r[0], cap.group(1), float(r[1]), "percent", "response_type")
    expect(98 <= total <= 102, f"response shares add to {total}")
    return out


def fetch() -> Snapshot:
    today = date.today()
    with http_client() as c:
        p = download(c, URL, raw_path("usfa", f"statistics-{today.isoformat()}.html"))
    html = p.read_text(errors="replace")
    rel = re.search(r"(?:reviewed|updated)[^A-Z]{0,40}([A-Z][a-z]+\.? \d{1,2}, 20\d\d)", html)
    return Snapshot(dataset="usfa-fire-estimates", adapter="usfa", version_label=today.isoformat(), retrieved_at=today, source_urls=[URL], raw_checksums={"page": sha256_file(p)}, release_date=rel.group(1) if rel else None,
                    locator="National estimates table, dollar-loss table, and incidentTypeData table", coverage="United States, data years shown in the table.", records=parse(html),
                    notes=["National estimates only. State pages give no equivalent table.", "Data years end before the calendar-year 2026 move to NERIS. No NERIS value is loaded."])
