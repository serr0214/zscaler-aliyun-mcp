import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const templatePath = path.join(root, 'src', 'ui', 'template.html');
const entryPath = path.join(root, 'src', 'ui', 'app.ts');
const distUiDir = path.join(root, 'dist', 'ui');
const docsDir = path.join(root, 'docs');

fs.mkdirSync(distUiDir, { recursive: true });
fs.mkdirSync(docsDir, { recursive: true });

const result = await esbuild.build({
  entryPoints: [entryPath],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  minify: true,
  write: false,
});

const jsBundle = result.outputFiles[0].text;
const template = fs.readFileSync(templatePath, 'utf8');
const html = template.replace('/*__APP_BUNDLE__*/', () => jsBundle);

fs.writeFileSync(path.join(distUiDir, 'app.html'), html, 'utf8');
fs.writeFileSync(path.join(docsDir, 'index.html'), html, 'utf8');

console.log(`Built single-file UI: dist/ui/app.html & docs/index.html (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
