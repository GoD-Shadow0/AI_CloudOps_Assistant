"""Portable logistic-regression inference for a synthetic deployment cohort."""

import json
from functools import lru_cache
from math import exp, log1p
from pathlib import Path

from pydantic import Field, model_validator

from .analysis import Contract

MODEL_FILE = Path(__file__).resolve().parents[1] / "models" / "risk-v1.json"
FEATURES = [
    "previous_failure_rate",
    "log_previous_deployments",
    "production",
    "log_error_lines",
    "log_warning_lines",
]


class Signals(Contract):
    previousTotal: int = Field(ge=0)
    previousFailed: int = Field(ge=0)
    production: bool
    errors: int = Field(ge=0)
    warnings: int = Field(ge=0)

    @model_validator(mode="after")
    def validate_history(self):
        if self.previousFailed > self.previousTotal:
            raise ValueError(
                "Previous failures exceed the number of previous deployments"
            )
        return self


def features(s):
    return [
        s.previousFailed / max(1, s.previousTotal),
        log1p(s.previousTotal),
        int(s.production),
        log1p(s.errors),
        log1p(s.warnings),
    ]


@lru_cache
def artifact():
    model = json.loads(MODEL_FILE.read_text(encoding="utf8"))
    if model["features"] != FEATURES:
        raise ValueError("Model feature contract mismatch")
    return model


def predict(signals: Signals):
    model = artifact()
    score = model["intercept"] + sum(
        c * (v - m) / s
        for v, m, s, c in zip(
            features(signals),
            model["mean"],
            model["scale"],
            model["coefficients"],
            strict=True,
        )
    )
    risk = 1 / (1 + exp(-max(-40, min(40, score))))
    return {
        "riskScore": risk,
        "successProbability": 1 - risk,
        "category": "HIGH" if risk >= 0.65 else ("MEDIUM" if risk >= 0.35 else "LOW"),
        "modelVersion": model["version"],
        "trainingData": "synthetic",
    }
