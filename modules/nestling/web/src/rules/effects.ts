import { BIRDS } from '../data/index.ts';
import { note, draw1, refillPantry, reveal, type Game, type Job } from './state.ts';
import { FOODS, HABS, SLOTS, type Cond, type EvName, type Food, type Fx, type Hab, type Size } from './types.ts';

export interface Ev { n: EvName; s: number; hab?: Hab; size?: Size; food?: Food[]; b?: [number, number] }

export const defAt = (g: Game, s: number, h: number, i: number) => {
  const b = g.seats[s].board[h]?.[i];
  return b ? BIRDS[b.c] : null;
};

export const room = (g: Game, s: number, h: number, i: number): number => {
  const b = g.seats[s].board[h]?.[i];
  return b ? Math.max(0, BIRDS[b.c].cap - b.eggs) : 0;
};

export const enc = (h: number, i: number): number => h * SLOTS + i;
export const dec = (n: number): [number, number] => [Math.floor(n / SLOTS), n % SLOTS];

function listens(g: Game, e: Ev, seat: number, h: number, i: number): Fx[] | null {
  const ab = defAt(g, seat, h, i)?.ab;
  if (!ab || ab.on !== e.n) return null;
  if (e.n === 'welcome' && seat === e.s && e.b?.[0] === h && e.b[1] === i) return null;
  if (e.n === 'play') return seat === e.s && e.b?.[0] === h && e.b[1] === i ? ab.fx : null;
  const who = ab.who ?? 'me';
  if (who === 'me' && seat !== e.s) return null;
  if (who === 'other' && seat === e.s) return null;
  if (ab.hab && ab.hab !== e.hab) return null;
  if (ab.size && ab.size !== e.size) return null;
  if (ab.food && !e.food?.includes(ab.food)) return null;
  if (ab.self && !(e.b?.[0] === h && e.b[1] === i)) return null;
  return ab.fx;
}

// Every bird that reacts to an event queues its effects, the acting player's birds first.
export function emit(g: Game, e: Ev): void {
  const n = g.seats.length;
  for (let k = 0; k < n; k++) {
    const seat = (e.s + k) % n;
    g.seats[seat].board.forEach((row, h) => row.forEach((_, i) => {
      const key = `${seat}.${h}.${i}`;
      if (g.fired.includes(key)) return;
      const fx = listens(g, e, seat, h, i);
      if (!fx) return;
      g.fired.push(key);
      if (g.dusk < 0) g.best[g.active] = Math.max(g.best[g.active] ?? 0, g.fired.length);
      note(g, 't', seat, h, i);
      for (const f of fx) g.sp.push({ o: seat, b: [h, i], fx: f });
    }));
  }
}

export function condHolds(g: Game, c: Cond, job: Job): boolean {
  const seat = g.seats[job.o];
  switch (c.c) {
    case 'row': return seat.board[HABS.indexOf(c.hab)].length >= c.min;
    case 'eggs': return job.b ? (seat.board[job.b[0]][job.b[1]]?.eggs ?? 0) >= c.min : false;
    case 'hand': return seat.hand.length >= c.min;
    case 'birds': return seat.board.reduce((x, r) => x + r.length, 0) >= c.min;
    case 'food': return FOODS.reduce((x, f) => x + seat.food[f], 0) >= c.min;
  }
}

export function eggTargets(g: Game, job: Job, at: 'self' | 'row' | 'any' | 'sweep'): number[] {
  const seat = job.o;
  const out: number[] = [];
  const place = job.b;
  const rows = at === 'any' || !place ? HABS.map((_, h) => h) : [place[0]];
  for (const h of rows) {
    g.seats[seat].board[h].forEach((_, i) => {
      if (at === 'self' && place && !(place[0] === h && place[1] === i)) return;
      if (room(g, seat, h, i) > 0) out.push(enc(h, i));
    });
  }
  return out;
}

export function putEgg(g: Game, s: number, h: number, i: number): boolean {
  if (room(g, s, h, i) < 1) return false;
  g.seats[s].board[h][i].eggs++;
  note(g, 'e', s, h, i);
  emit(g, { n: 'egg', s, hab: HABS[h], b: [h, i] });
  return true;
}

export function takeToken(g: Game, s: number, idx: number): void {
  const f = g.pantry.splice(idx, 1)[0];
  g.seats[s].food[f]++;
  note(g, 'f', s, FOODS.indexOf(f), 1);
  refillPantry(g);
}

export function pay(g: Game, s: number, f: Food): void {
  g.seats[s].food[f]--;
  g.bag.push(f);
}

const spawn = (g: Game, job: Job, fx: Fx, noEcho = job.noEcho): void => {
  g.sp.push({ o: job.o, b: job.b, fx, noEcho });
};

function execFood(g: Game, job: Job, fx: Extract<Fx, { k: 'food' }>): boolean {
  if (fx.of !== 'any') {
    g.seats[job.o].food[fx.of] += fx.n;
    note(g, 'f', job.o, FOODS.indexOf(fx.of), fx.n);
    return true;
  }
  if (fx.n > 1) {
    for (let i = 0; i < fx.n; i++) spawn(g, job, { k: 'food', of: 'any', n: 1 });
    return true;
  }
  g.pend = { seat: job.o, kind: 'food', opts: FOODS.map((_, i) => i), job };
  return false;
}

function execTake(g: Game, job: Job, n: number): boolean {
  if (n > 1) {
    for (let i = 0; i < n; i++) spawn(g, job, { k: 'take', n: 1 });
    return true;
  }
  const firsts = g.pantry.map((f, i) => (g.pantry.indexOf(f) === i ? i : -1)).filter((i) => i >= 0);
  if (firsts.length === 0) return true;
  if (firsts.length === 1) {
    takeToken(g, job.o, firsts[0]);
    return true;
  }
  g.pend = { seat: job.o, kind: 'pantry', opts: firsts, job };
  return false;
}

function execEgg(g: Game, job: Job, fx: Extract<Fx, { k: 'egg' }>): boolean {
  if (fx.at === 'sweep') {
    for (const t of eggTargets(g, job, 'row')) {
      const [h, i] = dec(t);
      putEgg(g, job.o, h, i);
    }
    return true;
  }
  if (fx.n > 1) {
    for (let i = 0; i < fx.n; i++) spawn(g, job, { k: 'egg', n: 1, at: fx.at });
    return true;
  }
  const opts = eggTargets(g, job, job.b ? fx.at : 'any');
  if (opts.length === 0) return true;
  if (opts.length === 1) {
    putEgg(g, job.o, ...dec(opts[0]));
    return true;
  }
  g.pend = { seat: job.o, kind: 'egg', opts, job };
  return false;
}

export function drawCards(g: Game, s: number, n: number): number {
  let got = 0;
  for (let i = 0; i < n; i++) {
    const c = draw1(g);
    if (c === null) break;
    g.seats[s].hand.push(c);
    got++;
  }
  if (got) note(g, 'd', s, got);
  return got;
}

function execSwap(g: Game, job: Job, fx: Extract<Fx, { k: 'swap' }>): boolean {
  const seat = g.seats[job.o];
  const have = fx.give === 'any' ? FOODS.reduce((x, f) => x + seat.food[f], 0) : seat.food[fx.give];
  if (have < 1) return true;
  g.pend = { seat: job.o, kind: 'yn', opts: [1, 0], job };
  return false;
}

function execEcho(g: Game, job: Job): boolean {
  if (!job.b || job.noEcho) return true;
  const left = defAt(g, job.o, job.b[0], job.b[1] - 1);
  if (!left?.ab) return true;
  for (const f of left.ab.fx) if (f.k !== 'echo') g.sp.push({ o: job.o, b: [job.b[0], job.b[1] - 1], fx: f, noEcho: true });
  return true;
}

// Runs one effect. False means the player has to answer first, and the job waits in g.pend.
export function exec(g: Game, job: Job): boolean {
  const fx = job.fx;
  const seat = g.seats[job.o];
  switch (fx.k) {
    case 'food': return execFood(g, job, fx);
    case 'take': return execTake(g, job, fx.n);
    case 'egg': return execEgg(g, job, fx);
    case 'draw': drawCards(g, job.o, fx.n); return true;
    case 'pts': seat.bonus += fx.n; note(g, 'p', job.o, fx.n); return true;
    case 'echo': return execEcho(g, job);
    case 'swap': return execSwap(g, job, fx);
    case 'sell':
      if (seat.hand.length === 0) return true;
      g.pend = { seat: job.o, kind: 'card', opts: seat.hand.map((_, i) => i), job };
      return false;
    case 'all':
      for (let k = 0; k < g.seats.length; k++) g.sp.push({ o: (job.o + k) % g.seats.length, b: null, fx: fx.fx });
      return true;
    case 'if':
      if (condHolds(g, fx.c, job)) for (const f of fx.does) spawn(g, job, f);
      return true;
    case 'extra': g.extra = !g.bonusTurn; return true;
  }
}

// Applies the player's answer to the waiting job.
export function resolve(g: Game, choice: number): void {
  const p = g.pend;
  if (!p?.job) return;
  const job = p.job;
  g.pend = null;
  if (p.kind === 'food') {
    if (p.pay) {
      pay(g, job.o, FOODS[choice]);
      if (job.fx.k === 'swap') spawn(g, job, job.fx.get);
    } else {
      g.seats[job.o].food[FOODS[choice]]++;
      note(g, 'f', job.o, choice, 1);
    }
  } else if (p.kind === 'pantry') takeToken(g, job.o, choice);
  else if (p.kind === 'egg') putEgg(g, job.o, ...dec(choice));
  else if (p.kind === 'yn') swapAnswer(g, job, choice);
  else if (p.kind === 'card') sellAnswer(g, job, choice);
}

function swapAnswer(g: Game, job: Job, yes: number): void {
  if (!yes || job.fx.k !== 'swap') return;
  const seat = g.seats[job.o];
  const give = job.fx.give;
  if (give !== 'any') {
    pay(g, job.o, give);
    spawn(g, job, job.fx.get);
    return;
  }
  const kinds = FOODS.map((f, i) => (seat.food[f] > 0 ? i : -1)).filter((i) => i >= 0);
  if (kinds.length === 1) {
    pay(g, job.o, FOODS[kinds[0]]);
    spawn(g, job, job.fx.get);
    return;
  }
  g.pend = { seat: job.o, kind: 'food', opts: kinds, pay: true, job };
}

function sellAnswer(g: Game, job: Job, idx: number): void {
  if (idx < 0 || job.fx.k !== 'sell') return;
  const [c] = g.seats[job.o].hand.splice(idx, 1);
  g.discard.push(c);
  reveal(g);
  note(g, 'x', job.o, 1);
  spawn(g, job, job.fx.get);
}

// Runs queued effects until one needs an answer or the queue is empty.
export function run(g: Game): void {
  while (!g.pend) {
    if (g.sp.length) {
      g.q.unshift(...g.sp);
      g.sp = [];
    }
    const job = g.q.shift();
    if (!job) return;
    if (!exec(g, job)) return;
  }
}
