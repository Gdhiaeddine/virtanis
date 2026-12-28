# Backup Strategy — Virtanis Hosting

Application database backups and customer hosting backups are **separate responsibilities** and are managed independently.

---

## 1. Application Database Backups (PostgreSQL)

- **Tooling:** `backend/scripts/pg-backup.mjs` (`pnpm --dir backend db:pg:backup`)
- **Schedule:** Daily automated run via cron/systemd at `02:00 UTC`
- **Format & Encryption:** Custom `pg_dump --format=custom --compress=9` encrypted at rest with **AES-256-GCM** (`BACKUP_ENCRYPTION_KEY`) and accompanied by a SHA-256 `.manifest.json`.
- **Retention Policy:** Keep **30 daily** encrypted backups locally (`--retention 30`), with monthly snapshots retained off-site.
- **Off-Site Backup Copy:** Set `BACKUP_S3_URI` (e.g., `s3://virtanis-backups/postgres`) to upload both `.dump.enc` and `.manifest.json` to S3-compatible off-site object storage immediately after creation.
- **Restore Testing:** Run `pnpm --dir backend db:pg:verify <file>` weekly (and after every major schema migration) to validate SHA-256 integrity, AES-256-GCM decryption, and `pg_restore --list` structure. Perform quarterly full restore drills into an isolated staging database.

---

## 2. Infrastructure Provider Backups (JetBackup / WHM)

- **Scope:** Customer website files, databases, and email mailboxes hosted on upstream WHM/cPanel servers.
- **Verification & Capabilities:**
  - Reseller/WHM access is verified per provider via Admin -> Providers -> **Verify JetBackup** (`HostingAdminService.verifyJetBackup`).
  - `backupRestore` and `backupDownload` are only enabled for customers once `jetbackup` and `jetbackupResellerVerified` are confirmed.
  - Cross-account isolation is enforced by `PlusDatacenterAdapter` (`PERMISSION_DENIED` on mismatched account ownership).
- **Frequency & Retention:** Controlled by the upstream hosting server's JetBackup policy (typically daily incremental backups with 14-day local `BackupRecord` verification tracking).
- **Provider Backup Limitations:**
  - JetBackup availability, retention window, and archive download support depend on the upstream datacenter's reseller quota and server disk capacity.
  - Application-level billing, orders, audit logs, and DNS zones are **not** stored in JetBackup and are protected exclusively by Section 1 (PostgreSQL backups).
