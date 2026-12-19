# PostgreSQL schema

Prisma manages the NestJS schema. The first four migrations establish users, projects, deployments and logs. Subsequent additive migrations create analysis, prediction, report and cleanup records. Use `prisma migrate deploy` with an explicit connection to the intended database. Never reset an existing project database for setup.

```mermaid
erDiagram
  User ||--o{ Project : owns
  Project ||--o{ Deployment : contains
  Deployment ||--o| LogFile : stores
  LogFile ||--o| AIAnalysis : analyzes
  AIAnalysis ||--o| Prediction : estimates
  User ||--o{ Report : owns
  Deployment ||--o{ Report : documents
```

| Table | Persisted fields and constraints |
| --- | --- |
| User | Opaque ID, name, unique email, bcrypt hash, created and updated timestamps |
| Project | Owner, name, optional description, timestamps. Indexed by owner |
| Deployment | Project, environment, status enum, timestamps. Indexed by project and creation time |
| LogFile | Unique deployment ID, unique object key, original name, MIME, byte length and timestamps |
| AIAnalysis | Unique log ID, job status, attempts, lease ID/expiry, safe error, validated JSON result and timestamps |
| Prediction | Unique analysis ID, input features, bounded failure and success probabilities, category, model version, training provenance and creation time |
| Report | Owner, deployment, title, immutable JSON snapshot and generation time, indexed by owner and time |
| PendingDeletion | Internal composite key (kind, key) and indexed retry timestamp for durable external cleanup |
| RateLimit | Shared per-handler counter keyed by digest, with an indexed server-clock expiry. Added by migration nine. |

Deleting a user or project cascades to its relational children. PostgreSQL triggers enqueue log-object deletion and user-document cleanup in the same transaction as the deletion. The worker performs idempotent cleanup after commit and retries later on service failure. Original log contents reside in local storage or R2. Generated PDFs are rendered from report snapshots on download. Semantic document chunks and vectors reside in Qdrant.

For an existing deployment, back up its database and object store together. Verify the migration history and test an upgrade on a separate branch or restored copy before applying the migrations to production.
