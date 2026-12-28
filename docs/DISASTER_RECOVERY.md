# Disaster Recovery Runbook — Virtanis Hosting

## Recovery Objectives

| Tier | Component | Recovery Time Objective (RTO) | Recovery Point Objective (RPO) |
| --- | --- | --- | --- |
| **Tier 1** | API & BullMQ Worker | **1 hour** | **0** (stateless; outbox in PostgreSQL) |
| **Tier 1** | PostgreSQL Database | **4 hours** | **24 hours** (daily `pg_dump` + WAL/PITR if enabled) |
| **Tier 2** | Payment State (Chargily) | **15 minutes** | **5 minutes** (idempotent `PaymentReconciliationProcessor`) |
| **Tier 2** | Redis (BullMQ / Sessions) | **30 minutes** | **1 hour** (repeatable jobs re-register on worker boot) |
| **Tier 3** | Frontend (Next.js) | **30 minutes** | **0** (Git + CI/CD redeployment) |

---

## Recovery Procedures

### 1. Database Restoration (PostgreSQL)
1. Download the latest verified `.dump.enc` and `.manifest.json` from `BACKUP_S3_URI` (or local backup volume).
2. Verify checksum and archive integrity:
   ```bash
   pnpm --dir backend db:pg:verify ./backups/virtanis_pg_<timestamp>.dump.enc
   ```
3. Restore into the target `DATABASE_URL`:
   ```bash
   pnpm --dir backend db:pg:restore ./backups/virtanis_pg_<timestamp>.dump.enc
   ```
4. Confirm Prisma migration status and run `/api/health/ready`.

### 2. Application Redeployment
1. Trigger `.github/workflows/deploy-production.yml` (or deploy built `backend/dist` + `frontend/.next` artifacts).
2. Inject secrets using `backend/scripts/deploy-secrets.sh` (see `docs/SECRETS_MANAGEMENT.md`).
3. Verify `GET /api/health/ping` and `GET /api/health` return `200 OK`.

### 3. Redis Recovery
1. Restart or provision a clean Redis instance (`REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`).
2. Start the worker process (`pnpm --dir backend start:worker`); `registerRepeatableJobs()` automatically re-registers all repeatable BullMQ schedulers, and `ProvisioningSweeperService` re-queues any uncommitted `ProvisioningJob` rows from PostgreSQL.

### 4. Worker Restart
1. Restart the worker process (`pnpm --dir backend start:worker`).
2. Confirm `virtanis:worker:heartbeat` is updated in Redis and `GET /api/health/ready` reports `workerProcessAlive: true`.

### 5. Provider Credential Recovery
1. If `ProviderCredential` encryption keys or tokens are compromised/lost, rotate keys per `docs/SECRETS_MANAGEMENT.md`.
2. Verify all stored `ProviderCredential` rows with `pnpm --dir backend verify:provider-credentials`.
3. Re-enter credentials via Admin -> Providers -> Configure and run **Test Connection**.

### 6. DNS Recovery
1. Verify authoritative NS records (`ns1.virtanis.net`, `ns2.virtanis.net`) and PowerDNS/registrar API connectivity.
2. Verify transactional email DNS (SPF, DKIM, DMARC) per `docs/EMAIL_DNS_SETUP.md` or Admin -> Automation -> Notifications -> **Verify DNS**.

### 7. Payment Reconciliation After an Outage
1. Once API and Worker are online, `PaymentReconciliationProcessor` sweeps all `Pending` payments every 5 minutes.
2. For immediate catch-up, trigger **Reconcile Chargily** on affected orders in `/admin/orders/[id]` or run **Reconcile Queue** in `/admin/infrastructure/provisioning`.

### 8. Customer Communication During Incidents
1. Update server/maintenance status in Admin -> Infrastructure -> Servers (`server.toggleMaintenance`) or Platform Maintenance Mode (`/admin/system/settings`), which reflects on `GET /api/status`.
2. Notify affected customers via transactional email or support ticket updates once root cause and ETA are confirmed.
