import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  loginLogs,
  securityAlerts,
  userSessions,
  users,
} from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  ensureSystemInitialized,
  ensureUserDefaultWallets,
  generateReferralCode,
  generateUid,
} from './bootstrap.ts';

export interface AuthedUser {
  id: number;
  uid: string;
  username: string;
  email: string | null;
  displayName: string;
  role: string;
  membershipTier: string;
  isVerified: boolean;
  isBanned: boolean;
  walletLocked: boolean;
  twoFactorEnabled: boolean;
  referralCode: string;
}

export interface AuthedRequest extends Request {
  authUser?: AuthedUser;
  sessionId?: number;
}

// Scrypt Password Hashing
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function createSessionForUser(
  userId: number,
  deviceName: string,
  ipAddress?: string,
  userAgent?: string
) {
  const rawToken = `gcs_${crypto.randomBytes(32).toString('hex')}`;
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const [{ id: sessionId }] = await db
    .insert(userSessions)
    .values({
      sessionTokenHash: tokenHash,
      userId,
      deviceName: deviceName || 'Web Browser',
      ipAddress: ipAddress || 'unknown',
      userAgent: userAgent || 'unknown',
      expiresAt,
    })
    .$returningId();

  const [session] = await db.select().from(userSessions).where(eq(userSessions.id, sessionId));

  return { token: rawToken, session };
}

// Simple sliding-window rate limiter per IP + route group
const rateMap = new Map<string, { count: number; resetAt: number }>();
export function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'ip'}:${req.baseUrl}`;
    const now = Date.now();
    const entry = rateMap.get(key);
    if (!entry || entry.resetAt <= now) {
      rateMap.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please slow down.' });
    }
    next();
  };
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    await ensureSystemInitialized();
  } catch (err) {
    console.error('System bootstrap error:', err);
    return res.status(503).json({ error: 'Database initializing, please retry.' });
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const token = authHeader.slice(7).trim();
  if (!token) return res.status(401).json({ error: 'Missing token' });

  // 1. Check internal session token
  if (token.startsWith('gcs_')) {
    try {
      const tokenHash = hashToken(token);
      const rows = await db
        .select({
          session: userSessions,
          user: users,
        })
        .from(userSessions)
        .innerJoin(users, eq(userSessions.userId, users.id))
        .where(and(eq(userSessions.sessionTokenHash, tokenHash), eq(userSessions.isRevoked, false)))
        .limit(1);

      if (rows.length > 0) {
        const { session, user } = rows[0];
        if (session.expiresAt < new Date()) {
          return res.status(401).json({ error: 'Session expired' });
        }
        if (user.isBanned) {
          return res.status(403).json({ error: 'Account is suspended' });
        }
        await db
          .update(userSessions)
          .set({ lastActiveAt: new Date() })
          .where(eq(userSessions.id, session.id));
        req.authUser = user;
        req.sessionId = session.id;
        return next();
      }
    } catch (err) {
      console.error('Session lookup error:', err);
      return res.status(500).json({ error: 'Session verification failed' });
    }
  }

  // 2. Fallback: verify Firebase ID Token (Google Sign-In integration)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    let userRows = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
    if (userRows.length === 0) {
      const baseUsername = (decoded.email?.split('@')[0] || 'gcoin_user')
        .replace(/[^a-zA-Z0-9_]/g, '')
        .slice(0, 18);
      const username = `${baseUsername}_${crypto.randomBytes(2).toString('hex')}`;
      const existingAdmins = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, 'super_admin'))
        .limit(1);
      const role = existingAdmins.length === 0 ? 'super_admin' : 'user';

      await db
        .insert(users)
        .values({
          uid: decoded.uid,
          username,
          email: decoded.email ?? null,
          displayName: decoded.name || username,
          avatarUrl: decoded.picture || '/src/assets/images/avatar_user_default_1796506369211.jpg',
          role,
          isVerified: true,
          referralCode: generateReferralCode(username),
        })
        .onDuplicateKeyUpdate({
          set: { email: decoded.email ?? null },
        });

      const [created] = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
      await ensureUserDefaultWallets(created.id);
      userRows = [created];
    }
    if (userRows[0].isBanned) {
      return res.status(403).json({ error: 'Account is suspended' });
    }
    req.authUser = userRows[0];
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser) return res.status(401).json({ error: 'تسجيل الدخول مطلوب' });
  if (!['admin', 'super_admin'].includes(req.authUser.role)) {
    return res.status(403).json({ error: 'صلاحيات المسؤول مطلوبة للوصول' });
  }
  next();
}

export async function recordLoginEvent(params: {
  userId?: number;
  identifier: string;
  status: 'success' | 'failed' | 'blocked';
  ipAddress?: string;
  deviceName?: string;
  reason?: string;
}) {
  await db.insert(loginLogs).values({
    userId: params.userId ?? null,
    identifier: params.identifier,
    status: params.status,
    ipAddress: params.ipAddress ?? 'unknown',
    deviceName: params.deviceName ?? 'Web',
    reason: params.reason ?? null,
  });
}

export async function createSecurityAlert(
  userId: number,
  severity: 'info' | 'warning' | 'critical',
  title: string,
  description: string
) {
  await db.insert(securityAlerts).values({
    userId,
    severity,
    title,
    description,
  });
}

export { generateUid, generateReferralCode, sql };
