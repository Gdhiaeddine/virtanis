import { classifyProviderReason, providerError } from './provider-errors.js';
import { WhmHttpClient, type WhmCallResult } from './whm-client.js';
import type {
  DatabaseInfo,
  FtpAccountInfo,
  HostingDomainInfo,
  JetBackupRecord,
  MailboxDiskInfo,
  NormalizedDnsRecordInput,
  ProviderPackage,
  RestoreStatusInfo,
  SslCertificateInfo,
  SsoTarget,
  UsageMetric,
  UsageSnapshot,
  WhmAccount,
  WhmZoneRecord,
} from './plus-provider.types.js';

function num(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function str(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function boolValue(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    const text = value.trim().toLowerCase();
    return text === '1' || text === 'true' || text === 'yes' || text === 'suspended';
  }
  return false;
}

function asArray<T = Record<string, unknown>>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (Array.isArray(obj.acct)) return obj.acct as T[];
    if (Array.isArray(obj.data)) return obj.data as T[];
    if (Array.isArray(obj.items)) return obj.items as T[];
    if (Array.isArray(obj.records)) return obj.records as T[];
    // Map keyed by an id (e.g. listpkgs returns { pkg: { name: {...} } }).
    return Object.values(obj).filter(
      (entry) => entry && typeof entry === 'object',
    ) as T[];
  }
  return [];
}

function ensureNestedSuccess(data: unknown): void {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return;
  const obj = data as Record<string, unknown>;
  if (obj.result !== undefined && obj.result !== null) {
    const ok =
      obj.result === 1 ||
      obj.result === '1' ||
      obj.result === true ||
      String(obj.result).toLowerCase() === 'success';
    if (!ok) {
      const reason = String(
        obj.reason ?? obj.statusmsg ?? obj.message ?? 'Provider rejected the request.',
      );
      throw providerError(classifyProviderReason(reason), reason);
    }
  }
}

/**
 * Unwraps WHM `cpanel_uapi` / UAPI response shapes. UAPI responses normally
 * look like `{ result: { status: 1, data: [...] } }` or `{ status: 1, data }`
 * once unwrapped by the WHM envelope.
 */
function unwrapUapi<T = unknown>(data: unknown): T {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return data as T;
  let current: unknown = data;
  for (let depth = 0; depth < 4; depth += 1) {
    if (!current || typeof current !== 'object' || Array.isArray(current)) break;
    const obj = current as Record<string, unknown>;
    if (obj.result && typeof obj.result === 'object' && !Array.isArray(obj.result)) {
      const inner = obj.result as Record<string, unknown>;
      if (inner.status !== undefined) {
        const ok =
          inner.status === 1 ||
          inner.status === '1' ||
          inner.status === true;
        if (!ok) {
          const errors = inner.errors ?? inner.error ?? inner.message ?? 'UAPI request failed.';
          const text = Array.isArray(errors) ? errors.join('; ') : String(errors);
          throw providerError('VALIDATION', text);
        }
      }
      if ('data' in inner) {
        current = inner.data;
        continue;
      }
      if ('status' in inner) {
        current = inner;
        continue;
      }
    }
    if (obj.status !== undefined) {
      const ok = obj.status === 1 || obj.status === '1' || obj.status === true;
      if (!ok) {
        const errors = obj.errors ?? obj.error ?? obj.message ?? 'UAPI request failed.';
        const text = Array.isArray(errors) ? errors.join('; ') : String(errors);
        throw providerError('VALIDATION', text);
      }
      if ('data' in obj) {
        current = obj.data;
        continue;
      }
    }
    break;
  }
  return current as T;
}

/**
 * WHM API 1 reports account disk usage and limits in megabytes by default.
 * Some deployments include an explicit unit suffix (for example "512M" or
 * "2G"), so parse both forms and normalize to gigabytes.
 */
function diskToGb(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  const text = String(value).trim().toLowerCase();
  if (!text || text === 'unlimited' || text === 'none') return null;
  const match = /^(-?\d+(?:\.\d+)?)\s*([kmgt]?)(i?b)?$/.exec(text);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;
  const unit = match[2] || 'm';
  const multiplier: Record<string, number> = {
    k: 1 / (1024 * 1024),
    m: 1 / 1024,
    g: 1,
    t: 1024,
  };
  return (amount * (multiplier[unit] ?? 1 / 1024));
}

function normalizeAccount(raw: Record<string, unknown>): WhmAccount {
  const username = str(raw.user ?? raw.username ?? raw.account);
  const domain = str(raw.domain ?? raw.domain_name ?? raw.maindomain);
  const suspended = boolValue(raw.suspended ?? raw.suspend ?? raw.is_suspended);
  const rawStatus = str(raw.status ?? raw.state).toLowerCase();
  const status: WhmAccount['status'] =
    suspended || rawStatus.includes('suspend')
      ? 'Suspended'
      : rawStatus.includes('pending')
        ? 'Pending'
        : 'Active';
  return {
    username,
    domain,
    email: str(raw.email ?? raw.contactemail),
    plan: str(raw.plan ?? raw.package ?? raw.plan_name ?? raw.pkg),
    packageName: str(raw.package ?? raw.pkg ?? raw.plan ?? raw.plan_name),
    status,
    suspended,
    ipAddress: str(raw.ip ?? raw.sharedipv4 ?? raw.ipv4 ?? raw.ipv0),
    serverName: str(raw.server ?? raw.serverName ?? raw.host),
    diskUsedGb: diskToGb(raw.diskused ?? raw.disk_used ?? raw.disk_usage),
    diskLimitGb: diskToGb(raw.disklimit ?? raw.disk_limit ?? raw.quota),
    raw,
  };
}

function normalizeZoneRecord(raw: Record<string, unknown>): WhmZoneRecord {
  return {
    line: num(raw.line ?? raw.Line),
    name: str(raw.name ?? raw.record ?? raw.record_name),
    type: str(raw.type ?? raw.record_type ?? raw.Type).toUpperCase(),
    value: str(raw.address ?? raw.value ?? raw.record ?? raw.data ?? raw.destination),
    ttl: num(raw.ttl ?? raw.TTL),
    priority: num(raw.preference ?? raw.priority ?? raw.prio),
    raw,
  };
}

export class PlusDatacenterAdapter {
  constructor(
    private readonly client: WhmHttpClient,
    private readonly options: {
      panelBaseUrl?: string;
      providerId?: number;
      fetchImpl?: typeof fetch;
    } = {},
  ) {}

  get baseUrl(): string {
    return this.client.baseUrl;
  }

  // ---------------------------------------------------------------- WHM ----

  async verifyConnection(): Promise<{
    ok: boolean;
    serverVersion: string | null;
    hostname: string | null;
    accounts: number | null;
  }> {
    const result = await this.client.call<any>('version', {}, { retryable: true });
    const data = result.data as Record<string, unknown> | undefined;
    const version =
      str(data?.version ?? result.metadata?.version ?? (result.raw as any)?.version) || null;

    let hostname: string | null = null;
    let accounts: number | null = null;
    try {
      const list = await this.listAccounts({ searchtype: 'user', search: '*' });
      hostname = list.hostname;
      accounts = list.accounts.length;
    } catch {
      // listaccts may be restricted while version still succeeds; connection is
      // still valid but we report unknown counts.
    }
    return { ok: true, serverVersion: version, hostname, accounts };
  }

  async listAccounts(filter?: {
    search?: string;
    searchtype?: string;
  }): Promise<{ accounts: WhmAccount[]; hostname: string | null }> {
    const params: Record<string, string> = {};
    if (filter?.search) params.search = filter.search;
    if (filter?.searchtype) params.searchtype = filter.searchtype;
    const result = await this.client.call<any>('listaccts', params);
    const data = result.data as Record<string, unknown> | undefined;
    const list = asArray<Record<string, unknown>>(
      Array.isArray(result.data) ? result.data : data,
    );
    const hostname = str(data?.hostname ?? (result.metadata as any)?.hostname) || null;
    return {
      accounts: list.map((entry) => normalizeAccount(entry)),
      hostname,
    };
  }

  async accountSummary(username: string): Promise<WhmAccount> {
    const result = await this.client.call<any>('accountsummary', { user: username });
    const data = result.data as Record<string, unknown> | undefined;
    const list = asArray<Record<string, unknown>>(
      Array.isArray(result.data) ? result.data : data,
    );
    const raw = list[0] ?? (data && !Array.isArray(data) ? data : undefined);
    if (!raw || (!raw.user && !raw.username)) {
      throw providerError('NOT_FOUND', 'Hosting account was not found at the provider.');
    }
    return normalizeAccount(raw);
  }

  async createAccount(input: {
    username: string;
    domain: string;
    email: string;
    password?: string;
    plan: string;
    limit?: number;
  }): Promise<{
    username: string;
    domain: string;
    packageName: string;
    ipAddress: string;
    serverName: string;
  }> {
    if (!/^[a-z][a-z0-9]{1,15}$/i.test(input.username)) {
      throw providerError('VALIDATION', 'Provider username is not valid.');
    }
    const password =
      input.password && input.password.length >= 10
        ? input.password
        : `Vt${Buffer.from(`${input.username}:${input.domain}:${Date.now()}`).toString('base64url').slice(0, 18)}!9`;
    const params: Record<string, string | number> = {
      username: input.username,
      domain: input.domain,
      plan: input.plan,
      contactemail: input.email,
      password,
    };
    if (input.limit) params.limit = input.limit;
    const result = await this.client.call<any>('createacct', params, { retryable: false });
    ensureNestedSuccess(result.data);
    const data = (result.data ?? {}) as Record<string, unknown>;
    if (data.result !== undefined && String(data.result) !== '1' && data.result !== 1) {
      throw providerError('INCONSISTENT_RESPONSE', 'Provider did not confirm account creation.');
    }
    const createdUsername =
      str(data.user ?? data.username ?? data.account) || input.username;
    return {
      username: createdUsername,
      domain: input.domain,
      packageName: input.plan,
      ipAddress: str(data.ipv0 ?? data.ip ?? data.ipv4),
      serverName: str(data.hostname ?? (result.metadata as any)?.hostname),
    };
  }

  async suspendAccount(username: string, reason: string): Promise<void> {
    const result = await this.client.call<any>(
      'suspendacct',
      { user: username, reason },
      { retryable: false },
    );
    ensureNestedSuccess(result.data);
  }

  async unsuspendAccount(username: string): Promise<void> {
    const result = await this.client.call<any>(
      'unsuspendacct',
      { user: username },
      { retryable: false },
    );
    ensureNestedSuccess(result.data);
  }

  async removeAccount(username: string, keepDns = false): Promise<void> {
    const result = await this.client.call<any>(
      'removeacct',
      { user: username, keepdns: keepDns ? 1 : 0 },
      { retryable: false },
    );
    ensureNestedSuccess(result.data);
  }

  async changePackage(username: string, packageName: string): Promise<void> {
    const result = await this.client.call<any>(
      'changepackage',
      { user: username, pkg: packageName },
      { retryable: false },
    );
    ensureNestedSuccess(result.data);
  }

  async changePassword(username: string, password: string): Promise<void> {
    const result = await this.client.call<any>(
      'passwd',
      { user: username, password },
      { retryable: false },
    );
    ensureNestedSuccess(result.data);
  }

  async listPackages(): Promise<ProviderPackage[]> {
    const result = await this.client.call<any>('listpkgs', {});
    const data = result.data as Record<string, unknown> | undefined;
    const source = data?.pkg ?? result.data;
    let entries: Record<string, unknown>[] = [];
    if (Array.isArray(source)) {
      entries = source as Record<string, unknown>[];
    } else if (source && typeof source === 'object') {
      entries = Object.entries(source as Record<string, unknown>).map(([key, value]) =>
        value && typeof value === 'object'
          ? { name: key, ...(value as Record<string, unknown>) }
          : { name: key, value },
      );
    }
    return entries.map((entry) => ({
      name: str(entry.name ?? entry.pkgname ?? entry.pkg),
      diskMb: num(entry.QUOTA ?? entry.quota ?? entry.disk),
      bandwidthMb: num(entry.BWLIMIT ?? entry.bwlimit ?? entry.bandwidth),
      maxWebsites: num(entry.MAXSUB ?? entry.maxsub ?? entry.max_websites),
      maxEmail: num(entry.MAXPOP ?? entry.maxpop ?? entry.max_email),
      maxDatabases: num(entry.MAXSQL ?? entry.maxsql ?? entry.max_databases),
      maxFtp: num(entry.MAXFTP ?? entry.maxftp ?? entry.max_ftp),
    }));
  }

  async createPackage(input: {
    name: string;
    diskMb?: number;
    bandwidthMb?: number;
    maxEmail?: number;
    maxDatabases?: number;
    maxFtp?: number;
  }): Promise<void> {
    const params: Record<string, string | number> = { name: input.name };
    if (input.diskMb !== undefined) params.quota = input.diskMb;
    if (input.bandwidthMb !== undefined) params.bwlimit = input.bandwidthMb;
    if (input.maxEmail !== undefined) params.maxpop = input.maxEmail;
    if (input.maxDatabases !== undefined) params.maxsql = input.maxDatabases;
    if (input.maxFtp !== undefined) params.maxftp = input.maxFtp;
    const result = await this.client.call<any>('addpkg', params, { retryable: false });
    ensureNestedSuccess(result.data);
  }

  async updatePackage(input: {
    name: string;
    diskMb?: number;
    bandwidthMb?: number;
    maxEmail?: number;
    maxDatabases?: number;
    maxFtp?: number;
  }): Promise<void> {
    const params: Record<string, string | number> = { name: input.name };
    if (input.diskMb !== undefined) params.quota = input.diskMb;
    if (input.bandwidthMb !== undefined) params.bwlimit = input.bandwidthMb;
    if (input.maxEmail !== undefined) params.maxpop = input.maxEmail;
    if (input.maxDatabases !== undefined) params.maxsql = input.maxDatabases;
    if (input.maxFtp !== undefined) params.maxftp = input.maxFtp;
    const result = await this.client.call<any>('editpkg', params, { retryable: false });
    ensureNestedSuccess(result.data);
  }

  // ---------------------------------------------------------------- DNS ----

  async dumpZone(zone: string): Promise<WhmZoneRecord[]> {
    const result = await this.client.call<any>('dumpzone', { zone });
    const data = result.data as Record<string, unknown> | undefined;
    const rawRecords =
      (Array.isArray(result.data) ? result.data : data?.zone ?? data?.records ?? result.data) ?? [];
    return asArray<Record<string, unknown>>(rawRecords).map(normalizeZoneRecord);
  }

  async addZoneRecord(zone: string, record: NormalizedDnsRecordInput): Promise<{ line: number | null }> {
    const params: Record<string, string | number> = {
      zone,
      name: record.name,
      type: record.type,
      class: 'IN',
      ttl: record.ttl,
      address: record.value,
    };
    if (record.priority !== undefined && record.priority !== null) {
      params.preference = record.priority;
    }
    const result = await this.client.call<any>('addzonerecord', params, { retryable: false });
    ensureNestedSuccess(result.data);
    const data = (result.data ?? {}) as Record<string, unknown>;
    return { line: num(data.line ?? data.Line) };
  }

  async editZoneRecord(
    zone: string,
    line: number,
    record: NormalizedDnsRecordInput,
  ): Promise<void> {
    const params: Record<string, string | number> = {
      zone,
      line,
      name: record.name,
      type: record.type,
      class: 'IN',
      ttl: record.ttl,
      address: record.value,
    };
    if (record.priority !== undefined && record.priority !== null) {
      params.preference = record.priority;
    }
    const result = await this.client.call<any>('editzonerecord', params, { retryable: false });
    ensureNestedSuccess(result.data);
  }

  async removeZoneRecord(zone: string, line: number): Promise<void> {
    const result = await this.client.call<any>(
      'removezonerecord',
      { zone, line },
      { retryable: false },
    );
    ensureNestedSuccess(result.data);
  }

  // --------------------------------------------------------------- UAPI ----

  async callUapi<T = unknown>(
    username: string,
    module: string,
    fn: string,
    params: Record<string, string | number | boolean | undefined | null> = {},
  ): Promise<T> {
    if (!/^[A-Za-z0-9_]+$/.test(module) || !/^[A-Za-z0-9_]+$/.test(fn)) {
      throw providerError('VALIDATION', 'Invalid UAPI module or function.');
    }
    const payload: Record<string, string | number | boolean | undefined | null> = {
      user: username,
      cpanel_uapi_module: module,
      cpanel_uapi_function: fn,
      ...params,
    };
    const result: WhmCallResult<any> = await this.client.call<any>(
      'cpanel_uapi',
      payload,
      { retryable: false },
    );
    let value: unknown = result.data;
    // Some deployments wrap UAPI responses inside data.result or data itself.
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const obj = value as Record<string, unknown>;
      if (obj.result && typeof obj.result === 'object') {
        value = obj.result;
      } else if (obj.data !== undefined && (obj.status !== undefined || obj.errors !== undefined)) {
        value = obj;
      }
    }
    return unwrapUapi<T>(value);
  }

  async listDomains(username: string): Promise<Record<string, unknown>[]> {
    const data = await this.callUapi<any>(username, 'Domains', 'list_domains');
    return asArray<Record<string, unknown>>(data);
  }

  async getDomains(username: string): Promise<HostingDomainInfo[]> {
    const data = await this.callUapi<any>(username, 'Domains', 'list_domains');
    const entries = asArray<Record<string, unknown>>(data);
    return entries.map((entry) => {
      const typeRaw = str(entry.type ?? entry.domain_type ?? 'primary').toLowerCase();
      const type: HostingDomainInfo['type'] =
        typeRaw === 'addon' || typeRaw === 'addondomain'
          ? 'Addon'
          : typeRaw === 'subdomain'
            ? 'Subdomain'
            : typeRaw === 'parked' || typeRaw === 'parkeddomain'
              ? 'Parked'
              : 'Primary';
      const domain = str(entry.domain ?? entry.name);
      const documentRoot =
        str(entry.documentroot ?? entry.document_root ?? entry.docroot ?? null) || null;
      return {
        domain,
        type,
        documentRoot,
        subdomain: str(entry.subdomain ?? null) || undefined,
        rootDomain: str(entry.rootdomain ?? entry.root_domain ?? null) || undefined,
        domainKey: str(entry.domainkey ?? null) || undefined,
        raw: entry,
      };
    });
  }

  async addAddonDomain(
    username: string,
    domain: string,
    documentRoot?: string,
  ): Promise<void> {
    const params: Record<string, string> = { domain };
    if (documentRoot) params.subdomain = documentRoot;
    await this.callUapi(username, 'AddonDomain', 'addaddondomain', params);
  }

  async removeAddonDomain(username: string, domain: string): Promise<void> {
    await this.callUapi(username, 'AddonDomain', 'deladdondomain', { domain });
  }

  async listAddonDomains(username: string): Promise<Record<string, unknown>[]> {
    const data = await this.callUapi<any>(username, 'AddonDomain', 'listaddondomains');
    return asArray<Record<string, unknown>>(data);
  }

  async addSubdomain(
    username: string,
    domain: string,
    documentRoot?: string,
  ): Promise<void> {
    const params: Record<string, string> = { domain };
    if (documentRoot) params.docroot = documentRoot;
    await this.callUapi(username, 'SubDomain', 'addsubdomain', params);
  }

  async removeSubdomain(username: string, domain: string): Promise<void> {
    await this.callUapi(username, 'SubDomain', 'delsubdomain', { domain });
  }

  async listSubdomains(username: string): Promise<Record<string, unknown>[]> {
    const data = await this.callUapi<any>(username, 'SubDomain', 'listsubdomains');
    return asArray<Record<string, unknown>>(data);
  }

  async changeSubdomainDocumentRoot(
    username: string,
    domain: string,
    documentRoot: string,
  ): Promise<void> {
    await this.callUapi(username, 'SubDomain', 'changedocroot', {
      domain,
      docroot: documentRoot,
    });
  }

  async listMailboxes(username: string): Promise<Record<string, unknown>[]> {
    const data = await this.callUapi<any>(username, 'Email', 'list_pops');
    return asArray<Record<string, unknown>>(data);
  }

  async createMailbox(
    username: string,
    domain: string,
    localPart: string,
    password: string,
    quotaMb: number,
  ): Promise<void> {
    await this.callUapi(username, 'Email', 'add_pop', {
      email: `${localPart}@${domain}`,
      password,
      quota: quotaMb,
      domain,
    });
  }

  async deleteMailbox(username: string, email: string): Promise<void> {
    await this.callUapi(username, 'Email', 'delete_pop', { email });
  }

  async setMailboxPassword(username: string, email: string, password: string): Promise<void> {
    await this.callUapi(username, 'Email', 'passwd_pop', { email, password });
  }

  async editMailboxQuota(username: string, email: string, quotaMb: number): Promise<void> {
    await this.callUapi(username, 'Email', 'edit_pop_quota', { email, quota: quotaMb });
  }

  async listMailboxesWithDisk(username: string): Promise<MailboxDiskInfo[]> {
    const data = await this.callUapi<any>(username, 'Email', 'list_pops_with_disk');
    return asArray<Record<string, unknown>>(data).map((entry) => {
      const email = str(entry.email ?? entry.login ?? entry.user);
      const [localPart, domain] = email.includes('@')
        ? email.split('@')
        : [email, ''];
      const quotaRaw = num(entry.quota ?? entry.quota_mb ?? entry.maxquota);
      const usedRaw = num(entry.used ?? entry.used_space ?? entry.diskused);
      return {
        email,
        localPart: localPart ?? '',
        domain: domain ?? '',
        quotaMb: quotaRaw,
        usedMb: usedRaw,
        suspended: boolValue(entry.suspended ?? entry.suspend ?? false),
        raw: entry,
      };
    });
  }

  async listForwarders(username: string): Promise<Record<string, unknown>[]> {
    const data = await this.callUapi<any>(username, 'Email', 'list_forwarders');
    return asArray<Record<string, unknown>>(data);
  }

  async addForwarder(username: string, domain: string, email: string, forwardTo: string): Promise<void> {
    await this.callUapi(username, 'Email', 'add_forwarder', {
      domain,
      email,
      fwdopt: 'fwd',
      fwdemail: forwardTo,
    });
  }

  async deleteForwarder(username: string, email: string): Promise<void> {
    await this.callUapi(username, 'Email', 'delete_forwarder', { address: email });
  }

  async listDatabases(username: string): Promise<Record<string, unknown>[]> {
    const data = await this.callUapi<any>(username, 'Mysql', 'list_databases');
    return asArray<Record<string, unknown>>(data);
  }

  async createDatabase(
    username: string,
    dbName: string,
    dbUser: string,
    password: string,
  ): Promise<void> {
    await this.callUapi(username, 'Mysql', 'create_database', { name: dbName });
    await this.callUapi(username, 'Mysql', 'create_user', {
      name: dbUser,
      password,
    });
    await this.callUapi(username, 'Mysql', 'set_privileges_on_database', {
      user: dbUser,
      database: dbName,
      privileges: 'ALL PRIVILEGES',
    });
  }

  async deleteDatabase(username: string, dbName: string, dbUser?: string): Promise<void> {
    if (dbUser) {
      await this.callUapi(username, 'Mysql', 'delete_user', { name: dbUser });
    }
    await this.callUapi(username, 'Mysql', 'delete_database', { name: dbName });
  }

  async listDatabasesAndUsers(username: string): Promise<{
    databases: Record<string, unknown>[];
    users: Record<string, unknown>[];
  }> {
    const [databases, users] = await Promise.all([
      this.listDatabases(username).catch(() => []),
      this.callUapi<any>(username, 'Mysql', 'list_users')
        .then((data) => asArray<Record<string, unknown>>(data))
        .catch(() => []),
    ]);
    return { databases, users };
  }

  async getDatabaseInfo(username: string, dbName: string): Promise<DatabaseInfo> {
    const [databases, users] = await Promise.all([
      this.listDatabases(username),
      this.callUapi<any>(username, 'Mysql', 'list_users')
        .then((data) => asArray<Record<string, unknown>>(data))
        .catch(() => []),
    ]);
    const database = databases.find(
      (entry) =>
        str(entry.name ?? entry.db ?? entry.database).toLowerCase() ===
        dbName.toLowerCase(),
    );
    const relatedUsers = users.filter((user) => {
      const dbs = str(user.db ?? user.database ?? user.databases ?? '');
      return dbs
        .split(/[,;\s]+/)
        .map((d) => d.trim().toLowerCase())
        .includes(dbName.toLowerCase());
    });
    return {
      found: Boolean(database),
      database: database ?? null,
      users: relatedUsers,
    };
  }

  async createDatabaseUser(
    username: string,
    dbUser: string,
    password: string,
  ): Promise<void> {
    await this.callUapi(username, 'Mysql', 'create_user', { name: dbUser, password });
  }

  async deleteDatabaseUser(username: string, dbUser: string): Promise<void> {
    await this.callUapi(username, 'Mysql', 'delete_user', { name: dbUser });
  }

  async setDatabaseUserPrivileges(
    username: string,
    dbUser: string,
    dbName: string,
    privileges: string,
  ): Promise<void> {
    await this.callUapi(username, 'Mysql', 'set_privileges_on_database', {
      user: dbUser,
      database: dbName,
      privileges,
    });
  }

  async listFtpAccounts(username: string): Promise<Record<string, unknown>[]> {
    const data = await this.callUapi<any>(username, 'Ftp', 'list_ftp_accounts');
    return asArray<Record<string, unknown>>(data);
  }

  async addFtpAccount(
    username: string,
    ftpUser: string,
    password: string,
    homedir: string,
    quotaMb: number,
  ): Promise<void> {
    await this.callUapi(username, 'Ftp', 'add_ftp', {
      user: ftpUser,
      pass: password,
      homedir,
      quota: quotaMb,
    });
  }

  async deleteFtpAccount(username: string, ftpUser: string): Promise<void> {
    await this.callUapi(username, 'Ftp', 'delete_ftp', { user: ftpUser });
  }

  async setFtpPassword(username: string, ftpUser: string, password: string): Promise<void> {
    await this.callUapi(username, 'Ftp', 'passwd', {
      user: ftpUser,
      pass: password,
    });
  }

  async setFtpHomedir(username: string, ftpUser: string, homedir: string): Promise<void> {
    await this.callUapi(username, 'Ftp', 'set_homedir', {
      user: ftpUser,
      homedir,
    });
  }

  async setFtpQuota(username: string, ftpUser: string, quotaMb: number): Promise<void> {
    await this.callUapi(username, 'Ftp', 'set_quota', {
      user: ftpUser,
      quota: quotaMb,
    });
  }

  // ---------------------------------------------------------------- SSL ----

  async getSslInfo(username: string, domain: string): Promise<SslCertificateInfo> {
    const base: SslCertificateInfo = {
      installed: false,
      domain,
      issuer: null,
      type: null,
      issuedAt: null,
      expiresAt: null,
      status: 'Pending',
      autoRenew: true,
      autoSslEnabled: null,
    };

    try {
      const hosts = await this.callUapi<any>(username, 'SSL', 'installed_hosts');
      const list = asArray<Record<string, unknown>>(hosts);
      const host =
        list.find((entry) => {
          const names = entry.domains ?? entry.domain ?? entry.servername ?? entry.host;
          if (Array.isArray(names)) {
            return names.map((n) => str(n).toLowerCase()).includes(domain.toLowerCase());
          }
          return str(names).toLowerCase().includes(domain.toLowerCase());
        });
      if (!host) {
        return base;
      }
      const cert =
        host.certificate && typeof host.certificate === 'object'
          ? (host.certificate as Record<string, unknown>)
          : {};
      const issuer =
        str(cert.issuer ?? cert.issuer_organization_name ?? host.issuer ?? host.issuer_organization_name) ||
        null;
      const expiresAtRaw = cert.not_after ?? cert.expires ?? host.not_after ?? host.expires;
      const issuedAtRaw = cert.not_before ?? cert.issued ?? host.not_before ?? host.issued;
      const expiresAt = expiresAtRaw ? new Date(String(expiresAtRaw)) : null;
      const issuedAt = issuedAtRaw ? new Date(String(issuedAtRaw)) : null;
      const normalizedExpiry =
        expiresAt && !Number.isNaN(expiresAt.getTime()) ? expiresAt.toISOString() : null;
      const normalizedIssue =
        issuedAt && !Number.isNaN(issuedAt.getTime()) ? issuedAt.toISOString() : null;
      let status: SslCertificateInfo['status'] = 'Active';
      if (normalizedExpiry) {
        const msLeft = new Date(normalizedExpiry).getTime() - Date.now();
        if (msLeft < 0) status = 'Expired';
        else if (msLeft < 14 * 86400000) status = 'Expiring Soon';
      } else {
        status = 'Pending';
      }
      return {
        installed: true,
        domain,
        issuer,
        type: str(host.type ?? host.vhost ?? cert.type) || 'AutoSSL',
        issuedAt: normalizedIssue,
        expiresAt: normalizedExpiry,
        status,
        autoRenew: true,
        autoSslEnabled: await this.getAutoSslEnabled(username, domain).catch(() => null),
        raw: host,
      };
    } catch (error) {
      if ((error as any)?.code === 'NOT_FOUND') return base;
      return { ...base, status: 'Error' };
    }
  }

  /**
   * Returns AutoSSL renewal status for a domain via `SSL::get_autossl_renewal_status`.
   * Best effort: returns null when the provider does not expose AutoSSL state.
   */
  async getAutoSslEnabled(username: string, domain: string): Promise<boolean | null> {
    try {
      const data = await this.callUapi<any>(username, 'SSL', 'get_autossl_renewal_status', {
        domain,
      });
    const result = data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
    const inner =
      result.result && typeof result.result === 'object' && !Array.isArray(result.result)
        ? (result.result as Record<string, unknown>)
        : result;
    const isActive =
      inner.is_autossl_enabled === true ||
      inner.is_autossl_enabled === 1 ||
      String(inner.is_autossl_enabled ?? '').toLowerCase() === 'true' ||
      String(inner.has_problems ?? '').toLowerCase() === 'false';
    return isActive;
    } catch {
      return null;
    }
  }

  async enableAutoSsl(username: string): Promise<void> {
    const result = await this.client.call<any>(
      'start_autossl_check',
      { user: username },
      { retryable: false },
    );
    ensureNestedSuccess(result.data);
  }

  async installSsl(
    username: string,
    domain: string,
    cert: string,
    key: string,
    cabundle?: string,
  ): Promise<void> {
    await this.callUapi(username, 'SSL', 'install_ssl', {
      domain,
      cert,
      key,
      cabundle: cabundle ?? '',
    });
  }

  // -------------------------------------------------------------- usage ----

  async getUsage(username: string, domain: string): Promise<UsageSnapshot> {
    const metrics: UsageMetric[] = [];
    const errors: string[] = [];
    const now = new Date().toISOString();

    const unavailable = (metric: string, label: string, unit: string, reason: string): UsageMetric => ({
      metric,
      label,
      value: null,
      unit,
      available: false,
      reason,
      source: 'plus_datacenter',
    });

    // Disk usage from accountsummary
    try {
      const summary = await this.accountSummary(username);
      if (summary.diskUsedGb !== null) {
        metrics.push({
          metric: 'disk_used_gb',
          label: 'Disk used',
          value: summary.diskUsedGb,
          unit: 'GB',
          available: true,
          source: 'whm.accountsummary',
        });
      } else {
        metrics.push(unavailable('disk_used_gb', 'Disk used', 'GB', 'Provider did not report disk usage.'));
      }
      if (summary.diskLimitGb !== null) {
        metrics.push({
          metric: 'disk_limit_gb',
          label: 'Disk limit',
          value: summary.diskLimitGb,
          unit: 'GB',
          available: true,
          source: 'whm.accountsummary',
        });
      }
    } catch (error) {
      const reason = (error as Error)?.message ?? 'Account summary unavailable.';
      errors.push(`accountsummary: ${reason}`);
      metrics.push(unavailable('disk_used_gb', 'Disk used', 'GB', reason));
    }

    // Bandwidth from showbw
    try {
      const bw = await this.client.call<any>('showbw', { search: username, searchtype: 'user' });
      const data = (bw.data ?? {}) as Record<string, unknown>;
      const bwContainers = asArray<Record<string, unknown>>(data.bandwidth ?? data);
      let totalBytes: number | null = null;
      for (const container of bwContainers) {
        const nested = container.acct ?? container.accounts;
        const accts =
          nested !== undefined
            ? asArray<Record<string, unknown>>(nested)
            : [container];
        for (const acct of accts) {
          const user = str(acct.user ?? acct.username);
          if (user && user !== username) continue;
          const used = num(acct.totalbytes ?? acct.bytes ?? acct.used ?? acct.bwused);
          if (used !== null) totalBytes = (totalBytes ?? 0) + used;
        }
      }
      if (totalBytes !== null) {
        metrics.push({
          metric: 'bandwidth_used_gb',
          label: 'Bandwidth used',
          value: totalBytes / (1024 * 1024 * 1024),
          unit: 'GB',
          available: true,
          source: 'whm.showbw',
        });
      } else {
        metrics.push(
          unavailable('bandwidth_used_gb', 'Bandwidth used', 'GB', 'Provider did not report bandwidth usage.'),
        );
      }
    } catch (error) {
      const reason = (error as Error)?.message ?? 'Bandwidth usage unavailable.';
      errors.push(`showbw: ${reason}`);
      metrics.push(unavailable('bandwidth_used_gb', 'Bandwidth used', 'GB', reason));
    }

    // Mailbox count via UAPI
    try {
      const mailboxes = await this.listMailboxes(username);
      metrics.push({
        metric: 'mailbox_count',
        label: 'Mailboxes',
        value: mailboxes.length,
        unit: 'count',
        available: true,
        source: 'uapi.Email.list_pops',
      });
    } catch (error) {
      const reason = (error as Error)?.message ?? 'Mailbox usage unavailable.';
      errors.push(`mailboxes: ${reason}`);
      metrics.push(unavailable('mailbox_count', 'Mailboxes', 'count', reason));
    }

    // Database count via UAPI
    try {
      const databases = await this.listDatabases(username);
      metrics.push({
        metric: 'database_count',
        label: 'Databases',
        value: databases.length,
        unit: 'count',
        available: true,
        source: 'uapi.Mysql.list_databases',
      });
    } catch (error) {
      const reason = (error as Error)?.message ?? 'Database usage unavailable.';
      errors.push(`databases: ${reason}`);
      metrics.push(unavailable('database_count', 'Databases', 'count', reason));
    }

    // Domain count via UAPI (best effort; domain is recorded for context)
    try {
      const domains = await this.listDomains(username);
      metrics.push({
        metric: 'domain_count',
        label: 'Domains',
        value: domains.length,
        unit: 'count',
        available: true,
        source: 'uapi.Domains.list_domains',
      });
    } catch (error) {
      const reason = (error as Error)?.message ?? 'Domain usage unavailable.';
      if (!domain) errors.push(`domains: ${reason}`);
      metrics.push(unavailable('domain_count', 'Domains', 'count', reason));
    }

    return { metrics, source: 'plus_datacenter', fetchedAt: now, errors: errors.length ? errors : undefined };
  }

  // ---------------------------------------------------------------- SSO ----

  async createSessionUrl(
    username: string,
    target: SsoTarget,
    app?: string,
  ): Promise<string> {
    const serviceMap: Record<SsoTarget, string> = {
      panel: 'cpaneld',
      webmail: 'webmaild',
      phpmyadmin: 'cpaneld',
    };
    const params: Record<string, string> = { user: username, service: serviceMap[target] };
    if (target === 'phpmyadmin') {
      // WHM API 1 create_user_session exposes phpMyAdmin via the `app` parameter.
      params.app = app ?? 'phpMyAdmin';
    }
    const result = await this.client.call<any>(
      'create_user_session',
      params,
      { retryable: false },
    );
    ensureNestedSuccess(result.data);
    const data = (result.data ?? {}) as Record<string, unknown>;
    let url = str(data.url ?? data.session_url ?? (result.metadata as any)?.url);
    if (!url) {
      throw providerError('INCONSISTENT_RESPONSE', 'Provider did not return a session URL.');
    }
    if (target === 'phpmyadmin' && data.cpanel_url) {
      url = str(data.cpanel_url);
    }
    return this.client.assertAllowedUrl(url);
  }

  // ----------------------------------------------------------- JetBackup ----

  private static JETBACKUP_FUNCTIONS = {
    list: 'listBackupJobs',
    restore: 'restoreBackup',
    download: 'downloadBackup',
  } as const;

  async listBackups(accountRef: string): Promise<JetBackupRecord[]> {
    const result = await this.client.callJetBackup<any>(
      PlusDatacenterAdapter.JETBACKUP_FUNCTIONS.list,
      { account: accountRef },
    );
    const data = result.data as unknown;
    const rawList =
      Array.isArray(data)
        ? data
        : Array.isArray((data as any)?.backups)
          ? (data as any).backups
          : Array.isArray((data as any)?.data)
            ? (data as any).data
            : asArray<Record<string, unknown>>(data);
    return (rawList as Record<string, unknown>[]).map((item) => {
      const account =
        str(item.account ?? item.accountRef ?? item.user ?? item.owner ?? accountRef) ||
        accountRef;
      if (account !== accountRef) {
        throw providerError(
          'PERMISSION_DENIED',
          'Provider returned a backup belonging to another account.',
        );
      }
      const sizeRaw = num(item.size ?? item.sizeMb ?? item.size_bytes);
      const isBytes = item.size_bytes !== undefined;
      const sizeGb = isBytes ? (sizeRaw ?? 0) / (1024 * 1024 * 1024) : (sizeRaw ?? 0) / 1024;
      const createdRaw = item.createdAt ?? item.created_at ?? item.date ?? item.startTime;
      const createdDate = createdRaw ? new Date(String(createdRaw)) : new Date(0);
      return {
        id: str(item.id ?? item.backupId ?? item._id ?? item.jobId),
        accountRef: account,
        backupType: str(item.backupType ?? item.type ?? item.category) || 'full',
        createdAt: Number.isNaN(createdDate.getTime()) ? '' : createdDate.toISOString(),
        sizeGb: Math.round(sizeGb * 1000) / 1000,
        status: str(item.status ?? item.state) || 'Available',
        downloadSupported: boolValue(item.downloadSupported ?? item.download ?? true),
        contents: Array.isArray(item.contents)
          ? (item.contents as unknown[]).map((entry) => str(entry))
          : [],
      };
    });
  }

  async restoreBackup(
    accountRef: string,
    backupRef: string,
    scope: 'full' | 'files' | 'database' = 'full',
    databaseName?: string,
  ): Promise<Record<string, unknown>> {
    const params: Record<string, string> = {
      backupId: backupRef,
      account: accountRef,
      type: scope,
    };
    if (scope === 'database' && databaseName) {
      params.database = databaseName;
    }
    const result = await this.client.callJetBackup<any>(
      PlusDatacenterAdapter.JETBACKUP_FUNCTIONS.restore,
      params,
    );
    return {
      jobId: str((result.data as any)?.jobId ?? (result.data as any)?.id),
      status: str((result.data as any)?.status) || 'queued',
      raw: result.data as Record<string, unknown>,
    };
  }

  async downloadBackup(accountRef: string, backupRef: string): Promise<{ url: string }> {
    const result = await this.client.callJetBackup<any>(
      PlusDatacenterAdapter.JETBACKUP_FUNCTIONS.download,
      { backupId: backupRef, account: accountRef },
    );
    const data = (result.data ?? {}) as Record<string, unknown>;
    const url = this.client.assertAllowedUrl(str(data.url ?? data.downloadUrl));
    return { url };
  }

  // ----------------------------------------------------------- JetBackup queues/restore status ----

  async getRestoreStatus(accountRef: string, jobId: string): Promise<RestoreStatusInfo> {
    const result = await this.client.callJetBackup<any>(
      'getQueueItem',
      { id: jobId, account: accountRef },
    );
    const data = (result.data ?? {}) as Record<string, unknown>;
    const statusRaw = str(data.status ?? data.state ?? data.queue_status).toLowerCase();
    const status: RestoreStatusInfo['status'] =
      statusRaw.includes('complete') || statusRaw === 'done' || statusRaw === 'success'
        ? 'completed'
        : statusRaw.includes('partial')
          ? 'partially_completed'
          : statusRaw.includes('fail') || statusRaw === 'error'
            ? 'failed'
            : statusRaw.includes('abort') || statusRaw === 'cancelled'
              ? 'aborted'
              : statusRaw.includes('process') || statusRaw === 'running' || statusRaw === 'queued'
                ? 'processing'
                : statusRaw === 'pending'
                  ? 'pending'
                  : 'unknown';
    const progress = num(data.progress ?? data.percent ?? data.progress_percent);
    return {
      jobId: str(data.id ?? data.jobId ?? jobId),
      status,
      progress: progress !== null && progress > 100 ? progress / 100 : progress,
      raw: data,
    };
  }

  async listRestoreHistory(accountRef: string): Promise<RestoreStatusInfo[]> {
    const result = await this.client.callJetBackup<any>(
      'listQueueItems',
      { account: accountRef },
    );
    const data = result.data as unknown;
    const rawList =
      Array.isArray(data)
        ? data
        : Array.isArray((data as any)?.items)
          ? (data as any).items
          : Array.isArray((data as any)?.queueItems)
            ? (data as any).queueItems
            : [];
    return (rawList as Record<string, unknown>[]).map((item) => {
      const statusRaw = str(item.status ?? item.state ?? item.queue_status).toLowerCase();
      const status: RestoreStatusInfo['status'] =
        statusRaw.includes('complete') || statusRaw === 'done' || statusRaw === 'success'
          ? 'completed'
          : statusRaw.includes('partial')
            ? 'partially_completed'
            : statusRaw.includes('fail') || statusRaw === 'error'
              ? 'failed'
              : statusRaw.includes('abort') || statusRaw === 'cancelled'
                ? 'aborted'
                : statusRaw.includes('process') || statusRaw === 'running' || statusRaw === 'queued'
                  ? 'processing'
                  : statusRaw === 'pending'
                    ? 'pending'
                    : 'unknown';
      const progress = num(item.progress ?? item.percent ?? item.progress_percent);
      return {
        jobId: str(item.id ?? item.jobId ?? item.queue_id),
        status,
        progress: progress !== null && progress > 100 ? progress / 100 : progress,
        raw: item,
      };
    });
  }
}
