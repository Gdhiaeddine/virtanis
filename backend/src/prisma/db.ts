import 'dotenv/config';
import sqlite, { type SqliteClient } from '@prisma/orm-sqlite/runtime';
import { contractFromJson } from '@prisma/orm-sqlite/static';
import type { Contract } from './contract.d.js';
import contractJson from './contract.json' with { type: 'json' };

export const contract = contractFromJson<Contract>(contractJson);

// The annotation keeps declaration emit portable: the factory's inferred type
// names an internal collection-class type that is not exported.
export const db: SqliteClient<Contract> = sqlite({
  contract,
  path: process.env['DATABASE_URL']!,
});
