import hashlib
import json
import os
import threading
import uuid

from fastapi import HTTPException
from pydantic import Field
from qdrant_client import QdrantClient, models
from sklearn.feature_extraction.text import HashingVectorizer

from .analysis import Contract, Short, generate, mode, redact

MODEL = "BAAI/bge-small-en"
RUNBOOKS = {
    "Database connectivity": "A refused database connection means the client reached an endpoint that did not accept its connection. Verify the database hostname and port, check whether PostgreSQL is ready, and confirm private network routing. Authentication errors require a separate credential check.",
    "Container memory": "An OOMKilled container exceeded a memory limit. Check peak working-set memory and recent resource-limit changes. Inspect the previous container logs before adjusting memory requests and limits. Exit code 137 alone does not prove an out-of-memory kill.",
    "Readiness probes": "A failing readiness probe removes a pod from service endpoints. Check the configured HTTP path and port. Inspect the application startup time and verify that its dependencies are ready before changing the probe delay.",
    "Image pull failures": "ImagePullBackOff indicates that Kubernetes is retrying a failed image pull. Check the image repository and tag, inspect pod events, and verify that the image pull secret grants read access to the registry.",
}


class Tenant(Contract):
    owner: str = Field(min_length=1, max_length=128, pattern=r"^[A-Za-z0-9_-]+$")


class Document(Tenant):
    title: str = Field(min_length=1, max_length=140)
    text: str = Field(min_length=1, max_length=60000)


class Question(Tenant):
    question: str = Field(min_length=2, max_length=1200)


class Citation(Contract):
    source: int = Field(ge=1, le=4)
    quote: Short


class Grounded(Contract):
    answer: Short
    citations: list[Citation] = Field(max_length=4)
    supported: bool


class Knowledge:
    def __init__(self, *, seed=True):
        self.embedding = os.getenv("EMBEDDING_MODE", "lexical")
        self.collection = {
            "lexical": "cloudops_hash_v1",
            "semantic": "cloudops_bge_small_en_v1",
        }.get(self.embedding)
        if not self.collection:
            raise ValueError("Invalid embedding mode")
        url = os.getenv("QDRANT_URL")
        self.client = (
            QdrantClient(
                url=url, api_key=os.getenv("QDRANT_API_KEY") or None, timeout=12
            )
            if url
            else QdrantClient(path=os.getenv("QDRANT_PATH", "data/qdrant"))
        )
        self.encoder = HashingVectorizer(
            n_features=512, alternate_sign=False, stop_words="english"
        )
        size = (
            512
            if self.embedding == "lexical"
            else self.client.get_embedding_size(MODEL)
        )
        if not self.client.collection_exists(self.collection):
            self.client.create_collection(
                self.collection,
                vectors_config=models.VectorParams(
                    size=size, distance=models.Distance.COSINE
                ),
            )
        if url:
            self.client.create_payload_index(
                self.collection,
                field_name="owner",
                field_schema=models.PayloadSchemaType.KEYWORD,
                wait=True,
            )
        if seed:
            for title, text in RUNBOOKS.items():
                self.ingest("__shared__", title, text)

    def vector(self, text):
        if self.embedding == "semantic":
            return models.Document(text=text, model=MODEL)
        return self.encoder.transform([text]).toarray()[0].tolist()

    def ingest(self, owner, title, text):
        text = redact(text).strip()
        if not text:
            raise HTTPException(422, "Document is empty")
        digest = hashlib.sha256(text.encode()).hexdigest()[:16]
        paragraphs = [text[i : i + 1000] for i in range(0, len(text), 850)]
        points = []
        for i, part in enumerate(paragraphs):
            point_id = str(
                uuid.uuid5(uuid.NAMESPACE_URL, json.dumps([owner, title, digest, i]))
            )
            points.append(
                models.PointStruct(
                    id=point_id,
                    vector=self.vector(part),
                    payload={
                        "owner": owner,
                        "title": title,
                        "revision": digest,
                        "chunk": i + 1,
                        "text": part,
                    },
                )
            )
        self.client.upsert(self.collection, points=points, wait=True)
        return {"title": title, "revision": digest, "chunks": len(points)}

    def forget(self, owner, *, current_only=False):
        if owner == "__shared__":
            raise HTTPException(422, "Reserved document owner")
        selector = models.FilterSelector(
            filter=models.Filter(
                must=[
                    models.FieldCondition(
                        key="owner", match=models.MatchValue(value=owner)
                    )
                ]
            )
        )
        collections = (
            [self.collection]
            if current_only
            else ["cloudops_hash_v1", "cloudops_bge_small_en_v1"]
        )
        for collection in collections:
            if self.client.collection_exists(collection):
                self.client.delete(collection, points_selector=selector, wait=True)

    def ask(self, payload):
        question = redact(payload.question)
        scope = models.Filter(
            must=[
                models.FieldCondition(
                    key="owner",
                    match=models.MatchAny(any=[payload.owner, "__shared__"]),
                )
            ]
        )
        hits = self.client.query_points(
            self.collection,
            query=self.vector(question),
            query_filter=scope,
            limit=4,
            score_threshold=0.17 if self.embedding == "lexical" else 0.68,
        ).points
        sources = [
            {
                "source": i,
                "title": p.payload["title"],
                "chunk": p.payload["chunk"],
                "revision": p.payload["revision"],
                "text": p.payload["text"],
                "score": float(p.score),
            }
            for i, p in enumerate(hits, start=1)
        ]
        engine = mode()
        answer = "The retrieved documentation does not contain enough information to answer this question."
        supported = False
        if sources and engine == "openrouter":
            result = generate(
                Grounded,
                "Answer only using numbered excerpts. Set supported=false when the answer is missing. Use bracketed source numbers such as [1] in the answer. For each supporting statement provide a citation with an exact quote and its 1-based source number.",
                {"question": question, "sources": sources},
            )
            if result.supported:
                if not result.citations or any(
                    c.source > len(sources)
                    or c.quote not in sources[c.source - 1]["text"]
                    for c in result.citations
                ):
                    raise HTTPException(502, "Answer contained unverifiable citations")
                sources = [
                    dict(sources[c.source - 1], text=c.quote) for c in result.citations
                ]
                answer, supported = result.answer, True
        elif sources:
            answer = "Closest documentation excerpt:\n" + sources[0]["text"]
        return {
            "answer": answer,
            "supported": supported,
            "mode": engine,
            "embedding": self.embedding,
            "sources": sources,
        }


_lock = threading.Lock()
_store = None


def knowledge():
    global _store
    with _lock:
        if _store is None:
            _store = Knowledge()
        return _store
