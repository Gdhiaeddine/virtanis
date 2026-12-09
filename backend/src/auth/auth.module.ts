import { Module } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminModule } from '../admin/admin.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AuthGuard } from './auth.guard.js';
import { RolesGuard } from './roles.guard.js';

@Module({
  imports: [UsersModule, AdminModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthGuard,
    RolesGuard,
    Reflector,
  ],
  exports: [AuthService, AuthGuard, RolesGuard],
})
export class AuthModule {}
