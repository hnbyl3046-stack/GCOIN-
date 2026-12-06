import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export function getDatabaseConfigStatus() {
  const connectionString = process.env.DATABASE_URL?.trim();
  const host = (process.env.SQL_HOST || process.env.PGHOST || '').trim();
  const user = (process.env.SQL_USER || process.env.PGUSER || '').trim();
  const password = process.env.SQL_PASSWORD ?? process.env.PGPASSWORD ?? '';
  const database = (process.env.SQL_DB_NAME || process.env.PGDATABASE || '').trim();
  const port = Number(process.env.SQL_PORT || process.env.PGPORT || 5432);

  const hasConnectionString = Boolean(connectionString);
  const hasDiscrete = Boolean(host && user && database);
  const useSsl =
    process.env.DATABASE_SSL === 'true' ||
    process.env.SQL_SSL === 'true' ||
    process.env.PGSSLMODE === 'require' ||
    (connectionString ? connectionString.includes('sslmode=require') : false);

  return {
    configured: hasConnectionString || hasDiscrete,
    connectionString,
    host,
    user,
    password,
    database,
    port,
    useSsl,
  };
}

function buildPoolConfig(): PoolConfig {
  const cfg = getDatabaseConfigStatus();
  if (cfg.connectionString) {
    return {
      connectionString: cfg.connectionString,
      max: 15,
      connectionTimeoutMillis: 15000,
      ...(cfg.useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    };
  }
  return {
    host: cfg.host || '127.0.0.1',
    port: cfg.port || 5432,
    user: cfg.user || 'postgres',
    password: cfg.password,
    database: cfg.database || 'postgres',
    max: 15,
    connectionTimeoutMillis: 15000,
    ...(cfg.useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());
    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export let pool = createPool();
export let db = drizzle(pool, { schema });

export async function reloadDatabasePool() {
  if (global._postgresPool) {
    try {
      await global._postgresPool.end();
    } catch {
      // ignore close error
    }
    global._postgresPool = undefined;
  }
  pool = createPool();
  db = drizzle(pool, { schema });
  return pool;
}

export type DbOrTx = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];
