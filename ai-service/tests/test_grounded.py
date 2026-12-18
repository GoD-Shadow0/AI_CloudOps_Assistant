import pytest
from fastapi import HTTPException

from app import knowledge as module


def test_grounded_answer_and_invalid_citation(monkeypatch, tmp_path):
    monkeypatch.setenv("QDRANT_PATH", str(tmp_path))
    monkeypatch.setenv("EMBEDDING_MODE", "lexical")
    monkeypatch.setenv("AI_MODE", "openrouter")
    monkeypatch.delenv("QDRANT_URL", raising=False)
    store = module.Knowledge()
    store.ingest(
        "member", "Release", "Orchid rollback requires restoring the previous release."
    )
    query = module.Question(owner="member", question="orchid rollback")

    def complete(schema, instructions, data):
        src = data["sources"][0]
        return schema(
            answer="Restore the previous release [1].",
            supported=True,
            citations=[
                {"source": src["source"], "quote": "restoring the previous release"}
            ],
        )

    monkeypatch.setattr(module, "generate", complete)
    answer = store.ask(query)
    assert answer["supported"] and answer["sources"][0]["title"] == "Release"
    monkeypatch.setattr(
        module,
        "generate",
        lambda *args: module.Grounded(
            answer="No support", supported=False, citations=[]
        ),
    )
    assert not store.ask(query)["supported"]
    monkeypatch.setattr(
        module,
        "generate",
        lambda *args: module.Grounded(
            answer="Unsupported",
            supported=True,
            citations=[{"source": 1, "quote": "inaccurate quote"}],
        ),
    )
    with pytest.raises(HTTPException) as error:
        store.ask(query)
    assert error.value.status_code == 502
    store.client.close()
