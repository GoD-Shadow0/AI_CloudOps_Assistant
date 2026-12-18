"""Train and evaluate the reproducible synthetic baseline. Run from ai-service."""

import json

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, brier_score_loss, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from app.risk import FEATURES, MODEL_FILE, Signals, features


def train():
    rng = np.random.default_rng(42)
    rows, labels = [], []
    for _ in range(2400):
        total = int(rng.integers(0, 60))
        failed = int(rng.binomial(total, rng.beta(2, 6)))
        signals = Signals(
            previousTotal=total,
            previousFailed=failed,
            production=bool(rng.integers(0, 2)),
            errors=int(rng.negative_binomial(1, 0.4)),
            warnings=int(rng.poisson(3)),
        )
        x = features(signals)
        probability = 1 / (
            1 + np.exp(-(-2.6 + 2.7 * x[0] + 0.45 * x[2] + 1.15 * x[3] + 0.22 * x[4]))
        )
        rows.append(x)
        labels.append(int(rng.random() < probability))
    train_x, test_x, train_y, test_y = train_test_split(
        rows, labels, test_size=0.25, random_state=42, stratify=labels
    )
    pipeline = make_pipeline(StandardScaler(), LogisticRegression(random_state=42))
    pipeline.fit(train_x, train_y)
    scores = pipeline.predict_proba(test_x)[:, 1]
    scaler, regression = pipeline.steps[0][1], pipeline.steps[1][1]
    model = {
        "version": "synthetic-logistic-v1",
        "features": FEATURES,
        "mean": scaler.mean_.tolist(),
        "scale": scaler.scale_.tolist(),
        "coefficients": regression.coef_[0].tolist(),
        "intercept": float(regression.intercept_[0]),
        "seed": 42,
        "trainRows": len(train_y),
        "testRows": len(test_y),
        "metrics": {
            "rocAuc": roc_auc_score(test_y, scores),
            "accuracy": accuracy_score(test_y, scores >= 0.5),
            "brier": brier_score_loss(test_y, scores),
            "majorityAccuracy": max(np.mean(test_y), 1 - np.mean(test_y)),
        },
    }
    MODEL_FILE.parent.mkdir(exist_ok=True)
    MODEL_FILE.write_text(json.dumps(model, indent=2) + "\n", encoding="utf8")
    print(json.dumps(model["metrics"]))


if __name__ == "__main__":
    train()
