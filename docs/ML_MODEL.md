# Deployment risk model

## Railway staging evaluation · December 19, 2026

The frozen model missed the only failure in eight real staging releases. At the same 0.5 threshold used in training evaluation, it also flagged one successful release. Always predicting success performed better on this sample. Keep scores advisory. Do not gate releases on this model.

| Retrospective measure | Observed |
| --- | ---: |
| Backend / AI deployments | 6 / 2 |
| Successes / failures | 7 / 1 |
| Correct classifications | 6 of 8 (75%) |
| Always-success baseline | 7 of 8 (87.5%) |
| True positives / false positives | 0 / 1 |
| True negatives / false negatives | 6 / 1 |
| Brier score | 0.1671 |
| ROC AUC | 0.5714 |

The three application records in Neon were pending with no predictions. Instead, this replay used the eight Railway staging releases from December 18–19 before the shared limiter rollout. Build records were joined by snapshot ID. Counted error and warning lines use the analysis patterns and precede the start of health checks. Each service has separate history, restricted to results already observed at release creation. Seven outcomes came from successful health checks. The first backend rollout failed with a database connection error during startup. Its build-only score was 19.55%. No startup error was fed back as an input.

These are reconstructed predictions, not scores recorded during deployment. One failure is insufficient to estimate generalization. The sample represents this project's own staging infrastructure. No fitting or threshold selection used these outcomes. At the application's separate HIGH threshold of 0.65 no release was marked HIGH.

To repeat with a private export, run `python evaluate_releases.py path/to/releases.json` from `ai-service` using the development environment. Supply a JSON array of staging releases, each with a service name, timezone-aware creation time, feature cutoff, result observation time, outcome and pre-cutoff line counts. Keep operational exports out of Git. For example, a synthetic input is

```json
[{"service":"example","created":"2026-01-01T01:00:00Z","cutoff":"2026-01-01T01:01:00Z","observed":"2026-01-01T01:02:00Z","outcome":"SUCCESS","lines":35,"errors":0,"warnings":1}]
```

## Model provenance

**Artifact:** models/risk-v1.json in ai-service. **Version:** synthetic-logistic-v1.

The model estimates risk during a deployment, after a log analysis exists. It uses the prior failure rate, log-transformed count of earlier completed deployments, production-environment indicator, log-transformed error count and log-transformed warning count. Prior outcomes must have existed by the current deployment's creation time. The target deployment's final status is excluded from the inputs.

## Training and evaluation

Run `python train.py` from ai-service. The script uses seed 42, simulates 2,400 rows with probabilistic labels, and makes a stratified 75/25 split. The training pipeline fits a standard scaler and scikit-learn logistic regression on 1,800 rows. It evaluates 600 held-out rows. The portable JSON stores feature order, scaler statistics, coefficients, intercept, version, seed and metrics. Inference applies the same transformation and logistic function without loading executable pickle files.

| Held-out synthetic metric | Value |
| --- | ---: |
| ROC AUC | 0.7122 |
| Accuracy at 0.5 | 69.33% |
| Majority baseline accuracy | 63.00% |
| Brier score | 0.2031 |

The API returns the estimated failure probability, its success complement and a category. LOW is below 0.35, MEDIUM is from 0.35 to below 0.65, and HIGH is 0.65 or above. Each stored prediction includes its input features and model version. Repeated requests reuse the same estimate.

The synthetic generator defines relationships between signals and outcomes. These metrics measure recovery of that simulated relationship. Production accuracy, calibration and decision thresholds require independently collected deployment outcomes, chronological evaluation and environment-specific review. The current model provides a portfolio baseline, including on deployments whose real outcome is already known.
