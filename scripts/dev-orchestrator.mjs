import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

console.log('Starting VoltPulse BFF + Core Backend + Event Bus on http://localhost:4000 ...');
const bff = spawn(process.execPath, [path.join(root, 'services/bff/src/index.mjs')], {
  cwd: root,
  stdio: 'inherit'
});

const webPort = process.env.EXPO_WEB_PORT || '8081';
console.log(`Starting VoltPulse Cross-Platform Expo Web MFE Shell on http://localhost:${webPort} ...`);
const expoCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const web = spawn(expoCmd, ['expo', 'start', '--web', '--port', webPort], {
  cwd: path.join(root, 'apps/voltpulse-app'),
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, EXPO_NO_TELEMETRY: '1' }
});

function shutdown() {
  bff.kill();
  web.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
