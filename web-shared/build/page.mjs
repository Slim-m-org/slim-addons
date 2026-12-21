// Bundles a game into one app.html and, with --pin, writes its path and sha256 into the manifest.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { SIDEWAYS_DEFINE, sideways } from './sideways.mjs';
import { whatsNewDefine } from './whatsnew.mjs';

const DEFAULT_VIEWPORT = 'width=device-width,initial-scale=1,viewport-fit=cover';

function licenceHeader(root, title, credits) {
  const threeLicence = readFileSync(resolve(root, 'node_modules/three/LICENSE'), 'utf8').trim();
  const text = [`${title} - a slim-m module web app.`, 'This file bundles three.js, which is licensed as follows.', '', threeLicence, ...(credits ? ['', readFileSync(resolve(root, credits), 'utf8').trim()] : [])].join('\n');
  return `/*\n${text.replaceAll('*/', '* /')}\n*/\n`;
}

function shell({ title, viewport, colorScheme }, code, header) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="${viewport}">
<meta name="color-scheme" content="${colorScheme}">
<title>${title}</title>
</head>
<body>
<script>
${header}${code}</script>
</body>
</html>
`;
}

// `build` is esbuild's, passed in because esbuild is installed in each game and not here. `turn` makes a phone play the game sideways.
export async function buildApp({ build, root, title, entry = 'src/main.ts', viewport = DEFAULT_VIEWPORT, colorScheme = 'dark', threeLicence = false, page = null, loader = {}, credits = null, turn = false }) {
  const args = process.argv.slice(2);
  const flag = (name) => (args.includes(name) ? resolve(args[args.indexOf(name) + 1]) : null);
  const out = flag('--out') ?? resolve(root, 'dist/app.html');
  const pin = flag('--pin');

  const result = await build({
    entryPoints: [resolve(root, entry)],
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2022',
    write: false,
    charset: 'ascii',
    legalComments: 'none',
    define: { 'process.env.NODE_ENV': '"production"', ...(turn ? SIDEWAYS_DEFINE : {}), ...whatsNewDefine(resolve(root, '../manifest.json')) },
    loader,
    logLevel: 'warning',
  });

  // A script element ends at the first closing tag or comment opener, so neither may appear in the code.
  const code = result.outputFiles[0].text.replaceAll('</script', String.raw`<\/script`).replaceAll('<!--', String.raw`<\!--`);
  const plain = page
    ? readFileSync(resolve(root, page), 'utf8').replace('/* code */', () => code)
    : shell({ title, viewport, colorScheme }, code, threeLicence ? licenceHeader(root, title, credits) : '');
  const html = turn ? await sideways(build, plain) : plain;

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
}
