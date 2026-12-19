# Log analysis and documentation retrieval

## Analysis

The backend checks the private AI health endpoint before sending data. It waits up to 25 seconds for queued analysis and up to eight seconds for other operations. Only a queued analysis that receives HTTP 502 gets one automatic retry after one second. This can consume a second free model request. A timeout or rate limit does not trigger this retry. If analysis still fails, review the error before selecting **Retry analysis**.

NestJS checks deployment ownership and upserts one job per log. A worker claims an eligible job with a conditional update, random lease and two-minute expiry. It fetches bytes through the storage abstraction and sends them to FastAPI over the private service boundary. A restarted worker can recover abandoned jobs. The result update must match the lease. Crashes between a successful provider call and database commit can cause a later provider call to be repeated.

FastAPI counts error and warning lines, masks common credentials and private-key blocks, selects bounded signal lines plus head and tail context, and passes that excerpt as untrusted input. OpenRouter receives a JSON-schema request with deterministic temperature and required structured-output routing. Pydantic validates the response and checks evidence quotations against the excerpt. Nest independently checks the result before storing it.

The demo engine returns deterministic findings, explicitly labels its mode, and never calls OpenRouter. The real adapter maps credential problems, timeouts, rate limits, malformed content and upstream errors into user-facing failures. Switch to OpenRouter only after choosing a compatible model and authorizing that account's usage. [OpenRouter structured outputs](https://openrouter.ai/docs/guides/features/structured-outputs)

## Retrieval

The ingestion endpoint accepts plain text. The UI can extract text from a local .txt or .md file. Four shared operational runbooks make the first search useful. The service redacts common secrets, chunks text into 1,000-character windows with 150 characters of overlap, computes vectors, and writes payloads to Qdrant. Deterministic IDs include owner, title, content revision and chunk position. Resubmitting identical content under the same title is idempotent. Modified text creates a distinct cited revision.

Semantic mode uses FastEmbed with the published BAAI/bge-small-en model. The collection dimension comes from the client. Document and query inference use the same model and cosine distance. A credential-free lexical preset uses 512 hashed word features in its own collection. Local storage persists Qdrant data to disk. A configured QDRANT_URL uses the remote server. For remote collections, initialization creates a keyword payload index for **owner** to support filtered queries. [Qdrant FastEmbed example](https://qdrant.tech/documentation/fastembed/fastembed-semantic-search/)

Every query filters by the authenticated owner or the reserved shared-runbook owner. The service retrieves up to four candidates above the mode's score threshold. In demo mode it returns identified excerpts. In OpenRouter mode it submits the question and retrieved sources, requires a support flag and exact source quotations, and validates every cited source and quote. A model may still misinterpret valid evidence. Empty retrieval and unsupported model answers produce an explicit insufficient-information response.

Install `requirements-semantic.txt`, choose a writable model cache, then warm a local model from the AI directory before the first interactive query. This downloads public weights and uses local CPU. Example for a standalone local environment:

```powershell
$env:EMBEDDING_MODE='semantic'
$env:FASTEMBED_CACHE_PATH=(Join-Path (Get-Location) '../.runtime/embedding-models')
& ./.venv/Scripts/python.exe -c "from app.knowledge import Knowledge; k=Knowledge(); print(k.embedding); k.client.close()"
```

Use one AI process with file-backed Qdrant. Use a remote Qdrant instance when running multiple AI replicas. Different embedding modes index documents independently. Re-ingest the desired documents when switching modes.

## Qdrant Cloud

1. In [Qdrant Cloud](https://cloud.qdrant.io/), [create a free cluster](https://qdrant.tech/documentation/cloud/create-cluster/) using Google Cloud or Azure. Choose a nearby available region. Keep your original runbooks because inactive free clusters can be deleted.
2. In cluster details copy the [HTTPS cluster endpoint](https://qdrant.tech/documentation/cloud/cluster-access/) and create a [Database API key](https://qdrant.tech/documentation/cloud/authentication/) with access to create the collection and keyword index, write points, query and delete points. Keep the key private.
3. Enter the two settings below in `ai-service/.env.qdrant`. The launcher accepts a cloud.qdrant.io cluster hostname over HTTPS with an optional REST port of 6333 or 443. Shell settings take precedence.

```dotenv
QDRANT_URL=
QDRANT_API_KEY=
```

4. Install `requirements-semantic.txt` in the AI virtual environment if needed. Run `npm.cmd run check:qdrant` at the root. This initializes the semantic collection and owner index, inserts one synthetic document, checks retrieval and isolation, removes the test owner's points and checks again. The collection and index remain available. No OpenRouter or R2 requests are needed.
5. Run `npm.cmd run local:qdrant` for cloud retrieval with excerpt answers and disk logs, or `npm.cmd run local:full` for cloud retrieval with OpenRouter and R2. Both run the application locally and share a dedicated PostgreSQL workspace per cluster hostname. This keeps account deletion jobs tied to the correct document store. Register on first use. Existing local data stays separate. The older `local:cloud` command continues to use local Qdrant.

FastEmbed runs locally. Remote Qdrant receives embeddings, document chunks, titles, revisions and owner identifiers. Use sanitized documents. The first search indexes the shared runbooks. In OpenRouter mode selected excerpts and the question also reach the configured model provider.
