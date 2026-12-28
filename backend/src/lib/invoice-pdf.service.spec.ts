import { describe, expect, it } from 'vitest';
import { generateInvoicePdf, VAT_RATES } from './invoice-pdf.service.js';

describe('generateInvoicePdf', () => {
  it('generates a valid PDF buffer for a DZD invoice with 19% TVA', async () => {
    expect(VAT_RATES.STANDARD).toBe(19);

    const pdf = await generateInvoicePdf({
      invoiceNumber: 'INV-2026-0042',
      issueDate: '2026-12-28',
      dueDate: '2027-01-04',
      description: 'Web Hosting Pro - 1 Year',
      subtotalDzd: 10000,
      taxDzd: 1900,
      totalDzd: 11900,
      currency: 'DZD',
      status: 'Paid',
      customerName: 'SARL Atlas Tech',
      customerId: 'cust_42',
      nifNumber: '001122334455667',
      rcNumber: '16/00-1234567B26',
      taxRate: 19,
      items: [
        {
          label: 'Web Hosting Pro (12 months)',
          quantity: 1,
          unitPriceDzd: 10000,
          taxDzd: 1900,
          totalDzd: 11900,
        },
      ],
    });

    expect(Buffer.isBuffer(pdf)).toBe(true);
    expect(pdf.length).toBeGreaterThan(500);
    expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });

  it('supports tax-exempt invoices without throwing', async () => {
    const pdf = await generateInvoicePdf({
      invoiceNumber: 'INV-2026-0043',
      issueDate: '2026-12-28',
      dueDate: '2027-01-04',
      description: 'Domain .dz registration',
      subtotalDzd: 2500,
      taxDzd: 0,
      totalDzd: 2500,
      currency: 'DZD',
      status: 'Unpaid',
      customerName: 'Association El Amal',
      customerId: 'cust_43',
      taxExempt: true,
    });

    expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });
});
