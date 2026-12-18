"""Exercise the live adapter with synthetic data only, without opening the database."""

from fastapi import HTTPException

from .analysis import AnalysisInput, analyze, mode


def main():
    if mode() != "openrouter":
        raise SystemExit("OpenRouter mode required.")
    try:
        result = analyze(
            AnalysisInput(
                log="ERROR Database connection refused\nWARN Retrying connection"
            )
        )
    except HTTPException as exc:
        raise SystemExit(f"OpenRouter check failed. {exc.detail}") from None
    if not result.evidence:
        raise SystemExit("The model returned no evidence for the test log.")
    print("Validated OpenRouter analysis and evidence.")


if __name__ == "__main__":
    main()
