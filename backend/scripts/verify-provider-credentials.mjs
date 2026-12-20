#!/usr/bin/env node
/**
 * Verifier for: "Encrypt provider API credentials at rest".
 *
 * Checks, against the real SQLite database schema and the real Prisma client
 * (on a throwaway copy of the database), that:
 *   1. ProviderCredential stores credentials only in `valueEncrypted`.
 *   2. ProviderCredentialService encrypts on write and decrypts on read.
 *   3. The persisted ciphertext is a 3-part AES-256-GCM payload, never the
 *      plaintext, and re-encryption on update produces a new payload.
 *   4. Every provider adapter reads credentials from the database via
 *      ProviderCredentialService, with env vars only as a fallback.
 *   5. Provider secrets are redacted at every log boundary (Pino, HTTP error
 *      filter, queue/DLQ logging) and never included in log output.
 *   6. The real dev database has no plaintext credential columns or rows.
 *
 * Run: pnpm build && node scripts/verify-provider-credentials.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const here = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(here, '..');
const srcDir = path.join(backendDir, 'src');
const distDir = path.join(backendDir, 'dist');

let failures = 0;
function check(label, condition, detail = '') {
  if (condition) {
    console.log(`  PASS  ${label}`);
  } else {
    failures += 1;
    console.error(`  FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

function read(file) {
  return fs.readFileSync(path.join(srcDir, file), 'utf8');
}

const CIPHERTEXT_RE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

function parseDatabaseUrl() {
  const env = fs.readFileSync(path.join(backendDir, '.env'), 'utf8');
  const match = env.match(/^DATABASE_URL\s*=\s*"?([^"\r\n]+)"?/m);
  const raw = match?.[1]?.trim() ?? './dev.db';
  return path.resolve(backendDir, raw);
}

// ---------------------------------------------------------------- static ----
console.log('\nSchema & wiring');
const contract = read('prisma/contract.prisma');
const model = contract.match(/model ProviderCredential \{([\s\S]*?)\n\}/)?.[0] ?? '';
check('contract.prisma defines model ProviderCredential', Boolean(model));
check('ProviderCredential persists ciphertext in valueEncrypted', /\bvalueEncrypted\s+String\b/.test(model));
check(
  'ProviderCredential has no plaintext `value` column',
  !/^\s*value\s+String\b/m.test(model),
);

const adapters = {
  'lib/providers/hosting-panel.ts': /credentialService\.getAllDecrypted\(providerId\)/,
  'lib/providers/dns-provider.ts': /credentialService\.getAllDecrypted\(providerId\)/,
  'lib/providers/vps-hypervisor.ts': /credentialService\.getAllDecrypted\(providerId\)/,
};
for (const [file, re] of Object.entries(adapters)) {
  const source = read(file);
  check(`${path.basename(file)} fetches credentials from the credential service`, re.test(source));
  check(
    `${path.basename(file)} falls back to env vars only after the DB lookup`,
    source.indexOf('getAllDecrypted(providerId)') < source.indexOf('process.env.', source.indexOf('getAllDecrypted(providerId)')),
  );
}

const providersModule = read('lib/providers/providers.module.ts');
check(
  'providers.module.ts registers ProviderCredentialService internally',
  /providers:\s*\[[^\]]*ProviderCredentialService/.test(providersModule),
);
check(
  'providers.module.ts injects ProviderCredentialService into every factory',
  (providersModule.match(/inject:\s*\[ProviderCredentialService\]/g) ?? []).length >= 3,
);

// --------------------------------------------------- access restriction ----
console.log('\nAccess restriction');

function sourceFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) sourceFiles(full, out);
    else if (entry.name.endsWith('.ts')) out.push(full);
  }
  return out;
}

const providersDir = path.join(srcDir, 'lib', 'providers');
const prismaDir = path.join(srcDir, 'prisma');
const allSources = sourceFiles(srcDir);

// 1. Decryption is private to the provider adapter layer: no application code
//    outside lib/providers can inject the service or call decrypt methods.
const outsideProviders = allSources.filter(
  (f) =>
    !f.startsWith(providersDir + path.sep) &&
    !f.startsWith(prismaDir + path.sep) &&
    !f.endsWith('.spec.ts'),
);
const secretCallers = outsideProviders.filter((f) =>
  /ProviderCredentialService|provider-credential\.service|getDecrypted\(|getAllDecrypted\(/.test(
    fs.readFileSync(f, 'utf8'),
  ),
);
check(
  'decrypted credentials are only reachable from the provider adapter layer',
  secretCallers.length === 0,
  secretCallers.map((f) => path.relative(srcDir, f)).join(', '),
);

// 2. ProviderCredentialService is not exported to other Nest modules.
check(
  'ProvidersModule does not export ProviderCredentialService',
  !/exports:\s*\[[^\]]*ProviderCredentialService/.test(providersModule),
);

// 3. No HTTP controller exposes credentials, ciphertext, or provider secrets.
const controllers = allSources.filter((f) => f.endsWith('.controller.ts'));
const leakyControllers = controllers.filter((f) =>
  /ProviderCredential|getDecrypted|getAllDecrypted|valueEncrypted|maskedSecret/.test(
    fs.readFileSync(f, 'utf8'),
  ),
);
check(
  'no HTTP controller exposes provider credentials or secrets',
  leakyControllers.length === 0,
  leakyControllers.map((f) => path.relative(srcDir, f)).join(', '),
);

// 4. Admin API requires a session + staff role on every route, and actions are
//    RBAC-checked. `provider.test` is restricted to admin/super_admin.
const adminController = read('admin/admin.controller.ts');
const adminRoutes = (adminController.match(/@(?:Get|Post|Put|Patch|Delete)\(/g) ?? []).length;
const adminSessionChecks = (
  adminController.match(/requireSession\(token\)|@CurrentUser\(\)/g) ?? []
).length;
const adminRoleChecks = (adminController.match(/isAdminRole\(session\.role\)/g) ?? []).length;
check(
  'every AdminController route checks both session and staff role',
  adminRoutes > 0 && adminSessionChecks >= adminRoutes && adminRoleChecks >= adminRoutes,
  `${adminRoutes} route(s), ${adminSessionChecks} session check(s), ${adminRoleChecks} role check(s)`,
);
check(
  'AdminService.executeAction enforces per-action RBAC',
  /canPerformAdminAction\(session\.role, body\.action\)/.test(read('admin/admin.service.ts')),
);

const { canPerformAdminAction } = await import(
  new URL('../../shared/dist/rbac.js', import.meta.url).href
);
check(
  'non-admin staff and customers cannot run privileged provider actions',
  ['customer', 'support_agent', 'billing', 'tech_support'].every(
    (role) => canPerformAdminAction(role, 'provider.test') === false,
  ),
);
check(
  'only admin/super_admin can run privileged provider actions',
  ['admin', 'super_admin'].every((role) => canPerformAdminAction(role, 'provider.test') === true),
);

// 5. Provider configuration shown in the admin snapshot is masked only.
const adminRepository = read('admin/admin.repository.ts');
check(
  'admin snapshot maps provider maskedSecret, never ciphertext/plaintext',
  /maskedSecret:/.test(adminRepository) &&
    !/valueEncrypted/.test(adminRepository) &&
    !/apiKey|apiSecret|tokenSecret/.test(adminRepository),
);

// 6. Credentials are never logged or interpolated into error messages.
const providerImpl = [
  'lib/providers/hosting-panel.ts',
  'lib/providers/dns-provider.ts',
  'lib/providers/vps-hypervisor.ts',
  'lib/providers/provider-credential.service.ts',
];
const logged = providerImpl.filter((f) => /console\.(log|error|warn)|new Logger\(/.test(read(f)));
check('provider adapters and credential service never log credentials', logged.length === 0, logged.join(', '));
const secretErrors = providerImpl.filter((f) =>
  /throw new Error\([^)]*\$\{(?:cfg|creds|credentials|config|apiKey|apiToken|tokenSecret|secret)/.test(
    read(f),
  ),
);
check('provider error messages do not interpolate secrets', secretErrors.length === 0, secretErrors.join(', '));

// 7. Public endpoints expose status-only data, never provider records/secrets.
check(
  'public /status response never includes provider secrets',
  !/maskedSecret|valueEncrypted|admin\.providers|apiKey|tokenSecret/.test(
    read('status/status.service.ts'),
  ),
);
check(
  'public /health provider indicator never reads credentials',
  !/maskedSecret|valueEncrypted|getAllDecrypted|getDecrypted|credentialService/.test(
    read('health/indicators/providers.health.ts'),
  ),
);

// ------------------------------------------------------ log redaction ----
console.log('\nLog secret redaction');

const nonSpecSources = allSources.filter((f) => !f.endsWith('.spec.ts'));
const providerSources = sourceFiles(providersDir).filter(
  (f) => !f.endsWith('.spec.ts'),
);

// 1. Provider layer never logs anything (adapters, interfaces, credential service).
const providerLoggers = providerSources.filter((f) =>
  /console\.\w+\s*\(|new Logger\s*\(/.test(fs.readFileSync(f, 'utf8')),
);
check(
  'no provider adapter/interface/credential service logs anything',
  providerLoggers.length === 0,
  providerLoggers.map((f) => path.relative(srcDir, f)).join(', '),
);

// 2. No log call receives credential fields, ciphertext, masked secrets or raw
//    request headers/bodies.
const logCallRe =
  /console\.(?:log|error|warn|info|debug)\s*\(|(?:this\.)?logger\.(?:log|error|warn|debug|verbose|info)\s*\(|pino\.(?:info|error|warn|debug|trace)\s*\(/;
const sensitiveLogRe =
  /\b(?:valueEncrypted|getDecrypted|getAllDecrypted|maskedSecret|apiKey|apiToken|tokenSecret|tokenId|req\.headers|req\.body|request\.headers|request\.body)\b/;
const unsafeLogLines = [];
for (const file of nonSpecSources) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, index) => {
    if (logCallRe.test(line) && sensitiveLogRe.test(line)) {
      unsafeLogLines.push(`${path.relative(srcDir, file)}:${index + 1}`);
    }
  });
}
check(
  'no log call references provider secrets, ciphertext or raw request data',
  unsafeLogLines.length === 0,
  unsafeLogLines.join(', '),
);

// 3. Provider error messages never interpolate credential values.
const secretInterpolation = providerSources.filter((f) =>
  /throw new Error\([^)]*\$\{[^}]*(?:cfg|creds|credentials|config|apiKey|apiToken|tokenSecret|tokenId|secret|password)/i.test(
    fs.readFileSync(f, 'utf8'),
  ),
);
check(
  'provider errors never interpolate credentials',
  secretInterpolation.length === 0,
  secretInterpolation.map((f) => path.relative(srcDir, f)).join(', '),
);

// 4. Logging boundaries sanitize messages/errors before emitting them.
const pinoSource = read('common/pino-logger.ts');
check(
  'PinoLogger configures redaction for auth headers and credential fields',
  /redact\s*:\s*\{/.test(pinoSource) &&
    ['authorization', 'cookie', 'apiKey', 'tokenSecret', 'valueEncrypted'].every((key) =>
      pinoSource.includes(key),
    ),
);
check(
  'PinoLogger sanitizes log/error messages and stack traces',
  (pinoSource.match(/redactSecrets\(message\)/g) ?? []).length >= 4 &&
    /redactSecrets\(trace\)/.test(pinoSource),
);

const errorFilterSource = read('common/http-error.filter.ts');
check(
  'HttpErrorFilter never logs the raw exception object',
  !/err:\s*exception\b/.test(errorFilterSource) &&
    /sanitizeErrorForLog\(exception\)/.test(errorFilterSource) &&
    (errorFilterSource.match(/redactSecrets\(/g) ?? []).length >= 3,
);

const deadLetterSource = read('queue/processors/dead-letter.processor.ts');
check(
  'dead-letter logs sanitize failureReason/stackTrace and store redacted errors',
  /redactSecrets\(job\.data\.failureReason\)/.test(deadLetterSource) &&
    /redactSecrets\(job\.data\.stackTrace\)/.test(deadLetterSource) &&
    /errorMessageForLog\(error\)/.test(deadLetterSource) &&
    /redactSecrets\(error\.stack\)/.test(deadLetterSource),
);

check(
  'error event logging redacts emitted lines',
  /redactSecrets\(describeErrorEvent\(error\)\)/.test(read('common/error-events.ts')),
);
check(
  'worker startup errors are redacted',
  /formatErrorForLog\(err\)/.test(read('worker.ts')),
);

const queueProcessors = [
  'queue/processors/backup-verification.processor.ts',
  'queue/processors/dns-sync.processor.ts',
  'queue/processors/provision-service.processor.ts',
  'queue/processors/renewal-reminder.processor.ts',
  'queue/processors/suspend-service.processor.ts',
];
const unsanitizedQueueErrors = queueProcessors.filter((file) => {
  const source = read(file);
  return (
    !source.includes('errorMessageForLog(error)') ||
    /failed permanently[^`]*\$\{error\.message\}/.test(source)
  );
});
check(
  'queue worker failure logs sanitize error messages',
  unsanitizedQueueErrors.length === 0,
  unsanitizedQueueErrors.join(', '),
);

const rawErrorConsole = [];
for (const file of nonSpecSources) {
  const source = fs.readFileSync(file, 'utf8');
  if (
    /console\.(?:error|warn|log)\([\s\S]{0,160}?,\s*(?:err|error)\s*\)/.test(source) &&
    !file.endsWith('lib' + path.sep + 'mailer.ts')
  ) {
    rawErrorConsole.push(path.relative(srcDir, file));
  }
}
check(
  'console error logs pass errors through the sanitizer',
  rawErrorConsole.length === 0,
  rawErrorConsole.join(', '),
);

// 5. Runtime redaction checks against the built helpers and real Pino logger.
const distSanitizer = path.join(distDir, 'common', 'log-sanitizer.js');
if (!fs.existsSync(distSanitizer)) {
  check('dist log sanitizer built (run pnpm build)', false);
} else {
  const {
    REDACTED,
    redactSecrets,
    sanitizeLogValue,
    sanitizeErrorForLog,
  } = await import(new URL('../dist/common/log-sanitizer.js', import.meta.url).href);
  const { createPinoLogger } = await import(
    new URL('../dist/common/pino-logger.js', import.meta.url).href
  );

  const samples = [
    ['PVEAPIToken', 'Authorization: PVEAPIToken=root@pam!verify=verify-proxmox-secret', 'verify-proxmox-secret'],
    ['Bearer', 'Authorization: Bearer verify-bearer-secret', 'verify-bearer-secret'],
    ['X-API-Key', 'X-API-Key: verify-pdns-secret', 'verify-pdns-secret'],
    ['Hestia hash', 'hash=verify-hestia-secret&returncode=yes', 'verify-hestia-secret'],
    ['JSON ciphertext', '{"valueEncrypted":"verify-ciphertext-value"}', 'verify-ciphertext-value'],
    ['URL password', 'https://user:verify-url-password@panel.example.com', 'verify-url-password'],
  ];
  const unredacted = samples.filter(
    ([, input, secret]) =>
      redactSecrets(input).includes(secret) ||
      !redactSecrets(input).includes(REDACTED),
  );
  check(
    'redactSecrets masks provider headers, form params, ciphertext and URL passwords',
    unredacted.length === 0,
    unredacted.map(([label]) => label).join(', '),
  );

  const previousPanelKey = process.env.PANEL_API_KEY;
  process.env.PANEL_API_KEY = 'verify-env-panel-secret';
  const envRedacted = redactSecrets('failed with verify-env-panel-secret');
  if (previousPanelKey === undefined) delete process.env.PANEL_API_KEY;
  else process.env.PANEL_API_KEY = previousPanelKey;
  check(
    'redactSecrets masks values of secret environment variables',
    envRedacted === `failed with ${REDACTED}` && !envRedacted.includes('verify-env-panel-secret'),
    envRedacted,
  );

  const sanitizedObject = sanitizeLogValue({
    apiKey: 'verify-object-api-key',
    headers: { authorization: 'Bearer verify-object-header' },
    nested: { tokenSecret: 'verify-object-token', valueEncrypted: 'verify-object-cipher' },
    safe: 'visible',
  });
  const sanitizedJson = JSON.stringify(sanitizedObject);
  check(
    'sanitizeLogValue redacts sensitive keys recursively and keeps safe fields',
    !/verify-object-api-key|verify-object-header|verify-object-token|verify-object-cipher/.test(
      sanitizedJson,
    ) &&
      sanitizedJson.includes('visible') &&
      sanitizedJson.includes(REDACTED),
  );

  const sanitizedError = JSON.stringify(
    sanitizeErrorForLog(
      Object.assign(new Error('Bearer verify-error-secret'), {
        config: { headers: { 'X-API-Key': 'verify-error-header' } },
      }),
    ),
  );
  check(
    'sanitizeErrorForLog redacts messages, stacks and attached config',
    !/verify-error-secret|verify-error-header/.test(sanitizedError) &&
      sanitizedError.includes(REDACTED),
  );

  const lines = [];
  const logger = createPinoLogger({
    write(line) {
      lines.push(line);
    },
  });
  logger.log('Authorization: PVEAPIToken=root@pam!verify=verify-pino-secret');
  logger.getLogger().info(
    {
      apiKey: 'verify-pino-api-key',
      headers: { authorization: 'Bearer verify-pino-header' },
      nested: { tokenSecret: 'verify-pino-token', valueEncrypted: 'verify-pino-cipher' },
    },
    'pino structured message',
  );
  logger.error(
    'provider failure',
    'stack trace with X-API-Key: verify-pino-stack-secret',
  );
  const pinoOutput = lines.join('\n');
  check(
    'PinoLogger output never contains provider credential material',
    !/verify-pino-secret|verify-pino-api-key|verify-pino-header|verify-pino-token|verify-pino-cipher|verify-pino-stack-secret/.test(
      pinoOutput,
    ) && pinoOutput.includes(REDACTED),
  );
}

// ----------------------------------------------------------- dev database ----
console.log('\nReal database schema (dev.db, read-only)');
const realDbPath = parseDatabaseUrl();
check('database file exists', fs.existsSync(realDbPath), realDbPath);
if (fs.existsSync(realDbPath)) {
  const db = new DatabaseSync(realDbPath, { readOnly: true });
  const cols = db.prepare('pragma table_info(ProviderCredential)').all().map((c) => c.name);
  check('ProviderCredential table exists', cols.length > 0);
  check('valueEncrypted column exists', cols.includes('valueEncrypted'));
  check('no plaintext `value` column exists', !cols.includes('value'));
  const rows = db.prepare('select id, name, valueEncrypted from ProviderCredential').all();
  const bad = rows.filter((r) => typeof r.valueEncrypted !== 'string' || !CIPHERTEXT_RE.test(r.valueEncrypted));
  check(
    `all stored credential values are encrypted (${rows.length} row(s))`,
    bad.length === 0,
    bad.length ? `${bad.length} non-encrypted value(s)` : '',
  );
  const providers = db.prepare('select id, maskedSecret from HostingProvider').all();
  const unmasked = providers.filter(
    (p) => typeof p.maskedSecret !== 'string' || !/[••*]/.test(p.maskedSecret),
  );
  check(
    `provider display secrets are masked (${providers.length} provider(s))`,
    unmasked.length === 0,
    unmasked.length ? `${unmasked.length} unmasked value(s)` : '',
  );
  db.close();
}

// ------------------------------------------------- end-to-end on temp DB copy ----
console.log('\nEnd-to-end via ProviderCredentialService + real Prisma (temp DB copy)');
if (!fs.existsSync(path.join(distDir, 'lib', 'providers', 'provider-credential.service.js'))) {
  console.error('  FAIL  dist not built — run `pnpm build` first');
  failures += 1;
} else {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'virtanis-verify-'));
  const tmpDb = path.join(tmpDir, 'verify.db');
  fs.copyFileSync(realDbPath, tmpDb);
  process.env.DATABASE_URL = tmpDb;

  const { PrismaService } = await import(
    new URL('../dist/prisma/prisma.service.js', import.meta.url).href
  );
  const { ProviderCredentialService } = await import(
    new URL('../dist/lib/providers/provider-credential.service.js', import.meta.url).href
  );

  const prisma = new PrismaService();
  const service = new ProviderCredentialService(prisma);
  const providerId = 1;
  const name = 'verify_api_key';
  const secret = `verify-secret-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  try {
    const created = await service.upsert({ providerId, name, value: secret });
    check('service returns a record', Boolean(created) && created.name === name);
    check('returned record does not contain plaintext', !JSON.stringify(created).includes(secret));
    check('returned valueEncrypted is a 3-part AES-GCM payload', CIPHERTEXT_RE.test(created.valueEncrypted));

    const raw = new DatabaseSync(tmpDb, { readOnly: true });
    const rows = raw.prepare('select * from ProviderCredential where providerId = ? and name = ?').all(providerId, name);
    raw.close();
    check('credential row persisted', rows.length === 1);
    check('persisted value is not plaintext', rows[0] && rows[0].valueEncrypted !== secret && !rows[0].valueEncrypted.includes(secret));
    check('persisted value matches AES-GCM payload format', rows[0] && CIPHERTEXT_RE.test(rows[0].valueEncrypted));

    check('getDecrypted round-trips to the original plaintext', (await service.getDecrypted(providerId, name)) === secret);
    const all = await service.getAllDecrypted(providerId);
    check('getAllDecrypted includes the decrypted credential', all[name] === secret);

    const updatedSecret = `${secret}-rotated`;
    const second = await service.upsert({ providerId, name, value: updatedSecret });
    check('upsert updates in place (no duplicate row)', (await service.list(providerId)).filter((c) => c.name === name).length === 1);
    check('update re-encrypts with a fresh nonce', second.valueEncrypted !== created.valueEncrypted);
    check('updated value decrypts correctly', (await service.getDecrypted(providerId, name)) === updatedSecret);

    // Tamper detection: corrupting the GCM tag must fail closed (return null).
    const tamperDb = new DatabaseSync(tmpDb);
    tamperDb
      .prepare('update ProviderCredential set valueEncrypted = ? where providerId = ? and name = ?')
      .run(`${second.valueEncrypted.slice(0, -4)}AAAA`, providerId, name);
    tamperDb.close();
    check('tampered ciphertext is rejected (GCM auth)', (await service.getDecrypted(providerId, name)) === null);
  } finally {
    await prisma.onModuleDestroy();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------- result ----
console.log('');
if (failures > 0) {
  console.error(`FAILED: ${failures} check(s) failed`);
  process.exit(1);
}
console.log('ALL CHECKS PASSED');
