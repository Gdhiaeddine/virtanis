import crypto from 'node:crypto';
import { HOSTING_PLANS, type PlanId } from '../hosting-plans.js';

export type PanelProviderKind = 'hestiacp' | 'cyberpanel' | 'directadmin' | 'sandbox' | 'plus_datacenter';

export interface ProvisionedHostingResult {
  provider: PanelProviderKind;
  username: string;
  serverName: string;
  ipAddress: string;
  controlPanelUrl: string;
  nameservers: string[];
  packageName: string;
}

export interface IHostingPanel {
  readonly providerName: PanelProviderKind;
  readonly isConfigured: boolean;

  createAccount(providerId: number, input: {
    domain: string;
    email: string;
    planId: string;
  }): Promise<ProvisionedHostingResult>;

  suspendAccount(providerId: number, username: string): Promise<void>;

  unsuspendAccount(providerId: number, username: string): Promise<void>;

  syncMailbox(providerId: number, input: {
    action: 'create' | 'delete';
    username: string;
    domain: string;
    localPart: string;
    quotaMb?: number;
  }): Promise<void>;

  syncDatabase(providerId: number, input: {
    action: 'create' | 'delete';
    username: string;
    dbName: string;
    dbUser?: string;
  }): Promise<void>;

  issueSsl(providerId: number, username: string, domain: string): Promise<void>;

  generateSsoUrl(providerId: number, username: string, target: 'panel' | 'phpmyadmin'): Promise<string>;
}

function mapPlanToPanelPackage(planId: string) {
  const plan = HOSTING_PLANS.find((p) => p.id === (planId as PlanId)) ?? HOSTING_PLANS[0];
  return {
    packageName: `virtanis_${plan.id.replace(/-/g, '_')}`,
    diskGb: plan.specs.diskGb,
    mailboxes: plan.specs.mailboxes,
    databases: plan.specs.databases,
    subdomains: plan.specs.subdomains,
    php: plan.specs.php,
    nodejs: plan.specs.nodejs,
    redis: plan.specs.redis,
  };
}

/** Sandbox implementation for local development */
export class SandboxHostingPanel implements IHostingPanel {
  readonly providerName: PanelProviderKind = 'sandbox';
  readonly isConfigured = false;

  async createAccount(providerId: number, input: { domain: string; email: string; planId: string }): Promise<ProvisionedHostingResult> {
    const pkg = mapPlanToPanelPackage(input.planId);
    const username = input.domain.replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 8) || `vrt${crypto.randomBytes(2).toString('hex')}`;
    return {
      provider: 'sandbox',
      username,
      serverName: 'dz-alg-web02.virtanis.net',
      ipAddress: '197.204.88.14',
      controlPanelUrl: 'https://panel.virtanis.net:8443',
      nameservers: ['ns1.virtanis.net', 'ns2.virtanis.net'],
      packageName: pkg.packageName,
    };
  }

  async suspendAccount(providerId: number, username: string): Promise<void> {
  }

  async unsuspendAccount(providerId: number, username: string): Promise<void> {
  }

  async syncMailbox(providerId: number, input: { action: 'create' | 'delete'; username: string; domain: string; localPart: string; quotaMb?: number }): Promise<void> {
  }

  async syncDatabase(providerId: number, input: { action: 'create' | 'delete'; username: string; dbName: string; dbUser?: string }): Promise<void> {
  }

  async issueSsl(providerId: number, username: string, domain: string): Promise<void> {
  }

  async generateSsoUrl(providerId: number, username: string, target: 'panel' | 'phpmyadmin'): Promise<string> {
    const pathSuffix = target === 'phpmyadmin' ? '/phpmyadmin/' : '/';
    return `https://panel.virtanis.net:8443${pathSuffix}?sso_user=${encodeURIComponent(username)}&sandbox=true`;
  }
}

/** HestiaCP implementation */
export class HestiaCpPanel implements IHostingPanel {
  readonly providerName: PanelProviderKind = 'hestiacp';
  readonly isConfigured: boolean;

  private readonly apiUrl: string;
  private readonly apiKey: string;
  private readonly serverName: string;
  private readonly ipAddress: string;
  private readonly panelBaseUrl: string;

  constructor(config: { apiUrl: string; apiKey: string; serverName: string; ipAddress: string; panelBaseUrl: string }) {
    this.apiUrl = config.apiUrl;
    this.apiKey = config.apiKey;
    this.serverName = config.serverName;
    this.ipAddress = config.ipAddress;
    this.panelBaseUrl = config.panelBaseUrl;
    this.isConfigured = Boolean(config.apiUrl && config.apiKey);
  }

  private async callApi(cmd: string, args: Record<string, string>): Promise<void> {
    if (!this.isConfigured) throw new Error('HestiaCP not configured');

    const form = new URLSearchParams({
      hash: this.apiKey,
      returncode: 'yes',
      cmd,
      ...args,
    });

    const res = await fetch(this.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });

    if (!res.ok) {
      throw new Error(`HestiaCP API error (${res.status}) on ${cmd}`);
    }
  }

  async createAccount(providerId: number, input: { domain: string; email: string; planId: string }): Promise<ProvisionedHostingResult> {
    const pkg = mapPlanToPanelPackage(input.planId);
    const cleanUser = input.domain.replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 8) || `vrt${crypto.randomBytes(2).toString('hex')}`;
    const ephemeralSecret = crypto.randomBytes(18).toString('base64url');

    await this.callApi('v-add-user', {
      arg1: cleanUser,
      arg2: ephemeralSecret,
      arg3: input.email,
      arg4: pkg.packageName,
    });

    await this.callApi('v-add-domain', {
      arg1: cleanUser,
      arg2: input.domain,
    });

    return {
      provider: 'hestiacp',
      username: cleanUser,
      serverName: this.serverName,
      ipAddress: this.ipAddress,
      controlPanelUrl: this.panelBaseUrl,
      nameservers: ['ns1.virtanis.net', 'ns2.virtanis.net'],
      packageName: pkg.packageName,
    };
  }

  async suspendAccount(providerId: number, username: string): Promise<void> {
    await this.callApi('v-suspend-user', { arg1: username });
  }

  async unsuspendAccount(providerId: number, username: string): Promise<void> {
    await this.callApi('v-unsuspend-user', { arg1: username });
  }

  async syncMailbox(providerId: number, input: { action: 'create' | 'delete'; username: string; domain: string; localPart: string; quotaMb?: number }): Promise<void> {
    if (input.action === 'create') {
      await this.callApi('v-add-mail-account', {
        arg1: input.username,
        arg2: input.domain,
        arg3: input.localPart,
        arg4: crypto.randomBytes(16).toString('base64url'),
        arg5: String(input.quotaMb ?? 1024),
      });
    } else {
      await this.callApi('v-delete-mail-account', {
        arg1: input.username,
        arg2: input.domain,
        arg3: input.localPart,
      });
    }
  }

  async syncDatabase(providerId: number, input: { action: 'create' | 'delete'; username: string; dbName: string; dbUser?: string }): Promise<void> {
    if (input.action === 'create') {
      await this.callApi('v-add-database', {
        arg1: input.username,
        arg2: input.dbName,
        arg3: input.dbUser ?? input.dbName,
        arg4: crypto.randomBytes(16).toString('base64url'),
      });
    } else {
      await this.callApi('v-delete-database', {
        arg1: input.username,
        arg2: input.dbName,
      });
    }
  }

  async issueSsl(providerId: number, username: string, domain: string): Promise<void> {
    await this.callApi('v-add-letsencrypt-domain', {
      arg1: username,
      arg2: domain,
    });
  }

  async generateSsoUrl(providerId: number, username: string, target: 'panel' | 'phpmyadmin'): Promise<string> {
    const exp = Math.floor(Date.now() / 1000) + 120;
    const secret = process.env.AUTH_SECRET || 'virtanis-local-dev-secret-change-in-prod';
    const sig = crypto.createHmac('sha256', secret).update(`${username}:${target}:${exp}`).digest('hex').slice(0, 24);
    const pathSuffix = target === 'phpmyadmin' ? '/phpmyadmin/' : '/';
    return `${this.panelBaseUrl}${pathSuffix}?sso_user=${encodeURIComponent(username)}&exp=${exp}&sig=${sig}`;
  }
}

/** CyberPanel implementation */
export class CyberPanel implements IHostingPanel {
  readonly providerName: PanelProviderKind = 'cyberpanel';
  readonly isConfigured: boolean;

  private readonly apiUrl: string;
  private readonly apiKey: string;
  private readonly serverName: string;
  private readonly ipAddress: string;
  private readonly panelBaseUrl: string;

  constructor(config: { apiUrl: string; apiKey: string; serverName: string; ipAddress: string; panelBaseUrl: string }) {
    this.apiUrl = config.apiUrl;
    this.apiKey = config.apiKey;
    this.serverName = config.serverName;
    this.ipAddress = config.ipAddress;
    this.panelBaseUrl = config.panelBaseUrl;
    this.isConfigured = Boolean(config.apiUrl && config.apiKey);
  }

  private async callApi(endpoint: string, payload: Record<string, unknown>): Promise<void> {
    if (!this.isConfigured) throw new Error('CyberPanel not configured');

    const res = await fetch(`${this.apiUrl.replace(/\/$/, '')}/${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(`CyberPanel API error (${res.status}) on ${endpoint}`);
    }
  }

  async createAccount(providerId: number, input: { domain: string; email: string; planId: string }): Promise<ProvisionedHostingResult> {
    const pkg = mapPlanToPanelPackage(input.planId);
    const cleanUser = input.domain.replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 8) || `vrt${crypto.randomBytes(2).toString('hex')}`;
    const ephemeralSecret = crypto.randomBytes(18).toString('base64url');

    await this.callApi('createWebsite', {
      domainName: input.domain,
      ownerEmail: input.email,
      packageName: pkg.packageName,
      websiteOwner: cleanUser,
      ownerPassword: ephemeralSecret,
      phpSelection: 'PHP 8.3',
    });

    return {
      provider: 'cyberpanel',
      username: cleanUser,
      serverName: this.serverName,
      ipAddress: this.ipAddress,
      controlPanelUrl: this.panelBaseUrl,
      nameservers: ['ns1.virtanis.net', 'ns2.virtanis.net'],
      packageName: pkg.packageName,
    };
  }

  async suspendAccount(providerId: number, username: string): Promise<void> {
    await this.callApi('submitWebsiteStatus', {
      websiteName: username,
      state: 'Suspend',
    });
  }

  async unsuspendAccount(providerId: number, username: string): Promise<void> {
    await this.callApi('submitWebsiteStatus', {
      websiteName: username,
      state: 'Activate',
    });
  }

  async syncMailbox(providerId: number, input: { action: 'create' | 'delete'; username: string; domain: string; localPart: string; quotaMb?: number }): Promise<void> {
    throw new Error('CyberPanel mailbox sync not yet implemented');
  }

  async syncDatabase(providerId: number, input: { action: 'create' | 'delete'; username: string; dbName: string; dbUser?: string }): Promise<void> {
    throw new Error('CyberPanel database sync not yet implemented');
  }

  async issueSsl(providerId: number, username: string, domain: string): Promise<void> {
    throw new Error('CyberPanel SSL not yet implemented');
  }

  async generateSsoUrl(providerId: number, username: string, target: 'panel' | 'phpmyadmin'): Promise<string> {
    const pathSuffix = target === 'phpmyadmin' ? '/phpmyadmin/' : '/';
    return `${this.panelBaseUrl}${pathSuffix}?sso_user=${encodeURIComponent(username)}`;
  }
}