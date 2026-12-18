# Deployment risk model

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
