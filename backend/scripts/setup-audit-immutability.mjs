import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';

const db = new DatabaseSync('dev.db');

console.log('Setting up audit log immutability...');

// Drop existing triggers if they exist
console.log('Dropping existing triggers...');
db.exec('DROP TRIGGER IF EXISTS "audit_log_entry_prevent_update";');
db.exec('DROP TRIGGER IF EXISTS "audit_log_entry_prevent_delete";');

// 1. Backfill hash chain for existing rows (BEFORE creating triggers)
console.log('\nBackfilling hash chain for existing rows...');
const rows = db.prepare('select * from AuditLogEntry order by id').all();

let prevHash = 'GENESIS';
for (const row of rows) {
  let detailsStr = '';
  if (row.details !== null && row.details !== undefined && row.details !== '') {
    try {
      const parsed = JSON.parse(row.details);
      detailsStr = JSON.stringify(parsed, Object.keys(parsed).sort());
    } catch {
      detailsStr = String(row.details);
    }
  }
  const input = [
    String(row.id),
    row.timestamp ?? '',
    row.staffName,
    String(row.staffId ?? ''),
    row.action,
    row.resource,
    row.ipAddress,
    row.result,
    detailsStr,
    prevHash,
  ].join('|');

  const hash = crypto.createHash('sha256').update(input).digest('hex');

  db.prepare('UPDATE AuditLogEntry SET prevHash = ?, hash = ? WHERE id = ?').run(prevHash, hash, row.id);
  prevHash = hash;
  console.log(`  Row ${row.id}: hash=${hash.slice(0,16)}...`);
}

console.log('\nVerifying backfill...');
const verified = db.prepare('select id, staffName, action, prevHash, hash from AuditLogEntry order by id').all();
console.log(verified);

// 2. Create trigger to prevent UPDATE on AuditLogEntry
console.log('\nCreating trigger to prevent UPDATE...');
db.exec(`
  CREATE TRIGGER "audit_log_entry_prevent_update" 
  BEFORE UPDATE ON "AuditLogEntry" 
  FOR EACH ROW 
  BEGIN 
    SELECT RAISE(ABORT, 'AuditLogEntry is immutable - updates are not allowed'); 
  END;
`);

// 3. Create trigger to prevent DELETE on AuditLogEntry
console.log('Creating trigger to prevent DELETE...');
db.exec(`
  CREATE TRIGGER "audit_log_entry_prevent_delete" 
  BEFORE DELETE ON "AuditLogEntry" 
  FOR EACH ROW 
  BEGIN 
    SELECT RAISE(ABORT, 'AuditLogEntry is immutable - deletions are not allowed'); 
  END;
`);

console.log('Triggers created. Verifying...');
const triggers = db.prepare("select name, sql from sqlite_master where type='trigger' and tbl_name='AuditLogEntry'").all();
console.log(triggers);

console.log('\nTesting immutability (UPDATE should fail)...');
try {
  db.prepare('UPDATE AuditLogEntry SET action = ? WHERE id = ?').run('TEST', 13);
  console.log('ERROR: UPDATE succeeded (should have failed)');
} catch (e) {
  console.log('SUCCESS: UPDATE blocked:', e.message);
}

console.log('\nTesting immutability (DELETE should fail)...');
try {
  db.prepare('DELETE FROM AuditLogEntry WHERE id = ?').run(13);
  console.log('ERROR: DELETE succeeded (should have failed)');
} catch (e) {
  console.log('SUCCESS: DELETE blocked:', e.message);
}

console.log('\nDone! Hash chain backfilled and triggers created.');
console.log('Note: Application code must compute and set hash/prevHash on new inserts.');