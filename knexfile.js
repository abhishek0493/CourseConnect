// Knex configuration.
//
// All credentials come from environment variables — never hardcode secrets here.
// For local development, copy .env.example to .env and fill in your values.
//
// The `knex` CLI (migrations) does not load .env on its own the way the app does,
// so load it here too. dotenv never overrides vars already in the environment, so
// inline overrides (e.g. `DB_HOST=… npx knex migrate:latest`) still win.
const fs = require('fs');
const { types } = require('pg');
require('dotenv').config();

// Postgres returns COUNT(*) and BIGINT columns (OID 20) as strings so it never
// loses precision. Every count and id in this app fits easily in a JS number,
// and the code was written against MySQL, which returned numbers, so parse them.
types.setTypeParser(20, (value) => (value === null ? null : parseInt(value, 10)));

/**
 * @type { Object.<string, import("knex").Knex.Config> }
 */

// Managed Postgres providers (Aiven, RDS, etc.) require TLS. Enable with DB_SSL=true.
// Provide the CA for strict verification as either DB_CA_FILE (path to ca.pem) or
// DB_CA (inline PEM contents — used by Render, where you paste the cert).
const caCert = process.env.DB_CA_FILE
  ? fs.readFileSync(process.env.DB_CA_FILE, 'utf8')
  : process.env.DB_CA;

const ssl =
  process.env.DB_SSL === 'true'
    ? caCert
      ? { ca: caCert, rejectUnauthorized: true }
      : { rejectUnauthorized: true }
    : undefined;

// SSL lives on the base connection so EVERY environment (development/test/
// production) honors DB_SSL — running migrations against a TLS-only managed DB
// must not silently fall back to an unencrypted connection.
const baseConnection = {
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_DATABASE || 'CourseConnect',
  ...(ssl ? { ssl } : {}),
};

module.exports = {
  development: {
    client: 'pg',
    connection: baseConnection,
    pool: { min: 0, max: 7 },
  },

  test: {
    client: 'pg',
    connection: {
      ...baseConnection,
      database: process.env.DB_TEST_DATABASE || baseConnection.database,
    },
    pool: { min: 0, max: 5 },
  },

  production: {
    client: 'pg',
    connection: baseConnection,
    // Aiven's free Postgres plan allows 20 connections in total, shared with
    // migrations and any console sessions, so keep the app's pool small.
    pool: {
      min: Number(process.env.DB_POOL_MIN || 0),
      max: Number(process.env.DB_POOL_MAX || 5),
    },
    migrations: { tableName: 'knex_migrations' },
  },
};
