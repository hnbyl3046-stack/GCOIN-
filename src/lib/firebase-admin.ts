import fs from 'fs';
import path from 'path';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';

let cachedAuth: Auth | null = null;

function initFirebaseAdminSafe(): Auth | null {
  if (cachedAuth) return cachedAuth;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf8');
    const firebaseConfig = JSON.parse(raw);
    if (!firebaseConfig?.projectId) return null;

    if (!getApps().length) {
      initializeApp({
        projectId: firebaseConfig.projectId,
      });
    }
    cachedAuth = getAuth();
    return cachedAuth;
  } catch {
    return null;
  }
}

export const adminAuth = {
  async verifyIdToken(token: string) {
    const auth = initFirebaseAdminSafe();
    if (!auth) {
      throw new Error('Firebase Admin not configured');
    }
    return auth.verifyIdToken(token);
  },
};
