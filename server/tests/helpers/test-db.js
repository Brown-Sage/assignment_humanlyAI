import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.join(__dirname, '..', '..');

export const TEST_DB_URL =
  process.env.TEST_DATABASE_URL || 'postgresql://postgres@localhost:5433/helpdesk_test';

// The suite clears app tables between cases. Require a dedicated test database.
const testDatabaseName = decodeURIComponent(new URL(TEST_DB_URL).pathname.slice(1));
if (!testDatabaseName.endsWith('_test')) {
  throw new Error('TEST_DATABASE_URL must name a dedicated database ending in _test');
}

export async function ensureTestDatabase() {
  const prismaCli = path.join(SERVER_ROOT, 'node_modules', 'prisma', 'build', 'index.js');
  // Prisma creates the target database if needed and applies its migrations.
  try {
    execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
      cwd: SERVER_ROOT,
      env: { ...process.env, DATABASE_URL: TEST_DB_URL },
      stdio: 'pipe',
    });
  } catch (err) {
    console.error('migrate deploy failed:', err.stderr?.toString() || err.message);
    throw err;
  }
}
