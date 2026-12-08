import { Module } from '@nestjs/common';
import { UsersRepository } from './users.repository.js';

/**
 * The customer database domain: owns the `users` collection of
 * `.data/virtanis-db.json`. Exported so auth, dashboard, tickets and portal
 * can read users without importing each other.
 */
@Module({
  providers: [UsersRepository],
  exports: [UsersRepository],
})
export class UsersModule {}
