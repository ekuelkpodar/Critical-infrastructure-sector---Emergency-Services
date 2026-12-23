"""Public content, statistics rules, the graph, search and exports over the committed seeds."""
import csv
import io
import json

import pytest
from sqlalchemy import select

from atlas_kg.build import GraphFormatError, from_networkx, to_networkx, validate_export
from sector_core import models as m
from sector_core.db import session_scope
from sector_core.registry import CONTENT_TYPES
from sector_emergency_services.config import HOME_INDICATORS

V = "/api/v1"
DISCIPLINES = ("law-enforcement", "fire-rescue", "emergency-medical-services", "emergency-management", "public-works")


def test_seed_is_clean_and_repeatable(seeded):
    from atlas_api.seed import run_seed
    assert seeded["warnings"] == []
    def counts(s):
        return {t.name: s.execute(select(m.Base.metadata.tables[t.name])).all().__len__() for t in m.Base.metadata.sorted_tables if t.name not in ("audit_logs", "ingestion_jobs")}
    with session_scope() as s:
        before = counts(s)
        assert run_seed(s)["warnings"] == []
        s.flush()
        assert counts(s) == before


def test_no_reference_sector_content_reaches_the_database(seeded):
    with session_scope() as s:
        for ct in CONTENT_TYPES.values():
            for r in s.scalars(select(ct.model)):
                text = json.dumps([r.name, r.summary, r.details]).lower()
                assert "chemical intelligence atlas" not in text and "molecul" not in text, (ct.table, r.slug)
        assert [x.slug for x in s.scalars(select(m.Sector).where(m.Sector.is_primary.is_(True)))] == ["emergency-services"]


def test_content_minimums(client):
    c = client.get(V + "/site").json()["counts"]
    assert c["disciplines"] == 5 and c["services"] >= 20 and c["workforce_roles"] >= 12 and c["archetypes"] >= 10
    assert c["equipment_categories"] + c["technologies"] >= 12 and c["capabilities"] >= 11
    assert c["security_controls"] >= 49 and c["learning_courses"] == 24 and c["simulation_models"] == 8
    cases = client.get(V + "/content/case_studies").json()["items"]
    assert sum(x["kind"] == "historical" for x in cases) >= 12 and sum(x["kind"] != "historical" for x in cases) >= 4
    controls = client.get(V + "/content/security_controls").json()["items"]
    assert len({x["details"]["csf_function"] for x in controls}) == 6


def test_every_public_record_opens_and_no_quiz_answer_leaks(client):
    n = 0
    for table in CONTENT_TYPES:
        for item in client.get(f"{V}/content/{table}").json()["items"]:
            r = client.get(f"{V}/content/{table}/{item['slug']}")
            assert r.status_code == 200, (table, item["slug"])
            assert "answer_index" not in r.text
            n += 1
    assert n > 350


def test_preview_records_are_labelled_and_none_claims_a_human_review(client):
    site = client.get(V + "/site").json()
    assert site["local_preview"] is True and site["human_reviewed"] == 0
    assert {x["review_state"] for x in client.get(V + "/content/services").json()["items"]} == {"pending_editorial_review"}


def test_strict_mode_hides_unreviewed_content(client, monkeypatch):
    from sector_core.settings import get_settings
    monkeypatch.setattr(get_settings(), "local_preview", False)
    assert client.get(V + "/content/services").json()["count"] == 0
    assert client.get(V + "/search?q=mutual+aid").json()["count"] == 0


@pytest.mark.parametrize("slug", DISCIPLINES)
def test_discipline_dashboard_has_every_section(client, slug):
    d = client.get(f"{V}/disciplines/{slug}/dashboard").json()
    for table in ("services", "workforce_roles", "technologies", "case_studies", "learning_courses"):
        assert d["members"].get(table), (slug, table)
    assert len(d["continuity"]) == 7 and d["terms"] and (d["series"] or d["gap"])


def test_services_belong_to_more_than_one_discipline_where_the_model_says_so(client):
    items = {x["slug"]: x["disciplines"] for x in client.get(V + "/content/services").json()["items"]}
    assert {"fire-rescue", "emergency-medical-services"} <= set(items["fire-based-ems"])


# ----------------------------------------------------------------------------- statistics
def test_home_indicators_are_dated_sourced_and_independent(client):
    ind = client.get(V + "/overview").json()["indicators"]
    assert 4 <= len(ind) <= 6 == len(HOME_INDICATORS)
    for i in ind:
        o = i["observation"]
        assert o and o["value"] and o["period"] and o["source"]["url"] and o["coverage"], i["label"]
    assert len({i["observation"]["dataset"]["slug"] for i in ind}) >= 5


def test_no_fire_observation_exists_for_2026_and_growth_never_crosses_the_break(client):
    assert not [r for r in client.get(V + "/observations?domain=fire&limit=20000").json()["rows"] if r["period"] >= "2026"]
    s = client.get(V + "/series?metric=fires-estimated&entity=discipline:fire-rescue").json()
    assert s["break"]["at"] == "2026" and s["points"][-1]["period"] < "2026"
    r = client.get(V + "/compare", params={"a": "fires-estimated|discipline:fire-rescue|US|2024", "b": "fires-estimated|discipline:fire-rescue|US|2026"})
    assert r.status_code == 409 and "NERIS" in r.json()["detail"]


def test_growth_is_blocked_when_reporting_agencies_change(client):
    s = client.get(V + "/series?metric=ems-activation-records&entity=discipline:emergency-medical-services").json()
    if s["coverage_warning"]:
        assert s["growth"]["blocked"] and s["growth"]["value"] is None
    assert any(p["partial"] for p in s["points"])      # the part-year 2026 value is labelled


@pytest.mark.parametrize(("a", "b", "word"), [
    ("law-enforcement-sworn-officers|agency_type:all|US|2018", "resident-population|population:resident|US|2020", "different measures"),
    ("disaster-declarations|declaration:dr|TX|2023", "disaster-declarations|declaration:dr|CA|2024", "one thing at a time"),
    ("disaster-declarations|declaration:dr|TX|2024", "disaster-declarations|declaration:em|TX|2024", "different groups"),
])
def test_incompatible_selections_are_blocked_with_a_reason(client, a, b, word):
    rows = client.get(V + "/metrics").json()["metrics"]
    known = {(x["slug"], e["key"]) for x in rows for e in x["entities"]}
    code = {"TX": "48", "CA": "06"}
    def fix(spec):
        p = spec.split("|")
        p[2] = code.get(p[2], p[2])
        assert (p[0], p[1]) in known, p
        return "|".join(p)
    r = client.get(V + "/compare", params={"a": fix(a), "b": fix(b)})
    assert r.status_code == 200, r.text
    assert r.json()["result"]["allowed"] is False and word in r.json()["result"]["reason"]


def test_per_capita_uses_the_same_area_and_year(client):
    base = {"metric": "disaster-declarations", "entity": "declaration:dr", "period": "2024"}
    absolute = client.get(V + "/atlas/data", params=base).json()
    rate = client.get(V + "/atlas/data", params=base | {"view": "per_capita"}).json()
    pop = {r["code"]: r["value"] for r in client.get(V + "/atlas/data", params={"metric": "resident-population", "entity": "population:resident", "period": "2024"}).json()["rows"]}
    raw = {r["code"]: r["value"] for r in absolute["rows"]}
    checked = 0
    for r in rate["rows"]:
        if r["value"] is not None:
            per = client.get(V + "/atlas/options").json()
            factor = next(x["per_capita"] for x in per["layers"] if x["metric"] == "disaster-declarations")
            assert r["value"] == pytest.approx(raw[r["code"]] / pop[r["code"]] * factor, abs=0.01)
            checked += 1
            break
    assert checked


def test_per_capita_is_refused_without_a_matching_population_year(client):
    d = client.get(V + "/atlas/data", params={"metric": "disaster-declarations", "entity": "declaration:dr", "period": "2010", "view": "per_capita"}).json()
    assert d["blocked_reason"] and all(r["value"] is None for r in d["rows"])


def test_missing_values_are_never_returned_as_zero(client):
    rows = client.get(V + "/observations?limit=20000").json()["rows"]
    states = {r["suppression_status"] for r in rows}
    assert "not_available" in states or "suppressed_by_source" in states
    assert all(r["value"] is None for r in rows if r["suppression_status"] in ("suppressed_by_source", "suppressed_by_platform", "not_available", "not_applicable"))


def test_declarations_are_counted_once(client):
    dec = client.get(V + "/observations?metric=disaster-declarations&region=US&entity=declaration:dr").json()["rows"]
    areas = client.get(V + "/observations?metric=declaration-area-associations&region=US&entity=declaration:dr").json()["rows"]
    by = {r["period"]: r["value"] for r in areas}
    assert dec and all(r["value"] < by[r["period"]] for r in dec if r["period"] in by)


def test_worked_examples_match_the_specified_answers(client):
    x = {i["key"]: i for i in client.get(V + "/worked-examples").json()["items"]}
    assert x["rate"]["result"]["value"] == 20 and x["pooled"]["result"]["percent"] == 86.36
    assert (x["declarations"]["result"]["declarations"], x["declarations"]["result"]["geographic_associations"]) == (1, 3)
    assert x["coverage"]["result"]["coverage_warning"] and x["cost"]["result"]["value"] == 50


def test_csv_carries_provenance_and_neutralizes_formulas(client):
    from atlas_api.routers.statistics import to_csv
    r = client.get(V + "/observations?metric=ems-activation-records&format=csv")
    rows = list(csv.DictReader(io.StringIO(r.text)))
    assert rows and all(x["source_edition"] and x["retrieved_at"] and x["coverage"] for x in rows)
    out = to_csv(["a"], [["=1+1"], ["@x"], ["+1"], ["-cmd"], [-5]])
    assert out.split()[1:] == ["'=1+1", "'@x", "'+1", "'-cmd", "-5"]


def test_no_geography_below_state_level(client):
    assert {x["level"] for x in client.get(V + "/observations?limit=20000").json()["rows"] if "level" in x} <= {"nation", "region", "division", "state", "territory"}
    with session_scope() as s:
        assert {r.level for r in s.scalars(select(m.GeographicRegion))} <= {"nation", "region", "division", "state", "territory"}


def test_page_sizes_are_capped(client):
    assert client.get(V + "/observations?limit=999999").status_code == 422
    assert client.get(V + "/search?q=a&limit=999").status_code == 422


# ----------------------------------------------------------------------------- graph
def test_graph_edges_resolve_and_are_typed(client):
    doc = client.get(V + "/graph/export").json()
    validate_export(doc)
    keys = {n["key"] for n in doc["nodes"]}
    assert all(e["source"] in keys and e["target"] in keys for e in doc["edges"])
    assert {e["link_kind"] for e in doc["edges"]} <= {"sourced", "inferred", "synthetic"}
    assert all(e["evidence"] for e in doc["edges"] if e["link_kind"] == "sourced")


def test_graph_export_round_trip(client):
    doc = client.get(V + "/graph/export").json()
    again = from_networkx(to_networkx(doc), doc)
    key = lambda x: json.dumps(x, sort_keys=True)  # noqa: E731
    assert sorted(map(key, again["nodes"])) == sorted(map(key, doc["nodes"]))
    assert sorted(map(key, again["edges"])) == sorted(map(key, doc["edges"]))
    broken = doc | {"edges": [*doc["edges"], {**doc["edges"][0], "target": "service:missing"}]}
    with pytest.raises(GraphFormatError):
        validate_export(broken)


def test_every_graph_route_resolves_to_a_public_record(client):
    with session_scope() as s:
        routes = [n.route for n in s.scalars(select(m.KnowledgeGraphNode)) if n.route]
    items = [i for k in range(0, len(routes), 40) for i in client.get(V + "/resolve", params={"paths": ",".join(routes[k:k + 40])}).json()["items"]]
    assert all(i["found"] for i in items)


def test_cross_sector_matrix_covers_fifteen_sectors(client):
    rows = client.get(V + "/cross-sector").json()["sectors"]
    assert len(rows) == 15 and all(r["relationship"] and r["relationship"]["sources"] for r in rows)
    health = next(r for r in rows if "health" in r["slug"])
    assert "hospital" in json.dumps(health).lower() and "transport" in json.dumps(health).lower()


# ----------------------------------------------------------------------------- learning and tabletop
def test_every_course_can_be_passed_and_makes_no_certification_claim(client):
    with session_scope() as s:
        answers = {c.slug: {str(q.id): q.answer_index for q in c.quizzes} for c in s.scalars(select(m.LearningCourse))}
    assert len(answers) == 24
    for slug, given in answers.items():
        r = client.post(f"{V}/courses/{slug}/check", json=given).json()
        assert r["passed"] and r["correct"] == r["total"] >= 3 and "not a certification" in r["note"]
        assert not client.post(f"{V}/courses/{slug}/check", json={}).json()["passed"]


def test_tabletop_scores_documentation_not_speed(client):
    ex = client.get(V + "/content/exercises").json()["items"][0]["slug"]
    issues = client.get(f"{V}/content/exercises/{ex}").json()["details"]["issues"]
    full = [{"issue": i["key"], "action": next(a["key"] for a in i["actions"] if a["quality"] == "strong"), "observed_issue": "x", "evidence": "x", "responsible_role": "Records lead",
             "due_date": "2027-01-15", "follow_up_measure": "x"} for i in issues]
    assert client.post(f"{V}/tabletop/{ex}/score", json={"rows": full}).json()["percent"] == 100
    partial = client.post(f"{V}/tabletop/{ex}/score", json={"rows": [full[0] | {"evidence": ""}]}).json()
    assert "evidence" in partial["rows"][0]["missing"] and partial["percent"] < 100 and partial["stored"] is False


def test_metrics_name_their_datasets_and_the_atlas_offers_no_place_below_a_state(client):
    metrics = client.get("/api/v1/metrics").json()["metrics"]
    known = {d["slug"] for d in client.get("/api/v1/data/registry").json()["datasets"]}
    loaded = [m for m in metrics if m.get("datasets")]
    assert loaded and all(set(m["datasets"]) <= known for m in loaded)
    regions = client.get("/api/v1/atlas/options").json()["regions"]
    assert len(regions) == 56 and {"District of Columbia", "Puerto Rico"} <= {r["name"] for r in regions}
    assert "US" not in {r["code"] for r in regions}
    assert {r["level"] for r in regions} <= {"state", "territory"}


def test_a_partial_year_never_supplies_coverage_or_growth(client):
    s = client.get("/api/v1/series", params={"metric": "ems-activation-records", "entity": "discipline:emergency-medical-services"}).json()
    partial = [p for p in s["points"] if p["partial"]]
    assert partial and "54 states and territories" in s["coverage"]
    assert all(p["period"] not in str(s["growth"]) for p in partial)


def test_stored_text_fits_the_declared_columns(client):
    """SQLite ignores text lengths and PostgreSQL enforces them. Check here so both databases accept the same seeds."""
    from sqlalchemy import String, func, select

    from sector_core import models as m
    from sector_core.db import session_scope
    too_long = []
    with session_scope() as s:
        for t in m.Base.metadata.sorted_tables:
            for c in t.columns:
                if isinstance(c.type, String) and c.type.length and (s.scalar(select(func.max(func.length(c)))) or 0) > c.type.length:
                    too_long.append(f"{t.name}.{c.name}")
    assert too_long == []
