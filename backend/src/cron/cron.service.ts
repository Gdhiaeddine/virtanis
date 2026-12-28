import { Injectable } from '@nestjs/common';
import { DomainExpirationService } from '../domains/domain-expiration.service.js';
import { ServiceLifecycleService } from './service-lifecycle.service.js';

@Injectable()
export class CronService {
  constructor(
    private readonly lifecycle: ServiceLifecycleService,
    private readonly domainExpiration: DomainExpirationService,
  ) {}

  async runLifecycle() {
    const today = new Date().toISOString().slice(0, 10);
    const renewals = await this.lifecycle.sweepRenewals();
    const ssl = await this.lifecycle.sweepSslExpirations();
    const providerSync = await this.lifecycle.sweepProviderAccountSync();
    const domainExpiration = await this.domainExpiration.sweepExpirationNotices();

    return {
      ok: true,
      checkedAt: today,
      renewals,
      ssl,
      providerSync,
      domainExpiration,
    };
  }
}
