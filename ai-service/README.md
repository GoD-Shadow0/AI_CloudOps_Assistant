# CloudOps intelligence service

FastAPI processes log excerpts, validates model output, indexes documentation in Qdrant, serves the versioned risk model and renders PDF report snapshots. NestJS is the authenticated client. Health checks are public.

Install `requirements-dev.txt` in a venv and run `python -m uvicorn app.main:app --port 8000 --env-file .env`. Install `requirements-semantic.txt` for BGE semantic embeddings. Run `python -m pytest -q` for the API, provider failure, retrieval, ML and report tests. Run `python train.py` to reproduce the synthetic baseline and its JSON artifact.

[Internal API](../docs/api/api.md) · [AI and RAG](../docs/AI_AND_RAG.md) · [Model card](../docs/ML_MODEL.md)
