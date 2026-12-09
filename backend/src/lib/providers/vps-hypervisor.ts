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

function getProxmoxConfig() {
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
  path: string,
  method: 'GET' | 'POST' | 'PUT' = 'POST',
  body?: Record<string, string | number>,
): Promise<unknown> {
  const cfg = getProxmoxConfig();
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

export async function provisionVpsInstance(input: {
  planId: string;
  hostname: string;
  os?: string;
}): Promise<ProvisionedVpsResult> {
  const cfg = getProxmoxConfig();
  const plan = VPS_PLANS.find((p) => p.id === input.planId) ?? VPS_PLANS[0];
  const vmNum = Math.floor(200 + Math.random() * 700);

  if (cfg.enabled) {
    await callProxmox(`/nodes/${cfg.node}/qemu`, 'POST', {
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
  vpsId: string,
  command: 'start' | 'stop' | 'restart' | 'reinstall',
): Promise<void> {
  const cfg = getProxmoxConfig();
  if (!cfg.enabled) return;

  const map: Record<string, string> = {
    start: 'start',
    stop: 'shutdown',
    restart: 'reboot',
  };
  if (command in map) {
    await callProxmox(
      `/nodes/${cfg.node}/qemu/${vpsId}/status/${map[command]}`,
      'POST',
    );
  }
}

export async function generateVpsConsoleTicket(
  vpsId: string,
  publicIp: string,
): Promise<string> {
  const token = crypto.randomBytes(12).toString('hex');
  const base =
    process.env.PROXMOX_PUBLIC_CONSOLE_URL?.trim() ||
    'https://console.virtanis.net/novnc';
  return `${base}?vm=${encodeURIComponent(vpsId)}&ip=${encodeURIComponent(publicIp)}&ticket=${token}`;
}
