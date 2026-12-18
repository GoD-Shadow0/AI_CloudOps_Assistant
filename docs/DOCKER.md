# Docker Compose

Run from the workspace root with Docker Engine and the Compose v2 plugin. Generate a local .env containing independent random secrets if the file does not yet exist:

```powershell
node -e "const f=require('node:fs'),c=require('node:crypto');f.writeFileSync('.env',['POSTGRES_PASSWORD','JWT_SECRET','AI_INTERNAL_TOKEN'].map(k=>k+'='+c.randomBytes(32).toString('hex')).join('\n')+'\n',{flag:'wx'})"
docker compose up --build -d --wait
```

Open http://localhost:3000. The frontend and NestJS bind published ports on loopback. PostgreSQL and FastAPI stay on the Compose network. The migration service completes before the API starts. Database, documents and logs persist in named volumes. The initial build requires network access to package registries and base images.

Use `docker compose ps` for health, `docker compose logs --tail 100 backend ai` for service diagnostics, and `docker compose down` to stop the stack while retaining its data. Avoid removing named volumes when you intend to keep your local account and uploads.

The automated Compose check starts a fresh, uniquely named project on temporary host ports, uses generated credentials, runs a browser test and removes only its own test containers and volumes. Run `node scripts/verify-compose.mjs` after installing the frontend test dependencies and a Playwright browser.
