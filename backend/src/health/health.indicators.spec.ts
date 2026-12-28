import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { maskEmail, maskPhone } from '../common/log-sanitizer.js';
import {
  decryptBufferAesGcm,
  encryptBufferAesGcm,
} from '../../scripts/pg-backup.mjs';

describe('Phase 13 PII masking & backup encryption', () => {
  it('masks email and phone numbers for structured logs', () => {
    expect(maskEmail('amine@atlas.dz')).toBe('a***@atlas.dz');
    expect(maskPhone('+213 560 12 34 56')).toBe('***3456');
  });

  it('encrypts and decrypts PostgreSQL backup payloads with AES-256-GCM', () => {
    const key = crypto.randomBytes(32);
    const plaintext = Buffer.from('PGDMP-TEST-PAYLOAD-123456');
    const encrypted = encryptBufferAesGcm(plaintext, key);
    expect(encrypted.equals(plaintext)).toBe(false);
    const decrypted = decryptBufferAesGcm(encrypted, key);
    expect(decrypted.equals(plaintext)).toBe(true);
  });
});
