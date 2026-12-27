import { z } from 'zod';

/** Input for checking domain availability. */
export const DomainAvailabilityCheckSchema = z.object({
  domain: z.string().min(1).max(253),
  excludeTlds: z.array(z.string()).optional(),
});

export type DomainAvailabilityCheckInput = z.infer<
  typeof DomainAvailabilityCheckSchema
>;

/** Input for domain registration. */
export const DomainRegistrationSchema = z.object({
  domain: z.string().min(1).max(253),
  years: z.number().int().min(1).max(10).default(1),
  registrantName: z.string().min(1),
  registrantEmail: z.string().email(),
  registrantPhone: z.string().min(1),
  organization: z.string().optional(),
  adminEmail: z.string().email().optional(),
  techEmail: z.string().email().optional(),
  nameservers: z.array(z.string()).optional(),
  usingVirtanisNs: z.boolean().default(true),
  idempotencyKey: z.string().optional(),
});

export type DomainRegistrationInput = z.infer<
  typeof DomainRegistrationSchema
>;

/** Input for domain renewal. */
export const DomainRenewalSchema = z.object({
  domainId: z.string().uuid(),
  years: z.number().int().min(1).max(10).default(1),
  idempotencyKey: z.string().optional(),
});

export type DomainRenewalInput = z.infer<typeof DomainRenewalSchema>;

/** Input for domain transfer-in. */
export const DomainTransferInSchema = z.object({
  domain: z.string().min(1).max(253),
  authCode: z.string().min(1),
  registrantName: z.string().min(1),
  registrantEmail: z.string().email(),
  idempotencyKey: z.string().optional(),
});

export type DomainTransferInInput = z.infer<typeof DomainTransferInSchema>;

/** Input for domain cancellation. */
export const DomainCancellationSchema = z.object({
  domainId: z.string().uuid(),
  reason: z.string().min(1),
});

export type DomainCancellationInput = z.infer<
  typeof DomainCancellationSchema
>;

/** Input for domain transfer-out. */
export const DomainTransferOutSchema = z.object({
  domainId: z.string().uuid(),
  authCode: z.string().min(1),
  reason: z.string().optional(),
});

export type DomainTransferOutInput = z.infer<
  typeof DomainTransferOutSchema
>;

/** Input for updating domain nameservers. */
export const DomainNameserverUpdateSchema = z.object({
  domainId: z.string().uuid(),
  nameservers: z.array(z.string()).min(2),
  usingVirtanisNs: z.boolean().default(true),
});

export type DomainNameserverUpdateInput = z.infer<
  typeof DomainNameserverUpdateSchema
>;

/** Input for updating domain contacts. */
export const DomainContactsUpdateSchema = z.object({
  domainId: z.string().uuid(),
  contacts: z.object({
    registrantName: z.string().min(1),
    registrantEmail: z.string().email(),
    registrantPhone: z.string().min(1),
    organization: z.string().optional(),
    adminEmail: z.string().email().optional(),
    techEmail: z.string().email().optional(),
  }),
});

export type DomainContactsUpdateInput = z.infer<
  typeof DomainContactsUpdateSchema
>;
