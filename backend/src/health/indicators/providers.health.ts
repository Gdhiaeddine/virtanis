import { Inject, Injectable } from '@nestjs/common';
import { HealthIndicatorService, HealthCheckAttempt } from '@nestjs/terminus';
import type { IDnsProvider } from '@lib/providers/dns-provider.interface.js';
import type { IHostingPanel } from '@lib/providers/hosting-panel.interface.js';
import type { IVpsHypervisor } from '@lib/providers/vps-hypervisor.interface.js';
import { DNS_PROVIDER, HOSTING_PANEL, VPS_HYPERVISOR } from '@lib/providers/providers.module.js';

@Injectable()
export class ProvidersHealthIndicator {
  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
    @Inject(DNS_PROVIDER) private readonly dnsProvider: IDnsProvider,
    @Inject(HOSTING_PANEL) private readonly hostingPanel: IHostingPanel,
    @Inject(VPS_HYPERVISOR) private readonly vpsHypervisor: IVpsHypervisor,
  ) {}

  isHealthy(key: string): HealthCheckAttempt {
    return this.healthIndicatorService
      .check(key)
      .attempt(async () => {
        const providers = [
          {
            name: 'dns',
            provider: this.dnsProvider,
            check: () => this.checkDnsProvider(),
          },
          {
            name: 'hosting-panel',
            provider: this.hostingPanel,
            check: () => this.checkHostingPanel(),
          },
          {
            name: 'vps-hypervisor',
            provider: this.vpsHypervisor,
            check: () => this.checkVpsHypervisor(),
          },
        ];

        const results: Record<string, unknown> = {};

        for (const { name, check } of providers) {
          try {
            const start = Date.now();
            await check();
            const latency = Date.now() - start;

            results[name] = {
              status: 'healthy',
              latency,
            };
          } catch (error) {
            results[name] = {
              status: 'unhealthy',
              error: error instanceof Error ? error.message : 'Unknown error',
            };
          }
        }

        return { providers: results };
      })
      // Explicit success data: Terminus deprecates using the value the attempt
      // function returns.
      .withSuccessData((data) => data);
  }

  private async checkDnsProvider(): Promise<void> {
    if (!this.dnsProvider.isConfigured) {
      throw new Error('DNS provider not configured (using sandbox)');
    }
  }

  private async checkHostingPanel(): Promise<void> {
    if (!this.hostingPanel.isConfigured) {
      throw new Error('Hosting panel not configured (using sandbox)');
    }
  }

  private async checkVpsHypervisor(): Promise<void> {
    if (!this.vpsHypervisor.isConfigured) {
      throw new Error('VPS hypervisor not configured (using sandbox)');
    }
  }
}