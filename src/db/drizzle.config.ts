import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const connectionString = process.env.DATABASE_URL?.trim();
const sqlHost = (process.env.SQL_HOST || process.env.PGHOST || '').trim();
const sqlDbName = (process.env.SQL_DB_NAME || process.env.PGDATABASE || '').trim();
const user = (process.env.SQL_ADMIN_USER || process.env.SQL_USER || process.env.PGUSER || '').trim();
const password = process.env.SQL_ADMIN_PASSWORD ?? process.env.SQL_PASSWORD ?? process.env.PGPASSWORD ?? '';
const port = Number(process.env.SQL_PORT || process.env.PGPORT || 5432);
const useSsl =
  process.env.DATABASE_SSL === 'true' ||
  process.env.SQL_SSL === 'true' ||
  (connectionString ? connectionString.includes('sslmode=require') : false);

if (!connectionString && (!sqlHost || !sqlDbName || !user)) {
  throw new Error('DATABASE_URL or SQL_HOST/SQL_DB_NAME/SQL_USER must be set in environment variables.');
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: connectionString
    ? {
        url: connectionString,
      }
    : {
        host: sqlHost,
        port,
        user,
        password,
        database: sqlDbName,
        ssl: useSsl ? 'require' : false,
      },
  verbose: true,
});
