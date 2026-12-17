import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync('dev.db');

db.exec('DROP TRIGGER IF EXISTS "audit_log_entry_prevent_delete";');
db.exec('DROP TRIGGER IF EXISTS "audit_log_entry_prevent_update";');
db.prepare('DELETE FROM AuditLogEntry WHERE id = 16').run();

db.exec(`
  CREATE TRIGGER "audit_log_entry_prevent_update" 
  BEFORE UPDATE ON "AuditLogEntry" 
  FOR EACH ROW 
  BEGIN 
    SELECT RAISE(ABORT, 'AuditLogEntry is immutable - updates are not allowed'); 
  END;
`);

db.exec(`
  CREATE TRIGGER "audit_log_entry_prevent_delete" 
  BEFORE DELETE ON "AuditLogEntry" 
  FOR EACH ROW 
  BEGIN 
    SELECT RAISE(ABORT, 'AuditLogEntry is immutable - deletions are not allowed'); 
  END;
`);

console.log('Cleaned up test row');
console.log(db.prepare('select id, staffName, prevHash, hash from AuditLogEntry order by id').all());