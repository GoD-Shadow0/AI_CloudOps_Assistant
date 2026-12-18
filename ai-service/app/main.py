from fastapi import Depends, FastAPI
from fastapi.responses import Response

from .access import internal_access
from .analysis import Analysis, AnalysisInput, analyze
from .knowledge import Document, Question, Tenant, knowledge
from .report import ReportInput, render
from .risk import Signals, predict

app = FastAPI(title="CloudOps intelligence", version="1.0")
internal = [Depends(internal_access)]


@app.get("/")
@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/internal/analyze", dependencies=internal, response_model=Analysis)
def analyze_log(payload: AnalysisInput):
    return analyze(payload)


@app.post("/internal/documents", dependencies=internal)
def ingest_document(payload: Document):
    return knowledge().ingest(payload.owner, payload.title, payload.text)


@app.post("/internal/forget", dependencies=internal)
def forget(payload: Tenant):
    knowledge().forget(payload.owner)
    return {"deleted": True}


@app.post("/internal/chat", dependencies=internal)
def chat(payload: Question):
    return knowledge().ask(payload)


@app.post("/internal/predict", dependencies=internal)
def prediction(payload: Signals):
    return predict(payload)


@app.post("/internal/report", dependencies=internal)
def report(payload: ReportInput):
    return Response(render(payload), media_type="application/pdf")
