import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ProviderCredentialService } from './provider-credential.service.js';
import { PlusDatacenterAdapter } from './plus-datacenter.adapter.js';
import { WhmHttpClient, normalizeWhmBaseUrl } from './whm-client.js';
import { providerError } from './provider-errors.js';
import {
  normalizeProviderCapabilities,
  type DatabaseInfo,
  type FtpAccountInfo,
  type HostingDomainInfo,
  type JetBackupRecord,
  type MailboxDiskInfo,
  type NormalizedDnsRecordInput,
  type ProviderCapabilities,
  type RestoreStatusInfo,
  type SslCertificateInfo,
  type SsoTarget,
  type UsageSnapshot,
  type WhmAccount,
  type WhmZoneRecord,
} from './plus-provider.types.js';

const PLUS_KINDS = new Set(['plus_datacenter', 'plus-datacenter', 'plusdatacenter', 'whm']);

function maskSecret(value: string): string {
  return value ? 'whm_••••••••••••' : 'whm_••••••••••••';
}

function isPlusKind(kind: string | null | undefined): boolean {
  return Boolean(kind && PLUS_KINDS.has(kind.toLowerCase()));
}

export interface ProviderConfigurationInput {
  providerId: number;
  name?: string;
  hostname?: string;
  endpoint?: string;
  location?: string;
  website?: string;
  apiUsername?: string;
  apiToken?: string;
  defaultServer?: string | null;
  defaultPackage?: string | null;
  maintenanceMode?: boolean;
  acceptingOrders?: boolean;
  maxAccounts?: number | null;
  maxStorageGb?: number | null;
  nameservers?: string[] | null;
  connectionStatus?: string;
  apiStatus?: string;
  capabilities?: Record<string, unknown>;
  providerKind?: string;
}

@Injectable()
export class ProviderRuntimeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly credentialService: ProviderCredentialService,
  ) {}

  async getProviderRow(providerId: number): Promise<any> {
    const row = await this.prisma.orm.HostingProvider.where({ id: providerId }).first();
    if (!row) throw providerError('NOT_FOUND', 'Provider not found.');
    return row;
  }

  async isPlusProvider(providerId: number): Promise<boolean> {
    const row = await this.prisma.orm.HostingProvider.where({ id: providerId }).first();
    return Boolean(row && isPlusKind(row.providerKind));
  }

  async getCapabilities(providerId: number): Promise<ProviderCapabilities> {
    const row = await this.getProviderRow(providerId);
    return normalizeProviderCapabilities(row.capabilities);
  }

  private async requireCapability(
    providerId: number,
    capability: keyof ProviderCapabilities,
  ): Promise<void> {
    const caps = await this.getCapabilities(providerId);
    if (!caps[capability]) {
      throw providerError(
        'UNSUPPORTED',
        `Provider capability "${capability}" is disabled or not verified.`,
      );
    }
  }

  async getAdapter(providerId: number): Promise<PlusDatacenterAdapter> {
    const row = await this.getProviderRow(providerId);
    if (!isPlusKind(row.providerKind)) {
      throw providerError('UNSUPPORTED', 'Provider is not configured for the Plus Datacenter adapter.');
    }
    const creds = await this.credentialService.getAllDecrypted(providerId);
    const apiUrl = (creds.whm_api_url ?? creds.api_url ?? row.endpoint ?? '').trim();
    const endpoint = apiUrl || row.endpoint;
    const username = (
      creds.whm_api_username ??
      creds.api_username ??
      creds.username ??
      process.env.WHM_API_USERNAME ??
      ''
    ).trim();
    // Token lookup prefers DB (encrypted at rest) and only then env fallback.
    const token = (
      creds.whm_api_token ??
      creds.api_token ??
      process.env.WHM_API_TOKEN ??
      ''
    ).trim();
    if (!username || !token) {
      throw providerError('AUTH_FAILED', 'Provider credentials are not configured.');
    }
    const client = new WhmHttpClient({
      baseUrl: endpoint,
      username,
      token,
      allowedHosts: this.buildAllowedHosts(row.endpoint, creds.whm_allowed_hosts),
    });
    const panelBaseUrl =
      creds.panel_public_url ??
      creds.whm_panel_url ??
      `${new URL(client.baseUrl).protocol}//${new URL(client.baseUrl).hostname}:2083`;
    return new PlusDatacenterAdapter(client, {
      providerId,
      panelBaseUrl,
    });
  }

  private buildAllowedHosts(rowEndpoint: string, extra?: string): string[] | undefined {
    const hosts = new Set<string>();
    try {
      hosts.add(new URL(rowEndpoint).hostname.toLowerCase());
    } catch {
      // row endpoint validation happens in the client
    }
    if (extra) {
      for (const entry of extra.split(',')) {
        const trimmed = entry.trim().toLowerCase();
        if (trimmed) hosts.add(trimmed);
      }
    }
    return hosts.size ? [...hosts] : undefined;
  }

  async saveConfiguration(input: ProviderConfigurationInput) {
    const row = await this.getProviderRow(input.providerId);
    const endpointInput = input.hostname ?? input.endpoint;
    const providerKind = input.providerKind ?? row.providerKind ?? 'plus_datacenter';
    let endpoint = row.endpoint;
    if (endpointInput && endpointInput.trim()) {
      const raw = endpointInput.trim();
      const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
      let parsed: URL;
      try {
        parsed = new URL(withScheme);
      } catch {
        throw providerError('VALIDATION', 'Provider endpoint is not a valid URL.');
      }
      if (parsed.protocol !== 'https:') {
        throw providerError('VALIDATION', 'Provider endpoints must use HTTPS.');
      }
      if (parsed.username || parsed.password) {
        throw providerError('VALIDATION', 'Provider endpoint must not contain embedded credentials.');
      }
      endpoint = isPlusKind(providerKind) ? normalizeWhmBaseUrl(raw) : parsed.origin;
    } else if (endpoint && isPlusKind(providerKind)) {
      endpoint = normalizeWhmBaseUrl(endpoint);
    }

    const authMethod = input.apiToken ? 'WHM API Token' : row.authMethod || 'WHM API Token';
    const maskedSecret = input.apiToken ? maskSecret(input.apiToken) : row.maskedSecret;

    let capabilities = normalizeProviderCapabilities(row.capabilities);
    if (input.capabilities !== undefined) {
      capabilities = normalizeProviderCapabilities({
        ...(row.capabilities && typeof row.capabilities === 'object'
          ? (row.capabilities as Record<string, unknown>)
          : {}),
        ...input.capabilities,
      });
    }

    const updated = await this.prisma.orm.HostingProvider.where({ id: row.id }).update({
      name: input.name?.trim() || row.name,
      type: row.type || 'Web Hosting Panel',
      location: input.location?.trim() || row.location,
      website: input.website ?? row.website,
      endpoint,
      authMethod,
      maskedSecret,
      providerKind,
      defaultServer:
        input.defaultServer !== undefined ? input.defaultServer : row.defaultServer,
      defaultPackage:
        input.defaultPackage !== undefined ? input.defaultPackage : row.defaultPackage,
      maintenanceMode:
        input.maintenanceMode !== undefined ? input.maintenanceMode : row.maintenanceMode,
      acceptingOrders:
        input.acceptingOrders !== undefined ? input.acceptingOrders : row.acceptingOrders,
      maxAccounts:
        input.maxAccounts !== undefined ? input.maxAccounts : row.maxAccounts,
      maxStorageGb:
        input.maxStorageGb !== undefined ? input.maxStorageGb : row.maxStorageGb,
      nameservers:
        input.nameservers !== undefined
          ? (input.nameservers as any)
          : row.nameservers,
      connectionStatus: input.connectionStatus ?? row.connectionStatus,
      apiStatus: input.apiStatus,
      capabilities: capabilities as any,
      updatedAt: new Date(),
    });

    if (input.apiToken !== undefined && input.apiToken.trim()) {
      await this.credentialService.upsert({
        providerId: row.id,
        name: 'whm_api_token',
        value: input.apiToken.trim(),
        description: 'WHM API 1 token (encrypted at rest)',
      });
    }
    if (input.apiUsername !== undefined && input.apiUsername.trim()) {
      await this.credentialService.upsert({
        providerId: row.id,
        name: 'whm_api_username',
        value: input.apiUsername.trim(),
        description: 'WHM reseller API username',
      });
    }
    await this.credentialService.upsert({
      providerId: row.id,
      name: 'whm_api_url',
      value: endpoint,
      description: 'WHM API base URL',
    });

    if (!updated) {
      throw providerError('NOT_FOUND', 'Provider not found.');
    }
    return {
      id: String(updated.externalId ?? updated.id),
      providerId: updated.id,
      name: updated.name,
      endpoint: updated.endpoint,
      providerKind: updated.providerKind,
      defaultServer: updated.defaultServer,
      defaultPackage: updated.defaultPackage,
      maintenanceMode: updated.maintenanceMode,
      maskedSecret: updated.maskedSecret,
      connectionStatus: updated.connectionStatus,
      apiStatus: updated.apiStatus,
      capabilities,
    };
  }

  async testConnection(providerId: number) {
    const adapter = await this.getAdapter(providerId);
    try {
      const result = await adapter.verifyConnection();
      const now = new Date().toISOString();
      await this.prisma.orm.HostingProvider.where({ id: providerId }).update({
        connectionStatus: 'Online',
        apiStatus: 'Healthy',
        lastSync: now,
        updatedAt: new Date(),
      });
      return { ...result, testedAt: now };
    } catch (error) {
      await this.prisma.orm.HostingProvider.where({ id: providerId }).update({
        connectionStatus: 'Offline',
        apiStatus: 'Degraded',
        updatedAt: new Date(),
      });
      throw error;
    }
  }

  async testJetBackup(providerId: number, accountRef: string) {
    const row = await this.getProviderRow(providerId);
    if (!isPlusKind(row.providerKind)) {
      throw providerError('UNSUPPORTED', 'Provider is not configured for the Plus Datacenter adapter.');
    }
    const adapter = await this.getAdapter(providerId);
    const backups = await adapter.listBackups(accountRef);
    const existingCaps = normalizeProviderCapabilities(row.capabilities);
    const rawCaps =
      row.capabilities && typeof row.capabilities === 'object'
        ? (row.capabilities as Record<string, unknown>)
        : {};
    const capabilities = normalizeProviderCapabilities({
      ...rawCaps,
      jetbackup: true,
      jetbackupResellerVerified: true,
      backupRestore: existingCaps.backupRestore,
      backupDownload: existingCaps.backupDownload,
    });
    await this.prisma.orm.HostingProvider.where({ id: providerId }).update({
      capabilities: capabilities as any,
      updatedAt: new Date(),
    });
    return {
      verified: true,
      accountRef,
      backupCount: backups.length,
      capabilities,
    };
  }

  async listAccounts(providerId: number): Promise<{ accounts: WhmAccount[]; hostname: string | null }> {
    await this.requireCapability(providerId, 'whm');
    return (await this.getAdapter(providerId)).listAccounts();
  }

  async accountSummary(providerId: number, username: string): Promise<WhmAccount> {
    await this.requireCapability(providerId, 'whm');
    return (await this.getAdapter(providerId)).accountSummary(username);
  }

  async createAccount(
    providerId: number,
    input: { username: string; domain: string; email: string; password?: string; plan: string },
  ) {
    await this.requireCapability(providerId, 'whm');
    return (await this.getAdapter(providerId)).createAccount(input);
  }

  async suspendAccount(providerId: number, username: string, reason: string): Promise<void> {
    await this.requireCapability(providerId, 'whm');
    await (await this.getAdapter(providerId)).suspendAccount(username, reason);
  }

  async unsuspendAccount(providerId: number, username: string): Promise<void> {
    await this.requireCapability(providerId, 'whm');
    await (await this.getAdapter(providerId)).unsuspendAccount(username);
  }

  async removeAccount(providerId: number, username: string): Promise<void> {
    await this.requireCapability(providerId, 'whm');
    await (await this.getAdapter(providerId)).removeAccount(username);
  }

  async changePackage(providerId: number, username: string, packageName: string): Promise<void> {
    await this.requireCapability(providerId, 'whm');
    await (await this.getAdapter(providerId)).changePackage(username, packageName);
  }

  async changePassword(providerId: number, username: string, password: string): Promise<void> {
    await this.requireCapability(providerId, 'whm');
    await (await this.getAdapter(providerId)).changePassword(username, password);
  }

  async listPackages(providerId: number) {
    await this.requireCapability(providerId, 'whm');
    return (await this.getAdapter(providerId)).listPackages();
  }

  async createPackage(
    providerId: number,
    input: { name: string; diskMb?: number; bandwidthMb?: number; maxEmail?: number; maxDatabases?: number; maxFtp?: number },
  ): Promise<void> {
    await this.requireCapability(providerId, 'whm');
    await (await this.getAdapter(providerId)).createPackage(input);
  }

  async updatePackage(
    providerId: number,
    input: { name: string; diskMb?: number; bandwidthMb?: number; maxEmail?: number; maxDatabases?: number; maxFtp?: number },
  ): Promise<void> {
    await this.requireCapability(providerId, 'whm');
    await (await this.getAdapter(providerId)).updatePackage(input);
  }

  async dumpZone(providerId: number, zone: string): Promise<WhmZoneRecord[]> {
    await this.requireCapability(providerId, 'dns');
    return (await this.getAdapter(providerId)).dumpZone(zone);
  }

  async addZoneRecord(
    providerId: number,
    zone: string,
    record: NormalizedDnsRecordInput,
  ): Promise<{ line: number | null }> {
    await this.requireCapability(providerId, 'dns');
    return (await this.getAdapter(providerId)).addZoneRecord(zone, record);
  }

  async editZoneRecord(
    providerId: number,
    zone: string,
    line: number,
    record: NormalizedDnsRecordInput,
  ): Promise<void> {
    await this.requireCapability(providerId, 'dns');
    await (await this.getAdapter(providerId)).editZoneRecord(zone, line, record);
  }

  async removeZoneRecord(providerId: number, zone: string, line: number): Promise<void> {
    await this.requireCapability(providerId, 'dns');
    await (await this.getAdapter(providerId)).removeZoneRecord(zone, line);
  }

  async listDomains(providerId: number, username: string) {
    await this.requireCapability(providerId, 'uapi');
    return (await this.getAdapter(providerId)).listDomains(username);
  }

  async getDomains(providerId: number, username: string): Promise<HostingDomainInfo[]> {
    await this.requireCapability(providerId, 'uapi');
    return (await this.getAdapter(providerId)).getDomains(username);
  }

  async addAddonDomain(
    providerId: number,
    input: { username: string; domain: string; documentRoot?: string },
  ): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).addAddonDomain(
      input.username,
      input.domain,
      input.documentRoot,
    );
  }

  async removeAddonDomain(
    providerId: number,
    input: { username: string; domain: string },
  ): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).removeAddonDomain(
      input.username,
      input.domain,
    );
  }

  async listAddonDomains(providerId: number, username: string) {
    await this.requireCapability(providerId, 'uapi');
    return (await this.getAdapter(providerId)).listAddonDomains(username);
  }

  async addSubdomain(
    providerId: number,
    input: { username: string; domain: string; documentRoot?: string },
  ): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).addSubdomain(
      input.username,
      input.domain,
      input.documentRoot,
    );
  }

  async removeSubdomain(
    providerId: number,
    input: { username: string; domain: string },
  ): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).removeSubdomain(
      input.username,
      input.domain,
    );
  }

  async listSubdomains(providerId: number, username: string) {
    await this.requireCapability(providerId, 'uapi');
    return (await this.getAdapter(providerId)).listSubdomains(username);
  }

  async changeSubdomainDocumentRoot(
    providerId: number,
    input: { username: string; domain: string; documentRoot: string },
  ): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).changeSubdomainDocumentRoot(
      input.username,
      input.domain,
      input.documentRoot,
    );
  }

  async listMailboxes(providerId: number, username: string) {
    await this.requireCapability(providerId, 'uapi');
    return (await this.getAdapter(providerId)).listMailboxes(username);
  }

  async createMailbox(
    providerId: number,
    input: { username: string; domain: string; localPart: string; password: string; quotaMb: number },
  ): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).createMailbox(
      input.username,
      input.domain,
      input.localPart,
      input.password,
      input.quotaMb,
    );
  }

  async deleteMailbox(providerId: number, username: string, email: string): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).deleteMailbox(username, email);
  }

  async setMailboxPassword(providerId: number, username: string, email: string, password: string): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).setMailboxPassword(username, email, password);
  }

  async editMailboxQuota(
    providerId: number,
    input: { username: string; email: string; quotaMb: number },
  ): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).editMailboxQuota(
      input.username,
      input.email,
      input.quotaMb,
    );
  }

  async listMailboxesWithDisk(providerId: number, username: string): Promise<MailboxDiskInfo[]> {
    await this.requireCapability(providerId, 'uapi');
    return (await this.getAdapter(providerId)).listMailboxesWithDisk(username);
  }

  async listForwarders(providerId: number, username: string) {
    await this.requireCapability(providerId, 'uapi');
    return (await this.getAdapter(providerId)).listForwarders(username);
  }

  async addForwarder(
    providerId: number,
    input: { username: string; domain: string; email: string; forwardTo: string },
  ): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).addForwarder(
      input.username,
      input.domain,
      input.email,
      input.forwardTo,
    );
  }

  async deleteForwarder(providerId: number, username: string, email: string): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).deleteForwarder(username, email);
  }

  async listDatabases(providerId: number, username: string) {
    await this.requireCapability(providerId, 'uapi');
    return (await this.getAdapter(providerId)).listDatabases(username);
  }

  async createDatabase(
    providerId: number,
    input: { username: string; dbName: string; dbUser: string; password: string },
  ): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).createDatabase(
      input.username,
      input.dbName,
      input.dbUser,
      input.password,
    );
  }

  async deleteDatabase(providerId: number, username: string, dbName: string, dbUser?: string): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).deleteDatabase(username, dbName, dbUser);
  }

  async setDatabaseUserPrivileges(
    providerId: number,
    input: { username: string; dbUser: string; dbName: string; privileges: string },
  ): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).setDatabaseUserPrivileges(
      input.username,
      input.dbUser,
      input.dbName,
      input.privileges,
    );
  }

  async getDatabaseInfo(
    providerId: number,
    input: { username: string; dbName: string },
  ): Promise<DatabaseInfo> {
    await this.requireCapability(providerId, 'uapi');
    return (await this.getAdapter(providerId)).getDatabaseInfo(
      input.username,
      input.dbName,
    );
  }

  async createDatabaseUser(
    providerId: number,
    input: { username: string; dbUser: string; password: string },
  ): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).createDatabaseUser(
      input.username,
      input.dbUser,
      input.password,
    );
  }

  async deleteDatabaseUser(
    providerId: number,
    input: { username: string; dbUser: string },
  ): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).deleteDatabaseUser(
      input.username,
      input.dbUser,
    );
  }

  async listFtpAccounts(providerId: number, username: string) {
    await this.requireCapability(providerId, 'uapi');
    return (await this.getAdapter(providerId)).listFtpAccounts(username);
  }

  async addFtpAccount(
    providerId: number,
    input: { username: string; ftpUser: string; password: string; homedir: string; quotaMb: number },
  ): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).addFtpAccount(
      input.username,
      input.ftpUser,
      input.password,
      input.homedir,
      input.quotaMb,
    );
  }

  async deleteFtpAccount(providerId: number, username: string, ftpUser: string): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).deleteFtpAccount(username, ftpUser);
  }

  async setFtpPassword(providerId: number, username: string, ftpUser: string, password: string): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).setFtpPassword(username, ftpUser, password);
  }

  async setFtpHomedir(
    providerId: number,
    input: { username: string; ftpUser: string; homedir: string },
  ): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).setFtpHomedir(
      input.username,
      input.ftpUser,
      input.homedir,
    );
  }

  async setFtpQuota(
    providerId: number,
    input: { username: string; ftpUser: string; quotaMb: number },
  ): Promise<void> {
    await this.requireCapability(providerId, 'uapi');
    await (await this.getAdapter(providerId)).setFtpQuota(
      input.username,
      input.ftpUser,
      input.quotaMb,
    );
  }

  async getUsage(providerId: number, username: string, domain: string): Promise<UsageSnapshot> {
    await this.requireCapability(providerId, 'usage');
    return (await this.getAdapter(providerId)).getUsage(username, domain);
  }

  async getSslInfo(providerId: number, username: string, domain: string): Promise<SslCertificateInfo> {
    await this.requireCapability(providerId, 'ssl');
    return (await this.getAdapter(providerId)).getSslInfo(username, domain);
  }

  async enableAutoSsl(providerId: number, username: string): Promise<void> {
    await this.requireCapability(providerId, 'ssl');
    await (await this.getAdapter(providerId)).enableAutoSsl(username);
  }

  async getAutoSslEnabled(
    providerId: number,
    input: { username: string; domain: string },
  ): Promise<boolean | null> {
    await this.requireCapability(providerId, 'ssl');
    return (await this.getAdapter(providerId)).getAutoSslEnabled(
      input.username,
      input.domain,
    );
  }

  async installSsl(
    providerId: number,
    input: { username: string; domain: string; cert: string; key: string; cabundle?: string },
  ): Promise<void> {
    await this.requireCapability(providerId, 'ssl');
    await (await this.getAdapter(providerId)).installSsl(
      input.username,
      input.domain,
      input.cert,
      input.key,
      input.cabundle,
    );
  }

  async createSessionUrl(
    providerId: number,
    username: string,
    target: SsoTarget,
    app?: string,
  ): Promise<string> {
    await this.requireCapability(providerId, 'sso');
    return (await this.getAdapter(providerId)).createSessionUrl(username, target, app);
  }

  async listBackups(providerId: number, accountRef: string): Promise<JetBackupRecord[]> {
    await this.requireCapability(providerId, 'jetbackup');
    await this.requireCapability(providerId, 'jetbackupResellerVerified');
    const adapter = await this.getAdapter(providerId);
    return adapter.listBackups(accountRef);
  }

  async restoreBackup(
    providerId: number,
    input: {
      accountRef: string;
      backupRef: string;
      scope: 'full' | 'files' | 'database';
      databaseName?: string;
    },
  ): Promise<Record<string, unknown>> {
    await this.requireCapability(providerId, 'jetbackup');
    await this.requireCapability(providerId, 'jetbackupResellerVerified');
    await this.requireCapability(providerId, 'backupRestore');
    const adapter = await this.getAdapter(providerId);
    // Cross-account protection: the backup must exist on the owned account.
    const backups = await adapter.listBackups(input.accountRef);
    const match = backups.find((backup) => backup.id === input.backupRef);
    if (!match) {
      throw providerError(
        'PERMISSION_DENIED',
        'Backup does not belong to the specified hosting account.',
      );
    }
    if (match.accountRef !== input.accountRef) {
      throw providerError(
        'PERMISSION_DENIED',
        'Backup does not belong to the specified hosting account.',
      );
    }
    return adapter.restoreBackup(
      input.accountRef,
      input.backupRef,
      input.scope,
      input.databaseName,
    );
  }

  async downloadBackup(
    providerId: number,
    input: { accountRef: string; backupRef: string },
  ): Promise<{ url: string }> {
    await this.requireCapability(providerId, 'jetbackup');
    await this.requireCapability(providerId, 'jetbackupResellerVerified');
    await this.requireCapability(providerId, 'backupDownload');
    const adapter = await this.getAdapter(providerId);
    const backups = await adapter.listBackups(input.accountRef);
    const match = backups.find((backup) => backup.id === input.backupRef);
    if (!match || match.accountRef !== input.accountRef) {
      throw providerError(
        'PERMISSION_DENIED',
        'Backup does not belong to the specified hosting account.',
      );
    }
    return adapter.downloadBackup(input.accountRef, input.backupRef);
  }

  async getRestoreStatus(
    providerId: number,
    input: { accountRef: string; jobId: string },
  ): Promise<RestoreStatusInfo> {
    await this.requireCapability(providerId, 'jetbackup');
    await this.requireCapability(providerId, 'jetbackupResellerVerified');
    return (await this.getAdapter(providerId)).getRestoreStatus(
      input.accountRef,
      input.jobId,
    );
  }

  async listRestoreHistory(
    providerId: number,
    accountRef: string,
  ): Promise<RestoreStatusInfo[]> {
    await this.requireCapability(providerId, 'jetbackup');
    await this.requireCapability(providerId, 'jetbackupResellerVerified');
    return (await this.getAdapter(providerId)).listRestoreHistory(accountRef);
  }
}
