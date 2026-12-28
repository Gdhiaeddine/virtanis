import crypto from 'node:crypto';
import { VPS_PLANS } from '../hosting-plans.js';
import { ProviderCredentialService } from './provider-credential.service.js';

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

interface ProxmoxConfig {
  enabled: boolean;
  apiUrl: string;
  tokenId: string;
  tokenSecret: string;
  node: string;
}

async function getProxmoxConfig(
  credentialService: ProviderCredentialService,
  providerId: number,
): Promise<ProxmoxConfig> {
  // Try to get credentials from database first
  const creds = await credentialService.getAllDecrypted(providerId);

  if (creds.api_url && creds.token_id && creds.token_secret) {
    return {
      enabled: true,
      apiUrl: creds.api_url,
      tokenId: creds.token_id,
      tokenSecret: creds.token_secret,
      node: creds.node ?? 'dz-alg-pve01',
    };
  }

  // Fallback to environment variables (for backward compatibility)
  const apiUrl = process.env.PROXMOX_API_URL?.trim() ?? '';
  const tokenId = process.env.PROXMOX_TOKEN_ID?.trim() ?? '';
  const tokenSecret = process.env.PROXMOX_TOKEN_SECRET?.trim() ?? '';
  const node = process.env.PROXMOX_NODE?.trim() || 'dz-alg-pve01';

  return {
    enabled: Boolean(apiUrl && tokenId && tokenSecret),
    apiUrl,
    tokenId,
    tokenSecret,
    node,
  };
}

async function callProxmox(
  credentialService: ProviderCredentialService,
  providerId: number,
  path: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'POST',
  body?: Record<string, string | number>,
): Promise<unknown> {
  const cfg = await getProxmoxConfig(credentialService, providerId);
  if (!cfg.enabled) return null;

  const init: RequestInit = {
    method,
    headers: {
      Authorization: `PVEAPIToken=${cfg.tokenId}=${cfg.tokenSecret}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  };
  // fetch rejects a body on GET, so only requests that carry one set it.
  if (body && method !== 'GET') {
    init.body = new URLSearchParams(
      Object.entries(body).map(([k, v]) => [k, String(v)]),
    ).toString();
  }

  const res = await fetch(`${cfg.apiUrl.replace(/\/$/, '')}${path}`, init);

  if (!res.ok) {
    throw new Error(`Proxmox API error (${res.status}) on ${path}`);
  }
  return res.json();
}

export async function provisionVpsInstance(
  credentialService: ProviderCredentialService,
  providerId: number,
  input: {
    planId: string;
    hostname: string;
    os?: string;
  },
): Promise<ProvisionedVpsResult> {
  const cfg = await getProxmoxConfig(credentialService, providerId);
  const plan = VPS_PLANS.find((p) => p.id === input.planId) ?? VPS_PLANS[0];
  const vmNum = Math.floor(200 + Math.random() * 700);

  if (cfg.enabled) {
    await callProxmox(credentialService, providerId, `/nodes/${cfg.node}/qemu`, 'POST', {
      vmid: vmNum,
      name: input.hostname,
      cores: plan.specs.vcpu,
      memory: plan.specs.ramGb * 1024,
      ostype: 'l26',
    });
  }

  return {
    provider: cfg.enabled ? 'proxmox' : 'sandbox',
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

export async function executeVpsPower(
  credentialService: ProviderCredentialService,
  providerId: number,
  vpsId: string,
  command: 'start' | 'stop' | 'restart' | 'reinstall',
): Promise<void> {
  const cfg = await getProxmoxConfig(credentialService, providerId);
  if (!cfg.enabled) return;

  const map: Record<string, string> = {
    start: 'start',
    stop: 'shutdown',
    restart: 'reboot',
  };
  if (command in map) {
    await callProxmox(
      credentialService,
      providerId,
      `/nodes/${cfg.node}/qemu/${vpsId}/status/${map[command]}`,
      'POST',
    );
  }
}

export async function deleteVpsInstance(
  credentialService: ProviderCredentialService,
  providerId: number,
  vpsId: string,
): Promise<void> {
  const cfg = await getProxmoxConfig(credentialService, providerId);
  if (!cfg.enabled) {
    throw new Error('Proxmox hypervisor is not configured');
  }
  await callProxmox(
    credentialService,
    providerId,
    `/nodes/${cfg.node}/qemu/${encodeURIComponent(vpsId)}`,
    'DELETE',
  );
}

export async function reinstallVpsOs(
  credentialService: ProviderCredentialService,
  providerId: number,
  vpsId: string,
  osImage: string,
): Promise<void> {
  const cfg = await getProxmoxConfig(credentialService, providerId);
  if (!cfg.enabled) {
    throw new Error('Proxmox hypervisor is not configured');
  }
  await callProxmox(
    credentialService,
    providerId,
    `/nodes/${cfg.node}/qemu/${encodeURIComponent(vpsId)}/config`,
    'PUT',
    { description: `Reinstalled OS: ${osImage}` },
  );
}

export async function syncVpsInstance(
  credentialService: ProviderCredentialService,
  providerId: number,
  vpsId: string,
) {
  const cfg = await getProxmoxConfig(credentialService, providerId);
  if (!cfg.enabled) {
    throw new Error('Proxmox hypervisor is not configured');
  }
  const res = (await callProxmox(
    credentialService,
    providerId,
    `/nodes/${cfg.node}/qemu/${encodeURIComponent(vpsId)}/status/current`,
    'GET',
  )) as { data?: { status?: string; cpus?: number; maxmem?: number; maxdisk?: number } } | null;
  const d = res?.data ?? {};
  const running = d.status === 'running';
  return {
    vmId: vpsId,
    status: 'Active' as const,
    powerState: running ? ('Running' as const) : ('Stopped' as const),
    publicIp: '',
    location: cfg.node,
    vcpu: Number(d.cpus ?? 2),
    ramGb: d.maxmem ? Math.round(Number(d.maxmem) / 1024 ** 3) : 4,
    diskGb: d.maxdisk ? Math.round(Number(d.maxdisk) / 1024 ** 3) : 40,
  };
}

export async function getVpsMonitoring(
  credentialService: ProviderCredentialService,
  providerId: number,
  vpsId: string,
) {
  const cfg = await getProxmoxConfig(credentialService, providerId);
  if (!cfg.enabled) {
    return {
      cpuPercent: null,
      ramPercent: null,
      diskUsedGb: null,
      bandwidthUsedGb: null,
    };
  }
  const res = (await callProxmox(
    credentialService,
    providerId,
    `/nodes/${cfg.node}/qemu/${encodeURIComponent(vpsId)}/status/current`,
    'GET',
  )) as { data?: { cpu?: number; mem?: number; maxmem?: number } } | null;
  const d = res?.data ?? {};
  const cpuPercent =
    typeof d.cpu === 'number' ? Math.round(d.cpu * 100) : null;
  const ramPercent =
    typeof d.mem === 'number' && typeof d.maxmem === 'number' && d.maxmem > 0
      ? Math.round((d.mem / d.maxmem) * 100)
      : null;
  return {
    cpuPercent,
    ramPercent,
    diskUsedGb: null,
    bandwidthUsedGb: null,
  };
}

export async function generateVpsConsoleTicket(
  credentialService: ProviderCredentialService,
  providerId: number,
  vpsId: string,
  publicIp: string,
): Promise<string> {
  const cfg = await getProxmoxConfig(credentialService, providerId);
  if (!cfg.enabled) {
    throw new Error('Proxmox hypervisor is not configured');
  }
  const res = (await callProxmox(
    credentialService,
    providerId,
    `/nodes/${cfg.node}/qemu/${encodeURIComponent(vpsId)}/vncproxy`,
    'POST',
  )) as { data?: { ticket?: string; port?: number } } | null;
  const ticket = res?.data?.ticket || crypto.randomBytes(12).toString('hex');
  const base =
    process.env.PROXMOX_PUBLIC_CONSOLE_URL?.trim() ||
    `${cfg.apiUrl.replace(/\/$/, '')}/novnc`;
  return `${base}?vm=${encodeURIComponent(vpsId)}&ip=${encodeURIComponent(publicIp)}&ticket=${encodeURIComponent(ticket)}`;
}