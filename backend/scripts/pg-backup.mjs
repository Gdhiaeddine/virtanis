#!/usr/bin/env node
/**
 * Production PostgreSQL backup, AES-256-GCM encryption, off-site copy,
 * retention enforcement, and restore verification script.
 *
 * Usage:
 *   node scripts/pg-backup.mjs backup [--retention 30] [--out-dir ./backups]
 *   node scripts/pg-backup.mjs verify <encrypted-backup-file>
 *   node scripts/pg-backup.mjs restore <encrypted-backup-file>
 *
 * Required env:
 *   DATABASE_URL          PostgreSQL connection string
 *   BACKUP_ENCRYPTION_KEY 32-byte hex (64 chars) or base64 key for AES-256-GCM
 * Optional env:
 *   BACKUP_S3_URI         e.g. s3://virtanis-backups/postgres (uses `aws s3 cp`)
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function parseKey() {
  const raw = process.env.BACKUP_ENCRYPTION_KEY?.trim();
  if (!raw) {
    throw new Error('BACKUP_ENCRYPTION_KEY is required (64-char hex or base64 32-byte key)');
  }
  const buf = /^[0-9a-fA-F]{64}$/.test(raw)
    ? Buffer.from(raw, 'hex')
    : Buffer.from(raw, 'base64');
  if (buf.length !== 32) {
    throw new Error('BACKUP_ENCRYPTION_KEY must decode to exactly 32 bytes');
  }
  return buf;
}

export function encryptBufferAesGcm(plaintext, key) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  // Format: [12B IV][16B AuthTag][Ciphertext]
  return Buffer.concat([iv, tag, encrypted]);
}

export function decryptBufferAesGcm(payload, key) {
  if (payload.length < 29) {
    throw new Error('Encrypted backup file is truncated');
  }
  const iv = payload.subarray(0, 12);
  const tag = payload.subarray(12, 28);
  const ciphertext = payload.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function enforceRetention(outDir, maxBackups) {
  const files = fs
    .readdirSync(outDir)
    .filter((f) => f.startsWith('virtanis_pg_') && f.endsWith('.dump.enc'))
    .sort()
    .reverse();
  for (const oldFile of files.slice(maxBackups)) {
    const full = path.join(outDir, oldFile);
    fs.unlinkSync(full);
    const manifest = `${full}.manifest.json`;
    if (fs.existsSync(manifest)) fs.unlinkSync(manifest);
  }
}

function runBackup(outDir, maxBackups) {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) throw new Error('DATABASE_URL is required');
  const key = parseKey();
  fs.mkdirSync(outDir, { recursive: true });

  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const baseName = `virtanis_pg_${ts}.dump`;
  const tmpDump = path.join(outDir, baseName);
  const encPath = `${tmpDump}.enc`;

  execFileSync('pg_dump', ['--format=custom', '--compress=9', `--file=${tmpDump}`, dbUrl], {
    stdio: 'inherit',
  });

  const dumpBytes = fs.readFileSync(tmpDump);
  const encrypted = encryptBufferAesGcm(dumpBytes, key);
  fs.writeFileSync(encPath, encrypted);
  fs.unlinkSync(tmpDump);

  const manifest = {
    file: path.basename(encPath),
    createdAt: new Date().toISOString(),
    algorithm: 'aes-256-gcm',
    plaintextSha256: sha256(dumpBytes),
    encryptedSha256: sha256(encrypted),
    encryptedBytes: encrypted.length,
  };
  fs.writeFileSync(`${encPath}.manifest.json`, JSON.stringify(manifest, null, 2));

  const s3Uri = process.env.BACKUP_S3_URI?.trim();
  if (s3Uri) {
    const dest = s3Uri.endsWith('/') ? s3Uri : `${s3Uri}/`;
    execFileSync('aws', ['s3', 'cp', encPath, `${dest}${path.basename(encPath)}`], {
      stdio: 'inherit',
    });
    execFileSync(
      'aws',
      ['s3', 'cp', `${encPath}.manifest.json`, `${dest}${path.basename(encPath)}.manifest.json`],
      { stdio: 'inherit' },
    );
  }

  enforceRetention(outDir, maxBackups);
  console.log(`PostgreSQL backup complete: ${encPath}`);
}

function runVerify(encPath) {
  const key = parseKey();
  const encrypted = fs.readFileSync(encPath);
  const manifestPath = `${encPath}.manifest.json`;
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (manifest.encryptedSha256 !== sha256(encrypted)) {
      throw new Error('Encrypted SHA-256 mismatch');
    }
  }
  const plaintext = decryptBufferAesGcm(encrypted, key);
  const tmpDump = `${encPath}.verify.tmp`;
  fs.writeFileSync(tmpDump, plaintext);
  try {
    execFileSync('pg_restore', ['--list', tmpDump], { stdio: 'inherit' });
  } finally {
    fs.unlinkSync(tmpDump);
  }
  console.log(`Verified PostgreSQL backup: ${encPath}`);
}

function runRestore(encPath) {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) throw new Error('DATABASE_URL is required');
  const key = parseKey();
  const encrypted = fs.readFileSync(encPath);
  const plaintext = decryptBufferAesGcm(encrypted, key);
  const tmpDump = `${encPath}.restore.tmp`;
  fs.writeFileSync(tmpDump, plaintext);
  try {
    execFileSync(
      'pg_restore',
      ['--clean', '--if-exists', '--no-owner', `--dbname=${dbUrl}`, tmpDump],
      { stdio: 'inherit' },
    );
  } finally {
    fs.unlinkSync(tmpDump);
  }
  console.log(`Restored PostgreSQL backup: ${encPath}`);
}

const isCli = process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]));
if (isCli) {
  const [, , cmd, arg1, ...rest] = process.argv;
  const outIdx = rest.indexOf('--out-dir');
  const outDir = outIdx >= 0 ? rest[outIdx + 1] : './backups';
  const retIdx = rest.indexOf('--retention');
  const retention = retIdx >= 0 ? Number(rest[retIdx + 1]) || 30 : 30;

  if (cmd === 'backup') runBackup(outDir, retention);
  else if (cmd === 'verify' && arg1) runVerify(arg1);
  else if (cmd === 'restore' && arg1) runRestore(arg1);
  else {
    console.error('Usage: pg-backup.mjs <backup|verify|restore> [file]');
    process.exit(1);
  }
}
