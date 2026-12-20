// SPDX-License-Identifier: GPL-2.0-or-later
// A small Chrome DevTools Protocol client for the headless runs, with nothing but Node's own WebSocket.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launchChrome({ port = 9444, extra = [] } = {}) {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'freedoom-chrome-'));
  const proc = spawn('google-chrome', [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-sandbox',
    '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
    '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    ...extra, 'about:blank',
  ], { stdio: 'ignore' });
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/json/version`)).ok) break;
    } catch { /* not up yet */ }
    await sleep(250);
  }
  return {
    port,
    pid: proc.pid,
    async close() {
      proc.kill('SIGTERM');
      await sleep(300);
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; });
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const { ok, bad } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) bad(new Error(JSON.stringify(m.error)));
      else ok(m.result);
    } else events.push(m);
  };
  const send = (method, params = {}) => new Promise((ok, bad) => {
    const n = ++id;
    pending.set(n, { ok, bad });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  return { ws, send, events };
}

const KEYS = {
  KeyW: ['w', 87], KeyA: ['a', 65], KeyS: ['s', 83], KeyD: ['d', 68], KeyE: ['e', 69], KeyY: ['y', 89], Space: [' ', 32], Tab: ['Tab', 9], Escape: ['Escape', 27], Enter: ['Enter', 13],
  ShiftLeft: ['Shift', 16], ControlLeft: ['Control', 17], Digit1: ['1', 49], Digit2: ['2', 50], Digit3: ['3', 51], ArrowLeft: ['ArrowLeft', 37], ArrowRight: ['ArrowRight', 39], ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40],
};

/** One page in a window of its own, so that none of them is hidden and throttled. */
export async function openPage(port, url, { width = 1280, height = 720, mobile = false, dpr = 1 } = {}) {
  const browser = await connect((await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl);
  const made = await browser.send('Target.createTarget', { url: 'about:blank', newWindow: true, width, height });
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = list.find((t) => t.id === made.targetId);
  const { send, events, ws } = await connect(target.webSocketDebuggerUrl);
  const logs = [];
  const drain = () => {
    for (const m of events.splice(0)) {
      if (m.method === 'Runtime.consoleAPICalled') logs.push({ type: m.params.type, text: m.params.args.map((a) => a.value ?? a.description ?? '').join(' ') });
      else if (m.method === 'Runtime.exceptionThrown') logs.push({ type: 'exception', text: m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text });
      else if (m.method === 'Log.entryAdded') logs.push({ type: `log-${m.params.entry.level}`, text: `${m.params.entry.text} ${m.params.entry.url ?? ''}` });
    }
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile });
  if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  // On a phone the game would move into a turned frame; flat=1 keeps it in this page, where a test can reach it.
  await send('Page.navigate', { url: url.includes('#t=') ? `${url}&flat=1` : url });
  const api = {
    send, target,
    get logs() { drain(); return logs; },
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    async shot(file, clip) {
      const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
      writeFileSync(file, Buffer.from(r.data, 'base64'));
    },
    async key(code, type = 'keyDown') {
      const [key, vk] = KEYS[code];
      await send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: vk, text: type === 'keyDown' && key.length === 1 ? key : undefined });
    },
    async tap(code, ms = 80) { await api.key(code); await sleep(ms); await api.key(code, 'keyUp'); },
    async hold(code, ms) { await api.key(code); await sleep(ms); await api.key(code, 'keyUp'); },
    async mouse(type, x, y, extra = {}) {
      await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra });
    },
    async click(x, y) { await api.mouse('mousePressed', x, y); await api.mouse('mouseReleased', x, y); },
    async touch(type, points) {
      await send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, i) => ({ x: p[0], y: p[1], id: p[2] ?? i })) });
    },
    async close() {
      try { await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`); } catch { /* gone */ }
      ws.close();
      browser.ws.close();
    },
  };
  return api;
}
