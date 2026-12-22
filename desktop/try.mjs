// npm run check [-- <Electron flags>]: runs the built Mac app's check (check.mjs), or the unbuilt app's anywhere else. It
// passes only when the check says it reached its end: an app that never started can leave exit code 0 behind too.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DONE } from './check.mjs';

const built = join(import.meta.dirname, 'release/mac-universal/Crazy Squad Editor.app/Contents/MacOS/Crazy Squad Editor');
const [app, ...args] = existsSync(built) ? [built] : [createRequire(import.meta.url)('electron'), import.meta.dirname];
const profile = mkdtempSync(join(tmpdir(), 'squad-profile-'));
const { stdout, status } = spawnSync(app, [`--user-data-dir=${profile}`, ...process.argv.slice(2), ...args], {
  env: { ...process.env, SQUAD_CHECK: '1' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], timeout: 300_000,
});
rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
process.stdout.write(stdout ?? '');
const passed = status === 0 && stdout.includes(DONE);
console.log(passed ? `Passed: ${app}` : `Failed (exit ${status}): ${app}`);
process.exit(passed ? 0 : 1);
