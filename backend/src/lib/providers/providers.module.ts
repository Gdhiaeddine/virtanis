import { Module, Provider } from '@nestjs/common';
import { ProviderCredentialService } from './provider-credential.service.js';
import { ProviderRuntimeService } from './provider-runtime.service.js';
import { ProviderOperationService } from './provider-operation.service.js';
import { ProviderSelectionService } from './provider-selection.service.js';

import { IDnsProvider } from './dns-provider.interface.js';

import { IHostingPanel } from './hosting-panel.interface.js';

import { IVpsHypervisor } from './vps-hypervisor.interface.js';


import {
  provisionVpsInstance,
  deleteVpsInstance,
  executeVpsPower,
  reinstallVpsOs,
  syncVpsInstance,
  getVpsMonitoring,
  generateVpsConsoleTicket,
} from './vps-hypervisor.js';
import { HetznerVpsAdapter } from './hetzner-vps.adapter.js';

import {
  createHostingAccount,
  suspendHostingAccount,
  unsuspendHostingAccount,
  syncPanelMailbox,
  syncPanelDatabase,
  issuePanelSsl,
  generatePanelSsoUrl,
} from './hosting-panel.js';

import { syncDnsRecordToProvider } from './dns-provider.js';

import { RegistrarsModule, REGISTRAR } from './registrars.module.js';


/** Token symbols for DI */
export const DNS_PROVIDER = Symbol('DNS_PROVIDER');
export const HOSTING_PANEL = Symbol('HOSTING_PANEL');
export const VPS_HYPERVISOR = Symbol('VPS_HYPERVISOR');

export { REGISTRAR };

/** Factory to create DNS provider - now uses credential service */
export const DnsProviderFactory: Provider = {
  provide: DNS_PROVIDER,
  useFactory: (credentialService: ProviderCredentialService): IDnsProvider => {
    const providerName = (process.env.DNS_PROVIDER ?? 'powerdns').toLowerCase();
    return {
      providerName,
      isConfigured: providerName !== 'sandbox',
      async upsertRecord(providerId: number, input: { domainName: string; type: import('../../portal/portal.types.js').DnsRecordType; name: string; value: string; ttl: number; priority?: number }) {
        return syncDnsRecordToProvider(credentialService, providerId, { ...input, action: 'upsert' });
      },
      async deleteRecord(providerId: number, input: { domainName: string; type: import('../../portal/portal.types.js').DnsRecordType; name: string; value: string; ttl: number; priority?: number }) {
        return syncDnsRecordToProvider(credentialService, providerId, { ...input, action: 'delete' });
      },
    } as IDnsProvider;
  },
  inject: [ProviderCredentialService],
};

/** Factory to create hosting panel - now uses credential service */
export const HostingPanelFactory: Provider = {
  provide: HOSTING_PANEL,
  useFactory: (credentialService: ProviderCredentialService): IHostingPanel => {
    return {
      providerName: 'hestiacp' as import('./hosting-panel.js').PanelProviderKind,
      isConfigured: true,
      async createAccount(providerId: number, input: { domain: string; email: string; planId: string }) {
        return createHostingAccount(credentialService, providerId, input);
      },
      async suspendAccount(providerId: number, username: string) {
        return suspendHostingAccount(credentialService, providerId, username);
      },
      async unsuspendAccount(providerId: number, username: string) {
        return unsuspendHostingAccount(credentialService, providerId, username);
      },
      async syncMailbox(providerId: number, input: { action: 'create' | 'delete'; username: string; domain: string; localPart: string; quotaMb?: number }) {
        return syncPanelMailbox(credentialService, providerId, input);
      },
      async syncDatabase(providerId: number, input: { action: 'create' | 'delete'; username: string; dbName: string; dbUser?: string }) {
        return syncPanelDatabase(credentialService, providerId, input);
      },
      async issueSsl(providerId: number, username: string, domain: string) {
        return issuePanelSsl(credentialService, providerId, username, domain);
      },
      async generateSsoUrl(providerId: number, username: string, target: 'panel' | 'phpmyadmin') {
        return generatePanelSsoUrl(credentialService, providerId, username, target);
      },
    } as IHostingPanel;
  },
  inject: [ProviderCredentialService],
};

/** Factory to create VPS hypervisor - now uses credential service */
export const VpsHypervisorFactory: Provider = {
  provide: VPS_HYPERVISOR,
  useFactory: (credentialService: ProviderCredentialService): IVpsHypervisor => {
    const hetznerToken = process.env.HETZNER_API_TOKEN?.trim() ?? '';
    const vpsProviderEnv = process.env.VPS_PROVIDER?.trim().toLowerCase();
    if (hetznerToken && (vpsProviderEnv === 'hetzner' || !process.env.PROXMOX_API_URL)) {
      return new HetznerVpsAdapter(hetznerToken);
    }

    const hasProxmoxEnv = Boolean(
      process.env.PROXMOX_API_URL &&
        process.env.PROXMOX_TOKEN_ID &&
        process.env.PROXMOX_TOKEN_SECRET,
    );
    return {
      providerName: hasProxmoxEnv ? ('proxmox' as const) : ('sandbox' as const),
      isConfigured: hasProxmoxEnv,
      capabilities: {
        create: hasProxmoxEnv,
        delete: hasProxmoxEnv,
        power: hasProxmoxEnv,
        reboot: hasProxmoxEnv,
        osReinstall: hasProxmoxEnv,
        console: hasProxmoxEnv,
        sshKeys: false,
        ipSync: hasProxmoxEnv,
        monitoring: hasProxmoxEnv,
        backups: hasProxmoxEnv,
      },
      async provisionInstance(providerId: number, input: { planId: string; hostname: string; os?: string }) {
        return provisionVpsInstance(credentialService, providerId, input);
      },
      async deleteInstance(providerId: number, vpsId: string) {
        return deleteVpsInstance(credentialService, providerId, vpsId);
      },
      async executePower(providerId: number, vpsId: string, command: 'start' | 'stop' | 'restart' | 'reinstall') {
        return executeVpsPower(credentialService, providerId, vpsId, command);
      },
      async reinstallOs(providerId: number, vpsId: string, osImage: string) {
        return reinstallVpsOs(credentialService, providerId, vpsId, osImage);
      },
      async syncInstance(providerId: number, vpsId: string) {
        return syncVpsInstance(credentialService, providerId, vpsId);
      },
      async getMonitoring(providerId: number, vpsId: string) {
        return getVpsMonitoring(credentialService, providerId, vpsId);
      },
      async generateConsoleUrl(providerId: number, vpsId: string, publicIp: string) {
        return generateVpsConsoleTicket(credentialService, providerId, vpsId, publicIp);
      },
    } as IVpsHypervisor;
  },
  inject: [ProviderCredentialService],
};


/** Module that provides all provider adapters */
@Module({
  imports: [RegistrarsModule],
  providers: [
    ProviderCredentialService,
    ProviderRuntimeService,
    ProviderOperationService,
    ProviderSelectionService,
    DnsProviderFactory,
    HostingPanelFactory,
    VpsHypervisorFactory,
  ],
  // ProviderCredentialService stays private to this module: consumers use the
  // adapter tokens below and never touch decrypted provider secrets directly.
  // RegistrarsModule is re-exported so consumers of ProvidersModule can access
  // the REGISTRAR token and RegistrarSelectionService.
  exports: [
    DNS_PROVIDER,
    HOSTING_PANEL,
    VPS_HYPERVISOR,
    RegistrarsModule,
    ProviderRuntimeService,
    ProviderOperationService,
    ProviderSelectionService,
    ProviderCredentialService,
  ],
})
export class ProvidersModule {}