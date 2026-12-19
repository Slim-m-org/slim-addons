import * as C from './consts.ts';
import { DIFFICULTIES, ENEMIES, TOWERS, canUpgrade, priceOf, spentOn, statsOf } from './content.ts';
import { LEVELS, cellFree, posAt, routeFor, slowAt } from './levels.ts';
import type { Level, Route } from './levels.ts';
import { putMine, stepTowers } from './sim-towers.ts';
import { waveGroups, spawnList, hpScale, lateSpeed, bossFactor } from './waves.ts';
import type { Spawn } from './waves.ts';
import { EV_BOSS, EV_COMBO, EV_DIE, EV_END, EV_LEAK, EV_SOLD, EV_SPLIT, EV_UPGRADED, EV_WAVE, EV_BUILT, F_BOOST, F_BURN, F_HEAL, F_RAGE, F_SHRED, F_SLOW, F_STUN } from './sim-types.ts';
import type { Cfg, Checkpoint, Enemy, Ev, Lob, Mine, Phase, Player, Tower, Zone } from './sim-types.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

export type Fail = 'cash' | 'spot' | 'cap' | 'max' | 'owner' | 'phase' | 'nope';
export type Res = { ok: true; id: number } | { ok: false; why: Fail };

const BOSS_RESIST_SLOW = 0.5;
const BOSS_RESIST_STUN = 0.25;

// After a stun wears off an enemy cannot be stunned again for this long, so stuns never chain.
const STUN_COOL = 1;

export class Sim {
  readonly level: Level;
  readonly cfg: Cfg;
  players: Player[] = [];
  towers: Tower[] = [];
  enemies: Enemy[] = [];
  mines: Mine[] = [];
  zones: Zone[] = [];
  lobs: Lob[] = [];
  events: Ev[] = [];
  wave = 0;
  // The host runs time faster than real time; the build countdown stays in real time so nobody is rushed while shopping.
  timeScale = 1;
  leaked: number[] = new Array<number>(ENEMIES.length).fill(0);
  phase: Phase = 'build';
  lives: number;
  buildT = C.FIRST_BUILD;
  spawned = 0;
  list: Spawn[] = [];
  t = 0;
  waveT = 0;
  nextId = 1;
  rng: () => number;
  private spawnN = 0;
  private buffAt = 0;

  constructor(cfg: Cfg, bots: boolean[] = []) {
    this.cfg = { ...cfg };
    this.level = LEVELS[cfg.level];
    this.lives = DIFFICULTIES[cfg.diff].lives;
    this.rng = mulberry32(cfg.seed);
    for (let i = 0; i < Math.max(1, cfg.crew); i++) this.players.push({ slot: i, money: DIFFICULTIES[cfg.diff].money, bot: bots[i] ?? false, kills: 0, dealt: 0, earned: 0 });
  }

  get diff() { return DIFFICULTIES[this.cfg.diff]; }
  get over(): boolean { return this.phase === 'won' || this.phase === 'lost'; }
  routeOf(e: Enemy): Route { return e.route >= this.level.routes.length ? this.level.air : this.level.routes[e.route]; }
  tower(id: number): Tower | undefined { return this.towers.find((x) => x.id === id); }
  emit(e: Ev): void { if (this.events.length < 60) this.events.push(e); }
  at(cx: number, cy: number): Tower | undefined { return this.towers.find((x) => x.cx === cx && x.cy === cy); }

  priceFor(slot: number, kind: number): number {
    return priceOf(kind, this.towers.filter((x) => x.slot === slot && x.kind === kind).length);
  }

  place(slot: number, kind: number, cx: number, cy: number): Res {
    const p = this.players[slot];
    const def = TOWERS[kind];
    if (!p || !def || this.over) return { ok: false, why: 'nope' };
    if (!cellFree(this.level, cx, cy) || this.at(cx, cy)) return { ok: false, why: 'spot' };
    if (this.towers.filter((x) => x.slot === slot).length >= C.MAX_TOWERS) return { ok: false, why: 'cap' };
    const price = this.priceFor(slot, kind);
    if (p.money < price) return { ok: false, why: 'cash' };
    p.money -= price;
    const t: Tower = { id: this.nextId++, slot, kind, cx, cy, a: 0, b: 0, tgt: 0, cd: 0.4, paid: price, st: statsOf(kind, 0, 0), rateMul: 1, dmgMul: 1, mines: 0, throws: 0, x: cx + 0.5, y: cy + 0.5 };
    this.towers.push(t);
    this.emit([EV_BUILT, t.id]);
    this.rebuff();
    return { ok: true, id: t.id };
  }

  upgradeCost(t: Tower, path: 0 | 1): number | null {
    if (!canUpgrade(t.a, t.b, path)) return null;
    return TOWERS[t.kind].up[path][path === 0 ? t.a : t.b].cost;
  }

  upgrade(slot: number, id: number, path: 0 | 1): Res {
    const t = this.tower(id);
    if (!t || t.slot !== slot || this.over) return { ok: false, why: 'owner' };
    const cost = this.upgradeCost(t, path);
    if (cost === null) return { ok: false, why: 'max' };
    const p = this.players[slot];
    if (p.money < cost) return { ok: false, why: 'cash' };
    p.money -= cost;
    t.paid += cost;
    if (path === 0) t.a++;
    else t.b++;
    t.st = statsOf(t.kind, t.a, t.b);
    this.emit([EV_UPGRADED, t.id, t.a, t.b]);
    this.rebuff();
    return { ok: true, id };
  }

  sellValue(t: Tower): number { return Math.floor(t.paid * C.SELL_RATE); }

  sell(slot: number, id: number): Res {
    const t = this.tower(id);
    if (!t || t.slot !== slot || this.over) return { ok: false, why: 'owner' };
    this.players[slot].money += this.sellValue(t);
    this.towers = this.towers.filter((x) => x !== t);
    this.mines = this.mines.filter((m) => m.tid !== id);
    this.emit([EV_SOLD, t.cx, t.cy]);
    this.rebuff();
    return { ok: true, id };
  }

  setTarget(slot: number, id: number, mode: number): boolean {
    const t = this.tower(id);
    if (!t || t.slot !== slot || mode < 0 || mode > 3) return false;
    t.tgt = mode;
    return true;
  }

  give(from: number, to: number, amount: number): boolean {
    const a = this.players[from];
    const b = this.players[to];
    if (!a || !b || from === to || !Number.isFinite(amount) || amount < 1) return false;
    const n = Math.min(Math.floor(amount), Math.floor(a.money));
    if (n < 1) return false;
    a.money -= n;
    b.money += n;
    return true;
  }

  worth(slot: number): number {
    return this.towers.reduce((sum, t) => (t.slot === slot ? sum + t.paid : sum), this.players[slot].money);
  }

  // Someone new sits down between waves with what the others are worth on average, and gets a full first build to spend it.
  addSeat(): number | null {
    if (this.phase !== 'build' || this.players.length >= C.MAX_SEATS) return null;
    const slot = this.players.length;
    const share = Math.floor(this.players.reduce((sum, p) => sum + this.worth(p.slot), 0) / slot);
    this.players.push({ slot, money: Math.max(this.diff.money, share), bot: false, kills: 0, dealt: 0, earned: 0 });
    this.cfg.crew = this.players.length;
    this.buildT = Math.max(this.buildT, C.FIRST_BUILD);
    return slot;
  }

  startWave(): boolean {
    if (this.phase !== 'build') return false;
    this.wave++;
    this.phase = 'wave';
    this.waveT = 0;
    this.spawned = 0;
    this.spawnN = 0;
    this.list = spawnList(waveGroups(this.wave, this.cfg.crew));
    this.emit([EV_WAVE, this.wave]);
    return true;
  }

  addEnemy(type: number, route: number, s: number, hpMul: number): Enemy {
    const def = ENEMIES[type];
    const hp = def.hp * hpMul;
    const e: Enemy = {
      id: this.nextId++, type, route, s, hp, maxhp: hp, slowF: 1, slowT: 0, stunT: 0, stunCool: 0, knockCool: 0, shredF: 0, shredT: 0, burnDps: 0, burnT: 0, boost: 0, rage: false,
      credit: -1, x: 0, y: 0, v: 0, abil: 3, healT: 0.5, hitK: -1, hitT: -9, comboT: -9, dead: false,
    };
    const p = posAt(this.routeOf(e), s);
    e.x = p.x;
    e.y = p.y;
    this.enemies.push(e);
    return e;
  }

  private spawnNext(): void {
    const sp = this.list[this.spawned];
    const def = ENEMIES[sp.type];
    const route = def.air ? this.level.routes.length : routeFor(this.level, this.wave, this.spawnN++);
    const scale = hpScale(this.wave, this.cfg.diff, this.cfg.crew) * bossFactor(sp.type, this.cfg.crew);
    this.addEnemy(sp.type, route, 0, scale);
    if (def.boss) this.emit([EV_BOSS, sp.type]);
    this.spawned++;
  }

  rebuff(): void {
    for (const t of this.towers) { t.rateMul = 1; t.dmgMul = 1; }
    for (const s of this.towers) {
      const { buff, dbuff, range } = s.st;
      if (buff <= 0 && dbuff <= 0) continue;
      for (const t of this.towers) {
        if (t === s || Math.hypot(t.x - s.x, t.y - s.y) > range) continue;
        t.rateMul += buff;
        t.dmgMul += dbuff;
      }
    }
    for (const t of this.towers) { t.rateMul = Math.min(t.rateMul, 1.9); t.dmgMul = Math.min(t.dmgMul, 1.8); }
  }

  hurt(e: Enemy, dmg: number, slot: number, pierce: boolean, kind = -1, by = -1): void {
    if (e.dead) return;
    const def = ENEMIES[e.type];
    let d = dmg * (1 + e.shredF) * (1 - (def.res[kind] ?? 0));
    if (!pierce) d = Math.max(d * 0.2, d - def.armor);
    e.hp -= d;
    e.credit = slot;
    const p = this.players[slot];
    if (p) p.dealt += Math.min(d, Math.max(0, e.hp + d));
    if (by >= 0 && !e.dead && e.hp > 0) this.combo(e, slot, by);
    if (e.hp <= 0) this.kill(e);
  }

  // Two different tower kinds landing on one enemy close together set off a bonus hit, so a mixed crew beats a stack of one kind.
  private combo(e: Enemy, slot: number, by: number): void {
    const fresh = this.t - e.hitT < C.COMBO.window && e.hitK !== by && this.t - e.comboT >= C.COMBO.cooldown;
    e.hitK = by;
    e.hitT = this.t;
    if (!fresh) return;
    e.comboT = this.t;
    if (C.COMBO.share <= 0) return;
    const bonus = e.maxhp * (ENEMIES[e.type].boss ? C.COMBO.boss : C.COMBO.share);
    e.hp -= bonus;
    const p = this.players[slot];
    if (p) p.dealt += Math.min(bonus, Math.max(0, e.hp + bonus));
    this.emit([EV_COMBO, Math.round(e.x * 10), Math.round(e.y * 10)]);
  }

  kill(e: Enemy, silent = false): void {
    if (e.dead) return;
    e.dead = true;
    const def = ENEMIES[e.type];
    const gain = def.bounty * this.diff.bounty;
    const n = this.players.length;
    const killer = this.players[e.credit];
    if (killer && n > 1) {
      killer.money += gain * 0.7;
      killer.earned += gain * 0.7;
      for (const p of this.players) if (p !== killer) { p.money += (gain * 0.3) / (n - 1); p.earned += (gain * 0.3) / (n - 1); }
    } else if (killer) { killer.money += gain; killer.earned += gain; }
    if (killer) killer.kills++;
    if (!silent) this.emit([EV_DIE, e.type, Math.round(e.x * 10), Math.round(e.y * 10), e.credit, Math.round(gain)]);
    if (e.type === 6) for (let i = 0; i < 2; i++) this.spawnChild(e, 7, i);
    if (e.type === 9) for (let i = 0; i < 3; i++) this.spawnChild(e, 0, i);
  }

  private spawnChild(e: Enemy, type: number, i: number): void {
    const hpMul = e.maxhp / ENEMIES[e.type].hp;
    const c = this.addEnemy(type, e.route, Math.max(0, e.s - 0.3 * i), hpMul);
    c.credit = e.credit;
    this.emit([EV_SPLIT, Math.round(e.x * 10), Math.round(e.y * 10)]);
  }

  private moveEnemy(e: Enemy, dt: number): void {
    const def = ENEMIES[e.type];
    if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slowF = 1; }
    if (e.stunT > 0) e.stunT -= dt;
    if (e.stunCool > 0) e.stunCool -= dt;
    if (e.knockCool > 0) e.knockCool -= dt;
    const boosted = e.boost > 0;
    if (boosted) e.boost -= dt;
    if (e.shredT > 0) { e.shredT -= dt; if (e.shredT <= 0) e.shredF = 0; }
    if (e.burnT > 0) { e.burnT -= dt; this.hurt(e, e.burnDps * dt, e.credit, true); if (e.dead) return; }
    if (def.boss) this.bossStep(e, dt);
    if (def.key === 'medic') this.medicStep(e, dt);
    if (def.boss && e.type === 13) e.hp = Math.min(e.maxhp, e.hp + e.maxhp * 0.003 * dt);
    let v = def.speed * lateSpeed(this.wave) * e.slowF * (e.rage ? 1.5 : 1) * (boosted ? 1.3 : 1);
    if (!def.air) v *= slowAt(this.level, e.x, e.y);
    if (e.stunT > 0) v = 0;
    e.v = v;
    e.s += v * dt;
    const r = this.routeOf(e);
    if (e.s >= r.len) {
      e.dead = true;
      this.lives = Math.max(0, this.lives - def.leak);
      this.leaked[e.type]++;
      this.emit([EV_LEAK, def.leak, Math.round(e.x * 10), Math.round(e.y * 10)]);
      return;
    }
    const p = posAt(r, e.s);
    e.x = p.x;
    e.y = p.y;
  }

  private bossStep(e: Enemy, dt: number): void {
    if (e.type === 11 && !e.rage && e.hp < e.maxhp * 0.5) e.rage = true;
    if (e.type === 12) {
      for (const o of this.enemies) if (o !== e && Math.hypot(o.x - e.x, o.y - e.y) < 2) o.boost = 0.25;
      e.abil -= dt;
      if (e.abil <= 0) {
        e.abil = 7;
        for (let i = 0; i < 2; i++) this.addEnemy(0, e.route, Math.max(0, e.s - 0.5 - 0.4 * i), hpScale(this.wave, this.cfg.diff)).credit = -1;
      }
    }
    if (e.type === 13) {
      e.abil -= dt;
      if (e.abil <= 0) { e.abil = 5; this.addEnemy(3, e.route, Math.max(0, e.s - 0.5), hpScale(this.wave, this.cfg.diff)); }
    }
  }

  private medicStep(e: Enemy, dt: number): void {
    e.healT -= dt;
    if (e.healT > 0) return;
    e.healT = 0.5;
    for (const o of this.enemies) {
      if (o === e || o.dead || o.hp >= o.maxhp || Math.hypot(o.x - e.x, o.y - e.y) > 1.8) continue;
      o.hp = Math.min(o.maxhp, o.hp + o.maxhp * 0.018);
    }
  }

  slowEnemy(e: Enemy, amount: number, secs: number): void {
    if (amount <= 0 || secs <= 0) return;
    const boss = ENEMIES[e.type].boss;
    const f = 1 - amount * (boss ? BOSS_RESIST_SLOW : 1);
    e.slowF = e.slowT > 0 ? Math.min(e.slowF, f) : f;
    e.slowT = Math.max(e.slowT, secs);
  }

  stunEnemy(e: Enemy, secs: number): void {
    if (secs <= 0 || e.stunT > 0 || e.stunCool > 0) return;
    e.stunT = secs * (ENEMIES[e.type].boss ? BOSS_RESIST_STUN : 1);
    e.stunCool = e.stunT + STUN_COOL;
  }

  step(dt: number): void {
    if (this.over) return;
    this.t += dt;
    if (this.phase === 'build') {
      this.buildT -= dt / this.timeScale;
      if (this.buildT <= 0) this.startWave();
    }
    if (this.phase === 'wave') {
      this.waveT += dt;
      while (this.spawned < this.list.length && this.list[this.spawned].t <= this.waveT && this.enemies.length < C.ROAD_CAP) this.spawnNext();
    }
    for (const e of this.enemies) if (!e.dead) this.moveEnemy(e, dt);
    stepTowers(this, dt);
    if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead);
    if (this.lives <= 0) { this.finish('lost'); return; }
    if (this.phase === 'wave' && this.spawned >= this.list.length && this.enemies.length === 0) this.clearWave();
  }

  private clearWave(): void {
    const bonus = (45 + 4 * this.wave) * this.diff.bonus;
    for (const p of this.players) {
      p.money += bonus;
      p.earned += bonus;
    }
    for (const t of this.towers) if (t.st.income > 0) { this.players[t.slot].money += t.st.income; this.players[t.slot].earned += t.st.income; }
    this.zones = [];
    this.lobs = [];
    if (!this.cfg.endless && this.wave >= C.WAVES) { this.finish('won'); return; }
    this.phase = 'build';
    this.buildT = C.NEXT_BUILD;
  }

  private finish(p: Phase): void {
    this.phase = p;
    this.emit([EV_END, p === 'won' ? 1 : 0]);
  }

  towerRows(): Checkpoint['towers'] { return this.towers.map((t) => [t.id, t.slot, t.kind, t.cx, t.cy, t.a, t.b, t.tgt, Math.max(0, t.paid - spentOn(t.kind, t.a, t.b))]); }

  checkpoint(): Checkpoint {
    return {
      wave: this.wave, phase: this.phase, lives: this.lives, buildT: this.buildT, spawned: this.spawned, nextId: this.nextId,
      money: this.players.map((p) => p.money), stats: this.players.map((p) => [p.kills, p.dealt]),
      enemies: this.enemies.map((e) => ({ id: e.id, type: e.type, route: e.route, s: e.s, hp: e.hp, maxhp: e.maxhp })),
      towers: this.towerRows(),
    };
  }

  restoreMines(rows: Array<[number, number, number]>): void {
    for (const [tid, x, y] of rows) {
      const t = this.towers.find((o) => o.id === tid && o.kind === 7);
      if (t) putMine(this, t, x / 10, y / 10);
    }
  }

  mineRows(): Array<[number, number, number]> { return this.mines.map((m) => [m.tid, Math.round(m.x * 10), Math.round(m.y * 10)]); }

  restore(c: Checkpoint): void {
    this.wave = c.wave;
    this.phase = c.phase;
    this.lives = c.lives;
    this.buildT = c.buildT;
    this.nextId = c.nextId;
    c.money.forEach((m, i) => { if (this.players[i]) this.players[i].money = m; });
    c.stats.forEach(([k, d], i) => { if (this.players[i]) { this.players[i].kills = k; this.players[i].dealt = d; } });
    this.towers = c.towers.map(([id, slot, kind, cx, cy, a, b, tgt, extra]) => ({
      id, slot, kind, cx, cy, a, b, tgt, cd: 0.5, paid: spentOn(kind, a, b) + extra, st: statsOf(kind, a, b), rateMul: 1, dmgMul: 1, mines: 0, throws: 0, x: cx + 0.5, y: cy + 0.5,
    }));
    this.enemies = [];
    for (const r of c.enemies) {
      const e = this.addEnemy(r.type, r.route, r.s, 1);
      e.id = r.id;
      e.hp = r.hp;
      e.maxhp = r.maxhp;
    }
    if (c.phase === 'wave') {
      this.list = spawnList(waveGroups(c.wave, this.cfg.crew));
      this.spawned = Math.min(c.spawned, this.list.length);
      this.waveT = this.spawned > 0 ? this.list[this.spawned - 1].t : 0;
    }
    this.rebuff();
  }
}

export const towersOf = (s: Sim, slot: number): Tower[] => s.towers.filter((t) => t.slot === slot);
export const flagsOf = (e: Enemy): number =>
  (e.slowT > 0 ? F_SLOW : 0) | (e.stunT > 0 ? F_STUN : 0) | (e.shredT > 0 ? F_SHRED : 0) | (e.burnT > 0 ? F_BURN : 0) | (e.boost > 0 ? F_BOOST : 0) | (e.rage ? F_RAGE : 0) | (e.type === 5 ? F_HEAL : 0);
