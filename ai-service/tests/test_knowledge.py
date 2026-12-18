import pytest

from app.check_qdrant import VerificationError, verify
from app.knowledge import Knowledge, Question


def test_retrieval_tenant_isolation_citations_and_abstention(monkeypatch, tmp_path):
    monkeypatch.setenv("QDRANT_PATH", str(tmp_path))
    monkeypatch.setenv("EMBEDDING_MODE", "lexical")
    monkeypatch.setenv("AI_MODE", "demo")
    monkeypatch.delenv("QDRANT_URL", raising=False)
    store = Knowledge()
    first = store.ingest(
        "owner-a", "Orchid", "orchid recovery requires the amethyst checklist"
    )
    assert first == store.ingest(
        "owner-a", "Orchid", "orchid recovery requires the amethyst checklist"
    )
    found = store.ask(Question(owner="owner-a", question="orchid amethyst checklist"))
    assert found["sources"][0]["title"] == "Orchid"
    assert found["mode"] == "demo" and not found["supported"]
    other = store.ask(Question(owner="owner-b", question="orchid amethyst checklist"))
    assert all(s["title"] != "Orchid" for s in other["sources"])
    assert store.ask(Question(owner="owner-a", question="zyxqvxyz"))["sources"] == []
    store.forget("owner-a")
    assert (
        store.ask(Question(owner="owner-a", question="orchid amethyst checklist"))[
            "sources"
        ]
        == []
    )
    store.client.close()


def test_probe_preserves_other_accounts_and_does_not_seed(monkeypatch, tmp_path):
    monkeypatch.setenv("QDRANT_PATH", str(tmp_path))
    monkeypatch.setenv("EMBEDDING_MODE", "lexical")
    monkeypatch.setenv("AI_MODE", "demo")
    monkeypatch.delenv("QDRANT_URL", raising=False)
    store = Knowledge(seed=False)
    try:
        store.ingest("member", "Keep", "Canary rollback instructions")
        verify(store)
        assert store.client.count(store.collection).count == 1
        result = store.ask(Question(owner="member", question="Canary rollback"))
        assert result["sources"][0]["title"] == "Keep"
        monkeypatch.setattr(store, "ask", lambda _: {"sources": []})
        with pytest.raises(VerificationError, match="retrieval failed"):
            verify(store)
        assert store.client.count(store.collection).count == 1
    finally:
        store.client.close()
