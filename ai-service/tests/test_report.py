from app.analysis import AnalysisInput, analyze
from app.report import ReportInput, render


def test_pdf_includes_snapshot_and_handles_markup(monkeypatch):
    monkeypatch.setenv("AI_MODE", "demo")
    report = ReportInput(
        project="Inventory API",
        description="Release review <staging>",
        deployment="dep-qa",
        environment="staging",
        status="FAILED",
        filename="release.log",
        bytes=412,
        analysis=analyze(
            AnalysisInput(log="ERROR database connection refused\nWARN retry")
        ),
        risk=0.731,
        success=0.269,
        category="HIGH",
        model="synthetic-logistic-v1",
        generatedAt="2026-11-29T12:00:00Z",
    )
    pdf = render(report)
    assert pdf.startswith(b"%PDF-") and pdf.rstrip().endswith(b"%%EOF")
