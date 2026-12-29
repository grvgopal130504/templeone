// Rebuilds the test database from the migration SQL.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import pg from 'pg';

export default async function setup() {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const client = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
  await client.connect();
  await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  for (const dir of readdirSync('migrations', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
    await client.query(readFileSync(`migrations/${dir}/migration.sql`, 'utf8'));
  }
  await client.end();
}
