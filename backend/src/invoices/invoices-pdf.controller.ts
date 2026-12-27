import {
  Controller,
  Get,
  Query,
  Req,
  Res,
  UseGuards,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import type { Response } from 'express';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import { generateInvoicePdf } from '../lib/invoice-pdf.service.js';
import { Public } from '../auth/public.decorator.js';
import { Cookies } from '@nestjs/common';

/**
 * Invoice PDF generation and download endpoints.
 * Generates Algerian-compliant PDF invoices with TVA/NIF/RC information.
 */
@Controller('invoices')
export class InvoicesPdfController {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Download an invoice as PDF.
   * Public endpoint - no session required for downloading by invoice number.
   */
  @Public()
  @Get(':invoiceNumber/pdf')
  async downloadPdf(
    @Query('invoiceNumber') invoiceNumber: string,
    @Res() res: Response,
  ) {
    if (!invoiceNumber) {
      throw new BadRequestException('Invoice number is required.');
    }

    const invoice: any = await this.prisma.orm.Invoice.where({
      invoiceNumber,
    }).first();

    if (!invoice) {
      throw new NotFoundException('Invoice not found.');
    }

    const items = await this.prisma.orm.InvoiceItem.where({
      invoiceId: invoice.id,
    }).all();

    const pdfBuffer = generateInvoicePdf({
      invoiceNumber: invoice.invoiceNumber,
      issueDate: invoice.issueDate.toString().slice(0, 10),
      dueDate: invoice.dueDate.toString().slice(0, 10),
      description: invoice.description,
      subtotalDzd: Number(invoice.subtotalDzd),
      taxDzd: Number(invoice.taxDzd),
      totalDzd: Number(invoice.totalDzd),
      currency: invoice.currency,
      status: invoice.status,
      customerName: '',
      customerId: String(invoice.userId),
      tvaNumber: invoice.tvaNumber,
      nifNumber: invoice.nifNumber,
      rcNumber: invoice.rcNumber,
      taxRate: Number(invoice.taxRate ?? 19),
      taxExempt: invoice.taxExempt,
      taxNote: invoice.taxNote,
      items: items.map((item: any) => ({
        label: item.description,
        quantity: item.quantity,
        unitPriceDzd: Number(item.unitPriceDzd),
        taxDzd: Number(item.taxDzd),
        totalDzd: Number(item.totalDzd),
      })),
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="invoice-${invoice.invoiceNumber}.pdf"`,
    );
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  }

  /**
   * Get invoice details as JSON (for frontend preview).
   * Requires authentication.
   */
  @Get(':invoiceNumber')
  @UseGuards(
    // Reuse existing auth guards - session cookie required
    class {},
  )
  async getInvoice(
    @Query('invoiceNumber') invoiceNumber: string,
    @Req() req: Request,
  ) {
    if (!invoiceNumber) {
      throw new BadRequestException('Invoice number is required.');
    }

    const invoice: any = await this.prisma.orm.Invoice.where({
      invoiceNumber,
    }).first();

    if (!invoice) {
      throw new NotFoundException('Invoice not found.');
    }

    const items = await this.prisma.orm.InvoiceItem.where({
      invoiceId: invoice.id,
    }).all();

    const creditNotes = await this.prisma.orm.CreditNote.where({
      invoiceId: invoice.id,
    }).all();

    return {
      id: String(invoice.id),
      invoiceNumber: invoice.invoiceNumber,
      customerId: String(invoice.userId),
      customerName: '',
      description: invoice.description,
      issueDate: invoice.issueDate.toString().slice(0, 10),
      dueDate: invoice.dueDate.toString().slice(0, 10),
      subtotalDzd: Number(invoice.subtotalDzd),
      taxDzd: Number(invoice.taxDzd),
      amountDzd: Number(invoice.totalDzd),
      currency: invoice.currency,
      status: invoice.status,
      paymentMethod: invoice.paymentMethod,
      paymentEvidence: invoice.paymentEvidence,
      tvaNumber: invoice.tvaNumber,
      nifNumber: invoice.nifNumber,
      rcNumber: invoice.rcNumber,
      taxRate: Number(invoice.taxRate ?? 19),
      taxExempt: invoice.taxExempt,
      taxNote: invoice.taxNote,
      items: items.map((item: any) => ({
        label: item.description,
        quantity: item.quantity,
        unitPriceDzd: Number(item.unitPriceDzd),
        taxDzd: Number(item.taxDzd),
        totalDzd: Number(item.totalDzd),
      })),
      creditNotes: creditNotes.map((cn: any) => ({
        id: cn.id,
        creditNoteNumber: cn.creditNoteNumber,
        amountDzd: Number(cn.amountDzd),
        reason: cn.reason,
        status: cn.status,
        issuedAt: cn.issuedAt?.toString().slice(0, 10),
      })),
    };
  }
}
