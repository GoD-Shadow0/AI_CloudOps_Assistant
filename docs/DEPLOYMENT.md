# Hosted deployment

## Current demo

The [Vercel production alias](https://ai-cloudops-assistant.vercel.app) points to the staging stack. The [public backend health endpoint](https://backend-staging-f0e9db30.up.railway.app/health) is on Railway. FastAPI has no public domain. The deployment uses Vercel Hobby and Railway Free. The backend connects to Neon and R2. FastAPI connects to Qdrant Cloud and the free OpenRouter model documented in [local setup](LOCAL_SETUP.md#openrouter-on-the-native-launcher).

Railway service settings are configured directly. The backend runs a read-only Neon check before deployment. Migrations are administered separately. The paginated release uses `92adbe3` for NestJS and the Vercel frontend and `f61c17d` for FastAPI. The frontend was deployed from `frontend/` with the Vercel CLI. A GitHub push runs CI and leaves those hosted versions unchanged.

Deploy the backend first. The paginated frontend requires `GET /workspace`, which returns 401 for a signed-out request. When reverting to a backend without that endpoint, restore the earlier frontend first. The subsequent shared limiter requires migration nine before backend deployment. Keep the table during a code rollback.

For a release, check CI for the exact revision, record the previous pins and Vercel deployment, and update only the affected services. Use `vercel deploy --prod` from the linked frontend directory for a frontend release. Rebuild when the transfer origin changes. Run the [hosted checks](TESTING.md#hosted-checks) and [release walkthrough](../README.md#demonstrate-a-release-review). If a release fails, restore the previous compatible service pins or Vercel deployment. Review schema compatibility before rolling back code.

## Setting up another environment

1. Use the repository root for GitHub Actions. Verify the workflow passes for the exact commit selected for deployment. Each hosted service uses its own project directory.
2. Select an existing Neon database and test the migration chain on a nonproduction branch or restored copy. Set DATABASE_URL on the NestJS service. Use a direct connection for migration administration when required by your pooler configuration. Back up data before production migrations.
3. Set the Railway AI service root to ai-service, use its Dockerfile and health endpoint /health, and supply a private internal service token. For real AI, explicitly configure AI_MODE, OPENROUTER_MODEL and the secret key. Configure remote Qdrant, semantic embedding mode and a persistent model cache for a production search deployment. Warm the model before routing interactive traffic.
4. Use backend as the second Railway service root. Configure its Dockerfile, pre-deploy migration command, /health, JWT_SECRET, AI_INTERNAL_TOKEN, private AI_SERVICE_URL and FRONTEND_ORIGIN. Configure a private R2 bucket, token and STORAGE_PROVIDER=r2 for persistent object storage. Use provider selection consistently with the existing objects. When moving legacy local objects to R2, copy them preserving storage keys and verify the copies before switching providers.
5. Select frontend as the Vercel project root and Next.js as the framework. Set BACKEND_URL to the reachable NestJS origin. Set PUBLIC_ORIGIN to the HTTPS frontend domain. At **build time**, set NEXT_PUBLIC_TRANSFER_ORIGIN to the public HTTPS NestJS origin, and allow the frontend origin in NestJS CORS. Direct transfers keep a 10 MiB log outside the frontend function's request path and use a scoped bearer token.
6. Verify health, register a test account, run the seven user flows from the [testing guide](TESTING.md), and test tenant isolation on the target environment. Verify cost controls before enabling real model calls. The checked-in workflow runs verification on push, pull request, or manual dispatch.

The Railway configuration files live within their service directories. When configuring a monorepo, point Railway at each service's config file path explicitly if its project settings require it. Inspect the effective pre-deploy and health-check settings before releasing. [Railway configuration](https://docs.railway.com/reference/config-as-code) · [Vercel function limits](https://vercel.com/docs/functions/limitations)

R2 uses the account's R2 S3-compatible endpoint, region auto and Signature V4 via aws4fetch. The application does not require AWS services or an AWS SDK. Qdrant local mode and the PostgreSQL job queue keep local infrastructure small. PostgreSQL shares rate limits. Redis remains optional for higher-throughput workloads. [Cloudflare R2 API](https://developers.cloudflare.com/r2/api/s3/api/)
