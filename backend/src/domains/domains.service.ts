import { BadRequestException, Injectable } from '@nestjs/common';
import { SUPPORTED_TLDS } from '../lib/hosting-plans.js';
import {
  BARE_NAME_REGEX,
  FULL_DOMAIN_REGEX,
  checkSingleDomain,
  DomainVerificationLevel,
} from '../lib/domain-check.js';
import type { IRegistrar } from '../lib/providers/registrar.interface.js';
import { checkAvailabilityViaRegistrar } from '../lib/domain-check.js';

@Injectable()
export class DomainsService {
  async check(
    domainParam: string,
    excludeParam: string,
    options: { registrar?: IRegistrar; providerId?: number } = {},
  ) {
    const raw = domainParam.trim().toLowerCase();

    // Optional TLDs to skip, e.g. "exclude=dz" (used by the home hero, which
    // can't verify .dz availability online).
    const excludedTlds = excludeParam.trim()
      ? excludeParam
          .trim()
          .toLowerCase()
          .split(',')
          .map((t) => (t.startsWith('.') ? t : `.${t}`))
          .filter(Boolean)
      : [];
    const tlds = SUPPORTED_TLDS.filter((tld) => !excludedTlds.includes(tld));

    if (!raw || raw.length > 253) {
      throw new BadRequestException(
        'Please enter a valid domain or name (e.g. mybrand or mybrand.dz).',
      );
    }

    // Choose the check function: registrar-confirmed when a registrar is
    // provided, otherwise RDAP/DNS fallback.
    const checkFn = async (domain: string) => {
      if (options.registrar) {
        return checkAvailabilityViaRegistrar(
          domain,
          options.registrar,
          options.providerId,
        );
      }
      return checkSingleDomain(domain);
    };

    // Case 1: Bare brand/name without TLD (e.g. "virtanis") -> check all supported TLDs
    if (!raw.includes('.')) {
      if (!BARE_NAME_REGEX.test(raw)) {
        throw new BadRequestException(
          'Please enter a valid name using letters, numbers, or hyphens.',
        );
      }

      const checkedTlDs = tlds.length > 0 ? tlds : SUPPORTED_TLDS;
      const results = await Promise.all(
        checkedTlDs.map((tld) => checkFn(`${raw}${tld}`)),
      );

      const firstAvailable =
        results.find((r) => r.status === 'available') ?? results[0];
      const alternatives = results.filter(
        (r) => r.domain !== firstAvailable.domain,
      );

      return {
        queryType: 'name' as const,
        primary: firstAvailable,
        alternatives,
        results,
      };
    }

    // Case 2: Full domain with TLD (e.g. "virtanis.com")
    if (!FULL_DOMAIN_REGEX.test(raw)) {
      throw new BadRequestException(
        'Please enter a valid domain name (e.g. mybrand.dz).',
      );
    }

    const baseName = raw.replace(/\.[a-z0-9-]+$/i, '');
    const otherTlds = tlds.filter((tld) => `${baseName}${tld}` !== raw);

    const [primary, ...alternatives] = await Promise.all([
      checkFn(raw),
      ...otherTlds.map((tld) => checkFn(`${baseName}${tld}`)),
    ]);

    return {
      queryType: 'domain' as const,
      primary,
      alternatives,
      results: [primary, ...alternatives],
    };
  }
}
