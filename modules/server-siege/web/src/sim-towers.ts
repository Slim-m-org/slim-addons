import { posAt } from './levels.ts';
import type { Sim } from './sim.ts';
import { EV_BOOM, EV_GRILL, EV_GROAN, EV_HAMMER, EV_LAND, EV_LOB, EV_MINE, EV_BAN, EV_PULSE, EV_THROW, EV_ZAP, TGT_CLOSE, TGT_FIRST, TGT_LAST, TGT_STRONG } from './sim-types.ts';
import type { Enemy, Tower } from './sim-types.ts';
import { ENEMIES } from './content.ts';

const STINK_STACK = 0.6;
// An enemy that was just shoved back cannot be shoved again for this long, so a row of gigachads does not hold the road shut.
const KNOCK_COOL = 1.5;
// A mine hits harder the more enemies are bunched on it: stacked waves are what the tinkerer is for.
const CROWD_BONUS = 0.3;
const CROWD_MAX = 1.5;
const q = (n: number): number => Math.round(n * 10);
const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);

export function inRange(s: Sim, x: number, y: number, range: number, air: boolean): Enemy[] {
  const out: Enemy[] = [];
  for (const e of s.enemies) if (!e.dead && (air || !ENEMIES[e.type].air) && Math.hypot(e.x - x, e.y - y) <= range) out.push(e);
  return out;
}

export function pick(list: Enemy[], mode: number, from: { x: number; y: number }): Enemy | null {
  let best: Enemy | null = null;
  let bestV = 0;
  for (const e of list) {
    let v = 0;
    if (mode === TGT_FIRST) v = e.s;
    else if (mode === TGT_LAST) v = -e.s;
    else if (mode === TGT_STRONG) v = e.hp;
    else if (mode === TGT_CLOSE) v = -dist(e, from);
    if (!best || v > bestV) { best = e; bestV = v; }
  }
  return best;
}

function lobAt(s: Sim, t: Tower, e: Enemy, spread: number): void {
  const st = t.st;
  const r = s.routeOf(e);
  const p = posAt(r, e.s + e.v * st.fly);
  const ox = spread > 0 ? (s.rng() - 0.5) * 1.4 : 0;
  const oy = spread > 0 ? (s.rng() - 0.5) * 1.4 : 0;
  const x = p.x + ox;
  const y = p.y + oy;
  const variant = t.b > t.a ? 1 : t.a > t.b ? 0 : t.throws % 2;
  t.throws++;
  const zone = st.linger > 0 ? { x, y, r: st.zrad, t: st.linger, dps: st.zdps * t.dmgMul, slow: st.slow, slowT: 0.35, slot: t.slot, burn: 0, kind: t.kind } : null;
  s.lobs.push({ x, y, t: st.fly, tid: t.id, slot: t.slot, dmg: st.dmg * t.dmgMul, rad: st.rad, stun: st.stunT, zone, variant });
  s.emit([EV_LOB, t.id, q(x), q(y), Math.round(st.fly * 1000), variant, Math.round(st.linger * 1000), q(st.rad)]);
}

function land(s: Sim, i: number): void {
  const l = s.lobs[i];
  for (const e of inRange(s, l.x, l.y, l.rad, false)) {
    s.hurt(e, l.dmg, l.slot, false, -1, 1);
    if (!e.dead && l.stun > 0) s.stunEnemy(e, l.stun);
    if (!e.dead && l.zone) s.slowEnemy(e, l.zone.slow, 0.6);
  }
  if (l.zone) s.zones.push(l.zone);
  s.emit([EV_LAND, q(l.x), q(l.y), q(l.rad), l.variant, l.zone ? Math.round(l.zone.t * 1000) : 0]);
}

function stepLobs(s: Sim, dt: number): void {
  for (let i = s.lobs.length - 1; i >= 0; i--) {
    s.lobs[i].t -= dt;
    if (s.lobs[i].t > 0) continue;
    land(s, i);
    s.lobs.splice(i, 1);
  }
}

function stepZones(s: Sim, dt: number): void {
  for (let i = s.zones.length - 1; i >= 0; i--) {
    const z = s.zones[i];
    z.t -= dt;
    if (z.t <= 0) { s.zones.splice(i, 1); continue; }
    for (const e of inRange(s, z.x, z.y, z.r, false)) {
      s.hurt(e, z.dps * dt, z.slot, true, -1, z.kind);
      if (!e.dead) {
        s.slowEnemy(e, z.slow, z.slowT);
        if (z.burn > 0) { e.burnT = 1.5; e.burnDps = z.dps * 0.35; }
      }
    }
  }
}

function stepMines(s: Sim): void {
  for (let i = s.mines.length - 1; i >= 0; i--) {
    const m = s.mines[i];
    if (!inRange(s, m.x, m.y, 0.6, false).length) continue;
    const hit = inRange(s, m.x, m.y, m.rad, false);
    const crowd = 1 + Math.min(CROWD_MAX, CROWD_BONUS * (hit.length - 1));
    for (const e of hit) {
      s.hurt(e, m.dmg * crowd, m.slot, false, -1, 7);
      if (!e.dead) { s.stunEnemy(e, m.stun); s.slowEnemy(e, m.slow, m.slowT); }
    }
    s.emit([EV_BOOM, m.id, q(m.x), q(m.y), q(m.rad)]);
    s.mines.splice(i, 1);
  }
}

function layMine(s: Sim, t: Tower): boolean {
  const spots: Array<{ x: number; y: number }> = [];
  for (const r of s.level.routes) {
    for (let d = 0.5; d < r.len; d += 0.45) {
      const p = posAt(r, d);
      if (Math.hypot(p.x - t.x, p.y - t.y) > t.st.range) continue;
      if (s.mines.some((m) => Math.hypot(m.x - p.x, m.y - p.y) < 0.7)) continue;
      spots.push(p);
    }
  }
  if (!spots.length) return false;
  const bunched = (p: { x: number; y: number }): number => s.enemies.filter((e) => !e.dead && Math.hypot(e.x - p.x, e.y - p.y) < 1.8).length;
  const scored = spots.map((p) => ({ p, v: bunched(p) + s.rng() * 0.9 }));
  const p = scored.reduce((a, b) => (b.v > a.v ? b : a), scored[0]).p;
  const st = t.st;
  putMine(s, t, p.x, p.y);
  s.emit([EV_MINE, s.nextId - 1, q(p.x), q(p.y)]);
  return true;
}

export function putMine(s: Sim, t: Tower, x: number, y: number): void {
  const st = t.st;
  s.mines.push({ id: s.nextId++, x, y, tid: t.id, slot: t.slot, rad: st.rad, dmg: st.dmg * t.dmgMul, stun: st.stunT, slow: st.slow, slowT: st.slowT });
}

function chain(s: Sim, t: Tower, first: Enemy): void {
  const st = t.st;
  const hit = new Set<Enemy>([first]);
  const pts: number[] = [q(first.x), q(first.y)];
  let cur = first;
  s.hurt(first, st.dmg * t.dmgMul, t.slot, true, 4, 4);
  const touch = (e: Enemy): void => {
    if (e.dead) return;
    if (st.stunT > 0) s.stunEnemy(e, st.stunT);
    if (st.shred > 0) { e.shredF = Math.max(e.shredF, st.shred); e.shredT = st.shredT; }
  };
  touch(first);
  for (let k = 0; k < st.chain; k++) {
    let best: Enemy | null = null;
    let bd = st.chainR;
    for (const e of s.enemies) {
      if (e.dead || hit.has(e)) continue;
      const d = dist(e, cur);
      if (d < bd) { best = e; bd = d; }
    }
    if (!best) break;
    hit.add(best);
    pts.push(q(best.x), q(best.y));
    s.hurt(best, st.dmg * t.dmgMul * 0.85 ** (hit.size - 1), t.slot, true, 4, 4);
    touch(best);
    cur = best;
  }
  s.emit([EV_ZAP, t.id, ...pts]);
}

function pulse(s: Sim, t: Tower): void {
  const st = t.st;
  let thrown = 0;
  for (const e of inRange(s, t.x, t.y, st.rad, true)) {
    if (!ENEMIES[e.type].air && thrown < 6) { thrown++; s.emit([EV_THROW, e.type, q(e.x), q(e.y)]); }
    s.hurt(e, st.dmg * t.dmgMul, t.slot, false, 2, 2);
    if (e.dead) continue;
    s.stunEnemy(e, st.stunT);
    if (!ENEMIES[e.type].air && st.knock > 0 && !(e.knockCool > 0)) {
      e.s = Math.max(0, e.s - st.knock * (ENEMIES[e.type].boss ? 0.4 : 1));
      e.knockCool = KNOCK_COOL;
    }
  }
  s.emit([EV_PULSE, t.id, q(st.rad), t.a]);
}

function hammer(s: Sim, t: Tower, target: Enemy): void {
  const st = t.st;
  const at = { x: target.x, y: target.y };
  for (const e of inRange(s, at.x, at.y, st.rad, false)) {
    s.hurt(e, st.dmg * t.dmgMul, t.slot, false, 5, 5);
    if (e.dead) continue;
    s.slowEnemy(e, st.slow, st.slowT);
    s.stunEnemy(e, st.stunT);
    if (st.exec > 0 && !ENEMIES[e.type].boss && e.hp <= e.maxhp * st.exec) {
      s.emit([EV_BAN, q(e.x), q(e.y)]);
      e.credit = t.slot;
      s.kill(e);
    }
  }
  s.emit([EV_HAMMER, t.id, q(at.x), q(at.y), q(st.rad)]);
}

function groan(s: Sim, t: Tower, near: Enemy[]): void {
  const st = t.st;
  for (const e of near) {
    if (st.dmg > 0) s.hurt(e, st.dmg * t.dmgMul, t.slot, false, -1, 6);
    if (!e.dead) s.stunEnemy(e, st.stunT);
  }
  s.emit([EV_GROAN, t.id, q(st.range)]);
  if (st.zdps > 0 && st.ztime > 0) {
    const e = pick(near.filter((x) => !ENEMIES[x.type].air), t.tgt, t) ?? pick(inRange(s, t.x, t.y, st.range, false), t.tgt, t);
    if (!e) return;
    s.zones.push({ x: e.x, y: e.y, r: st.zrad, t: st.ztime, dps: st.zdps * t.dmgMul, slow: 0, slowT: 0, slot: t.slot, burn: st.burn, kind: t.kind });
    s.emit([EV_GRILL, t.id, q(e.x), q(e.y), q(st.zrad), Math.round(st.ztime * 1000)]);
  }
}

// Each further stink aura on the same enemy counts for less, so a crowd of gamers on one spot stops scaling.
function stinkShare(s: Sim, t: Tower, e: Enemy): number {
  let rank = 0;
  for (const o of s.towers) if (o.kind === 0 && o.id < t.id && dist(o, e) <= o.st.range) rank++;
  return 1 / (1 + STINK_STACK * rank);
}

function act(s: Sim, t: Tower): void {
  const st = t.st;
  const canAir = st.air > 0;
  switch (t.kind) {
    case 0: {
      const near = inRange(s, t.x, t.y, st.range, true);
      if (!near.length) return;
      for (const e of near) {
        s.hurt(e, st.dmg * t.dmgMul * stinkShare(s, t, e), t.slot, true, 0, 0);
        if (e.dead) continue;
        if (st.shred > 0) { e.shredF = Math.max(e.shredF, st.shred); e.shredT = st.shredT; }
        s.slowEnemy(e, st.slow, st.slowT);
      }
      break;
    }
    case 1: {
      const e = pick(inRange(s, t.x, t.y, st.range, false), t.tgt, t);
      if (!e) return;
      for (let k = 0; k < st.count; k++) lobAt(s, t, e, k);
      break;
    }
    case 2:
      if (!inRange(s, t.x, t.y, st.range, true).length) return;
      pulse(s, t);
      break;
    case 4: {
      const e = pick(inRange(s, t.x, t.y, st.range, canAir), t.tgt, t);
      if (!e) return;
      chain(s, t, e);
      break;
    }
    case 5: {
      const e = pick(inRange(s, t.x, t.y, st.range, false), t.tgt, t);
      if (!e) return;
      hammer(s, t, e);
      break;
    }
    case 6: {
      const near = inRange(s, t.x, t.y, st.range, true);
      if (!near.length) return;
      groan(s, t, near);
      break;
    }
    case 7:
      if (s.mines.filter((m) => m.tid === t.id).length >= st.mines || !layMine(s, t)) { t.cd = 0.4; return; }
      break;
    default:
      return;
  }
  t.cd = st.cd;
}

export function stepTowers(s: Sim, dt: number): void {
  stepLobs(s, dt);
  stepZones(s, dt);
  stepMines(s);
  for (const t of s.towers) {
    if (t.kind === 3) continue;
    t.cd -= dt * t.rateMul;
    if (t.cd > 0) continue;
    t.cd = 0;
    act(s, t);
  }
}
