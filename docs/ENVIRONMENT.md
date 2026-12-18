# Service configuration

The native launcher generates private local secrets. For separate processes and hosted services configure the following environment variables. Keep actual values in the runtime's secret store.

| Component | Name | Purpose |
| --- | --- | --- |
| Backend | DATABASE_URL | PostgreSQL connection URL used by Prisma, including TLS settings for Neon |
| Backend | JWT_SECRET | Independent random secret (32+ characters in production) for sessions and scoped log transfers |
| Backend and AI | AI_INTERNAL_TOKEN | Shared random secret (32+ characters in production) for internal analysis, retrieval, prediction and PDF calls |
| Backend | AI_SERVICE_URL | Private FastAPI origin. Local default is http://127.0.0.1:8000 |
| Backend | DATABASE_POOL_MAX | Optional maximum database connections per API process. The standalone embedded test runner sets 1 |
| Backend | PORT, HOST | HTTP listener. The service example sets port 3001 |
| Backend | FRONTEND_ORIGIN | Comma-separated permitted browser origins for direct file transfers |
| Backend | STORAGE_PROVIDER, LOG_STORAGE_DIR | local or r2. The default folder is uploads/logs relative to backend |
| Backend, R2 mode | R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY | Existing Cloudflare account, bucket, and bucket-scoped object credentials |
| Backend, R2 mode | LEGACY_LOG_STORAGE | Location of unprefixed keys, local for native and Compose, r2 by default in standalone R2 deployments. See [R2 setup](R2.md) |
| AI | AI_MODE | demo uses rules and retrieved excerpts. openrouter enables the configured external model |
| AI, OpenRouter mode | OPENROUTER_API_KEY, OPENROUTER_MODEL | API key and exact model identifier with structured-output support |
| AI | EMBEDDING_MODE | lexical uses hashed word features. semantic uses the CPU FastEmbed model |
| AI | QDRANT_PATH | Embedded Qdrant directory, defaults to data/qdrant |
| AI | QDRANT_URL, QDRANT_API_KEY | Remote Qdrant endpoint and its access key, when configured |
| AI | FASTEMBED_CACHE_PATH | Optional persistent cache for the downloaded semantic model |
| Frontend server | BACKEND_URL | NestJS origin used for authenticated API requests |
| Frontend server | PUBLIC_ORIGIN | Public browser origin including scheme. HTTPS configures secure cookies |
| Frontend build | NEXT_PUBLIC_TRANSFER_ORIGIN | Public NestJS origin for direct log upload and download on Vercel |
| Compose | POSTGRES_PASSWORD, JWT_SECRET, AI_INTERNAL_TOKEN | Independent random hex strings for the local stack |

The browser receives a short-lived scoped token only when performing a configured direct log transfer. OpenRouter, database, storage and internal service credentials belong on the server. The local Compose preset supports external AI and Qdrant configuration through the optional variables listed in `compose.yaml`.
