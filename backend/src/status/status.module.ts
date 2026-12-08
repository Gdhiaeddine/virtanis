import { Module } from '@nestjs/common';
import { AdminModule } from '../admin/admin.module.js';
import { StatusController } from './status.controller.js';
import { StatusService } from './status.service.js';

@Module({
  imports: [AdminModule],
  controllers: [StatusController],
  providers: [StatusService],
})
export class StatusModule {}
