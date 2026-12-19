import { BIRDS } from '../data/index.ts';
import { PRIVATE } from '../data/season.ts';
import { actionSize, costTotal, defaultPay, welcomeCost } from './bonus.ts';
import { dec } from './effects.ts';
import type { Act } from './game.ts';
import { mods, type Game, type Seat } from './state.ts';
import { FOODS, HABS, type BirdDef, type Fx } from './types.ts';

// skill 1 is the Normal bot; lower is blurrier. Hard is played by hardbot.ts on top of this one.
export interface BotOpts { rnd: () => number; skill: number }

const NOISE = 60;

export function topOptions(g: Game, seat: number, bot: BotOpts, n: number): Act[] {
  const options = actOptions(g, seat, bot);
  options.sort((a, b) => b.value - a.value);
  return options.slice(0, n).map((o) => o.act);
}

const FX_VALUE: Record<string, number> = { food: 0.7, take: 0.8, egg: 1, draw: 0.8, pts: 1, echo: 1, swap: 0.5, sell: 0.4, all: 0.5, if: 0.6, extra: 2 };

function fxValue(f: Fx): number {
  const v = FX_VALUE[f.k] ?? 0.5;
  if (f.k === 'if') return f.does.reduce((a, x) => a + fxValue(x), 0) * 0.5;
  if (f.k === 'swap' || f.k === 'sell' || f.k === 'all') return fxValue(f.k === 'all' ? f.fx : f.get) * 0.7;
  if ('n' in f) return v * f.n;
  return v;
}

const FREQ: Record<string, number> = { play: 1, forage: 3.2, welcome: 3, nest: 2.4, study: 2.4, egg: 3, dusk: 3 };

export function abilityValue(d: BirdDef, turnsLeft: number): number {
  if (!d.ab) return d.end ? 2 : 0;
  const scale = Math.min(1, turnsLeft / 10);
  const per = d.ab.fx.reduce((a, f) => a + fxValue(f), 0);
  let freq = d.ab.on === 'play' ? 1 : (FREQ[d.ab.on] ?? 2) * scale;
  if (d.ab.food || d.ab.hab || d.ab.size) freq *= 0.65;
  if (d.ab.who === 'other') freq *= 1.2;
  return per * freq;
}

const turnsLeft = (g: Game): number => {
  const per = g.seats[0].turns;
  return per + (g.rounds - g.round - 1) * 4.5;
};

function privBias(s: Seat, d: BirdDef): number {
  const def = PRIVATE.find((p) => p.id === s.goal);
  if (!def) return 0;
  const big = d.size === 'L' && def.id === 'giants';
  const small = d.size === 'S' && def.id === 'tiny';
  return big || small ? 1.5 : 0;
}

interface Option { act: Act; value: number }

function welcomeOptions(g: Game, seat: number, bot: BotOpts): Option[] {
  const s = g.seats[seat];
  const out: Option[] = [];
  const left = turnsLeft(g);
  for (const c of s.hand) {
    const d = BIRDS[c];
    for (const hab of d.habs) {
      const h = HABS.indexOf(hab);
      if (s.board[h].length >= 4) continue;
      const cost = welcomeCost(d, s.board, mods(g), s.disc, hab);
      const pay = defaultPay(cost, s.food);
      if (!pay) continue;
      const rowBonus = s.board[h].length === 1 || s.board[h].length === 3 ? 0.8 : 0;
      const v = d.pts + abilityValue(d, left) + d.cap * 0.25 + privBias(s, d) + rowBonus - costTotal(cost) * 0.45;
      out.push({ act: { t: 'w', c, h, pay }, value: v * (0.9 + bot.rnd() * 0.2) + 0.3 });
    }
  }
  return out;
}

function needs(s: Seat): number[] {
  const need = FOODS.map(() => 0);
  const scored = s.hand.map((c) => BIRDS[c]).sort((a, b) => b.pts - a.pts).slice(0, 2);
  for (const d of scored) FOODS.forEach((f, i) => { need[i] += Math.max(0, (d.cost[f] ?? 0) - s.food[f]); });
  return need;
}

function foragePick(g: Game, s: Seat, n: number): number[] {
  const need = needs(s);
  const idx = g.pantry.map((_, i) => i);
  const rank = (i: number): number => need[FOODS.indexOf(g.pantry[i])] * 2 - s.food[g.pantry[i]] * 0.3;
  idx.sort((a, b) => rank(b) - rank(a));
  return idx.slice(0, n);
}

function nestPick(s: Seat, n: number): number[] {
  const spots: Array<{ t: number; room: number; pts: number }> = [];
  s.board.forEach((row, h) => row.forEach((b, i) => {
    const d = BIRDS[b.c];
    for (let k = b.eggs; k < d.cap; k++) spots.push({ t: h * 4 + i, room: d.cap - b.eggs, pts: d.ab ? 1 : 0 });
  }));
  spots.sort((a, b) => a.room - b.room || b.pts - a.pts);
  return spots.slice(0, n).map((x) => x.t);
}

function actOptions(g: Game, seat: number, bot: BotOpts): Option[] {
  const s = g.seats[seat];
  const m = mods(g);
  const left = turnsLeft(g);
  const late = Math.min(1, left / 7);
  const out = welcomeOptions(g, seat, bot);
  const nForage = Math.min(actionSize('forage', s.board, m), g.pantry.length);
  const needTotal = needs(s).reduce((a, b) => a + b, 0);
  const forageV = nForage * (0.55 + Math.min(0.6, needTotal * 0.15)) * late;
  out.push({ act: { t: 'f', p: foragePick(g, s, nForage) }, value: forageV * (0.85 + bot.rnd() * 0.3) + 0.2 });
  const eggs = nestPick(s, actionSize('nest', s.board, m));
  if (eggs.length > 0) {
    const tail = eggs.length >= 1 ? 0.2 : 0;
    out.push({ act: { t: 'n', e: eggs }, value: eggs.length * 1.0 * (0.85 + bot.rnd() * 0.3) + tail });
  }
  const nStudy = Math.min(actionSize('study', s.board, m), g.deck.length + g.display.length);
  if (nStudy > 0) {
    const d = studyPick(g, nStudy);
    const handPenalty = Math.max(0, s.hand.length - 4) * 0.5;
    const value = (nStudy * 0.75 * (s.hand.length < 3 ? 1.7 : 1) - handPenalty) * late * (0.85 + bot.rnd() * 0.3);
    out.push({ act: { t: 's', d }, value: s.hand.length > 8 ? -1 : value });
  }
  return out;
}

function studyPick(g: Game, n: number): number[] {
  const order = g.display.map((c, i) => ({ i, v: BIRDS[c].pts + (BIRDS[c].ab ? 1.5 : 0) - costTotal(BIRDS[c].cost) * 0.3 })).sort((a, b) => b.v - a.v);
  const picks: number[] = [];
  for (const o of order) if (picks.length < n && o.v > 2.4) picks.push(o.i);
  const blind = g.deck.length + g.discard.length;
  for (let k = 0; picks.length < n && k < blind; k++) picks.push(-1);
  for (const o of order) if (picks.length < n && !picks.includes(o.i)) picks.push(o.i);
  return picks.slice(0, n);
}

function chooseFood(s: Seat, opts: number[]): number {
  const need = needs(s);
  return opts.slice().sort((a, b) => need[b] * 2 - s.food[FOODS[b]] - (need[a] * 2 - s.food[FOODS[a]]))[0];
}

export function botAct(g: Game, seat: number, bot: BotOpts): Act {
  const p = g.pend;
  const s = g.seats[seat];
  if (!p) throw new Error('nothing to decide');
  if (p.kind === 'keep') return { t: 'k', s: seat, i: 0 };
  if (p.kind === 'food') return { t: 'c', v: p.pay ? p.opts.slice().sort((a, b) => s.food[FOODS[b]] - s.food[FOODS[a]])[0] : chooseFood(s, p.opts) };
  if (p.kind === 'pantry') return { t: 'c', v: p.opts.slice().sort((a, b) => needs(s)[FOODS.indexOf(g.pantry[b])] - needs(s)[FOODS.indexOf(g.pantry[a])])[0] };
  if (p.kind === 'egg') {
    const best = p.opts.slice().sort((a, b) => {
      const [ha, ia] = dec(a);
      const [hb, ib] = dec(b);
      const ra = BIRDS[s.board[ha][ia].c].cap - s.board[ha][ia].eggs;
      const rb = BIRDS[s.board[hb][ib].c].cap - s.board[hb][ib].eggs;
      return ra - rb;
    })[0];
    return { t: 'c', v: best };
  }
  if (p.kind === 'yn') return { t: 'c', v: FOODS.reduce((n, f) => n + s.food[f], 0) > 3 ? 1 : 0 };
  if (p.kind === 'card') {
    if (s.hand.length <= 4) return { t: 'c', v: -1 };
    const worst = s.hand.map((c, i) => ({ i, v: BIRDS[c].pts })).sort((a, b) => a.v - b.v)[0];
    return { t: 'c', v: worst.i };
  }
  const options = actOptions(g, seat, bot);
  if (bot.skill < 1) for (const o of options) o.value += (bot.rnd() - 0.5) * (1 - bot.skill) * NOISE;
  options.sort((a, b) => b.value - a.value);
  return options[0].act;
}
