import { mock } from 'node:test';

// Drives any Net, old or shared, through one fixed run of frames and writes down everything it did.

export type HandlerName = 'onSaved' | 'onStored' | 'onFrame' | 'onDown';

// What a game really uses: the handlers it passes and the storage calls it makes.
export interface Usage { handlers: HandlerName[]; load: boolean; save: boolean; store: boolean; filterFrames: boolean }

interface FakeNet {
  connect(): void;
  close(): void;
  send(to: string, dJson: string): boolean;
  setYield(on: boolean): void;
  load?(): boolean;
  save?(d: unknown): boolean;
  store?(frame: unknown): void;
  frame?(frame: unknown): void;
  status: string;
  rttMs: number;
  msgsIn: number;
  msgsOut: number;
  bytesIn: number;
  bytesOut: number;
  dropped: number;
  maxFrameOut: number;
}

type Make = (h: Record<string, unknown>, ws: (url: string) => unknown, clock: () => number) => FakeNet;

class Ws {
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly sink: string[], readonly n: number) {}
  send(d: string): void { this.sink.push(`ws${this.n} sent ${d.length > 200 ? `${d.slice(0, 60)}...(${d.length})` : d}`); }
  close(): void { this.onclose?.(); }
  feed(d: unknown): void { this.onmessage?.({ data: typeof d === 'string' ? d : JSON.stringify(d) }); }
}

const j = (v: unknown): string => JSON.stringify(v);

export function runScenario(make: Make, usage: Usage): string[] {
  const log: string[] = [];
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  try {
    phaseMain(make, usage, log);
    for (const reason of ['room_full', 'going_away', 'x'.repeat(40), '\ud83c\udf89'.repeat(20), 7, undefined]) phaseBye(make, usage, reason, log);
    phaseLostResume(make, usage, log);
    phaseNoResume(make, usage, log);
    phaseFactoryThrows(make, log);
  } finally {
    mock.timers.reset();
  }
  return log;
}

function build(make: Make, handlers: HandlerName[], filterFrames: boolean, log: string[]) {
  const sockets: Ws[] = [];
  let now = 0;
  const h: Record<string, unknown> = {
    onWelcome: (w: unknown) => log.push(`welcome ${j(w)}`),
    onJoin: (p: unknown) => log.push(`join ${j(p)}`),
    onLeave: (id: string) => log.push(`leave ${id}`),
    onHost: (id: string) => log.push(`host ${id}`),
    onMsg: (from: string, d: unknown) => log.push(`msg ${from} ${j(d)}`),
    onStatus: (s: string, d: string) => log.push(`status ${s} ${d}`),
  };
  const optional: Record<HandlerName, unknown> = {
    onSaved: (d: unknown) => log.push(`saved ${j(d).slice(0, 60)}...${j(d).length}`),
    onStored: (ok: boolean) => log.push(`stored ${ok}`),
    onFrame: (o: { t?: unknown }) => { if (!filterFrames || o.t === 'welcome' || o.t === 'store') log.push(`frame ${j(o).slice(0, 80)}`); },
    onDown: () => log.push('down'),
  };
  for (const name of handlers) h[name] = optional[name];
  const net = make(h, (url) => { const w = new Ws(log, sockets.length); sockets.push(w); log.push(`open ${url}`); return w; }, () => now);
  const step = (ms: number): void => { now += ms; mock.timers.tick(ms); };
  return { net, sockets, step, setNow: (n: number) => { now = n; }, skip: (ms: number) => { now += ms; } };
}

function stats(net: FakeNet, log: string[]): void {
  log.push(`stats ${net.status} rtt=${net.rttMs} in=${net.msgsIn}/${net.bytesIn} out=${net.msgsOut}/${net.bytesOut} dropped=${net.dropped} max=${net.maxFrameOut}`);
}

const PEERS = [
  { id: 'me', name: 'Ada', member: 'm-ada' },
  { id: 'p2', name: 'Bea' },
  { id: 'p3', name: 'N'.repeat(100) },
  { id: 'p4', name: '\ud83c\udf89'.repeat(50) },
  { id: 'p5', name: 'x\ud83dy' },
  { id: 'p6', name: 'M', member: 'z'.repeat(129) },
  { id: 'p7', name: 'M', member: 'z'.repeat(128) },
  { id: 'p8', name: 'M', member: 7 },
  { id: '', name: 'bad' },
  { id: 'p'.repeat(65), name: 'long id' },
  'junk',
  { id: 'p9', name: 5, member: '' },
];

function phaseMain(make: Make, usage: Usage, log: string[]): void {
  log.push('== main');
  const { net, sockets, step, skip } = build(make, usage.handlers, usage.filterFrames, log);
  net.connect();
  const a = sockets[0];
  a.onopen?.();
  log.push(`send before welcome ${net.send('p2', '1')}`);
  for (const junk of ['not json', '[1,2]', '"str"', 'null', '{"t":"nope"}', 42 as unknown]) a.feed(junk);
  a.feed({ t: 'welcome', v: 1, you: 'me', host: 'me', peers: new Array(65).fill({ id: 'q', name: 'Q' }) });
  a.feed({ t: 'welcome', v: 1, you: 'me', host: 'me', peers: PEERS, resume: 'RES', max_players: 99 });
  a.feed({ t: 'welcome', v: 1, you: 'me', host: 'me', peers: [], max_players: 3, resume: 'R'.repeat(300) });
  a.feed({ t: 'welcome', v: 1, you: 'me', host: 'me', peers: [], max_players: 0.5 });
  a.feed({ t: 'welcome', v: 1, you: 'me', host: 'me', peers: [] });
  stats(net, log);
  for (const p of PEERS) a.feed({ t: 'join', peer: p });
  a.feed({ t: 'join' });
  a.feed({ t: 'leave', id: 'p2' });
  a.feed({ t: 'leave', id: '' });
  a.feed({ t: 'host', id: 'p3' });
  a.feed({ t: 'host' });
  a.feed({ t: 'msg', from: 'p2', d: { k: 1 } });
  a.feed({ t: 'msg', d: 1 });
  a.feed({ t: 'msg', from: 'p2', d: 'y'.repeat(8100) });
  a.feed({ t: 'msg', from: 'p2', d: 'y'.repeat(8000) });
  a.feed({ t: 'saved', d: { coins: 3 } });
  a.feed({ t: 'stored', ok: true });
  a.feed({ t: 'stored', ok: 'yes' });
  a.feed({ t: 'store', id: 1, ok: true });
  a.feed({ t: 'other', n: 1 });
  a.feed(`{"t":"saved","d":"${'z'.repeat(70 * 1024)}"}`);
  a.feed(`{"t":"saved","d":"${'z'.repeat(300 * 1024)}"}`);
  a.feed('{"t":"pong","n":999}');
  stats(net, log);

  log.push(`send ${net.send('p2', '{"a":1}')}`);
  log.push(`send big ${net.send('p2', j('x'.repeat(4000)))}`);
  log.push(`send wide ${net.send('p2', j('\u00e9'.repeat(2010)))}`);
  log.push(`send edge ${net.send('p2', j('x'.repeat(4032 - 29)))}`);
  log.push(`send edge+1 ${net.send('p2', j('x'.repeat(4032 - 28)))}`);
  if (usage.load) log.push(`load ${net.load!()}`);
  if (usage.save) log.push(`save ${net.save!({ a: 1 })}`);
  if (usage.store) storeCall(net, 7, log);
  net.setYield(true);
  net.setYield(true);
  net.setYield(false);
  stats(net, log);

  let sent = 0;
  for (let i = 0; i < 100; i++) if (net.send('p2', String(i))) sent++;
  log.push(`burst accepted ${sent}`);
  if (usage.store) storeCall(net, 8, log);
  step(1000);
  sent = 0;
  for (let i = 0; i < 100; i++) if (net.send('p2', String(i))) sent++;
  log.push(`after a second ${sent}`);
  stats(net, log);

  step(2000);
  a.feed({ t: 'pong', n: 1 });
  step(2000);
  a.feed({ t: 'pong', n: 2 });
  a.feed({ t: 'pong', n: 2 });
  for (let i = 0; i < 12; i++) step(2000);
  a.feed({ t: 'pong', n: 3 });
  a.feed({ t: 'pong', n: 12 });
  stats(net, log);

  net.setYield(true);
  a.close();
  stats(net, log);
  step(1000);
  const b = sockets[1];
  b.onopen?.();
  b.feed({ t: 'welcome', v: 1, you: 'me', host: 'p3', peers: [{ id: 'me', name: 'Ada' }] });
  stats(net, log);
  b.close();
  step(1000);
  sockets[2].onopen?.();
  // The clock moves but no timer runs, so the silent resumed socket is not given up on by the answer timeout.
  step(9000);
  skip(21000);
  a.close();
  sockets[2].close();
  step(1000);
  stats(net, log);
  net.close();
  step(5000);
  stats(net, log);
}

function storeCall(net: FakeNet, id: number, log: string[]): void {
  try {
    (net.store ?? net.frame)!.call(net, { t: 'store', id, op: 'get' });
    log.push('store ok');
  } catch {
    log.push('store threw');
  }
}

function phaseBye(make: Make, usage: Usage, reason: unknown, log: string[]): void {
  log.push(`== bye ${j(reason)}`);
  const { net, sockets } = build(make, usage.handlers, usage.filterFrames, log);
  net.connect();
  sockets[0].onopen?.();
  sockets[0].feed({ t: 'welcome', v: 1, you: 'me', host: 'me', peers: [], resume: 'RES' });
  sockets[0].feed({ t: 'bye', reason });
  stats(net, log);
  net.close();
}

function phaseLostResume(make: Make, usage: Usage, log: string[]): void {
  log.push('== lost resume');
  const { net, sockets, step, setNow } = build(make, usage.handlers, usage.filterFrames, log);
  net.connect();
  sockets[0].onopen?.();
  sockets[0].feed({ t: 'welcome', v: 1, you: 'me', host: 'me', peers: [], resume: 'RES' });
  sockets[0].close();
  setNow(29000);
  step(1000);
  sockets[1].onopen?.();
  sockets[1].close();
  stats(net, log);
  net.close();
}

function phaseNoResume(make: Make, usage: Usage, log: string[]): void {
  log.push('== no resume');
  const { net, sockets, step } = build(make, usage.handlers, usage.filterFrames, log);
  net.connect();
  sockets[0].onopen?.();
  sockets[0].close();
  for (const next of [1, 2]) {
    step(1000);
    sockets[next].close();
  }
  stats(net, log);
  net.close();
}

function phaseFactoryThrows(make: Make, log: string[]): void {
  log.push('== factory throws');
  const net = make({
    onWelcome: () => undefined, onJoin: () => undefined, onLeave: () => undefined, onHost: () => undefined, onMsg: () => undefined,
    onStatus: (s: string, d: string) => log.push(`status ${s} ${d}`),
  }, () => { throw new Error('no'); }, () => 0);
  net.connect();
  stats(net, log);
  net.close();
}
