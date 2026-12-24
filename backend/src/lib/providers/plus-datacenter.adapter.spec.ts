import { describe, expect, it, vi } from 'vitest';
import { PlusDatacenterAdapter } from './plus-datacenter.adapter.js';
import { verifyProviderPackageQuotas, type ProviderPackage } from './plus-provider.types.js';
import type { WhmHttpClient } from './whm-client.js';

type Handler = (
  fn: string,
  params: Record<string, unknown>,
  options: Record<string, unknown>,
) => Promise<{ data: unknown }> | { data: unknown };

function makeAdapter(handler: Handler) {
  const call = vi.fn(async (fn: string, params: Record<string, unknown> = {}, options: Record<string, unknown> = {}) => {
    const result = await handler(fn, params, options);
    return { data: result.data, metadata: {}, raw: {} };
  });
  const client = {
    call,
    callJetBackup: call,
    baseUrl: 'https://whm.example.com:2087',
    assertAllowedUrl: (url: string) => url,
  } as unknown as WhmHttpClient;
  return { adapter: new PlusDatacenterAdapter(client), call };
}

describe('verifyProviderPackageQuotas', () => {
  const packages: ProviderPackage[] = [
    { name: 'virtanis_v_start', diskMb: 5120, bandwidthMb: null, maxEmail: 10, maxDatabases: 5, maxFtp: null },
  ];

  it('accepts a package matching the plan quotas (case-insensitive)', () => {
    expect(
      verifyProviderPackageQuotas(packages, 'Virtanis_V_Start', {
        diskGb: 5,
        mailboxes: 10,
        databases: 5,
      }).name,
    ).toBe('virtanis_v_start');
  });

  it('rejects missing packages and insufficient quotas', () => {
    expect(() =>
      verifyProviderPackageQuotas(packages, 'virtanis_v_pro', {
        diskGb: 5,
        mailboxes: 10,
        databases: 5,
      }),
    ).toThrow(/was not found/i);

    expect(() =>
      verifyProviderPackageQuotas(
        [{ ...packages[0], diskMb: 1024, maxEmail: 2, maxDatabases: 1 }],
        'virtanis_v_start',
        { diskGb: 5, mailboxes: 10, databases: 5 },
      ),
    ).toThrow(/quotas are below/i);
  });

  it('treats unlimited provider limits (null or zero) as sufficient', () => {
    expect(() =>
      verifyProviderPackageQuotas(
        [{ ...packages[0], diskMb: null, maxEmail: 0, maxDatabases: null }],
        'virtanis_v_start',
        { diskGb: 30, mailboxes: 50, databases: 20 },
      ),
    ).not.toThrow();
  });
});

describe('PlusDatacenterAdapter account operations', () => {
  it('normalizes listaccts accounts and disk units', async () => {
    const { adapter, call } = makeAdapter(async () => ({
      data: {
        hostname: 'whm.example.com',
        acct: [
          {
            user: 'alice',
            domain: 'alice.example.dz',
            suspended: 0,
            diskused: '2048',
            disklimit: 'unlimited',
            ipv4: '1.2.3.4',
          },
        ],
      },
    }));

    const result = await adapter.listAccounts({ search: 'alice', searchtype: 'user' });
    expect(call).toHaveBeenCalledWith('listaccts', { search: 'alice', searchtype: 'user' });
    expect(result.hostname).toBe('whm.example.com');
    expect(result.accounts[0]).toMatchObject({
      username: 'alice',
      domain: 'alice.example.dz',
      status: 'Active',
      ipAddress: '1.2.3.4',
      diskUsedGb: 2,
      diskLimitGb: null,
    });
  });

  it('normalizes accountsummary responses and rejects missing accounts', async () => {
    const { adapter } = makeAdapter(async () => ({
      data: {
        acct: [
          {
            user: 'alice',
            domain: 'alice.example.dz',
            suspended: 1,
            diskused: '512M',
            disklimit: '2G',
          },
        ],
      },
    }));
    const account = await adapter.accountSummary('alice');
    expect(account).toMatchObject({
      username: 'alice',
      status: 'Suspended',
      diskUsedGb: 0.5,
      diskLimitGb: 2,
    });

    const { adapter: missing } = makeAdapter(async () => ({ data: { acct: [] } }));
    await expect(missing.accountSummary('ghost')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('calls createacct with form params and returns the provider username', async () => {
    const { adapter, call } = makeAdapter(async () => ({
      data: { result: 1, ipv0: '1.2.3.4', hostname: 'node1.example.com', user: 'alice' },
    }));

    const created = await adapter.createAccount({
      username: 'alice',
      domain: 'alice.example.dz',
      email: 'owner@example.dz',
      plan: 'virtanis_v_start',
      password: 'InitialSecret123!',
    });

    expect(created).toEqual({
      username: 'alice',
      domain: 'alice.example.dz',
      packageName: 'virtanis_v_start',
      ipAddress: '1.2.3.4',
      serverName: 'node1.example.com',
    });
    expect(call).toHaveBeenCalledWith(
      'createacct',
      expect.objectContaining({
        username: 'alice',
        domain: 'alice.example.dz',
        plan: 'virtanis_v_start',
        contactemail: 'owner@example.dz',
        password: 'InitialSecret123!',
      }),
      { retryable: false },
    );
  });

  it('rejects invalid usernames and unconfirmed account creation', async () => {
    const { adapter, call } = makeAdapter(async () => ({ data: { result: 1 } }));
    await expect(
      adapter.createAccount({
        username: '1bad',
        domain: 'alice.example.dz',
        email: 'owner@example.dz',
        plan: 'virtanis_v_start',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(call).not.toHaveBeenCalled();

    const { adapter: rejected } = makeAdapter(async () => ({
      data: { result: 0, reason: 'Account already exists' },
    }));
    await expect(
      rejected.createAccount({
        username: 'alice',
        domain: 'alice.example.dz',
        email: 'owner@example.dz',
        plan: 'virtanis_v_start',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('uses non-retryable mutation calls for suspend, unsuspend, remove, package and password changes', async () => {
    const { adapter, call } = makeAdapter(async () => ({ data: { result: 1 } }));

    await adapter.suspendAccount('alice', 'Abuse');
    await adapter.unsuspendAccount('alice');
    await adapter.removeAccount('alice', true);
    await adapter.changePackage('alice', 'virtanis_v_pro');
    await adapter.changePassword('alice', 'NewSecret123!');

    expect(call).toHaveBeenNthCalledWith(
      1,
      'suspendacct',
      { user: 'alice', reason: 'Abuse' },
      { retryable: false },
    );
    expect(call).toHaveBeenNthCalledWith(
      2,
      'unsuspendacct',
      { user: 'alice' },
      { retryable: false },
    );
    expect(call).toHaveBeenNthCalledWith(
      3,
      'removeacct',
      { user: 'alice', keepdns: 1 },
      { retryable: false },
    );
    expect(call).toHaveBeenNthCalledWith(
      4,
      'changepackage',
      { user: 'alice', pkg: 'virtanis_v_pro' },
      { retryable: false },
    );
    expect(call).toHaveBeenNthCalledWith(
      5,
      'passwd',
      { user: 'alice', password: 'NewSecret123!' },
      { retryable: false },
    );
  });
});

describe('PlusDatacenterAdapter package operations', () => {
  it('parses listpkgs keyed and array response shapes', async () => {
    const keyed = makeAdapter(async () => ({
      data: {
        pkg: {
          virtanis_v_start: {
            QUOTA: 5120,
            BWLIMIT: 0,
            MAXPOP: 10,
            MAXSQL: 5,
            MAXFTP: 'unlimited',
          },
        },
      },
    }));
    await expect(keyed.adapter.listPackages()).resolves.toEqual([
      {
        name: 'virtanis_v_start',
        diskMb: 5120,
        bandwidthMb: 0,
        maxWebsites: null,
        maxEmail: 10,
        maxDatabases: 5,
        maxFtp: null,
      },
    ]);

    const array = makeAdapter(async () => ({
      data: { pkg: [{ name: 'virtanis_v_pro', quota: '30720', maxpop: 50, maxsql: 20 }] },
    }));
    await expect(array.adapter.listPackages()).resolves.toEqual([
      {
        name: 'virtanis_v_pro',
        diskMb: 30720,
        bandwidthMb: null,
        maxWebsites: null,
        maxEmail: 50,
        maxDatabases: 20,
        maxFtp: null,
      },
    ]);
  });

  it('calls addpkg and editpkg with package limits and no retries', async () => {
    const { adapter, call } = makeAdapter(async () => ({ data: { result: 1 } }));
    const input = {
      name: 'virtanis_v_start',
      diskMb: 5120,
      bandwidthMb: 100000,
      maxEmail: 10,
      maxDatabases: 5,
      maxFtp: 3,
    };

    await adapter.createPackage(input);
    await adapter.updatePackage(input);

    expect(call).toHaveBeenNthCalledWith(
      1,
      'addpkg',
      {
        name: 'virtanis_v_start',
        quota: 5120,
        bwlimit: 100000,
        maxpop: 10,
        maxsql: 5,
        maxftp: 3,
      },
      { retryable: false },
    );
    expect(call).toHaveBeenNthCalledWith(
      2,
      'editpkg',
      {
        name: 'virtanis_v_start',
        quota: 5120,
        bwlimit: 100000,
        maxpop: 10,
        maxsql: 5,
        maxftp: 3,
      },
      { retryable: false },
    );
  });
});

describe('PlusDatacenterAdapter DNS operations', () => {
  it('calls dumpzone, addzonerecord, editzonerecord and removezonerecord', async () => {
    const { adapter, call } = makeAdapter(async (fn) => {
      if (fn === 'dumpzone') {
        return {
          data: {
            zone: [
              { Line: 1, name: 'www', Type: 'A', address: '1.2.3.4', ttl: 300 },
              { line: '2', name: '@', type: 'MX', address: 'mail.example.dz', preference: 10 },
            ],
          },
        };
      }
      if (fn === 'addzonerecord') return { data: { result: 1, line: 7 } };
      return { data: { result: 1 } };
    });

    const records = await adapter.dumpZone('example.dz');
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({
      line: 1,
      name: 'www',
      type: 'A',
      value: '1.2.3.4',
      ttl: 300,
    });
    expect(records[1]).toMatchObject({
      line: 2,
      type: 'MX',
      priority: 10,
    });

    const record = { name: 'www', type: 'A', value: '1.2.3.4', ttl: 300 };
    const added = await adapter.addZoneRecord('example.dz', record);
    expect(added).toEqual({ line: 7 });
    await adapter.editZoneRecord('example.dz', 7, record);
    await adapter.removeZoneRecord('example.dz', 7);

    expect(call).toHaveBeenNthCalledWith(
      2,
      'addzonerecord',
      {
        zone: 'example.dz',
        name: 'www',
        type: 'A',
        class: 'IN',
        ttl: 300,
        address: '1.2.3.4',
      },
      { retryable: false },
    );
    expect(call).toHaveBeenNthCalledWith(
      3,
      'editzonerecord',
      {
        zone: 'example.dz',
        line: 7,
        name: 'www',
        type: 'A',
        class: 'IN',
        ttl: 300,
        address: '1.2.3.4',
      },
      { retryable: false },
    );
    expect(call).toHaveBeenNthCalledWith(
      4,
      'removezonerecord',
      { zone: 'example.dz', line: 7 },
      { retryable: false },
    );
  });
});

describe('PlusDatacenterAdapter usage', () => {
  it('reports disk and flat showbw bandwidth plus UAPI counts', async () => {
    const { adapter } = makeAdapter(async (fn, params) => {
      if (fn === 'accountsummary') {
        return {
          data: {
            acct: [
              {
                user: 'alice',
                domain: 'alice.example.dz',
                diskused: '1024',
                disklimit: '5120',
              },
            ],
          },
        };
      }
      if (fn === 'showbw') {
        return { data: { bandwidth: [{ user: 'alice', totalbytes: 1073741824 }] } };
      }
      if (fn === 'cpanel_uapi') {
        const module = params.cpanel_uapi_module;
        if (module === 'Email') {
          return { data: { status: 1, data: [{ email: 'a@alice.example.dz' }] } };
        }
        if (module === 'Mysql') {
          return { data: { status: 1, data: [{ database: 'alice_wp' }] } };
        }
        if (module === 'Domains') {
          return { data: { status: 1, data: [{ domain: 'alice.example.dz' }] } };
        }
      }
      return { data: {} };
    });

    const usage = await adapter.getUsage('alice', 'alice.example.dz');
    const metric = (name: string) => usage.metrics.find((entry) => entry.metric === name);

    expect(metric('disk_used_gb')).toMatchObject({ value: 1, available: true });
    expect(metric('disk_limit_gb')).toMatchObject({ value: 5, available: true });
    expect(metric('bandwidth_used_gb')).toMatchObject({ value: 1, available: true });
    expect(metric('mailbox_count')).toMatchObject({ value: 1, available: true });
    expect(metric('database_count')).toMatchObject({ value: 1, available: true });
    expect(metric('domain_count')).toMatchObject({ value: 1, available: true });
  });

  it('handles nested showbw acct containers and ignores other accounts', async () => {
    const { adapter } = makeAdapter(async (fn) => {
      if (fn === 'accountsummary') {
        return {
          data: { acct: [{ user: 'alice', domain: 'alice.example.dz', diskused: '0' }] },
        };
      }
      if (fn === 'showbw') {
        return {
          data: {
            bandwidth: [
              {
                acct: [
                  { user: 'alice', totalbytes: 536870912 },
                  { user: 'bob', totalbytes: 999999999999 },
                ],
              },
            ],
          },
        };
      }
      return { data: { status: 1, data: [] } };
    });

    const usage = await adapter.getUsage('alice', 'alice.example.dz');
    const bandwidth = usage.metrics.find((entry) => entry.metric === 'bandwidth_used_gb');
    expect(bandwidth).toMatchObject({ value: 0.5, available: true });
  });
});

describe('PlusDatacenterAdapter domain operations', () => {
  it('normalizes list_domains into HostingDomainInfo entries', async () => {
    const { adapter, call } = makeAdapter(async () => ({
      data: {
        status: 1,
        data: [
          {
            domain: 'blog.example.dz',
            type: 'addon',
            documentroot: '/public_html/blog',
            subdomain: 'blog',
            rootdomain: 'example.dz',
          },
          { domain: 'example.dz', type: 'primary', documentroot: '/public_html' },
        ],
      },
    }));

    const domains = await adapter.getDomains('alice');
    expect(domains).toHaveLength(2);
    expect(domains[0]).toMatchObject({
      domain: 'blog.example.dz',
      type: 'Addon',
      documentRoot: '/public_html/blog',
      subdomain: 'blog',
      rootDomain: 'example.dz',
    });
    expect(domains[1]).toMatchObject({
      domain: 'example.dz',
      type: 'Primary',
      documentRoot: '/public_html',
    });
    expect(call).toHaveBeenCalledWith('cpanel_uapi', expect.objectContaining({ cpanel_uapi_module: 'Domains', cpanel_uapi_function: 'list_domains' }), { retryable: false });
  });

  it('calls addaddondomain and deladdondomain', async () => {
    const { adapter, call } = makeAdapter(async (fn) => ({ data: { result: 1 } }));
    await adapter.addAddonDomain('alice', 'blog.example.dz', '/public_html/blog');
    await adapter.removeAddonDomain('alice', 'blog.example.dz');
    expect(call).toHaveBeenNthCalledWith(1, 'cpanel_uapi', expect.objectContaining({ cpanel_uapi_module: 'AddonDomain', cpanel_uapi_function: 'addaddondomain', domain: 'blog.example.dz', subdomain: '/public_html/blog' }), { retryable: false });
    expect(call).toHaveBeenNthCalledWith(2, 'cpanel_uapi', expect.objectContaining({ cpanel_uapi_module: 'AddonDomain', cpanel_uapi_function: 'deladdondomain', domain: 'blog.example.dz' }), { retryable: false });
  });

  it('calls addsubdomain, delsubdomain, listsubdomains and changedocroot', async () => {
    const { adapter, call } = makeAdapter(async () => ({ data: { result: 1 } }));
    await adapter.addSubdomain('alice', 'blog.example.dz', '/public_html/blog');
    await adapter.removeSubdomain('alice', 'blog.example.dz');
    await adapter.listSubdomains('alice');
    await adapter.changeSubdomainDocumentRoot('alice', 'blog.example.dz', '/new/root');
    expect(call).toHaveBeenNthCalledWith(1, 'cpanel_uapi', expect.objectContaining({ cpanel_uapi_module: 'SubDomain', cpanel_uapi_function: 'addsubdomain', domain: 'blog.example.dz', docroot: '/public_html/blog' }), { retryable: false });
    expect(call).toHaveBeenNthCalledWith(2, 'cpanel_uapi', expect.objectContaining({ cpanel_uapi_module: 'SubDomain', cpanel_uapi_function: 'delsubdomain', domain: 'blog.example.dz' }), { retryable: false });
    expect(call).toHaveBeenNthCalledWith(3, 'cpanel_uapi', expect.objectContaining({ cpanel_uapi_module: 'SubDomain', cpanel_uapi_function: 'listsubdomains' }), { retryable: false });
    expect(call).toHaveBeenNthCalledWith(4, 'cpanel_uapi', expect.objectContaining({ cpanel_uapi_module: 'SubDomain', cpanel_uapi_function: 'changedocroot', domain: 'blog.example.dz', docroot: '/new/root' }), { retryable: false });
  });
});

describe('PlusDatacenterAdapter email quota and disk operations', () => {
  it('calls edit_pop_quota', async () => {
    const { adapter, call } = makeAdapter(async () => ({ data: { result: 1 } }));
    await adapter.editMailboxQuota('alice', 'support@example.dz', 2048);
    expect(call).toHaveBeenCalledWith('cpanel_uapi', expect.objectContaining({ cpanel_uapi_module: 'Email', cpanel_uapi_function: 'edit_pop_quota', email: 'support@example.dz', quota: 2048 }), { retryable: false });
  });

  it('normalizes list_pops_with_disk into MailboxDiskInfo entries', async () => {
    const { adapter } = makeAdapter(async () => ({
      data: { status: 1, data: [{ email: 'a@example.dz', quota: '1024', used: '256', suspended: 0 }] },
    }));
    const mailboxes = await adapter.listMailboxesWithDisk('alice');
    expect(mailboxes).toHaveLength(1);
    expect(mailboxes[0]).toMatchObject({
      email: 'a@example.dz',
      localPart: 'a',
      domain: 'example.dz',
      quotaMb: 1024,
      usedMb: 256,
      suspended: false,
    });
  });
});

describe('PlusDatacenterAdapter database operations', () => {
  it('getDatabaseInfo reports found database and related users', async () => {
    const { adapter } = makeAdapter(async (fn, params) => {
      if (params.cpanel_uapi_function === 'list_databases') {
        return { data: { status: 1, data: [{ name: 'alice_wp' }] } };
      }
      if (params.cpanel_uapi_function === 'list_users') {
        return { data: { status: 1, data: [{ name: 'alice_u1', db: 'alice_wp' }] } };
      }
      return { data: {} };
    });
    const info = await adapter.getDatabaseInfo('alice', 'alice_wp');
    expect(info.found).toBe(true);
    expect(info.database).toMatchObject({ name: 'alice_wp' });
    expect(info.users).toHaveLength(1);
  });

  it('createDatabaseUser and deleteDatabaseUser call the right UAPI functions', async () => {
    const { adapter, call } = makeAdapter(async () => ({ data: { result: 1 } }));
    await adapter.createDatabaseUser('alice', 'alice_u2', 'Secret123!');
    await adapter.deleteDatabaseUser('alice', 'alice_u2');
    expect(call).toHaveBeenNthCalledWith(1, 'cpanel_uapi', expect.objectContaining({ cpanel_uapi_module: 'Mysql', cpanel_uapi_function: 'create_user', name: 'alice_u2', password: 'Secret123!' }), { retryable: false });
    expect(call).toHaveBeenNthCalledWith(2, 'cpanel_uapi', expect.objectContaining({ cpanel_uapi_module: 'Mysql', cpanel_uapi_function: 'delete_user', name: 'alice_u2' }), { retryable: false });
  });
});

describe('PlusDatacenterAdapter FTP homedir and quota operations', () => {
  it('calls set_homedir and set_quota', async () => {
    const { adapter, call } = makeAdapter(async () => ({ data: { result: 1 } }));
    await adapter.setFtpHomedir('alice', 'ftpuser', '/home/alice/public_ftp');
    await adapter.setFtpQuota('alice', 'ftpuser', 512);
    expect(call).toHaveBeenNthCalledWith(1, 'cpanel_uapi', expect.objectContaining({ cpanel_uapi_module: 'Ftp', cpanel_uapi_function: 'set_homedir', user: 'ftpuser', homedir: '/home/alice/public_ftp' }), { retryable: false });
    expect(call).toHaveBeenNthCalledWith(2, 'cpanel_uapi', expect.objectContaining({ cpanel_uapi_module: 'Ftp', cpanel_uapi_function: 'set_quota', user: 'ftpuser', quota: 512 }), { retryable: false });
  });
});

describe('PlusDatacenterAdapter SSL AutoSSL', () => {
  it('getSslInfo does not fall back to the first host when no domain matches', async () => {
    const { adapter } = makeAdapter(async () => ({
      data: { status: 1, data: [{ domains: ['other.example.dz'], certificate: { not_after: '2020-01-01' } }] },
    }));
    const ssl = await adapter.getSslInfo('alice', 'missing.example.dz');
    expect(ssl.installed).toBe(false);
    expect(ssl.status).toBe('Pending');
  });

  it('getAutoSslEnabled returns the renewal status', async () => {
    const { adapter } = makeAdapter(async () => ({
      data: { status: 1, data: { is_autossl_enabled: 1, has_problems: 0 } },
    }));
    expect(await adapter.getAutoSslEnabled('alice', 'example.dz')).toBe(true);
  });
});

describe('PlusDatacenterAdapter SSO app parameter', () => {
  it('sends app=phpMyAdmin for phpmyadmin target and asserts the URL', async () => {
    const { adapter, call } = makeAdapter(async () => ({
      data: { result: 1, url: 'https://whm.example.com:2083/cpsess123/login', cpanel_url: 'https://cpanel.example.dz:2083' },
    }));
    const url = await adapter.createSessionUrl('alice', 'phpmyadmin');
    expect(call).toHaveBeenCalledWith('create_user_session', expect.objectContaining({ user: 'alice', service: 'cpaneld', app: 'phpMyAdmin' }), { retryable: false });
    expect(url).toBe('https://cpanel.example.dz:2083');
  });
});

describe('PlusDatacenterAdapter JetBackup restore status and history', () => {
  it('getRestoreStatus maps queue item to RestoreStatusInfo', async () => {
    const { adapter } = makeAdapter(async () => ({ data: { id: 'job_1', status: 'processing', progress: 45 } }));
    const status = await adapter.getRestoreStatus('alice', 'job_1');
    expect(status.jobId).toBe('job_1');
    expect(status.status).toBe('processing');
    expect(status.progress).toBe(45);
  });

  it('listRestoreHistory maps queue items', async () => {
    const { adapter } = makeAdapter(async () => ({ data: { items: [{ id: 'job_1', status: 'completed', progress: 100 }] } }));
    const history = await adapter.listRestoreHistory('alice');
    expect(history).toHaveLength(1);
    expect(history[0].status).toBe('completed');
    expect(history[0].progress).toBe(100);
  });
});
