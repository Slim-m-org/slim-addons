import assert from 'node:assert/strict';
import test from 'node:test';
import { compareVersions, decide, nextMarker, startWhatsNew, type WhatsNewData } from '../src/whatsnew.ts';
import { WHATS_NEW_VERSIONS, whatsNewData, whatsNewDefine } from '../build/whatsnew.mjs';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const data: WhatsNewData = {
  version: '0.3.0',
  entries: [
    { version: '0.3.0', changes: ['new'] },
    { version: '0.2.0', changes: ['older'] },
    { version: '0.1.0', changes: ['oldest'] },
  ],
};

test('a first visit stores the version and shows nothing', () => {
  assert.deepEqual(decide(null, data), { act: 'record' });
});

test('the same version shows nothing', () => {
  assert.deepEqual(decide('0.3.0', data), { act: 'none' });
});

test('a new version shows the entries newer than the stored one', () => {
  assert.deepEqual(decide('0.2.0', data), { act: 'show', entries: [data.entries[0]] });
  assert.deepEqual(decide('0.1.0', data), { act: 'show', entries: data.entries.slice(0, 2) });
});

test('a stored version older than every listed entry shows all of them', () => {
  assert.deepEqual(decide('0.0.1', data), { act: 'show', entries: data.entries });
});

test('a stored version between listed entries shows only the newer ones', () => {
  assert.deepEqual(decide('0.2.5', data), { act: 'show', entries: [data.entries[0]] });
});

test('a version without a changelog entry is recorded, not shown', () => {
  const bare = { version: '0.4.0', entries: data.entries };
  assert.deepEqual(decide('0.3.0', bare), { act: 'record' });
});

test('an unavailable store or no data shows nothing', () => {
  assert.deepEqual(decide(undefined, data), { act: 'none' });
  assert.deepEqual(decide('0.2.0', null), { act: 'none' });
});

test('a stored value that is not a version counts as a first visit', () => {
  assert.deepEqual(decide(7, data), { act: 'record' });
});

test('the build keeps the newest three versions and drops empty ones', () => {
  const m = { version: '5', changelog: ['5', '4', '3', '2', '1'].map((v) => ({ version: v, changes: [` line ${v} `, ''] })) };
  const got = whatsNewData(m);
  assert.equal(got?.entries.length, WHATS_NEW_VERSIONS);
  assert.deepEqual(got?.entries[0], { version: '5', changes: ['line 5'] });
  assert.equal(whatsNewData({ version: '1', changelog: [] }), null);
  assert.equal(whatsNewData({ version: '1' }), null);
});

test('the define is the same every time and ignores the pinned artifact', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wn-'));
  const path = join(dir, 'manifest.json');
  const base = { version: '1.0.0', changelog: [{ version: '1.0.0', changes: ['a'] }] };
  writeFileSync(path, JSON.stringify(base));
  const first = whatsNewDefine(path);
  writeFileSync(path, JSON.stringify({ ...base, web_app: { artifact: { path: 'x', sha256: 'y' } } }));
  assert.deepEqual(whatsNewDefine(path), first);
  assert.equal(JSON.parse(first.__WHATS_NEW__).version, '1.0.0');
});

const tick = () => new Promise((r) => setImmediate(r));

function rig(stored: unknown, opts: { menu?: boolean; hasStore?: boolean; failGet?: boolean } = {}) {
  let value: unknown = stored;
  let step: (() => void) | null = null;
  const state = { menu: opts.menu ?? true, hasStore: opts.hasStore ?? true, timers: 0, clock: 0, visible: true, shown: [] as unknown[], closed: 0, writes: [] as unknown[], hooks: null as null | { onDismiss(): void; onClosed(): void } };
  const store = {
    get: async () => { if (opts.failGet) throw new Error('unavailable'); return { value }; },
    update: async (_k: string, change: (old: unknown) => unknown) => { value = change(value); state.writes.push(value); return value; },
  };
  const env = {
    every: (fn: () => void) => { state.timers++; step = fn; return () => { state.timers--; step = null; }; },
    visible: () => state.visible,
    present: (_d: WhatsNewData, entries: unknown, hooks: { onDismiss(): void; onClosed(): void }) => {
      state.shown.push(entries);
      state.hooks = hooks;
      return { close: () => { state.closed++; hooks.onClosed(); } };
    },
  };
  startWhatsNew({ store: () => (state.hasStore ? store : null), atMenu: () => state.menu }, data, env);
  return { state, set: (v: unknown) => { value = v; }, run: async (n = 1) => { for (let i = 0; i < n; i++) { state.clock += 400; step?.(); await tick(); await tick(); await tick(); } }, value: () => value };
}

test('a stale player sees the card and the marker waits for a dismissal', async () => {
  const r = rig('0.2.0');
  await r.run();
  assert.equal(r.state.shown.length, 1);
  assert.deepEqual(r.state.writes, [], 'nothing is written just for showing it');
  assert.equal(r.state.timers, 1);
  r.state.hooks!.onDismiss();
  await tick();
  assert.deepEqual(r.state.writes, ['0.3.0']);
  r.state.hooks!.onClosed();
  assert.equal(r.state.timers, 0, 'and the timer stops once it is closed');
});

test('a card that play pushes away within four seconds stays unread and returns at the next menu', async () => {
  const r = rig('0.2.0');
  await r.run();
  r.state.menu = false;
  await r.run();
  assert.equal(r.state.closed, 1);
  assert.deepEqual(r.state.writes, []);
  assert.equal(r.state.timers, 1);
  r.state.menu = true;
  await r.run(2);
  assert.equal(r.state.shown.length, 2);
});

test('a card open for four seconds counts as read even when play closes it', async () => {
  const r = rig('0.2.0');
  await r.run();
  await r.run(10);
  assert.deepEqual(r.state.writes, ['0.3.0']);
  r.state.menu = false;
  await r.run();
  assert.equal(r.state.closed, 1);
  assert.equal(r.state.timers, 0);
});

test('the marker is written once however it is told', async () => {
  const r = rig('0.2.0');
  await r.run(12);
  r.state.hooks!.onDismiss();
  await tick();
  assert.deepEqual(r.state.writes, ['0.3.0']);
});

test('a first visit records the version, shows nothing and stops the timer', async () => {
  const r = rig(null);
  await r.run();
  assert.equal(r.state.shown.length, 0);
  assert.deepEqual(r.state.writes, ['0.3.0']);
  assert.equal(r.state.timers, 0);
});

test('the same version writes nothing and stops the timer', async () => {
  const r = rig('0.3.0');
  await r.run();
  assert.deepEqual(r.state.writes, []);
  assert.equal(r.state.timers, 0);
});

test('a store that fails to answer shows nothing and stops the timer', async () => {
  const r = rig('0.2.0', { failGet: true });
  await r.run();
  assert.equal(r.state.shown.length, 0);
  assert.deepEqual(r.state.writes, []);
  assert.equal(r.state.timers, 0);
});

test('a store that never appears is given up on', async () => {
  const r = rig('0.2.0', { hasStore: false });
  await r.run(200);
  assert.equal(r.state.timers, 0);
  assert.equal(r.state.shown.length, 0);
});

test('a pending note waits for the menu, and is dropped if another window told the player meanwhile', async () => {
  const r = rig('0.2.0', { menu: false });
  await r.run(3);
  assert.equal(r.state.timers, 1, 'still waiting for a menu that has not come yet');
  r.state.menu = true;
  await r.run();
  assert.equal(r.state.shown.length, 1);
});

test('a note still owed survives a match longer than the give-up time', async () => {
  const r = rig('0.2.0');
  await r.run();
  r.state.menu = false;
  await r.run();
  assert.equal(r.state.closed, 1);
  await r.run(1600);
  assert.equal(r.state.timers, 1);
  r.state.menu = true;
  await r.run(2);
  assert.equal(r.state.shown.length, 2);
});

test('time with the tab hidden does not count as reading it', async () => {
  const r = rig('0.2.0');
  await r.run();
  r.state.visible = false;
  await r.run(25);
  assert.deepEqual(r.state.writes, []);
  r.state.visible = true;
  await r.run(11);
  assert.deepEqual(r.state.writes, ['0.3.0']);
});

test('a hidden tab is not offered the note', async () => {
  const r = rig('0.2.0');
  r.state.visible = false;
  await r.run(5);
  assert.equal(r.state.shown.length, 0);
  r.state.visible = true;
  await r.run(2);
  assert.equal(r.state.shown.length, 1);
});

test('a newer stored version is left alone', async () => {
  const r = rig('0.9.0');
  await r.run();
  assert.equal(r.state.shown.length, 0);
  assert.deepEqual(r.state.writes, []);
  assert.equal(r.value(), '0.9.0');
});

test('versions compare numerically, not as text', () => {
  assert.ok(compareVersions('0.10.0', '0.9.0')! > 0);
  assert.ok(compareVersions('0.2.0', '0.12.0')! < 0);
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0);
  assert.equal(compareVersions('x', '1.0.0'), null);
  assert.deepEqual(decide('0.10.0', { version: '0.9.0', entries: [{ version: '0.9.0', changes: ['a'] }] }), { act: 'none' });
});

test('the marker only goes up', () => {
  assert.equal(nextMarker('0.2.0', '0.3.0'), '0.3.0');
  assert.equal(nextMarker('0.9.0', '0.3.0'), '0.9.0');
  assert.equal(nextMarker(null, '0.3.0'), '0.3.0');
  assert.equal(nextMarker('junk', '0.3.0'), '0.3.0');
});

test('the value is read again before showing', async () => {
  const r = rig('0.2.0', { menu: false });
  await r.run(2);
  r.set('0.3.0');
  r.state.menu = true;
  await r.run();
  assert.equal(r.state.shown.length, 0);
  assert.deepEqual(r.state.writes, []);
  assert.equal(r.state.timers, 0);
});
