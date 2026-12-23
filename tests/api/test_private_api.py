"""Accounts, CSRF, roles, private isolation, progress, the editorial workflow and cache invalidation."""
import pytest
from conftest import MARKER, PASSWORD, register
from sqlalchemy import select

from sector_core import models as m
from sector_core.db import session_scope

V = "/api/v1"


def _keys(client):
    return [p["key"] for d in client.get(V + "/assessment/template").json()["domains"] for p in d["practices"]]


def test_passwords_are_hashed_and_weak_passwords_rejected(app, client):
    assert client.post(V + "/auth/register", json={"email": "weak@atlas-tests.org", "password": "short", "purpose": "registered_learner"}).status_code == 422
    register(app, "hash@atlas-tests.org")
    with session_scope() as s:
        u = s.scalar(select(m.UserProfile).where(m.UserProfile.email == "hash@atlas-tests.org"))
        assert PASSWORD not in u.password_hash and u.password_hash.startswith("scrypt")
    assert client.post(V + "/auth/login", json={"email": "hash@atlas-tests.org", "password": "wrong-password-000"}).status_code == 401


def test_self_registration_cannot_grant_elevated_roles(app, client):
    assert client.post(V + "/auth/register", json={"email": "sneaky@atlas-tests.org", "password": PASSWORD, "purpose": "administrator"}).status_code == 422
    c, h = register(app, "learner@atlas-tests.org")
    for path in ("/admin/review", "/admin/content", "/admin/ingestion", "/admin/audit"):
        assert c.get(V + path).status_code == 403, path
        assert client.get(V + path).status_code == 401, path
    assert c.post(V + "/admin/content/services/fire-based-ems", headers=h, json={"action": "transition", "target": "archived", "reason": "not allowed"}).status_code == 403


def test_logout_and_expired_sessions_end_access(app):
    from datetime import timedelta
    c, h = register(app, "cookie@atlas-tests.org")
    c.post(V + "/auth/logout", headers=h)
    assert c.get(V + "/auth/me").json()["authenticated"] is False
    c, h = register(app, "expired@atlas-tests.org")
    with session_scope() as s:
        u = s.scalar(select(m.UserProfile).where(m.UserProfile.email == "expired@atlas-tests.org"))
        for row in s.scalars(select(m.UserSession).where(m.UserSession.user_id == u.id)):
            row.expires_at = row.expires_at - timedelta(days=400)
    assert c.get(V + "/auth/me").json()["authenticated"] is False and c.get(V + "/me/progress").status_code == 401


def test_state_changes_require_the_csrf_token(app):
    c, h = register(app, "csrf@atlas-tests.org", "organization_assessment_user")
    body = {"title": "t", "responses": []}
    assert c.post(V + "/assessments", json=body).status_code == 403
    assert c.post(V + "/assessments", json=body, headers={"X-CSRF-Token": "forged"}).status_code == 403
    assert c.post(V + "/assessments", json=body, headers=h).status_code == 200


def test_unknown_absent_and_not_applicable_stay_distinct(client):
    dom = client.get(V + "/assessment/template").json()["domains"][0]
    k = [p["key"] for p in dom["practices"]][:4]
    r = client.post(V + "/assessment/score", json={"title": "x", "responses": [
        {"question_key": k[0], "level": 2}, {"question_key": k[1], "level": 4}, {"question_key": k[2], "answer_state": "unknown"}, {"question_key": k[3], "answer_state": "not_applicable"}]})
    d = r.json()["domains"][0]
    assert d["mean"] == 3 and d["scored"] == 2
    zero = client.post(V + "/assessment/score", json={"title": "x", "responses": [{"question_key": k[0], "level": 0}]}).json()["domains"][0]
    assert zero["mean"] == 0 and zero["scored"] == 1
    blank = client.post(V + "/assessment/score", json={"title": "x", "responses": []}).json()
    assert blank["domains"][0]["mean"] is None and blank["overall"] is None
    for bad in ({"question_key": k[0], "answer_state": "unknown", "level": 3}, {"question_key": k[0]}, {"question_key": k[0], "level": 6}):
        assert client.post(V + "/assessment/score", json={"title": "x", "responses": [bad]}).status_code == 422


def test_private_assessments_are_isolated_everywhere(app, client):
    owner, oh = register(app, "owner@atlas-tests.org", "organization_assessment_user")
    other, xh = register(app, "other@atlas-tests.org", "organization_assessment_user")
    key = _keys(client)[0]
    made = owner.post(V + "/assessments", headers=oh, json={"title": f"Continuity {MARKER}", "responses": [{"question_key": key, "level": 1, "note": f"gap {MARKER}"}]})
    assert made.status_code == 200, made.text
    aid = made.json()["id"]
    owner.put(f"{V}/assessments/{aid}", headers=oh, json={"title": f"Continuity {MARKER}", "responses": [{"question_key": key, "level": 3}]})
    assert len(owner.get(f"{V}/assessments/{aid}/history").json()["items"]) == 2
    exp = owner.get(f"{V}/assessments/{aid}/export")
    assert MARKER in exp.text and "no-store" in exp.headers["cache-control"]
    for path in ("", "/history", "/export"):
        assert other.get(f"{V}/assessments/{aid}{path}").status_code == 404
        assert client.get(f"{V}/assessments/{aid}{path}").status_code == 401
    assert other.put(f"{V}/assessments/{aid}", headers=xh, json={"title": "x", "responses": []}).status_code == 404
    assert other.delete(f"{V}/assessments/{aid}", headers=xh).status_code == 404
    assert MARKER not in other.get(V + "/assessments").text
    assert client.get(f"{V}/search?q={MARKER}").json()["results"] == []
    for path in ("/graph/export", "/data/registry", "/revisions", f"/resolve?paths=/assessment,/assessments/{aid}", "/overview", "/research/export"):
        assert MARKER not in client.get(V + path).text, path
    ask = client.post(V + "/assistant/ask", json={"question": "What does the continuity review say about gaps?"})
    assert MARKER not in ask.text
    with session_scope() as s:
        assert not [a for a in s.scalars(select(m.AuditLog)) if MARKER in str(a.detail) or MARKER in str(a.target)]
    assert owner.delete(f"{V}/assessments/{aid}", headers=oh).status_code == 200
    with session_scope() as s:
        assert s.scalar(select(m.AssessmentResponse.id).where(m.AssessmentResponse.assessment_id == aid)) is None
        assert s.scalar(select(m.AssessmentRevision.id).where(m.AssessmentRevision.assessment_id == aid)) is None


def test_switching_accounts_in_one_browser_shows_only_the_new_account(app, client):
    c, h = register(app, "first@atlas-tests.org", "organization_assessment_user")
    c.post(V + "/assessments", headers=h, json={"title": f"First {MARKER}", "responses": []})
    c.post(V + "/auth/logout", headers=h)
    register(app, "second@atlas-tests.org", "organization_assessment_user")
    r = c.post(V + "/auth/login", json={"email": "second@atlas-tests.org", "password": PASSWORD})
    assert r.status_code == 200 and MARKER not in c.get(V + "/assessments").text


def test_learning_progress_is_private_and_keeps_the_best_score(app, client):
    a, h = register(app, "study@atlas-tests.org")
    b, _ = register(app, "study2@atlas-tests.org")
    course = client.get(V + "/content/learning_courses").json()["items"][0]["slug"]
    lesson = client.get(f"{V}/content/learning_courses/{course}").json()["modules"][0]["slug"]
    a.put(f"{V}/me/progress/{course}", headers=h, json={"lessons_done": [lesson, "invented"], "score": 80})
    out = a.put(f"{V}/me/progress/{course}", headers=h, json={"lessons_done": [], "score": 40}).json()
    assert out["lessons_done"] == [lesson] and out["best_score"] == 80
    assert b.get(V + "/me/progress").json()["items"] == [] and client.get(V + "/me/progress").status_code == 401


def test_collections_accept_public_pages_only(app, client):
    c, h = register(app, "collect@atlas-tests.org")
    ok = c.post(V + "/collections", headers=h, json={"title": "Reading", "items": [{"path": "/services/fire-based-ems", "title": "Fire-based EMS"}], "visibility": "unlisted"})
    assert ok.status_code == 200, ok.text
    bad = c.post(V + "/collections", headers=h, json={"title": "Reading", "items": [{"path": "/assessment?id=4", "title": "Mine"}], "visibility": "unlisted"})
    assert bad.status_code == 422 or not bad.json().get("items")


# ----------------------------------------------------------------------------- editorial workflow
@pytest.fixture()
def admin(app):
    return register(app, "admin@atlas-tests.org")


def test_retraction_reaches_every_warm_cache_and_restoring_needs_the_full_workflow(admin, client):
    a, h = admin
    assert a.get(V + "/auth/me").json()["role"] == "administrator"
    slug, url = "damage-documentation", V + "/admin/content/guidance_topics/damage-documentation"
    # warm every cache first
    assert any(slug in r["route"] for r in client.get(V + "/search?q=damage+documentation").json()["results"])
    assert f"guidance:{slug}" in client.get(V + "/graph/export").text
    r = a.post(url, headers=h, json={"action": "transition", "target": "archived", "reason": "Source withdrawn in a test"})
    assert r.status_code == 200, r.text
    assert client.get(f"{V}/content/guidance_topics/{slug}").status_code == 404
    assert not any(slug in r["route"] for r in client.get(V + "/search?q=damage+documentation").json()["results"])
    assert f"guidance:{slug}" not in client.get(V + "/graph/export").text
    assert slug not in client.post(V + "/assistant/ask", json={"question": "What is damage documentation?"}).text
    assert client.get(V + f"/resolve?paths=/guidance/{slug}").json()["items"][0]["found"] is False
    assert any(x["kind"] == "Retraction" and slug in x["title"] for x in client.get(V + "/revisions").json()["items"])
    # a re-seed must not bring it back
    from atlas_api.seed import run_seed
    with session_scope() as s:
        run_seed(s)
    assert client.get(f"{V}/content/guidance_topics/{slug}").status_code == 404
    # it cannot jump straight back to published
    assert a.post(url, headers=h, json={"action": "transition", "target": "published", "reason": "skip ahead"}).status_code == 409
    for t in ("draft", "validated", "reviewed", "approved", "published"):
        r = a.post(url, headers=h, json={"action": "transition", "target": t, "reason": "Restoring in a test"})
        assert r.status_code == 200, (t, r.text)
    assert client.get(f"{V}/content/guidance_topics/{slug}").json()["review_state"] == "human_reviewed"   # an account walked it through review
    a.post(url, headers=h, json={"action": "correct", "summary": client.get(f"{V}/content/guidance_topics/{slug}").json()["summary"], "reason": "Reset the review state after the test"})


def test_correction_is_public_and_reopens_review(admin, client):
    a, h = admin
    url = V + "/admin/content/guidance_topics/receiving-and-review"
    before = client.get(V + "/content/guidance_topics/receiving-and-review").json()["summary"]
    assert a.post(url, headers=h, json={"action": "confirm_review", "reason": "Test reviewer read it"}).json()["review_state"] == "human_reviewed"
    r = a.post(url, headers=h, json={"action": "correct", "summary": "Corrected summary for a test record.", "reason": "Wrong unit in the summary"})
    assert r.json()["review_state"] == "pending_editorial_review"
    d = client.get(V + "/content/guidance_topics/receiving-and-review").json()
    assert d["summary"].startswith("Corrected") and d["corrections"][-1]["note"] == "Wrong unit in the summary"
    a.post(url, headers=h, json={"action": "correct", "summary": before, "reason": "Undo the test correction"})


def test_retracting_an_edition_removes_its_values(admin, client):
    a, h = admin
    editions = a.get(V + "/admin/ingestion").json()["editions"]
    v = next(e for e in editions if "nemsis" in e["dataset"] and e["status"] == "published")
    assert client.get(V + "/observations?metric=ems-activation-records").json()["count"] > 0
    assert a.post(f"{V}/admin/editions/{v['id']}/retract", headers=h, json={"reason": "Test rollback"}).status_code == 200
    assert client.get(V + "/observations?metric=ems-activation-records").json()["count"] == 0
    with session_scope() as s:                      # put it back for the other tests
        s.get(m.DatasetVersion, v["id"]).status = "published"


def test_rate_limit_buckets_cannot_be_chosen_by_the_visitor():
    """A forwarded address counts only from a trusted proxy, and page rendering never shares a bucket with readers."""
    from starlette.requests import Request

    from atlas_api.deps import client_ip, request_budget

    def req(peer: str, forwarded: str | None = None) -> Request:
        headers = [(b"x-forwarded-for", forwarded.encode())] if forwarded else []
        return Request({"type": "http", "client": (peer, 1), "headers": headers})

    assert client_ip(req("203.0.113.9", "198.51.100.1")) == "203.0.113.9"               # untrusted peer: header ignored
    assert client_ip(req("127.0.0.1", "spoofed, 198.51.100.7")) == "198.51.100.7"       # right-most untrusted hop wins
    assert request_budget(req("127.0.0.1"))[0].startswith("render:")
    assert request_budget(req("127.0.0.1", "198.51.100.7"))[0] == "all:198.51.100.7"
    assert request_budget(req("203.0.113.9"))[0] == "all:203.0.113.9"


def test_production_refuses_the_default_secret_and_an_insecure_cookie():
    from atlas_api.main import check_production
    from sector_core.settings import Settings
    for bad in ({"cookie_secure": True}, {"session_secret": "a-long-random-value"}):
        with pytest.raises(RuntimeError):
            check_production(Settings(environment="production", **bad))
    check_production(Settings(environment="production", session_secret="a-long-random-value", cookie_secure=True))
