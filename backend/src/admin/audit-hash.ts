import crypto from 'node:crypto';
import type { AuditLogEntry } from './admin.types.js';

/**
 * Input type for computing audit hash - includes all immutable fields.
 */
interface AuditHashInput {
  id: string | number;
  timestamp: string;
  staffId: number | undefined;
  staffName: string;
  action: string;
  resource: string;
  ipAddress: string;
  result: AuditLogEntry['result'];
  details?: Record<string, unknown>;
}

/**
 * Computes the hash for an audit log entry based on its immutable fields
 * and the previous entry's hash, creating a tamper-evident chain.
 *
 * The hash input includes all immutable fields of the entry plus the
 * previous entry's hash (or 'GENESIS' for the first entry).
 */
export function computeAuditHash(entry: AuditHashInput, prevHash: string): string {
  const detailsStr = entry.details !== null && entry.details !== undefined
    ? JSON.stringify(entry.details, Object.keys(entry.details).sort())
    : '';
  const input = [
    String(entry.id),
    entry.timestamp,
    entry.staffName,
    String(entry.staffId ?? ''),
    entry.action,
    entry.resource,
    entry.ipAddress,
    entry.result,
    detailsStr,
    prevHash,
  ].join('|');

  return crypto.createHash('sha256').update(input).digest('hex');
}

/**
 * Gets the previous hash for a new audit entry by querying the latest
 * entry from the database, or returns 'GENESIS' if none exists.
 * Uses `any` for prisma to avoid complex TypeScript nested types.
 */
export async function getPrevAuditHash(prisma: any): Promise<string> {
  const latest = await prisma.orm.AuditLogEntry.where({}).first();
  return latest?.hash ?? 'GENESIS';
}

/**
 * Creates a complete audit log entry with computed hash chain values.
 * This should be used when creating new audit entries directly via Prisma.
 */
export async function createAuditEntryWithHash(
  prisma: any,
  entry: Omit<AuditLogEntry, 'id' | 'prevHash' | 'hash' | 'createdAt'>,
): Promise<AuditLogEntry> {
  const prevHash = await getPrevAuditHash(prisma);
  const hash = computeAuditHash({
    ...entry,
    id: '0', // placeholder, will be assigned by DB
  } as AuditHashInput, prevHash);
  
  return prisma.orm.AuditLogEntry.create({
    ...entry,
    prevHash,
    hash,
  } as Record<string, unknown>) as Promise<AuditLogEntry>;
}