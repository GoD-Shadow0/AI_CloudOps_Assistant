# NestJS API

NestJS authenticates users, checks ownership, validates file uploads, orchestrates FastAPI, and persists business data with Prisma. Start this service from this directory to preserve the default `uploads/logs/` path.

Generate the client with `npx prisma generate`. Run migrations with `npx prisma migrate deploy` against your chosen development database, then `npm run start:dev`. Production build and start commands are `npm run build` and `npm run start:prod`.

Run `npm test -- --runInBand`, `npm run test:e2e`, and `npm run lint`. The standalone e2e runner creates an isolated embedded PostgreSQL instance. The root stack test also exercises the API on native PostgreSQL.

[API contracts](../docs/api/api.md) · [Storage, ownership and security](../docs/SECURITY.md) · [Environment](../docs/ENVIRONMENT.md)
