# CodePilot AI

CodePilot AI is a full-stack AI code review platform with authentication, GitHub repository import, PR diff review, line-level findings, AI fixes, testing assistance, review analytics, and team workspaces.

## Features

- Email/password authentication with JWT sessions.
- GitHub token connection, repository browsing, branch/file selection, and PR diff loading.
- AI PR review with changed files, inline findings, severity labels, risk score, merge recommendation, and security analysis.
- AI fix generator with diff preview, accept/reject, copy, and download actions.
- Testing assistant that generates unit tests, missing edge cases, untested branches, and full test file output.
- Multi-language review support for JavaScript, TypeScript, Python, Java, C++, Go, and SQL.
- Review history with search and filters.
- Analytics dashboard with score graph, common mistakes, issue trends, and weekly improvement summary.
- Team workspaces with owner/admin/member roles, invites, shared projects, usage limits, and team review dashboard.

## Tech Stack

- Frontend: React, Vite, Prism, React Markdown.
- Backend: Node.js, Express, JWT, Zod, Helmet, rate limiting, Morgan, Gemini API.
- Persistence: local JSON store for development. The data model is separated in `BackEnd/src/data/store.js` and can be moved to MongoDB/PostgreSQL later.
- Tests: Jest, Supertest, Node test runner.
- DevOps: GitHub Actions CI, Dockerfiles, `.env.example`.

## API

All backend routes are versioned under `/api/v1`.

- `/api/v1/auth`
- `/api/v1/workspaces`
- `/api/v1/projects`
- `/api/v1/github`
- `/api/v1/ai`
- `/api/v1/snippets`

## Local Setup

Backend:

```bash
cd BackEnd
npm install
npm start
```

Frontend:

```bash
cd Frontend
npm install
npm run dev
```

Copy `.env.example` into the backend environment and set the Gemini and JWT secrets. For the frontend, set `VITE_API_URL` when the API is not running on `http://localhost:3000/api/v1`.

## Testing

Backend:

```bash
cd BackEnd
npm test
```

Frontend:

```bash
cd Frontend
npm run lint
npm test
npm run build
```

## Deployment

Recommended production deployment:

- Frontend: Vercel, Netlify, or Docker/Nginx.
- Backend: Render, Railway, Fly.io, or Docker.
- Hosted database: MongoDB Atlas, Neon, Supabase, or Railway Postgres.
- CI: included in `.github/workflows/ci.yml`.

Live frontend URL and live backend URL should be added here after deployment:

- Frontend: pending deployment
- Backend: pending deployment

## Production Notes

Before production launch, replace the local JSON store with a hosted database, rotate JWT secrets, configure exact CORS origins, set rate limits for your plan, and store GitHub tokens encrypted at rest.
