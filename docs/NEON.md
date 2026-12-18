# Neon PostgreSQL

The application can run locally against a hosted Neon database. The default local launcher and test suites continue to use their own PostgreSQL databases. No local users or deployments are copied into Neon.

## Connection and verification

The Neon scripts read DATABASE_URL from backend/.env. The optional shell variable NEON_DATABASE_URL takes precedence for these scripts only. Use a Neon endpoint URL with the default public schema. Both direct and pooled endpoint forms are accepted. Keep credentials out of source control, screenshots and shell history.

Run `npm.cmd run check:neon` from the workspace root. The check verifies TLS on both endpoints, opens read-only transactions and compares completed Prisma migration names and SHA-256 checksums with the checked-in files. It tolerates Windows line endings. It does not inspect application rows or detect manual schema changes. A pending list means the database needs an upgrade before launch.

## Existing database upgrades

Confirm the target branch and recovery plan with the owner before applying schema changes. Rehearse against a separate development branch or backup when available. With authorization, use Prisma migrate deploy from backend with DATABASE_URL explicitly set to the intended direct connection. The Prisma CLI reads DATABASE_URL independently of the launcher's NEON_DATABASE_URL override. Never use reset or db push for this upgrade.

The four migrations after log management add AIAnalysis, Prediction, Report and PendingDeletion, their indexes, and triggers for cleanup on user and log deletion. The final migration makes cleanup scheduling timezone-aware. Creating indexes and triggers can briefly lock existing tables. Existing local log bytes are not transferred to cloud storage.

## Launch

After the check reports all migrations applied, `npm.cmd run local:neon` uses the pooled connection for NestJS, plus OpenRouter, R2 and Qdrant Cloud. Configure the same provider settings as local:full. The launcher does not migrate Neon. It keeps local session secrets separate per endpoint and database. Unprefixed legacy log keys use backend/uploads/logs, so ensure those files are available. Background analysis and cleanup can resume on startup. Only use the launcher with data approved for those providers.

Use `npm.cmd run local:full` to keep the hosted AI and storage services with the existing local PostgreSQL workspace. Run `node --test backend/scripts/neon.test.mjs` to verify connection parsing and migration checks offline.
