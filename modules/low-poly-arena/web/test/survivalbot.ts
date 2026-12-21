import { eyeHeight, lineOfSight, SHOT_ANGLE, WEAPONS } from '../src/combat.ts';
import { SIM_DT } from '../src/consts.ts';
import { Host, type HostEnt } from '../src/host.ts';
import { findRoute, nodeAt, stationNav } from '../src/survival/nav.ts';
import { FOES, rayFoe, ST_DYING } from '../src/survival/foes.ts';
import { areaAt, areaOpen, BOARDS, DOORS, EDGE_X, EDGE_Z, EXIT_PAD, insideOf, needsPower, OPENINGS, STATIONS } from '../src/survival/layout.ts';
import { svOf } from '../src/survival/game.ts';
import { GUNS_CARRIED, forgeCost, forgeLevel, gunsOf } from '../src/survival/shop.ts';
import { FLAG_GROUND, FLAG_PLAYING, FLAG_RELOAD, type StateMsg, PINE_REV, SQUARE_REV } from '../src/wire.ts';

export const advance = (h: Host, seconds: number, each?: (t: number) => void): void => {
  for (let i = 0; i < seconds / SIM_DT; i++) {
    each?.(i * SIM_DT);
    h.step(SIM_DT);
  }
};

const HOLD: [number, number] = [-3, 15.5];
// What a sensible player opens first: the way to the square, the boiler, then the rest by price.
const DOOR_RANK = [1, 6, 7.2, 8, 8.5, 2, 9, 5.5, 99];

// A player who plays by a script: shoots what it can see, mends the boards, helps the fallen and spends points on doors.
export class Hand {
  private n = 0;
  private shotN = 0;
  private route: number[] = [];
  private goal: [number, number] | null = null;
  private reloadUntil = 0;
  private fireAt = 0;
  private mags = WEAPONS.map((w) => w.mag);
  private weapon = 0;
  private reloadFor = -1;
  use = false;
  cardKey = 0;
  aims = true;
  buys = true;
  private yaw = 0;
  private pitch = 0;

  constructor(readonly h: Host, readonly peer: string, name = peer) {
    h.addHuman(peer, name);
    this.send(FLAG_PLAYING);
  }

  get ent(): HostEnt {
    return this.h.byPeer(this.peer)!;
  }

  send(flags = FLAG_GROUND, shots: StateMsg['sh'] = []): void {
    const e = this.ent;
    const msg: StateMsg = {
      n: ++this.n, p: [Math.round(e.body.x * 100), Math.round(e.body.y * 100), Math.round(e.body.z * 100), Math.round(this.yaw * 1000), Math.round(this.pitch * 1000)],
      f: flags, w: this.weapon, rc: e.rc, sh: shots, sq: SQUARE_REV, pr: PINE_REV, ...(this.use || this.cardKey ? { v: (this.use ? 1 : 0) | (this.cardKey << 1) } : {}),
    };
    this.h.handleState(this.peer, msg);
  }

  // The player at the wheel of the nearest foe it could hit, so a claim lands the way a real one does.
  private aimAt(): { yaw: number; pitch: number; d: number } | null {
    const e = this.ent;
    const eye = [e.body.x, e.body.y + eyeHeight(e.body.crouch), e.body.z];
    let best: { yaw: number; pitch: number; d: number } | null = null;
    for (const f of svOf(this.h).foes) {
      if (f.state === ST_DYING) continue;
      const tx = f.body.x;
      const ty = f.body.y + FOES[f.kind].height * 0.62;
      const tz = f.body.z;
      const dx = tx - eye[0];
      const dy = ty - eye[1];
      const dz = tz - eye[2];
      const d = Math.hypot(dx, dy, dz);
      if (d > 30 || (best && d >= best.d) || !lineOfSight(this.h.world, eye[0], eye[1], eye[2], tx, ty, tz)) continue;
      best = { yaw: Math.atan2(-dx, -dz), pitch: Math.asin(dy / d), d };
    }
    return best;
  }

  private walk(dt: number, gx: number, gz: number): boolean {
    let [x, z] = [gx, gz];
    const e = this.ent;
    const exact = Math.hypot(gx - e.body.x, gz - e.body.z);
    const nav0 = stationNav();
    const spot = nav0.nodes[nodeAt(nav0, x, z)];
    [x, z] = [spot.x, spot.z];
    if (Math.hypot(e.body.x - x, e.body.z - z) < 0.35) {
      if (exact > 0.15 && exact < 1.7) {
        const k = Math.min(exact, 5.6 * dt) / exact;
        e.body.x += (gx - e.body.x) * k;
        e.body.z += (gz - e.body.z) * k;
      }
      return exact < 0.2;
    }
    if (!this.goal || this.goal[0] !== x || this.goal[1] !== z || this.route.length === 0) {
      this.goal = [x, z];
      const nav = stationNav();
      const gates = { open: (g: number) => (g < DOORS.length ? (svOf(this.h).doors & (1 << g)) !== 0 : false) };
      this.route = findRoute(nav, nodeAt(nav, e.body.x, e.body.z), nodeAt(nav, x, z), gates);
    }
    const nav = stationNav();
    const next = this.route.length ? nav.nodes[this.route[0]] : { x, z };
    const dx = next.x - e.body.x;
    const dz = next.z - e.body.z;
    const d = Math.hypot(dx, dz);
    const step = Math.min(d, 5.6 * dt);
    if (d < 0.2 && this.route.length) this.route.shift();
    else if (d > 1e-3) {
      e.body.x += (dx / d) * step;
      e.body.z += (dz / d) * step;
    }
    return false;
  }

  // What a player with these guns reaches for at this range: close, middle and far each have a favourite.
  pick(owned: number, d: number): number {
    const table: Record<number, number[]> = { 0: [5, 7, 6], 1: [9, 3, 1], 2: [2, 4, 8], 3: [3, 4, 3], 4: [8, 6, 3], 5: [4, 7, 9], 6: [7, 8, 5], 7: [d < 2.4 ? 6 : 0, 0, 0] };
    const band = d < 6 ? 0 : d < 14 ? 1 : 2;
    let best = 0;
    let rate = -1;
    for (let w = 0; w < 8; w++) {
      if ((owned & (1 << w)) === 0) continue;
      if (table[w][band] > rate) {
        rate = table[w][band];
        best = w;
      }
    }
    return best;
  }

  // One 50 ms decision, called as often as the host would hear from a real page.
  tick(dt: number): void {
    const sv = svOf(this.h);
    const e = this.ent;
    const t = this.h.t;
    let flags = FLAG_GROUND;
    const shots: StateMsg['sh'] = [];
    this.use = false;
    this.cardKey = 0;
    const aim = e.alive && this.aims ? this.aimAt() : null;
    const owned = svOf(this.h).players.get(e.slot)?.owned ?? 1;
    const wanted = this.pick(owned, aim ? aim.d : 20);
    if (wanted !== this.weapon && this.reloadFor < 0) this.weapon = wanted;
    const w = this.weapon;
    if (this.reloadFor >= 0 && t >= this.reloadUntil) {
      this.mags[this.reloadFor] = WEAPONS[this.reloadFor].mag;
      this.reloadFor = -1;
    }
    if (this.reloadFor < 0 && (this.mags[w] <= 0 || (!aim && this.mags[w] < WEAPONS[w].mag))) {
      this.reloadFor = w;
      this.reloadUntil = t + WEAPONS[w].reload * 1000 * 1.1;
    }
    const reloading = this.reloadFor >= 0;
    if (reloading) flags |= FLAG_RELOAD;
    if (!e.alive) {
      this.send(flags);
      return;
    }
    if (aim) {
      this.yaw = aim.yaw;
      this.pitch = aim.pitch;
      if (!reloading && t >= this.fireAt) {
        this.fireAt = t + WEAPONS[w].interval * 1000 * 1.05;
        this.mags[w]--;
        const o = [e.body.x, e.body.y + eyeHeight(e.body.crouch), e.body.z].map((v) => Math.round(v * 100)) as [number, number, number];
        shots.push({ n: ++this.shotN, w, o, yaw: Math.round(aim.yaw * SHOT_ANGLE), pitch: Math.round(aim.pitch * SHOT_ANGLE), seed: this.shotN * 7 + 3, at: t });
      }
      // On the pad a player stands its ground.
      const holding = sv.exitOpen && Math.hypot(EXIT_PAD.x - e.body.x, EXIT_PAD.z - e.body.z) < EXIT_PAD.r;
      if (aim.d < 5.5 && !holding) this.retreat(dt);
    } else this.errand(dt);
    this.send(flags, shots);
  }

  // Backs off towards whichever of eight spots round it is furthest from every foe and friend, shooting as it goes.
  private retreat(dt: number): void {
    const sv = svOf(this.h);
    const me = this.ent.body;
    let best: [number, number] = [me.x, me.z];
    let far = -1;
    for (let k = 0; k < 8; k++) {
      const c: [number, number] = [me.x + Math.cos(k * 0.785) * 10, me.z + Math.sin(k * 0.785) * 10];
      const nav = stationNav();
      const node = nav.nodes[nodeAt(nav, c[0], c[1], me.y)];
      if (!node || Math.hypot(node.x - c[0], node.z - c[1]) > 2 || !areaOpen(areaAt(node.x, node.z), sv.doors) || Math.abs(node.x) > EDGE_X || Math.abs(node.z) > EDGE_Z) continue;
      const others = [...sv.players.values()].filter((p) => p.slot !== this.ent.slot).map((p) => this.h.ents.get(p.slot)!).map((o) => Math.hypot(o.body.x - node.x, o.body.z - node.z) * 0.5);
      const near = Math.min(...sv.foes.filter((f) => f.state !== ST_DYING).map((f) => Math.hypot(f.body.x - node.x, f.body.z - node.z)), ...others, 99);
      if (near > far) {
        far = near;
        best = [node.x, node.z];
      }
    }
    this.walk(dt, best[0], best[1]);
  }

  // What a sensible player buys next with what they have: the first door, weapons, benches, a better version of what is in hand, the second door.
  private shopping(): { x: number; z: number; ax: number; az: number; forge: boolean } | null {
    const sv = svOf(this.h);
    const p = sv.players.get(this.ent.slot)!;
    const open = (x: number, z: number): boolean => areaOpen(areaAt(x, z), sv.doors);
    const wants: Array<{ x: number; z: number; ax: number; az: number; cost: number; rank: number; forge?: boolean }> = [];
    for (const d of DOORS) if (d.auto !== true && (sv.doors & (1 << d.id)) === 0) wants.push({ x: d.x, z: d.z, ax: d.alongX ? d.x : d.x - Math.sign(d.x || 1) * 0.9, az: d.alongX ? d.z - Math.sign(d.z || 1) * 0.9 : d.z, cost: d.cost, rank: DOOR_RANK[d.id] });
    for (const s of STATIONS) {
      if (!open(s.x, s.z)) continue;
      const at = { x: s.x, z: s.z, ax: s.x - Math.sin(s.yaw) * 1.1, az: s.z - Math.cos(s.yaw) * 1.1 };
      if (s.y > 0 || (needsPower(s) && sv.grid < 1)) continue;
      if (s.kind === 'wall' && (p.owned & (1 << s.item)) === 0 && gunsOf(p.owned).length < GUNS_CARRIED) wants.push({ ...at, cost: s.cost, rank: 0 + [1, 4, 5, 6, 2, 7].indexOf(s.item) / 10 });
      if (s.kind === 'bench' && (p.upg & (1 << s.item)) === 0) wants.push({ ...at, cost: s.cost, rank: 3 + s.cost / 10000 });
      if (s.kind === 'power' && sv.grid < 1) wants.push({ ...at, cost: s.cost, rank: 4.5 });
      if (s.kind === 'lamp' && sv.grid === 1) wants.push({ ...at, cost: s.cost, rank: 6.5 });
      if (s.kind === 'forge') wants.push({ ...at, cost: forgeCost(forgeLevel(p.wl, this.pick(p.owned, 10))), rank: 5, forge: true });
    }
    const pick = wants.filter((w) => w.cost <= p.points && Number.isFinite(w.cost)).sort((a, b) => a.rank - b.rank)[0];
    return pick ? { x: pick.x, z: pick.z, ax: pick.ax, az: pick.az, forge: pick.forge === true } : null;
  }

  private errand(dt: number): void {
    const sv = svOf(this.h);
    const e = this.ent;
    const down = [...sv.players.values()].find((p) => p.st === 1 && p.slot !== e.slot);
    if (down) {
      const at = this.h.ents.get(down.slot)!;
      this.walk(dt, at.body.x, at.body.z);
      this.use = Math.hypot(at.body.x - e.body.x, at.body.z - e.body.z) < 1.4;
      return;
    }
    const mine = sv.players.get(e.slot)!;
    this.cardKey = mine.offer.length > 0 ? 1 + Math.floor(Math.random() * mine.offer.length) : 0;
    const buy = this.buys ? this.shopping() : null;
    if (buy) {
      if (buy.forge) this.weapon = this.pick(sv.players.get(e.slot)!.owned, 10);
      this.walk(dt, buy.ax, buy.az);
      this.use = Math.hypot(buy.x - e.body.x, buy.z - e.body.z) < 1.8;
      return;
    }
    if (sv.exitOpen && process.env.SV_STAY !== '1') {
      this.walk(dt, EXIT_PAD.x, EXIT_PAD.z);
      return;
    }
    const broken = OPENINGS.filter((o) => sv.boards[o.id] < BOARDS && areaOpen(o.area, sv.doors) && Math.hypot(o.x - e.body.x, o.z - e.body.z) < 40).sort((a, b) => sv.boards[a.id] - sv.boards[b.id])[0];
    if (broken) {
      const [x, z] = insideOf(broken, 1.1);
      this.walk(dt, x, z);
      this.use = Math.hypot(broken.x - e.body.x, broken.z - e.body.z) < 2.2;
      return;
    }
    this.walk(dt, HOLD[0], HOLD[1]);
  }
}

export function run(h: Host, hands: Hand[], seconds: number, until?: () => boolean): void {
  let acc = 0;
  for (let i = 0; i < seconds / SIM_DT; i++) {
    acc += SIM_DT;
    if (acc >= 0.05) {
      for (const hand of hands) hand.tick(acc);
      acc = 0;
    }
    h.step(SIM_DT);
    if (until?.()) return;
  }
}

export { rayFoe };
