from datetime import UTC, datetime
from io import BytesIO
from xml.sax.saxutils import escape

from pydantic import Field
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer

from .analysis import Analysis, Contract, Short


class ReportInput(Contract):
    project: Short
    description: str
    deployment: Short
    environment: Short
    status: Short
    filename: Short
    bytes: int = Field(ge=0)
    analysis: Analysis
    risk: float = Field(ge=0, le=1)
    success: float = Field(ge=0, le=1)
    category: Short
    model: Short
    generatedAt: datetime


def render(report):
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        rightMargin=22 * mm,
        leftMargin=22 * mm,
        topMargin=24 * mm,
        bottomMargin=22 * mm,
        title="Deployment review",
    )
    ink, teal = colors.HexColor("#192b36"), colors.HexColor("#167366")
    story = []

    def line(value, size=11, bold=False, color=ink, space=5):
        style = ParagraphStyle(
            "line",
            fontName="Helvetica-Bold" if bold else "Helvetica",
            fontSize=size,
            leading=size * 1.4,
            textColor=color,
            spaceAfter=space,
            keepWithNext=bold,
        )
        story.append(Paragraph(escape(str(value)).replace("\n", "<br/>"), style))

    line("CLOUDOPS  /  DEPLOYMENT REVIEW", 10, True, teal, 12)
    line(report.project, 25, True)
    if report.description:
        line(report.description)
    line(f"{report.environment}  /  {report.status}")
    line(f"Deployment {report.deployment}", 10)
    line(f"Log file   {report.filename}  ({report.bytes:,} bytes)", 10)
    line(
        f"Generated   {report.generatedAt.astimezone(UTC):%Y-%m-%d %H:%M UTC}",
        10,
    )
    story.append(Spacer(1, 10))
    a = report.analysis
    line("Incident analysis", 16, True)
    line(f"{a.severity} severity  /  {a.mode}  /  {a.model}", 10, False, teal)
    line(a.summary)
    line("Likely root cause", 12, True)
    line(a.rootCause)
    if a.possibleCauses:
        line("Possible causes", 12, True)
        for item in a.possibleCauses:
            line(item)
    line("Corrective actions", 12, True)
    for item in a.fixes or ["No evidence-supported corrective action available."]:
        line(item)
    if a.evidence:
        line("Log evidence", 12, True)
        for item in a.evidence:
            line(item, 10)
    line("Deployment risk", 16, True)
    line(
        f"{report.category}   /   Failure risk {report.risk:.1%}   /   Success probability {report.success:.1%}"
    )
    line(f"Model {report.model}. Trained on synthetic deployments.", 10)

    def footer(canvas, document):
        canvas.setFont("Helvetica", 9)
        canvas.setFillColor(teal)
        canvas.drawString(22 * mm, 12 * mm, "CloudOps Assistant")
        canvas.drawRightString(A4[0] - 22 * mm, 12 * mm, str(document.page))

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return buf.getvalue()
