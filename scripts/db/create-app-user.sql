-- CourseConnect — least-privilege application DB user (PostgreSQL)
--
-- Run this ONCE against the Aiven PostgreSQL service as the admin user
-- (`avnadmin`), AFTER the data has been copied in with mysql-to-pg.load.
-- It creates a login role for the app and makes it the owner of the app's
-- tables and sequences, so the app can read/write and Knex migrations can
-- still create/alter tables. It gets nothing database-wide beyond that.
--
-- Usage (Aiven shows host, port and the avnadmin password in the console):
--   psql "postgres://avnadmin@<DB_HOST>:<DB_PORT>/defaultdb?sslmode=verify-full&sslrootcert=ca.pem" \
--        -f scripts/db/create-app-user.sql
--
-- BEFORE RUNNING: replace REPLACE_WITH_STRONG_PASSWORD below with a freshly
-- generated secret (e.g. `openssl rand -base64 24`). This is the value you will
-- store as DB_PASSWORD in Render — never commit it, and don't reuse the old
-- MySQL cc_app password.

-- 1) App login role.
CREATE ROLE cc_app LOGIN PASSWORD 'REPLACE_WITH_STRONG_PASSWORD';

-- 2) Let it connect and create tables in the public schema (Knex migrations).
GRANT CONNECT ON DATABASE defaultdb TO cc_app;
GRANT USAGE, CREATE ON SCHEMA public TO cc_app;

-- 3) Hand the existing tables and sequences (copied in by avnadmin) to cc_app,
--    so future migrations can ALTER them.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I OWNER TO cc_app', r.tablename);
  END LOOP;
  FOR r IN SELECT sequencename FROM pg_sequences WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER SEQUENCE public.%I OWNER TO cc_app', r.sequencename);
  END LOOP;
END $$;

-- Verify:
--   SELECT tablename, tableowner FROM pg_tables WHERE schemaname = 'public';
