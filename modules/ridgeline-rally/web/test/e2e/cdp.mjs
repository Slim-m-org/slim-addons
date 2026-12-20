// A minimal Chrome DevTools Protocol client for headless runs, with no dependency beyond Node's own WebSocket.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launchChrome({ port = 9333, size = '1280,720', extra = [] } = {}) {
  const taken = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.ok, () => false);
  if (taken) throw new Error(`port ${port} already has a browser on it: stop that one, or set PORT to a free port`);
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'rally-chrome-'));
  const proc = spawn('google-chrome', [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, `--window-size=${size}`,
    '--no-sandbox', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required',
    ...extra, 'about:blank',
  ], { stdio: 'ignore' });
  const close = async () => {
    proc.kill('SIGTERM');
    await sleep(300);
    proc.kill('SIGKILL');
    rmSync(dir, { recursive: true, force: true });
  };
  const bye = () => { try { proc.kill('SIGKILL'); rmSync(dir, { recursive: true, force: true }); } catch { /* already gone */ } };
  process.once('exit', bye);
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => { bye(); process.exit(130); });
  let up = false;
  for (let i = 0; i < 120 && !up; i++) {
    up = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.ok, () => false);
    if (!up) await sleep(250);
  }
  if (!up) { await close(); throw new Error(`the browser did not come up on port ${port}`); }
  return { port, pid: proc.pid, close };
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
export async function openPage(port, url, { width = 1280, height = 720, touch = false } = {}) {
  const made = await browserCall(port, 'Target.createTarget', { url: 'about:blank', newWindow: true, width, height });
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = list.find((t) => t.id === made.result.targetId);
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; });
  let id = 0;
  const pending = new Map();
  const logs = [];
  const contexts = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.method === 'Runtime.executionContextCreated') contexts.push(m.params.context);
    if (m.method === 'Runtime.executionContextDestroyed') contexts.splice(0, contexts.length, ...contexts.filter((c) => c.id !== m.params.executionContextId));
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
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: touch ? 2 : 1, mobile: touch });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  // On a phone the game would move into a turned frame; flat=1 keeps it in this page, where a test can reach it.
  await send('Page.navigate', { url: url.includes('#t=') ? `${url}&flat=1` : url });
  const api = {
    send, logs, target,
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    // Runs in the frame whose url contains `part`; a sandboxed frame is its own world.
    async evalIn(part, expr) {
      for (let attempt = 0; ; attempt++) {
        const c = [...contexts].reverse().find((x) => x.origin === 'null' || x.origin === '://' || (x.origin ?? '').includes(part));
        if (!c) throw new Error(`no frame ${part}; have ${contexts.map((x) => x.origin).join(',')}`);
        try {
          const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, contextId: c.id });
          if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
          return r.result.value;
        } catch (e) {
          if (attempt > 40 || !String(e.message).includes('Cannot find context')) throw e;
          await new Promise((ok) => setTimeout(ok, 250));
        }
      }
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
    async click(x, y) {
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    },
    // A finger: real touch events through the browser, the way a phone sends them.
    async touchDown(x, y, id = 1) {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id }] });
    },
    async touchUp(id = 1) {
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    },
    async tap(x, y) {
      await this.touchDown(x, y);
      await sleep(60);
      await this.touchUp();
    },
    async close() {
      try { await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`); } catch { /* gone */ }
      ws.close();
    },
  };
  return api;
}

export { sleep };
