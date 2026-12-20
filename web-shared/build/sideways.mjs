// Turns a finished game page into one that plays sideways on a phone: see src/sideways.js.
import { fileURLToPath } from 'node:url';

const src = (name) => fileURLToPath(new URL(`../src/${name}`, import.meta.url));

// The game must read its launch address through this, as a frame has no address of its own.
export const SIDEWAYS_DEFINE = { 'location.hash': '__slimHash' };

async function bundle(build, name, define = {}) {
  const r = await build({ entryPoints: [src(name)], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, charset: 'ascii', legalComments: 'none', define, logLevel: 'warning' });
  const code = r.outputFiles[0].text.trim();
  if (/<\/script|<!--/.test(code)) throw new Error(`${name} would end its own script element`);
  return code;
}

/** `build` is esbuild's. The page's last script is the game, and nothing may follow it but the closing tags. */
export async function sideways(build, html) {
  const at = html.lastIndexOf('<script>');
  const end = html.lastIndexOf('</script>');
  if (at < 0 || end < at) throw new Error('the page has no script to turn');
  const inner = await bundle(build, 'sidewaysinner.js');
  const outer = await bundle(build, 'sideways.js', { 'globalThis.__slimInner': '__slimInner' });
  const game = html.slice(at + '<script>'.length, end);
  const page = `${html.slice(0, at)}<script type="text/plain" id="slim-page">${game}</script>\n<script>const __slimInner=${JSON.stringify(inner)};\n${outer}</script>${html.slice(end + '</script>'.length)}`;
  return page.replace(/env\(safe-area-inset-(top|right|bottom|left)(\s*,[^()]*)?\)/g, (all, side) => `var(--slim-safe-${side},${all})`);
}
