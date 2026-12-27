import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { InvoicesPdfController } from './invoices-pdf.controller.js';

@Module({
  imports: [PrismaModule],
  controllers: [InvoicesPdfController],
})
export class InvoicesModule {}
