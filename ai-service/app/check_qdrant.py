"""Check the application's Qdrant collection with one disposable tenant."""

import os
from uuid import uuid4

from qdrant_client.http.exceptions import ResponseHandlingException, UnexpectedResponse

from .knowledge import Knowledge, Question


class VerificationError(Exception):
    pass


def verify(store):
    owner = "check-" + uuid4().hex
    title = "Synthetic rollback " + uuid4().hex
    question = "How should I roll back a failed deployment of the Orchid service?"

    def matches(user):
        result = store.ask(Question(owner=user, question=question))
        return any(source["title"] == title for source in result["sources"])

    try:
        store.ingest(
            owner,
            title,
            "To roll back a failed Orchid service deployment, restore the previous stable release.",
        )
        if not matches(owner):
            raise VerificationError("Semantic retrieval failed")
        if matches(owner + "-other"):
            raise VerificationError("Tenant isolation failed")
    finally:
        store.forget(owner, current_only=True)
    if matches(owner):
        raise VerificationError("Cleanup verification failed")


def main():
    if not os.getenv("QDRANT_URL") or not os.getenv("QDRANT_API_KEY"):
        raise SystemExit("Configure QDRANT_URL and QDRANT_API_KEY first.")
    os.environ.update(AI_MODE="demo", EMBEDDING_MODE="semantic")
    try:
        store = Knowledge(seed=False)
        try:
            verify(store)
        finally:
            store.client.close()
    except VerificationError as exc:
        raise SystemExit(str(exc)) from None
    except UnexpectedResponse as exc:
        raise SystemExit(
            f"Qdrant returned HTTP {exc.status_code}. Check the database key and collection permissions."
        ) from None
    except (ResponseHandlingException, OSError, ValueError, RuntimeError, ImportError):
        raise SystemExit(
            "Qdrant check failed. Check connectivity, FastEmbed installation and model cache."
        ) from None
    print(
        "Qdrant semantic retrieval, tenant isolation and test document cleanup verified."
    )


if __name__ == "__main__":
    main()
