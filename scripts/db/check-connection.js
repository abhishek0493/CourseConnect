#!/usr/bin/env node
/**
 * CourseConnect — managed-DB connectivity check (PostgreSQL).
 *
 * Verifies the app user can reach the managed Postgres instance over TLS with
 * the SAME env vars the app uses (DB_HOST/PORT/USER/PASSWORD/DATABASE, DB_SSL,
 * DB_CA), independently of Knex — so you can confirm Aiven creds before deploy.
 *
 * It reports: server version, whether the connection is encrypted (and the TLS
 * version/cipher), the current database and user, and which tables the user
 * can reach.
 *
 * Usage:
 *   # inline PEM in DB_CA (what Render uses), or point DB_CA_FILE / --ca at ca.pem
 *   DB_HOST=... DB_PORT=... DB_USER=cc_app DB_PASSWORD=... DB_DATABASE=defaultdb \
 *   DB_SSL=true DB_CA_FILE=./ca.pem node scripts/db/check-connection.js
 *
 * Reads .env automatically (so `npm run db:check` works for local-against-Aiven).
 */

const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const { Client } = require('pg');

function resolveCa() {
  // --ca=<path> arg wins, then DB_CA_FILE (path), then DB_CA (inline PEM).
  const arg = process.argv.find((a) => a.startsWith('--ca='));
  const caPath = arg ? arg.slice('--ca='.length) : process.env.DB_CA_FILE;
  if (caPath) {
    const abs = path.resolve(caPath);
    if (!fs.existsSync(abs)) {
      console.error(`✗ CA file not found: ${abs}`);
      process.exit(2);
    }
    return fs.readFileSync(abs, 'utf8');
  }
  return process.env.DB_CA || undefined; // inline PEM contents
}

function buildSsl() {
  if (process.env.DB_SSL !== 'true') return undefined;
  const ca = resolveCa();
  // With a CA -> strict verification; without -> TLS on, system CAs only.
  return ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: true };
}

async function main() {
  const cfg = {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_DATABASE || 'CourseConnect',
    ssl: buildSsl(),
    connectionTimeoutMillis: 10000,
  };

  console.log('→ connecting:', {
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    database: cfg.database,
    ssl: cfg.ssl ? (cfg.ssl.ca ? 'on (CA verified)' : 'on (system CAs)') : 'OFF',
  });

  const client = new Client(cfg);
  try {
    await client.connect();
  } catch (err) {
    console.error('\n✗ Connection FAILED:', err.code || '', '-', err.message);
    if (err.code === '28P01') {
      console.error('  → check DB_USER / DB_PASSWORD.');
    }
    if (err.code === '3D000') {
      console.error('  → database not found: on Aiven the database is usually `defaultdb`.');
    }
    if (err.code === 'ENOTFOUND' || err.code === 'ETIMEDOUT' || err.code === 'ECONNREFUSED') {
      console.error('  → check DB_HOST / DB_PORT and the provider IP allow-list (Aiven uses a non-5432 port).');
    }
    if (/SSL|certificate|self.signed/i.test(err.message)) {
      console.error('  → TLS/CA issue: set DB_CA (or DB_CA_FILE) to the provider ca.pem, or DB_SSL=false to isolate.');
    }
    process.exit(1);
  }

  try {
    const { rows: [ver] } = await client.query('SELECT version() AS version');
    const { rows: [ssl] } = await client.query(
      'SELECT ssl, version, cipher FROM pg_stat_ssl WHERE pid = pg_backend_pid()'
    );
    const { rows: [who] } = await client.query(
      'SELECT current_database() AS db, current_user AS usr'
    );
    const { rows: tables } = await client.query(
      `SELECT tablename,
              has_table_privilege(current_user, 'public.' || quote_ident(tablename), 'SELECT') AS can_read,
              has_table_privilege(current_user, 'public.' || quote_ident(tablename), 'INSERT') AS can_write
         FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`
    );

    console.log('\n✓ Connected.');
    console.log('  Postgres      :', ver.version);
    console.log('  TLS           :', ssl && ssl.ssl ? `${ssl.version} ${ssl.cipher}` : '(none — NOT encrypted!)');
    console.log('  Database/user :', `${who.db} / ${who.usr}`);
    console.log('  Tables        :', tables.length ? '' : '(none yet)');
    for (const t of tables) {
      console.log(`    ${t.tablename.padEnd(24)} read:${t.can_read ? 'yes' : 'NO'} write:${t.can_write ? 'yes' : 'NO'}`);
    }

    if (!ssl || !ssl.ssl) {
      console.error('\n⚠ Connection is NOT using TLS. For a managed DB this should be encrypted.');
      process.exitCode = 3;
    }
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error('Unexpected error:', e);
  process.exit(1);
});
