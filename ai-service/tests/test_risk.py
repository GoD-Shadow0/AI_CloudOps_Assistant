import pytest
from pydantic import ValidationError

from app.risk import Signals, predict


def test_prediction_exposes_provenance_and_complementary_probabilities():
    low = Signals(
        previousTotal=4, previousFailed=0, production=False, errors=0, warnings=0
    )
    high = low.model_copy(update={"previousFailed": 4, "errors": 20})
    prediction = predict(high)
    assert 0 < predict(low)["riskScore"] < prediction["riskScore"] < 1
    assert prediction["riskScore"] + prediction["successProbability"] == 1
    assert prediction["trainingData"] == "synthetic"


def test_invalid_deployment_history():
    with pytest.raises(ValidationError):
        Signals(
            previousTotal=0, previousFailed=1, production=False, errors=0, warnings=1
        )
