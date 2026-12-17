import { eyeHeight, lineOfSight, SHOT_ANGLE, WEAPONS } from '../src/combat.ts';
import { SIM_DT } from '../src/consts.ts';
import { Host, type HostEnt } from '../src/host.ts';
import { findRoute, nodeAt, stationNav } from '../src/survival/nav.ts';
import { rayFoe, ST_DYING } from '../src/survival/foes.ts';
import { BOARDS, DOORS, insideOf, OPENINGS, STATIONS } from '../src/survival/layout.ts';
import { svOf } from '../src/survival/game.ts';
import { FLAG_GROUND, FLAG_PLAYING, FLAG_RELOAD, type StateMsg } from '../src/wire.ts';

export const advance = (h: Host, seconds: number, each?: (t: number) => void): void => {
  for (let i = 0; i < seconds / SIM_DT; i++) {
    each?.(i * SIM_DT);
    h.step(SIM_DT);
  }
};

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
      f: flags, w: this.weapon, rc: e.rc, sh: shots, ...(this.use ? { v: 1 } : {}),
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
      const ty = f.body.y + (f.kind === 1 ? 0.65 : 1.3);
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
    const nav0 = stationNav();
    const spot = nav0.nodes[nodeAt(nav0, x, z)];
    [x, z] = [spot.x, spot.z];
    if (Math.hypot(e.body.x - x, e.body.z - z) < 0.35) return true;
    if (!this.goal || this.goal[0] !== x || this.goal[1] !== z || this.route.length === 0) {
      this.goal = [x, z];
      const nav = stationNav();
      const gates = { open: (g: number) => (g < DOORS.length ? (svOf(this.h).doors & (1 << g)) !== 0 : svOf(this.h).boards[g - DOORS.length] <= 0) };
      this.route = findRoute(nav, nodeAt(nav, e.body.x, e.body.z), nodeAt(nav, x, z), gates);
    }
    const nav = stationNav();
    const next = this.route.length ? nav.nodes[this.route[0]] : { x, z };
    const dx = next.x - e.body.x;
    const dz = next.z - e.body.z;
    const d = Math.hypot(dx, dz);
    const step = Math.min(d, 4.2 * dt);
    if (d < 0.2 && this.route.length) this.route.shift();
    else if (d > 1e-3) {
      e.body.x += (dx / d) * step;
      e.body.z += (dz / d) * step;
    }
    return false;
  }

  // One 50 ms decision, called as often as the host would hear from a real page.
  tick(dt: number): void {
    const sv = svOf(this.h);
    const e = this.ent;
    const t = this.h.t;
    let flags = FLAG_GROUND;
    const shots: StateMsg['sh'] = [];
    this.use = false;
    const aim = e.alive && this.aims ? this.aimAt() : null;
    const owned = svOf(this.h).players.get(e.slot)?.owned ?? 1;
    const wanted = (owned & 2) !== 0 && (!aim || aim.d < 9) ? 1 : 0;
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
      if (aim.d < 2.6) this.retreat(dt);
    } else this.errand(dt);
    this.send(flags, shots);
  }

  // Backs off towards the part of the hall furthest from every foe, shooting as it goes.
  private retreat(dt: number): void {
    const sv = svOf(this.h);
    let best: [number, number] = [-1.2, -0.6];
    let far = -1;
    for (const c of [[-1.2, -0.6], [4, -3.5], [-4.5, 2.5], [4, 2], [-4, -3.5], [2, -3.5], [-2, 2.5]] as Array<[number, number]>) {
      const others = [...sv.players.values()].filter((p) => p.slot !== this.ent.slot).map((p) => this.h.ents.get(p.slot)!).map((o) => Math.hypot(o.body.x - c[0], o.body.z - c[1]) * 0.5);
      const near = Math.min(...sv.foes.filter((f) => f.state !== ST_DYING).map((f) => Math.hypot(f.body.x - c[0], f.body.z - c[1])), ...others, 99);
      if (near > far) {
        far = near;
        best = c;
      }
    }
    this.walk(dt, best[0], best[1]);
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
    const wall = STATIONS[0];
    if (this.buys && !(sv.players.get(e.slot)!.owned & 2) && sv.players.get(e.slot)!.points >= wall.cost) {
      this.walk(dt, wall.x - 0.9, wall.z);
      this.use = Math.hypot(wall.x - e.body.x, wall.z - e.body.z) < 1.8;
      return;
    }
    const door = this.buys ? DOORS.find((d) => (sv.doors & (1 << d.id)) === 0 && (sv.players.get(e.slot)?.points ?? 0) >= d.cost && d.id === 0) : undefined;
    if (door) {
      this.walk(dt, door.x - 0.9, door.z);
      this.use = Math.hypot(door.x - e.body.x, door.z - e.body.z) < 2.1;
      return;
    }
    const broken = OPENINGS.filter((o) => sv.boards[o.id] < BOARDS && o.area === 0).sort((a, b) => sv.boards[a.id] - sv.boards[b.id])[0];
    if (broken) {
      const [x, z] = insideOf(broken, 1.1);
      this.walk(dt, x, z);
      this.use = Math.hypot(broken.x - e.body.x, broken.z - e.body.z) < 2.2;
      return;
    }
    this.walk(dt, -1.2, -0.6);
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
