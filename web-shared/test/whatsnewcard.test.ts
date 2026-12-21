import assert from 'node:assert/strict';
import test from 'node:test';
import { isWhatsNewOpen, watchPad, type PadEnv } from '../src/whatsnewcard.ts';

function pads(opts: { available?: boolean; down?: boolean } = {}) {
  const state = { down: opts.down ?? false, queued: [] as Array<() => void>, frames: 0 };
  const env: PadEnv = {
    available: () => opts.available ?? true,
    down: () => state.down,
    frame: (next) => { state.queued.push(next); },
  };
  // Runs the frame that is waiting, if any.
  const frame = (): void => {
    const next = state.queued.shift();
    if (next) { state.frames++; next(); }
  };
  return { state, env, frame };
}

test('a press held when the card opens does not dismiss it', () => {
  const p = pads({ down: true });
  let dismissed = 0;
  const w = watchPad(p.env, () => { dismissed++; w.closed(); });
  p.frame();
  assert.equal(dismissed, 0);
  p.state.down = false;
  p.frame();
  p.state.down = true;
  p.frame();
  assert.equal(dismissed, 1);
  p.state.down = false;
  p.frame();
});

test('a press after it opens dismisses, and the flag holds until release', () => {
  const p = pads();
  const base = isWhatsNewOpen();
  let dismissed = 0;
  const w = watchPad(p.env, () => { dismissed++; w.closed(); });
  assert.equal(isWhatsNewOpen(), true);
  p.frame();
  p.state.down = true;
  p.frame();
  assert.equal(dismissed, 1);
  assert.equal(isWhatsNewOpen(), true, 'still held while the button is down');
  p.frame();
  assert.equal(isWhatsNewOpen(), true);
  p.state.down = false;
  p.frame();
  assert.equal(isWhatsNewOpen(), base);
  assert.equal(p.state.queued.length, 0, 'the loop has ended');
});

test('a card closed by something else frees the flag after the loop sees no button', () => {
  const p = pads();
  const w = watchPad(p.env, () => undefined);
  w.closed();
  assert.equal(isWhatsNewOpen(), true);
  p.frame();
  assert.equal(isWhatsNewOpen(), false);
  assert.equal(p.state.queued.length, 0);
});

test('a page with no controller API runs no loop and frees the flag at close', () => {
  const p = pads({ available: false });
  const w = watchPad(p.env, () => undefined);
  assert.equal(isWhatsNewOpen(), true);
  assert.equal(p.state.queued.length, 0);
  w.closed();
  assert.equal(isWhatsNewOpen(), false);
});

test('a pad that vanishes mid-press ends the loop', () => {
  const p = pads();
  const w = watchPad(p.env, () => { w.closed(); });
  p.frame();
  p.state.down = true;
  p.frame();
  p.state.down = false;
  p.frame();
  assert.equal(isWhatsNewOpen(), false);
  assert.equal(p.state.queued.length, 0);
});

test('two cards stack and unwind', () => {
  const a = pads();
  const b = pads({ available: false });
  const wa = watchPad(a.env, () => undefined);
  const wb = watchPad(b.env, () => undefined);
  wb.closed();
  assert.equal(isWhatsNewOpen(), true, 'the first is still open');
  wa.closed();
  a.frame();
  assert.equal(isWhatsNewOpen(), false);
});
