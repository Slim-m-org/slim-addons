import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SPRINT_AT, STICK_RADIUS, TAP_HOLD_MS, TouchState } from '../src/touch/state.ts';
import { TouchMode } from '../src/touch/mode.ts';
import { bindReleases } from '../src/touch/release.ts';

const button = (b: 'fire' | 'jump' | 'reload' | 'aim') => ({ zone: 'button', button: b }) as const;

test('three fingers do three jobs at once', () => {
  const t = new TouchState();
  assert.ok(t.press(1, { zone: 'stick' }, 100, 300));
  assert.ok(t.press(2, { zone: 'look' }, 600, 200));
  assert.ok(t.press(3, button('fire'), 700, 300));
  t.drag(1, 100, 300 - STICK_RADIUS);
  t.drag(2, 640, 190);
  const f = t.frame();
  assert.ok(f.fwd > 0.95, 'the stick pushes forward');
  assert.ok(f.fire, 'the button is held');
  assert.ok(f.lookX === 40 && f.lookY === -10, 'the other thumb turned the view');
});

test('lifting one finger leaves the others alone', () => {
  const t = new TouchState();
  t.press(1, { zone: 'stick' }, 100, 300);
  t.press(3, button('fire'), 700, 300);
  t.drag(1, 100 + 40, 300);
  assert.ok(t.frame(10).fire, 'fire is held');
  t.release(3);
  const f = t.frame(500);
  assert.ok(!f.fire, 'fire let go');
  assert.ok(f.side > 0.3, 'the stick still holds');
});

test('a second finger on the stick area is ignored', () => {
  const t = new TouchState();
  assert.ok(t.press(1, { zone: 'stick' }, 100, 300));
  assert.ok(!t.press(2, { zone: 'stick' }, 150, 320));
  t.release(2);
  t.drag(1, 100, 300 - 40);
  assert.ok(t.frame().fwd > 0.3, 'the first finger is untouched by the stray one lifting');
});

test('the same pointer id is not taken twice', () => {
  const t = new TouchState();
  assert.ok(t.press(1, { zone: 'look' }, 0, 0));
  assert.ok(!t.press(1, button('fire'), 0, 0));
});

test('dragging from the fire button still turns the view', () => {
  const t = new TouchState();
  t.press(4, button('fire'), 700, 300);
  t.drag(4, 720, 310);
  const f = t.frame();
  assert.ok(f.fire && f.lookX === 20 && f.lookY === 10);
});

test('dragging a plain button does not turn the view', () => {
  const t = new TouchState();
  t.press(4, button('jump'), 700, 300);
  t.drag(4, 760, 380);
  assert.ok(t.frame().lookX === 0);
});

test('look movement is handed over once', () => {
  const t = new TouchState();
  t.press(2, { zone: 'look' }, 0, 0);
  t.drag(2, 10, 5);
  assert.ok(t.frame().lookX === 10);
  assert.ok(t.frame().lookX === 0, 'a second read finds nothing new');
});

test('a push inside the dead zone does not move, a full push sprints', () => {
  const t = new TouchState();
  t.press(1, { zone: 'stick' }, 100, 300);
  t.drag(1, 100, 300 - 3);
  assert.ok(t.frame().fwd === 0);
  t.drag(1, 100, 300 - STICK_RADIUS * SPRINT_AT - 1);
  const far = t.frame();
  assert.ok(far.sprint && far.fwd > 0.9);
  t.drag(1, 100, 300 - STICK_RADIUS * 0.6);
  assert.ok(!t.frame().sprint, 'a gentle push walks');
});

test('pulling the stick back never sprints', () => {
  const t = new TouchState();
  t.press(1, { zone: 'stick' }, 100, 300);
  t.drag(1, 100, 300 + STICK_RADIUS * 2);
  const f = t.frame();
  assert.ok(f.fwd < 0 && !f.sprint);
});

test('a tap shorter than a frame still counts once', () => {
  const t = new TouchState();
  t.press(5, button('reload'), 0, 0);
  t.release(5);
  assert.ok(t.frame().reload, 'seen');
  assert.ok(!t.frame().reload, 'and only once');
});

test('releaseAll lets go of everything', () => {
  const t = new TouchState();
  t.press(1, { zone: 'stick' }, 100, 300);
  t.press(2, { zone: 'look' }, 600, 200);
  t.press(3, button('fire'), 700, 300);
  t.press(4, button('aim'), 700, 200);
  t.drag(1, 100, 200);
  t.drag(2, 650, 200);
  t.releaseAll();
  const f = t.frame();
  assert.ok(f.fwd === 0 && f.side === 0 && !f.fire && !f.aim && f.lookX === 0, 'nothing left held');
  assert.ok(t.count === 0 && t.stickView() === null);
  assert.ok(t.press(9, { zone: 'stick' }, 0, 0), 'a new stick can start');
});

test('a tapped reward card and streak chip are read once', () => {
  const t = new TouchState();
  t.press(1, { zone: 'pick', n: 2 }, 0, 0);
  t.press(2, { zone: 'streak', n: 1 }, 0, 0);
  const f = t.frame();
  assert.ok(f.pick === 2 && f.streak === 1);
  const g = t.frame();
  assert.ok(g.pick === 0 && g.streak === -1);
});

test('the floating stick follows where the thumb landed and stops at its radius', () => {
  const t = new TouchState();
  t.press(1, { zone: 'stick' }, 80, 240);
  t.drag(1, 80 + STICK_RADIUS * 3, 240);
  const v = t.stickView();
  assert.ok(v !== null && v.x === 80 && v.y === 240);
  assert.ok(v !== null && Math.abs(v.dx - STICK_RADIUS) < 1e-6);
});

test('a laptop with a touch screen starts on the mouse and keys', () => {
  const m = new TouchMode(false);
  assert.ok(!m.on);
  m.pointer('touch');
  assert.ok(m.on, 'a real touch shows the pad');
  m.pointer('mouse');
  assert.ok(!m.on, 'the mouse hides it again');
  m.pointer('touch');
  m.key();
  assert.ok(!m.on, 'so does a key');
});

test('a phone starts with the pad and a pen does not change it', () => {
  const m = new TouchMode(true);
  assert.ok(m.on);
  m.pointer('pen');
  assert.ok(m.on);
});

test('the mode tells its owner only when it changes', () => {
  const seen: boolean[] = [];
  const m = new TouchMode(false, (on) => seen.push(on));
  m.pointer('mouse');
  m.pointer('touch');
  m.pointer('touch');
  m.key();
  assert.ok(seen.length === 2 && seen[0] === true && seen[1] === false);
});

test('a pointer query that turns coarse shows the pad and fine hides it', () => {
  const m = new TouchMode(false);
  m.coarse(true);
  assert.ok(m.on);
  m.coarse(false);
  assert.ok(!m.on);
});

function held(): TouchState {
  const t = new TouchState();
  t.press(1, { zone: 'stick' }, 100, 300);
  t.drag(1, 100, 250);
  t.press(3, button('fire'), 700, 300);
  return t;
}

test('death lets go of everything, and so does leaving the match', () => {
  const dead = held();
  dead.gate(true, false);
  assert.ok(dead.count === 0 && !dead.frame().fire && dead.frame().fwd === 0, 'dead');
  const out = held();
  out.gate(false, true);
  assert.ok(out.count === 0, 'menu open');
  const fine = held();
  fine.gate(true, true);
  assert.ok(fine.count === 2, 'a live player keeps their fingers');
});

test('a cancel, a blur and a hidden page each let go', () => {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const calls: number[] = [];
  const count = (): number => calls.length;
  bindReleases(win, doc, () => calls.push(1));
  win.dispatchEvent(new Event('pointercancel'));
  assert.ok(count() === 1, 'pointercancel');
  win.dispatchEvent(new Event('blur'));
  assert.ok(count() === 2, 'blur');
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.ok(count() === 2, 'a page that is still visible keeps its fingers');
  doc.hidden = true;
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.ok(count() === 3, 'hidden');
});

test('a tap on use is still reported a moment later, for a host that samples less often', () => {
  const t = new TouchState();
  t.press(1, { zone: 'button', button: 'use' }, 0, 0, 1000);
  t.release(1);
  assert.ok(t.frame(1016).use, 'the frame right after');
  assert.ok(t.frame(1032).use, 'and the next one');
  assert.ok(t.frame(1000 + TAP_HOLD_MS - 1).use, 'the last one inside the hold');
  assert.ok(!t.frame(1000 + TAP_HOLD_MS + 20).use, 'then it ends');
});

test('a page that draws slowly still sees a tap once', () => {
  const t = new TouchState();
  t.press(1, { zone: 'button', button: 'use' }, 0, 0, 1000);
  t.release(1);
  assert.ok(t.frame(2500).use, 'seen by the first slow frame');
  assert.ok(!t.frame(3500).use, 'and gone after it');
});

test('a swap tap is one frame only, or it would swap again and again', () => {
  const t = new TouchState();
  t.press(1, { zone: 'button', button: 'swap' }, 0, 0, 1000);
  t.release(1);
  assert.ok(t.frame(1016).swap);
  assert.ok(!t.frame(1032).swap);
});

test('a thumb resting on swap or reload asks once, not on every frame', () => {
  const t = new TouchState();
  for (const b of ['swap', 'reload'] as const) {
    t.press(1, { zone: 'button', button: b }, 0, 0, 1000);
    let asked = 0;
    for (let now = 1000; now < 1200; now += 16) if (t.frame(now)[b]) asked++;
    t.release(1);
    if (t.frame(1216)[b]) asked++;
    assert.ok(asked === 1, `${b} asked ${asked} times`);
  }
});
