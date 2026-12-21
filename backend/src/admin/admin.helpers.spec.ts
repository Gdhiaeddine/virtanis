import { describe, expect, it } from 'vitest';
import { canPerformAdminAction, requiresMfaForAction } from './admin.helpers.js';
import type { UserRole } from '../auth/session.js';

describe('canPerformAdminAction - RBAC matrix', () => {
  const roles: UserRole[] = [
    'super_admin',
    'admin',
    'tech_support',
    'billing',
    'support_agent',
    'customer',
  ];

  const testCases: Array<{ role: UserRole; action: string; expected: boolean }> = [
    // super_admin - full access
    { role: 'super_admin', action: 'payment.approve', expected: true },
    { role: 'super_admin', action: 'invoice.create', expected: true },
    { role: 'super_admin', action: 'service.toggleStatus', expected: true },
    { role: 'super_admin', action: 'domain.renew', expected: true },
    { role: 'super_admin', action: 'vps.power', expected: true },
    { role: 'super_admin', action: 'ticket.reply', expected: true },
    { role: 'super_admin', action: 'job.retry', expected: true },
    { role: 'super_admin', action: 'server.toggleMaintenance', expected: true },
    { role: 'super_admin', action: 'backup.restore', expected: true },
    { role: 'super_admin', action: 'ssl.renew', expected: true },
    { role: 'super_admin', action: 'kb.create', expected: true },
    { role: 'super_admin', action: 'customer.create', expected: true },
    { role: 'super_admin', action: 'staff.create', expected: true },
    { role: 'super_admin', action: 'settings.save', expected: true },

    // admin - full access (same as super_admin)
    { role: 'admin', action: 'payment.approve', expected: true },
    { role: 'admin', action: 'invoice.create', expected: true },
    { role: 'admin', action: 'service.toggleStatus', expected: true },
    { role: 'admin', action: 'domain.renew', expected: true },
    { role: 'admin', action: 'vps.power', expected: true },
    { role: 'admin', action: 'ticket.reply', expected: true },
    { role: 'admin', action: 'job.retry', expected: true },
    { role: 'admin', action: 'server.toggleMaintenance', expected: true },
    { role: 'admin', action: 'backup.restore', expected: true },
    { role: 'admin', action: 'ssl.renew', expected: true },
    { role: 'admin', action: 'kb.create', expected: true },
    { role: 'admin', action: 'customer.create', expected: true },
    { role: 'admin', action: 'staff.create', expected: true },
    { role: 'admin', action: 'settings.save', expected: true },

    // tech_support - services, domains, vps, tickets, jobs, servers, backups, ssl
    { role: 'tech_support', action: 'service.toggleStatus', expected: true },
    { role: 'tech_support', action: 'domain.renew', expected: true },
    { role: 'tech_support', action: 'vps.power', expected: true },
    { role: 'tech_support', action: 'ticket.reply', expected: true },
    { role: 'tech_support', action: 'job.retry', expected: true },
    { role: 'tech_support', action: 'server.toggleMaintenance', expected: true },
    { role: 'tech_support', action: 'backup.restore', expected: true },
    { role: 'tech_support', action: 'ssl.renew', expected: true },
    // tech_support - NOT allowed
    { role: 'tech_support', action: 'payment.approve', expected: false },
    { role: 'tech_support', action: 'invoice.create', expected: false },
    { role: 'tech_support', action: 'refund.process', expected: false },
    { role: 'tech_support', action: 'order.create', expected: false },
    { role: 'tech_support', action: 'kb.create', expected: false },
    { role: 'tech_support', action: 'customer.create', expected: false },
    { role: 'tech_support', action: 'staff.create', expected: false },
    { role: 'tech_support', action: 'settings.save', expected: false },

    // billing - payments, invoices, refunds, orders
    { role: 'billing', action: 'payment.approve', expected: true },
    { role: 'billing', action: 'payment.reject', expected: true },
    { role: 'billing', action: 'invoice.create', expected: true },
    { role: 'billing', action: 'invoice.markPaid', expected: true },
    { role: 'billing', action: 'refund.process', expected: true },
    { role: 'billing', action: 'order.create', expected: true },
    // billing - NOT allowed
    { role: 'billing', action: 'service.toggleStatus', expected: false },
    { role: 'billing', action: 'domain.renew', expected: false },
    { role: 'billing', action: 'vps.power', expected: false },
    { role: 'billing', action: 'ticket.reply', expected: false },
    { role: 'billing', action: 'job.retry', expected: false },
    { role: 'billing', action: 'server.toggleMaintenance', expected: false },
    { role: 'billing', action: 'backup.restore', expected: false },
    { role: 'billing', action: 'ssl.renew', expected: false },
    { role: 'billing', action: 'kb.create', expected: false },

    // support_agent - tickets, kb only
    { role: 'support_agent', action: 'ticket.reply', expected: true },
    { role: 'support_agent', action: 'ticket.setStatus', expected: true },
    { role: 'support_agent', action: 'kb.create', expected: true },
    // support_agent - NOT allowed
    { role: 'support_agent', action: 'payment.approve', expected: false },
    { role: 'support_agent', action: 'invoice.create', expected: false },
    { role: 'support_agent', action: 'service.toggleStatus', expected: false },
    { role: 'support_agent', action: 'domain.renew', expected: false },
    { role: 'support_agent', action: 'vps.power', expected: false },
    { role: 'support_agent', action: 'job.retry', expected: false },
    { role: 'support_agent', action: 'server.toggleMaintenance', expected: false },
    { role: 'support_agent', action: 'backup.restore', expected: false },
    { role: 'support_agent', action: 'ssl.renew', expected: false },
    { role: 'support_agent', action: 'customer.create', expected: false },

    // customer - no admin access
    { role: 'customer', action: 'payment.approve', expected: false },
    { role: 'customer', action: 'invoice.create', expected: false },
    { role: 'customer', action: 'service.toggleStatus', expected: false },
    { role: 'customer', action: 'ticket.reply', expected: false },
    { role: 'customer', action: 'kb.create', expected: false },

    // undefined role - no access
    { role: undefined as any, action: 'payment.approve', expected: false },
    { role: undefined as any, action: 'ticket.reply', expected: false },
  ];

  for (const { role, action, expected } of testCases) {
    it(`${role ?? 'undefined'} ${action} => ${expected}`, () => {
      expect(canPerformAdminAction(role, action)).toBe(expected);
    });
  }

  // Edge cases
  it('unknown action returns false for restricted roles', () => {
    expect(canPerformAdminAction('billing', 'unknown.action')).toBe(false);
    expect(canPerformAdminAction('tech_support', 'unknown.action')).toBe(false);
    expect(canPerformAdminAction('support_agent', 'unknown.action')).toBe(false);
  });

  it('super_admin and admin allow any action', () => {
    expect(canPerformAdminAction('super_admin', 'any.random.action')).toBe(true);
    expect(canPerformAdminAction('admin', 'any.random.action')).toBe(true);
  });

  it('action prefix matching works correctly', () => {
    // billing can do invoice.* but not invoicex.*
    expect(canPerformAdminAction('billing', 'invoice.create')).toBe(true);
    expect(canPerformAdminAction('billing', 'invoicex.create')).toBe(false);

    // tech_support can do domain.* but not domainx.*
    expect(canPerformAdminAction('tech_support', 'domain.renew')).toBe(true);
    expect(canPerformAdminAction('tech_support', 'domainx.renew')).toBe(false);
  });
});

describe('requiresMfaForAction - sensitive operations', () => {
  it.each([
    'payment.approve',
    'payment.reject',
    'refund.process',
    'invoice.create',
    'invoice.markPaid',
    'order.create',
    'order.retryProvision',
    'customer.toggleStatus',
    'service.toggleStatus',
    'email.toggleStatus',
    'domain.toggleLock',
    'domain.renew',
    'vps.power',
    'backup.restore',
    'server.toggleMaintenance',
    'job.retry',
    'task.runNow',
    'staff.create',
    'settings.save',
  ])('requires MFA for %s', (action) => {
    expect(requiresMfaForAction(action)).toBe(true);
  });

  it.each([
    'customer.create',
    'customer.addNote',
    'group.create',
    'ticket.reply',
    'ticket.setStatus',
    'kb.create',
    'product.toggle',
    'provider.test',
    'provider.package.list',
    'unknown.action',
  ])('does not require step-up MFA for %s', (action) => {
    expect(requiresMfaForAction(action)).toBe(false);
  });
});