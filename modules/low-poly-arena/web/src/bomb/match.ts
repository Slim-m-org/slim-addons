import type { Host, HostEnt } from '../host.ts';
import { teamOfEnt } from '../teams.ts';
import { WEAPONS } from '../combat.ts';
import type { Spawn } from '../world.ts';
import { dropSpot } from './dropspot.ts';
import { siteIn, type BombLayout } from './layout.ts';
import { bombLayoutOf } from './layouts.ts';
import { PH_BUY, PH_LIVE, PH_OVER, PH_PLANTED, PH_WAIT, type BombFrame, type BombSave, type KitRec } from './pack.ts';
import { BotOrders } from './orders.ts';
import {
  addMoney, ATTACK, attackersIn, blastAt, BUY_AFTER_MS, BUY_RADIUS, CHARGE_MS, DEFEND, DEFUSE_PAY, DEFUSE_REACH, defuseMs, END_DEFUSE, FREEZE_MS, killPay, LOSS_STEPS, lossPay, matchWinner, PICKUP_REACH, PLANT_MS,
  PLANT_PAY, PLANTED_LOSS_PAY, ROUND_END_MS, ROUND_MS, START_STREAK, roundOutcome, sideOf, sidesChange, startMoney, winPay, END_BLAST,
} from './rules.ts';
import { absorb, afterDeath, botShopping, buy, freshKit, loadoutOf, type Kit5 } from './shop.ts';
import { contenders, evenOutTeams, membersOf } from './sides.ts';
import type { BotOrder } from '../bot.ts';

interface Work { slot: number; kind: 0 | 1; ms: number; x: number; z: number }
interface Point { x: number; y: number; z: number }

// A body that drifts this far from where it started planting or defusing starts over.
const STEADY = 0.6;
// How long somebody may be off the ground and still plant.
const AIR_GRACE_MS = 120;

// One 5v5 match on the host: rounds, money, the charge, and what the bots are told to do.
export class BombMatch {
  private readonly orders = new BotOrders(this);
  phase = PH_WAIT;
  leftMs = 0;
  round = 1;
  score: [number, number] = [0, 0];
  // Losses in a row for each team, for the loss pay.
  streak: [number, number] = [START_STREAK, START_STREAK];
  history: number[] = [];
  liveMs = 0;
  carrier = -1;
  dropped: Point | null = null;
  planted: (Point & { site: number }) | null = null;
  plantedBy = -1;
  work: Work | null = null;
  ended: [number, number] | null = null;
  site = 0;
  private kits = new WeakMap<HostEnt, Kit5>();
  // Slots holding the use key in their latest state.
  readonly using = new Set<number>();
  private started = false;
  private held = new WeakMap<HostEnt, number>();
  private stripped = new WeakSet<HostEnt>();
  private airSince = new Map<number, number>();
  private cashAtStart: [number, number] | null = null;

  constructor(private readonly host: Host) {}

  // The map's sites and spawns, read each time since the room can move between the mode's maps.
  get layout(): BombLayout {
    return bombLayoutOf(this.host.world.id);
  }

  kitOf(ent: HostEnt): Kit5 {
    let k = this.kits.get(ent);
    if (!k) {
      k = freshKit(startMoney(this.round));
      this.kits.set(ent, k);
    }
    return k;
  }

  sideOfEnt(ent: HostEnt): number {
    const t = teamOfEnt(ent);
    return t < 0 ? -1 : sideOf(t, this.round);
  }

  get attackers(): number {
    return attackersIn(this.round);
  }

  reset(): void {
    this.phase = PH_WAIT;
    this.round = 1;
    this.score = [0, 0];
    this.streak = [START_STREAK, START_STREAK];
    this.history = [];
    this.kits = new WeakMap();
    this.held = new WeakMap();
    this.cashAtStart = null;
    this.clearRound();
    this.started = false;
  }

  private clearRound(): void {
    this.carrier = -1;
    this.dropped = null;
    this.planted = null;
    this.plantedBy = -1;
    this.work = null;
    this.ended = null;
    this.liveMs = 0;
    this.leftMs = 0;
    this.orders.reset();
    this.airSince.clear();
  }

  frozen(): boolean {
    return this.phase === PH_BUY;
  }

  // Before the first round of a match, and in the pause before the next, people walk in; once a round is under way they wait.
  lateSpawn(): boolean {
    return this.phase === PH_WAIT || this.phase === PH_BUY;
  }

  spawnFor(ent: HostEnt): Spawn {
    const side = this.sideOfEnt(ent);
    const list = side === DEFEND ? this.layout.defend : this.layout.attack;
    const mates = membersOf(this.host, teamOfEnt(ent));
    const i = Math.max(0, mates.indexOf(ent));
    // Somebody who joins in the buy phase finds the spots already taken, so they get the next free one.
    const free = (sp: Spawn): boolean => !mates.some((m) => m !== ent && m.alive && Math.hypot(m.body.x - sp.x, m.body.z - sp.z) < 1.5);
    for (let k = 0; k < list.length; k++) {
      const sp = list[(i + k) % list.length];
      if (free(sp)) return sp;
    }
    return list[i % list.length];
  }

  // Which bots may be dropped to make room: none alive while a round is under way, and the larger team's first.
  botDropRank(ent: HostEnt): number | null {
    const live = this.phase === PH_LIVE || this.phase === PH_PLANTED;
    if (live && ent.alive) return null;
    return membersOf(this.host, teamOfEnt(ent)).length + (ent.alive ? 0 : 100);
  }

  // A bot that arrives in the buy phase shops like the rest; the weapon it holds then is the one it bought.
  spawned(ent: HostEnt): void {
    ent.nades = this.kitOf(ent).nades;
    if (ent.kind === 1 && this.phase === PH_BUY) this.botBuys(ent);
  }

  // The weapon a bot held when the host changed, kept only if it is still in the bot's kit.
  adoptedWeapon(ent: HostEnt, weapon: number): void {
    this.held.set(ent, weapon);
  }

  buyOpen(ent: HostEnt): boolean {
    const side = this.sideOfEnt(ent);
    if (!ent.alive || side < 0) return false;
    if (this.phase === PH_BUY) return true;
    const c = this.layout.centres[side];
    return this.phase === PH_LIVE && this.liveMs < BUY_AFTER_MS && Math.hypot(ent.body.x - c.x, ent.body.z - c.z) < BUY_RADIUS;
  }

  buy(ent: HostEnt, item: number): boolean {
    if (!this.buyOpen(ent)) return false;
    const k = this.kitOf(ent);
    k.nades = ent.nades;
    const prim = k.prim;
    const sec = k.sec;
    if (!buy(k, item, this.sideOfEnt(ent))) return false;
    ent.nades = k.nades;
    const got = k.prim !== prim ? k.prim : k.sec !== sec ? k.sec : -1;
    if (got >= 0) {
      ent.weapon = got;
      ent.mag[got] = WEAPONS[got].mag;
      ent.reloadUntil[got] = 0;
    }
    return true;
  }

  absorb(ent: HostEnt, amount: number, head: boolean): number {
    return absorb(this.kitOf(ent), amount, head);
  }

  // Only a kill on the other side pays: not a fall, a grenade of one's own, the charge, or a teammate.
  onKill(killer: HostEnt, victim: HostEnt, weapon: number): void {
    if (killer !== victim && teamOfEnt(killer) !== teamOfEnt(victim)) {
      const k = this.kitOf(killer);
      k.money = addMoney(k.money, killPay(weapon));
    }
    this.fell(victim);
  }

  // Whoever falls with the charge leaves it where they fell.
  fell(victim: HostEnt): void {
    if (victim.slot !== this.carrier) return;
    this.carrier = -1;
    const { x, y, z } = victim.body;
    this.dropped = dropSpot(this.host.world, { x, y, z }, victim.body.onGround);
    this.host.dirtyRoster();
  }

  private startRound(): void {
    const host = this.host;
    if (this.started) this.round++;
    this.started = true;
    if (sidesChange(this.round)) {
      for (const e of host.ents.values()) this.kits.set(e, freshKit(startMoney(this.round)));
      this.streak = [START_STREAK, START_STREAK];
    }
    host.rebalanceBots();
    evenOutTeams(host);
    host.dirtyRoster();
    this.clearRound();
    this.cashAtStart = [this.averageCash(0), this.averageCash(1)];
    this.phase = PH_BUY;
    this.leftMs = FREEZE_MS;
    this.site = host.random() < 0.5 ? 0 : 1;
    for (const e of contenders(host)) host.spawn(e);
    this.handCharge();
  }

  // The charge goes to somebody on the attacking side; a person gets it half the time when there is one.
  private handCharge(): void {
    const att = this.alive(this.attackers);
    const people = att.filter((e) => e.kind === 0);
    const pool = people.length > 0 && this.host.random() < 0.5 ? people : att;
    this.carrier = pool.length > 0 ? pool[Math.floor(this.host.random() * pool.length)].slot : -1;
  }

  // A carrier who fell without a killer, or left, still leaves the charge behind; with nobody to leave it, it passes on.
  private checkCarrier(): void {
    if (this.carrier < 0) return;
    const c = this.host.ents.get(this.carrier);
    if (c && c.alive) return;
    if (c) this.fell(c);
    else this.handCharge();
  }

  private botBuys(e: HostEnt): void {
    const k = this.kitOf(e);
    for (const item of botShopping(k, this.sideOfEnt(e), this.host.random, this.teamCash(teamOfEnt(e)))) this.buy(e, item);
    e.weapon = loadoutOf(k)[0];
  }

  // The team's average money as the round began, so the bots that shop first do not make the rest look poorer.
  private teamCash(team: number): number {
    return this.cashAtStart ? this.cashAtStart[team] : this.averageCash(team);
  }

  private averageCash(team: number): number {
    const mates = membersOf(this.host, team);
    return mates.length === 0 ? 0 : mates.reduce((sum, e) => sum + this.kitOf(e).money, 0) / mates.length;
  }

  alive(team: number): HostEnt[] {
    return membersOf(this.host, team).filter((e) => e.alive);
  }

  step(dt: number): void {
    const host = this.host;
    if (host.phase !== 0) return;
    const ms = dt * 1000;
    if (this.phase === PH_WAIT) {
      if (evenOutTeams(host)) host.dirtyRoster();
      if (membersOf(host, 0).length > 0 && membersOf(host, 1).length > 0) this.startRound();
    } else if (this.phase === PH_BUY) {
      this.leftMs -= ms;
      if (this.leftMs <= 0) {
        this.phase = PH_LIVE;
        this.leftMs = ROUND_MS;
        host.dirtyRoster();
      }
    } else if (this.phase === PH_LIVE || this.phase === PH_PLANTED) {
      this.leftMs -= ms;
      this.liveMs += ms;
      this.checkCarrier();
      this.pickUp();
      this.stepWork(ms);
      this.settle();
    } else if (this.phase === PH_OVER) {
      this.stripTheFallen();
      this.leftMs -= ms;
      if (this.leftMs <= 0) this.next();
    }
    // The match may have just ended, and the intermission keeps its own clock.
    if (host.phase === 0) host.clockMs = Math.max(0, this.leftMs);
  }

  private pickUp(): void {
    const d = this.dropped;
    if (!d) return;
    const by = this.alive(this.attackers).find((e) => Math.hypot(e.body.x - d.x, e.body.z - d.z) < PICKUP_REACH && Math.abs(e.body.y - d.y) < 1.5);
    if (!by) return;
    this.carrier = by.slot;
    this.dropped = null;
    this.host.dirtyRoster();
  }

  // Who could be working on the charge now: the carrier standing on a site, or a defender beside the planted charge.
  private worker(): { ent: HostEnt; kind: 0 | 1 } | null {
    const host = this.host;
    const holds = (e: HostEnt): boolean => (e.kind === 1 ? true : this.using.has(e.slot));
    if (this.phase === PH_LIVE) {
      const c = host.ents.get(this.carrier);
      return c && c.alive && this.grounded(c) && siteIn(this.layout, c.body.x, c.body.z, c.body.y) >= 0 && holds(c) ? { ent: c, kind: 0 } : null;
    }
    const p = this.planted;
    if (!p) return null;
    const near = this.alive(1 - this.attackers).filter((e) => Math.hypot(e.body.x - p.x, e.body.z - p.z) < DEFUSE_REACH && Math.abs(e.body.y - p.y) < 1.5 && holds(e));
    const keep = near.find((e) => e.slot === this.work?.slot);
    const ent = keep ?? near[0];
    return ent ? { ent, kind: 1 } : null;
  }

  // Standing on the floor; a tenth of a second off it, as on a stair, does not count against somebody.
  private grounded(e: HostEnt): boolean {
    if (e.body.onGround) {
      this.airSince.delete(e.slot);
      return true;
    }
    const since = this.airSince.get(e.slot) ?? this.host.t;
    this.airSince.set(e.slot, since);
    return this.host.t - since < AIR_GRACE_MS;
  }

  private stepWork(ms: number): void {
    const w = this.worker();
    if (!w) {
      this.work = null;
      return;
    }
    const e = w.ent;
    const cur = this.work;
    if (!cur || cur.slot !== e.slot || cur.kind !== w.kind || Math.hypot(e.body.x - cur.x, e.body.z - cur.z) > STEADY) {
      this.work = { slot: e.slot, kind: w.kind, ms: 0, x: e.body.x, z: e.body.z };
      return;
    }
    cur.ms += ms;
    const need = w.kind === 0 ? PLANT_MS : defuseMs(this.kitOf(e).defuser);
    if (cur.ms < need) return;
    this.work = null;
    if (w.kind === 0) this.plant(e);
    else this.finish(1 - this.attackers, END_DEFUSE, e);
  }

  private plant(e: HostEnt): void {
    this.planted = { x: e.body.x, y: e.body.y, z: e.body.z, site: siteIn(this.layout, e.body.x, e.body.z, e.body.y) };
    this.plantedBy = e.slot;
    this.carrier = -1;
    this.phase = PH_PLANTED;
    this.leftMs = CHARGE_MS;
    const k = this.kitOf(e);
    k.money = addMoney(k.money, PLANT_PAY);
    this.host.dirtyRoster();
  }

  private settle(): void {
    const att = this.attackers;
    const timeUp = this.leftMs <= 0;
    const blown = this.phase === PH_PLANTED && timeUp;
    if (blown) this.detonate();
    const out = roundOutcome({ attackersAlive: this.alive(att).length, defendersAlive: this.alive(1 - att).length, planted: this.planted !== null, blown, defused: false, timeUp });
    if (out) this.finish(out.side === ATTACK ? att : 1 - att, out.why);
  }

  private detonate(): void {
    const p = this.planted;
    if (!p) return;
    for (const e of contenders(this.host)) {
      if (!e.alive) continue;
      const dmg = blastAt(Math.hypot(e.body.x - p.x, e.body.y - p.y, e.body.z - p.z));
      if (dmg > 0) this.host.blast(e, dmg, [p.x, p.y, p.z]);
    }
  }

  // Pays both teams, keeps the gear of everyone still standing, and starts the pause.
  private finish(team: number, why: number, defuser?: HostEnt): void {
    const host = this.host;
    this.score[team]++;
    this.history.push(team * 4 + why);
    this.ended = [team, why];
    this.stripped = new WeakSet();
    const lost = 1 - team;
    const lostAttacking = lost === this.attackers;
    for (const e of contenders(host)) {
      const t = teamOfEnt(e);
      if (t < 0) continue;
      const k = this.kitOf(e);
      if (t === team) k.money = addMoney(k.money, winPay(why));
      else k.money = addMoney(k.money, lossPay(this.streak[lost]) + (lostAttacking && this.planted ? PLANTED_LOSS_PAY : 0));
      if (e.alive) k.nades = e.nades;
      else {
        this.kits.set(e, afterDeath(k));
        this.stripped.add(e);
      }
    }
    if (defuser) {
      const k = this.kitOf(defuser);
      k.money = addMoney(k.money, DEFUSE_PAY);
    }
    this.streak[lost] = Math.min(LOSS_STEPS, this.streak[lost] + 1);
    this.streak[team] = Math.max(0, this.streak[team] - 1);
    this.work = null;
    this.carrier = -1;
    this.phase = PH_OVER;
    this.leftMs = ROUND_END_MS;
    if (why === END_BLAST) this.planted = null;
    host.dirtyRoster();
  }

  // Everybody who dies in the pause after a round loses their gear like any other death, whatever killed them.
  private stripTheFallen(): void {
    for (const e of contenders(this.host)) {
      if (e.alive || this.stripped.has(e)) continue;
      this.stripped.add(e);
      this.kits.set(e, afterDeath(this.kitOf(e)));
    }
  }

  private next(): void {
    const won = matchWinner(this.score);
    if (won < 0) {
      if (membersOf(this.host, 0).length > 0 && membersOf(this.host, 1).length > 0) this.startRound();
      else {
        this.phase = PH_WAIT;
        this.clearRound();
        this.host.dirtyRoster();
      }
      return;
    }
    const best = membersOf(this.host, won).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)[0];
    this.host.endRound(best);
  }

  botOrder(ent: HostEnt): BotOrder | null {
    return this.phase === PH_LIVE || this.phase === PH_PLANTED ? this.orders.orderFor(ent) : null;
  }

  frame(): BombFrame {
    const kits: KitRec[] = [];
    for (const e of contenders(this.host)) {
      const kit = this.kitOf(e);
      if (e.alive) kit.nades = e.nades;
      kits.push({ slot: e.slot, kit });
    }
    const cm = (v: number): number => Math.round(v * 100);
    const w = this.work;
    const by = w ? this.host.ents.get(w.slot) : undefined;
    const need = w ? (w.kind === 0 ? PLANT_MS : defuseMs(by ? this.kitOf(by).defuser : false)) : 1;
    return {
      ph: this.phase, r: this.round, att: this.attackers, sc: [...this.score], lv: Math.min(36000, Math.round(this.liveMs / 100)), car: this.carrier,
      drop: this.dropped ? [cm(this.dropped.x), cm(this.dropped.y), cm(this.dropped.z)] : null,
      pl: this.planted ? [this.planted.site, cm(this.planted.x), cm(this.planted.y), cm(this.planted.z)] : null,
      wk: w ? [w.slot, w.kind, Math.min(100, Math.floor((w.ms / need) * 100))] : null,
      end: this.ended, h: this.history.slice(-400), k: kits,
    };
  }

  save(): BombSave {
    return { ...this.frame(), left: Math.max(0, this.leftMs), st: [...this.streak], site: this.site, by: this.plantedBy };
  }

  // `elapsedMs` is how long the room went without a host, which the round clock kept running through.
  restore(s: BombSave, elapsedMs = 0): void {
    this.phase = s.ph;
    this.round = s.r;
    this.started = true;
    this.score = [...s.sc];
    this.streak = [...s.st];
    this.history = [...s.h];
    const ticking = s.ph !== PH_WAIT;
    const gap = ticking ? Math.max(0, elapsedMs) : 0;
    this.leftMs = Math.max(0, s.left - gap);
    this.liveMs = s.lv * 100 + (s.ph === PH_LIVE || s.ph === PH_PLANTED ? gap : 0);
    this.carrier = s.car;
    this.dropped = s.drop ? { x: s.drop[0] / 100, y: s.drop[1] / 100, z: s.drop[2] / 100 } : null;
    this.planted = s.pl ? { site: s.pl[0], x: s.pl[1] / 100, y: s.pl[2] / 100, z: s.pl[3] / 100 } : null;
    this.plantedBy = s.by;
    this.ended = s.end;
    this.site = s.site;
    this.work = null;
    this.cashAtStart = null;
    this.kits = new WeakMap();
    for (const r of s.k) {
      const e = this.host.ents.get(r.slot);
      if (!e) continue;
      this.kits.set(e, { ...r.kit });
      if (e.alive) e.nades = r.kit.nades;
    }
    for (const e of this.host.ents.values()) {
      const held = this.held.get(e);
      const gear = loadoutOf(this.kitOf(e));
      if (held !== undefined) e.weapon = gear.includes(held) ? held : gear[0];
    }
  }
}
