import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync('dev.db');
console.log('AuditLogEntry schema:');
console.log(db.prepare('pragma table_info(AuditLogEntry)').all());
console.log('Triggers:');
console.log(db.prepare("select name, sql from sqlite_master where type='trigger' and tbl_name='AuditLogEntry'").all());
console.log('Audit rows:');
console.log(db.prepare('select id, staffName, action, prevHash, hash from AuditLogEntry order by id').all());