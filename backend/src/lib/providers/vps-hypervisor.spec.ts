import { afterEach, describe, expect, it, vi } from 'vitest';
import { HetznerVpsAdapter } from './hetzner-vps.adapter.js';

describe('HetznerVpsAdapter', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('reports all capabilities disabled when token is empty', () => {
    const adapter = new HetznerVpsAdapter('');
    expect(adapter.isConfigured).toBe(false);
    expect(adapter.capabilities.create).toBe(false);
    expect(adapter.capabilities.power).toBe(false);
    expect(adapter.capabilities.console).toBe(false);
  });

  it('supports create, power, reinstall, sync, console, and delete against Hetzner API', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/servers') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            server: {
              id: 98765,
              name: 'vps1.atlas.dz',
              public_net: { ipv4: { ip: '95.216.10.20' } },
              datacenter: { location: { name: 'fsn1' } },
            },
          }),
          { status: 201 },
        );
      }
      if (url.endsWith('/servers/98765') && init?.method === 'GET') {
        return new Response(
          JSON.stringify({
            server: {
              id: 98765,
              status: 'running',
              public_net: { ipv4: { ip: '95.216.10.20' } },
              datacenter: { location: { name: 'fsn1' } },
              server_type: { cores: 4, memory: 8, disk: 80 },
            },
          }),
          { status: 200 },
        );
      }
      if (url.endsWith('/actions/request_console')) {
        return new Response(
          JSON.stringify({ wss_url: 'wss://console.hetzner.cloud/123' }),
          { status: 201 },
        );
      }
      if (url.endsWith('/servers/98765') && init?.method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify({ action: { id: 1 } }), { status: 201 });
    });
    globalThis.fetch = fetchMock as any;

    const adapter = new HetznerVpsAdapter('hetzner_test_token');
    expect(adapter.isConfigured).toBe(true);

    const created = await adapter.provisionInstance(1, {
      planId: 'vps-pro',
      hostname: 'vps1.atlas.dz',
    });
    expect(created.vmId).toBe('98765');
    expect(created.publicIp).toBe('95.216.10.20');

    await adapter.executePower(1, '98765', 'restart');
    await adapter.reinstallOs(1, '98765', 'Debian 12 Bookworm');
    const synced = await adapter.syncInstance(1, '98765');
    expect(synced.powerState).toBe('Running');
    expect(synced.vcpu).toBe(4);

    const consoleUrl = await adapter.generateConsoleUrl(1, '98765');
    expect(consoleUrl).toBe('wss://console.hetzner.cloud/123');

    await adapter.deleteInstance(1, '98765');
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });
});
