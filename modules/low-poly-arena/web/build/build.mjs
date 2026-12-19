// Bundles the game into one self-contained app.html and, with --pin, writes its path and sha256 into the manifest.
// Usage: node build/build.mjs [--out <app.html>] [--pin <manifest.json>]
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (name) => (args.includes(name) ? resolve(args[args.indexOf(name) + 1]) : null);
const out = flag('--out') ?? resolve(root, 'dist/app.html');
const pin = flag('--pin');

const result = await build({
  entryPoints: [resolve(root, 'src/main.ts')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  write: false,
  charset: 'ascii',
  legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'warning',
});

const threeLicence = readFileSync(resolve(root, 'node_modules/three/LICENSE'), 'utf8').trim();
const header = [
  'Low Poly Arena - a slim-m module web app.',
  'This file bundles three.js, which is licensed as follows.',
  '',
  threeLicence,
].join('\n').replaceAll('*/', '* /');

// A script element ends at the first closing tag or comment opener, so neither may appear in the code.
const code = result.outputFiles[0].text.replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="color-scheme" content="dark light">
<title>Low Poly Arena</title>
</head>
<body>
<script>
/*
${header}
*/
${code}</script>
</body>
</html>
`;

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
const sha = createHash('sha256').update(html).digest('hex');
console.log(`${relative(process.cwd(), out)} ${html.length} bytes sha256 ${sha}`);

if (pin) {
  const manifest = JSON.parse(readFileSync(pin, 'utf8'));
  if (!manifest.web_app) throw new Error('the manifest has no web_app to pin');
  manifest.web_app.artifact = { path: `modules/${manifest.id}/${manifest.version}/app.html`, sha256: sha };
  writeFileSync(pin, JSON.stringify(manifest, null, 2) + '\n');
}
