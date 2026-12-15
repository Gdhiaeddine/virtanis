import 'dotenv/config';
import { defineConfig as sqliteConfig } from '@prisma/orm-sqlite/config';
import { defineConfig as postgresConfig } from '@prisma/orm-postgres/config';
import { definePrismaConfig } from 'prisma/config';

const url = process.env['DATABASE_URL'] ?? './dev.db';
const isPostgres = /^postgres(ql)?:\/\//.test(url);

/**
 * The target follows `DATABASE_URL`, exactly like `src/prisma/db.ts`, so
 * `contract:emit`, `migration plan` and `db migrate` all act on the database
 * the process will actually use.
 *
 * Postgres emission is currently blocked by the contract itself: `contract.prisma`
 * types every timestamp with the SQLite codec alias `DatetimeTemporal`, which
 * the Postgres target cannot resolve. See MIGRATION.md → "Database target".
 */
export default definePrismaConfig({
  orm: (isPostgres ? postgresConfig : sqliteConfig)({
    contract: './src/prisma/contract.prisma',
    db: {
      connection: url,
    },
  }),
});
