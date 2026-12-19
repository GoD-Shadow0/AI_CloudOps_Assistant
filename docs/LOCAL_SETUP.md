# Local setup

Use Node.js 24, npm, and 64-bit Python 3.13 or 3.14. The native launcher installs PostgreSQL through a backend development dependency. On Linux run it as an ordinary user. Docker is a separate setup option.

## Windows, from the project root

```powershell
npm.cmd ci --prefix backend
npm.cmd ci --prefix frontend
py -m venv ai-service/.venv
& ./ai-service/.venv/Scripts/python.exe -m pip install -r ai-service/requirements-dev.txt
Push-Location backend
npx.cmd --no-install prisma generate
Pop-Location
npm.cmd run build
npm.cmd run local
```

On macOS or Linux use `npm`, `npx`, `python3 -m venv ai-service/.venv`, and `ai-service/.venv/bin/python`. Run Prisma generate from `backend/`. If the Python environment lives elsewhere set `CLOUDOPS_PYTHON` to its interpreter.

Open the exact origin printed by the launcher. Defaults are frontend 3000, backend 3001, FastAPI 8000 and PostgreSQL 55432. Set `WEB_PORT`, `API_PORT`, `INTELLIGENCE_PORT`, or `LOCAL_PG_PORT` before startup if occupied. The first launch initializes the dedicated cluster. Future launches reuse it and run pending migrations. The launcher sets demo analysis and file-backed local Qdrant. A new account starts with an empty dashboard.

For local semantic search, install `ai-service/requirements-semantic.txt` in the same venv and set `EMBEDDING_MODE=semantic` before launching. The first lookup downloads the public model and can take longer than an interactive request. Warm it with the procedure in [AI and RAG](AI_AND_RAG.md).

## OpenRouter on the native launcher

Create a dedicated key in [OpenRouter settings](https://openrouter.ai/settings/keys). Keep it private. In `ai-service/.env.openrouter` fill in the first value, creating the file if needed.

```dotenv
OPENROUTER_API_KEY=
OPENROUTER_MODEL=nvidia/nemotron-3.5-super-vl:free
```

The file is ignored by Git and excluded from the AI Docker build. Shell values override file values. The two native OpenRouter commands require a model ending in `:free` that supports [structured outputs](https://openrouter.ai/docs/guides/features/structured-outputs). Availability and quotas can change.

1. Run `npm.cmd run check:openrouter` at the project root. This sends a synthetic connection error through the real analysis adapter and checks the returned evidence without starting PostgreSQL.
2. Stop the demo launcher with Ctrl+C before running `npm.cmd run local:openrouter`. This reuses the local database. Pending analysis jobs can resume immediately. Only use this mode with data approved for external processing. Log excerpts, chat questions and retrieved passages can reach OpenRouter and the selected provider.
3. Analyze a new deployment with the [example log](examples/release.txt) and try the [runbook walkthrough](../README.md). Saved analyses retain their original engine. To return to demo mode, restart with `npm.cmd run local`.

## Run services independently

Copy each service's `.env.example` to a local environment file only when it has no existing configuration. In the frontend use `.env.local`. Configure PostgreSQL, generate independent secrets, and share the internal token between NestJS and FastAPI. Start from each service directory:

- Backend: `npx prisma generate`, `npx prisma migrate deploy`, then `npm run start:dev`. This applies migrations to the configured database. Use a dedicated development database here.
- AI: `python -m uvicorn app.main:app --env-file .env --port 8000` using the venv interpreter.
- Frontend: `npm run dev`. Its server-side gateway reads `BACKEND_URL`.

Rebuild with `npm run build` at the root after editing source used by the native launcher. Apply new migrations with `migrate deploy`. Existing databases retain their four historical migrations.
