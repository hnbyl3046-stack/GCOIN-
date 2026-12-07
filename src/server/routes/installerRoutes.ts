import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { eq, sql } from 'drizzle-orm';
import mysql from 'mysql2/promise';
import {
  db,
  getDatabaseConfigStatus,
  pool,
  reloadDatabasePool,
} from '../../db/index.ts';
import { platformSettings, users } from '../../db/schema.ts';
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
      const conn = await pool.getConnection();
      try {
        await conn.query('SELECT 1');
        dbConnected = true;
        const [tblRows] = (await conn.query(
          `SELECT table_name FROM information_schema.tables
           WHERE table_schema = DATABASE() AND table_name = 'users' LIMIT 1`
        )) as unknown as [Array<Record<string, unknown>>, unknown];
        schemaReady = tblRows.length > 0;
      } finally {
        conn.release();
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
      dbError = err?.message || 'تعذر الاتصال بقاعدة بيانات MySQL';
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

function buildMysqlConnectionOptions(body: Record<string, unknown>): {
  error?: string;
  connOpts?: mysql.ConnectionOptions;
  cleanUrl: string;
  cleanHost: string;
  cleanPort: number;
  cleanDb: string;
  cleanUser: string;
  cleanPass: string;
  sslBool: boolean;
} {
  const cleanUrl = String(body.databaseUrl || '').trim().replace(/^["']|["']$/g, '').trim();
  const cleanHost = String(body.host || '').trim().replace(/^["']|["']$/g, '');
  const cleanDb = String(body.database || '').trim().replace(/^["']|["']$/g, '');
  const cleanUser = String(body.user || '').trim().replace(/^["']|["']$/g, '');
  const cleanPass = String(body.password || '');
  const cleanPort = Number(body.port || 3306) || 3306;
  const sslBool = Boolean(body.useSsl);

  if (!cleanUrl && (!cleanHost || !cleanDb || !cleanUser)) {
    return {
      error: 'يرجى إدخال رابط MySQL أو بيانات الخادم واسم القاعدة والمستخدم.',
      cleanUrl,
      cleanHost,
      cleanPort,
      cleanDb,
      cleanUser,
      cleanPass,
      sslBool,
    };
  }

  let connOpts: mysql.ConnectionOptions;
  if (cleanUrl) {
    let parsed: URL;
    try {
      parsed = new URL(cleanUrl);
    } catch {
      return {
        error: 'صيغة رابط MySQL غير صحيحة.',
        cleanUrl,
        cleanHost,
        cleanPort,
        cleanDb,
        cleanUser,
        cleanPass,
        sslBool,
      };
    }
    connOpts = {
      host: parsed.hostname || 'localhost',
      port: Number(parsed.port || 3306) || 3306,
      user: decodeURIComponent(parsed.username || ''),
      password: decodeURIComponent(parsed.password || ''),
      database: parsed.pathname.replace(/^\//, ''),
      connectTimeout: 10000,
      ...(sslBool ? { ssl: { rejectUnauthorized: false } } : {}),
    };
  } else {
    connOpts = {
      ...(cleanHost.startsWith('/')
        ? { socketPath: cleanHost }
        : { host: cleanHost, port: cleanPort }),
      database: cleanDb,
      user: cleanUser,
      password: cleanPass,
      connectTimeout: 10000,
      ...(sslBool ? { ssl: { rejectUnauthorized: false } } : {}),
    };
  }

  return {
    connOpts,
    cleanUrl,
    cleanHost,
    cleanPort,
    cleanDb,
    cleanUser,
    cleanPass,
    sslBool,
  };
}

installerRouter.get('/status', async (_req, res) => {
  try {
    const state = await inspectInstallState();
    res.json(state);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'تعذر فحص حالة التنصيب' });
  }
});

installerRouter.post('/test-db', async (req, res) => {
  try {
    const current = await inspectInstallState();
    if (!current.needsInstall) {
      return res.status(403).json({
        error: 'التنصيب مكتمل بالفعل وتم تأمين المثبّت.',
      });
    }

    const parsed = buildMysqlConnectionOptions(req.body ?? {});
    if (parsed.error || !parsed.connOpts) {
      return res.status(400).json({ error: parsed.error || 'بيانات الاتصال غير صالحة.' });
    }

    const testConn = await mysql.createConnection(parsed.connOpts);
    try {
      const [rows] = (await testConn.query('SELECT VERSION() AS version')) as unknown as [
        Array<{ version?: string }>,
        unknown,
      ];
      res.json({
        ok: true,
        version: rows[0]?.version || 'MySQL',
      });
    } finally {
      await testConn.end();
    }
  } catch (err: any) {
    res.status(400).json({
      error: `فشل الاتصال بقاعدة بيانات MySQL: ${err?.message || 'تحقق من البيانات'}`,
    });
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

    // 1. Configure MySQL database connection if not already connected
    if (!current.dbConnected) {
      const parsed = buildMysqlConnectionOptions(req.body ?? {});
      if (parsed.error || !parsed.connOpts) {
        return res.status(400).json({ error: parsed.error || 'بيانات الاتصال غير صالحة.' });
      }
      const { cleanUrl, cleanHost, cleanPort, cleanDb, cleanUser, cleanPass, sslBool, connOpts } =
        parsed;

      try {
        const testConn = await mysql.createConnection(connOpts);
        await testConn.query('SELECT 1');
        await testConn.end();
      } catch (connErr: any) {
        return res.status(400).json({
          error: `فشل الاتصال بقاعدة بيانات MySQL: ${connErr?.message || 'تحقق من البيانات'}`,
        });
      }

      const envUpdates: Record<string, string> = {};
      if (cleanUrl) {
        process.env.DATABASE_URL = cleanUrl;
        envUpdates.DATABASE_URL = cleanUrl;
        process.env.DATABASE_SSL = sslBool ? 'true' : 'false';
        envUpdates.DATABASE_SSL = sslBool ? 'true' : 'false';
        if (process.env.DB_HOST?.startsWith('/app/cloudsql/')) {
          delete process.env.DB_HOST;
        }
      } else {
        delete process.env.DATABASE_URL;
        delete process.env.MYSQL_URL;
        process.env.DB_HOST = cleanHost;
        process.env.DB_PORT = String(cleanPort);
        process.env.DB_NAME = cleanDb;
        process.env.DB_USER = cleanUser;
        process.env.DB_PASSWORD = cleanPass;
        process.env.DB_SSL = sslBool ? 'true' : 'false';
        envUpdates.DB_HOST = cleanHost;
        envUpdates.DB_PORT = String(cleanPort);
        envUpdates.DB_NAME = cleanDb;
        envUpdates.DB_USER = cleanUser;
        envUpdates.DB_PASSWORD = cleanPass;
        envUpdates.DB_SSL = sslBool ? 'true' : 'false';
      }

      if (!process.env.SESSION_SECRET) {
        const generatedSecret = crypto.randomBytes(32).toString('hex');
        process.env.SESSION_SECRET = generatedSecret;
        envUpdates.SESSION_SECRET = generatedSecret;
      }

      try {
        upsertEnvFile(envUpdates);
      } catch {
        // Read-only filesystem edge case: process.env already updated in memory
      }

      resetSystemInitializedFlag();
      await reloadDatabasePool();
    }

    // 2. Create all MySQL tables & seed core GCO ecosystem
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
      const [{ id: createdId }] = await db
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
        .$returningId();

      const [created] = await db.select().from(users).where(eq(users.id, createdId));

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
