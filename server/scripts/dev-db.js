import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const PG_DIR = path.join(ROOT, '.pg');
const DATA_DIR = path.join(ROOT, '.pgdata');
const LOG_FILE = path.join(ROOT, '.pgdata.log');
const PORT = Number(process.env.PG_PORT || 5433);
const USER = 'postgres';
const DB_NAME = 'helpdesk';

function run(bin, args) {
  execFileSync(path.join(PG_DIR, 'bin', bin), args, {
    stdio: 'inherit',
    env: { ...process.env, LD_LIBRARY_PATH: path.join(PG_DIR, 'lib') },
  });
}

function isPortOpen(port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port, host: '127.0.0.1' });
    socket.on('connect', () => { socket.end(); resolve(true); });
    socket.on('error', () => resolve(false));
  });
}

async function waitForReady(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isPortOpen(PORT)) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

async function start() {
  if (!fs.existsSync(path.join(PG_DIR, 'bin', 'initdb'))) {
    console.error('Postgres binaries not found in server/.pg — see README setup.');
    process.exit(1);
  }

  if (!fs.existsSync(DATA_DIR)) {
    console.log('Initializing Postgres data directory...');
    run('initdb', ['-D', DATA_DIR, '-U', USER, '--auth=trust', '-E', 'UTF8']);
  }

  if (await isPortOpen(PORT)) {
    console.log(`Postgres already running on port ${PORT}`);
  } else {
    console.log('Starting Postgres...');
    run('pg_ctl', ['-D', DATA_DIR, '-l', LOG_FILE, '-o', `-p ${PORT} -k /tmp -c listen_addresses=127.0.0.1`, 'start']);
    const ready = await waitForReady();
    if (!ready) {
      console.error('Postgres failed to start — check server/.pgdata.log');
      process.exit(1);
    }
  }

  const { Client } = await import('pg');
  const client = new Client({ host: '127.0.0.1', port: PORT, user: USER });
  await client.connect();
  const { rows } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [DB_NAME]);
  if (rows.length === 0) {
    console.log(`Creating database ${DB_NAME}...`);
    await client.query(`CREATE DATABASE ${DB_NAME}`);
  }
  await client.end();
  console.log(`Postgres ready: postgresql://${USER}@localhost:${PORT}/${DB_NAME}`);
}

function stop() {
  try {
    run('pg_ctl', ['-D', DATA_DIR, 'stop', '-m', 'fast']);
    console.log('Postgres stopped');
  } catch {
    console.log('Postgres was not running');
  }
}

const command = process.argv[2];
if (command === 'stop') {
  stop();
} else if (command === 'status') {
  isPortOpen(PORT).then((open) => console.log(open ? 'running' : 'stopped'));
} else {
  start().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
