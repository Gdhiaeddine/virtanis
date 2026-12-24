import {
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
  Req,
  Get,
  Query,
} from '@nestjs/common';
import { FileUploadInterceptor } from '../common/file-upload.interceptor.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Temporal } from 'temporal-polyfill';
import { SESSION_COOKIE_NAME, verifySessionToken } from '../auth/session.js';
import { Public } from '../auth/public.decorator.js';
import { Cookies } from '@nestjs/common';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

interface UploadedReceiptFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

/**
 * Handles manual payment receipt uploads for BaridiMob / CCP / bank transfer
 * payments. Customers upload proof-of-payment, which creates a
 * PaymentVerification record that admin staff can review, approve, or reject.
 */
@Controller('payments')
export class PaymentsController {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Upload a payment receipt. Creates a PaymentVerification record in Pending
   * state so admin staff can review and approve/reject it.
   */
  @Public()
  @Post('receipts')
  @UseInterceptors(
    new FileUploadInterceptor({
      fieldName: 'receipt',
      maxFiles: 1,
      maxTotalSize: 10 * 1024 * 1024, // 10 MB
    }),
  )
  async uploadReceipt(
    @UploadedFile() file: UploadedReceiptFile,
    @Req() req: any,
  ) {
    if (!file) {
      return { error: 'No receipt file provided.' };
    }

    const sessionCookie = req.cookies[SESSION_COOKIE_NAME];
    const session = sessionCookie ? verifySessionToken(sessionCookie) : null;
    const userId = session?.userId ? Number(session.userId) : null;

    const orderId = req.body.orderId?.trim();
    const amountDzd = Number(req.body.amountDzd);
    const paymentMethod = req.body.paymentMethod?.trim() || 'Bank Transfer';
    const reference = req.body.reference?.trim() || `REF-${crypto.randomBytes(4).toString('hex')}`;

    if (!orderId) {
      return { error: 'Order ID is required.' };
    }
    if (!amountDzd || amountDzd <= 0) {
      return { error: 'Valid amount is required.' };
    }

    const order = await this.prisma.orm.Order.where({ orderId }).first();
    if (!order) {
      return { error: 'Order not found.' };
    }

    // Store the uploaded file on disk
    const uploadsDir = './uploads/receipts';
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    const safeName = `${orderId}-${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
    const destPath = path.join(uploadsDir, safeName);
    fs.writeFileSync(destPath, file.buffer);

    const customerEmail = order.email;
    const customerName = order.fullName || 'Customer';

    // Create PaymentVerification record
    const verification = await this.prisma.orm.PaymentVerification.create({
      paymentId: `PAY-${Date.now()}`,
      customerId: order.userId ?? 0,
      customerName,
      orderId,
      invoiceId: `INV-${orderId}`,
      paymentMethod,
      amountDzd: String(amountDzd),
      currency: 'DZD',
      submittedAt: Temporal.Now.instant(),
      receiptFile: destPath,
      receiptMime: file.mimetype,
      reference,
      status: 'Pending',
    });

    return {
      ok: true,
      verificationId: verification.id,
      reference,
      status: 'Pending',
      message: 'Receipt uploaded successfully. Awaiting admin review.',
    };
  }

  @Public()
  @Get('receipts/:orderId/status')
  async getVerificationStatus(@Query('orderId') orderId: string) {
    if (!orderId) {
      return { status: 'none' };
    }
    const verification = await this.prisma.orm.PaymentVerification.where({
      orderId,
    }).first();
    if (!verification) {
      return { status: 'none' };
    }
    return {
      verificationId: verification.id,
      status: verification.status,
      submittedAt: verification.submittedAt,
      reviewedAt: verification.reviewedAt,
      reviewedBy: verification.reviewedBy,
      reviewNotes: verification.reviewNotes,
      amountDzd: Number(verification.amountDzd),
      paymentMethod: verification.paymentMethod,
      reference: verification.reference,
    };
  }
}
