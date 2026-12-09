import { Module, Provider } from '@nestjs/common';

import {
  IDnsProvider,
  SandboxDnsProvider,
  PowerDnsProvider,
  CloudflareDnsProvider,
} from './dns-provider.interface.js';

import {
  IHostingPanel,
  SandboxHostingPanel,
  HestiaCpPanel,
  CyberPanel,
} from './hosting-panel.interface.js';

import {
  IVpsHypervisor,
  SandboxVpsHypervisor,
  ProxmoxHypervisor,
} from './vps-hypervisor.interface.js';

/** Token symbols for DI */
export const DNS_PROVIDER = Symbol('DNS_PROVIDER');
export const HOSTING_PANEL = Symbol('HOSTING_PANEL');
export const VPS_HYPERVISOR = Symbol('VPS_HYPERVISOR');

/** Factory to create DNS provider based on env config */
export const DnsProviderFactory: Provider = {
  provide: DNS_PROVIDER,
  useFactory: (): IDnsProvider => {
    const provider = (process.env.DNS_PROVIDER ?? '').toLowerCase();
    const apiUrl = process.env.DNS_API_URL?.trim() ?? '';
    const apiToken = process.env.DNS_API_TOKEN?.trim() ?? '';

    if (provider === 'powerdns' && apiUrl && apiToken) {
      return new PowerDnsProvider({ apiUrl, apiKey: apiToken });
    }

    if (provider === 'cloudflare' && apiUrl && apiToken) {
      return new CloudflareDnsProvider();
    }

    return new SandboxDnsProvider();
  },
};

/** Factory to create hosting panel based on env config */
export const HostingPanelFactory: Provider = {
  provide: HOSTING_PANEL,
  useFactory: (): IHostingPanel => {
    const rawProvider = (process.env.PANEL_PROVIDER ?? '').toLowerCase();
    const apiUrl = process.env.PANEL_API_URL?.trim() ?? '';
    const apiKey = process.env.PANEL_API_KEY?.trim() ?? '';
    const serverName = process.env.PANEL_SERVER_HOST?.trim() || 'dz-alg-web02.virtanis.net';
    const ipAddress = process.env.PANEL_SERVER_IP?.trim() || '197.204.88.14';
    const panelBaseUrl = process.env.PANEL_PUBLIC_URL?.trim() || 'https://panel.virtanis.net:8443';

    const config = { apiUrl, apiKey, serverName, ipAddress, panelBaseUrl };

    if (rawProvider === 'hestiacp' && apiUrl && apiKey) {
      return new HestiaCpPanel(config);
    }

    if (rawProvider === 'cyberpanel' && apiUrl && apiKey) {
      return new CyberPanel(config);
    }

    return new SandboxHostingPanel();
  },
};

/** Factory to create VPS hypervisor based on env config */
export const VpsHypervisorFactory: Provider = {
  provide: VPS_HYPERVISOR,
  useFactory: (): IVpsHypervisor => {
    const apiUrl = process.env.PROXMOX_API_URL?.trim() ?? '';
    const tokenId = process.env.PROXMOX_TOKEN_ID?.trim() ?? '';
    const tokenSecret = process.env.PROXMOX_TOKEN_SECRET?.trim() ?? '';
    const node = process.env.PROXMOX_NODE?.trim() || 'dz-alg-pve01';

    if (apiUrl && tokenId && tokenSecret) {
      return new ProxmoxHypervisor({ apiUrl, tokenId, tokenSecret, node });
    }

    return new SandboxVpsHypervisor();
  },
};

/** Module that provides all provider adapters */
@Module({
  providers: [DnsProviderFactory, HostingPanelFactory, VpsHypervisorFactory],
  exports: [DNS_PROVIDER, HOSTING_PANEL, VPS_HYPERVISOR],
})
export class ProvidersModule {}