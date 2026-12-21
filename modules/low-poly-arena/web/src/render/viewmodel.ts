import {
  AdditiveBlending, Color, DirectionalLight, Group, LightProbe, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, Vector3,
  type Texture,
} from 'three';
import { GeoBuilder } from './geo.ts';
import { NadeView, type NadeVm } from './nadeview.ts';
import { applyCamo, detailCamo } from './camo.ts';
import { CAMO_FACES, camoUniforms, type CamoDetail, patchCamo, setCamoLook } from './camoshader.ts';
import type { Gun } from './guns.ts';
import { GUN_MAKERS } from './guns2.ts';
import { BLADE, reloadSeconds, RIFLE, SHOTGUN, SNIPER, SPINDLE, WEAPONS } from '../combat.ts';
import { CYCLE, magPhases, shellFracs } from '../weapons/phases.ts';
import { SPECS } from '../weapons/specs.ts';
import { add, clipSeconds, idle, isInspect, REST, sample, shudder, type Clip, type Pose } from './meleepose.ts';
import { glowTexture } from './sprites.ts';
import { clamp } from '../../../../../web-shared/src/util.ts';

export interface VmState {
  speed: number;
  onGround: boolean;
  weapon: number;
  reloadFrac: number;
  // Rounds going in one at a time during a reload, for a gun that loads like that.
  shells?: number;
  // Rounds in the gun when the reload began, which sets how long the reload is.
  have?: number;
  dyaw: number;
  dpitch: number;
  alive: boolean;
  sprinting: boolean;
  sliding: boolean;
  climbing: boolean;
  aim: number;
  // Metres walked, which drives the bob so that it keeps step with the feet.
  walked: number;
  // 1 in full sun, 0 in shade.
  sunlit: number;
  // How much the camera and gun move on their own, 0 to 1.
  motion: number;
  // The grenade hand, when it is in use.
  nade?: NadeVm;
}

const SCALE = 0.6;
export const HIP: Array<[number, number, number]> = SPECS.map((w) => w.view.hip);
export const AIM_Z = SPECS.map((w) => w.view.aimZ);
// Kick scale.
export const HEAVY = SPECS.map((w) => w.view.heavy);
const CYCLES = SPECS.map((w) => w.action !== undefined);
const CYCLE_SECS = SPECS.map((w) => w.action?.cycle ?? 0.7);

// How long after a shot a running player lowers the gun again.
const LOWER_AFTER = 0.6;

// A value that overshoots a little and settles, for recoil, landing and sway.
class Spring {
  x = 0;
  private v = 0;
  constructor(private readonly stiff: number, private readonly damp: number) {}
  push(v: number): void {
    this.v += v;
  }
  step(dt: number, target = 0): number {
    const n = Math.ceil(dt / 0.008);
    for (let i = 0; i < n; i++) {
      this.v += ((target - this.x) * this.stiff - this.v * this.damp) * (dt / n);
      this.x += this.v * (dt / n);
    }
    return this.x;
  }
}

const ease = (t: number): number => {
  const k = clamp(t, 0, 1);
  return k * k * (3 - 2 * k);
};
// Rises over a..b and falls over c..d.
const hump = (t: number, a: number, b: number, c: number, d: number): number => ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)));

export class ViewModel {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(58, 1, 0.01, 10);
  // Turned with the player, so sunlight and reflections stay put in the world while the gun turns.
  private readonly rig = new Group();
  private readonly holder = new Group();
  private readonly guns: Gun[];
  private readonly sun = new DirectionalLight();
  private readonly probe = new LightProbe();
  private readonly flash = new Group();
  private readonly flashMat: MeshBasicMaterial;
  private readonly nadeView: NadeView;
  private readonly left: Group;
  private readonly right: Group;
  private readonly materials: MeshStandardMaterial[];
  private readonly camoLook = camoUniforms();
  private camo = 0;
  private detail: CamoDetail = CAMO_FACES;
  private t = 0;
  private sunPower = 1;
  private lit = 1;
  private readonly kickZ = new Spring(260, 20);
  private readonly kickP = new Spring(240, 17);
  private readonly kickR = new Spring(200, 14);
  private readonly drop = new Spring(150, 15);
  private readonly swayX = new Spring(120, 15);
  private readonly swayY = new Spring(120, 15);
  private readonly run = new Spring(90, 17);
  private readonly slide = new Spring(80, 14);
  private flashLeft = 0;
  private raise = 1;
  private pump = 1;
  private weapon = RIFLE;
  private clip: { name: Clip; age: number } | null = null;
  private struck = -1;
  // A blow that lands holds the swing still for a moment, which is what makes it feel solid.
  private hold = 0;
  private swings = 0;
  // How fast the spindle's barrels are turning, 0 to 1.
  private spinV = 0;
  // Seconds since the last shot: a gun being fired is held level, also at a run.
  private quiet = 9;

  constructor() {
    const std = (roughness: number, metalness: number): MeshStandardMaterial => new MeshStandardMaterial({ vertexColors: true, roughness, metalness });
    const dull = std(0.62, 0.05);
    const metal = std(0.4, 0.6);
    const cloth = std(0.95, 0);
    const body = std(0.62, 0.05);
    const accent = std(0.5, 0.2);
    body.name = 'gun-body';
    accent.name = 'gun-accent';
    for (const m of [dull, metal, body, accent]) patchCamo(m, this.camoLook);
    this.materials = [dull, metal, cloth, body, accent];
    const glow = new MeshBasicMaterial({ vertexColors: true });
    this.scene.add(this.probe, this.sun, this.sun.target, this.rig);
    this.guns = GUN_MAKERS.map((make) => make({ dull, metal, glow, body, accent }));
    this.holder.add(...this.guns.map((g) => g.group));
    this.left = this.hand(cloth, [-0.2, -0.2, 0.3], false);
    this.right = this.hand(cloth, [0.12, -0.22, 0.28], true);
    this.holder.add(this.left, this.right);
    this.nadeView = new NadeView(this.hand(cloth, [0.12, -0.22, 0.28], true), this.hand(cloth, [-0.2, -0.2, 0.3], false), std(0.55, 0.3), SCALE);
    this.rig.add(this.nadeView.group);
    this.flashMat = new MeshBasicMaterial({ map: glowTexture(), color: new Color(9, 5.2, 2), blending: AdditiveBlending, depthWrite: false, transparent: true });
    for (const turn of [0, Math.PI / 2]) {
      const long = new Mesh(new PlaneGeometry(0.13, 0.26), this.flashMat);
      long.rotation.set(-Math.PI / 2, 0, 0);
      long.position.z = -0.07;
      const g = new Group();
      g.rotation.z = turn;
      g.add(long);
      this.flash.add(g);
    }
    this.flash.add(new Mesh(new PlaneGeometry(0.2, 0.2), this.flashMat));
    this.flash.visible = false;
    this.holder.add(this.flash);
    this.holder.scale.setScalar(SCALE);
    this.rig.add(this.holder);
    this.select(0);
  }

  // A gloved fist at the origin with a sleeve running back to `elbow`.
  private hand(mat: MeshStandardMaterial, elbow: [number, number, number], right: boolean): Group {
    const g = new GeoBuilder();
    const glove = 0x2b2f36;
    const s = right ? 1 : -1;
    g.block(-0.026, -0.026, -0.036, 0.026, 0.022, 0.032, glove, 0.011);
    for (let i = 0; i < 4; i++) g.block(-0.03 * s - 0.011, -0.006 - 0.001 * i, -0.036 + i * 0.018, -0.03 * s + 0.011, 0.02, -0.021 + i * 0.018, 0x363b43, 0.005);
    g.block(s * 0.02 - 0.009, 0.002, -0.03, s * 0.02 + 0.009, 0.036, 0.004, 0x363b43, 0.006);
    const wrist = [elbow[0] * 0.14, elbow[1] * 0.14 - 0.006, elbow[2] * 0.14];
    const mid = [elbow[0] * 0.3, elbow[1] * 0.3, elbow[2] * 0.3];
    g.bar(wrist, mid, 0.027, 0.031, 9, 0x23272d);
    g.bar(mid, elbow, 0.034, 0.052, 9, 0x46566b);
    const grp = new Group();
    grp.add(new Mesh(g.build(), mat));
    return grp;
  }

  // The gun is lit by the same sky and sun as the world around it.
  setLight(harmonics: Array<[number, number, number]>, sunDir: Vector3, sun: [number, number, number], env: Texture): void {
    harmonics.forEach((c, i) => this.probe.sh.coefficients[i].set(...c));
    this.sun.position.copy(sunDir);
    this.sun.color.setRGB(1, sun[1] / sun[0], sun[2] / sun[0]);
    this.sunPower = sun[0] * 0.85;
    for (const m of this.materials) {
      m.envMap = env;
      m.envMapIntensity = 0.8;
      m.needsUpdate = true;
    }
    // The reflection already carries the ambient light for these materials, so the probe only tops up.
    this.probe.intensity = 0.25;
  }

  // The camo on every weapon that comes to hand; 0 takes it off.
  setCamo(id: number): void {
    this.camo = id;
    this.dress();
  }

  // How much of the camo's finish is drawn, by the quality setting.
  setDetail(detail: CamoDetail): void {
    this.detail = detail;
    this.dress();
  }

  // Only the gun in hand is painted, so a choice costs one gun's work and not all of theirs.
  private dress(): void {
    const { group } = this.guns[this.weapon];
    applyCamo(group, this.camo);
    if (this.detail !== CAMO_FACES) detailCamo(group);
    setCamoLook(this.camoLook, this.camo, this.detail);
  }

  // How far the gun's own sight stands off the middle of the screen, in metres in front of the eye; endless while no gun is up.
  get sightOff(): number {
    if (!this.holder.visible) return Infinity;
    return Math.hypot(this.holder.position.x, this.holder.position.y + this.guns[this.weapon].sight * SCALE);
  }

  private select(w: number): void {
    this.weapon = w;
    this.guns.forEach((g, i) => (g.group.visible = i === w));
    this.dress();
    this.flash.position.set(0, 0.008, this.guns[w].muzzle - 0.03);
  }

  kick(weapon: number): void {
    this.quiet = 0;
    this.run.x *= 0.35;
    if (this.clip && isInspect(this.clip.name)) this.clip = null;
    const heavy = HEAVY[weapon] ?? 1;
    if (weapon === BLADE) {
      this.swing(this.swings++ % 2 === 0 ? 'slashA' : 'slashB');
      return;
    }
    if (weapon === SPINDLE) this.spinV = Math.min(1, this.spinV + 0.14);
    this.kickZ.push(0.62 * heavy);
    this.kickP.push((heavy > 1 ? 1.5 : 0.5) * heavy * 0.55);
    this.kickR.push((Math.random() - 0.5) * 1.6 * heavy);
    if (weapon === BLADE) return;
    const size = SPECS[weapon].view.flash ?? (heavy > 1.4 ? 1.35 : 0.8);
    this.flashLeft = size > 0 ? 0.05 : 0;
    this.flash.rotation.z = Math.random() * 6.28;
    this.flash.scale.setScalar(size * (0.8 + Math.random() * 0.5));
    if (CYCLES[weapon]) this.pump = 0;
  }

  // The quick strike with whatever is in hand: the blade cuts, anything else is swung as a bash.
  strike(weapon: number, heavy = false): void {
    this.swing(heavy ? 'stab' : weapon === BLADE ? (this.swings++ % 2 === 0 ? 'slashA' : 'slashB') : 'bash');
  }

  // Holds the weapon up to be looked at; pressed again it is put down.
  inspect(): void {
    if (this.clip) {
      if (isInspect(this.clip.name)) this.putDown();
      return;
    }
    this.clip = { name: this.weapon === BLADE ? 'inspectBlade' : 'inspect', age: 0 };
  }

  // Straight to the last part of the clip, so the weapon comes home instead of jumping.
  private putDown(): void {
    if (this.clip && isInspect(this.clip.name)) this.clip.age = Math.max(this.clip.age, clipSeconds(this.clip.name) * 0.93);
  }

  private swing(name: Clip): void {
    this.clip = { name, age: 0 };
    this.flashLeft = 0;
  }

  // The blow landed on somebody.
  struckTarget(): void {
    this.struck = 0;
    this.hold = 0.065;
  }

  land(force: number): void {
    this.drop.push(-0.5 * force);
  }

  // Where spent cases leave the gun, as seen from the eye.
  port(out: Vector3): Vector3 {
    this.holder.updateWorldMatrix(true, false);
    return this.holder.localToWorld(out.set(...this.guns[this.weapon].port));
  }

  update(dt: number, s: VmState, turn: Quaternion): void {
    this.t += dt;
    this.camera.quaternion.copy(turn);
    this.rig.quaternion.copy(turn);
    this.lit += (s.sunlit - this.lit) * Math.min(1, dt * 7);
    this.sun.intensity = this.sunPower * (0.06 + 0.94 * this.lit);
    for (const m of this.materials) m.envMapIntensity = 0.8 + 0.3 * this.lit;
    if (s.weapon !== this.weapon) {
      this.raise = 0;
      this.pump = 1;
      this.select(s.weapon);
      this.clip = null;
      if (s.weapon === BLADE) this.swing('draw');
    }
    if (s.reloadFrac > 0 || s.aim > 0.1 || s.sprinting || s.sliding || s.climbing || !s.alive || (s.nade !== undefined && s.nade.phase !== 'idle')) this.putDown();
    const gun = this.guns[this.weapon];
    this.raise = Math.min(1, this.raise + dt * 3.2);
    this.pump = Math.min(1, this.pump + dt / CYCLE_SECS[this.weapon]);
    this.spinV *= Math.exp(-dt * 1.7);
    const spinner = this.guns[SPINDLE].spin;
    if (spinner) spinner.rotation.z += this.spinV * dt * 38;
    this.flashLeft -= dt;
    this.flash.visible = this.flashLeft > 0 && s.alive;
    this.flashMat.opacity = clamp(this.flashLeft / 0.05, 0, 1);

    const was = this.nadeView.blend;
    this.nadeView.update(dt, s.nade, this.t);
    if (was > 0.5 && this.nadeView.blend <= 0.5) this.raise = 0;
    this.holder.visible = this.nadeView.blend < 0.9;
    const aim = ease(s.aim);
    const hip = HIP[this.weapon];
    const still = (1 - aim * 0.88) * s.motion;
    const moving = still * clamp(s.speed / 6, 0, 1.25) * (s.onGround && !s.sliding ? 1 : 0.08);
    const beat = s.walked * 1.42;
    const bobX = Math.cos(beat) * 0.0085 * moving;
    const bobY = -Math.abs(Math.sin(beat)) * 0.0105 * moving;
    const breathe = Math.sin(this.t * 1.5) * 0.0011 * still;
    const sx = this.swayX.step(dt, clamp(s.dyaw * 0.5, -0.03, 0.03) * still);
    const sy = this.swayY.step(dt, clamp(-s.dpitch * 0.5, -0.025, 0.025) * still);
    const kz = this.kickZ.step(dt);
    const kp = this.kickP.step(dt);
    const kr = this.kickR.step(dt);
    const down = this.drop.step(dt);
    this.quiet += dt;
    const run = this.run.step(dt, s.sprinting && s.reloadFrac === 0 && this.quiet > LOWER_AFTER ? 1 : 0);
    const slide = this.slide.step(dt, s.sliding ? 1 : 0);
    const raise = 1 - ease(this.raise);
    const r = s.reloadFrac;
    const tilt = r > 0 ? hump(r, 0, 0.18, 0.82, 1) : 0;
    const climb = s.climbing ? 1 : 0;

    const m = this.meleePose(dt, s.weapon === BLADE);
    this.holder.position.set(
      m.x + hip[0] * (1 - aim) + bobX + sx - run * 0.02 - slide * 0.02,
      m.y + hip[1] * (1 - aim) - this.nadeView.blend * 0.3 - gun.sight * SCALE * aim + bobY + breathe + sy + down * 0.16 - raise * 0.22 - tilt * 0.015 - run * 0.012 - climb * 0.09,
      m.z + hip[2] * (1 - aim) + AIM_Z[this.weapon] * aim + kz * 0.055 * (1 - aim * 0.45) + run * 0.02,
    );
    this.holder.rotation.set(
      m.rx + kp * 0.075 * (1 - aim * 0.6) + sy * 1.4 - raise * 0.7 + tilt * 0.28 - run * 0.16 + down * 0.4 + bobY * 1.5,
      m.ry + 0.045 * (1 - aim) + sx * 2.2 + run * 0.62 + tilt * 0.22 + bobX * 2,
      m.rz + kr * 0.02 * (1 - aim * 0.5) - sx * 2 + tilt * -0.42 + run * 0.16 + slide * 0.34,
    );
    this.animateParts(gun, r, s.have ?? WEAPONS[this.weapon].mag - (s.shells ?? 4), s.shells ?? 4);
  }

  private meleePose(dt: number, blade: boolean): Pose {
    let pose = blade ? idle(this.t) : REST;
    if (this.clip) {
      this.hold = Math.max(0, this.hold - dt);
      if (this.hold === 0) this.clip.age += dt;
      const secs = clipSeconds(this.clip.name);
      pose = add(pose, sample(this.clip.name, this.clip.age / secs));
      if (this.clip.age >= secs) this.clip = null;
    }
    if (this.struck >= 0) {
      this.struck += dt;
      pose = add(pose, shudder(this.struck));
      if (this.struck > 0.4) this.struck = -1;
    }
    return pose;
  }

  // The loading hand: how far it is up at a round going in, how far in it reaches, and where the forend stroke runs.
  private handLoad(r: number, have: number, shells: number): { load: number; reach: number; stroke: [number, number, number, number] } {
    const plan = SPECS[this.weapon].reload;
    const bump = (at: number, half: number): number => Math.max(0, 1 - Math.abs(r - at) / half);
    if (plan?.kind === 'cock') return { load: bump(plan.loadAt, 0.08), reach: hump(r, 0.02, 0.1, 0.8, 0.88), stroke: [plan.cockAt - 0.08, plan.cockAt, plan.cockAt + 0.01, plan.cockAt + 0.05] };
    const w = WEAPONS[this.weapon];
    const n = Math.max(1, shells);
    const secs = reloadSeconds(w, have);
    const fr = shellFracs(w.shell ?? 0.3, secs, n);
    const half = (0.5 * (w.shell ?? 0.3)) / secs;
    return { load: Math.max(...fr.rounds.map((f) => bump(f, half))), reach: hump(r, 0.02, 0.1, fr.strokeFrom, Math.min(1, fr.strokeFrom + 0.04)), stroke: [fr.strokeFrom, fr.pump - 0.01, fr.pump + 0.01, 1] };
  }

  private animateParts(gun: Gun, r: number, have: number, shells: number): void {
    const l = gun.leftHand;
    this.right.position.set(...gun.rightHand);
    this.left.position.set(...l);
    let pull = 0;
    if (CYCLES[this.weapon] && this.pump < 1) pull = hump(this.pump, CYCLE.start, CYCLE.top, CYCLE.hold, CYCLE.end);
    if (r > 0 && gun.mag) {
      const p = magPhases(WEAPONS[this.weapon], have);
      const out = hump(r, p.outStart, p.outEnd, p.inStart, p.inEnd);
      gun.mag.position.set(0, -0.34 * out, 0.05 * out);
      gun.mag.visible = r < p.outEnd || r > p.inStart;
      const reach = hump(r, 0.04, p.outStart + 0.02, p.inEnd + 0.04, Math.min(0.97, p.inEnd + 0.16));
      this.left.position.set(l[0] * (1 - reach) - 0.005, l[1] + (-0.12 - l[1]) * reach - 0.3 * out, l[2] + (-0.1 - l[2]) * reach + 0.06 * out);
      pull = Math.max(pull, hump(r, p.pullStart, p.pullPeak, p.pullHold, p.pullEnd));
    } else if (r > 0) {
      const { load, reach, stroke } = this.handLoad(r, have, shells);
      this.left.position.set(l[0], l[1] + (-0.1 + load * 0.045 - l[1]) * reach, l[2] + (-0.06 - l[2]) * reach);
      pull = Math.max(pull, hump(r, ...stroke));
    } else if (gun.mag) {
      gun.mag.position.set(0, 0, 0);
      gun.mag.visible = true;
    }
    if (!gun.action) return;
    gun.action.position.z = pull * gun.travel;
    if (this.weapon === SHOTGUN) this.left.position.z += pull * gun.travel;
    if (this.weapon === SNIPER && pull > 0) this.right.position.set(0.05, 0.0, 0.07 + pull * gun.travel);
  }

  resize(aspect: number, fov: number): void {
    this.camera.aspect = aspect;
    this.camera.fov = clamp(fov * 0.66, 38, 60);
    this.camera.updateProjectionMatrix();
  }
}
