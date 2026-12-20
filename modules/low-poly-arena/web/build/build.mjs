// Bundles the game into one self-contained app.html; see web-shared/build/page.mjs for the flags.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { buildApp } from '../../../../web-shared/build/page.mjs';

await buildApp({
  build,
  root: fileURLToPath(new URL('..', import.meta.url)),
  title: 'Low Poly Arena',
  turn: true,
  viewport: 'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover',
  colorScheme: 'dark light',
  threeLicence: true,
  // Models and sounds travel inside the page, which may reach nothing outside itself; CREDITS.md names where each came from.
  loader: { '.glb': 'binary', '.mp3': 'binary', '.webp': 'binary' },
  credits: 'assets/CREDITS.md',
});
