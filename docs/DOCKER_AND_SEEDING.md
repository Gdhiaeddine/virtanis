# Docker Infrastructure & Database Seeding Guide

This setup runs **all external infrastructure** in Docker (without containerizing `frontend` or `backend`, so you can run/test them directly with `pnpm`).

## Included Docker Services (`docker-compose.yml`)
| Service | Image | Host Port | Purpose |
|---|---|---|---|
| `postgres` | `postgres:16-alpine` | `5432` | Primary PostgreSQL database (`virtanis` / `virtanis_dev_password` / `virtanis`) |
| `redis` | `redis:7-alpine` | `6379` | Redis cache, rate-limiting & BullMQ queues |
| `mailpit` | `axllent/mailpit:latest` | `1025` (SMTP), `8025` (UI) | Local SMTP capture UI at `http://localhost:8025` |
| `adminer` | `adminer:latest` | `8080` | Database inspection UI at `http://localhost:8080` |
| `uptime-kuma` | `louislam/uptime-kuma:1` | `3002` | Monitoring dashboard at `http://localhost:3002` |

---

## 1. Start Infrastructure Containers
From the repository root (`c:\Users\IT2\Desktop\dev`):
```powershell
docker compose up -d
docker compose ps
```

Verify both `postgres` and `redis` report `(healthy)`.

---

## 2. Configure Backend Environment
Copy `backend/.env.example` to `backend/.env` and set your database/Redis connection strings:
```env
DATABASE_URL=postgresql://virtanis:virtanis_dev_password@127.0.0.1:5432/virtanis
REDIS_URL=redis://127.0.0.1:6379
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
```

---

## 3. Build, Migrate & Seed the Database (Packages/Offers + Admin Only)
1. Build the backend so the compiled Prisma client and catalog definitions are up to date:
   ```powershell
   pnpm --dir backend build
   ```
2. Apply database migrations:
   ```powershell
   pnpm --dir backend migrate:apply
   ```
3. Seed **only** packages/offers (`Product` + `HostingPackage`) and the initial `super_admin` (`StaffMember`):
   ```powershell
   $env:SEED_ADMIN_EMAIL="admin@yourdomain.dz"
   $env:SEED_ADMIN_PASSWORD="ChangeMeStrongAdminPass123!"
   $env:SEED_ADMIN_NAME="Virtanis Super Admin"
   pnpm --dir backend db:seed
   ```
   > **Note:** `db:seed` is idempotent — re-running it skips existing packages and existing admin accounts. No demo customers, orders, or tickets are seeded.

---

## 4. Run Backend, Worker, Frontend & Tests
```powershell
# Terminal 1 — Backend API
pnpm --dir backend dev

# Terminal 2 — BullMQ Background Worker
pnpm --dir backend dev:worker

# Terminal 3 — Frontend (Next.js)
pnpm --dir frontend dev
```

Run unit, integration, security, and E2E tests:
```powershell
pnpm --dir backend test
pnpm --dir backend test:e2e
```

---

## 5. Stop or Reset Docker Stack
```powershell
# Stop containers (preserve data volumes)
docker compose down

# Stop and wipe all volumes (fresh database/Redis)
docker compose down -v
```
