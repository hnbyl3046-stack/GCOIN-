import type { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { eq, and } from 'drizzle-orm';
import crypto from 'crypto';
import { db } from '../db/index.ts';
import { users, userSessions } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

interface AuthedSocket {
  ws: WebSocket;
  userId?: number;
  role?: string;
}

const clients = new Set<AuthedSocket>();

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function resolveSocketUser(token: string): Promise<{ userId: number; role: string } | null> {
  if (!token) return null;
  try {
    const tokenHash = hashSessionToken(token);
    const sessionRows = await db
      .select({
        userId: userSessions.userId,
        isRevoked: userSessions.isRevoked,
        expiresAt: userSessions.expiresAt,
        role: users.role,
      })
      .from(userSessions)
      .innerJoin(users, eq(userSessions.userId, users.id))
      .where(and(eq(userSessions.sessionTokenHash, tokenHash), eq(userSessions.isRevoked, false)));

    if (sessionRows.length > 0 && sessionRows[0].expiresAt > new Date()) {
      return { userId: sessionRows[0].userId, role: sessionRows[0].role };
    }
  } catch {
    // fallback to Firebase token verification
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const userRows = await db.select().from(users).where(eq(users.uid, decoded.uid));
    if (userRows.length > 0) {
      return { userId: userRows[0].id, role: userRows[0].role };
    }
  } catch {
    return null;
  }
  return null;
}

export function initWebSocketHub(server: HttpServer) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      if (url.pathname !== '/ws') {
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    const client: AuthedSocket = { ws };
    clients.add(client);

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg?.type === 'auth' && typeof msg.token === 'string') {
          const resolved = await resolveSocketUser(msg.token);
          if (resolved) {
            client.userId = resolved.userId;
            client.role = resolved.role;
            ws.send(JSON.stringify({ type: 'auth:ok', userId: resolved.userId }));
          }
        }
      } catch {
        // ignore malformed frames
      }
    });

    ws.on('close', () => {
      clients.delete(client);
    });

    ws.send(JSON.stringify({ type: 'connected', ts: Date.now() }));
  });

  return wss;
}

export function emitToUser(userId: number, event: string, payload: unknown) {
  const data = JSON.stringify({ type: event, payload, ts: Date.now() });
  for (const c of clients) {
    if (c.userId === userId && c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(data);
    }
  }
}

export function emitToAdmins(event: string, payload: unknown) {
  const data = JSON.stringify({ type: event, payload, ts: Date.now() });
  for (const c of clients) {
    if (
      (c.role === 'admin' || c.role === 'super_admin') &&
      c.ws.readyState === WebSocket.OPEN
    ) {
      c.ws.send(data);
    }
  }
}

export function broadcastEvent(event: string, payload: unknown) {
  const data = JSON.stringify({ type: event, payload, ts: Date.now() });
  for (const c of clients) {
    if (c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(data);
    }
  }
}
