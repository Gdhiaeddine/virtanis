import { readFileSync, writeFileSync } from 'node:fs';

let content = readFileSync('scripts/migrate-from-json.mjs', 'utf8');

// Replace parseDate(...) with instantToDate(parseDate(...)) but not in function definition
// Match parseDate(...) where it's not preceded by "function "
content = content.replace(/(?!function\s+)parseDate\(([^)]+)\)/g, 'instantToDate(parseDate($1))');

// Replace Temporal.Now.instant() with new Date()
content = content.replace(/Temporal\.Now\.instant\(\)/g, 'new Date()');

writeFileSync('scripts/migrate-from-json.mjs', content);
console.log('Fixed all date conversions');