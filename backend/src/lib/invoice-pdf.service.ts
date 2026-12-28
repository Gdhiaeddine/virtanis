import PDFDocument from 'pdfkit';
import { join } from 'node:path';
import { createWriteStream } from 'node:fs';

/**
 * Algerian VAT rates
 */
export const VAT_RATES = {
  STANDARD: 19,   // 19% - standard VAT rate in Algeria
  REDUCED: 9,     // 9% - reduced rate for certain goods/services
  SUPER_REDUCED: 0, // 0% - essential goods
} as const;

/**
 * Company billing metadata resolved from environment variables.
 */
function getCompanyInfo() {
  return {
    name: process.env.COMPANY_NAME?.trim() || 'VIRTANIS HOSTING SARL',
    address: process.env.COMPANY_ADDRESS?.trim() || 'Algiers, Algeria',
    email: process.env.COMPANY_EMAIL?.trim() || process.env.SUPPORT_NOTIFICATION_EMAIL?.trim() || 'billing@virtanis.net',
    phone: process.env.COMPANY_PHONE?.trim() || '',
    website: process.env.COMPANY_WEBSITE?.trim() || process.env.APP_URL?.trim() || 'https://virtanis.net',
    rcc: process.env.COMPANY_RC?.trim() || '',
    nif: process.env.COMPANY_NIF?.trim() || '',
    tva: process.env.COMPANY_TVA?.trim() || '',
  };
}

/**
 * Formats a DZD amount for display
 */
function formatDzd(amount: number): string {
  return new Intl.NumberFormat('fr-DZ', {
    style: 'currency',
    currency: 'DZD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/**
 * Generates a PDF invoice buffer from invoice data.
 * Returns a Buffer containing the PDF data.
 */
export function generateInvoicePdf(
  invoice: {
    invoiceNumber: string;
    issueDate: string;
    dueDate: string;
    description: string;
    subtotalDzd: number;
    taxDzd: number;
    totalDzd: number;
    currency: string;
    status: string;
    customerName: string;
    customerId: string;
    tvaNumber?: string | null;
    nifNumber?: string | null;
    rcNumber?: string | null;
    taxRate?: number | null;
    taxExempt?: boolean | null;
    taxNote?: string | null;
    items?: Array<{
      label: string;
      quantity: number;
      unitPriceDzd: number;
      taxDzd?: number;
      totalDzd: number;
    }>;
  },
): Promise<Buffer> {
  const companyInfo = getCompanyInfo();
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 50,
      info: {
        Title: `Invoice ${invoice.invoiceNumber}`,
        Author: companyInfo.name,
        Subject: `Invoice ${invoice.invoiceNumber}`,
        CreationDate: new Date(),
      },
    });

    const buffers: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => buffers.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);

  // === Header ===
  doc.fontSize(20).font('Helvetica-Bold').fillColor('#111111');
  doc.text(companyInfo.name, 50, 45);

  doc.fontSize(10).font('Helvetica').fillColor('#666666');
  doc.text(companyInfo.address, 50, 70);
  doc.text(
    [companyInfo.email, companyInfo.phone].filter(Boolean).join(' • '),
    50,
    82,
  );
  doc.text(companyInfo.website, 50, 94);

  // Company registration info (right side)
  doc.fontSize(8).font('Helvetica').fillColor('#888888');
  if (companyInfo.rcc) doc.text(`RC: ${companyInfo.rcc}`, 400, 70, { align: 'right' });
  if (companyInfo.nif) doc.text(`NIF: ${companyInfo.nif}`, 400, 82, { align: 'right' });
  if (companyInfo.tva) doc.text(`TVA: ${companyInfo.tva}`, 400, 94, { align: 'right' });

  // Divider
  doc.moveTo(50, 110).lineTo(550, 110).strokeColor('#cccccc').stroke();

  // === Invoice Header ===
  doc.fontSize(16).font('Helvetica-Bold').fillColor('#111111');
  doc.text('FACTURE / INVOICE', 50, 125, { align: 'right' });

  doc.fontSize(10).font('Helvetica').fillColor('#666666');
  doc.text(`Numéro / Invoice No: ${invoice.invoiceNumber}`, 400, 145, { align: 'right' });
  doc.text(`Date d'émission / Issue Date: ${invoice.issueDate}`, 400, 157, { align: 'right' });
  doc.text(`Date d'échéance / Due Date: ${invoice.dueDate}`, 400, 169, { align: 'right' });

  // === Customer Info ===
  doc.fontSize(12).font('Helvetica-Bold').fillColor('#111111');
  doc.text('Facturé à / Bill To:', 50, 190);

  doc.fontSize(10).font('Helvetica').fillColor('#333333');
  doc.text(invoice.customerName, 50, 205);
  doc.text(`ID Client / Customer ID: ${invoice.customerId}`, 50, 217);

  // Algerian tax IDs if present
  let yPos = 229;
  if (invoice.tvaNumber) {
    doc.text(`TVA: ${invoice.tvaNumber}`, 50, yPos);
    yPos += 12;
  }
  if (invoice.nifNumber) {
    doc.text(`NIF: ${invoice.nifNumber}`, 50, yPos);
    yPos += 12;
  }
  if (invoice.rcNumber) {
    doc.text(`RC: ${invoice.rcNumber}`, 50, yPos);
    yPos += 12;
  }

  // === Items Table ===
  const tableTop = yPos + 20;
  const colX = [50, 250, 350, 420, 500];

  doc.fontSize(10).font('Helvetica-Bold').fillColor('#111111');
  doc.text('Description', colX[0], tableTop);
  doc.text('Qté / Qty', colX[1], tableTop, { align: 'right' });
  doc.text('PU Unitaire / Unit Price', colX[2], tableTop, { align: 'right' });
  doc.text('TVA / Tax', colX[3], tableTop, { align: 'right' });
  doc.text('Total / Total', colX[4], tableTop, { align: 'right' });

  doc.moveTo(50, tableTop + 12).lineTo(550, tableTop + 12).strokeColor('#cccccc').stroke();

  let rowY = tableTop + 22;
  const items = invoice.items || [
    {
      label: invoice.description || 'Hosting Service',
      quantity: 1,
      unitPriceDzd: invoice.subtotalDzd,
      taxDzd: invoice.taxDzd,
      totalDzd: invoice.totalDzd,
    },
  ];

  for (const item of items) {
    doc.fontSize(9).font('Helvetica').fillColor('#333333');
    doc.text(item.label, colX[0], rowY, { width: 150 });
    doc.text(String(item.quantity), colX[1], rowY, { align: 'right' });
    doc.text(formatDzd(item.unitPriceDzd), colX[2], rowY, { align: 'right' });
    doc.text(formatDzd(item.taxDzd ?? 0), colX[3], rowY, { align: 'right' });
    doc.text(formatDzd(item.totalDzd), colX[4], rowY, { align: 'right' });
    rowY += 18;
  }

  doc.moveTo(50, rowY).lineTo(550, rowY).strokeColor('#cccccc').stroke();

  // === Totals ===
  const taxRate = invoice.taxRate ?? VAT_RATES.STANDARD;
  const subtotal = invoice.subtotalDzd;
  const tax = invoice.taxDzd;
  const total = invoice.totalDzd;

  doc.fontSize(10).font('Helvetica-Bold').fillColor('#111111');
  doc.text('Sous-total / Subtotal:', 400, rowY + 10, { align: 'right' });
  doc.text(formatDzd(subtotal), 500, rowY + 10, { align: 'right' });

  if (!invoice.taxExempt) {
    doc.text(`TVA (${taxRate}%):`, 400, rowY + 22, { align: 'right' });
    doc.text(formatDzd(tax), 500, rowY + 22, { align: 'right' });
  }

  doc.fontSize(12).font('Helvetica-Bold').fillColor('#111111');
  doc.text('TOTAL / TOTAL:', 400, rowY + 44, { align: 'right' });
  doc.text(formatDzd(total), 500, rowY + 44, { align: 'right' });

  // === Tax compliance note ===
  doc.fontSize(8).font('Helvetica-Oblique').fillColor('#888888');
  const taxNoteText = invoice.taxNote ||
    (invoice.taxExempt
      ? 'Exonéré de TVA conformément à la législation algérienne en vigueur.'
      : `Facture soumise à la TVA au taux de ${taxRate}% conformément à la législation fiscale algérienne.`);
  doc.text(taxNoteText, 50, rowY + 70, { width: 500 });

  // === Footer ===
  const pageHeight = doc.page.height;
  doc.fontSize(8).font('Helvetica').fillColor('#888888');
  doc.text(
    [companyInfo.name, companyInfo.address, companyInfo.email, companyInfo.phone]
      .filter(Boolean)
      .join(' • '),
    50,
    pageHeight - 40,
    { align: 'center', width: 500 },
  );
  const regLine = [
    `Facture générée le ${new Date().toISOString().slice(0, 10)}`,
    companyInfo.rcc ? `RC: ${companyInfo.rcc}` : '',
    companyInfo.nif ? `NIF: ${companyInfo.nif}` : '',
  ]
    .filter(Boolean)
    .join(' • ');
  doc.text(regLine, 50, pageHeight - 30, { align: 'center', width: 500 });

  doc.end();
  });
}
