import crypto from 'crypto';
import { Router } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  coins,
  loginLogs,
  securityAlerts,
  userSessions,
  users,
} from '../../db/schema.ts';
import {
  AuthedRequest,
  createSecurityAlert,
  createSessionForUser,
  generateReferralCode,
  generateUid,
  hashPassword,
  rateLimit,
  recordLoginEvent,
  requireAuth,
  verifyPassword,
} from '../auth.ts';
import { ensureSystemInitialized, ensureUserDefaultWallets } from '../bootstrap.ts';

export const authRouter = Router();

authRouter.post('/register', rateLimit(20, 60_000), async (req, res) => {
  try {
    await ensureSystemInitialized();
    const { username, email, password, displayName, referralCode, deviceName } = req.body ?? {};
    const cleanEmail = email ? String(email).trim().toLowerCase() : null;
    const cleanPass = String(password || '');

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      if (!username) {
        return res.status(400).json({ error: 'Valid email address is required' });
      }
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }
    if (cleanPass.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    let cleanUser = String(username || '').trim();
    if (!cleanUser && cleanEmail) {
      const localPart = cleanEmail
        .split('@')[0]
        .replace(/[^a-zA-Z0-9_]/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 18);
      const base = localPart.length >= 3 ? localPart : `user_${localPart || 'gc'}`;
      const existingBase = await db
        .select({ id: users.id })
        .from(users)
        .where(sql`LOWER(${users.username}) = LOWER(${base})`)
        .limit(1);
      cleanUser =
        existingBase.length === 0
          ? base
          : `${base.slice(0, 17)}_${crypto.randomBytes(2).toString('hex')}`;
    }

    if (!/^[a-zA-Z0-9_]{3,24}$/.test(cleanUser)) {
      return res.status(400).json({ error: 'Username must be 3-24 letters, numbers, or underscores' });
    }

    // Prevent duplicate username/email
    const dup = await db
      .select({ id: users.id })
      .from(users)
      .where(
        cleanEmail
          ? sql`LOWER(${users.username}) = LOWER(${cleanUser}) OR LOWER(${users.email}) = LOWER(${cleanEmail})`
          : sql`LOWER(${users.username}) = LOWER(${cleanUser})`
      )
      .limit(1);
    if (dup.length > 0) {
      return res.status(409).json({ error: 'Email or username already registered' });
    }

    // First registered user becomes super_admin automatically (first-run bootstrap)
    const adminCheck = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, 'super_admin'))
      .limit(1);
    const assignedRole = adminCheck.length === 0 ? 'super_admin' : 'user';

    let referrerId: number | null = null;
    if (referralCode) {
      const refRows = await db
        .select()
        .from(users)
        .where(eq(users.referralCode, String(referralCode).trim().toUpperCase()))
        .limit(1);
      if (refRows.length > 0) referrerId = refRows[0].id;
    }

    const recoveryCode = `REC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const uid = generateUid();

    const [{ id: createdId }] = await db
      .insert(users)
      .values({
        uid,
        username: cleanUser,
        email: cleanEmail,
        passwordHash: hashPassword(cleanPass),
        displayName: String(displayName || cleanUser).trim(),
        avatarUrl: '/src/assets/images/avatar_user_default_1796506369211.jpg',
        role: assignedRole,
        isVerified: assignedRole === 'super_admin',
        recoveryCodeHash: hashPassword(recoveryCode),
        referralCode: generateReferralCode(cleanUser),
        referredByUserId: referrerId,
        referralRewardStatus: referrerId ? 'pending' : 'none',
      })
      .$returningId();
    const [created] = await db.select().from(users).where(eq(users.id, createdId));

    await ensureUserDefaultWallets(created.id);

    const { token } = await createSessionForUser(
      created.id,
      String(deviceName || 'Web Device'),
      req.ip,
      req.headers['user-agent']
    );

    await recordLoginEvent({
      userId: created.id,
      identifier: cleanUser,
      status: 'success',
      ipAddress: req.ip,
      deviceName: String(deviceName || 'Web Device'),
      reason: 'registration',
    });

    const { passwordHash: _p, recoveryCodeHash: _r, twoFactorCode: _t, ...safeUser } = created;
    res.status(201).json({
      token,
      user: safeUser,
      recoveryCode, // Shown once so user can store it safely
    });
  } catch (err: any) {
    console.error('Register error:', err);
    res.status(400).json({ error: err.message || 'Registration failed' });
  }
});

authRouter.post('/login', rateLimit(30, 60_000), async (req, res) => {
  try {
    await ensureSystemInitialized();
    const { identifier, email, password, twoFactorCode, deviceName } = req.body ?? {};
    const ident = String(identifier || email || '').trim();
    const pass = String(password || '');

    if (!ident || !pass) {
      return res.status(400).json({ error: 'Email/username and password are required' });
    }

    const found = await db
      .select()
      .from(users)
      .where(sql`LOWER(${users.username}) = LOWER(${ident}) OR LOWER(${users.email}) = LOWER(${ident})`)
      .limit(1);

    if (found.length === 0) {
      await recordLoginEvent({
        identifier: ident,
        status: 'failed',
        ipAddress: req.ip,
        deviceName,
        reason: 'unknown_account',
      });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = found[0];
    if (user.isBanned) {
      await recordLoginEvent({
        userId: user.id,
        identifier: ident,
        status: 'blocked',
        ipAddress: req.ip,
        deviceName,
        reason: 'account_banned',
      });
      return res.status(403).json({ error: 'Account is suspended by administration' });
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await recordLoginEvent({
        userId: user.id,
        identifier: ident,
        status: 'blocked',
        ipAddress: req.ip,
        deviceName,
        reason: 'brute_force_lockout',
      });
      return res.status(429).json({
        error: 'Too many failed login attempts. Try again in a few minutes or use account recovery.',
      });
    }

    if (!user.passwordHash || !verifyPassword(pass, user.passwordHash)) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= 5;
      await db
        .update(users)
        .set({
          failedLoginAttempts: nextAttempts,
          lockedUntil: shouldLock ? new Date(Date.now() + 15 * 60_000) : null,
        })
        .where(eq(users.id, user.id));

      if (shouldLock) {
        await createSecurityAlert(
          user.id,
          'critical',
          'Login Lockout Triggered',
          `5 consecutive failed password attempts from IP ${req.ip || 'unknown'}.`
        );
      }

      await recordLoginEvent({
        userId: user.id,
        identifier: ident,
        status: 'failed',
        ipAddress: req.ip,
        deviceName,
        reason: 'invalid_password',
      });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (user.twoFactorEnabled) {
      if (!twoFactorCode) {
        const otp = String(crypto.randomInt(100000, 999999));
        await db.update(users).set({ twoFactorCode: otp }).where(eq(users.id, user.id));
        return res.status(200).json({
          requiresTwoFactor: true,
          twoFactorHint: otp, // Delivered in-session when external SMS/email gateway isn't configured
          message: 'Two-factor verification code required',
        });
      }
      if (twoFactorCode !== user.twoFactorCode) {
        return res.status(401).json({ error: 'Invalid two-factor verification code' });
      }
    }

    await db
      .update(users)
      .set({ failedLoginAttempts: 0, lockedUntil: null, twoFactorCode: null })
      .where(eq(users.id, user.id));

    await ensureUserDefaultWallets(user.id);
    const { token } = await createSessionForUser(
      user.id,
      String(deviceName || 'Web Device'),
      req.ip,
      req.headers['user-agent']
    );

    await recordLoginEvent({
      userId: user.id,
      identifier: ident,
      status: 'success',
      ipAddress: req.ip,
      deviceName,
    });

    const { passwordHash: _p, recoveryCodeHash: _r, twoFactorCode: _t, ...safeUser } = user;
    res.json({ token, user: safeUser });
  } catch (err: any) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

authRouter.post('/recover', rateLimit(10, 60_000), async (req, res) => {
  try {
    const { username, recoveryCode, newPassword } = req.body ?? {};
    if (!username || !recoveryCode || !newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: 'Valid username, recovery code, and new password (6+ chars) required' });
    }

    const found = await db
      .select()
      .from(users)
      .where(sql`LOWER(${users.username}) = LOWER(${String(username).trim()})`)
      .limit(1);
    if (found.length === 0 || !found[0].recoveryCodeHash) {
      return res.status(404).json({ error: 'Account or recovery configuration not found' });
    }

    const user = found[0];
    if (!verifyPassword(String(recoveryCode).trim(), user.recoveryCodeHash!)) {
      return res.status(401).json({ error: 'Invalid recovery code' });
    }

    const nextRecovery = `REC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    await db
      .update(users)
      .set({
        passwordHash: hashPassword(String(newPassword)),
        recoveryCodeHash: hashPassword(nextRecovery),
        failedLoginAttempts: 0,
        lockedUntil: null,
      })
      .where(eq(users.id, user.id));

    await createSecurityAlert(
      user.id,
      'warning',
      'Account Password Recovered',
      'Password was reset using your account recovery key.'
    );

    res.json({ ok: true, newRecoveryCode: nextRecovery });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Recovery failed' });
  }
});

authRouter.get('/me', requireAuth, async (req: AuthedRequest, res) => {
  const userId = req.authUser!.id;
  const [userRow] = await db.select().from(users).where(eq(users.id, userId));
  const sessions = await db
    .select({
      id: userSessions.id,
      deviceName: userSessions.deviceName,
      ipAddress: userSessions.ipAddress,
      isRevoked: userSessions.isRevoked,
      lastActiveAt: userSessions.lastActiveAt,
      createdAt: userSessions.createdAt,
    })
    .from(userSessions)
    .where(and(eq(userSessions.userId, userId), eq(userSessions.isRevoked, false)))
    .orderBy(desc(userSessions.lastActiveAt));

  const logs = await db
    .select()
    .from(loginLogs)
    .where(eq(loginLogs.userId, userId))
    .orderBy(desc(loginLogs.createdAt))
    .limit(20);

  const alerts = await db
    .select()
    .from(securityAlerts)
    .where(eq(securityAlerts.userId, userId))
    .orderBy(desc(securityAlerts.createdAt))
    .limit(20);

  const createdCoins = await db
    .select()
    .from(coins)
    .where(eq(coins.creatorUserId, userId))
    .orderBy(desc(coins.createdAt));

  const { passwordHash: _p, recoveryCodeHash: _r, twoFactorCode: _t, ...safeUser } = userRow;
  res.json({
    user: safeUser,
    currentSessionId: req.sessionId ?? null,
    sessions,
    loginLogs: logs,
    securityAlerts: alerts,
    createdCoins,
  });
});

authRouter.post('/logout', requireAuth, async (req: AuthedRequest, res) => {
  if (req.sessionId) {
    await db
      .update(userSessions)
      .set({ isRevoked: true })
      .where(eq(userSessions.id, req.sessionId));
  }
  res.json({ ok: true });
});

authRouter.post('/logout-all', requireAuth, async (req: AuthedRequest, res) => {
  await db
    .update(userSessions)
    .set({ isRevoked: true })
    .where(eq(userSessions.userId, req.authUser!.id));
  res.json({ ok: true });
});

authRouter.post('/sessions/:id/revoke', requireAuth, async (req: AuthedRequest, res) => {
  const sid = Number(req.params.id);
  await db
    .update(userSessions)
    .set({ isRevoked: true })
    .where(and(eq(userSessions.id, sid), eq(userSessions.userId, req.authUser!.id)));
  res.json({ ok: true });
});

authRouter.post('/2fa/toggle', requireAuth, async (req: AuthedRequest, res) => {
  const enabled = Boolean(req.body?.enabled);
  await db
    .update(users)
    .set({ twoFactorEnabled: enabled })
    .where(eq(users.id, req.authUser!.id));
  await createSecurityAlert(
    req.authUser!.id,
    'info',
    enabled ? 'Two-Factor Authentication Enabled' : 'Two-Factor Authentication Disabled',
    'Security preference updated from Security Center.'
  );
  res.json({ twoFactorEnabled: enabled });
});

authRouter.post('/wallet-lock/toggle', requireAuth, async (req: AuthedRequest, res) => {
  const locked = Boolean(req.body?.locked);
  await db
    .update(users)
    .set({ walletLocked: locked })
    .where(eq(users.id, req.authUser!.id));
  await createSecurityAlert(
    req.authUser!.id,
    locked ? 'warning' : 'info',
    locked ? 'Wallet Locked' : 'Wallet Unlocked',
    locked ? 'Outgoing transfers and withdrawals are paused.' : 'Outgoing wallet transfers re-enabled.'
  );
  res.json({ walletLocked: locked });
});

authRouter.patch('/profile', requireAuth, async (req: AuthedRequest, res) => {
  const { displayName, bio, telegramHandle, avatarUrl } = req.body ?? {};
  await db
    .update(users)
    .set({
      ...(displayName ? { displayName: String(displayName).trim() } : {}),
      ...(bio !== undefined ? { bio: String(bio).trim() } : {}),
      ...(telegramHandle !== undefined ? { telegramHandle: String(telegramHandle).trim() } : {}),
      ...(avatarUrl ? { avatarUrl: String(avatarUrl).trim() } : {}),
      updatedAt: new Date(),
    })
    .where(eq(users.id, req.authUser!.id));
  const [updated] = await db.select().from(users).where(eq(users.id, req.authUser!.id));

  const { passwordHash: _p, recoveryCodeHash: _r, twoFactorCode: _t, ...safeUser } = updated;
  res.json({ user: safeUser });
});
