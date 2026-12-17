import crypto from 'node:crypto';
import { VPS_PLANS } from '../hosting-plans.js';

export interface ProvisionedVpsResult {
  provider: 'proxmox' | 'sandbox';
  vmId: string;
  hostname: string;
  publicIp: string;
  location: string;
  vcpu: number;
  ramGb: number;
  diskGb: number;
  bandwidthTb: number;
  os: string;
}

export interface IVpsHypervisor {
  readonly providerName: 'proxmox' | 'sandbox';
  readonly isConfigured: boolean;

  provisionInstance(providerId: number, input: {
    planId: string;
    hostname: string;
    os?: string;
  }): Promise<ProvisionedVpsResult>;

  executePower(providerId: number, vpsId: string, command: 'start' | 'stop' | 'restart' | 'reinstall'): Promise<void>;

  generateConsoleUrl(providerId: number, vpsId: string, publicIp: string): Promise<string>;
}

/** Sandbox implementation for local development */
export class SandboxVpsHypervisor implements IVpsHypervisor {
  readonly providerName = 'sandbox' as const;
  readonly isConfigured = false;

  async provisionInstance(providerId: number, input: { planId: string; hostname: string; os?: string }): Promise<ProvisionedVpsResult> {
    const plan = VPS_PLANS.find((p) => p.id === input.planId) ?? VPS_PLANS[0];
    const vmNum = Math.floor(200 + Math.random() * 700);

    return {
      provider: 'sandbox',
      vmId: String(vmNum),
      hostname: input.hostname,
      publicIp: `197.204.88.${Math.floor(50 + Math.random() * 180)}`,
      location: 'Algiers DC-1',
      vcpu: plan.specs.vcpu,
      ramGb: plan.specs.ramGb,
      diskGb: plan.specs.nvmeGb,
      bandwidthTb: plan.specs.bandwidthTb,
      os: input.os || 'Ubuntu 24.04 LTS',
    };
  }

  async executePower(providerId: number): Promise<void> {
  }

  async generateConsoleUrl(providerId: number, vpsId: string, publicIp: string): Promise<string> {
    return `https://console.virtanis.net/novnc?vm=${encodeURIComponent(vpsId)}&ip=${encodeURIComponent(publicIp)}&sandbox=true`;
  }
}

/** Proxmox VE implementation */
export class ProxmoxHypervisor implements IVpsHypervisor {
  readonly providerName = 'proxmox' as const;
  readonly isConfigured: boolean;

  private readonly apiUrl: string;
  private readonly tokenId: string;
  private readonly tokenSecret: string;
  private readonly node: string;

  constructor(config: { apiUrl: string; tokenId: string; tokenSecret: string; node: string }) {
    this.apiUrl = config.apiUrl;
    this.tokenId = config.tokenId;
    this.tokenSecret = config.tokenSecret;
    this.node = config.node;
    this.isConfigured = Boolean(config.apiUrl && config.tokenId && config.tokenSecret);
  }

  private async callProxmox(
    path: string,
    method: 'GET' | 'POST' | 'PUT' = 'POST',
    body?: Record<string, string | number>,
  ): Promise<unknown> {
    if (!this.isConfigured) throw new Error('Proxmox not configured');

    const init: RequestInit = {
      method,
      headers: {
        Authorization: `PVEAPIToken=${this.tokenId}=${this.tokenSecret}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    };
    // fetch rejects a body on GET, so only requests that carry one set it.
    if (body && method !== 'GET') {
      init.body = new URLSearchParams(
        Object.entries(body).map(([k, v]) => [k, String(v)]),
      ).toString();
    }

    const res = await fetch(`${this.apiUrl.replace(/\/$/, '')}${path}`, init);

    if (!res.ok) {
      throw new Error(`Proxmox API error (${res.status}) on ${path}`);
    }
    return res.json();
  }

  async provisionInstance(providerId: number, input: { planId: string; hostname: string; os?: string }): Promise<ProvisionedVpsResult> {
    const plan = VPS_PLANS.find((p) => p.id === input.planId) ?? VPS_PLANS[0];
    const vmNum = Math.floor(200 + Math.random() * 700);

    if (this.isConfigured) {
      await this.callProxmox(`/nodes/${this.node}/qemu`, 'POST', {
        vmid: vmNum,
        name: input.hostname,
        cores: plan.specs.vcpu,
        memory: plan.specs.ramGb * 1024,
        ostype: 'l26',
      });
    }

    return {
      provider: this.isConfigured ? 'proxmox' : 'sandbox',
      vmId: String(vmNum),
      hostname: input.hostname,
      publicIp: `197.204.88.${Math.floor(50 + Math.random() * 180)}`,
      location: 'Algiers DC-1',
      vcpu: plan.specs.vcpu,
      ramGb: plan.specs.ramGb,
      diskGb: plan.specs.nvmeGb,
      bandwidthTb: plan.specs.bandwidthTb,
      os: input.os || 'Ubuntu 24.04 LTS',
    };
  }

  async executePower(providerId: number, vpsId: string, command: 'start' | 'stop' | 'restart' | 'reinstall'): Promise<void> {
    const map: Record<string, string> = {
      start: 'start',
      stop: 'shutdown',
      restart: 'reboot',
    };

    if (command in map && this.isConfigured) {
      await this.callProxmox(
        `/nodes/${this.node}/qemu/${vpsId}/status/${map[command]}`,
        'POST',
      );
    }
  }

  async generateConsoleUrl(providerId: number, vpsId: string, publicIp: string): Promise<string> {
    const token = crypto.randomBytes(12).toString('hex');
    const base = process.env.PROXMOX_PUBLIC_CONSOLE_URL?.trim() || 'https://console.virtanis.net/novnc';
    return `${base}?vm=${encodeURIComponent(vpsId)}&ip=${encodeURIComponent(publicIp)}&ticket=${token}`;
  }
}