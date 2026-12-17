import { Injectable, NotFoundException } from '@nestjs/common';
import { Temporal } from 'temporal-polyfill';
import { PrismaService } from '../../prisma/prisma.service.js';
import { encryptTotpSecret, decryptTotpSecret } from '../../auth/totp.js';
import { getAuthSecret } from '../../auth/session.js';

export interface ProviderCredentialInput {
  providerId: number;
  name: string; // 'api_key', 'api_secret', 'username', 'password', 'token'
  value: string; // Plaintext value to encrypt
  description?: string;
  expiresAt?: Date | string;
}

export interface ProviderCredentialRecord {
  id: number;
  providerId: number;
  name: string;
  valueEncrypted: string;
  description: string | null;
  isActive: boolean;
  expiresAt: Temporal.Instant | null;
  createdAt: Temporal.Instant;
  updatedAt: Date;
}

@Injectable()
export class ProviderCredentialService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Encrypt a plaintext credential value using AES-256-GCM
   */
  private encrypt(value: string): string {
    return encryptTotpSecret(value, getAuthSecret());
  }

  /**
   * Decrypt an encrypted credential value
   */
  private decrypt(encrypted: string): string | null {
    return decryptTotpSecret(encrypted, getAuthSecret());
  }

  /**
   * Create or update a provider credential (encrypts the value)
   */
  async upsert(input: ProviderCredentialInput): Promise<ProviderCredentialRecord> {
    const encryptedValue = this.encrypt(input.value);
    const expiresAt = input.expiresAt
      ? Temporal.Instant.from(new Date(input.expiresAt).toISOString())
      : null;

    const existing = await this.prisma.orm.ProviderCredential.where({
      providerId: input.providerId,
      name: input.name,
    }).first();

    if (existing) {
      const updated = await this.prisma.orm.ProviderCredential.where({ id: existing.id }).update({
        valueEncrypted: encryptedValue,
        description: input.description ?? null,
        isActive: true,
        expiresAt,
      });
      if (!updated) {
        throw new NotFoundException('Credential not found after update');
      }
      return updated;
    }

    return this.prisma.orm.ProviderCredential.create({
      providerId: input.providerId,
      name: input.name,
      valueEncrypted: encryptedValue,
      description: input.description ?? null,
      isActive: true,
      expiresAt,
    });
  }

  /**
   * Get a decrypted credential value by provider ID and name
   */
  async getDecrypted(providerId: number, name: string): Promise<string | null> {
    const cred = await this.prisma.orm.ProviderCredential.where({
      providerId,
      name,
    }).first();

    if (!cred || !cred.isActive) return null;
    if (cred.expiresAt && Number(cred.expiresAt.epochMilliseconds) < Date.now()) return null;

    return this.decrypt(cred.valueEncrypted);
  }

  /**
   * Get all credentials for a provider (decrypted)
   */
  async getAllDecrypted(providerId: number): Promise<Record<string, string>> {
    const creds = await this.prisma.orm.ProviderCredential.where({
      providerId,
      isActive: true,
    }).all();

    const result: Record<string, string> = {};
    for (const cred of creds) {
      if (cred.expiresAt && Number(cred.expiresAt.epochMilliseconds) < Date.now()) continue;
      const decrypted = this.decrypt(cred.valueEncrypted);
      if (decrypted) result[cred.name] = decrypted;
    }
    return result;
  }

  /**
   * Get a credential record (encrypted) by ID
   */
  async getById(id: number): Promise<ProviderCredentialRecord | null> {
    return this.prisma.orm.ProviderCredential.where({ id }).first();
  }

  /**
   * List all credentials for a provider (encrypted values)
   */
  async list(providerId: number): Promise<ProviderCredentialRecord[]> {
    return this.prisma.orm.ProviderCredential.where({ providerId }).all();
  }

  /**
   * Delete a credential
   */
  async delete(providerId: number, name: string): Promise<void> {
    await this.prisma.orm.ProviderCredential.where({
      providerId,
      name,
    }).delete();
  }

  /**
   * Toggle active status
   */
  async toggleActive(
    providerId: number,
    name: string,
    isActive: boolean,
  ): Promise<ProviderCredentialRecord> {
    const cred = await this.prisma.orm.ProviderCredential.where({
      providerId,
      name,
    }).first();
    if (!cred) throw new NotFoundException('Credential not found');

    await this.prisma.orm.ProviderCredential.where({ id: cred.id }).update({ isActive });

    const found = await this.prisma.orm.ProviderCredential.where({ id: cred.id }).first();
    if (!found) {
      throw new NotFoundException('Credential not found after update');
    }
    return found;
  }
}
