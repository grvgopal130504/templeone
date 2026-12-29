// Restores a backup into an EMPTY database and checks the books still balance.
// Usage: node --env-file=backend/.env scripts/restore.mjs backups/<timestamp> <empty-database-url>
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync } from 'node:fs';
import path from 'node:path';

const [folder, url] = process.argv.slice(2);
if (!folder || !url) throw new Error('Give the backup folder and the address of an empty database');
const bin = (tool) => (process.env.PG_BIN ? path.join(process.env.PG_BIN, tool) : tool);
const query = (sql) => execFileSync(bin('psql'), [url, '--tuples-only', '--no-align', '--command', sql], { encoding: 'utf8' }).trim();

if (query("SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'") !== '0') {
  throw new Error('That database is not empty. Restore only into a new one.');
}
execFileSync(bin('pg_restore'), ['--no-owner', '--exit-on-error', `--dbname=${url}`, path.join(folder, 'database.dump')], { stdio: 'inherit' });

const entries = query('SELECT count(*) FROM journal_entries');
const unbalanced = query('SELECT count(*) FROM (SELECT entry_id FROM journal_entry_lines GROUP BY entry_id HAVING sum(debit) <> sum(credit)) x');
console.log(`Restored. Journal entries: ${entries}. Unbalanced entries: ${unbalanced}. Receipts: ${query('SELECT count(*) FROM receipts')}.`);
if (unbalanced !== '0') process.exit(1);

const uploads = path.join(folder, 'uploads');
if (existsSync(uploads) && process.env.RESTORE_UPLOAD_DIR) cpSync(uploads, process.env.RESTORE_UPLOAD_DIR, { recursive: true });
