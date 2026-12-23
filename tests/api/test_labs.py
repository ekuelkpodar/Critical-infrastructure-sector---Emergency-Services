"""The worked examples in the specification, checked against the same code the site uses."""
import pytest

from atlas_simulation.models import MAX_TRIALS, MODELS, compare, run_model, sensitivity


def m(result, key):
    return next(x["value"] for x in result["metrics"] if x["key"] == key)


def test_reports_versus_incidents():
    r = run_model("reports-versus-incidents", {})
    assert [m(r, k) for k in ("reports", "incidents", "participations", "task_minutes", "record_span_minutes")] == [3, 1, 2, 30, 45]
    c = run_model("reports-versus-incidents", {"branch": "correct-r3"})
    assert [m(c, k) for k in ("reports", "incidents", "open_incidents")] == [3, 2, 1]


def test_ledger_defaults_and_release():
    r = run_model("mutual-aid-ledger", {})
    assert [m(r, k) for k in ("delivered", "undelivered", "accepted", "pending_review", "issued", "on_hand")] == [90, 10, 87, 3, 70, 17]
    assert [m(r, k) for k in ("delivery_fulfillment_percent", "acceptance_percent", "issuance_percent")] == [90, 87, 70]
    assert m(run_model("mutual-aid-ledger", {"release_held": True}), "on_hand") == 20
    assert run_model("mutual-aid-ledger", {"duplicate_notice": True})["metrics"] == r["metrics"]


def test_backlog():
    r = run_model("documentation-backlog", {})
    assert m(r, "after_first_phase") == 60 and m(r, "further_days_to_clear") == 6
    stuck = run_model("documentation-backlog", {"later_capacity": 18})
    assert m(stuck, "further_days_to_clear") is None and "does not clear" in stuck["explanation"]
    assert min(run_model("documentation-backlog", {"capacity": 1000})["charts"][0]["series"][0]["data"]) == 0


def test_training_and_reach():
    r = run_model("training-participation", {})
    assert m(r, "at_least_one") == 100 and m(r, "neither") == 20
    u = run_model("training-participation", {"overlap_known": False})
    assert m(u, "at_least_one") is None and [m(u, "lower_bound"), m(u, "upper_bound")] == [75, 120]
    a = run_model("accessible-public-information", {})
    assert [m(a, "reached"), m(a, "unreached")] == [900, 100]
    with pytest.raises(ValueError):
        run_model("training-participation", {"both": 10})     # impossible: 75 + 65 - 10 > 120


def test_dependencies():
    r = run_model("recovery-dependencies", {})
    assert m(r, "elapsed_days") == 8 and m(r, "task_days") == 11
    assert m(run_model("recovery-dependencies", {"task_a": 1}), "elapsed_days") == 8
    assert m(run_model("recovery-dependencies", {"task_b": 4}), "elapsed_days") == 7


def test_restoration():
    r = run_model("service-restoration", {})
    assert [m(r, k) for k in ("fulfilled", "demand", "fulfillment_percent", "unmet")] == [330, 400, 82.5, 70]
    zero = run_model("service-restoration", {"demand": 0, "day1": 0, "day2": 0, "day3": 0, "day4": 0})
    assert m(zero, "fulfillment_percent") is None


def test_network_bounds_repeatability_and_zero_demand():
    full = run_model("synthetic-network-continuity", {"availability": 1.0})
    assert m(full, "mean_fulfillment") == 1.0 and m(full, "all_available") == 1.0
    assert m(run_model("synthetic-network-continuity", {"availability": 0.0}), "mean_fulfillment") == 0.0
    assert m(run_model("synthetic-network-continuity", {"demand_per_service": 0}), "mean_fulfillment") is None
    a, b = run_model("synthetic-network-continuity", {}, 7), run_model("synthetic-network-continuity", {}, 7)
    assert a == b and a["checksum"] != run_model("synthetic-network-continuity", {}, 8)["checksum"]
    c = compare("synthetic-network-continuity", {}, {"links_per_service": 2}, 7)
    row = next(r for r in c["rows"] if r["key"] == "mean_fulfillment")
    assert row["intervention"] >= row["baseline"]           # matched draws: added links never hurt


def test_caps_and_checks_for_every_lab():
    for slug, lab in MODELS.items():
        r = run_model(slug, {})
        assert all(c["ok"] for c in r["checks"]), slug
        assert r["model_version"] and len(r["checksum"]) == 64 and r["classification"] == "synthetic"
        assert compare(slug, {}, lab.intervention)["changed"], slug
        assert len(sensitivity(slug, {})["points"]) >= 3, slug
        with pytest.raises(ValueError):
            run_model(slug, {"unexpected": 1})
        if "trials" in lab.params.model_fields:
            with pytest.raises(ValueError):
                run_model(slug, {"trials": MAX_TRIALS + 1})
