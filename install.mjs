#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const cwd = process.cwd();
const nodeMajor = Number(process.versions.node.split('.')[0] || 0);

if (nodeMajor < 20) {
  console.error(
    `[خطأ] إصدار Node.js الحالي هو ${process.versions.node}. يتطلب التشغيل Node.js 20.19+ أو 22 (الموصى به: 22).`
  );
  process.exit(1);
}

const localTsxCli = path.join(cwd, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const runnerPath = path.join(cwd, 'src', 'server', 'installCli.ts');

if (!fs.existsSync(runnerPath)) {
  console.error('[خطأ] ملف src/server/installCli.ts غير موجود.');
  process.exit(1);
}

const cmd = fs.existsSync(localTsxCli) ? process.execPath : 'npx';
const args = fs.existsSync(localTsxCli)
  ? [localTsxCli, runnerPath, ...process.argv.slice(2)]
  : ['tsx', runnerPath, ...process.argv.slice(2)];

const result = spawnSync(cmd, args, {
  cwd,
  stdio: 'inherit',
  env: process.env,
});

process.exit(result.status ?? 0);
