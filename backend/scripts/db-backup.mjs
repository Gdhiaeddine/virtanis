#!/usr/bin/env node
/**
 * Database Backup & Restore Utility
 *
 * Handles SQLite database backups including WAL files,
 * with verification and optional compression.
 *
 * Usage:
 *   node scripts/db-backup.mjs backup [--compress] [--retention N]
 *   node scripts/db-backup.mjs restore <backup-file>
 *   node scripts/db-backup.mjs list
 *   node scripts/db-backup.mjs verify <backup-file>
 */

import { copyFileSync, readdirSync, statSync, existsSync, unlinkSync, writeFileSync, readFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const DB_PATH = 'dev.db';
const BACKUP_DIR = '.';
const BACKUP_PREFIX = 'dev.db.backup_';

function getBackupFiles() {
  return readdirSync(BACKUP_DIR)
    .filter(f => f.startsWith(BACKUP_PREFIX) && f.endsWith('.sqlite'))
    .map(f => ({
      name: f,
      path: join(BACKUP_DIR, f),
      time: parseInt(f.replace(BACKUP_PREFIX, '').replace('.sqlite', ''), 10),
      size: statSync(join(BACKUP_DIR, f)).size,
    }))
    .sort((a, b) => b.time - a.time);
}

function computeHash(filePath) {
  const buffer = readFileSync(filePath);
  return createHash('sha256').update(buffer).digest('hex').slice(0, 16);
}

function backup({ compress = false, retention = 10 } = {}) {
  const timestamp = Date.now();
  const mainBackup = `${BACKUP_PREFIX}${timestamp}.sqlite`;

  console.log(`\n=== Database Backup ===`);
  console.log(`Source: ${DB_PATH}`);
  console.log(`Target: ${mainBackup}`);

  // Check if database exists
  if (!existsSync(DB_PATH)) {
    console.error(`❌ Database not found: ${DB_PATH}`);
    process.exit(1);
  }

  // Copy main database file
  copyFileSync(DB_PATH, mainBackup);
  console.log(`✅ Copied main database`);

  // Copy WAL files if they exist
  const walFile = `${DB_PATH}-wal`;
  const shmFile = `${DB_PATH}-shm`;
  const walBackup = `${mainBackup}-wal`;
  const shmBackup = `${mainBackup}-shm`;

  let walCopied = false;
  if (existsSync(walFile)) {
    copyFileSync(walFile, walBackup);
    console.log(`✅ Copied WAL file`);
    walCopied = true;
  }
  if (existsSync(shmFile)) {
    copyFileSync(shmFile, shmBackup);
    console.log(`✅ Copied SHM file`);
  }

  // Compute hashes
  const mainHash = computeHash(mainBackup);
  const walHash = walCopied ? computeHash(walBackup) : null;

  // Write manifest
  const manifest = {
    timestamp,
    main: { file: mainBackup, hash: mainHash, size: statSync(mainBackup).size },
    wal: walCopied ? { file: walBackup, hash: walHash, size: statSync(walBackup).size } : null,
    shm: existsSync(shmBackup) ? { file: shmBackup, size: statSync(shmBackup).size } : null,
    sourceHash: computeHash(DB_PATH),
  };
  writeFileSync(`${mainBackup}.manifest.json`, JSON.stringify(manifest, null, 2));
  console.log(`✅ Manifest written`);

  // Compress if requested
  if (compress) {
    const result = spawnSync('gzip', ['-9', mainBackup], { stdio: 'inherit' });
    if (result.status === 0) {
      console.log(`✅ Compressed: ${mainBackup}.gz`);
      // Compress WAL/SHM too
      if (walCopied) spawnSync('gzip', ['-9', walBackup], { stdio: 'inherit' });
      if (existsSync(shmBackup)) spawnSync('gzip', ['-9', shmBackup], { stdio: 'inherit' });
      spawnSync('gzip', ['-9', `${mainBackup}.manifest.json`], { stdio: 'inherit' });
    } else {
      console.warn(`⚠️  Compression failed (gzip not available?)`);
    }
  }

  // Enforce retention
  enforceRetention(retention);

  console.log(`\n✅ Backup complete: ${mainBackup}`);
  console.log(`   SHA256: ${manifest.sourceHash}`);
  return mainBackup;
}

function enforceRetention(maxBackups) {
  const backups = getBackupFiles();
  if (backups.length > maxBackups) {
    const toDelete = backups.slice(maxBackups);
    console.log(`\n🧹 Enforcing retention (${maxBackups}): removing ${toDelete.length} old backups`);
    for (const b of toDelete) {
      unlinkSync(b.path);
      // Also remove WAL/SHM/manifest
      for (const ext of ['-wal', '-shm', '.manifest.json']) {
        const f = b.path.replace('.sqlite', ext);
        if (existsSync(f)) unlinkSync(f);
        // Compressed versions
        if (existsSync(f + '.gz')) unlinkSync(f + '.gz');
      }
      console.log(`   Removed: ${b.name}`);
    }
  }
}

function restore(backupFile) {
  console.log(`\n=== Database Restore ===`);

  // Find backup file (support partial name)
  const backups = getBackupFiles();
  let target = backups.find(b => b.name === backupFile || b.path === backupFile || b.name.includes(backupFile));

  if (!target) {
    console.error(`❌ Backup not found: ${backupFile}`);
    console.log('\nAvailable backups:');
    list();
    process.exit(1);
  }

  console.log(`Restoring from: ${target.name}`);
  console.log(`Timestamp: ${new Date(target.time).toISOString()}`);
  console.log(`Size: ${(target.size / 1024 / 1024).toFixed(2)} MB`);

  // Verify manifest if exists
  const manifestPath = `${target.path}.manifest.json`;
  if (existsSync(manifestPath)) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const currentHash = computeHash(target.path);
    if (currentHash !== manifest.main.hash) {
      console.error(`❌ Hash mismatch! Backup may be corrupted.`);
      process.exit(1);
    }
    console.log(`✅ Hash verified: ${manifest.main.hash}`);
  } else {
    console.warn(`⚠️  No manifest found, skipping hash verification`);
  }

  // Stop any running app (user responsibility)
  console.log(`\n⚠️  Ensure application is STOPPED before restore!`);
  console.log(`   Press Ctrl+C to cancel, or wait 5 seconds to continue...`);

  // Wait 5 seconds
  for (let i = 5; i > 0; i--) {
    process.stdout.write(`\r   Continuing in ${i}... `);
    const start = Date.now();
    while (Date.now() - start < 1000) { /* busy wait */ }
  }
  console.log('\n');

  // Restore main database
  copyFileSync(target.path, DB_PATH);
  console.log(`✅ Restored main database`);

  // Restore WAL/SHM if they exist
  const walBackup = `${target.path}-wal`;
  const shmBackup = `${target.path}-shm`;
  const walTarget = `${DB_PATH}-wal`;
  const shmTarget = `${DB_PATH}-shm`;

  if (existsSync(walBackup)) {
    copyFileSync(walBackup, walTarget);
    console.log(`✅ Restored WAL file`);
  } else if (existsSync(walTarget)) {
    unlinkSync(walTarget);
    console.log(`✅ Removed existing WAL file`);
  }

  if (existsSync(shmBackup)) {
    copyFileSync(shmBackup, shmTarget);
    console.log(`✅ Restored SHM file`);
  } else if (existsSync(shmTarget)) {
    unlinkSync(shmTarget);
    console.log(`✅ Removed existing SHM file`);
  }

  // Verify restore
  const restoredHash = computeHash(DB_PATH);
  if (existsSync(manifestPath)) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    if (restoredHash === manifest.sourceHash) {
      console.log(`\n✅ Restore verified: ${restoredHash}`);
    } else {
      console.error(`\n❌ Restore hash mismatch!`);
      process.exit(1);
    }
  }

  console.log(`\n✅ Restore complete. Start the application to continue.`);
}

function list() {
  const backups = getBackupFiles();
  console.log(`\n=== Available Backups (${backups.length}) ===`);
  if (backups.length === 0) {
    console.log('  (none)');
    return;
  }
  for (const b of backups) {
    const date = new Date(b.time).toISOString().replace('T', ' ').slice(0, 19);
    const manifest = `${b.path}.manifest.json`;
    const verified = existsSync(manifest) ? '✅' : '⚠️';
    console.log(`  ${verified} ${b.name}  (${date})  ${(b.size / 1024 / 1024).toFixed(2)} MB`);
  }
}

function verify(backupFile) {
  console.log(`\n=== Backup Verification ===`);

  const backups = getBackupFiles();
  let target = backups.find(b => b.name === backupFile || b.path === backupFile || b.name.includes(backupFile));

  if (!target) {
    console.error(`❌ Backup not found: ${backupFile}`);
    process.exit(1);
  }

  console.log(`Verifying: ${target.name}`);

  // Check main file
  const mainHash = computeHash(target.path);
  console.log(`Main hash: ${mainHash}`);

  // Check manifest
  const manifestPath = `${target.path}.manifest.json`;
  if (existsSync(manifestPath)) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    console.log(`Manifest hash: ${manifest.main.hash}`);
    if (mainHash === manifest.main.hash) {
      console.log(`✅ Hash matches manifest`);
    } else {
      console.error(`❌ Hash MISMATCH!`);
      process.exit(1);
    }
    console.log(`Source hash (at backup time): ${manifest.sourceHash}`);
  } else {
    console.warn(`⚠️  No manifest found`);
  }

  // Check WAL/SHM
  for (const ext of ['-wal', '-shm']) {
    const f = target.path.replace('.sqlite', ext);
    if (existsSync(f)) {
      console.log(`  ${ext}: ${computeHash(f)} (${statSync(f).size} bytes)`);
    }
  }

  // Quick integrity check via SQLite (if available)
  try {
    const result = spawnSync('sqlite3', [target.path, 'PRAGMA integrity_check;'], { encoding: 'utf8' });
    if (result.status === 0) {
      console.log(`\nSQLite integrity: ${result.stdout.trim()}`);
    } else {
      console.log(`\n⚠️  sqlite3 not available for integrity check`);
    }
  } catch {
    console.log(`\n⚠️  sqlite3 not available for integrity check`);
  }

  console.log(`\n✅ Verification complete`);
}

// CLI
const args = process.argv.slice(2);
const command = args[0];

switch (command) {
  case 'backup':
    backup({
      compress: args.includes('--compress'),
      retention: args.includes('--retention') ? parseInt(args[args.indexOf('--retention') + 1], 10) : 10,
    });
    break;
  case 'restore':
    if (!args[1]) {
      console.error('Usage: node scripts/db-backup.mjs restore <backup-file>');
      process.exit(1);
    }
    restore(args[1]);
    break;
  case 'list':
    list();
    break;
  case 'verify':
    if (!args[1]) {
      console.error('Usage: node scripts/db-backup.mjs verify <backup-file>');
      process.exit(1);
    }
    verify(args[1]);
    break;
  default:
    console.log(`
Database Backup & Restore Utility

Usage:
  node scripts/db-backup.mjs backup [--compress] [--retention N]
  node scripts/db-backup.mjs restore <backup-file>
  node scripts/db-backup.mjs list
  node scripts/db-backup.mjs verify <backup-file>

Options:
  --compress     Compress backup with gzip
  --retention N  Keep only N most recent backups (default: 10)

Examples:
  node scripts/db-backup.mjs backup --compress --retention 30
  node scripts/db-backup.mjs restore dev.db.backup_1702500000000.sqlite
  node scripts/db-backup.mjs verify dev.db.backup_1702500000000.sqlite
`);
    process.exit(1);
}