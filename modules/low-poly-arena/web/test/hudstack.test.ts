import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONTROLS } from '../src/ui/controls.ts';
import { flashGradient, whoOrder } from '../src/ui/hudparts.ts';
import { CSS } from '../src/survival/hudcss.ts';
import { declutter, downText, recapLine } from '../src/survival/hudlayout.ts';
import { HALL_SPAWNS, SPAWN_FOCUS, spawnYaw } from '../src/survival/layout.ts';
import { worldOf } from '../src/maps.ts';
import { fleckScale } from '../src/render/fleck.ts';

const rule = (sel: string): string => CSS.match(new RegExp(`\\.sv ${sel.replace('.', '\\.')}\\{[^}]*\\}`))?.[0] ?? '';

test('the top messages share one column, so none of them is placed on top of another', () => {
  assert.ok(rule('.col').includes('flex-direction:column'));
  for (const part of ['.wave', '.goal', '.count', '.buffs', '.boss', '.dnote', '.banner']) {
    assert.ok(rule(part) !== '' && !rule(part).includes('position:absolute'), `${part} sits in the column`);
  }
});

test('the down row in the team list is not the position-absolute you-are-down message', () => {
  assert.ok(!CSS.includes('.sv .down{'), 'no rule shares the name');
  assert.ok(CSS.includes('.sv .team div.dn{') && CSS.includes('.sv .dnote{'));
});

test('the survival screen is hidden while the menu is open, and the reward cards are a bottom strip', () => {
  assert.ok(CSS.includes('body:has(#overlay:not(.hidden)) .sv{display:none}'));
  assert.ok(/\.sv \.cards\{[^}]*bottom:12px/.test(CSS));
});

test('a label under a panel is left out', () => {
  const shown = declutter([{ x: 100, y: 60 }, { x: 600, y: 600 }], [{ x0: 40, x1: 200, y0: 20, y1: 90 }]);
  assert.ok(shown[0] === false && shown[1] === true);
});

test('the wave recap counts from the start of the wave and says nothing without one', () => {
  assert.ok(recapLine({ kills: 3, repairs: 1, revives: 0 }, { kills: 10, repairs: 4, revives: 1 }) === '7 kills, 3 repairs, 1 revives');
  assert.ok(recapLine(undefined, { kills: 10, repairs: 4, revives: 1 }) === '');
});

test('the controls card leaves out the developer keys', () => {
  assert.ok(!CONTROLS.some(([k]) => /F3|F4/.test(k)));
});

test('the player looking is listed first and the others keep their order', () => {
  const rows = whoOrder([{ n: 'a' }, { n: 'b', me: true }, { n: 'c' }]);
  assert.ok(rows.map((r) => r.n).join('') === 'bac');
});

test('the damage glow sits on the side the blow came from', () => {
  const at = (b: number): [number, number] => {
    const m = flashGradient(b).match(/at ([\d.-]+)% ([\d.-]+)%/)!;
    return [Number(m[1]), Number(m[2])];
  };
  assert.ok(at(0)[1] < 50 && Math.abs(at(0)[0] - 50) < 1, 'ahead is the top');
  assert.ok(at(Math.PI / 2)[0] < 50, 'a positive bearing is the left');
  assert.ok(at(-Math.PI / 2)[0] > 50, 'a negative one is the right');
  assert.ok(at(Math.PI)[1] > 50, 'behind is the bottom');
});

test('every spawn looks at the shop wall, stands clear of solids and can see across the hall', () => {
  const w = worldOf(3);
  for (const [x, z] of HALL_SPAWNS) {
    const yaw = spawnYaw(x, z);
    const dx = -Math.sin(yaw);
    const dz = -Math.cos(yaw);
    const to = Math.hypot(SPAWN_FOCUS[0] - x, SPAWN_FOCUS[1] - z);
    assert.ok(Math.abs(dx * to + x - SPAWN_FOCUS[0]) < 0.01 && Math.abs(dz * to + z - SPAWN_FOCUS[1]) < 0.01, `${x},${z} faces the focus`);
    const near = w.query(x - 1, z - 1, x + 1, z + 1).filter((b) => !b.hidden && b.y1 > 0.4 && b.y0 < 1.8);
    for (const b of near) assert.ok(Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)) > 0.5, `${x},${z} is not against a wall`);
    let seen = 0;
    for (let t = 0.3; t < 9; t += 0.1) {
      const px = x + dx * t;
      const pz = z + dz * t;
      if (w.query(px - 0.05, pz - 0.05, px + 0.05, pz + 0.05).some((b) => !b.hidden && b.y0 < 1.6 && b.y1 > 1.6 && px >= b.x0 && px <= b.x1 && pz >= b.z0 && pz <= b.z1)) break;
      seen = t;
    }
    assert.ok(seen > 3.5, `${x},${z} sees ${seen.toFixed(1)} m ahead`);
  }
});

test('a fleck at the camera is not drawn and one a little further off stays a speck', () => {
  assert.ok(fleckScale(7, 1, 0.3) === 0, 'inside the near cull');
  assert.ok(fleckScale(7, 1, 1) === 1, 'a metre away a big fleck is the base size');
  assert.ok(fleckScale(7, 1, 10) < 3.5, 'ten metres away it may grow, but not to a slab');
  assert.ok(fleckScale(7, 1, 100) === 7, 'a far hit keeps its boost so it still shows');
  assert.ok(fleckScale(1, 0.5, 5) === 0.5, 'and the fade still applies');
});

test('the down message says what to do and how long is left, and out says when you are back', () => {
  assert.ok(downText(1, 45).includes('45 s left') && downText(1, 45).includes('Crawl'));
  assert.ok(downText(2, 0).includes('next wave'));
});

test('on a short screen the standing down message leaves the column, so it stays off the crosshair', () => {
  const short = CSS.slice(CSS.indexOf('@media (max-height:460px)'));
  assert.ok(/\.sv \.dnote\{position:fixed;[^}]*bottom:100px/.test(short));
});

test('on a short landscape screen the banner stays clear of the team list on the left and the panels on the right', () => {
  const short = CSS.match(/@media \(max-height:460px\)\{(.*?)\}\.sv \.count/s)?.[1] ?? '';
  const m = /\.sv \.banner\{max-width:calc\(100vw - (\d+)px\)\}/.exec(short);
  assert.ok(m, 'the banner is narrowed on a short screen');
  const team = 18 + 170;
  assert.ok(Number(m![1]) / 2 >= team + 20, `${m![1]} px kept free leaves ${Number(m![1]) / 2} px each side against the ${team} px team list`);
});
