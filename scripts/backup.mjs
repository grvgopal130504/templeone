// Database dump plus uploaded files into backups/<timestamp>/.
// Usage: node --env-file=backend/.env scripts/backup.mjs
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const bin = (tool) => (process.env.PG_BIN ? path.join(process.env.PG_BIN, tool) : tool);
const uploads = path.resolve('backend', process.env.UPLOAD_DIR ?? 'src/uploads');
const target = path.resolve(process.env.BACKUP_DIR ?? 'backups', new Date().toISOString().replace(/[:.]/g, '-'));

mkdirSync(target, { recursive: true });
execFileSync(bin('pg_dump'), ['--format=custom', `--file=${path.join(target, 'database.dump')}`, url], { stdio: 'inherit' });
if (existsSync(uploads)) cpSync(uploads, path.join(target, 'uploads'), { recursive: true });
console.log(`Backup written to ${target}`);
