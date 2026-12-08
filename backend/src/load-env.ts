import { existsSync } from 'node:fs';
import path from 'node:path';

// Load the environment the way `next dev` used to for the API routes: the
// repo root's `.env` first (where the frontend kept its secrets), then the
// backend's own `.env`. Imported before `app.module.ts`, whose options read
// `process.env` at module evaluation time.
for (const envFile of [
  path.join(import.meta.dirname, '../../.env'),
  path.join(import.meta.dirname, '../.env'),
]) {
  try {
    if (existsSync(envFile)) process.loadEnvFile(envFile);
  } catch {
    // Ignore unreadable env files; the process environment still applies.
  }
}
