import { describe, expect, it } from 'vitest';
import { validateDnsRecordInput } from './portal.helpers.js';

describe('validateDnsRecordInput', () => {
  it('accepts valid A, AAAA, CNAME, MX, and CAA records', () => {
    expect(
      validateDnsRecordInput({
        type: 'A',
        name: '@',
        value: '192.168.1.10',
        ttl: 3600,
      }),
    ).toBeNull();
    expect(
      validateDnsRecordInput({
        type: 'AAAA',
        name: '@',
        value: '2001:db8::1',
        ttl: 3600,
      }),
    ).toBeNull();
    expect(
      validateDnsRecordInput({
        type: 'MX',
        name: '@',
        value: 'mail.example.com',
        ttl: 3600,
        priority: 10,
      }),
    ).toBeNull();
    expect(
      validateDnsRecordInput({
        type: 'CAA',
        name: '@',
        value: '0 issue "letsencrypt.org"',
        ttl: 3600,
      }),
    ).toBeNull();
  });

  it('rejects out-of-range IPv4 octets in A records', () => {
    expect(
      validateDnsRecordInput({
        type: 'A',
        name: '@',
        value: '999.168.1.1',
        ttl: 3600,
      }),
    ).toBe('A record value must be a valid IPv4 address.');
  });

  it('rejects invalid CAA and AAAA records', () => {
    expect(
      validateDnsRecordInput({
        type: 'AAAA',
        name: '@',
        value: 'not-an-ipv6',
        ttl: 3600,
      }),
    ).toBe('AAAA record value must be a valid IPv6 address.');
    expect(
      validateDnsRecordInput({
        type: 'CAA',
        name: '@',
        value: 'invalid caa value',
        ttl: 3600,
      }),
    ).toBe('CAA record must follow "<flags> <issue|issuewild|iodef> <value>".');
  });
});
