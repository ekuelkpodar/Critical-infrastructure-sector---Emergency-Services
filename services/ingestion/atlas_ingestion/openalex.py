"""OpenAlex works metadata for the research library."""
from __future__ import annotations

from datetime import date

from sector_core.settings import get_settings

from .core import RateLimiter, Snapshot, http_client, request_with_retry

API = "https://api.openalex.org/works"
QUERIES = {
    "Emergency communications": "911 emergency call center telecommunicator",
    "Fire and rescue": "fire service volunteer firefighters organization",
    "Emergency medical services": "emergency medical services systems data quality",
    "Emergency management": "emergency management coordination incident command system",
    "Public works and recovery": "disaster debris management infrastructure recovery",
    "Mutual aid and logistics": "humanitarian logistics mutual aid coordination",
    "Responder wellbeing": "first responder mental health wellbeing program",
    "Accessible public information": "disaster risk communication accessibility disability",
    "Records and data quality": "incident reporting system data quality emergency services",
    "Network and queue models": "infrastructure interdependency network resilience model",
}
FIELDS = "id,doi,title,publication_year,cited_by_count,primary_location,authorships,open_access,topics,type,is_retracted"


def parse_work(w: dict, theme: str, query: str) -> dict | None:
    if not w.get("title") or not w.get("id"):
        return None
    loc = w.get("primary_location") or {}
    return {
        "openalex_id": w["id"].rsplit("/", 1)[-1], "doi": w.get("doi"), "title": w["title"], "year": w.get("publication_year"),
        "venue": ((loc.get("source") or {}).get("display_name")), "cited_by_count": w.get("cited_by_count"),
        "authors": [a["author"]["display_name"] for a in (w.get("authorships") or [])[:8] if a.get("author", {}).get("display_name")],
        "topics": [t["display_name"] for t in (w.get("topics") or [])[:3]],
        "is_open_access": (w.get("open_access") or {}).get("is_oa"),
        "url": w.get("doi") or w["id"], "theme": theme, "query": query,
        "work_type": w.get("type"), "license": loc.get("license"), "is_retracted": bool(w.get("is_retracted")),
        # OpenAlex does not state whether a work was peer reviewed, so the Atlas does not guess.
        "peer_review_status": "not_verified", "evidence_class": "academic",
    }


def fetch(per_query: int = 15) -> Snapshot:
    snap = Snapshot(dataset="openalex-emergency-services-works", adapter="openalex", version_label=date.today().isoformat(),
                    retrieved_at=date.today(), source_urls=[API])
    key = get_settings().openalex_api_key
    limiter = RateLimiter(2)
    works: dict[str, dict] = {}
    dois: set[str] = set()
    with http_client(60) as client:
        for theme, q in QUERIES.items():
            limiter.wait()
            params = {"search": q, "per-page": per_query, "select": FIELDS, "sort": "cited_by_count:desc", "filter": "type:article|review,is_retracted:false,from_publication_date:2005-01-01"}
            if key:
                params["api_key"] = key
            try:
                data = request_with_retry(client, "GET", API, params=params, retries=2).json()
            except Exception as exc:  # budget exhausted or network issue: keep what we have, record the gap
                snap.notes.append(f"{theme}: request failed ({type(exc).__name__})")
                continue
            for w in data.get("results", []):
                rec = parse_work(w, theme, q)
                doi = (rec or {}).get("doi")
                if rec and rec["openalex_id"] not in works and (doi is None or doi.lower() not in dois):
                    if doi:
                        dois.add(doi.lower())
                    works[rec["openalex_id"]] = rec
    snap.extra["works"] = list(works.values())
    snap.notes.append("Duplicate DOIs removed. Works marked as retracted by OpenAlex are excluded at retrieval.")
    snap.notes.append("Ranked by citation count within each fixed query; inclusion is automated and not an endorsement.")
    return snap
