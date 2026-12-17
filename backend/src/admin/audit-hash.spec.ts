import { describe, expect, it } from 'vitest';
import { computeAuditHash, getPrevAuditHash } from './audit-hash.js';

describe('audit-hash', () => {
  describe('computeAuditHash', () => {
    it('computes deterministic hash for given input', () => {
      const entry = {
        id: '1',
        timestamp: '2026-12-17T10:00:00.000Z',
        staffId: 13,
        staffName: 'Test Admin',
        action: 'customer.create',
        resource: 'CUST-123',
        ipAddress: '192.168.1.1',
        result: 'Success' as const,
        details: { customerEmail: 'test@example.com' },
      };
      const prevHash = 'GENESIS';
      
      const hash1 = computeAuditHash(entry, prevHash);
      const hash2 = computeAuditHash(entry, prevHash);
      
      expect(hash1).toBe(hash2);
      expect(hash1).toHaveLength(64); // SHA256 hex
    });

    it('produces different hash for different prevHash', () => {
      const entry = {
        id: '1',
        timestamp: '2026-12-17T10:00:00.000Z',
        staffId: 13,
        staffName: 'Test Admin',
        action: 'customer.create',
        resource: 'CUST-123',
        ipAddress: '192.168.1.1',
        result: 'Success' as const,
        details: { customerEmail: 'test@example.com' },
      };
      
      const hash1 = computeAuditHash(entry, 'GENESIS');
      const hash2 = computeAuditHash(entry, 'different-prev-hash');
      
      expect(hash1).not.toBe(hash2);
    });

    it('produces different hash for different entry fields', () => {
      const baseEntry = {
        id: '1',
        timestamp: '2026-12-17T10:00:00.000Z',
        staffId: 13,
        staffName: 'Test Admin',
        action: 'customer.create',
        resource: 'CUST-123',
        ipAddress: '192.168.1.1',
        result: 'Success' as const,
        details: { customerEmail: 'test@example.com' },
      };
      
      const hash1 = computeAuditHash(baseEntry, 'GENESIS');
      
      // Change action
      const entry2 = { ...baseEntry, action: 'customer.delete' };
      const hash2 = computeAuditHash(entry2, 'GENESIS');
      expect(hash1).not.toBe(hash2);
      
      // Change staffName
      const entry3 = { ...baseEntry, staffName: 'Other Admin' };
      const hash3 = computeAuditHash(entry3, 'GENESIS');
      expect(hash1).not.toBe(hash3);
      
      // Change details
      const entry4 = { ...baseEntry, details: { customerEmail: 'other@example.com' } };
      const hash4 = computeAuditHash(entry4, 'GENESIS');
      expect(hash1).not.toBe(hash4);
    });

    it('handles undefined staffId and details', () => {
      const entry = {
        id: '1',
        timestamp: '2026-12-17T10:00:00.000Z',
        staffId: undefined,
        staffName: 'System',
        action: 'system.startup',
        resource: 'System',
        ipAddress: '127.0.0.1',
        result: 'Success' as const,
        details: undefined,
      };
      
      const hash = computeAuditHash(entry, 'GENESIS');
      expect(hash).toHaveLength(64);
    });

    it('sorts details keys for deterministic output', () => {
      const entry1 = {
        id: '1',
        timestamp: '2026-12-17T10:00:00.000Z',
        staffId: 13,
        staffName: 'Test Admin',
        action: 'test',
        resource: 'Test',
        ipAddress: '192.168.1.1',
        result: 'Success' as const,
        details: { b: 1, a: 2 },
      };
      
      const entry2 = {
        id: '1',
        timestamp: '2026-12-17T10:00:00.000Z',
        staffId: 13,
        staffName: 'Test Admin',
        action: 'test',
        resource: 'Test',
        ipAddress: '192.168.1.1',
        result: 'Success' as const,
        details: { a: 2, b: 1 },
      };
      
      const hash1 = computeAuditHash(entry1, 'GENESIS');
      const hash2 = computeAuditHash(entry2, 'GENESIS');
      
      expect(hash1).toBe(hash2);
    });
  });

  describe('getPrevAuditHash', () => {
    it('returns GENESIS when no audit entries exist', async () => {
      const mockPrisma = {
        orm: {
          AuditLogEntry: {
            where: () => ({
              first: async () => null,
            }),
          },
        },
      };
      
      const prevHash = await getPrevAuditHash(mockPrisma);
      expect(prevHash).toBe('GENESIS');
    });

    it('returns latest hash when entries exist', async () => {
      const mockPrisma = {
        orm: {
          AuditLogEntry: {
            where: () => ({
              first: async () => ({ hash: 'abc123' }),
            }),
          },
        },
      };
      
      const prevHash = await getPrevAuditHash(mockPrisma);
      expect(prevHash).toBe('abc123');
    });

    it('returns GENESIS when latest entry has no hash', async () => {
      const mockPrisma = {
        orm: {
          AuditLogEntry: {
            where: () => ({
              first: async () => ({ hash: null }),
            }),
          },
        },
      };
      
      const prevHash = await getPrevAuditHash(mockPrisma);
      expect(prevHash).toBe('GENESIS');
    });
  });
});