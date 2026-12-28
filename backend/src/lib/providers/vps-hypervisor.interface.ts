export interface VpsAdapterCapabilities {
  create: boolean;
  delete: boolean;
  power: boolean;
  reboot: boolean;
  osReinstall: boolean;
  console: boolean;
  sshKeys: boolean;
  ipSync: boolean;
  monitoring: boolean;
  backups: boolean;
}

export interface ProvisionedVpsResult {
  provider: 'proxmox' | 'hetzner' | 'sandbox';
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

export interface VpsSyncResult {
  vmId: string;
  status: 'Active' | 'Suspended' | 'Pending' | 'Expired';
  powerState: 'Running' | 'Stopped' | 'Rebooting';
  publicIp: string;
  location: string;
  vcpu: number;
  ramGb: number;
  diskGb: number;
}

export interface VpsMonitoringResult {
  cpuPercent: number | null;
  ramPercent: number | null;
  diskUsedGb: number | null;
  bandwidthUsedGb: number | null;
}

export interface IVpsHypervisor {
  readonly providerName: 'proxmox' | 'hetzner' | 'sandbox';
  readonly isConfigured: boolean;
  readonly capabilities: VpsAdapterCapabilities;

  provisionInstance(
    providerId: number,
    input: {
      planId: string;
      hostname: string;
      os?: string;
      location?: string;
      sshKeys?: string[];
    },
  ): Promise<ProvisionedVpsResult>;

  deleteInstance(providerId: number, vpsId: string): Promise<void>;

  executePower(
    providerId: number,
    vpsId: string,
    command: 'start' | 'stop' | 'restart' | 'reinstall',
  ): Promise<void>;

  reinstallOs(providerId: number, vpsId: string, osImage: string): Promise<void>;

  syncInstance(providerId: number, vpsId: string): Promise<VpsSyncResult>;

  getMonitoring(
    providerId: number,
    vpsId: string,
  ): Promise<VpsMonitoringResult>;

  generateConsoleUrl(
    providerId: number,
    vpsId: string,
    publicIp: string,
  ): Promise<string>;
}
