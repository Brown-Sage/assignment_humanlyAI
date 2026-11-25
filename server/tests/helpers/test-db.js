import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.join(__dirname, '..', '..');

export const TEST_DB_URL =
  process.env.TEST_DATABASE_URL || 'postgresql://postgres@localhost:5433/helpdesk_test';

const SETUP_LOCK_ID = 918273645;

/**
 * Creates the helpdesk_test database if needed and applies migrations.
 * Safe to call concurrently from multiple test processes: an advisory lock
 * serializes the setup across them.
 */
export async function ensureTestDatabase() {
  const { Client } = await import('pg');

  const client = new Client({ host: '127.0.0.1', port: 5433, user: 'postgres', database: 'postgres' });
  await client.connect();

  try {
    // Serialize setup across concurrent test processes; hold the lock
    // through `migrate deploy` so concurrent runs cannot conflict.
    await client.query('SELECT pg_advisory_lock($1)', [SETUP_LOCK_ID]);

    const { rows } = await client.query("SELECT 1 FROM pg_database WHERE datname = 'helpdesk_test'");
    if (rows.length === 0) {
      await client.query('CREATE DATABASE helpdesk_test');
    }

    const prismaCli = path.join(SERVER_ROOT, 'node_modules', 'prisma', 'build', 'index.js');
    try {
      execSync(`node ${JSON.stringify(prismaCli)} migrate deploy`, {
        cwd: SERVER_ROOT,
        env: { ...process.env, DATABASE_URL: TEST_DB_URL },
        stdio: 'pipe',
      });
    } catch (err) {
      console.error('migrate deploy failed:', err.stderr?.toString() || err.message);
      throw err;
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [SETUP_LOCK_ID]).catch(() => {});
    await client.end();
  }
}
