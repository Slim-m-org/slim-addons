// A minimal Chrome DevTools Protocol client for headless runs, with no dependency beyond Node's own WebSocket.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launchChrome({ port = 9333, size = '1280,720', extra = [] } = {}) {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'nestling-chrome-'));
  const proc = spawn('google-chrome', [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, `--window-size=${size}`,
    '--no-sandbox', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required',
    ...extra, 'about:blank',
  ], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) break;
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

let browser = null;
async function browserCall(port, method, params) {
  if (!browser) {
    const v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    const ws = new WebSocket(v.webSocketDebuggerUrl);
    await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; });
    browser = { ws, id: 0, pending: new Map() };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && browser.pending.has(m.id)) { browser.pending.get(m.id)(m); browser.pending.delete(m.id); }
    };
  }
  return new Promise((ok) => {
    const n = ++browser.id;
    browser.pending.set(n, ok);
    browser.ws.send(JSON.stringify({ id: n, method, params }));
  });
}

// Every page gets a window of its own, so that none of them is hidden and throttled.
export async function openPage(port, url, { width = 1280, height = 720 } = {}) {
  const made = await browserCall(port, 'Target.createTarget', { url: 'about:blank', newWindow: true, width, height });
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = list.find((t) => t.id === made.result.targetId);
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; });
  let id = 0;
  const pending = new Map();
  const logs = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const { ok, bad } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) bad(new Error(JSON.stringify(m.error)));
      else ok(m.result);
    } else if (m.method === 'Runtime.consoleAPICalled') {
      logs.push({ type: m.params.type, text: m.params.args.map((a) => a.value ?? a.description ?? '').join(' ') });
    } else if (m.method === 'Runtime.exceptionThrown') {
      logs.push({ type: 'exception', text: m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text });
    } else if (m.method === 'Log.entryAdded') {
      logs.push({ type: `log-${m.params.entry.level}`, text: `${m.params.entry.text} ${m.params.entry.url ?? ''}` });
    }
  };
  const send = (method, params = {}) => new Promise((ok, bad) => {
    const n = ++id;
    pending.set(n, { ok, bad });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Page.navigate', { url });
  const api = {
    send, logs, target,
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    async shot(file) {
      const r = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(file, Buffer.from(r.data, 'base64'));
    },
    async key(code, type = 'keyDown') {
      const keys = { KeyW: ['w', 87], KeyA: ['a', 65], KeyS: ['s', 83], KeyD: ['d', 68], Space: [' ', 32], Tab: ['Tab', 9], F3: ['F3', 114], F4: ['F4', 115], ShiftLeft: ['Shift', 16], Digit1: ['1', 49], Digit2: ['2', 50], Digit3: ['3', 51], Digit4: ['4', 52], Digit5: ['5', 53], Escape: ['Escape', 27], KeyR: ['r', 82] };
      const [key, vk] = keys[code];
      await send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: vk, text: type === 'keyDown' && key.length === 1 ? key : undefined });
    },
    async move(x, y) {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    },
    async click(x, y) {
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    },
    async tap(x, y) {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    },
    async center(sel, i = 0) {
      return api.eval(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(sel)})].filter((e) => e.offsetParent)[${i}]; if (!el) return null; el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const b = el.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
    },
    async centerSoon(sel, i = 0) {
      for (let n = 0; n < 40; n++) {
        const c = await api.center(sel, i);
        if (c) return c;
        await sleep(100);
      }
      return null;
    },
    async tapSel(sel, i = 0) {
      const c = await api.centerSoon(sel, i);
      if (!c) throw new Error(`nothing to tap for ${sel}`);
      await api.tap(c[0], c[1]);
    },
    async clickSel(sel, i = 0) {
      const c = await api.centerSoon(sel, i);
      if (!c) throw new Error(`nothing to click for ${sel}`);
      await api.click(c[0], c[1]);
    },
    async drag(points) {
      const [first, ...rest] = points;
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: first[0], y: first[1], button: 'left', clickCount: 1 });
      for (const [x, y] of rest) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 });
      const last = rest.length ? rest[rest.length - 1] : first;
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: last[0], y: last[1], button: 'left', clickCount: 1 });
    },
    async type(text) {
      for (const ch of text) await send('Input.dispatchKeyEvent', { type: 'char', text: ch });
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    },
    async close() {
      try { await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`); } catch { /* gone */ }
      ws.close();
    },
  };
  return api;
}

export { sleep };
