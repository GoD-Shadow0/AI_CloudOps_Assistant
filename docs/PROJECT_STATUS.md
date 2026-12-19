# Project status

## Shared limits, recovery and model evaluation · December 19, 2026

The backend now shares PostgreSQL counters across replicas. Both Neon connection paths verified the nine migration checksums. The integration suite exercised two application instances with independent PostgreSQL pools. The offline backup drill restored all nine fixture tables and verified cascades and cleanup triggers. A live provider recovery drill remains outstanding.

The [real staging replay](ML_MODEL.md) scored six of eight releases correctly. It missed the only failure and underperformed always predicting success. It remains an advisory synthetic model.

## Hosted verification · December 19, 2026

The [live demo](https://ai-cloudops-assistant.vercel.app) runs on Vercel Hobby with a public Railway staging backend and a private AI service. [GitHub Actions passed](https://github.com/GoD-Shadow0/AI_CloudOps_Assistant/actions/runs/50464673090) for release `92adbe3`. Checks included 63 backend unit tests, ten integration tests, both builds, lint, the local stack and Docker Compose.

| Area | Observed result |
| --- | --- |
| Pagination | With 12 live test deployments, Chrome recorded one initial gateway request. The second page contained two rows. Reload, status filtering, page size, filename search and the logs, analysis and prediction histories passed. This measures request count, not end-to-end latency. |
| Browser | Registration, project and deployment creation, status update, R2 log preview and exact download, prediction, PDF generation, cited chat, mobile logout, login and saved report access passed. |
| Analysis | A single click completed with one successful analysis POST. The live AI service was awake. A delayed local server verified startup recovery. Simulated HTTP 502 responses verified one retry and a stop after a second failure. |
| Account separation | Two hosted sessions verified secure cookie flags, denied cross-account reads and independent dashboard totals. Neon confirmed zero temporary accounts and zero outstanding deletion jobs after cleanup. |
| Local provider | The free staging model passed a synthetic structured analysis and evidence check. The older model below is historical. |

See [hosted checks](TESTING.md#hosted-checks) for repeatable verification and [deployment](DEPLOYMENT.md) for release steps.

## Local verification · December 15, 2026

Registration through report download and cited runbook search works in the local stack. The dashboard now links to recent failures. The browser test checks log preview, original file bytes and a saved report after a second login on mobile.

| Check | Outcome |
| --- | --- |
| NestJS and Next.js builds and ESLint | Passed |
| Backend unit tests | 52 passed across 14 suites |
| R2 | Live upload, byte comparison, deletion and subsequent missing-object check passed. Provider switching, bucket mismatch and error tests passed locally |
| Standalone HTTP tests | 9 passed across 3 suites, including upgrade with existing records |
| Native PostgreSQL | Eight migrations applied, 9 HTTP tests passed, Chrome workflow passed |
| Neon PostgreSQL 18 | Applied the four pending migrations with Prisma. Direct and pooled TLS checks confirmed all eight checksums. Original row counts and content fingerprints matched after migration |
| Docker Compose | Built the service images, passed the Chrome workflow in 7.3 seconds and removed isolated test resources |
| Demo guide | The sample question retrieved the staging runbook first. Local documentation links resolved |
| AI service | 17 pytest tests passed with two dependency deprecation warnings. Ruff checks passed |
| Networked Qdrant | Authenticated local server passed BGE retrieval, owner isolation and cleanup. Qdrant Cloud passed live semantic retrieval, owner isolation and cleanup |
| Live OpenRouter | Validated structured analysis against a synthetic log and a cited answer against the example runbook with meta/muse-ember-1.1:free |
| Semantic retrieval | Local BGE and Qdrant ranked the database connectivity runbook first for a refused PostgreSQL connection |

See the [engineering handover](ENGINEERING_HANDOVER.md) for deployment boundaries and the [test guide](TESTING.md) for repeatable commands.

## Hosted integration verification

The local Next.js gateway and NestJS API used the live Neon, R2, Qdrant Cloud and OpenRouter services. A temporary account registered and signed in, created a project and deployment, checked dashboard totals, uploaded and downloaded a log byte-for-byte, completed an analysis, saved a risk prediction and downloaded a PDF. The first chat request returned HTTP 502. An isolated model check and a second complete run passed, including a cited semantic answer from the synthetic runbook. The first error was not reproduced.

After cleanup, all original tables matched their baseline counts and aggregate content fingerprints. The two cleanup triggers were enabled. Prisma reported zero schema differences after the local schema was aligned with the migrated foreign keys.

## Initial audit · November 29, 2026

At the initial audit only `backend/` had Git metadata. The Next.js UI and FastAPI app were starter pages. The current repository includes all three services, Docker configuration and GitHub Actions.

NestJS already implemented registration at `POST /users`, login, JWT profiles, project ownership, deployment creation and history, and a single log per deployment. The four original Prisma migrations match these relationships. ProjectsModule and DeploymentsModule export their services correctly. The initial backend build and all 47 tests across 13 suites passed. The log tests invoked methods directly and bypassed multipart parsing.

The upload controller uses one Multer interceptor named `file`. The existing file validator expects identifiable magic bytes, which ordinary text logs lack. The existing size pipe runs after buffering. The backend ignore pattern also hides `src/logs/`. A database diagnostic prints private connection and user data. The supplied manual upload script overwrites an existing fixture and does not verify the successful upload path.

## Resolution of the upload issue

Real multipart requests reproduced rejection of valid text. Validation now checks the text content and enforces the 10 MiB limit during parsing. Tests distinguish duplicate file parts and incorrect field names from invalid content. The original Postman payload was unavailable, so its precise failure remains unconfirmed. Tests also cover ownership, rollback, and deletion of stored files. Cleanup uses the database clock and timezone-aware timestamps.
