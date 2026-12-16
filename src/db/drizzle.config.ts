import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const sqlHost = process.env['SQL_HOST']?.trim();
const externalUrl = (process.env['NETLIFY_DATABASE_URL'] || process.env['DATABASE_URL'])?.trim();

function resolveDbCredentials() {
  if (sqlHost) {
    const sqlDbName = process.env['SQL_DB_NAME']?.trim();
    const user = (process.env['SQL_ADMIN_USER'] || process.env['SQL_USER'])?.trim();
    const password = process.env['SQL_ADMIN_PASSWORD'] || process.env['SQL_PASSWORD'];
    const rawPort = process.env['SQL_PORT']?.trim();
    const rawSsl = process.env['SQL_SSL']?.trim().toLowerCase();

    if (!sqlDbName) throw new Error('SQL_DB_NAME must be set in environment variables.');
    if (!user) throw new Error('SQL_ADMIN_USER (or SQL_USER) must be set in environment variables.');
    if (!password) {
      throw new Error('SQL_ADMIN_PASSWORD (or SQL_PASSWORD) must be set in environment variables.');
    }

    const ssl =
      rawSsl === 'no-verify' || process.env['SQL_SSL_REJECT_UNAUTHORIZED'] === 'false'
        ? { rejectUnauthorized: false }
        : rawSsl === 'true' || rawSsl === 'require' || rawSsl === 'verify-full'
          ? ('require' as const)
          : false;

    return {
      host: sqlHost,
      port: rawPort && Number.isFinite(Number(rawPort)) ? Number(rawPort) : undefined,
      user,
      password,
      database: sqlDbName,
      ssl,
    };
  }

  if (externalUrl) {
    const parsed = new URL(externalUrl);
    const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    const rawSsl = (process.env['SQL_SSL'] || parsed.searchParams.get('sslmode'))?.trim().toLowerCase();
    const ssl =
      rawSsl === 'disable' || rawSsl === 'false'
        ? false
        : rawSsl === 'no-verify' || process.env['SQL_SSL_REJECT_UNAUTHORIZED'] === 'false'
          ? { rejectUnauthorized: false }
          : !isLocal
            ? ('require' as const)
            : false;

    return {
      host: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : 5432,
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname.replace(/^\//, ''),
      ssl,
    };
  }

  throw new Error(
    'SQL_HOST (with SQL_DB_NAME, SQL_ADMIN_USER, SQL_ADMIN_PASSWORD) or DATABASE_URL must be set.',
  );
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: resolveDbCredentials(),
  verbose: true,
});
