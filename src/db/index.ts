import 'dotenv/config';
import { drizzle } from 'drizzle-orm/mysql2';
import mysql, { type Pool, type PoolOptions } from 'mysql2/promise';
import * as schema from './schema.ts';

declare global {
  var _mysqlPool: Pool | undefined;
}

export function cleanEnv(value: string | undefined | null): string {
  if (!value) return '';
  let v = String(value).trim();
  if (
    (v.startsWith('"') && v.endsWith('"') && v.length >= 2) ||
    (v.startsWith("'") && v.endsWith("'") && v.length >= 2)
  ) {
    v = v.slice(1, -1).trim();
  }
  if (v === 'undefined' || v === 'null') return '';
  return v;
}

export function getDatabaseConfigStatus() {
  const rawConn =
    cleanEnv(process.env.DATABASE_URL) ||
    cleanEnv(process.env.MYSQL_URL);

  const rawHost =
    cleanEnv(process.env.DB_HOST) ||
    cleanEnv(process.env.MYSQL_HOST) ||
    cleanEnv(process.env.SQL_HOST);
  // Ignore leftover Cloud SQL PostgreSQL socket paths from preview containers
  const host = rawHost.startsWith('/app/cloudsql/') ? '' : rawHost;
  const user =
    cleanEnv(process.env.DB_USER) ||
    cleanEnv(process.env.MYSQL_USER) ||
    cleanEnv(process.env.SQL_USER);
  const password =
    cleanEnv(process.env.DB_PASSWORD) ||
    cleanEnv(process.env.MYSQL_PASSWORD) ||
    cleanEnv(process.env.SQL_PASSWORD);
  const database =
    cleanEnv(process.env.DB_NAME) ||
    cleanEnv(process.env.MYSQL_DATABASE) ||
    cleanEnv(process.env.SQL_DB_NAME);
  const port =
    Number(
      cleanEnv(process.env.DB_PORT) ||
        cleanEnv(process.env.MYSQL_PORT) ||
        cleanEnv(process.env.SQL_PORT) ||
        3306
    ) || 3306;

  // Reject leftover postgres:// URLs cleanly so installer triggers if not migrated
  const isMysqlUrl = rawConn.toLowerCase().startsWith('mysql://') || rawConn.toLowerCase().startsWith('mysql2://');
  const effectiveUrl = isMysqlUrl ? rawConn : '';

  const hasConnectionString = Boolean(effectiveUrl);
  const hasDiscrete = Boolean(host && user && database);

  const sslFlag =
    cleanEnv(process.env.DATABASE_SSL) ||
    cleanEnv(process.env.MYSQL_SSL) ||
    cleanEnv(process.env.DB_SSL) ||
    cleanEnv(process.env.SQL_SSL);

  const urlWantsSsl =
    effectiveUrl.toLowerCase().includes('ssl=true') ||
    effectiveUrl.toLowerCase().includes('sslmode=require') ||
    effectiveUrl.toLowerCase().includes('ssl-mode=required');

  const useSsl = sslFlag === 'false' ? false : sslFlag === 'true' || urlWantsSsl;

  return {
    configured: hasConnectionString || hasDiscrete,
    connectionString: effectiveUrl,
    host,
    user,
    password,
    database,
    port,
    useSsl,
  };
}

function parseMysqlUrl(rawUrl: string): Partial<PoolOptions> {
  try {
    const u = new URL(rawUrl);
    return {
      host: u.hostname || '127.0.0.1',
      port: Number(u.port || 3306) || 3306,
      user: decodeURIComponent(u.username || 'root'),
      password: decodeURIComponent(u.password || ''),
      database: u.pathname.replace(/^\//, ''),
    };
  } catch {
    return {};
  }
}

function buildPoolConfig(): PoolOptions {
  const cfg = getDatabaseConfigStatus();
  const base: PoolOptions = {
    waitForConnections: true,
    connectionLimit: 15,
    queueLimit: 0,
    connectTimeout: 15000,
    decimalNumbers: false,
    charset: 'utf8mb4',
    ...(cfg.useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };

  if (cfg.connectionString) {
    return {
      ...base,
      ...parseMysqlUrl(cfg.connectionString),
    };
  }

  const hostOrSocket = cfg.host || '127.0.0.1';
  const hostOpts: Partial<PoolOptions> = hostOrSocket.startsWith('/')
    ? { socketPath: hostOrSocket }
    : { host: hostOrSocket, port: cfg.port || 3306 };

  return {
    ...base,
    ...hostOpts,
    user: cfg.user || 'root',
    password: cfg.password,
    database: cfg.database || 'gcoin_wallet',
  };
}

export const createPool = () => {
  if (!global._mysqlPool) {
    global._mysqlPool = mysql.createPool(buildPoolConfig());
  }
  return global._mysqlPool;
};

export let pool = createPool();
export let db = drizzle(pool, { schema, mode: 'default' });

export async function reloadDatabasePool() {
  if (global._mysqlPool) {
    try {
      await global._mysqlPool.end();
    } catch {
      // ignore close error
    }
    global._mysqlPool = undefined;
  }
  pool = createPool();
  db = drizzle(pool, { schema, mode: 'default' });
  return pool;
}

export type DbOrTx = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];
