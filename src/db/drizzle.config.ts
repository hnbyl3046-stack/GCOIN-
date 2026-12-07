import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const clean = (v?: string) => {
  if (!v) return '';
  const s = v.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1).trim();
  }
  return s;
};

const connectionString = clean(process.env.DATABASE_URL) || clean(process.env.MYSQL_URL);
const host = clean(process.env.DB_HOST) || clean(process.env.MYSQL_HOST) || clean(process.env.SQL_HOST);
const database = clean(process.env.DB_NAME) || clean(process.env.MYSQL_DATABASE) || clean(process.env.SQL_DB_NAME);
const user = clean(process.env.DB_USER) || clean(process.env.MYSQL_USER) || clean(process.env.SQL_USER);
const password = clean(process.env.DB_PASSWORD) || clean(process.env.MYSQL_PASSWORD) || clean(process.env.SQL_PASSWORD);
const port = Number(clean(process.env.DB_PORT) || clean(process.env.MYSQL_PORT) || clean(process.env.SQL_PORT) || 3306) || 3306;

if (!connectionString && (!host || !database || !user)) {
  throw new Error('DATABASE_URL (mysql://...) or DB_HOST/DB_NAME/DB_USER must be set in environment variables.');
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'mysql',
  dbCredentials: connectionString
    ? {
        url: connectionString,
      }
    : {
        host,
        port,
        user,
        password,
        database,
      },
  verbose: true,
});
