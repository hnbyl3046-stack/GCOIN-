import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { eq, sql } from 'drizzle-orm';
import { Pool } from 'pg';
import {
  db,
  getDatabaseConfigStatus,
  pool,
  reloadDatabasePool,
} from '../../db/index.ts';
import { users } from '../../db/schema.ts';
import {
  createSessionForUser,
  generateReferralCode,
  generateUid,
  hashPassword,
} from '../auth.ts';
import {
  ensureSystemInitialized,
  ensureUserDefaultWallets,
  resetSystemInitializedFlag,
} from '../bootstrap.ts';

export const installerRouter = Router();

async function inspectInstallState() {
  const cfg = getDatabaseConfigStatus();
  let dbConnected = false;
  let schemaReady = false;
  let hasAdmin = false;
  let dbError: string | null = null;

  if (cfg.configured) {
    try {
      const client = await pool.connect();
      try {
        await client.query('SELECT 1');
        dbConnected = true;
        const reg = await client.query(`SELECT to_regclass('public.users') AS tbl`);
        schemaReady = Boolean(reg.rows[0]?.tbl);
      } finally {
        client.release();
      }
      if (schemaReady) {
        const adminCheck = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.role, 'super_admin'))
          .limit(1);
        hasAdmin = adminCheck.length > 0;
      }
    } catch (err: any) {
      dbError = err?.message || 'تعذر الاتصال بقاعدة البيانات';
    }
  }

  return {
    needsInstall: !cfg.configured || !dbConnected || !schemaReady || !hasAdmin,
    dbConfigured: cfg.configured,
    dbConnected,
    schemaReady,
    hasAdmin,
    dbError,
  };
}

function escapeEnvValue(val: string): string {
  return `"${String(val).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '')}"`;
}

function upsertEnvFile(updates: Record<string, string>) {
  const envPath = path.resolve(process.cwd(), '.env');
  const existingLines = fs.existsSync(envPath)
    ? fs.readFileSync(envPath, 'utf8').split(/\r?\n/)
    : [];

  const seen = new Set<string>();
  const nextLines = existingLines
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const match = line.match(/^([A-Z0-9_]+)=/);
      if (match && Object.prototype.hasOwnProperty.call(updates, match[1])) {
        seen.add(match[1]);
        return `${match[1]}=${escapeEnvValue(updates[match[1]])}`;
      }
      return line;
    });

  for (const [k, v] of Object.entries(updates)) {
    if (!seen.has(k)) {
      nextLines.push(`${k}=${escapeEnvValue(v)}`);
    }
  }

  fs.writeFileSync(envPath, nextLines.join('\n') + '\n', 'utf8');
}

installerRouter.get('/status', async (_req, res) => {
  try {
    const state = await inspectInstallState();
    res.json(state);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'تعذر فحص حالة التنصيب' });
  }
});

installerRouter.post('/setup', async (req, res) => {
  try {
    const current = await inspectInstallState();
    if (!current.needsInstall) {
      return res.status(403).json({
        error: 'التنصيب مكتمل بالفعل وتم تأمين المثبّت.',
      });
    }

    const {
      databaseUrl,
      host,
      port,
      database,
      user,
      password,
      useSsl,
      appName,
      adminEmail,
      adminPassword,
      adminDisplayName,
    } = req.body ?? {};

    // 1. Configure database connection if not already connected
    if (!current.dbConnected) {
      const cleanUrl = String(databaseUrl || '').trim();
      const cleanHost = String(host || '').trim();
      const cleanDb = String(database || '').trim();
      const cleanUser = String(user || '').trim();
      const cleanPass = String(password || '');
      const cleanPort = Number(port || 5432);
      const sslBool = Boolean(useSsl);

      if (!cleanUrl && (!cleanHost || !cleanDb || !cleanUser)) {
        return res.status(400).json({
          error: 'يرجى إدخال رابط PostgreSQL أو بيانات الخادم واسم القاعدة والمستخدم.',
        });
      }

      const testPool = new Pool(
        cleanUrl
          ? {
              connectionString: cleanUrl,
              connectionTimeoutMillis: 10000,
              ...(sslBool || cleanUrl.includes('sslmode=require')
                ? { ssl: { rejectUnauthorized: false } }
                : {}),
            }
          : {
              host: cleanHost,
              port: cleanPort,
              database: cleanDb,
              user: cleanUser,
              password: cleanPass,
              connectionTimeoutMillis: 10000,
              ...(sslBool ? { ssl: { rejectUnauthorized: false } } : {}),
            }
      );

      try {
        const client = await testPool.connect();
        await client.query('SELECT 1');
        client.release();
      } catch (connErr: any) {
        await testPool.end().catch(() => {});
        return res.status(400).json({
          error: `فشل الاتصال بقاعدة البيانات: ${connErr?.message || 'تحقق من البيانات'}`,
        });
      }
      await testPool.end().catch(() => {});

      const envUpdates: Record<string, string> = {};
      if (cleanUrl) {
        process.env.DATABASE_URL = cleanUrl;
        envUpdates.DATABASE_URL = cleanUrl;
        if (sslBool) {
          process.env.DATABASE_SSL = 'true';
          envUpdates.DATABASE_SSL = 'true';
        }
      } else {
        process.env.SQL_HOST = cleanHost;
        process.env.SQL_PORT = String(cleanPort);
        process.env.SQL_DB_NAME = cleanDb;
        process.env.SQL_USER = cleanUser;
        process.env.SQL_PASSWORD = cleanPass;
        process.env.SQL_SSL = sslBool ? 'true' : 'false';
        envUpdates.SQL_HOST = cleanHost;
        envUpdates.SQL_PORT = String(cleanPort);
        envUpdates.SQL_DB_NAME = cleanDb;
        envUpdates.SQL_USER = cleanUser;
        envUpdates.SQL_PASSWORD = cleanPass;
        envUpdates.SQL_SSL = sslBool ? 'true' : 'false';
      }

      try {
        upsertEnvFile(envUpdates);
      } catch {
        // Read-only filesystem edge case: process.env already updated in memory
      }

      resetSystemInitializedFlag();
      await reloadDatabasePool();
    }

    // 2. Create all database tables & seed core GCO ecosystem
    await ensureSystemInitialized();

    // 3. Create initial Super Admin if none exists yet
    const existingAdmins = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, 'super_admin'))
      .limit(1);

    let sessionToken: string | null = null;
    let safeAdmin: any = null;

    if (existingAdmins.length === 0) {
      const cleanEmail = String(adminEmail || '').trim().toLowerCase();
      const cleanPass = String(adminPassword || '');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح للمسؤول.' });
      }
      if (cleanPass.length < 6) {
        return res.status(400).json({ error: 'كلمة مرور المسؤول يجب أن تكون 6 أحرف على الأقل.' });
      }

      const dup = await db
        .select({ id: users.id })
        .from(users)
        .where(sql`LOWER(${users.email}) = LOWER(${cleanEmail})`)
        .limit(1);
      if (dup.length > 0) {
        return res.status(409).json({ error: 'هذا البريد مسجل مسبقاً.' });
      }

      const recoveryCode = `REC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const username = 'gcoin_admin';
      const [created] = await db
        .insert(users)
        .values({
          uid: generateUid(),
          username,
          email: cleanEmail,
          passwordHash: hashPassword(cleanPass),
          displayName: String(adminDisplayName || 'مسؤول المنصة').trim(),
          avatarUrl: '/src/assets/images/avatar_user_default_1796506369211.jpg',
          role: 'super_admin',
          isVerified: true,
          recoveryCodeHash: hashPassword(recoveryCode),
          referralCode: generateReferralCode(username),
        })
        .returning();

      await ensureUserDefaultWallets(created.id);
      const { token } = await createSessionForUser(
        created.id,
        'Hostinger Installer',
        req.ip,
        req.headers['user-agent']
      );
      sessionToken = token;
      const { passwordHash: _p, recoveryCodeHash: _r, twoFactorCode: _t, ...rest } = created;
      safeAdmin = rest;
    }

    if (appName && String(appName).trim()) {
      const { platformSettings } = await import('../../db/schema.ts');
      await db.update(platformSettings).set({ appName: String(appName).trim() });
    }

    res.json({
      ok: true,
      token: sessionToken,
      user: safeAdmin,
    });
  } catch (err: any) {
    console.error('Installer setup error:', err);
    res.status(500).json({ error: err?.message || 'فشل إكمال التنصيب' });
  }
});
