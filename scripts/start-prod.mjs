import fs from 'node:fs';
import path from 'node:path';
import { execSync, spawn } from 'node:child_process';

const cwd = process.cwd();
const distIndex = path.join(cwd, 'dist', 'index.html');

// Ensure production mode
if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'production';
}

// Auto-build frontend bundle on Hostinger if dist/index.html is missing
if (!fs.existsSync(distIndex)) {
  console.log('[Gcoin Wallet] dist/index.html not found — running automatic production build (vite build)...');
  try {
    execSync('npm run build', { cwd, stdio: 'inherit', env: process.env });
  } catch (err) {
    console.error('[Gcoin Wallet] Automatic frontend build failed:', err);
    process.exit(1);
  }
}

const localTsxCli = path.join(cwd, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const cmd = fs.existsSync(localTsxCli) ? process.execPath : 'npx';
const args = fs.existsSync(localTsxCli) ? [localTsxCli, 'server.ts'] : ['tsx', 'server.ts'];

const child = spawn(cmd, args, {
  cwd,
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: 'production',
  },
});

const forwardSignal = (sig) => {
  if (!child.killed) {
    child.kill(sig);
  }
};

process.on('SIGINT', () => forwardSignal('SIGINT'));
process.on('SIGTERM', () => forwardSignal('SIGTERM'));

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
