#!/usr/bin/env node
/**
 * Rollback Helper - Generates compensating migration for a given migration
 * Usage: node scripts/rollback.mjs <migration-name-or-timestamp>
 */

import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MIGRATIONS_DIR = join(import.meta.dirname, '../migrations/app');
const REFS_FILE = join(MIGRATIONS_DIR, 'refs/db.json');

function getCurrentHash() {
  const refs = JSON.parse(readFileSync(REFS_FILE, 'utf8'));
  return refs.hash;
}

function findMigration(nameOrTimestamp) {
  const entries = readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter(d => d.isDirectory() && d.name !== 'refs' && d.name !== 'snapshots')
    .map(d => d.name)
    .sort();

  // Exact match
  let match = entries.find(e => e === nameOrTimestamp);
  if (match) return match;

  // Prefix match (timestamp prefix)
  match = entries.find(e => e.startsWith(nameOrTimestamp));
  if (match) return match;

  // Partial match
  match = entries.find(e => e.includes(nameOrTimestamp));
  return match;
}

function readMigrationOps(migrationName) {
  const migrationDir = join(MIGRATIONS_DIR, migrationName);
  const migrationFile = join(migrationDir, 'migration.ts');
  const content = readFileSync(migrationFile, 'utf8');

  // Parse operations from migration.ts
  // Look for this.recreateTable, this.addColumn, this.dropColumn, this.alterColumn, etc.
  const ops = [];

  const recreateTableRegex = /this\.recreateTable\(\(\s*{\s*tableName:\s*['"`](\w+)['"`]/g;
  const addColumnRegex = /this\.addColumn\(\(\s*{\s*tableName:\s*['"`](\w+)['"`][\s\S]*?columnName:\s*['"`](\w+)['"`]/g;
  const dropColumnRegex = /this\.dropColumn\(\(\s*{\s*tableName:\s*['"`](\w+)['"`][\s\S]*?columnName:\s*['"`](\w+)['"`]/g;
  const alterColumnRegex = /this\.alterColumn\(\(\s*{\s*tableName:\s*['"`](\w+)['"`][\s\S]*?columnName:\s*['"`](\w+)['"`]/g;

  let match;
  while ((match = recreateTableRegex.exec(content)) !== null) {
    ops.push({ type: 'recreateTable', table: match[1] });
  }
  while ((match = addColumnRegex.exec(content)) !== null) {
    ops.push({ type: 'addColumn', table: match[1], column: match[2] });
  }
  while ((match = dropColumnRegex.exec(content)) !== null) {
    ops.push({ type: 'dropColumn', table: match[1], column: match[2] });
  }
  while ((match = alterColumnRegex.exec(content)) !== null) {
    ops.push({ type: 'alterColumn', table: match[1], column: match[2] });
  }

  return ops;
}

function generateRollbackOps(ops) {
  // Reverse operations in reverse order
  const rollbackOps = [];

  for (const op of ops.reverse()) {
    switch (op.type) {
      case 'addColumn':
        rollbackOps.push(`  this.dropColumn({ tableName: '${op.table}', columnName: '${op.column}' })`);
        break;
      case 'dropColumn':
        rollbackOps.push(`  // Cannot automatically restore dropped column '${op.column}' on '${op.table}'`);
        rollbackOps.push(`  // Manual intervention required: add column back with original type and data`);
        break;
      case 'recreateTable':
        rollbackOps.push(`  // Table '${op.table}' was recreated`);
        rollbackOps.push(`  // To rollback: recreate with previous schema (check snapshot)`);
        break;
      case 'alterColumn':
        rollbackOps.push(`  // Column '${op.column}' on '${op.table}' was altered`);
        rollbackOps.push(`  // Manual intervention required: revert to previous type`);
        break;
    }
  }

  return rollbackOps;
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error('Usage: node scripts/rollback.mjs <migration-name-or-timestamp>');
    console.error('');
    console.error('Available migrations:');
    const entries = readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
      .filter(d => d.isDirectory() && d.name !== 'refs' && d.name !== 'snapshots')
      .map(d => d.name)
      .sort();
    entries.forEach(e => console.error(`  ${e}`));
    process.exit(1);
  }

  const migrationName = args[0];
  const found = findMigration(migrationName);

  if (!found) {
    console.error(`Migration not found: ${migrationName}`);
    process.exit(1);
  }

  console.log(`Analyzing migration: ${found}`);
  const ops = readMigrationOps(found);
  console.log(`Found ${ops.length} operations:`);
  ops.forEach(op => console.log(`  ${op.type}: ${op.table}${op.column ? '.' + op.column : ''}`));

  const rollbackOps = generateRollbackOps(ops);

  const timestamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const rollbackName = `${timestamp}_rollback_${found}`;
  const rollbackDir = join(MIGRATIONS_DIR, rollbackName);

  // Read current contract for from hash
  const currentHash = getCurrentHash();

  // Generate migration.ts template
  const template = `#!/usr/bin/env node
import type { Contract as End } from '../../snapshots/<TARGET_HASH>/contract';
import endContract from '../../snapshots/<TARGET_HASH>/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/${currentHash}/contract';
import startContract from '../../snapshots/${currentHash}/contract.json' with { type: 'json' };
import { Migration } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
${rollbackOps.join(',\n')}
    ];
  }
}
`;

  console.log(`\nRollback migration template generated:`);
  console.log(`  Name: ${rollbackName}`);
  console.log(`  From: ${currentHash}`);
  console.log(`  To:   <TARGET_HASH> (run 'prisma migration plan --from ${currentHash} --name ${rollbackName}' to get target)`);
  console.log(`\nNext steps:`);
  console.log(`  1. mkdir -p ${rollbackDir}`);
  console.log(`  2. Write template to ${join(rollbackDir, 'migration.ts')}`);
  console.log(`  3. Replace <TARGET_HASH> with actual target contract hash`);
  console.log(`  4. Run 'node ${join(rollbackDir, 'migration.ts')}' to self-emit`);
  console.log(`  5. Run 'prisma db migrate' to apply`);
}

main();