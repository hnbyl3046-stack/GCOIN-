import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const cwd = process.cwd();
const distIndex = path.join(cwd, 'dist', 'index.html');
const viteBin = path.join(cwd, 'node_modules', 'vite', 'bin', 'vite.js');

// Auto-build frontend assets upon upload / npm install on Node.js hosting if dist/ is missing
if (!fs.existsSync(distIndex) && fs.existsSync(viteBin)) {
  try {
    console.log('[Gcoin Wallet] Preparing production frontend bundle (vite build)...');
    execSync('npm run build', { cwd, stdio: 'inherit', env: process.env });
  } catch (err) {
    console.warn('[Gcoin Wallet] Deferred build to startup:', err?.message || err);
  }
}
