"""Replay observed staging outcomes without retraining or using runtime logs."""

import json
import sys
from datetime import datetime
from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field
from sklearn.metrics import (
    accuracy_score,
    brier_score_loss,
    confusion_matrix,
    roc_auc_score,
)

from app.risk import Signals, predict


class Release(BaseModel):
    model_config = ConfigDict(extra="forbid")
    service: str = Field(min_length=1)
    created: AwareDatetime
    cutoff: AwareDatetime
    observed: AwareDatetime
    outcome: Literal["SUCCESS", "FAILED"]
    lines: int = Field(gt=0)
    errors: int = Field(ge=0)
    warnings: int = Field(ge=0)


def evaluate(records):
    releases = sorted(
        (Release.model_validate(r) for r in records), key=lambda r: r.created
    )
    if not releases:
        raise ValueError("No completed releases")
    history: dict[str, list[tuple[datetime, bool]]] = {}
    labels, scores = [], []
    for r in releases:
        if (
            not r.created <= r.cutoff < r.observed
            or max(r.errors, r.warnings) > r.lines
        ):
            raise ValueError("Invalid observation window or signal count")
        prior = history.setdefault(r.service, [])
        known = [failed for time, failed in prior if time <= r.created]
        prediction = predict(
            Signals(
                previousTotal=len(known),
                previousFailed=sum(known),
                production=False,
                errors=r.errors,
                warnings=r.warnings,
            )
        )
        failed = r.outcome == "FAILED"
        prior.append((r.observed, failed))
        labels.append(int(failed))
        scores.append(prediction["riskScore"])
    decisions = [int(score >= 0.5) for score in scores]
    return {
        "releases": len(labels),
        "failures": sum(labels),
        "accuracy": accuracy_score(labels, decisions),
        "alwaysSuccess": 1 - sum(labels) / len(labels),
        "brier": brier_score_loss(labels, scores),
        "rocAuc": roc_auc_score(labels, scores) if len(set(labels)) == 2 else None,
        "confusion": confusion_matrix(labels, decisions, labels=[0, 1]).tolist(),
        "scores": [round(s, 5) for s in scores],
    }


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf8") as source:
        print(json.dumps(evaluate(json.load(source)), indent=2))
