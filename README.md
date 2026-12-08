# Dev workspace

Monorepo for the site.

- `frontend/` — Next.js app (App Router)
- `backend/` — NestJS API

## Getting started

Install dependencies for both apps from the repo root:

```bash
pnpm install
```

Run the Next.js frontend:

```bash
cd frontend && pnpm dev      # http://localhost:3000
```

Run the NestJS backend:

```bash
cd backend && pnpm start:dev # http://localhost:3001
```

The backend lives on port 3001 (`backend/src/main.ts`) so it doesn't collide with the frontend on 3000.
