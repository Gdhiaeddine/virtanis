import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { SessionPayload } from '../auth/session.js';
import { toPublicUser } from '../users/users.dto.js';
import { UsersRepository } from '../users/users.repository.js';

@Injectable()
export class DashboardService {
  constructor(private readonly usersRepository: UsersRepository) {}

  async getDashboard(session: SessionPayload) {
    const user = await this.usersRepository.findById(session.userId);
    if (!user) {
      throw new UnauthorizedException('Unauthorized');
    }

    const portal = await this.usersRepository.getUserPortalData(
      user.id,
      user.email,
    );

    return {
      user: toPublicUser(user),
      ...portal,
    };
  }
}
