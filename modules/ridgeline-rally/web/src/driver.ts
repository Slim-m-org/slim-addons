import { botDrive, newBotMem, SKILL, type BotCfg, type BotMem } from './bot.ts';
import { groundAt, newGround } from './ground.ts';
import { BOOST_PAD_S, giveBoost, newKart, TOP_SPEED, spinOut, stepKart, type Controls, type Ground, type Kart, type KartEvents } from './kart.ts';
import { loopDelta, type Near, type Track } from './track.ts';
import type { TrackDef } from './trackdefs.ts';

export interface StepNews { wall: number; driftStarted: boolean; turbo: number; pad: boolean; respawned: boolean; recovered: boolean }

const PAD_HALF_LEN = 5;
const PAD_HALF_WIDTH = 3.2;
const STUCK_RESPAWN_S = 7;
export const OFFROAD_RESPAWN_S = 3;
const ZERO: Controls = { throttle: 0, steer: 0, drift: false };

export interface PadSpot { x: number; z: number; yaw: number }

// The kart this page drives: the player's own, with the road under it, lap progress and the rest of the local rules.
export class Driver {
  // The room's top speed; the host decides it and every page drives at it.
  top = TOP_SPEED;
  k: Kart = newKart();
  px = 0;
  pz = 0;
  pyaw = 0;
  py = 0;
  hint = 0;
  prog = 0;
  lastS = 0;
  wrongT = 0;
  stuckT = 0;
  offT = 0;
  readonly news: StepNews = { wall: 0, driftStarted: false, turbo: 0, pad: false, respawned: false, recovered: false };
  pads: PadSpot[] = [];
  private readonly ground: Ground = newGround();
  private readonly near = {} as Near;
  private readonly mem: BotMem = newBotMem();
  private readonly cfg: BotCfg = { skill: SKILL[1], lane: 0 };
  private readonly ctl: Controls = { throttle: 0, steer: 0, drift: false };

  constructor(public track: Track, def: TrackDef) {
    this.setTrack(track, def);
  }

  setTrack(track: Track, def: TrackDef): void {
    this.track = track;
    this.pads = def.pads.map(([f, lat]) => {
      const p = track.at(f * track.length, lat * track.at(f * track.length).hw);
      return { x: p.x, z: p.z, yaw: p.yaw };
    });
  }

  // Parks the kart on the grid spot `s` metres from the line (negative is behind it).
  place(s: number, lateral: number): void {
    const at = this.track.at(s, lateral);
    this.k = newKart(at.x, at.z, at.yaw, at.y, this.top);
    this.snapPrev();
    this.track.nearest(at.x, at.z, 0, this.near);
    this.hint = this.near.i;
    this.lastS = this.near.s;
    this.prog = s;
    this.wrongT = 0;
    this.stuckT = 0;
    this.offT = 0;
    this.mem.hint = this.near.i;
    this.mem.drifting = false;
    this.mem.stuckT = 0;
    this.mem.reverseT = 0;
  }

  // Picks the kart up where the race says it is, for a page that joins a race already under way.
  resume(x: number, z: number, yaw: number, vx: number, vz: number, prog: number): void {
    this.place(0, 0);
    const k = this.k;
    k.x = x;
    k.z = z;
    k.yaw = yaw;
    k.vx = vx;
    k.vz = vz;
    this.track.nearest(x, z, 0, this.near);
    k.y = this.near.y;
    this.hint = this.near.i;
    this.lastS = this.near.s;
    this.prog = prog;
    this.mem.hint = this.near.i;
    this.snapPrev();
  }

  private snapPrev(): void {
    this.px = this.k.x;
    this.pz = this.k.z;
    this.pyaw = this.k.yaw;
    this.py = this.k.y;
  }

  // Back on the road, facing the right way, from a standstill.
  respawn(): void {
    const s = this.near.s;
    const lane = Math.max(-this.near.hw * 0.4, Math.min(this.near.hw * 0.4, this.near.lat));
    const keep = this.prog - this.lastS;
    this.place(s, lane);
    this.prog = keep + s;
    this.lastS = s;
    this.news.respawned = true;
  }

  // One fixed step. `auto` drives the kart itself, for after the finish.
  step(dt: number, input: Controls, frozen: boolean, auto: boolean): StepNews {
    this.snapPrev();
    this.k.top = this.top;
    const n = this.news;
    n.wall = 0;
    n.driftStarted = false;
    n.turbo = 0;
    n.pad = false;
    n.respawned = false;
    n.recovered = false;
    let c: Controls = frozen ? ZERO : input;
    if (auto && !frozen) c = botDrive(this.k, this.track, this.mem, this.cfg, dt, this.near, this.ctl);
    groundAt(this.track, this.k.x, this.k.z, this.hint, this.k.yaw, this.ground, this.near);
    this.hint = this.near.i;
    const ev: KartEvents = stepKart(this.k, c, dt, this.ground);
    n.wall = ev.wall;
    n.driftStarted = ev.driftStarted;
    n.turbo = ev.turbo;
    if (!frozen) {
      this.prog += loopDelta(this.lastS, this.near.s, this.track.length);
      this.lastS = this.near.s;
      this.pads.forEach((p) => {
        const dx = this.k.x - p.x;
        const dz = this.k.z - p.z;
        const along = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw);
        const across = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw);
        if (Math.abs(along) < PAD_HALF_LEN && Math.abs(across) < PAD_HALF_WIDTH + 1.2 && !n.pad && this.k.boostT < BOOST_PAD_S * 0.8) {
          giveBoost(this.k, BOOST_PAD_S, 1.4);
          n.pad = true;
        }
      });
      const heading = this.near.tx * this.k.vx + this.near.tz * this.k.vz;
      this.wrongT = heading < -3 ? this.wrongT + dt : Math.max(0, this.wrongT - dt * 2);
      const slow = Math.hypot(this.k.vx, this.k.vz) < 1.2 && !auto;
      this.stuckT = slow && input.throttle !== 0 ? this.stuckT + dt : 0;
      this.offT = this.k.offroad && !auto ? this.offT + dt : 0;
      if (this.stuckT > STUCK_RESPAWN_S || this.offT > OFFROAD_RESPAWN_S) {
        n.recovered = this.offT > OFFROAD_RESPAWN_S;
        this.respawn();
      }
    }
    return n;
  }

  // The host says a pod got this kart: it spins, and only the host decided the shield was down.
  struck(): void {
    spinOut(this.k);
  }

  hitSlick(): boolean {
    if (this.k.shieldT > 0) {
      this.k.shieldT = 0;
      return false;
    }
    spinOut(this.k);
    return true;
  }

  get wrongWay(): boolean {
    return this.wrongT > 1.2;
  }

  get lap(): number {
    return Math.max(0, Math.floor(this.prog / this.track.length));
  }

  alpha(a: number): { x: number; z: number; yaw: number; y: number } {
    let dy = this.k.yaw - this.pyaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    return { x: this.px + (this.k.x - this.px) * a, z: this.pz + (this.k.z - this.pz) * a, yaw: this.pyaw + dy * a, y: this.py + (this.k.y - this.py) * a };
  }
}
