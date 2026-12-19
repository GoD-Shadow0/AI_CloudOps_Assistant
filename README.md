# AI CloudOps Assistant

[![Verify CloudOps](https://github.com/GoD-Shadow0/AI_CloudOps_Assistant/actions/workflows/ci.yml/badge.svg)](https://github.com/GoD-Shadow0/AI_CloudOps_Assistant/actions/workflows/ci.yml)

A deployment workspace for developers and operators. Track a release, attach its log, inspect evidence from an analysis, consult runbooks, and export a PDF incident review. The overview uses the signed-in user's actual projects, deployments, analyses and predictions.

**[Open the live demo](https://ai-cloudops-assistant.vercel.app)** · [Create an account](https://ai-cloudops-assistant.vercel.app/register) · [Verification results](docs/PROJECT_STATUS.md)

The demo connects Vercel to Railway staging. Use the [sample log](docs/examples/release.txt) and [runbook](docs/examples/runbook.txt) for the [release review](#demonstrate-a-release-review). Use synthetic data only. Uploaded logs are stored in R2 and analysis sends an excerpt to OpenRouter. The first request after inactivity can take longer while services start.

## Run this checkout

For a first run, install Docker with Compose and Node.js, then run these commands in PowerShell from the directory where you want to clone the project. The setup creates local secrets and starts the app in demo mode. No cloud accounts are required.

```powershell
git clone https://github.com/GoD-Shadow0/AI_CloudOps_Assistant.git
cd AI_CloudOps_Assistant
node -e "const f=require('node:fs'),c=require('node:crypto');f.writeFileSync('.env',['POSTGRES_PASSWORD','JWT_SECRET','AI_INTERNAL_TOKEN'].map(k=>k+'='+c.randomBytes(32).toString('hex')).join('\n')+'\n',{flag:'wx'})"
docker compose up --build -d --wait
```

Open [the Docker workspace](http://localhost:3000). Run `docker compose down` to stop the services and retain your data. See [Docker setup](docs/DOCKER.md) for details.

### Run without Docker

Follow [local setup](docs/LOCAL_SETUP.md) to install dependencies and build once. On subsequent launches run the following from the repository root.

```powershell
npm.cmd run local
```

Open **http://127.0.0.1:3000**, choose **Create an account**, then **New project**. The launcher uses a dedicated native PostgreSQL cluster, the built Next.js and NestJS applications, and FastAPI. It generates its own local credentials, applies checked-in migrations, and retains data under `.runtime/local/` across restarts. Ctrl+C stops the services. The existing `backend/.env` database is separate.

For a fresh clone, install the dependencies and build first. See [local setup](docs/LOCAL_SETUP.md) or use [Docker Compose](docs/DOCKER.md).

For live analysis and chat, use the [OpenRouter setup](docs/LOCAL_SETUP.md#openrouter-on-the-native-launcher). The default launcher stays in demo mode.

For private cloud log storage, follow [Cloudflare R2 setup](docs/R2.md). Run `npm.cmd run local:r2` with demo analysis or `npm.cmd run local:cloud` with OpenRouter. Both commands run the application on this computer.

## Demonstrate a release review

For [Qdrant Cloud semantic search](docs/AI_AND_RAG.md#qdrant-cloud), use `npm.cmd run local:qdrant` or combine all three providers with `npm.cmd run local:full`. Both use a separate workspace for each cluster. Register there on first use.

1. Create a project, open it, and create a deployment in `staging`. Set its status to `FAILED`.
2. Upload [release.txt](docs/examples/release.txt) on the deployment page. **View log** previews the file and **Download log** retrieves the original bytes.
3. Choose **Analyze log**. The page refreshes when the persisted job completes. The default local engine labels its result **Development demo**. OpenRouter mode uses a configured structured-output model.
4. Generate a prediction, then a report. **Reports** lets you download the same snapshot later. The model explicitly identifies its synthetic training data.
5. Open **AI chat**, enter **Staging database** as the document title, paste the [example runbook](docs/examples/runbook.txt) and index it. Ask “Who should I contact if the staging database connection is refused after one retry?” Expand the source to check the instruction to contact the database on-call engineer. The local preset returns excerpts. Semantic retrieval and generated answers have independent settings.

## Engineering guides

For the hosted PostgreSQL option, see [Neon setup](docs/NEON.md). Run `npm.cmd run check:neon` for a read-only migration check. The other local launchers continue to use embedded PostgreSQL.

| Topic | Guide |
| --- | --- |
| Architecture and service boundaries | [Architecture](docs/architecture/architecture.md) |
| Database, ownership and migrations | [Database](docs/database/database.md) |
| REST API and upload contract | [API](docs/api/api.md) · [Postman collection](docs/api/CloudOps.postman_collection.json) |
| Local development and configuration | [Setup](docs/LOCAL_SETUP.md) · [Environment](docs/ENVIRONMENT.md) |
| AI, retrieval and risk estimates | [AI and RAG](docs/AI_AND_RAG.md) · [ML evaluation](docs/ML_MODEL.md) |
| Verification and operations | [Testing](docs/TESTING.md) · [Security](docs/SECURITY.md) · [Deployment](docs/DEPLOYMENT.md) |
| Delivery and verification | [Project status](docs/PROJECT_STATUS.md) · [Engineering handover](docs/ENGINEERING_HANDOVER.md) |
