import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const IGNORED_DIRS = new Set(['node_modules', '.git', 'dist']);
const TEXT_EXTS = new Set(['.ts', '.js', '.mjs', '.json', '.md', '.html', '.svg', '.yml', '.yaml', '.tf', '.example']);

// Generic open-source secret / credential patterns
const PATTERNS = [
  { name: 'Private key header', re: /-----BEGIN [A-Z0-9 ]*PRIVATE\s+KEY-----/ },
  { name: 'AWS/Aliyun-style access key ID', re: /\b(?:AKIA|LTAI)[0-9A-Za-z]{12,}\b/ },
  { name: 'GitHub token', re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/ },
  { name: 'Hardcoded password assignment', re: /(?:password|api_key|secret_key)\s*[:=]\s*["'](?!<|your_|example|REDACTED)[^"']{8,}["']/i },
];

const findings = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (TEXT_EXTS.has(path.extname(entry.name)) || entry.name === '.gitignore') {
      // Skip self so regex definitions aren't matched
      if (path.resolve(full) === path.resolve(__dirname, 'security-check.mjs')) continue;
      const content = fs.readFileSync(full, 'utf8');
      for (const p of PATTERNS) {
        if (p.re.test(content)) {
          findings.push(`${p.name}: ${path.relative(root, full)}`);
        }
      }
    }
  }
}

walk(root);

if (findings.length > 0) {
  console.error('Security check failed:');
  for (const f of findings) console.error('  -', f);
  process.exit(1);
}

console.log('Security check passed (0 secret pattern matches).');
