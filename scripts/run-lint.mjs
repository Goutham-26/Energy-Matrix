import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const targetDirs = ['packages', 'services', 'scripts', 'apps/voltpulse-app/src'];
const exts = new Set(['.js', '.mjs', '.ts', '.tsx']);
const issues = [];

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.expo' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (exts.has(path.extname(entry.name))) {
      checkFile(full);
    }
  }
}

function checkFile(filePath) {
  const rel = path.relative(root, filePath);
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');

  lines.forEach((line, idx) => {
    if (/\beval\s*\(/.test(line) && !rel.endsWith('run-lint.mjs') && !rel.endsWith('run-security-audit.mjs')) {
      issues.push(`${rel}:${idx + 1} [quality/no-eval] Avoid eval()`);
    }
    if (/new Function\s*\(/.test(line) && !rel.endsWith('run-lint.mjs')) {
      issues.push(`${rel}:${idx + 1} [quality/no-new-function] Avoid dynamic Function constructor`);
    }
    if (/\bvar\s+[a-zA-Z_$]/.test(line.trimStart())) {
      issues.push(`${rel}:${idx + 1} [style/no-var] Use const or let instead of var`);
    }
  });
}

for (const d of targetDirs) walk(path.join(root, d));

if (issues.length > 0) {
  console.error('Lint check failed:\n' + issues.join('\n'));
  process.exit(1);
}

console.log('✓ Static code quality & lint rules passed across all packages and services.');
