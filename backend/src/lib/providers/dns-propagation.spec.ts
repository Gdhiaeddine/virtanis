import { describe, expect, it } from 'vitest';

import {
  checkDnsPropagation,
  propagationGuidance,
} from './dns-propagation.js';

describe('propagationGuidance', () => {
  it('returns success message at 100%', () => {
    const msg = propagationGuidance('A', 100);
    expect(msg).toContain('propagated to all monitored resolvers');
  });
  it('returns positive message at 75-99%', () => {
    const msg = propagationGuidance('A', 80);
    expect(msg).toContain('propagating well');
  });
  it('returns partial message at 25-74%', () => {
    const msg = propagationGuidance('A', 50);
    expect(msg).toContain('partially propagated');
  });
  it('returns not-yet-propagated message below 25%', () => {
    const msg = propagationGuidance('A', 10);
    expect(msg).toContain('has not yet propagated');
  });
});

describe('checkDnsPropagation', () => {
  it('returns a valid result structure even when all resolvers fail', async () => {
    // Use a nonexistent domain - all resolvers should fail
    const result = await checkDnsPropagation(
      'nonexistent-domain-xyz12345.test',
      'A',
      '@',
      '192.0.2.1',
    );

    expect(result.domain).toBe('nonexistent-domain-xyz12345.test');
    expect(result.type).toBe('A');
    expect(result.name).toBe('@');
    expect(result.expectedValue).toBe('192.0.2.1');
    expect(result.totalResolvers).toBe(4);
    expect(result.resolvedResolvers).toBe(0);
    expect(result.propagationPercent).toBe(0);
    expect(result.fullyPropagated).toBe(false);
    expect(result.checks).toHaveLength(4);
    expect(result.checkedAt).toBeDefined();
    // Every check should have an error
    for (const check of result.checks) {
      expect(check.resolved).toBe(false);
      expect(check.error).toBeTruthy();
    }
  });

  it('uses FQDN with name prefix when name is not @', async () => {
    const result = await checkDnsPropagation(
      'nonexistent-domain-xyz12345.test',
      'A',
      'www',
      '192.0.2.1',
    );
    expect(result.name).toBe('www');
    expect(result.domain).toBe('nonexistent-domain-xyz12345.test');
  });

  it('uses bare domain when name is @', async () => {
    const result = await checkDnsPropagation(
      'nonexistent-domain-xyz12345.test',
      'A',
      '@',
      '192.0.2.1',
    );
    expect(result.name).toBe('@');
    expect(result.domain).toBe('nonexistent-domain-xyz12345.test');
  });
});
