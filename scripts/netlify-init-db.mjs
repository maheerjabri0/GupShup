/**
 * Automatic, idempotent PostgreSQL schema initializer for Netlify builds.
 * Runs before `vite build` via `npm run build:netlify`:
 * - Skips cleanly when `SQL_HOST` is set (AI Studio Cloud SQL manages its own schema)
 *   or when no external database URL has been added to Netlify yet.
 * - Executes `schema.sql` (`CREATE TABLE IF NOT EXISTS ...`) once a database URL is set,
 *   so deploying to Netlify with Netlify DB, Neon, or Supabase needs zero manual SQL steps.
 */
import fs from 'node:fs';
import pg from 'pg';

const { Client } = pg;

if (process.env['SQL_HOST']?.trim()) {
  console.log('[netlify-init-db] SQL_HOST is set; skipping external database initialization.');
  process.exit(0);
}

let rawUrl = (
  process.env['NETLIFY_DATABASE_URL_UNPOOLED'] ||
  process.env['NETLIFY_DATABASE_URL'] ||
  process.env['DATABASE_URL'] ||
  ''
).trim();
if (rawUrl.toLowerCase().startsWith('psql ')) {
  rawUrl = rawUrl.slice(5).trim();
}
if (
  (rawUrl.startsWith("'") && rawUrl.endsWith("'")) ||
  (rawUrl.startsWith('"') && rawUrl.endsWith('"'))
) {
  rawUrl = rawUrl.slice(1, -1).trim();
}

if (!rawUrl) {
  console.log(
    '[netlify-init-db] No DATABASE_URL or NETLIFY_DATABASE_URL set yet; skipping table creation. Add one in Netlify site settings and redeploy to initialize tables automatically.',
  );
  process.exit(0);
}

let parsed;
try {
  parsed = new URL(rawUrl);
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('URL must start with postgres:// or postgresql://');
  }
} catch (err) {
  console.error(
    '[netlify-init-db] Invalid database connection string format:',
    err instanceof Error ? err.message : 'Check DATABASE_URL in Netlify settings.',
  );
  process.exit(1);
}

const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
const rawSsl = (process.env['SQL_SSL'] || parsed.searchParams.get('sslmode') || '')
  .trim()
  .toLowerCase();

let ssl;
if (process.env['SQL_SSL_REJECT_UNAUTHORIZED'] === 'false' || rawSsl === 'no-verify') {
  ssl = { rejectUnauthorized: false };
} else if (rawSsl === 'disable' || rawSsl === 'false' || (isLocal && !rawSsl)) {
  ssl = false;
} else {
  ssl = true;
}

const schemaSql = fs.readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');

const client = new Client({
  host: parsed.hostname,
  port: parsed.port ? Number(parsed.port) : 5432,
  user: decodeURIComponent(parsed.username),
  password: decodeURIComponent(parsed.password),
  database: parsed.pathname.replace(/^\//, ''),
  ssl,
  connectionTimeoutMillis: 15_000,
});

try {
  await client.connect();
  await client.query(schemaSql);
  console.log('[netlify-init-db] PostgreSQL schema verified/initialized successfully.');
} catch (err) {
  const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
  const message = err instanceof Error ? err.message : 'Unknown database error';
  if (code === 'SELF_SIGNED_CERT_IN_CHAIN' || message.toLowerCase().includes('self-signed')) {
    console.error(
      '[netlify-init-db] TLS certificate verification failed. If using a Supabase pooler URL, set SQL_SSL=no-verify in Netlify environment variables and redeploy.',
    );
  } else {
    console.error('[netlify-init-db] Failed to initialize database schema:', code || message);
  }
  process.exit(1);
} finally {
  await client.end().catch(() => undefined);
}
