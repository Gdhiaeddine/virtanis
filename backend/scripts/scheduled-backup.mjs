#!/usr/bin/env node
/**
 * Scheduled Database Backup
 *
 * Runs automated backups with rotation. Designed for cron/systemd timer.
 *
 * Usage:
 *   node scripts/scheduled-backup.mjs [--compress] [--retention N]
 *
 * Cron example (daily at 3 AM):
 *   0 3 * * * /usr/bin/node /path/to/backend/scripts/scheduled-backup.mjs --compress --retention 30
 *
 * Systemd timer example:
 *   [Unit]
 *   Description=Daily Database Backup
 *
 *   [Timer]
 *   OnCalendar=daily
 *   Persistent=true
 *
 *   [Install]
 *   WantedBy=timers.target
 */

import { spawnSync } from 'node:child_process';

function main() {
  const args = process.argv.slice(2);
  const compress = args.includes('--compress');
  const retentionIdx = args.indexOf('--retention');
  const retention = retentionIdx >= 0 ? parseInt(args[retentionIdx + 1], 10) : 10;

  console.log(`=== Scheduled Backup Started ===`);
  console.log(`Time: ${new Date().toISOString()}`);
  console.log(`Compress: ${compress}`);
  console.log(`Retention: ${retention}`);

  // Run backup script
  const backupArgs = ['scripts/db-backup.mjs', 'backup'];
  if (compress) backupArgs.push('--compress');
  backupArgs.push('--retention', String(retention));

  const result = spawnSync('node', backupArgs, {
    cwd: process.cwd(),
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'production' },
  });

  if (result.status !== 0) {
    console.error(`\n❌ Backup failed with exit code ${result.status}`);
    // Could send alert here (email, Slack, etc.)
    process.exit(result.status ?? 1);
  }

  console.log(`\n✅ Scheduled backup completed successfully`);
}

main();