import { readFileSync } from 'node:fs';

const src = readFileSync('src/prisma/contract.prisma', 'utf8');

const names = process.argv.slice(2);
if (names.length === 0) {
  for (const m of src.matchAll(/^model (\w+) \{/gm)) console.log(m[1]);
  process.exit(0);
}

for (const name of names) {
  const re = new RegExp(`^model ${name} \\{([\\s\\S]*?)^\\}`, 'm');
  const m = src.match(re);
  if (!m) {
    console.log(`### ${name}: NOT FOUND`);
    continue;
  }
  console.log(`### ${name}`);
  for (const line of m[1].split('\n')) {
    const t = line.trim();
    if (!t) continue;
    console.log('  ' + t.replace(/\s+/g, ' '));
  }
  console.log();
}
