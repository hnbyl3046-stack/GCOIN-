import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import readline from 'readline/promises';
import { stdin as input, stdout as output } from 'process';
import { eq, sql } from 'drizzle-orm';
import mysql from 'mysql2/promise';
import { db, getDatabaseConfigStatus, reloadDatabasePool } from '../db/index.ts';
import { platformSettings, users } from '../db/schema.ts';
import {
  generateReferralCode,
  generateUid,
  hashPassword,
} from './auth.ts';
import {
  ensureSystemInitialized,
  ensureUserDefaultWallets,
  resetSystemInitializedFlag,
} from './bootstrap.ts';

function parseCliArgs(argv: string[]) {
  const args: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const eqIdx = token.indexOf('=');
    if (eqIdx !== -1) {
      args[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
    } else {
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args[token.slice(2)] = next;
        i++;
      } else {
        args[token.slice(2)] = 'true';
      }
    }
  }
  return args;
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

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const nonInteractive = args.yes === 'true' || !process.stdin.isTTY;
  const rl = nonInteractive ? null : readline.createInterface({ input, output });

  const ask = async (label: string, fallback = '') => {
    if (!rl) return fallback;
    const suffix = fallback ? ` [${fallback}]` : '';
    const answer = (await rl.question(`${label}${suffix}: `)).trim();
    return answer || fallback;
  };

  try {
    console.log('\n=== معالج تثبيت محفظة جي كوين (MySQL + Node.js) ===\n');

    const cfgStatus = getDatabaseConfigStatus();
    let dbConnected = false;

    if (cfgStatus.configured && !args.host && !args.url && !args.db) {
      try {
        const testConn = cfgStatus.connectionString
          ? await mysql.createConnection(cfgStatus.connectionString)
          : await mysql.createConnection({
              host: cfgStatus.host || 'localhost',
              port: cfgStatus.port || 3306,
              database: cfgStatus.database,
              user: cfgStatus.user,
              password: cfgStatus.password,
              connectTimeout: 10000,
              ...(cfgStatus.useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
            });
        await testConn.query('SELECT 1');
        await testConn.end();
        dbConnected = true;
        console.log('✓ تم الاتصال بقاعدة بيانات MySQL من إعدادات البيئة الحالية.');
      } catch {
        dbConnected = false;
      }
    }

    if (!dbConnected) {
      const urlArg = args.url || '';
      const envUpdates: Record<string, string> = {};

      if (urlArg) {
        const parsed = new URL(urlArg);
        const sslBool = args.ssl === 'true';
        const testConn = await mysql.createConnection({
          host: parsed.hostname || 'localhost',
          port: Number(parsed.port || 3306) || 3306,
          user: decodeURIComponent(parsed.username || ''),
          password: decodeURIComponent(parsed.password || ''),
          database: parsed.pathname.replace(/^\//, ''),
          connectTimeout: 10000,
          ...(sslBool ? { ssl: { rejectUnauthorized: false } } : {}),
        });
        await testConn.query('SELECT 1');
        await testConn.end();

        process.env.DATABASE_URL = urlArg;
        process.env.DATABASE_SSL = sslBool ? 'true' : 'false';
        envUpdates.DATABASE_URL = urlArg;
        envUpdates.DATABASE_SSL = sslBool ? 'true' : 'false';
        if (process.env.DB_HOST?.startsWith('/app/cloudsql/')) {
          delete process.env.DB_HOST;
        }
      } else {
        const host = args.host || (await ask('مضيف MySQL (Host)', 'localhost'));
        const port = Number(args.port || (await ask('منفذ MySQL (Port)', '3306'))) || 3306;
        const database = args.db || (await ask('اسم قاعدة البيانات (DB_NAME)'));
        const user = args.user || (await ask('اسم مستخدم القاعدة (DB_USER)'));
        const password =
          args.password !== undefined
            ? args.password
            : await ask('كلمة مرور القاعدة (DB_PASSWORD)', '');
        const sslAnswer =
          args.ssl || (await ask('تفعيل SSL؟ (true/false)', 'false'));
        const sslBool = sslAnswer.toLowerCase() === 'true';

        if (!host || !database || !user) {
          throw new Error('بيانات قاعدة بيانات MySQL غير مكتملة (المضيف/اسم القاعدة/المستخدم).');
        }

        console.log('\nجاري اختبار الاتصال بقاعدة بيانات MySQL...');
        const testConn = await mysql.createConnection({
          host,
          port,
          database,
          user,
          password,
          connectTimeout: 10000,
          ...(sslBool ? { ssl: { rejectUnauthorized: false } } : {}),
        });
        await testConn.query('SELECT 1');
        await testConn.end();
        console.log('✓ تم الاتصال بقاعدة بيانات MySQL بنجاح.');

        delete process.env.DATABASE_URL;
        delete process.env.MYSQL_URL;
        process.env.DB_HOST = host;
        process.env.DB_PORT = String(port);
        process.env.DB_NAME = database;
        process.env.DB_USER = user;
        process.env.DB_PASSWORD = password;
        process.env.DB_SSL = sslBool ? 'true' : 'false';

        envUpdates.DB_HOST = host;
        envUpdates.DB_PORT = String(port);
        envUpdates.DB_NAME = database;
        envUpdates.DB_USER = user;
        envUpdates.DB_PASSWORD = password;
        envUpdates.DB_SSL = sslBool ? 'true' : 'false';
      }

      if (!process.env.SESSION_SECRET) {
        const generatedSecret = crypto.randomBytes(32).toString('hex');
        process.env.SESSION_SECRET = generatedSecret;
        envUpdates.SESSION_SECRET = generatedSecret;
      }

      upsertEnvFile(envUpdates);
      console.log('✓ تم حفظ إعدادات الاتصال في ملف .env.');
      resetSystemInitializedFlag();
      await reloadDatabasePool();
    }

    console.log('جاري إنشاء جداول MySQL وتهيئة عملة GCO...');
    await ensureSystemInitialized();
    console.log('✓ تم إنشاء جميع الجداول وتجهيز المنصة بنجاح.');

    const existingAdmins = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.role, 'super_admin'))
      .limit(1);

    if (existingAdmins.length === 0) {
      const appName =
        args['app-name'] || (await ask('اسم المنصة', 'محفظة جي كوين'));
      const displayName =
        args.name || (await ask('الاسم الظاهر للمدير الأعلى', 'مسؤول المنصة'));
      const adminEmail = (
        args.email ||
        process.env.ADMIN_EMAIL ||
        (await ask('البريد الإلكتروني للمدير الأعلى'))
      )
        .trim()
        .toLowerCase();
      const adminPassword =
        args['admin-pass'] ||
        process.env.ADMIN_PASSWORD ||
        (await ask('كلمة مرور المدير (6 أحرف على الأقل)'));

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
        throw new Error('البريد الإلكتروني للمدير غير صحيح.');
      }
      if (!adminPassword || adminPassword.length < 6) {
        throw new Error('كلمة مرور المدير يجب أن تكون 6 أحرف على الأقل.');
      }

      const dup = await db
        .select({ id: users.id })
        .from(users)
        .where(sql`LOWER(${users.email}) = LOWER(${adminEmail})`)
        .limit(1);
      if (dup.length === 0) {
        const recoveryCode = `REC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        const username = 'gcoin_admin';
        const [{ id: createdId }] = await db
          .insert(users)
          .values({
            uid: generateUid(),
            username,
            email: adminEmail,
            passwordHash: hashPassword(adminPassword),
            displayName,
            avatarUrl: '/src/assets/images/avatar_user_default_1796506369211.jpg',
            role: 'super_admin',
            isVerified: true,
            recoveryCodeHash: hashPassword(recoveryCode),
            referralCode: generateReferralCode(username),
          })
          .$returningId();

        await ensureUserDefaultWallets(createdId);
        console.log(`✓ تم إنشاء حساب المدير الأعلى: ${adminEmail}`);
        console.log(`✓ رمز الاسترداد الاحتياطي للمدير: ${recoveryCode}`);
      }

      if (appName.trim()) {
        await db.update(platformSettings).set({ appName: appName.trim() });
      }
    } else {
      console.log(`✓ حساب المدير الأعلى موجود مسبقاً (${existingAdmins[0].email}).`);
    }

    const distIndex = path.resolve(process.cwd(), 'dist', 'index.html');
    if (!fs.existsSync(distIndex)) {
      console.log('جاري بناء واجهة الإنتاج (npm run build)...');
      execSync('npm run build', { cwd: process.cwd(), stdio: 'inherit', env: process.env });
    }

    console.log('\n🎉 اكتمل التثبيت بنجاح! يمكنك الآن تشغيل المنصة عبر: npm start\n');
    process.exit(0);
  } catch (err: any) {
    console.error('\n❌ فشل التثبيت:', err?.message || err);
    process.exit(1);
  } finally {
    rl?.close();
  }
}

main();
