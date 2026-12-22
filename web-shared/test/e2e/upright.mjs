// A phone held upright never shows a sideways game upright: turned when the frame starts, a request to turn the phone when it does not.
// Run: ESBUILD=<a game's node_modules/esbuild> node test/e2e/upright.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { sideways } from '../../build/sideways.mjs';

const { build } = createRequire(import.meta.url)(resolve(process.env.ESBUILD ?? 'node_modules/esbuild'));
const dir = mkdtempSync(join(tmpdir(), 'slim-upright-'));
const page = join(dir, 'page.html');
writeFileSync(page, await sideways(build, '<!doctype html><html><head><title>Toy</title><meta name="viewport" content="width=device-width"></head><body><p id="game">game</p><script>globalThis.ran = true;</script></body></html>'));

const chrome = spawn(process.env.CHROME ?? 'google-chrome', ['--headless=new', '--remote-debugging-port=0', '--no-first-run', `--user-data-dir=${dir}/profile`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const browser = await new Promise((done) => {
  let said = '';
  chrome.stderr.on('data', (d) => { said += d; const m = /ws:\/\/\S+/.exec(said); if (m) done(m[0]); });
});
const base = browser.replace('ws:', 'http:').replace(/\/devtools.*/, '');
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function open(breakFrame) {
  const { webSocketDebuggerUrl } = await (await fetch(`${base}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d.result); waiting.delete(d.id); };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, screenWidth: width, screenHeight: height, deviceScaleFactor: 1, mobile: true });
  await send('Page.enable');
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await size(390, 844);
  if (breakFrame) await send('Page.addScriptToEvaluateOnNewDocument', { source: "Object.defineProperty(HTMLIFrameElement.prototype, 'srcdoc', { set() {} });" });
  await send('Page.navigate', { url: `file://${page}` });
  const state = async () => (await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
    const ask = [...document.documentElement.children].find((e) => e.textContent === 'Turn your phone sideways to play');
    const top = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    return { ran: !!globalThis.ran, asks: !!ask && getComputedStyle(ask).display !== 'none' && top === ask, frame: document.querySelector('iframe')?.style.transform ?? null };
  })()` })).result.value;
  return { size, state };
}

try {
  const works = await open(false);
  await wait(1500);
  let s = await works.state();
  check(/rotate\(90deg\)/.test(s.frame) && !s.asks, 'held upright the game is turned');
  await wait(3500);
  s = await works.state();
  check(/rotate\(90deg\)/.test(s.frame) && !s.ran, 'and stays turned past the start limit');

  const broken = await open(true);
  await wait(5000);
  s = await broken.state();
  check(s.ran && s.asks, 'when the frame never starts, an upright phone is asked to turn');
  await broken.size(844, 390);
  await wait(300);
  s = await broken.state();
  check(s.ran && !s.asks, 'and once turned the game is there');
  await broken.size(390, 844);
  await wait(300);
  check((await broken.state()).asks, 'and turning back asks again');
} finally {
  chrome.kill();
  await wait(300);
  rmSync(dir, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
