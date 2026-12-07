import 'dotenv/config';
import http from 'http';
import path from 'path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { eq } from 'drizzle-orm';
import { cleanEnv, db, getDatabaseConfigStatus } from './src/db/index.ts';
import { users } from './src/db/schema.ts';
import { ensureSystemInitialized } from './src/server/bootstrap.ts';
import { getPlatformSettingsRow } from './src/server/ledger.ts';
import { initWebSocketHub } from './src/server/realtime.ts';
import { authRouter } from './src/server/routes/authRoutes.ts';
import { financeRouter } from './src/server/routes/financeRoutes.ts';
import { marketRouter } from './src/server/routes/marketRoutes.ts';
import { ecosystemRouter } from './src/server/routes/ecosystemRoutes.ts';
import { adminRouter } from './src/server/routes/adminRoutes.ts';
import { installerRouter } from './src/server/routes/installerRoutes.ts';
import { processDueScheduledTransfers } from './src/server/services/ecosystemService.ts';

const RAW_PORT = cleanEnv(process.env.PORT);
const NUMERIC_PORT = /^\d+$/.test(RAW_PORT) ? Number(RAW_PORT) : null;
const LISTEN_PORT = RAW_PORT && !NUMERIC_PORT ? RAW_PORT : NUMERIC_PORT || 3000;
const IS_PROD = cleanEnv(process.env.NODE_ENV) === 'production';

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);

  // Attach WebSocket Hub on /ws
  initWebSocketHub(httpServer);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'gcoin-wallet', ts: Date.now() });
  });

  // Web Installer routes (auto-locks after super_admin & schema are ready)
  app.use('/api/installer', installerRouter);

  app.get('/api/public/info', async (_req, res) => {
    if (!getDatabaseConfigStatus().configured) {
      return res.status(503).json({ error: 'System requires installation', needsInstall: true });
    }
    try {
      await ensureSystemInitialized();
      const settings = await getPlatformSettingsRow();
      const adminCheck = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, 'super_admin'))
        .limit(1);
      res.json({
        appName: settings.appName,
        logoUrl: settings.logoUrl,
        telegramChannelUrl: settings.telegramChannelUrl,
        supportUrl: settings.supportUrl,
        hasAdmin: adminCheck.length > 0,
      });
    } catch (err) {
      console.error('Public info error:', err);
      res.status(503).json({ error: 'System initializing', needsInstall: true });
    }
  });

  // Domain API Routes
  app.use('/api/auth', authRouter);
  app.use('/api', financeRouter);
  app.use('/api', marketRouter);
  app.use('/api', ecosystemRouter);
  app.use('/api/admin', adminRouter);

  // Unknown API endpoints return JSON 404 instead of SPA index.html
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'المسار غير موجود' });
  });

  // Background Scheduled Transfers Worker (runs every 60s when running)
  const workerTimer = setInterval(() => {
    if (!getDatabaseConfigStatus().configured) return;
    processDueScheduledTransfers().catch((err) => {
      console.error('Scheduled transfer worker error:', err);
    });
  }, 60_000);
  workerTimer.unref();

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        ...(process.env.DISABLE_HMR === 'true' ? { hmr: false } : {}),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Centralized error handler
  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error('Unhandled API error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  );

  // Auto-create database tables & seed baseline GCO ecosystem when DB env is configured
  if (getDatabaseConfigStatus().configured) {
    ensureSystemInitialized().catch((err) => {
      console.warn('Initial DB bootstrap deferred (use installer if DB is not ready):', err?.message || err);
    });
  }

  if (typeof LISTEN_PORT === 'string') {
    httpServer.listen(LISTEN_PORT, () => {
      console.log(`Gcoin Wallet server running on socket ${LISTEN_PORT}`);
    });
  } else {
    httpServer.listen(LISTEN_PORT, '0.0.0.0', () => {
      console.log(`Gcoin Wallet server running on http://0.0.0.0:${LISTEN_PORT}`);
    });
  }
}

startServer().catch((err) => {
  console.error('Fatal server startup failure:', err);
  process.exit(1);
});
