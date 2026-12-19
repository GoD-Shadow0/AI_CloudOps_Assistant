# API reference

Local NestJS base URL: `http://127.0.0.1:3001`. Send JSON except for log uploads. Protected routes require `Authorization: Bearer <access_token>`. IDs are opaque strings. The browser uses the Next.js gateway and its HTTP-only session cookie.

| Method and path | Input and result |
| --- | --- |
| GET /health | Public process health |
| POST /users | Register with name, email, password. Returns public profile, 201 |
| POST /auth/login | Email and password. Returns access_token, 201 |
| GET /auth/profile | Authenticated userId and email |
| GET /users, GET /users/:id | Current user's public profile. Collection form returns an array |
| PATCH /users/:id, DELETE /users/:id | Update or delete own account |
| POST /projects, GET /projects | Create using name and optional description, or list owned projects |
| GET, PATCH, DELETE /projects/:id | Read, edit or delete an owned project |
| POST /deployments | projectId and environment. Initial status PENDING |
| GET /deployments | All owned deployments with log, analysis and prediction. Optional status filter |
| GET /deployments/project/:projectId | Project history in reverse chronological order |
| GET /deployments/:id | Deployment fields |
| GET /deployments/:id/workspace | Project, log metadata, analysis status/result and prediction |
| PATCH /deployments/:id/status | status is PENDING, IN_PROGRESS, SUCCESS or FAILED |
| POST /logs/deployment/:id | One multipart file part named file |
| GET /logs/deployment/:id | Saved log metadata |
| GET /logs/deployment/:id/download | Original bytes with attachment headers |
| POST /logs/deployment/:id/transfer | action is upload or download. Returns a 90-second, single-deployment, single-operation bearer token |
| POST /deployments/:id/analysis | Queues a durable job, 202. Returns id and status. Repeating after failure requests another attempt |
| POST /deployments/:id/prediction | Requires completed analysis. Returns the stored score, probability, category, provenance, version and input features |
| POST /documents | title (1–140 characters) and text (1–60,000). Returns title, content revision and chunk count |
| POST /chat | question (2–1,200 characters). Returns answer, supported, mode, embedding and sources |
| POST /deployments/:id/reports | Requires a prediction. Captures an immutable report snapshot and returns report metadata |
| GET /reports, GET /reports/:id/download | List owned reports or render the stored snapshot as PDF |
| GET /dashboard | Totals, status counts, recent deployments/logs/analyses, seven UTC days of trends and risk category counts |
| GET /workspace | Signed-in user's current view, filtered and paged on the server. See below. |

The frontend's `POST /api/gateway/logout` clears its session cookie. Standalone clients discard their JWT. A previously copied bearer token remains valid until expiry or account deletion.

## Workspace pages

`GET /workspace?view=deployments&page=2&limit=10&status=FAILED&q=stage` returns the second page of matching deployments for the authenticated user. The response includes the user's public profile, arrays named `projects`, `deployments`, and `reports`, and the filtered `total`. Unused arrays are empty. The overview also includes `dashboard` and the latest three failures.

- Use `view=projects`, `deployments`, `logs`, `analysis`, `predictions`, or `reports` for lists. Specify a project ID with `view=projects&id=...` for its deployment history. A deployment ID on a deployment-related view loads full details. The `overview`, `settings` and `chat` views do not use pagination.
- Pages start at 1. Limits are 10 (default), 20 or 50. Results sort by creation time and then ID, newest first. Inserts or deletions can shift results between page requests.
- Search up to 120 characters using `q`. Project lists search names, reports search titles and deployment lists search project names, environments, filenames and deployment IDs. Status filters refer to deployment status. Filtering precedes pagination.
- The original collection endpoints retain their existing response format. Use the workspace endpoint to bound list payloads.

## Log upload

Send exactly one file using `multipart/form-data`. Let the HTTP client construct the boundary. The size limit is 10 MiB inclusive. Supply a UTF-8 .txt or .log, or a UTF-8 .json containing valid JSON. A generic application/octet-stream is accepted after content validation. An extra file part, unexpected field, missing file, bad MIME, binary bytes or malformed JSON fails validation. Oversize input returns 413. The one-log-per-deployment constraint returns 409 on duplicates.

The original regression had two separate paths. A single valid text file reached Nest's binary signature validator and was rejected. Duplicate or differently named file parts are rejected by Multer. Supertest exercises both paths. The original Postman body was unavailable. To reproduce the successful path manually, import the [collection](CloudOps.postman_collection.json), set local account variables and select one file in the upload request.

## Polling and errors

Poll the deployment workspace while analysis is PENDING or PROCESSING. COMPLETED includes validated evidence, model and mode. FAILED includes a safe error message. A repeated analysis or prediction request reuses the one-to-one record. Reports support multiple snapshots. Unauthorized requests return 401. Access to another account's resource returns 403 or 404. Missing prerequisites return 409. Provider errors surface as a failed analysis or an HTTP error for interactive requests.

## Internal FastAPI protocol

NestJS sends JSON with `X-Internal-Token`. FastAPI exposes generated schemas at `/openapi.json`. Nest validates responses before persisting analysis or prediction.

| Internal POST endpoint | Request | Response |
| --- | --- | --- |
| /internal/analyze | log | summary, rootCause, possibleCauses, fixes, evidence, severity, mode, model, errors, warnings |
| /internal/documents | owner, title, text | title, revision, chunks |
| /internal/chat | owner, question | answer, supported, mode, embedding, sources with title, revision, chunk, score and text |
| /internal/predict | previousTotal, previousFailed, production, errors, warnings | riskScore, successProbability, category, modelVersion, trainingData |
| /internal/report | Stored project, deployment, log, analysis, risk and timestamp snapshot | application/pdf |
| /internal/forget | owner | Removes that account's chunks from existing collections |

FastAPI serves process health at `/health`.
