// The outer page of a game that plays sideways. On a phone it runs the game in a frame turned a quarter, whatever way the phone is locked; anywhere else it just runs the game.
import './safepads.js';
import { isPhone, placeFrame, turnInsets } from './turned.js';

const TURNED = 'slimm:turned';
const UPRIGHT = 'slimm:upright';
const TOUCHED = 'slimm:touched';
const SAFE = 'slimm:safe';
const LEAVE = 'slimm:leave';
const STARTS_WITHIN_MS = 4000;
const SIDES = ['top', 'right', 'bottom', 'left'];

const doc = document;
const holder = doc.getElementById('slim-page');
const hash = readHash();
globalThis.__slimHash = hash;

function readHash() {
  try { return location.hash; } catch { return ''; }
}

function runHere() {
  const script = doc.createElement('script');
  script.textContent = holder.textContent;
  holder.replaceWith(script);
}

function pageForFrame() {
  // A script element ends at the first closing tag, so the address may not hold one.
  const start = `globalThis.__slimHash=${JSON.stringify(hash).replaceAll('<', String.raw`\u003c`)};`;
  const first = `<head><script>${start}${globalThis.__slimInner}</script>`;
  const loader = doc.currentScript;
  loader.remove();
  return `<!doctype html>${doc.documentElement.outerHTML}`.replace('<head>', () => first).replace(' type="text/plain" id="slim-page"', '');
}

function readInsets(probe) {
  const style = getComputedStyle(probe);
  return Object.fromEntries(SIDES.map((s) => [s, Number.parseFloat(style.getPropertyValue(`padding-${s}`)) || 0]));
}

function runTurned() {
  const root = doc.documentElement;
  const frame = doc.createElement('iframe');
  frame.title = doc.title;
  frame.allow = 'fullscreen *; autoplay *; gamepad *; screen-wake-lock *';
  frame.srcdoc = pageForFrame();
  frame.style.cssText = 'position:fixed;left:0;top:0;border:0;transform-origin:0 0;background:#0f1113';
  const probe = doc.createElement('div');
  probe.style.cssText = `position:fixed;visibility:hidden;pointer-events:none;${SIDES.map((s) => `padding-${s}:env(safe-area-inset-${s},0px)`).join(';')}`;
  const ask = doc.createElement('div');
  ask.textContent = 'Turn your phone sideways to play';
  ask.style.cssText = 'position:fixed;inset:0;z-index:2147483647;touch-action:none;display:none;align-items:center;justify-content:center;padding:24px;text-align:center;background:#0f1113;color:#ecedef;font:600 20px/1.3 system-ui,sans-serif';
  doc.body.hidden = true;
  root.style.cssText = 'overflow:hidden;background:#0f1113;touch-action:none;overscroll-behavior:none';
  root.append(probe, frame, ask);

  let up = false;
  let still = false;
  const askToTurn = (on) => { ask.style.display = on && innerHeight > innerWidth ? 'flex' : 'none'; };
  const place = () => {
    const at = placeFrame(innerWidth, innerHeight, still);
    frame.style.width = `${at.width}px`;
    frame.style.height = `${at.height}px`;
    frame.style.transform = at.transform;
    askToTurn(still);
    frame.contentWindow?.postMessage({ type: SAFE, insets: turnInsets(readInsets(probe), at.turned) }, '*');
  };

  const giveUp = () => {
    if (up) return;
    removeEventListener('message', hear);
    removeEventListener('resize', place);
    for (const e of [probe, frame]) e.remove();
    root.removeAttribute('style');
    doc.body.hidden = false;
    // Without the turned frame the game is still not for an upright phone.
    addEventListener('resize', () => askToTurn(true));
    askToTurn(true);
    runHere();
  };

  const fill = () => {
    // Inside the app the app decides how much of the screen the game has.
    if (window.parent !== window || doc.fullscreenElement) return;
    root.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => undefined);
  };

  const fromGame = (data) => {
    if (data === TURNED) { up = true; place(); frame.focus(); }
    else if (data === UPRIGHT) { still = true; place(); }
    else if (data === TOUCHED) fill();
    else if (window.parent !== window) window.parent.postMessage(data, '*');
    else if (data === LEAVE) close();
  };

  function hear(e) {
    if (e.source === frame.contentWindow) fromGame(e.data);
    // Only the app is above us, and it always has a real origin, which another sandboxed page never has.
    else if (window.parent !== window && e.source === window.parent && e.origin && e.origin !== 'null') frame.contentWindow?.postMessage(e.data, '*');
  }

  addEventListener('message', hear);
  addEventListener('resize', place);
  place();
  setTimeout(giveUp, STARTS_WITHIN_MS);
  // The ticket in the address works once, so it is taken out as the game itself would.
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* the page may not rewrite its address */ }
}

if (isPhone(globalThis) && !/[#&]flat=1/.test(hash)) runTurned();
else runHere();
