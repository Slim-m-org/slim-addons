import assert from 'node:assert/strict';
import { test } from 'node:test';
import { botAct } from '../src/rules/bot.ts';
import { chunkLog, decodeAct, encodeAct, parseLog } from '../src/rules/codec.ts';
import { apply, replay } from '../src/rules/game.ts';
import { playBots } from '../src/rules/sim.ts';
import { listSaves, loadSave, recoverTable, sat, Saver, type SharedLike } from '../src/save.ts';
import { Session } from '../src/session.ts';
import { frames } from '../src/view.ts';
import { cleanName } from '../src/util.ts';
import { cut } from '../../../../web-shared/src/util.ts';
import { readdirSync, readFileSync } from 'node:fs';
import { AWAY_MS, NUDGE_GAP_MS, SLOW_MS } from '../src/consts.ts';
import { levelAct } from '../src/rules/hardbot.ts';

class Room {
  now = 0;
  biggest = 0;
  sent = 0;
  readonly pages = new Map<string, Session>();
  store = new Map<string, unknown>();

  shared(by: string): SharedLike {
    const s = this.store;
    return {
      set: async (k, v) => { s.set(`${by}|${k}`, v); },
      delete: async (k) => { s.delete(`${by}|${k}`); },
      keys: async () => [...s.keys()].filter((k) => k.startsWith(`${by}|`)).map((k) => k.slice(by.length + 1)),
      list: async (o) => [...s.entries()].filter(([k]) => k.slice(k.indexOf('|') + 1).startsWith(o.prefix ?? '')).map(([k, value]) => ({ key: k.slice(k.indexOf('|') + 1), value, name: k.split('|')[0], by: k.split('|')[0], mine: k.startsWith(`${by}|`) })),
    };
  }

  readonly members = new Map<string, string>();

  join(id: string, name: string, host: string, member = ''): Session {
    const s = new Session({
      transport: { send: (to, json) => this.route(id, to, json) },
      clock: () => this.now,
      rnd: ((seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(id.charCodeAt(0) * 977),
      recover: (tid) => recoverTable(this.shared(id), tid),
    });
    this.pages.set(id, s);
    if (member) this.members.set(id, member);
    const peers = [...this.pages].map(([pid, p]) => ({ id: pid, name: p === s ? name : (p.peers.get(pid) ?? pid), ...(this.members.has(pid) ? { member: this.members.get(pid) } : {}) }));
    s.onWelcome({ you: id, host, peers });
    for (const [pid, p] of this.pages) if (pid !== id) p.onJoin({ id, name, ...(member ? { member } : {}) });
    return s;
  }

  private route(from: string, to: string, json: string): boolean {
    this.biggest = Math.max(this.biggest, json.length);
    this.sent++;
    const data = JSON.parse(json);
    const targets = to === 'all' ? [...this.pages.keys()].filter((k) => k !== from) : [to === 'host' ? [...this.pages.values()].find((p) => p.isHost)?.selfId ?? '' : to];
    for (const t of targets) this.pages.get(t)?.onMsg(from, data);
    return true;
  }
}

function setUp(): { room: Room; host: Session; guest: Session } {
  const room = new Room();
  const host = room.join('h', 'Ada', 'h');
  const guest = room.join('g', 'Ben', 'h');
  host.lobbyDo((t) => { t.rounds = 3; });
  host.startGame();
  host.act({ t: 'k', s: 0, i: 0 });
  guest.act({ t: 'k', s: 1, i: 0 });
  return { room, host, guest };
}

function playSome(host: Session, guest: Session, n: number): void {
  for (let i = 0; i < n; i++) {
    const g = host.table?.g;
    if (!g?.pend || g.phase === 'over') return;
    const who = g.pend.seat === 0 ? host : guest;
    who.act(botAct(g, g.pend.seat, { rnd: () => 0.5, skill: 1 }));
  }
}

test('only the host can change the table before the game starts', () => {
  const room = new Room();
  const host = room.join('h', 'Ada', 'h');
  const guest = room.join('g', 'Ben', 'h');
  guest.lobbyDo((t) => { t.rounds = 3; });
  assert.equal(host.table?.rounds, 4);
  assert.ok(guest.table === null);
  host.lobbyDo((t) => { t.rounds = 3; });
  assert.equal(host.lobby?.rounds, 3);
  assert.equal(guest.lobby?.rounds, 3);
});

test('a guest moves only in its own seat and both pages agree', () => {
  const { host, guest } = setUp();
  assert.equal(guest.seat, 1);
  assert.equal(host.view?.phase, 'turn');
  const turn = host.view?.pend?.seat ?? 0;
  const idle = turn === 0 ? guest : host;
  const before = host.view?.v;
  idle.act({ t: 'f', p: [0, 1] });
  assert.equal(host.view?.v, before);
  playSome(host, guest, 6);
  assert.equal(guest.view?.v, host.view?.v);
  assert.deepEqual(guest.priv?.hand, host.table?.g?.seats[1].hand);
});

test('no frame is larger than the relay allows', () => {
  const { room, host, guest } = setUp();
  playSome(host, guest, 40);
  assert.ok(room.biggest < 4096, `largest ${room.biggest}`);
  const view = host.view;
  assert.ok(view);
  for (const f of frames(view)) assert.ok(JSON.stringify(f).length < 4096);
});

test('a returning guest gets its seat back and a late one watches', () => {
  const { room, host, guest } = setUp();
  playSome(host, guest, 4);
  host.onLeave('g');
  host.onJoin({ id: 'g2', name: 'Ben' });
  assert.equal(host.table?.seatOf('g2'), 1);
  const late = room.join('c', 'Cy', 'h');
  assert.equal(late.seat, -1);
  assert.equal(late.view?.v, host.view?.v);
  assert.ok(guest);
});

test('an away seat is played by a bot only after the delay', () => {
  const { room, host, guest } = setUp();
  host.lobbyDo(() => undefined);
  host.table!.autopilot = true;
  while (host.table?.g?.pend?.seat !== 1) playSome(host, guest, 1);
  host.onLeave('g');
  const v = host.view?.v;
  room.now += 5000;
  host.tick();
  assert.equal(host.view?.v, v);
  room.now += 30000;
  host.tick();
  assert.ok((host.view?.v ?? 0) > (v ?? 0));
});

test('the table is saved, listed, and picked up by a new host', async () => {
  const { room, host, guest } = setUp();
  playSome(host, guest, 12);
  const saver = new Saver(() => room.shared('h'), () => room.now);
  await saver.flush(host.table!);
  const list = await listSaves(room.shared('g'));
  assert.equal(list.length, 1);
  assert.equal(list[0].meta.roster.length, 2);
  const loaded = await loadSave(room.shared('g'), list[0]);
  assert.ok(loaded);
  const g = replay(loaded.cfg, loaded.log);
  assert.equal(g.v, host.table?.g?.v);

  const was = host.view?.v;
  room.pages.delete('h');
  guest.onLeave('h');
  guest.onHost('g');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(guest.ended, '');
  assert.equal(guest.isHost, true);
  assert.equal(guest.view?.v, was);
  assert.equal(guest.seat, 1);
});

test('without a save the table ends cleanly when the host leaves', async () => {
  const { room, host, guest } = setUp();
  playSome(host, guest, 3);
  room.pages.delete('h');
  guest.onLeave('h');
  guest.onHost('g');
  await new Promise((r) => setTimeout(r, 20));
  assert.match(guest.ended, /could not be picked up/);
});

test('a save of the freshest host wins and an old one is not listed twice', async () => {
  const { room, host, guest } = setUp();
  playSome(host, guest, 6);
  await new Saver(() => room.shared('h'), () => 1).flush(host.table!);
  playSome(host, guest, 6);
  await new Saver(() => room.shared('g'), () => 2).flush(host.table!);
  const list = await listSaves(room.shared('g'));
  assert.equal(list.length, 1);
  assert.equal(list[0].meta.v, host.table?.g?.v);
  const got = await recoverTable(room.shared('g'), host.table!.tid);
  assert.equal(replay(got!.cfg, got!.log).v, host.table?.g?.v);
});

test('moves survive the compact save format', () => {
  const r = playBots(5, 3, 3);
  const chunks = chunkLog(r.log, 200);
  assert.ok(chunks.length >= 2 && chunks.every((c) => c.length <= 200 && !c.includes('"')));
  const back = parseLog(chunks);
  assert.deepEqual(back, r.log);
  for (const e of r.log) assert.deepEqual(decodeAct(encodeAct(e.a)), e.a);
  assert.equal(replay({ seed: 5, roster: r.g.seats.map((s) => ({ name: s.name, bot: s.bot })), rounds: 3 }, back ?? []).phase, 'over');
});

function twoBens(withMember: boolean): { room: Room; host: Session } {
  const room = new Room();
  const host = room.join('h', 'Ada', 'h', withMember ? 'mA' : '');
  room.join('b1', 'Ben', 'h', withMember ? 'mB1' : '');
  room.join('b2', 'Ben', 'h', withMember ? 'mB2' : '');
  host.lobbyDo((t) => { t.rounds = 3; });
  host.startGame();
  return { room, host };
}

test('two players with one name each get their own seat back, in either order', () => {
  for (const order of [['b1', 'b2'], ['b2', 'b1']]) {
    const { room, host } = twoBens(true);
    const seats = Object.fromEntries(['b1', 'b2'].map((id) => [id, host.table?.seatOf(id) ?? -1]));
    assert.notEqual(seats.b1, seats.b2);
    for (const id of ['b1', 'b2']) { host.onLeave(id); room.pages.delete(id); }
    for (const id of order) {
      room.join(`${id}x`, 'Ben', 'h', id === 'b1' ? 'mB1' : 'mB2');
      assert.equal(host.table?.seatOf(`${id}x`), seats[id], `${id} returned to its own seat`);
    }
  }
});

test('the two same-name players are told apart on every screen', () => {
  const { host } = twoBens(true);
  const names = host.view?.seats.map((x) => x.name) ?? [];
  assert.equal(new Set(names).size, names.length);
});

test('a returning player is recognised by member after the host changed and from the saved table', async () => {
  const { room, host } = twoBens(true);
  await new Saver(() => room.shared('h'), () => 1).flush(host.table!);
  const seats = [host.table?.seatOf('b1'), host.table?.seatOf('b2')];
  const list = await listSaves(room.shared('b1'));
  const loaded = await loadSave(room.shared('b1'), list[0]);
  assert.ok(loaded);
  const fresh = new Room();
  const nh = fresh.join('n', 'Ada', 'n', 'mA');
  nh.lobbyDo(() => undefined);
  assert.ok(nh.resumeTable(loaded.cfg, loaded.log, list[0].meta.tid));
  fresh.join('c2', 'Ben', 'n', 'mB2');
  fresh.join('c1', 'Ben', 'n', 'mB1');
  assert.equal(nh.table?.seatOf('c1'), seats[0]);
  assert.equal(nh.table?.seatOf('c2'), seats[1]);
});

test('an older server without member falls back to a name only when it is unambiguous', () => {
  const { room, host } = setUp();
  host.onLeave('g');
  room.join('g9', 'Ben', 'h');
  assert.equal(host.table?.seatOf('g9'), 1);
  const both = twoBens(false);
  both.host.onLeave('b1');
  both.host.onLeave('b2');
  both.host.onJoin({ id: 'z', name: 'Ben' });
  assert.equal(both.host.table?.seatOf('z'), -1);
});

const EMOJI = '\u{1F600}';
const wellFormed = (x: string): boolean => {
  try {
    encodeURIComponent(x);
    return true;
  } catch {
    return false;
  }
};

test('names are cut by code point so no frame carries half an emoji', () => {
  assert.ok(wellFormed(cleanName(EMOJI.repeat(30))));
  assert.equal([...cleanName(EMOJI.repeat(30))].length, 20);
  assert.ok(wellFormed(cleanName(`${'a'.repeat(19)}${EMOJI}`)));
  assert.ok(wellFormed(cleanName(`x\ud83dy`)));
  assert.ok(wellFormed(cut(EMOJI.repeat(50), 24)));
  const { host } = twoBens(true);
  const t = host.table;
  assert.ok(t);
  t.join('e1', EMOJI.repeat(20), 'm1');
  t.join('e2', EMOJI.repeat(20), 'm2');
  assert.ok(wellFormed(JSON.stringify(t.lobby())));
});

test('no peer text reaches innerHTML', () => {
  const dir = new URL('../src/', import.meta.url);
  const shared = new URL('../../../../web-shared/src/', import.meta.url);
  const files = [...readdirSync(dir).map((f) => `${f}`), ...readdirSync(new URL('ui/', dir)).map((f) => `ui/${f}`)].filter((f) => f.endsWith('.ts'));
  const writesHtml = (text: string): boolean => /innerHTML|insertAdjacentHTML|outerHTML/.test(text);
  assert.deepEqual(files.filter((f) => writesHtml(readFileSync(new URL(f, dir), 'utf8'))), []);
  const sharedFiles = readdirSync(shared).filter((f) => f.endsWith('.ts'));
  assert.deepEqual(sharedFiles.filter((f) => writesHtml(readFileSync(new URL(f, shared), 'utf8'))), ['dom.ts']);
  assert.equal(cleanName('<img src=x onerror=alert(1)>').includes('<'), false);
});

test('junk from a peer never throws and never changes the game', () => {
  const { host, guest } = setUp();
  playSome(host, guest, 4);
  const v = host.view?.v;
  const junk: unknown[] = [null, 1, 'x', [], {}, { t: 'a' }, { t: 'a', a: null }, { t: 'a', a: { t: 'w', c: 9e9, h: -1, pay: 'no' } },
    { t: 'a', a: { t: 'f', p: Array(500).fill(1e9) } }, { t: 'a', a: { t: 'n', e: [NaN] } }, { t: 'a', a: { t: 's', d: [-5] } }, { t: 'claim', i: 99 },
    { t: 'have', tid: 5, v: 'x' }, { t: 'hid', on: 'yes' }, { t: 'a', a: { t: 'c', v: 1e12 } }, { t: 'a', a: { t: 'k', s: 9, i: 9 } }];
  for (const j of junk) assert.doesNotThrow(() => host.onMsg('g', j));
  for (const j of [{ t: 'G' }, { t: 'G', g: null }, { t: 'P', v: 1, i: 'x', b: 3 }, { t: 'H', p: null }, { t: 'N', n: 5, v: 1 }, { t: 'L', lobby: null }]) assert.doesNotThrow(() => guest.onMsg('h', j));
  assert.equal(host.view?.v, v);
});

test('a newcomer made host asks the others for the game and carries on from the newest', async () => {
  const { room, host, guest } = setUp();
  playSome(host, guest, 10);
  await new Saver(() => room.shared('h'), () => 1).flush(host.table!);
  const was = host.view?.v;
  room.pages.delete('h');
  guest.onLeave('h');
  const n = room.join('n', 'Cy', 'n');
  guest.onHost('n');
  assert.equal(guest.view?.v, was);
  room.now += 2000;
  n.tick();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(n.table?.started, true);
  assert.equal(n.view?.v, was);
  assert.equal(guest.view?.v, was);
  assert.notEqual(guest.view?.phase, undefined);
});

test('a host back from a dropped line releases the seats of pages that left meanwhile', async () => {
  const { room, host, guest } = setUp();
  playSome(host, guest, 4);
  const v = host.view?.v;
  room.pages.delete('g');
  host.onWelcome({ you: 'h', host: 'h', peers: [{ id: 'h', name: 'Ada' }] });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(host.table?.seatOf('g'), -1);
  assert.equal(host.view?.v, v);
  assert.deepEqual(host.view?.seats.map((x) => x.away), [false, true]);
});

test('a page hidden for a while is played by a bot, and comes back when it shows again', () => {
  const { room, host, guest } = setUp();
  host.table!.autopilot = true;
  while (host.table?.g?.pend?.seat !== 1) playSome(host, guest, 1);
  guest.reportHidden(true);
  room.now += AWAY_MS + 1000;
  host.tick();
  room.now += 1000;
  host.tick();
  assert.notEqual(host.table?.g?.pend?.seat, 1);
  const { room: r2, host: h2, guest: g2 } = setUp();
  while (h2.table?.g?.pend?.seat !== 1) playSome(h2, g2, 1);
  g2.reportHidden(true);
  r2.now += 5000;
  g2.reportHidden(false);
  r2.now += AWAY_MS + 5000;
  h2.tick();
  assert.equal(h2.table?.g?.pend?.seat, 1);
});

test('one page flooding sync is limited and answered at most once a second', () => {
  const { room, host } = setUp();
  const before = room.sent;
  for (let i = 0; i < 300; i++) host.onMsg('g', { t: 'sync' });
  assert.ok(room.sent - before < 40, `sent ${room.sent - before}`);
  room.now += 1500;
  host.tick();
  assert.ok(room.sent - before < 80);
});

test('table-wide commands only come from the host', () => {
  const room = new Room();
  const host = room.join('h', 'Ada', 'h');
  room.join('g', 'Ben', 'h');
  for (const m of [{ t: 'start' }, { t: 'again' }, { t: 'rounds', n: 6 }, { t: 'end' }, { t: 'autopilot', on: false }]) host.onMsg('g', m);
  assert.equal(host.table?.started, false);
  assert.equal(host.table?.rounds, 4);
  host.lobbyDo((t) => { t.rounds = 6; });
  assert.equal(host.table?.rounds, 6);
});

test('somebody who watched gets a seat at the next lobby', () => {
  const room = new Room();
  const pages = [room.join('h', 'Ada', 'h')];
  for (const id of ['b1', 'b2', 'b3', 'b4', 'b5']) pages.push(room.join(id, id, 'h'));
  const host = pages[0];
  host.lobbyDo((t) => { t.rounds = 3; });
  host.startGame();
  assert.equal(host.table?.seatOf('b5'), -1);
  for (const p of pages.slice(0, 5)) p.act({ t: 'k', s: p.seat, i: 0 });
  for (let i = 0; i < 4000 && host.table?.g?.phase !== 'over'; i++) {
    const g = host.table?.g;
    if (!g?.pend) break;
    const owner = pages.find((p) => p.seat === g.pend?.seat);
    owner?.act(botAct(g, g.pend.seat, { rnd: () => 0.5, skill: 1 }));
  }
  assert.equal(host.table?.g?.phase, 'over');
  host.again();
  assert.ok((host.table?.seatOf('b5') ?? -1) >= 0);
});

test('a page that floods any message kind is cut off after its budget', () => {
  const { room, host } = setUp();
  const before = room.sent;
  for (let i = 0; i < 300; i++) host.onMsg('g', { t: 'claim', i: 0 });
  assert.ok(room.sent - before < 30 * 12, `sent ${room.sent - before}`);
});

test('a move is saved within the save delay, and a hidden page saves at once', async () => {
  const { room, host, guest } = setUp();
  playSome(host, guest, 6);
  const saver = new Saver(() => room.shared('h'), () => room.now);
  saver.flushNow(host.table);
  await new Promise((r) => setTimeout(r, 20));
  const first = (await listSaves(room.shared('g')))[0].meta.v;
  playSome(host, guest, 1);
  saver.flushNow(host.table);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal((await listSaves(room.shared('g')))[0].meta.v, host.table?.g?.v);
  assert.ok((host.table?.g?.v ?? 0) > first);
});

test('a takeover that finds an older copy says how many moves it missed', async () => {
  const { room, host, guest } = setUp();
  playSome(host, guest, 8);
  await new Saver(() => room.shared('h'), () => 1).flush(host.table!);
  const saved = host.table?.g?.v ?? 0;
  playSome(host, guest, 2);
  assert.ok((guest.view?.v ?? 0) > saved);
  room.pages.delete('h');
  guest.onLeave('h');
  guest.onHost('g');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(guest.table?.g?.v, saved);
  assert.ok(guest.lost > 0);
  assert.match(guest.lostNote, /behind/);
});

test('starting a table keeps the other saves, resuming moves the save, and saves are capped', async () => {
  const { room, host, guest } = setUp();
  playSome(host, guest, 6);
  const saver = new Saver(() => room.shared('h'), () => room.now);
  await saver.flush(host.table!);
  const old = (await listSaves(room.shared('g')))[0];
  const loaded = await loadSave(room.shared('g'), old);
  assert.ok(loaded);
  const fresh = new Room();
  fresh.store = room.store;
  const nh = fresh.join('h', 'Ada', 'h');
  nh.lobbyDo(() => undefined);
  assert.ok(nh.resumeTable(loaded.cfg, loaded.log, old.meta.tid));
  assert.notEqual(nh.table?.tid, old.meta.tid);
  await new Saver(() => fresh.shared('h'), () => fresh.now + 5).flush(nh.table!);
  const after = await listSaves(fresh.shared('g'));
  assert.equal(after.length, 1);
  assert.equal(after[0].meta.tid, nh.table?.tid);
  const saver2 = new Saver(() => room.shared('h'), () => room.now);
  await saver2.drop(nh.table!.tid);
  assert.equal((await listSaves(room.shared('g'))).length, 0);
});

test('only people who sat at a saved table may resume it', async () => {
  const { room, host, guest } = setUp();
  playSome(host, guest, 4);
  await new Saver(() => room.shared('h'), () => 1).flush(host.table!);
  const saved = (await listSaves(room.shared('zz')))[0];
  assert.equal(saved.mine, false);
  assert.equal(sat(saved, '', 'Ben'), true);
  assert.equal(sat(saved, '', 'Zed'), false);
  assert.equal(sat(saved, 'someone-else', 'Ben'), false);
  assert.equal(sat({ ...saved, mine: true }, 'x', 'Zed'), true);
});

test('a connected player who is slow for 90 seconds is played by a bot for that turn, and takes over by acting', () => {
  const { room, host, guest } = setUp();
  host.table!.autopilot = true;
  while (host.table?.g?.pend?.seat !== 1) playSome(host, guest, 1);
  const before = host.table?.g?.v ?? 0;
  room.now += SLOW_MS - 2000;
  host.tick();
  assert.equal(host.table?.g?.v, before);
  room.now += 3000;
  host.tick();
  assert.ok((host.table?.g?.v ?? 0) > before);
  host.table!.autopilot = false;
  while (host.table?.g?.pend?.seat !== 1) playSome(host, guest, 1);
  room.now += SLOW_MS + 5000;
  const still = host.table?.g?.v;
  host.tick();
  assert.equal(host.table?.g?.v, still);
});

test('somebody waiting can nudge the slow player, but only once in a while', () => {
  const { room, host, guest } = setUp();
  while (host.table?.g?.pend?.seat !== 1) playSome(host, guest, 1);
  host.nudge();
  assert.match(guest.nudgeLine(), /Ada is waiting for you/);
  guest.nudgedBy = '';
  host.nudge();
  assert.equal(guest.nudgeLine(), '');
  room.now += NUDGE_GAP_MS + 1;
  host.nudge();
  assert.match(guest.nudgeLine(), /Ada/);
});

test('a late joiner may take a bot seat between turns only when the host allows it', () => {
  const room = new Room();
  const host = room.join('h', 'Ada', 'h');
  host.lobbyDo((t) => { t.addBot(); t.rounds = 4; });
  host.startGame();
  host.act({ t: 'k', s: 0, i: 0 });
  room.now += 5000;
  host.tick();
  const late = room.join('l', 'Cy', 'h');
  host.table!.swap = false;
  late.claim(1);
  assert.equal(host.table?.seatOf('l'), -1);
  host.table!.swap = true;
  while (host.table?.g?.pend?.kind !== 'act') { room.now += 2000; host.tick(); }
  late.claim(1);
  assert.equal(host.table?.seatOf('l'), 1);
  assert.equal(host.table?.seats[1].bot, false);
  assert.equal(late.seat, 1);
});

test('the bot level and the swap setting are kept for the next game', () => {
  const room = new Room();
  const h2 = room.join('h', 'Ada', 'h');
  h2.lobbyDo((t) => { t.autopilot = true; t.level = 'hard'; t.swap = false; t.rounds = 4; t.addBot(); });
  h2.startGame();
  for (let i = 0; i < 4000 && h2.table?.g?.phase !== 'over'; i++) {
    const g = h2.table!.g!;
    if (g.pend && g.pend.seat === 0) h2.act(botAct(g, 0, { rnd: () => 0.5, skill: 1 }));
    room.now += 2000;
    h2.tick();
  }
  assert.equal(h2.table?.g?.phase, 'over');
  h2.again();
  assert.equal(h2.table?.level, 'hard');
  assert.equal(h2.table?.swap, false);
});

test('a hard bot picks a legal move and an easy bot too', () => {
  const { host, guest } = setUp();
  playSome(host, guest, 6);
  for (const level of ['easy', 'normal', 'hard'] as const) {
    const g = structuredClone(host.table!.g!);
    const a = levelAct(g, g.pend!.seat, level, () => 0.5);
    assert.equal(apply(g, a, g.pend!.seat), null);
  }
});

test('nobody takes the turn of a person who left until somebody at the table says so, and the seat is theirs again', () => {
  const { room, host, guest } = setUp();
  assert.equal(host.table!.autopilot, false, 'off unless the host asks for it');
  while (host.table?.g?.pend?.seat !== 1) playSome(host, guest, 1);
  host.cover(1);
  room.now += 5 * 60_000;
  host.tick();
  assert.equal(host.table?.g?.pend?.seat, 1, 'a person who is here keeps the turn, however long it takes');
  host.onLeave('g');
  const v = host.view?.v;
  for (let i = 0; i < 10; i++) { room.now += 60_000; host.tick(); }
  assert.equal(host.view?.v, v, 'and so does one who left');
  host.onMsg('nobody', { t: 'cover', i: 1 });
  room.now += 5000;
  host.tick();
  assert.equal(host.view?.v, v, 'only a person with a seat may say so');
  host.cover(1);
  room.now += 5000;
  host.tick();
  assert.ok((host.view?.v ?? 0) > (v ?? 0), 'then a bot plays on');
});
