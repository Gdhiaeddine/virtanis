# Migration & Rollback Procedures

## Overview

This project uses **Prisma 8** (formerly Prisma Next) with a contract-based schema (`contract.prisma`) and SQLite database. Migrations are managed through Prisma's migration system with explicit planning, review, and application steps.

## Migration Commands

### Standard Migration Workflow

```bash
# 1. Emit contract (generates contract.json + contract.d.ts)
npm run contract:emit

# 2. Plan migration from current DB state
npx prisma migration plan --from <current-contract-hash> --name <migration-name>

# 3. Review generated migration (in migrations/app/<timestamp>_<name>/)
#    - migration.ts: contains the operations
#    - contract.json: target contract snapshot
#    - Fill in any placeholder(...) conversion functions if needed

# 4. Apply migration
npx prisma db migrate

# 5. Verify
npx prisma migration status
```

### Complete Migration Script

```bash
# Single-command migration (when no data conversion needed)
npm run contract:emit && \
npx prisma migration plan --from $(cat migrations/app/refs/db.json | jq -r .hash) --name $(date +%Y%m%d%H%M)_$(git rev-parse --short HEAD) && \
npx prisma db migrate
```

### For Migrations Requiring Data Conversion

```bash
# Plan with --convert flags for type changes
npx prisma migration plan \
  --from <hash> \
  --name <name> \
  --convert Model.field \
  --convert Model.field2

# Then edit migration.ts to replace placeholder('Model.field:convert')
# with actual conversion: sql`CAST("field" AS TEXT)` or custom logic
```

## Migration Directory Structure

```
migrations/
├── app/
│   ├── refs/
│   │   └── db.json          # Current database contract reference
│   ├── snapshots/
│   │   ├── <hash1>/         # Historical contract snapshots
│   │   │   └── contract.json
│   │   └── <hash2>/
│   │       └── contract.json
│   ├── <timestamp>_<name>/  # Each migration
│   │   ├── migration.ts     # Operations (filled in)
│   │   ├── migration.json   # Attested after node migration.ts
│   │   └── ops.json         # Compiled operations
│   └── <timestamp>_<name2>/
```

## Rollback Procedures

### ⚠️ Prisma 8 Does Not Support Automatic Rollback

Prisma 8 migrations are **forward-only**. There is no `prisma migrate rollback` command. Rollback requires:

1. **New compensating migration** (recommended)
2. **Database restore from backup** (last resort)

### Method 1: Compensating Migration (Recommended)

```bash
# 1. Plan rollback as a new migration
npx prisma migration plan \
  --from <current-hash> \
  --name rollback_<original_migration>_$(date +%Y%m%d%H%M)

# 2. Edit migration.ts to reverse operations:
#    - Add columns that were dropped
#    - Recreate tables that were dropped
#    - Change FK back to Cascade
#    - Remove columns that were added
#    - Convert data back if needed

# 3. Apply
npx prisma db migrate
```

### Method 2: Database Restore

```bash
# Stop the application
# Restore dev.db from backup
cp backups/dev.db_20261214_120000.sqlite dev.db

# Verify contract signature matches
npx prisma migration status
# If signature mismatch, re-sign:
npx prisma db sign --contract-hash <expected-hash>
```

### Method 3: Point-in-Time Recovery (Production)

For production PostgreSQL (when not using SQLite):

```bash
# Use Prisma Platform / Prisma Postgres point-in-time recovery
# Or native PostgreSQL PITR with WAL archiving
```

## Migration Checklist

### Before Migration
- [ ] Backup database (`cp dev.db dev.db.backup_$(date +%s)`)
- [ ] Review `contract.prisma` changes
- [ ] Run tests locally
- [ ] Ensure Redis is running (for e2e tests)

### During Migration
- [ ] Run `npm run contract:emit`
- [ ] Review `migration.ts` for placeholder() calls
- [ ] Fill in all conversions
- [ ] Run `node migration.ts` to self-emit
- [ ] Run `npx prisma db migrate`
- [ ] Verify `npx prisma migration status`

### After Migration
- [ ] Run full test suite: `npm test && npm run test:e2e`
- [ ] Verify application starts: `npm run start`
- [ ] Check critical paths (checkout, provisioning, webhooks)
- [ ] Monitor logs for errors

## Common Migration Patterns

### Adding a Column (Safe)
```prisma
model User {
  // ...
  newField String?  // Nullable = safe
}
```

### Adding Non-Nullable Column (Requires Default or Conversion)
```prisma
model User {
  // Option 1: With default
  newField String @default("value")

  // Option 2: Nullable first, then migrate data, then make required
  newField String?
}
```

### Changing Column Type (Requires `--convert`)
```bash
npx prisma migration plan --from <hash> --name change_type \
  --convert User.field
```
Then in `migration.ts`:
```typescript
copyExpressions: { field: sql`CAST("field" AS TEXT)` },
```

### Renaming a Column
```prisma
model User {
  oldName String @map("new_name")  // Keep DB column, rename in code
}
```

### Dropping a Column (Requires `--delete`)
```bash
npx prisma migration plan --from <hash> --name drop_field \
  --delete User.oldField
```

### Changing Foreign Key Behavior
```prisma
// Before
model Child {
  parentId Int
  parent   Parent @relation(fields: [parentId], references: [id], onDelete: Cascade)
}

// After (protect children)
model Child {
  parentId Int
  parent   Parent @relation(fields: [parentId], references: [id], onDelete: Restrict)
}
```

## Production Deployment

### CI/CD Pipeline

```yaml
# .github/workflows/migrate.yml
name: Database Migration
on:
  push:
    branches: [main]
    paths:
      - 'backend/src/prisma/contract.prisma'

jobs:
  migrate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '24'
      - name: Install dependencies
        run: cd backend && npm ci
      - name: Emit contract
        run: npm run contract:emit
      - name: Plan migration
        run: |
          HASH=$(cat backend/migrations/app/refs/db.json | jq -r .hash)
          npx prisma migration plan --from $HASH --name auto_$(date +%Y%m%d%H%M)
      - name: Apply migration
        run: npx prisma db migrate
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL }}
      - name: Run tests
        run: npm test && npm run test:e2e
```

### Pre-Deploy Checklist
- [ ] Migration tested on staging with production data volume
- [ ] Rollback plan documented
- [ ] Database backup taken
- [ ] Maintenance window scheduled (if breaking changes)
- [ ] Team notified

## Emergency Procedures

### Migration Stuck / Timeout
```bash
# Check for locks
sqlite3 dev.db "PRAGMA lock_status;"

# Kill stuck processes
pkill -f "prisma"

# If DB corrupted, restore from backup
cp dev.db.backup_<timestamp> dev.db
```

### Contract Hash Mismatch
```bash
# Database was modified outside Prisma
# Option 1: Sign current DB as matching contract
npx prisma db sign --contract-hash <expected-hash>

# Option 2: Plan migration from actual DB state
npx prisma migration plan --from db --name fix_drift
```

### Data Loss During Conversion
```bash
# If conversion placeholder caused data loss:
# 1. Restore backup
# 2. Fix conversion logic in migration.ts
# 3. Re-run migration
```

## Version History

| Migration | Date | Description |
|-----------|------|-------------|
| 20261214T1015_baseline | 2026-12-14 | Initial schema (84 tables) |
| 20261214T1016_monetary_decimal | 2026-12-14 | Int → Decimal for 47 monetary fields |
| 20261214T1026_add_currency_fields | 2026-12-14 | Added currency to 27 models |
| 20261214T1036_datetime_temporal_utc | 2026-12-14 | DateTime → DatetimeTemporal (UTC) |
| 20261214T1053_add_soft_deletion | 2026-12-14 | Soft delete (deletedAt/deletedBy) to 25 models |
| 20261214T1209_protect_financial_records | 2026-12-14 | Protected flag + FK Restrict on financial models |

## Quick Reference

| Task | Command |
|------|---------|
| Emit contract | `npm run contract:emit` |
| Plan migration | `npx prisma migration plan --from <hash> --name <name>` |
| Plan with conversions | `npx prisma migration plan --from <hash> --name <name> --convert Model.field` |
| Apply migration | `npx prisma db migrate` |
| Check status | `npx prisma migration status` |
| Sign DB | `npx prisma db sign --contract-hash <hash>` |
| Backup DB | `cp dev.db dev.db.backup_$(date +%s)` |
| Restore DB | `cp dev.db.backup_<timestamp> dev.db` |

## Database Backup & Restore

### Overview

SQLite database backups must include the main database file **plus WAL/SHM files** for point-in-time consistency. The backup scripts handle this automatically.

### Backup Scripts

| Script | Purpose |
|--------|---------|
| `scripts/db-backup.mjs` | Full backup/restore/verify/list utility |
| `scripts/scheduled-backup.mjs` | Cron-friendly wrapper with retention |

### Commands

```bash
# Manual backup (includes WAL/SHM, creates manifest with SHA256)
npm run db:backup
# or directly:
node scripts/db-backup.mjs backup [--compress] [--retention N]

# List available backups
node scripts/db-backup.mjs list

# Verify backup integrity (hash + optional sqlite3 integrity_check)
node scripts/db-backup.mjs verify <backup-file>

# Restore from backup (verifies hash, restores WAL/SHM)
node scripts/db-backup.mjs restore <backup-file>

# Scheduled backup (for cron/systemd)
node scripts/scheduled-backup.mjs [--compress] [--retention N]
```

### Backup Package Structure

Each backup creates:
```
dev.db.backup_<timestamp>.sqlite          # Main database
dev.db.backup_<timestamp>.sqlite-wal      # WAL file (if active)
dev.db.backup_<timestamp>.sqlite-shm      # SHM file (if active)
dev.db.backup_<timestamp>.sqlite.manifest.json  # SHA256 hashes + metadata
```

With `--compress`, all files are gzipped (`.gz`).

### Retention Policy

- Default: 10 most recent backups
- Configurable via `--retention N`
- Oldest backups deleted automatically (including WAL/SHM/manifest)

### Verification

The `verify` command:
1. Computes SHA256 of backup file
2. Compares against manifest
3. Runs `sqlite3 PRAGMA integrity_check` (if sqlite3 available)

### Restore Process

1. **Stops application** (manual step - script waits 5s for confirmation)
2. Verifies backup hash against manifest
3. Copies main database + WAL + SHM
4. Verifies restored database hash
5. **Start application** (manual step)

### Automation

#### Cron (daily at 3 AM, keep 30 days, compressed)
```bash
0 3 * * * /usr/bin/node /path/to/backend/scripts/scheduled-backup.mjs --compress --retention 30
```

#### Systemd Timer
```ini
# /etc/systemd/system/virtanis-db-backup.service
[Unit]
Description=Virtanis Daily Database Backup

[Service]
Type=oneshot
WorkingDirectory=/path/to/backend
ExecStart=/usr/bin/node scripts/scheduled-backup.mjs --compress --retention 30

# /etc/systemd/system/virtanis-db-backup.timer
[Unit]
Description=Daily Database Backup Timer

[Timer]
OnCalendar=daily
Persistent=true

[Install]
WantedBy=timers.target
```

Enable: `systemctl enable --now virtanis-db-backup.timer`

### Pre-Migration Backup

**Always backup before migrations:**

```bash
# Quick backup
npm run db:backup

# Or with verification
node scripts/db-backup.mjs backup --compress --retention 30
node scripts/db-backup.mjs list
node scripts/db-backup.mjs verify dev.db.backup_<latest>.sqlite
```

### Emergency Recovery

If database is corrupted:

```bash
# 1. List available backups
node scripts/db-backup.mjs list

# 2. Verify the backup you'll restore
node scripts/db-backup.mjs verify dev.db.backup_<timestamp>.sqlite

# 3. Stop application
# pm2 stop all  # or systemctl stop virtanis-backend

# 4. Restore
node scripts/db-backup.mjs restore dev.db.backup_<timestamp>.sqlite

# 5. Start application
# pm2 start all  # or systemctl start virtanis-backend
```

### Package.json Scripts

```json
{
  "db:backup": "node scripts/db-backup.mjs backup",
  "db:restore": "node scripts/db-backup.mjs restore",
  "db:list": "node scripts/db-backup.mjs list",
  "db:verify": "node scripts/db-backup.mjs verify"
}
```

### Notes

- **WAL mode**: SQLite uses Write-Ahead Logging by default. Always backup `-wal` and `-shm` files for crash-consistent recovery.
- **Manifest**: SHA256 hashes in `.manifest.json` enable tamper detection and integrity verification.
- **No locks**: SQLite backups work without locking (copy is atomic on most filesystems).
- **Compression**: `--compress` uses gzip -9 (maximum compression).
- **Storage**: Store backups on separate volume/bucket for disaster recovery.

## Notes

- **Never edit `contract.json` or `contract.d.ts` directly** — they are generated
- **Always fill `placeholder()` calls** in `migration.ts` before `node migration.ts`
- **Test on copy of production data** before applying to production
- **Keep SQLite WAL files** (`dev.db-wal`, `dev.db-shm`) with backups