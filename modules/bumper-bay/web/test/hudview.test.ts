import test from 'node:test';
import assert from 'node:assert/strict';
import { Fx } from '../src/fx.ts';
import { drawHud } from '../src/hud.ts';
import type { HudScene } from '../src/hud.ts';
import { computeLayout } from '../src/layout.ts';
import { Renderer } from '../src/render.ts';
import { newBoat } from '../src/sim.ts';
import { DEFAULT_SETTINGS, PH_PLAYING, PH_ROUND_END, RR_LAST } from '../src/wire.ts';
import type { Member, StateMsg } from '../src/wire.ts';
import type { Frame } from '../src/view.ts';

const mem = (slot: number, name: string): Member => ({ id: `p${slot}`, slot, name, bot: false, wins: 0, ko: 0, falls: 0, late: false, team: -1, key: '' });

// A drawing surface that remembers the words put on it.
function recorder(): { g: CanvasRenderingContext2D; words: string[] } {
  const words: string[] = [];
  const g = new Proxy({}, {
    get: (_t, k) => {
      if (k === 'fillText' || k === 'strokeText') return (t: string) => { if (k === 'fillText') words.push(t); };
      if (k === 'measureText') return (t: string) => ({ width: t.length * 6 });
      return () => undefined;
    },
    set: () => true,
  }) as unknown as CanvasRenderingContext2D;
  return { g, words };
}

const state = (rw: number, bk: number[]): StateMsg => ({
  ep: 1, ph: PH_ROUND_END, rd: 2, rw, win: -1, ar: 0, md: 0, settings: { ...DEFAULT_SETTINGS }, members: [mem(0, 'Ada'), mem(1, 'Bea'), mem(2, 'Cy')],
  away: [], wait: '', rr: RR_LAST, bk, rdy: [],
});

test('on a portrait phone the round end shows "Called it" for the person who called it', () => {
  const st = state(2, [-1, 2, -1, -1, -1, -1, -1, -1]);
  const lay = computeLayout({ w: 390, h: 844, touch: true, half: [16.9, 16.9], reserve: { left: 0, right: 0, bottom: 0 }, hud: true, rows: 3 });
  const sc: HudScene = { members: st.members, me: 1, st, t: 0, hint: false, touch: true, phase: PH_ROUND_END, phaseT: 1, spectating: false };
  const { g, words } = recorder();
  drawHud(g, lay, sc, null, []);
  assert.ok(words.includes('Called it: Bea'), words.join(' | '));
  assert.ok(words.includes('Cy wins the round'));
});

test('the team line stays second in a teams countdown on a phone', () => {
  const st = state(-1, new Array(8).fill(-1));
  st.ph = 1;
  st.rd = 1;
  st.settings.mode = 1;
  st.members[0].team = 0;
  const lay = computeLayout({ w: 390, h: 844, touch: true, half: [16.9, 16.9], reserve: { left: 0, right: 0, bottom: 0 }, hud: true, rows: 3 });
  const sc: HudScene = { members: st.members, me: 0, st, t: 0, hint: true, touch: true, phase: 1, phaseT: 0.5, spectating: false };
  const { g, words } = recorder();
  drawHud(g, lay, sc, null, []);
  assert.ok(words.includes('You are Gold'), words.join(' | '));
});

test('a tap finds the boat under it, and nothing in empty water or on your own boat', () => {
  const r = new Renderer({ getContext: () => ({}) } as unknown as HTMLCanvasElement, new Fx({ sound() {} }, () => ''));
  const boats = [newBoat(0, 0, 0, 0), newBoat(1, 5, 0, 0), newBoat(2, 0, 9, 0)];
  const frame = { boats } as unknown as Frame;
  const [x, y] = r.worldToScreen(5, 0);
  assert.equal(r.boatAt(frame, 0, 0, x + 4, y - 3), 1);
  assert.equal(r.boatAt(frame, 1, 0, x, y), -1, 'not your own');
  assert.equal(r.boatAt(frame, 0, 0, x + 300, y + 300), -1);
  boats[1].alive = false;
  assert.equal(r.boatAt(frame, 0, 0, x, y), -1, 'not a boat that is out');
});

test('the playing phase constant is what the tap path checks', () => {
  assert.equal(PH_PLAYING, 2);
});
