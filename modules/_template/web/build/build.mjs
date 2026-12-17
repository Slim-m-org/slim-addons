// Bundles src/ into one self-contained app.html and, with --pin, writes its path and sha256 into the manifest.
// Usage: node build/build.mjs [--out <app.html>] [--pin <manifest.json>]
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (name) => (args.includes(name) ? resolve(args[args.indexOf(name) + 1]) : null);
const out = flag('--out') ?? resolve(root, 'dist/app.html');
const pin = flag('--pin');

const result = await build({
  entryPoints: [resolve(root, 'src/main.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  write: false,
  charset: 'ascii',
});
// A script element ends at the first closing tag or comment opener, so neither may appear in the code.
const code = result.outputFiles[0].text.replaceAll('</script', String.raw`<\/script`).replaceAll('<!--', String.raw`<\!--`);
const html = readFileSync(resolve(root, 'src/page.html'), 'utf8').replace('/* code */', () => code);

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
const sha256 = createHash('sha256').update(html).digest('hex');
console.log(`${out} ${html.length} bytes sha256 ${sha256}`);

if (pin) {
  const manifest = JSON.parse(readFileSync(pin, 'utf8'));
  if (!manifest.web_app) throw new Error('the manifest has no web_app to pin');
  manifest.web_app.artifact = { path: `modules/${manifest.id}/${manifest.version}/app.html`, sha256 };
  writeFileSync(pin, JSON.stringify(manifest, null, 2) + '\n');
}
