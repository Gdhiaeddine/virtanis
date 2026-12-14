import { readFileSync, writeFileSync } from 'node:fs';

const content = readFileSync('src/prisma/contract.prisma', 'utf8');

// Revert DatetimeTemporal @updatedAt back to temporal.UpdatedAt
const result = content.replace(/DatetimeTemporal @updatedAt/g, 'temporal.UpdatedAt');

writeFileSync('src/prisma/contract.prisma', result);
console.log('Reverted DatetimeTemporal @updatedAt -> temporal.UpdatedAt');