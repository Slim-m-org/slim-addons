import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../src/consts.ts';
import { DEFAULT_KEYS } from '../src/input.ts';
import { DEFAULT_PREFS, EMPTY_BEST, EMPTY_STATS } from '../src/prefs.ts';
import { bannerText, boardView, confirmView, helpView, lobbyView, resultsView, settingsView, standing, startView, syncWatch, watchView } from '../src/ui-views.ts';
import type { UiModel } from '../src/ui-views.ts';
import { DEFAULT_SETTINGS, PH_LOBBY, PH_MATCH_END } from '../src/wire.ts';
import type { Member, StateMsg } from '../src/wire.ts';

const member: Member = { id: 'me', slot: 0, name: 'Ada', bot: false, level: 0, wins: 0, alive: false, place: 0, score: 0, lines: 0, sent: 0, late: false, away: false, fin: 0, who: '' };
const st = (mode: number): StateMsg => ({ ep: 1, ph: PH_LOBBY, rd: 0, seed: 1, mode, pt: 0, rw: -1, win: -1, settings: { ...DEFAULT_SETTINGS, mode }, members: [member], team: { score: 0, lines: 0, level: 0, width: 9, rise: 0 } });

const model = (over: Partial<UiModel> = {}): UiModel => ({
  screen: 'play', net: { status: 'online', detail: '' }, st: st(C.MODE_VERSUS), you: 'me', hostId: 'me', isHost: true, prefs: DEFAULT_PREFS, stats: EMPTY_STATS, best: EMPTY_BEST, muted: false, idleLeft: 0, rtt: 0, me: member,
  playing: false, knocked: false, canRerun: false, watch: null, practicing: false, canPractice: false, targetName: '', canStart: true, hideResults: false, board: { tab: 0, rows: null, err: false }, rebind: null, rebindNote: '', keys: DEFAULT_KEYS, touch: false, keyboard: true, ...over,
});

test('the lobby puts the mode before the players and names it on the Start button', () => {
  for (const mode of [C.MODE_VERSUS, C.MODE_COOP, C.MODE_RACE, C.MODE_TIMED]) {
    const html = lobbyView(model({ st: st(mode) }));
    assert.ok(html.indexOf('<h3>Mode</h3>') < html.indexOf('<h3>Players</h3>'));
    assert.match(html, new RegExp(`data-act="start"[^>]*>Start ${C.MODE_NAMES[mode]}<`));
  }
});

test('a guest sees which mode the host picked next to the waiting message', () => {
  assert.match(lobbyView(model({ isHost: false, st: st(C.MODE_RACE) })), /Waiting for the host \(Race\)/);
});

test('help on a phone leads with touch controls and leaves the keys out until a keyboard is used', () => {
  const phone = helpView(model({ touch: true, keyboard: false }));
  assert.match(phone, /Buttons\./);
  assert.ok(!phone.includes('ui-kbd'));
  const both = helpView(model({ touch: true, keyboard: true }));
  assert.ok(both.indexOf('Buttons.') < both.indexOf('ui-kbd'));
  assert.ok(helpView(model({ touch: false })).includes('ui-kbd'));
});

test('settings on a phone hide the key list until a keyboard is used, and always have Reset keys', () => {
  const phone = settingsView(model({ touch: true, keyboard: false }));
  assert.ok(!phone.includes('class="keys"'));
  assert.match(phone, /Touch repeat delay/);
  assert.match(phone, /data-act="resetkeys"/);
  assert.ok(settingsView(model({ touch: false })).includes('class="keys"'));
});

test('a refused or swapped key shows its note in settings', () => {
  assert.match(settingsView(model({ rebindNote: 'Hold needs that key.' })), /Hold needs that key\./);
});

test('leaving a running round asks first, with a way to stay', () => {
  const html = confirmView();
  assert.match(html, /data-act="gomenu"/);
  assert.match(html, /data-act="close"[^>]*>Keep playing/);
});

test('a name is escaped in the start screen, lobby, results and leaderboard', () => {
  const evil = '<img src=x onerror=1>';
  const bad = { ...member, name: evil };
  const full = { ...st(C.MODE_VERSUS), ph: PH_MATCH_END, win: 0, members: [bad, { ...member, id: 'b', slot: 1, name: evil }] };
  const rows = [{ name: evil, mine: true, best: { race: 20000, timed: 100, coop: 100, wins: 1, matches: 1 } }];
  const html = [
    startView(model({ screen: 'start', me: bad, st: full })),
    lobbyView(model({ me: bad, st: { ...full, ph: PH_LOBBY } })),
    resultsView(model({ me: bad, st: full })),
    ...[0, 1, 2, 3].map((tab) => boardView(model({ board: { tab, rows, err: false } }))),
    bannerText(model({ st: { ...full, ph: 3, rw: 0 } })).text,
  ];
  for (const h of html.slice(0, -1)) assert.ok(!h.includes('<img'), 'raw markup in a view');
  assert.ok(html.slice(0, 3).some((h) => h.includes('&lt;img')), 'the name is shown, escaped');
});

test('the watching bar names who is followed and lets the arrows go only when there is someone else to follow', () => {
  const two = watchView({ name: 'Flint', line: 'You placed #4. 2 still in.', many: true });
  assert.match(two, /Watching Flint/);
  assert.match(two, /still in/);
  assert.ok(!/disabled/.test(two));
  assert.equal((watchView({ name: 'Flint', line: 'x', many: false }).match(/disabled/g) ?? []).length, 2);
  assert.ok(watchView({ name: '<b>', line: 'x', many: true }).includes('&lt;b&gt;'));
});

test('the old hint stays off the board while the bar or a practice run is up', () => {
  const live = { ...st(C.MODE_VERSUS), ph: 2 };
  const watching = model({ st: live, knocked: true, watch: { name: 'Flint', line: '', many: true } });
  assert.equal(bannerText(watching).text, '');
  assert.equal(bannerText(model({ st: live, knocked: true, practicing: true })).text, '');
  assert.match(bannerText(model({ st: live, knocked: true })).text, /You are out/);
});

test('between rounds the banner says who leads the match, and stays quiet before anyone has won', () => {
  const ada = { ...member, wins: 1, slot: 1, name: 'Ada' };
  const bo = { ...member, id: 'bo', slot: 0, name: 'Bo', wins: 0 };
  const round = (ph: number, members: Member[]): StateMsg => ({ ...st(C.MODE_VERSUS), ph, rd: 2, rw: 1, members });
  assert.equal(standing(round(3, [{ ...ada, wins: 0 }, bo])), '');
  assert.equal(bannerText(model({ st: round(3, [ada, bo]) })).text, 'Ada takes the round. Ada 1, Bo 0.');
  assert.match(bannerText(model({ st: round(1, [ada, bo]) })).text, /^Round 2, first to 3\. Ada 1, Bo 0\.$/);
  const many = [ada, bo, { ...bo, id: 'c', slot: 2, name: 'Cy' }, { ...bo, id: 'd', slot: 3, name: 'Di' }, { ...bo, id: 'e', slot: 4, name: 'Ed' }];
  assert.equal(standing(round(3, many)), '. Ada 1, Bo 0, Cy 0 and 2 more.');
  assert.equal(standing({ ...round(3, [ada, bo]), mode: C.MODE_RACE }), '');
});

test('updating the watching bar keeps its buttons, so a focused arrow stays focused', () => {
  const node = (): { disabled?: boolean; textContent: string | null } => ({ textContent: '' });
  const nodes = { prev: node(), next: node(), name: node(), line: node() };
  let builds = 0;
  const box = {
    built: false,
    set innerHTML(_v: string) { this.built = true; builds++; },
    get innerHTML() { return ''; },
    querySelector() { return this.built ? {} : null; },
    querySelectorAll(sel: string) { return sel === 'button' ? [nodes.prev, nodes.next] : [nodes.name, nodes.line]; },
  };
  syncWatch(box, { name: 'Flint', line: 'a', many: true });
  const [prev] = [nodes.prev];
  syncWatch(box, { name: 'Slate', line: 'b', many: false });
  assert.equal(builds, 1);
  assert.equal(nodes.prev, prev);
  assert.equal(nodes.prev.disabled, true);
  assert.equal(nodes.name.textContent, 'Watching Slate');
  assert.equal(nodes.line.textContent, 'b');
});
