import pytest

from evaluate_releases import evaluate


def release(minute, outcome="SUCCESS", service="backend"):
    return {
        "service": service,
        "created": f"2026-12-18T10:{minute:02d}:00Z",
        "cutoff": f"2026-12-18T10:{minute:02d}:15Z",
        "observed": f"2026-12-18T10:{minute:02d}:30Z",
        "outcome": outcome,
        "lines": 20,
        "warnings": 0,
        "errors": 0,
    }


def test_only_prior_observed_outcomes_in_same_service_are_used():
    earlier = release(1, "FAILED")
    earlier["observed"] = "2026-12-18T10:04:00Z"
    result = evaluate([release(5), release(2), earlier, release(6, service="ai")])
    scores = result["scores"]
    assert scores[0] == scores[1] == scores[3] < scores[2]
    assert result["alwaysSuccess"] == 0.75
    assert evaluate([release(1)])["rocAuc"] is None


def test_no_post_outcome_signals_or_empty_cohorts():
    item = release(1)
    item["cutoff"] = item["observed"]
    with pytest.raises(ValueError):
        evaluate([item])
    with pytest.raises(ValueError):
        evaluate([])
