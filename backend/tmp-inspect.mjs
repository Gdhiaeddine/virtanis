import { readFileSync } from 'node:fs';

const admin = JSON.parse(
  readFileSync('.data.backup/migration-1797261847673/virtanis-admin.json', 'utf8'),
);

for (const [key, value] of Object.entries(admin)) {
  if (Array.isArray(value)) {
    console.log(key, '=', value.length, 'rows; keys:', Object.keys(value[0] ?? {}).join(', '));
  } else {
    console.log(key, '=', typeof value);
  }
}
