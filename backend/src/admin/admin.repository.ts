import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { DATA_DIR, readJsonFile, writeJsonFile } from '../common/json-file.js';
import { buildSeedAdminSnapshot } from './admin.seed.js';
import type { AdminSnapshot } from './admin.types.js';

const ADMIN_FILE = path.join(DATA_DIR, 'virtanis-admin.json');

/**
 * Data access for `.data/virtanis-admin.json`: the staff-facing snapshot
 * (servers, customers, tickets, audit logs, settings), seeded on first read.
 */
@Injectable()
export class AdminRepository {
  getSnapshot(): Promise<AdminSnapshot> {
    return readJsonFile(ADMIN_FILE, buildSeedAdminSnapshot);
  }

  saveSnapshot(data: AdminSnapshot): Promise<void> {
    return writeJsonFile(ADMIN_FILE, data);
  }
}
