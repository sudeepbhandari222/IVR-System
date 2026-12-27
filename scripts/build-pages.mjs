/**
 * scripts/build-pages.mjs
 * ------------------------------------------------------------
 * Builds a static export of Nagar Sathi for GitHub Pages into `./out`.
 * Next.js `output: 'export'` rejects route handlers under `app/api/`,
 * so this script temporarily moves `app/api` to `.api-backup-static`,
 * runs `next build` with static-export env vars, and always restores
 * `app/api` in a `finally` block.
 */

import { existsSync, renameSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const rootDir = process.cwd();
const apiDir = join(rootDir, 'app', 'api');
const backupDir = join(rootDir, '.api-backup-static');

let movedApi = false;
let exitCode = 0;

try {
  if (existsSync(backupDir) && !existsSync(apiDir)) {
    throw new Error(
      'Found stale `.api-backup-static` directory while `app/api` is missing. Please restore it manually before rebuilding.'
    );
  }
  if (existsSync(apiDir)) {
    if (existsSync(backupDir)) {
      throw new Error('Both `app/api` and `.api-backup-static` exist. Resolve before running build:pages.');
    }
    renameSync(apiDir, backupDir);
    movedApi = true;
    console.log('[build-pages] Temporarily moved app/api -> .api-backup-static');
  }

  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const result = spawnSync(npxCmd, ['next', 'build'], {
    cwd: rootDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: {
      ...process.env,
      GITHUB_PAGES: 'true',
      NEXT_PUBLIC_STATIC_EXPORT: '1',
      NEXT_PUBLIC_BASE_PATH: '/IVR-System',
    },
  });

  if (result.error) {
    console.error('[build-pages] Failed to run next build:', result.error);
    exitCode = 1;
  } else {
    exitCode = result.status ?? 1;
  }
} catch (error) {
  console.error('[build-pages] Error:', error.message || error);
  exitCode = 1;
} finally {
  if (movedApi && existsSync(backupDir) && !existsSync(apiDir)) {
    renameSync(backupDir, apiDir);
    console.log('[build-pages] Restored .api-backup-static -> app/api');
  }
}

process.exit(exitCode);
