import { readFileSync, writeFileSync } from 'node:fs';

let content = readFileSync('scripts/migrate-from-json.mjs', 'utf8');

// Replace parseDate(...) with instantToDate(parseDate(...))
content = content.replace(/parseDate\(([^)]+)\)/g, 'instantToDate(parseDate($1))');

// Replace Temporal.Now.instant() with new Date()
content = content.replace(/Temporal\.Now\.instant\(\)/g, 'new Date()');

// Replace Temporal.Now.instant() in updatedAt fields
content = content.replace(/updatedAt: Temporal\.Now\.instant\(\)/g, 'updatedAt: new Date()');

writeFileSync('scripts/migrate-from-json.mjs', content);
console.log('Fixed all date conversions');