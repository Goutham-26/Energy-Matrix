import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const scanDirs = ['packages', 'services', 'apps/voltpulse-app', 'infra', '.github'];
const exts = new Set(['.js', '.mjs', '.ts', '.tsx', '.sql', '.yml', '.yaml', '.json']);
const findings = [];
let filesScanned = 0;

const RULES = [
  { id: 'SEC-001', severity: 'HIGH', desc: 'Hardcoded private key / PEM header', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { id: 'SEC-002', severity: 'HIGH', desc: 'Hardcoded AWS access key pattern', regex: /AKIA[0-9A-Z]{16}/ },
  { id: 'SEC-003', severity: 'HIGH', desc: 'Potential hardcoded API token', regex: /(sk_live_|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{35})/ },
  { id: 'SEC-004', severity: 'MEDIUM', desc: 'Unsafe child_process exec with string interpolation', regex: /exec\(\s*`[^`]*\$\{/ },
  { id: 'SEC-005', severity: 'MEDIUM', desc: 'SQL string interpolation risk', regex: /\.(prepare|exec)\(\s*`[^`]*(SELECT|INSERT|UPDATE|DELETE)[^`]*\$\{/i },
  { id: 'SEC-006', severity: 'MEDIUM', desc: 'Disabled TLS certificate verification', regex: /NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0/ }
];

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.expo' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (exts.has(path.extname(entry.name))) {
      filesScanned += 1;
      const content = fs.readFileSync(full, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        for (const rule of RULES) {
          if (rule.regex.test(line)) {
            findings.push({
              file: path.relative(root, full),
              line: idx + 1,
              ...rule
            });
          }
        }
      });
    }
  }
}

for (const d of scanDirs) walk(path.join(root, d));

console.log(`VoltPulse Security & SAST Audit: scanned ${filesScanned} files across monorepo.`);
if (findings.length > 0) {
  console.error('Security findings detected:', findings);
  process.exit(1);
}
console.log('✓ 0 SAST vulnerabilities, 0 hardcoded secrets, 0 SQL injection patterns detected.');
