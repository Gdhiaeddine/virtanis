import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  buildOtpAuthUri,
  decryptTotpSecret,
  encryptTotpSecret,
  generateTotpSecret,
  verifyTotpCode,
} from './totp.js';

describe('TOTP 2FA utilities', () => {
  it('generates valid Base32 secrets and otpauth URIs', () => {
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);

    const uri = buildOtpAuthUri(secret, 'client@virtanis.net');
    expect(uri).toContain('otpauth://totp/');
    expect(uri).toContain(`secret=${secret}`);
    expect(uri).toContain('issuer=Virtanis+Hosting');
  });

  it('encrypts and decrypts secrets with AES-256-GCM', () => {
    const secret = generateTotpSecret();
    const authSecret = 'test-auth-secret-32-chars-minimum!';
    const encrypted = encryptTotpSecret(secret, authSecret);

    expect(encrypted).not.toContain(secret);
    expect(decryptTotpSecret(encrypted, authSecret)).toBe(secret);
    expect(decryptTotpSecret(encrypted, 'wrong-secret')).toBeNull();
  });

  it('verifies a valid 6-digit TOTP code and rejects invalid codes', () => {
    // RFC 6238 test secret in Base32 ("12345678901234567890")
    const base32 = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    const counter = Math.floor(Date.now() / 1000 / 30);
    const buf = Buffer.alloc(8);
    buf.writeBigUInt64BE(BigInt(counter));
    const hmac = crypto
      .createHmac('sha1', Buffer.from('12345678901234567890', 'utf8'))
      .update(buf)
      .digest();
    const offset = hmac[hmac.length - 1] & 0x0f;
    const code = String(
      (((hmac[offset] & 0x7f) << 24) |
        ((hmac[offset + 1] & 0xff) << 16) |
        ((hmac[offset + 2] & 0xff) << 8) |
        (hmac[offset + 3] & 0xff)) %
        1_000_000,
    ).padStart(6, '0');

    expect(verifyTotpCode(base32, code)).toBe(true);
    expect(verifyTotpCode(base32, '000000')).toBe(false);
    expect(verifyTotpCode(base32, 'abcdef')).toBe(false);
  });
});
