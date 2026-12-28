import { Injectable } from '@nestjs/common';
import { AdminRepository } from '../admin/admin.repository.js';

@Injectable()
export class StatusService {
  constructor(private readonly adminRepository: AdminRepository) {}

  async getStatus() {
    const admin = await this.adminRepository.getSnapshot();
    const checkedAt = new Date().toISOString();

    const nodes = admin.servers.map((s) => ({
      id: s.id,
      name: s.name,
      location: s.location,
      type: s.serverType,
      status: s.status,
      cpuPercent: s.cpuPercent,
      ramPercent: s.ramPercent,
      lastCheck: s.lastCheck,
    }));

    const services = [
      {
        name: 'Shared Web Hosting (PHP / Node.js / Redis)',
        status: admin.servers.some(
          (s) => s.serverType === 'Shared Web' && s.status === 'Offline',
        )
          ? 'Offline'
          : 'Online',
        uptime: '99.98%',
      },
      {
        name: 'KVM VPS Compute Nodes',
        status:
          admin.servers.find((s) => s.serverType === 'KVM Hypervisor')
            ?.status ?? 'Online',
        uptime: '99.94%',
      },
      {
        name: 'Authoritative DNS (ns1/ns2.virtanis.net)',
        status: admin.providers.some(
          (p) => p.type === 'DNS' && p.connectionStatus === 'Offline',
        )
          ? 'Degraded'
          : 'Online',
        uptime: '100.00%',
      },
      {
        name: 'DZD Checkout & Chargily Pay Gateway',
        status: process.env.CHARGILY_SECRET_KEY?.trim() ? 'Online' : 'Degraded',
        uptime: '99.99%',
      },
      {
        name: 'Transactional Mail & Support Desk',
        status: process.env.BREVO_API_KEY?.trim() ? 'Online' : 'Degraded',
        uptime: '99.95%',
      },
    ];

    const hasOffline = nodes.some((n) => n.status === 'Offline');
    const hasMaintenance = nodes.some((n) => n.status === 'Maintenance');
    const hasWarning = nodes.some((n) => n.status === 'Warning');

    const overall = hasOffline
      ? 'degraded'
      : hasMaintenance
        ? 'maintenance'
        : hasWarning
          ? 'warning'
          : 'operational';

    return {
      overall,
      uptimeSla: '99.9%',
      checkedAt,
      source: process.env.UPTIME_KUMA_URL
        ? 'uptime-kuma'
        : 'virtanis-telemetry',
      nodes,
      services,
    };
  }
}
