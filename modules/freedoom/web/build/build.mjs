// SPDX-License-Identifier: GPL-2.0-or-later
// Bundles src/ into the one app.html the module ships. It reads only committed files, so the same checkout gives the same bytes.
// Usage: node build/build.mjs [--out dist/app.html] [--pin ../manifest.json]
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, transform } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => (args.includes(name) ? resolve(args[args.indexOf(name) + 1]) : null);
const out = flag('--out') ?? resolve(root, 'dist/app.html');
const pin = flag('--pin');

// Whitespace only: the engine's glue reaches its file system by property name, so names stay as they are.
const engine = (await transform(readFileSync(resolve(root, 'vendor/doom.js'), 'utf8'), { minifyWhitespace: true, charset: 'ascii', legalComments: 'none' })).code;
const result = await build({
  entryPoints: [resolve(root, 'src/main.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  write: false,
  charset: 'ascii',
  legalComments: 'none',
  loader: { '.z': 'base64' },
  banner: { js: engine },
  logLevel: 'warning',
});

// A script element ends at the first closing tag or comment opener, so neither may appear in the code.
const code = result.outputFiles[0].text.replaceAll('</script', String.raw`<\/script`).replaceAll('<!--', String.raw`<\!--`);
const page = readFileSync(resolve(root, 'src/page.html'), 'utf8');
const escape = (t) => t.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const texts = [
  ['GNU General Public License, version 2', '../LICENSE'],
  ['Freedoom, 3 clause BSD licence', '../licenses/freedoom-COPYING.txt'],
  ['Emscripten', '../licenses/emscripten-LICENSE.txt'],
  ['musl libc', '../licenses/musl-COPYRIGHT.txt'],
].map(([title, path]) => `<h3>${title}</h3>\n<pre>${escape(readFileSync(resolve(root, path), 'utf8').replace(/^\uFEFF/, ''))}</pre>`).join('\n');
const html = page.replace('/* code */', () => code).replace('<!-- licences -->', () => texts);

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
const sha = createHash('sha256').update(html).digest('hex');
console.log(`${relative(process.cwd(), out)} ${Buffer.byteLength(html)} bytes sha256 ${sha}`);

if (pin) {
  const manifest = JSON.parse(readFileSync(pin, 'utf8'));
  if (!manifest.web_app) throw new Error('the manifest has no web_app to pin');
  manifest.web_app.artifact = { path: `modules/${manifest.id}/${manifest.version}/app.html`, sha256: sha };
  writeFileSync(pin, JSON.stringify(manifest, null, 2) + '\n');
}
