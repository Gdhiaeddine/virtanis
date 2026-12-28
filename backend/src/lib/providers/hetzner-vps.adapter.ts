import { VPS_PLANS } from '../hosting-plans.js';
import type {
  IVpsHypervisor,
  ProvisionedVpsResult,
  VpsAdapterCapabilities,
  VpsMonitoringResult,
  VpsSyncResult,
} from './vps-hypervisor.interface.js';

const HETZNER_API_BASE = 'https://api.hetzner.cloud/v1';

const PLAN_TO_SERVER_TYPE: Record<string, string> = {
  'vps-starter': 'cx22',
  'vps-pro': 'cx32',
  'vps-business': 'cx42',
  'vps-enterprise': 'cx52',
};

const OS_TO_IMAGE: Record<string, string> = {
  'Ubuntu 24.04 LTS': 'ubuntu-24.04',
  'Ubuntu 22.04 LTS': 'ubuntu-22.04',
  'Debian 12 Bookworm': 'debian-12',
  'Rocky Linux 9': 'rocky-9',
};

/**
 * Hetzner Cloud API v1 VPS adapter.
 * Supports creation, deletion, power management, OS rebuild, IP/resource sync,
 * metrics monitoring, and WebSocket console access.
 */
export class HetznerVpsAdapter implements IVpsHypervisor {
  readonly providerName = 'hetzner' as const;
  readonly isConfigured: boolean;
  readonly capabilities: VpsAdapterCapabilities;

  constructor(private readonly apiToken: string) {
    this.isConfigured = Boolean(apiToken.trim());
    this.capabilities = {
      create: this.isConfigured,
      delete: this.isConfigured,
      power: this.isConfigured,
      reboot: this.isConfigured,
      osReinstall: this.isConfigured,
      console: this.isConfigured,
      sshKeys: this.isConfigured,
      ipSync: this.isConfigured,
      monitoring: this.isConfigured,
      backups: this.isConfigured,
    };
  }

  private async request<T>(
    path: string,
    method: 'GET' | 'POST' | 'DELETE' = 'GET',
    body?: Record<string, unknown>,
  ): Promise<T> {
    if (!this.isConfigured) {
      throw new Error('Hetzner Cloud API token is not configured');
    }
    const res = await fetch(`${HETZNER_API_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.apiToken}`,
        'Content-Type': 'application/json',
      },
      ...(body && method !== 'GET' ? { body: JSON.stringify(body) } : {}),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Hetzner API error (${res.status}) on ${path}: ${text.slice(0, 200)}`);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  async provisionInstance(
    _providerId: number,
    input: {
      planId: string;
      hostname: string;
      os?: string;
      location?: string;
      sshKeys?: string[];
    },
  ): Promise<ProvisionedVpsResult> {
    const plan = VPS_PLANS.find((p) => p.id === input.planId) ?? VPS_PLANS[0];
    const serverType = PLAN_TO_SERVER_TYPE[plan.id] ?? 'cx22';
    const image = OS_TO_IMAGE[input.os ?? 'Ubuntu 24.04 LTS'] ?? 'ubuntu-24.04';
    const location = input.location?.trim() || 'fsn1';

    const data = await this.request<{
      server: {
        id: number;
        name: string;
        public_net?: { ipv4?: { ip?: string } };
        datacenter?: { location?: { name?: string } };
      };
    }>('/servers', 'POST', {
      name: input.hostname,
      server_type: serverType,
      image,
      location,
      start_after_create: true,
      ...(input.sshKeys?.length ? { ssh_keys: input.sshKeys } : {}),
    });

    return {
      provider: 'hetzner',
      vmId: String(data.server.id),
      hostname: data.server.name || input.hostname,
      publicIp: data.server.public_net?.ipv4?.ip ?? '',
      location: data.server.datacenter?.location?.name ?? location,
      vcpu: plan.specs.vcpu,
      ramGb: plan.specs.ramGb,
      diskGb: plan.specs.nvmeGb,
      bandwidthTb: plan.specs.bandwidthTb,
      os: input.os || 'Ubuntu 24.04 LTS',
    };
  }

  async deleteInstance(_providerId: number, vpsId: string): Promise<void> {
    await this.request(`/servers/${encodeURIComponent(vpsId)}`, 'DELETE');
  }

  async executePower(
    _providerId: number,
    vpsId: string,
    command: 'start' | 'stop' | 'restart' | 'reinstall',
  ): Promise<void> {
    if (command === 'reinstall') {
      await this.reinstallOs(_providerId, vpsId, 'Ubuntu 24.04 LTS');
      return;
    }
    const actionMap: Record<'start' | 'stop' | 'restart', string> = {
      start: 'poweron',
      stop: 'shutdown',
      restart: 'reboot',
    };
    await this.request(
      `/servers/${encodeURIComponent(vpsId)}/actions/${actionMap[command]}`,
      'POST',
    );
  }

  async reinstallOs(
    _providerId: number,
    vpsId: string,
    osImage: string,
  ): Promise<void> {
    const image = OS_TO_IMAGE[osImage] ?? osImage;
    await this.request(
      `/servers/${encodeURIComponent(vpsId)}/actions/rebuild`,
      'POST',
      { image },
    );
  }

  async syncInstance(_providerId: number, vpsId: string): Promise<VpsSyncResult> {
    const data = await this.request<{
      server: {
        id: number;
        status: string;
        public_net?: { ipv4?: { ip?: string } };
        datacenter?: { location?: { name?: string } };
        server_type?: { cores?: number; memory?: number; disk?: number };
      };
    }>(`/servers/${encodeURIComponent(vpsId)}`, 'GET');

    const srv = data.server;
    const running = srv.status === 'running';
    return {
      vmId: String(srv.id),
      status: running || srv.status === 'off' ? 'Active' : 'Pending',
      powerState: running ? 'Running' : 'Stopped',
      publicIp: srv.public_net?.ipv4?.ip ?? '',
      location: srv.datacenter?.location?.name ?? 'fsn1',
      vcpu: srv.server_type?.cores ?? 2,
      ramGb: srv.server_type?.memory ?? 4,
      diskGb: srv.server_type?.disk ?? 40,
    };
  }

  async getMonitoring(
    _providerId: number,
    vpsId: string,
  ): Promise<VpsMonitoringResult> {
    const end = new Date().toISOString();
    const start = new Date(Date.now() - 15 * 60_000).toISOString();
    const data = await this.request<{
      metrics?: {
        time_series?: {
          cpu?: { values?: [number, string][] };
        };
      };
    }>(
      `/servers/${encodeURIComponent(vpsId)}/metrics?type=cpu&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`,
      'GET',
    );
    const cpuValues = data.metrics?.time_series?.cpu?.values ?? [];
    const latestCpu = cpuValues.length
      ? Math.round(Number(cpuValues[cpuValues.length - 1][1]))
      : null;

    return {
      cpuPercent: Number.isFinite(latestCpu) ? latestCpu : null,
      ramPercent: null,
      diskUsedGb: null,
      bandwidthUsedGb: null,
    };
  }

  async generateConsoleUrl(
    _providerId: number,
    vpsId: string,
  ): Promise<string> {
    const data = await this.request<{ wss_url: string }>(
      `/servers/${encodeURIComponent(vpsId)}/actions/request_console`,
      'POST',
    );
    return data.wss_url;
  }
}
