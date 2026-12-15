import { describe, expect, it } from 'vitest';
import { Temporal } from 'temporal-polyfill';
import {
  ledgerOrderStatus,
  ledgerPaymentMethod,
  renewalInstant,
} from './checkout.repository.js';
import { iso, orderStatus, subscriptionStatus } from '../users/users.repository.js';

describe('checkout ledger mapping', () => {
  it('maps every checkout payment method onto the enum', () => {
    expect(ledgerPaymentMethod('chargily')).toBe('Chargily');
    expect(ledgerPaymentMethod('baridimob')).toBe('BaridiMob');
    expect(ledgerPaymentMethod('international')).toBe('Bank_Transfer');
  });

  it('falls back to a bank transfer for an unknown method', () => {
    expect(ledgerPaymentMethod('crypto')).toBe('Bank_Transfer');
  });

  it('maps a checkout status onto the order enum', () => {
    expect(ledgerOrderStatus('paid')).toBe('Paid');
    expect(ledgerOrderStatus('pending_verification')).toBe('Payment_Review');
    expect(ledgerOrderStatus('anything-else')).toBe('Payment_Review');
  });

  it('renews a yearly plan roughly a year out', () => {
    const now = Temporal.Now.instant();
    const renewsAt = renewalInstant('year');
    const days = Number(renewsAt.epochMilliseconds - now.epochMilliseconds) / 86_400_000;

    expect(days).toBeGreaterThan(360);
    expect(days).toBeLessThan(370);
  });

  it('renews a monthly plan roughly a month out', () => {
    const now = Temporal.Now.instant();
    const renewsAt = renewalInstant('month');
    const days = Number(renewsAt.epochMilliseconds - now.epochMilliseconds) / 86_400_000;

    expect(days).toBeGreaterThan(27);
    expect(days).toBeLessThan(32);
  });
});

describe('customer record mapping', () => {
  it('maps subscription statuses onto the API vocabulary', () => {
    expect(subscriptionStatus('Active')).toBe('active');
    expect(subscriptionStatus('Suspended')).toBe('suspended');
    expect(subscriptionStatus('Pending')).toBe('pending_verification');
    expect(subscriptionStatus('Provisioning')).toBe('pending_verification');
  });

  it('maps order statuses onto the API vocabulary', () => {
    expect(orderStatus('Paid')).toBe('paid');
    expect(orderStatus('Payment_Review')).toBe('pending_verification');
  });

  it('serialises a temporal value as an ISO instant', () => {
    const instant = Temporal.Instant.from('2026-12-15T08:00:00Z');

    expect(iso(instant)).toBe('2026-12-15T08:00:00Z');
    expect(iso(null)).toBe('');
    expect(iso(undefined)).toBe('');
  });
});
