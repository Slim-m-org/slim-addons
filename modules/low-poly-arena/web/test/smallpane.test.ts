import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutRows, rowsThatFit, SMALL_CSS, under } from '../src/ui/smallstyles.ts';

test('a page state goes in front of every selector, and a list inside :is() stays whole', () => {
  assert.equal(under('html.touch', '#a,#b:is(.c,.d) i{top:0}\n#e{left:0}'), 'html.touch #a,html.touch #b:is(.c,.d) i{top:0}\nhtml.touch #e{left:0}');
});

test('a big window lists everybody and a small pane only what it has room for', () => {
  assert.equal(rowsThatFit(1280, 720, 46, 2), Infinity);
  const plain = rowsThatFit(360, 240, 0, 0);
  assert.ok(plain >= 8 && plain * 17 + 17 + 26 <= 240, String(plain));
  assert.ok(rowsThatFit(360, 240, 46, 2) < plain);
  assert.equal(rowsThatFit(360, 100, 200, 2), 1);
});

test('your own row is never cut from the list', () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ me: i === 10, i }));
  assert.deepEqual(cutRows(rows, 4).map((r) => r.i), [0, 1, 2, 10]);
  assert.deepEqual(cutRows(rows.slice(0, 3), 4).map((r) => r.i), [0, 1, 2]);
});

test('no text in the small pane is set under 10 px, and nothing is shrunk by scaling', () => {
  const sizes = [...SMALL_CSS.matchAll(/font-size:([\d.]+)px/g)].map((m) => Number(m[1]));
  assert.ok(sizes.length > 30);
  assert.ok(Math.min(...sizes) >= 10);
  assert.ok(!/scale\(|zoom:/.test(SMALL_CSS));
});

const rules = (): string[] => SMALL_CSS.split('\n');

test('the vote card is placed in the fight screen column only, so the menu keeps it in its flow', () => {
  const placed = rules().filter((l) => /#vote\s*\{[^}]*(position:absolute|top:-\d+px)/.test(l));
  assert.ok(placed.length >= 2);
  assert.ok(placed.every((l) => l.includes('#leftcol #vote')), placed.join('\n'));
});

test('on touch a vote hides the use prompt, which sits outside the hud', () => {
  assert.ok(rules().some((l) => l.includes('html.touch:has(#vote:not(.hidden))') && /\.svt-prompt/.test(l) && l.includes('display:none')));
  assert.ok(!rules().some((l) => /\.hud:has\(#vote:not\(\.hidden\)\) :is\(#streaks,\.svt-prompt\)/.test(l)));
});

test('a score list is cut to the room it has in every window up to 640 px high, and is never wider than the big one', () => {
  assert.ok(rowsThatFit(700, 450, 0, 0) < Infinity);
  assert.ok(rowsThatFit(1280, 430, 0, 0) < Infinity);
  assert.ok(rowsThatFit(700, 560, 0, 0) < Infinity);
  assert.equal(rowsThatFit(700, 641, 0, 0), Infinity);
  assert.ok(SMALL_CSS.includes('@media (max-width:640px),(max-height:640px){\nhtml body #score'));
  assert.ok(rules().some((l) => l.includes('#score') && l.includes('width:min(620px,')));
});

test('there is no upright layout for touch, as a phone held upright gets the game turned', () => {
  const touchBlocks = SMALL_CSS.split('@media ').filter((b) => b.includes('html.touch body #topcol'));
  assert.ok(touchBlocks.length > 0);
  assert.ok(touchBlocks.every((b) => !b.split('{')[0].includes('max-aspect-ratio')));
});

test('the medal on the mouse keeps its plain look and the team list drops its numbers in a small pane', () => {
  assert.ok(rules().some((l) => l.startsWith('html:not(.touch) body #medal{background:none')));
  assert.ok(rules().some((l) => l.includes('.svt-team small{display:none}')));
  assert.ok(rules().some((l) => l.includes('#vote:not(.hidden)) .svt-team{display:none}')));
  assert.ok(rules().some((l) => /#death:not\(\.hidden\)\) :is\(#medal,#armor,#radar\)/.test(l)));
});
