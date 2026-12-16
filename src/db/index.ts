import { drizzle } from 'drizzle-orm/node-postgres';
import pg, { type PoolConfig } from 'pg';
import * as schema from './schema.ts';

const { Pool } = pg;

declare global {
  var _postgresPool: pg.Pool | undefined;
}

const isServerless = Boolean(process.env['NETLIFY'] || process.env['AWS_LAMBDA_FUNCTION_NAME']);

export function getExternalDbUrl(): string | undefined {
  const raw = process.env['NETLIFY_DATABASE_URL'] || process.env['DATABASE_URL'];
  if (!raw) return undefined;
  let cleaned = raw.trim();
  if (cleaned.toLowerCase().startsWith('psql ')) {
    cleaned = cleaned.slice(5).trim();
  }
  if (
    (cleaned.startsWith("'") && cleaned.endsWith("'")) ||
    (cleaned.startsWith('"') && cleaned.endsWith('"'))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned || undefined;
}

function parseExternalDbUrl(raw?: string): URL | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') return null;
    if (!parsed.hostname) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env['SQL_HOST']?.trim() || parseExternalDbUrl(getExternalDbUrl()));
}

function resolveSsl(rawMode?: string | null, defaultForRemote = false): PoolConfig['ssl'] {
  if (process.env['SQL_SSL_REJECT_UNAUTHORIZED'] === 'false') {
    return { rejectUnauthorized: false };
  }
  const mode = rawMode?.trim().toLowerCase();
  if (!mode) return defaultForRemote ? true : undefined;
  if (mode === 'false' || mode === '0' || mode === 'disable') return undefined;
  if (mode === 'no-verify' || mode === 'allow-self-signed') {
    return { rejectUnauthorized: false };
  }
  return true;
}

function buildPoolConfig(): PoolConfig {
  const max = isServerless ? 3 : 10;
  const idleTimeoutMillis = isServerless ? 10_000 : 30_000;
  const sqlHost = process.env['SQL_HOST']?.trim();

  // Primary path: structured SQL_* env vars (used by AI Studio Cloud SQL and custom Postgres hosts).
  if (sqlHost) {
    const rawPort = process.env['SQL_PORT']?.trim();
    const port = rawPort ? Number(rawPort) : undefined;
    const isUnixSocket = sqlHost.startsWith('/');
    return {
      host: sqlHost,
      port: port && Number.isFinite(port) ? port : undefined,
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      ssl: isUnixSocket ? undefined : resolveSsl(process.env['SQL_SSL']),
      max,
      idleTimeoutMillis,
      connectionTimeoutMillis: 15_000,
    };
  }

  // Fallback path for Netlify DB / Neon / Supabase when SQL_HOST is unset.
  const parsed = parseExternalDbUrl(getExternalDbUrl());
  if (parsed) {
    const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    const sslMode = process.env['SQL_SSL'] || parsed.searchParams.get('sslmode');
    return {
      host: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : 5432,
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname.replace(/^\//, ''),
      ssl: resolveSsl(sslMode, !isLocal),
      max,
      idleTimeoutMillis,
      connectionTimeoutMillis: 15_000,
    };
  }

  return {
    host: undefined,
    user: process.env['SQL_USER'],
    password: process.env['SQL_PASSWORD'],
    database: process.env['SQL_DB_NAME'],
    max,
    idleTimeoutMillis,
    connectionTimeoutMillis: 15_000,
  };
}

/**
 * Creates a singleton PostgreSQL connection pool using the Pool Object Method.
 * Connections are established lazily on incoming requests (no eager startup probe).
 */
export const createPool = (): pg.Pool => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
