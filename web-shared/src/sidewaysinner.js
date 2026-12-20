// Runs first inside the turned frame: says the frame is up, takes the notch sizes, and notices a browser that mixes up where a finger is.
import './safepads.js';
import { touchFits } from './turned.js';

const WRONG_TOUCHES = 2;
const up = globalThis.parent;
globalThis.__slimTurned = true;
up.postMessage('slimm:turned', '*');

addEventListener('message', (e) => {
  if (e.source !== up || e.data?.type !== 'slimm:safe') return;
  for (const [side, px] of Object.entries(e.data.insets)) document.documentElement.style.setProperty(`--slim-safe-${side}`, `${Number(px)}px`);
});

let wrong = 0;
let settled = false;
addEventListener('pointerdown', (e) => {
  if (settled || e.pointerType !== 'touch') return;
  wrong = touchFits(e.target, document.elementFromPoint(e.clientX, e.clientY)) ? 0 : wrong + 1;
  if (wrong < WRONG_TOUCHES) return;
  settled = true;
  up.postMessage('slimm:upright', '*');
}, true);

// A browser fills the screen only on a lifted finger, and one ask is enough: whoever leaves it meant to.
addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') up.postMessage('slimm:touched', '*'); }, { capture: true, once: true });
