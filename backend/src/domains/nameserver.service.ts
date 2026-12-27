import dns from 'node:dns/promises';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { Temporal } from 'temporal-polyfill';

import { PrismaService } from '../prisma/prisma.service.js';
import { REGISTRAR } from '../lib/providers/registrars.module.js';
import { RegistrarSelectionService } from '../lib/providers/registrar-selection.service.js';
import { Inject } from '@nestjs/common';
import type { IRegistrar } from '../lib/providers/registrar.interface.js';
import { formatErrorForLog } from '../common/log-sanitizer.js';

const VIRTANIS_NAMESERVERS = ['ns1.virtanis.net', 'ns2.virtanis.net'] as string[];

function toInstant(value: Date | number): Temporal.Instant {
  const ms = value instanceof Date ? value.getTime() : value;
  return Temporal.Instant.fromEpochMilliseconds(ms);
}

/**
 * Result of checking nameserver resolution for a domain.
 */
export interface NameserverResolutionCheck {
  nameserver: string;
  resolved: boolean;
  ipAddresses: string[];
  error: string | null;
}

/**
 * Result of checking nameserver redundancy.
 */
export interface NameserverRedundancyCheck {
  redundant: boolean;
  details: string[];
}

/**
 * Nameserver service.
 *
 * Handles configuration and verification of private nameservers
 * (ns1.virtanis.net, ns2.virtanis.net) at the registrar, including
 * glue record management and resolution verification.
 */
@Injectable()
export class NameserverService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REGISTRAR) private readonly registrar: IRegistrar,
    private readonly registrarSelection: RegistrarSelectionService,
  ) {}

  /**
   * Returns the configured Virtanis private nameservers.
   */
  getVirtanisNameservers(): string[] {
    return [...VIRTANIS_NAMESERVERS];
  }

  /**
   * Checks whether the configured registrar supports nameserver/glue
   * configuration. Returns true only if the registrar is online, healthy,
   * not in maintenance, and advertises setNameservers capability.
   */
  async isNameserverSupported(): Promise<{
    supported: boolean;
    registrarName: string | null;
    reason: string | null;
  }> {
    let registrarProvider: any;
    try {
      registrarProvider = await this.registrarSelection.selectRegistrar();
    } catch {
      return {
        supported: false,
        registrarName: null,
        reason: 'No registrar is available for nameserver operations.',
      };
    }

    if (!this.registrar.capabilities.setNameservers) {
      return {
        supported: false,
        registrarName: registrarProvider.name,
        reason: 'The configured registrar does not support nameserver configuration.',
      };
    }

    return {
      supported: true,
      registrarName: registrarProvider.name,
      reason: null,
    };
  }

  /**
   * Configures private nameservers (ns1.virtanis.net, ns2.virtanis.net)
   * at the registrar, including glue record creation.
   *
   * Steps:
   * 1. Verify the registrar supports nameserver configuration
   * 2. Set nameservers at the registrar via IRegistrar.setNameservers()
   * 3. Store/create NameserverGlue records for each nameserver
   * 4. Verify nameserver resolution
   */
  async configurePrivateNameservers(
    registrarId?: number,
    ipAddresses?: string[],
  ): Promise<{
    supported: boolean;
    registrarName: string | null;
    nameservers: string[];
    glueRecords: Array<{ hostname: string; ipAddress: string; verified: boolean }>;
    resolution: NameserverResolutionCheck[];
    redundancy: NameserverRedundancyCheck;
    message: string;
  }> {
    const ips = ipAddresses ?? ['192.0.2.10', '192.0.2.11']; // documentation IPs (RFC 5737)

    // 1. Select registrar explicitly
    let registrarProvider: any;
    try {
      registrarProvider = await this.registrarSelection.selectRegistrar({
        providerId: registrarId,
      });
    } catch {
      throw new BadRequestException(
        'No registrar is available for nameserver configuration.',
      );
    }

    // 2. Check capability
    if (!this.registrar.capabilities.setNameservers) {
      throw new BadRequestException(
        'The configured registrar does not support nameserver configuration.',
      );
    }

    // 3. Set nameservers at the registrar for a placeholder domain
    //    (glue records are registrar-level, not per-domain)
    let setNsResult: any;
    try {
      setNsResult = await this.registrar.setNameservers(registrarProvider.id, {
        registrarDomainId: '',
        domain: 'virtanis.net',
        nameservers: VIRTANIS_NAMESERVERS,
      });
    } catch (error) {
      throw new BadRequestException(
        `Failed to configure nameservers at registrar: ${formatErrorForLog(error)}`,
      );
    }

    // 4. Create/update NameserverGlue records
    const glueRecords: Array<{ hostname: string; ipAddress: string; verified: boolean }> = [];
    for (let i = 0; i < VIRTANIS_NAMESERVERS.length; i++) {
      const hostname = VIRTANIS_NAMESERVERS[i];
      const ip = ips[i] ?? '192.0.2.10';

      const existing = await this.prisma.orm.NameserverGlue.where({
        registrarId: registrarProvider.id,
        hostname,
      }).first();

      if (existing) {
        await this.prisma.orm.NameserverGlue.where({ id: existing.id }).update({
          ipAddress: ip,
          isActive: true,
          verificationStatus: 'pending',
          updatedAt: new Date(),
        });
        glueRecords.push({
          hostname,
          ipAddress: ip,
          verified: existing.verificationStatus === 'verified',
        });
      } else {
        await this.prisma.orm.NameserverGlue.create({
          registrarId: registrarProvider.id,
          hostname,
          ipAddress: ip,
          isActive: true,
          verificationStatus: 'pending',
          createdAt: toInstant(new Date()),
        } as any);
        glueRecords.push({ hostname, ipAddress: ip, verified: false });
      }
    }

    // 5. Verify nameserver resolution
    const resolution = await this.verifyNameserverResolution(VIRTANIS_NAMESERVERS);

    // 6. Update verification status
    for (const record of glueRecords) {
      const check = resolution.find((r) => r.nameserver === record.hostname);
      await this.prisma.orm.NameserverGlue.where({
        registrarId: registrarProvider.id,
        hostname: record.hostname,
      }).update({
        verificationStatus: check?.resolved ? 'verified' : 'failed',
        lastVerificationError: check?.error ?? null,
        verifiedAt: check?.resolved ? toInstant(new Date()) : null,
        updatedAt: new Date(),
      });
      record.verified = check?.resolved ?? false;
    }

    // 7. Check redundancy
    const redundancy = this.checkNameserverRedundancy(resolution);

    const allVerified = resolution.every((r) => r.resolved);
    return {
      supported: true,
      registrarName: registrarProvider.name,
      nameservers: VIRTANIS_NAMESERVERS,
      glueRecords,
      resolution,
      redundancy,
      message: allVerified
        ? 'Private nameservers configured and verified successfully.'
        : 'Private nameservers configured but verification incomplete. Check resolution.',
    };
  }

  /**
   * Verifies that each nameserver resolves to an IP address via DNS.
   */
  async verifyNameserverResolution(
    nameservers: string[],
  ): Promise<NameserverResolutionCheck[]> {
    const results: NameserverResolutionCheck[] = [];

    for (const ns of nameservers) {
      try {
        const records = await dns.resolve4(ns);
        const ipAddresses = Array.isArray(records) ? records : [records];
        results.push({
          nameserver: ns,
          resolved: ipAddresses.length > 0,
          ipAddresses: ipAddresses.map(String),
          error: null,
        });
      } catch (error) {
        results.push({
          nameserver: ns,
          resolved: false,
          ipAddresses: [],
          error: error instanceof Error ? error.message : 'Resolution failed',
        });
      }
    }

    return results;
  }

  /**
   * Checks nameserver redundancy - ensures both nameservers resolve from
   * different IP addresses (indicating different networks/locations).
   */
  checkNameserverRedundancy(
    resolution: NameserverResolutionCheck[],
  ): NameserverRedundancyCheck {
    const details: string[] = [];
    let redundant = true;

    const resolved = resolution.filter((r) => r.resolved);
    if (resolved.length < 2) {
      redundant = false;
      details.push(
        'Fewer than 2 nameservers resolve; redundancy not achieved.',
      );
    } else {
      const ips = new Set<string>();
      for (const r of resolved) {
        for (const ip of r.ipAddresses) {
          ips.add(ip);
        }
      }
      if (ips.size < 2) {
        redundant = false;
        details.push(
          'All resolving nameservers share the same IP address; no network redundancy.',
        );
      } else {
        details.push(
          `${resolved.length} nameserver(s) resolve from ${ips.size} distinct IP address(es); redundancy achieved.`,
        );
      }
    }

    for (const r of resolution) {
      if (!r.resolved) {
        details.push(`${r.nameserver} did not resolve: ${r.error ?? 'unknown error'}`);
      }
    }

    return { redundant, details };
  }

  /**
   * Gets the current glue records and verification status for a registrar.
   */
  async getGlueRecords(registrarId?: number): Promise<{
    registrarName: string | null;
    records: Array<{
      hostname: string;
      ipAddress: string;
      isActive: boolean;
      verificationStatus: string;
      verifiedAt: Date | null;
      lastVerificationError: string | null;
    }>;
  }> {
    let registrarProvider: any;
    try {
      registrarProvider = await this.registrarSelection.selectRegistrar({
        providerId: registrarId,
      });
    } catch {
      return { registrarName: null, records: [] };
    }

    const records = await this.prisma.orm.NameserverGlue.where({
      registrarId: registrarProvider.id,
    }).all();

    return {
      registrarName: registrarProvider.name,
      records: records.map((r: any) => ({
        hostname: r.hostname,
        ipAddress: r.ipAddress,
        isActive: r.isActive,
        verificationStatus: r.verificationStatus,
        verifiedAt: r.verifiedAt,
        lastVerificationError: r.lastVerificationError,
      })),
    };
  }
}
