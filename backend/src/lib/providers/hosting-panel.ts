import crypto from 'node:crypto';
import { HOSTING_PLANS, type PlanId } from '../hosting-plans.js';
import { ProviderCredentialService } from './provider-credential.service.js';

export type PanelProviderKind =
  'hestiacp' | 'cyberpanel' | 'directadmin' | 'sandbox';

export interface PanelConfig {
  provider: PanelProviderKind;
  apiUrl: string;
  apiKey: string;
  serverName: string;
  ipAddress: string;
  panelBaseUrl: string;
}

export interface ProvisionedHostingResult {
  provider: PanelProviderKind;
  username: string;
  serverName: string;
  ipAddress: string;
  controlPanelUrl: string;
  nameservers: string[];
  packageName: string;
}

/**
 * Gets panel configuration from encrypted database credentials,
 * falling back to environment variables for backward compatibility.
 */
export async function getPanelConfig(
  credentialService: ProviderCredentialService,
  providerId: number,
): Promise<PanelConfig> {
  // Try to get credentials from database first
  const creds = await credentialService.getAllDecrypted(providerId);

  if (creds.api_url && creds.api_key) {
    return {
      provider: (creds.provider_type as 'hestiacp' | 'cyberpanel' | 'directadmin') ?? 'sandbox',
      apiUrl: creds.api_url,
      apiKey: creds.api_key,
      serverName: creds.server_host ?? 'dz-alg-web02.virtanis.net',
      ipAddress: creds.server_ip ?? '197.204.88.14',
      panelBaseUrl: creds.panel_public_url ?? 'https://panel.virtanis.net:8443',
    };
  }

  // Fallback to environment variables (for backward compatibility)
  const rawProvider = (process.env.PANEL_PROVIDER ?? '').toLowerCase();
  const apiUrl = process.env.PANEL_API_URL?.trim() ?? '';
  const apiKey = process.env.PANEL_API_KEY?.trim() ?? '';

  const provider: 'hestiacp' | 'cyberpanel' | 'directadmin' | 'sandbox' =
    apiUrl &&
    apiKey &&
    (rawProvider === 'hestiacp' ||
      rawProvider === 'cyberpanel' ||
      rawProvider === 'directadmin')
      ? rawProvider
      : 'sandbox';

  return {
    provider,
    apiUrl,
    apiKey,
    serverName: process.env.PANEL_SERVER_HOST?.trim() || 'dz-alg-web02.virtanis.net',
    ipAddress: process.env.PANEL_SERVER_IP?.trim() || '197.204.88.14',
    panelBaseUrl: process.env.PANEL_PUBLIC_URL?.trim() || 'https://panel.virtanis.net:8443',
  };
}

export function mapPlanToPanelPackage(planId: string): {
  packageName: string;
  diskGb: number;
  mailboxes: number;
  databases: number;
  subdomains: number;
  php: boolean;
  nodejs: boolean;
  redis: boolean;
} {
  const plan =
    HOSTING_PLANS.find((p) => p.id === (planId as PlanId)) ?? HOSTING_PLANS[0];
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

async function callHestiaApi(
  apiUrl: string,
  apiKey: string,
  cmd: string,
  args: Record<string, string>,
): Promise<void> {
  const form = new URLSearchParams({
    hash: apiKey,
    returncode: 'yes',
    cmd,
    ...args,
  });
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  if (!res.ok) {
    throw new Error(`HestiaCP API error (${res.status}) on ${cmd}`);
  }
}

async function callCyberPanelApi(
  apiUrl: string,
  apiKey: string,
  endpoint: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const res = await fetch(`${apiUrl.replace(/\/$/, '')}/${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`CyberPanel API error (${res.status}) on ${endpoint}`);
  }
}

export async function createHostingAccount(
  credentialService: ProviderCredentialService,
  providerId: number,
  input: {
    domain: string;
    email: string;
    planId: string;
  },
): Promise<ProvisionedHostingResult> {
  const cfg = await getPanelConfig(credentialService, providerId);
  const pkg = mapPlanToPanelPackage(input.planId);
  const cleanUser =
    input.domain
      .replace(/[^a-z0-9]/gi, '')
      .toLowerCase()
      .slice(0, 8) || `vrt${crypto.randomBytes(2).toString('hex')}`;
  const ephemeralSecret = crypto.randomBytes(18).toString('base64url');

  if (cfg.provider === 'hestiacp') {
    await callHestiaApi(cfg.apiUrl, cfg.apiKey, 'v-add-user', {
      arg1: cleanUser,
      arg2: ephemeralSecret,
      arg3: input.email,
      arg4: pkg.packageName,
    });
    await callHestiaApi(cfg.apiUrl, cfg.apiKey, 'v-add-domain', {
      arg1: cleanUser,
      arg2: input.domain,
    });
  } else if (cfg.provider === 'cyberpanel') {
    await callCyberPanelApi(cfg.apiUrl, cfg.apiKey, 'createWebsite', {
      domainName: input.domain,
      ownerEmail: input.email,
      packageName: pkg.packageName,
      websiteOwner: cleanUser,
      ownerPassword: ephemeralSecret,
      phpSelection: 'PHP 8.3',
    });
  }

  return {
    provider: cfg.provider,
    username: cleanUser,
    serverName: cfg.serverName,
    ipAddress: cfg.ipAddress,
    controlPanelUrl: cfg.panelBaseUrl,
    nameservers: ['ns1.virtanis.net', 'ns2.virtanis.net'],
    packageName: pkg.packageName,
  };
}

export async function suspendHostingAccount(
  credentialService: ProviderCredentialService,
  providerId: number,
  username: string,
): Promise<void> {
  const cfg = await getPanelConfig(credentialService, providerId);
  if (cfg.provider === 'hestiacp') {
    await callHestiaApi(cfg.apiUrl, cfg.apiKey, 'v-suspend-user', {
      arg1: username,
    });
  } else if (cfg.provider === 'cyberpanel') {
    await callCyberPanelApi(cfg.apiUrl, cfg.apiKey, 'submitWebsiteStatus', {
      websiteName: username,
      state: 'Suspend',
    });
  }
}

export async function unsuspendHostingAccount(
  credentialService: ProviderCredentialService,
  providerId: number,
  username: string,
): Promise<void> {
  const cfg = await getPanelConfig(credentialService, providerId);
  if (cfg.provider === 'hestiacp') {
    await callHestiaApi(cfg.apiUrl, cfg.apiKey, 'v-unsuspend-user', {
      arg1: username,
    });
  } else if (cfg.provider === 'cyberpanel') {
    await callCyberPanelApi(cfg.apiUrl, cfg.apiKey, 'submitWebsiteStatus', {
      websiteName: username,
      state: 'Activate',
    });
  }
}

export async function syncPanelMailbox(
  credentialService: ProviderCredentialService,
  providerId: number,
  input: {
    action: 'create' | 'delete';
    username: string;
    domain: string;
    localPart: string;
    quotaMb?: number;
  },
): Promise<void> {
  const cfg = await getPanelConfig(credentialService, providerId);
  if (cfg.provider === 'hestiacp') {
    if (input.action === 'create') {
      await callHestiaApi(cfg.apiUrl, cfg.apiKey, 'v-add-mail-account', {
        arg1: input.username,
        arg2: input.domain,
        arg3: input.localPart,
        arg4: crypto.randomBytes(16).toString('base64url'),
        arg5: String(input.quotaMb ?? 1024),
      });
    } else {
      await callHestiaApi(cfg.apiUrl, cfg.apiKey, 'v-delete-mail-account', {
        arg1: input.username,
        arg2: input.domain,
        arg3: input.localPart,
      });
    }
  }
}

export async function syncPanelDatabase(
  credentialService: ProviderCredentialService,
  providerId: number,
  input: {
    action: 'create' | 'delete';
    username: string;
    dbName: string;
    dbUser?: string;
  },
): Promise<void> {
  const cfg = await getPanelConfig(credentialService, providerId);
  if (cfg.provider === 'hestiacp') {
    if (input.action === 'create') {
      await callHestiaApi(cfg.apiUrl, cfg.apiKey, 'v-add-database', {
        arg1: input.username,
        arg2: input.dbName,
        arg3: input.dbUser ?? input.dbName,
        arg4: crypto.randomBytes(16).toString('base64url'),
      });
    } else {
      await callHestiaApi(cfg.apiUrl, cfg.apiKey, 'v-delete-database', {
        arg1: input.username,
        arg2: input.dbName,
      });
    }
  }
}

export async function issuePanelSsl(
  credentialService: ProviderCredentialService,
  providerId: number,
  username: string,
  domain: string,
): Promise<void> {
  const cfg = await getPanelConfig(credentialService, providerId);
  if (cfg.provider === 'hestiacp') {
    await callHestiaApi(cfg.apiUrl, cfg.apiKey, 'v-add-letsencrypt-domain', {
      arg1: username,
      arg2: domain,
    });
  }
}

export function generatePanelSsoUrl(
  credentialService: ProviderCredentialService,
  providerId: number,
  username: string,
  target: 'panel' | 'phpmyadmin' = 'panel',
): Promise<string> {
  // This doesn't need API credentials, just panel base URL
  return getPanelConfig(credentialService, providerId).then((cfg) => {
    const exp = Math.floor(Date.now() / 1000) + 120;
    const secret = process.env.AUTH_SECRET || 'virtanis-local-dev-secret-change-in-prod';
    const sig = crypto
      .createHmac('sha256', secret)
      .update(`${username}:${target}:${exp}`)
      .digest('hex')
      .slice(0, 24);
    const pathSuffix = target === 'phpmyadmin' ? '/phpmyadmin/' : '/';
    return `${cfg.panelBaseUrl}${pathSuffix}?sso_user=${encodeURIComponent(username)}&exp=${exp}&sig=${sig}`;
  });
}