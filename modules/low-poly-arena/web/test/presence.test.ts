import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeRoom } from './room.ts';
import { watchVisibility } from '../src/presence.ts';
import { Net, type WsLike } from '../../../../web-shared/src/net.ts';
import { NET_CONFIG } from '../src/netconfig.ts';
import { parseWorld } from '../src/wire.ts';

const clock = (room: FakeRoom, name: string) => room.members.find((m) => m.name === name)!.session.clockLeftMs();

test('hidden sends the freshest state first and then yield; visible resyncs and sends off; already hidden counts', () => {
  const calls: string[] = [];
  let listener: () => void = () => undefined;
  const doc = { hidden: false, addEventListener: (_t: 'visibilitychange', fn: () => void) => { listener = fn; } };
  const session = { flushForYield: () => calls.push('flush'), resync: () => calls.push('resync') };
  const net = { setYield: (on: boolean) => calls.push(on ? 'yield' : 'off') };
  watchVisibility(doc, session, net);
  assert.deepEqual(calls, []);
  doc.hidden = true; listener();
  doc.hidden = false; listener();
  assert.deepEqual(calls, ['flush', 'yield', 'resync', 'off']);
  const early: string[] = [];
  watchVisibility({ hidden: true, addEventListener: () => undefined }, { flushForYield: () => early.push('flush'), resync: () => early.push('resync') }, { setYield: (on) => early.push(String(on)) });
  assert.deepEqual(early, ['flush', 'true']);
});

class Ws implements WsLike {
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  send(d: string): void { this.sent.push(d); }
  close(): void { this.onclose?.(); }
  say(o: unknown): void { this.onmessage?.({ data: JSON.stringify(o) }); }
}

test('the net sends yield when asked, again after a welcome (also a resume), and off when it is over', () => {
  const sockets: Ws[] = [];
  const net = new Net('ws://x', 't', { onWelcome: () => undefined, onJoin: () => undefined, onLeave: () => undefined, onHost: () => undefined, onMsg: () => undefined, onStatus: () => undefined, onSaved: () => undefined, onStored: () => undefined }, () => { const w = new Ws(); sockets.push(w); return w; }, () => 0, NET_CONFIG);
  net.setYield(true);
  net.connect();
  const welcome = { t: 'welcome', v: 1, you: 'a', host: 'a', peers: [{ id: 'a', name: 'A' }], resume: 'r' };
  sockets[0].onopen?.();
  sockets[0].say(welcome);
  assert.deepEqual(sockets[0].sent.filter((s) => s.includes('yield')), ['{"t":"yield"}'], 'hidden at welcome');
  net.setYield(false);
  assert.ok(sockets[0].sent.includes('{"t":"yield","off":true}'));
  net.setYield(true);
  sockets[0].close();
  (net as unknown as { open(r: boolean): void }).open(true);
  sockets[1].onopen?.();
  sockets[1].say(welcome);
  assert.ok(sockets[1].sent.includes('{"t":"yield"}'), 'hidden again after a resume');
  net.close();
});

test('three peers hand the role on and back without doubled bots, a clock jump or lost scores', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bea');
  const c = room.join('Cy');
  room.run(40);
  const botsBefore = c.session.botCount();
  const scores = new Map(c.session.scoreboard().map((r) => [r.name, r.kills]));
  const clockBefore = clock(room, 'Cy');
  const framesBefore = a.worldFramesSent;
  a.session.flushForYield();
  room.yield(a);
  room.run(2);
  assert.ok(b.session.isHost && !a.session.isHost && !c.session.isHost);
  assert.equal(room.hostId, b.id);
  assert.ok(Math.abs(clock(room, 'Cy') - (clockBefore - 2000)) < 1500, `clock ${clockBefore} -> ${clock(room, 'Cy')}`);
  assert.equal(b.session.botCount(), botsBefore);
  assert.equal(c.session.botCount(), botsBefore);
  assert.equal(c.session.scoreboard().length, scores.size, 'nobody doubled');
  for (const r of c.session.scoreboard()) assert.ok(r.kills >= (scores.get(r.name) ?? 0), `${r.name} kept its kills`);
  const sentAtYield = a.worldFramesSent;
  room.run(5);
  assert.equal(a.worldFramesSent, sentAtYield, 'the old host stops sending world frames');
  assert.ok(sentAtYield > framesBefore);
  const late = JSON.stringify({ t: 'w', k: 1, T: 1, part: 0, parts: 1, e: [[c.session.mySlot, 0, 0, 0, 0, 0, 1, 1, 0, 99, 99, 9, 0]], ev: [], sh: [], pk: 0, m: [0, 1, 1] });
  assert.ok(parseWorld(JSON.parse(late)));
  const before = c.session.scoreboard().map((r) => `${r.name}${r.kills}`).join();
  for (const m of [b, c]) m.session.onMsg(a.id, JSON.parse(late));
  assert.equal(c.session.scoreboard().map((r) => `${r.name}${r.kills}`).join(), before, 'a late frame from the old host is ignored');
  assert.ok(b.session.scoreboard().every((r) => r.kills < 99));
  room.run(10);
  room.yield(a, false);
  const clockMid = clock(room, 'Cy');
  b.session.flushForYield();
  room.yield(b);
  room.run(2);
  assert.ok(a.session.isHost && !b.session.isHost && !c.session.isHost, 'and back to the first');
  assert.equal(a.session.botCount(), botsBefore);
  assert.ok(Math.abs(clock(room, 'Cy') - (clockMid - 2000)) < 1500);
  assert.equal(c.session.scoreboard().length, scores.size);
  room.run(15);
  assert.ok(c.session.scoreboard().reduce((s, r) => s + r.kills, 0) > 0);
});

test('resuming into a room whose host moved demotes the stale host', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bea');
  room.run(20);
  assert.ok(a.session.isHost);
  a.session.onWelcome({ you: a.id, host: b.id, peers: room.members.map((x) => ({ id: x.id, name: x.name })) });
  room.hostId = b.id;
  b.session.onHost(b.id);
  const sent = a.worldFramesSent;
  room.run(8);
  assert.ok(!a.session.isHost && b.session.isHost);
  assert.equal(a.worldFramesSent, sent);
  assert.equal(a.session.botCount(), b.session.botCount());
  assert.equal(b.session.scoreboard().length, a.session.scoreboard().length);
});

test('a lone host that was hidden just carries on', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  room.run(10);
  a.session.flushForYield();
  room.yield(a);
  const clockThen = a.session.clockLeftMs();
  room.run(3);
  assert.ok(a.session.isHost);
  assert.ok(Math.abs(a.session.clockLeftMs() - (clockThen - 3000)) < 200);
});

test('a long gap is never replayed: one update runs a bounded number of steps and a resync clears the rest', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const t0 = a.session.time;
  a.session.update(600, { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1, aim: false });
  assert.ok(a.session.time - t0 <= 8 * 17, `stepped ${a.session.time - t0} ms`);
  a.session.resync();
  assert.equal(a.session.alpha(), 0);
});

test('Alt, Ctrl and Meta chords never toggle the perf readout, the stress test or the scoreboard', async () => {
  const listeners = new Map<string, Array<(e: unknown) => void>>();
  const target = { addEventListener: (t: string, fn: (e: unknown) => void) => { listeners.set(t, [...(listeners.get(t) ?? []), fn]); } };
  Object.assign(globalThis, { window: target, document: { ...target, pointerLockElement: null } });
  const { Input } = await import('../src/input.ts');
  const hits: string[] = [];
  new Input({ addEventListener: () => undefined } as unknown as HTMLElement, { onLockChange: () => undefined, onToggleScore: (on) => hits.push(`score${on}`), onTogglePerf: () => hits.push('perf'), onToggleStress: () => hits.push('stress'), lookScale: () => 1, meleeOnV: () => true, inspect: () => undefined, picking: () => false });
  const key = (code: string, mods: Record<string, boolean> = {}) => { for (const fn of listeners.get('keydown') ?? []) fn({ code, repeat: false, preventDefault: () => undefined, altKey: false, ctrlKey: false, metaKey: false, ...mods }); };
  key('F4', { altKey: true });
  key('F3', { ctrlKey: true });
  key('F4', { metaKey: true });
  key('Tab', { altKey: true });
  assert.deepEqual(hits, []);
  key('F4');
  key('F3');
  assert.deepEqual(hits, ['stress', 'perf']);
});

function lookRig(userAgent: string) {
  const listeners = new Map<string, Array<(e: unknown) => void>>();
  const target = { addEventListener: (t: string, fn: (e: unknown) => void) => { listeners.set(t, [...(listeners.get(t) ?? []), fn]); } };
  Object.assign(globalThis, { window: target, document: { ...target, pointerLockElement: null } });
  Object.defineProperty(globalThis, 'navigator', { value: { userAgent }, configurable: true });
  const emit = (t: string, e: unknown) => { for (const fn of listeners.get(t) ?? []) fn(e); };
  return { emit };
}

const look = { onLockChange: () => undefined, onToggleScore: () => undefined, onTogglePerf: () => undefined, onToggleStress: () => undefined, lookScale: () => 1, meleeOnV: () => true, inspect: () => undefined, picking: () => false };

test('on WebKit the look adds up every coalesced sample, as the event itself carries only the last', async () => {
  const { emit } = lookRig('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15');
  const { Input } = await import('../src/input.ts');
  const input = new Input({ addEventListener: () => undefined } as unknown as HTMLElement, look);
  input.locked = true;
  const sample = { movementX: 3, movementY: -1 };
  emit('mousemove', sample);
  emit('pointermove', { ...sample, getCoalescedEvents: () => Array(16).fill(sample) });
  emit('pointermove', { ...sample, getCoalescedEvents: () => [] });
  const { dyaw, dpitch } = input.poll(0);
  assert.equal(dyaw, -51);
  assert.equal(dpitch, 17);
});

test('on Chromium the look is the mousemove alone, which already carries the whole frame', async () => {
  const { emit } = lookRig('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0');
  const { Input } = await import('../src/input.ts');
  const input = new Input({ addEventListener: () => undefined } as unknown as HTMLElement, look);
  input.locked = true;
  emit('pointermove', { movementX: 48, movementY: 0, getCoalescedEvents: () => [{ movementX: 48, movementY: 0 }] });
  emit('mousemove', { movementX: 48, movementY: 0 });
  assert.equal(input.poll(0).dyaw, -48);
});
