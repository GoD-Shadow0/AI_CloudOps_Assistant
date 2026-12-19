# AI CloudOps Assistant engineering handover

December 19, 2026

[Open the hosted demo](https://ai-cloudops-assistant.vercel.app) or follow the local walkthrough below. The public demo uses staging services. Use synthetic data.

## Run a release review

In PowerShell at the prepared workspace root, run `npm.cmd run local` and open [the dashboard](http://127.0.0.1:3000). Register an account, create a project and a failed staging deployment, then follow the [sample log walkthrough](../README.md). Stop with Ctrl+C. The launcher keeps its own PostgreSQL data and files under `.runtime/local/`. It does not use the database in backend/.env. For other machines, see [local setup](LOCAL_SETUP.md) or [Docker](DOCKER.md).

## How the application works

1. Next.js provides the responsive dashboard, project and deployment screens, log viewer, analysis, chat, predictions, reports and account settings. Its gateway keeps the session token in an HTTP-only cookie. NestJS verifies JWTs and checks ownership before accessing records.
2. Prisma connects NestJS to PostgreSQL. Each user owns projects and each project has deployments. A deployment can have one LogFile, linked to an AIAnalysis and its Prediction. Report records retain snapshots for later PDF downloads. PendingDeletion tracks storage cleanup after cascades. The [ERD](database/database.md) describes the nine migrations.
3. NestJS accepts one UTF-8 log up to 10 MiB under multipart field `file`. Metadata lives in PostgreSQL and bytes live on disk or in a private R2 bucket. For large transfers through a hosted UI, the browser can contact NestJS directly using a 90-second grant restricted to one deployment and action.
4. Analysis requests return HTTP 202. A worker claims a database lease, reads the file and invokes private FastAPI with a service token. Expired leases allow restart recovery without a separate queue server. A crash before saving a successful response can repeat a provider call.
5. FastAPI masks common credentials and bounds the log excerpt. Local demo rules generate findings. In live mode OpenRouter returns structured explanations, severity, evidence and corrective actions. The service checks quotations against the input before results reach the dashboard. Masking can miss secrets.
6. Documentation ingestion splits runbooks into chunks in Qdrant. Searches filter by account. Local defaults use lexical matching and return excerpts. Semantic mode uses FastEmbed BGE vectors. Generated answers use retrieved sources and validate citations. See [AI and retrieval](AI_AND_RAG.md).
7. FastAPI scores risk after analysis and renders PDF downloads from saved snapshots. The [architecture](architecture/architecture.md) shows the service boundaries and the [security guide](SECURITY.md) covers account isolation and operational limits.

## API reference

Use the [endpoint table](api/api.md) for methods and payloads or import the [22-request Postman collection](api/CloudOps.postman_collection.json). Start with registration and login, then set the project and deployment IDs from the responses.

| Task | Routes |
| --- | --- |
| Session and profile | /users, /auth/login, /auth/profile |
| Dashboard and release history | /dashboard, /projects, /deployments, /deployments/:id/workspace |
| File operations | /logs/deployment/:id and its /transfer and /download routes |
| Review | /deployments/:id/analysis, /deployments/:id/prediction, /deployments/:id/reports |
| Knowledge and exports | /documents, /chat, /reports, /reports/:id/download |

## Interpreting predictions

The versioned logistic regression uses historical failure rate, prior deployment count, environment, errors and warnings. It excludes the current outcome. The training script generated 2,400 synthetic examples with seed 42 and used a stratified split. On 600 held-out examples, accuracy reached 69.33% against a 63% majority baseline, ROC AUC reached 0.7122 and the Brier score was 0.2031. These results establish performance on the simulation only. Validate on real time-ordered releases before using scores for release decisions. See [model methodology](ML_MODEL.md).

## Verification and release status

Docker Compose rebuilt the application and passed the same browser workflow as the native installation. The verifier removed its disposable containers, volumes, network and application images.

Both production builds and linters passed. The backend passed 64 unit tests, 11 HTTP tests and 3 Neon configuration checks. The AI service passed 19 tests. The native stack applied all nine migrations, repeated the HTTP suite and passed the release and pagination browser workflows. With owner authorization, Prisma applied four pending migrations to the existing Neon database. The original tables matched their pre-migration counts and SHA-256 fingerprints. See the [verification record](PROJECT_STATUS.md) and [test commands](TESTING.md).

Local semantic retrieval ran against embedded Qdrant. Live OpenRouter checks verified log evidence and a cited runbook answer using synthetic data. The live R2 adapter check verified upload, exact byte retrieval, deletion and a subsequent 404 for one synthetic object. Qdrant Cloud passed live semantic retrieval, tenant isolation and synthetic document cleanup.

The [hosted release](PROJECT_STATUS.md#hosted-verification--december-19-2026) passed a browser walkthrough and a separate two-account isolation check. GitHub Actions passed for the deployed backend. The AI service is reachable only through Railway's private network.

## Operating the staging deployment

Use the [environment reference](ENVIRONMENT.md) and [deployment runbook](DEPLOYMENT.md) to reproduce these settings in a separate environment.

- Provide DATABASE_URL for Neon, independent JWT_SECRET and AI_INTERNAL_TOKEN values, the private AI_SERVICE_URL and FRONTEND_ORIGIN. Give FastAPI the same internal token.
- Configure BACKEND_URL, PUBLIC_ORIGIN and the build-time NEXT_PUBLIC_TRANSFER_ORIGIN for the frontend.
- Select STORAGE_PROVIDER=r2 and configure bucket credentials. For remote semantic retrieval supply QDRANT_URL, QDRANT_API_KEY and EMBEDDING_MODE=semantic. For live generation set AI_MODE=openrouter, OPENROUTER_MODEL and OPENROUTER_API_KEY.
- Free-tier capacity and model availability may vary. PostgreSQL now shares request limits across replicas. Before wider use, review proxy identity, retention, provider permissions and live backup recovery. The offline restore passed. The staging model replay underperformed the always-success baseline. See [security](SECURITY.md).
