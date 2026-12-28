import { describe, expect, it } from 'vitest';
import {
  renderBilingualEmail,
  type EmailTemplateKey,
} from './email-templates.js';

const ALL_KEYS: EmailTemplateKey[] = [
  'welcome',
  'email_verification',
  'password_reset',
  'order_confirmation',
  'payment_confirmation',
  'payment_rejection',
  'invoice_generated',
  'hosting_activated',
  'hosting_provisioning_failed',
  'domain_registered',
  'domain_renewal_reminder',
  'hosting_renewal_reminder',
  'service_suspended',
  'service_reactivated',
  'ssl_notification',
  'backup_restore_notification',
  'support_ticket_created',
  'support_ticket_reply',
  'refund_confirmation',
];

describe('email-templates', () => {
  it('renders all 19 templates in bilingual EN/FR format', () => {
    expect(ALL_KEYS).toHaveLength(19);
    for (const key of ALL_KEYS) {
      const rendered = renderBilingualEmail(
        key,
        {
          customerName: 'Amine',
          domainOrHost: 'atlas.dz',
          serviceName: 'Pro Business',
          orderId: 'VRT-1001',
          invoiceNumber: 'INV-2026-001',
          amountDzd: 5000,
          ticketNumber: 'TKT-42',
          subject: 'DNS setup',
          reason: 'Completed',
          date: '2027-01-01',
        },
        'bilingual',
      );
      expect(rendered.subject).toContain(' / ');
      expect(rendered.html).toContain('• EN');
      expect(rendered.html).toContain('• FR');
    }
  });
});
