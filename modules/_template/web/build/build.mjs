// Bundles src/ into one self-contained app.html; see web-shared/build/page.mjs for the flags.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { buildApp } from '../../../../web-shared/build/page.mjs';

await buildApp({
  build,
  root: fileURLToPath(new URL('..', import.meta.url)),
  entry: 'src/main.js',
  page: 'src/page.html',
});
