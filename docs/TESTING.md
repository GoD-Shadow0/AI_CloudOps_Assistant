# Verification

## Offline backup and recovery

Run `npm.cmd run test:recovery` after installing backend dependencies. The drill builds a disposable PGlite database from the migrations, seeds all nine tables, saves a compressed database image in memory, closes the source and restores into a new instance. It compares every row before exercising cascades and both cleanup triggers on the restored fixture. CI also runs this drill.

This tests the local database image format and application relationships. It creates no persistent live backup and does not verify Neon point-in-time restore, R2 object recovery, or Qdrant recovery. Keep any real recovery environment isolated from application workers and production storage credentials.

## Shared throttling

The integration suite uses a test-only endpoint on two Nest applications. Eight concurrent requests share a budget of three. The test requires three successes, five HTTP 429 responses, a Retry-After header and successful quota reset after expiry. PGlite uses one database connection. The native stack runs the same test with two independent connection pools. Avoid exhausting the public login budget for testing.

## Hosted checks

Run `npm.cmd run check:staging` from the repository root with Node.js 22 or 24. It checks the live registration page, Railway health and the signed-out dashboard response. It needs no environment files and creates no records.

For a release check on the project owner's staging deployment, run `npm.cmd run check:staging -- --isolation`. This creates two disposable accounts and one project and deployment. It verifies the session cookie flags, the owner's workspace, the second user's empty totals and denied reads of the owner's profile, project and deployment workspace. It checks the signed-in identity before deleting each test account, even if an assertion fails. An interruption or network failure can prevent cleanup. Investigate any cleanup error before rerunning. Neither check requests model inference.

## Local checks

The local Playwright pagination test creates 12 deployments in the disposable stack. It checks that a list opens with one gateway request, then exercises next and last pages, refresh, search, page size, status filters and the project history on a 375-pixel viewport. The backend integration suite covers tied timestamps, literal wildcard searches, invalid filters, ownership boundaries and dashboard totals.

From a prepared workspace, run the following in PowerShell. The backend and frontend use their checked-in npm lock files. Backend e2e and stack tests own their databases.

```powershell
npm.cmd --prefix backend run lint
npm.cmd --prefix frontend run lint
npm.cmd --prefix backend test -- --runInBand
npm.cmd --prefix backend run test:e2e
Push-Location ai-service
& ./.venv/Scripts/python.exe -m ruff check app tests train.py
& ./.venv/Scripts/python.exe -m pytest -q
Pop-Location
npm.cmd run build
$env:PLAYWRIGHT_CHANNEL='chrome'
npm.cmd run test:stack
node scripts/verify-compose.mjs
```

For bundled Chromium, leave PLAYWRIGHT_CHANNEL unset and run `npx playwright install chromium` in frontend. Linux CI installs its system dependencies with `npx playwright install --with-deps chromium`.

| Check | Coverage |
| --- | --- |
| Jest unit/controller tests | Auth, ownership, project/deployment services, logs, storage compensation and R2 signing with a local transport double |
| Supertest | Real multipart parsing, size boundary, invalid content, duplicate parts, PostgreSQL metadata, byte-for-byte download, scoped grants, rollback, tenant isolation and dashboard totals |
| Standalone backend e2e | A fresh PGlite PostgreSQL engine loads checked-in SQL migrations and accepts Prisma traffic over its socket. The test pool uses one connection for this single-connection engine |
| Native stack | Fresh PostgreSQL cluster, Prisma migrate deploy, FastAPI, NestJS and production Next.js. Authenticated API tests also cover persisted analysis, prediction, report generation and denial of cross-user PDF downloads |
| Playwright | Register and log in, create a project and deployment, update status, upload and preview a log, compare downloaded bytes, run demo analysis, obtain a prediction, download a PDF, index a runbook, inspect its citation, sign out and sign back in on mobile to find the saved report |
| Pytest | Internal auth, validation, credential masking, provider timeout/error/malformed output, tenant filtering and erasure, grounded citations, unsupported questions, model provenance and PDF renderer |
| Compose | Builds all service images, waits for migrations and health, runs the real browser workflow, and tears down the isolated test project |
| Manual AI checks | Use the semantic warm-up and query a known runbook. Real OpenRouter, remote Qdrant and R2 account smoke tests require configured services and approval |

Browser screenshots, the downloaded verification PDF, and failure traces are under the ignored .runtime directory. Native and Compose browser runs use the same routine. Run them sequentially to keep those artifacts distinct.

The default tests use a labelled demo engine or mocked upstream OpenRouter responses. The stored prediction is actual inference using a model trained on synthetic data. See [project status](PROJECT_STATUS.md) for executed results and verification boundaries.
