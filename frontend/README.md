# Next.js workspace

The App Router serves login, registration and the authenticated dashboard. Pages cover projects, deployments, logs, analysis history, documentation chat, predictions, PDF reports and settings. The gateway stores the session in an HTTP-only cookie and forwards authenticated requests to NestJS.

Run `npm ci` and `npm run dev` from this directory with `BACKEND_URL` in `.env.local`. Use `npm run lint` and `npm run build` to validate the frontend. The repository root includes the complete browser workflow under `npm run test:stack`.

[Vercel and direct transfers](../docs/DEPLOYMENT.md) · [Local setup](../docs/LOCAL_SETUP.md)
