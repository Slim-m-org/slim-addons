import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, MeshStandardMaterial, OctahedronGeometry, Quaternion, Vector3, type Group, type Material, type Scene,
} from 'three';
import { BLADE, SNIPER, WEAPONS } from '../combat.ts';
import { easeStance, hipHeight, leanOf, legAngles, strideOf, THIGH, UPRIGHT, type Stance } from '../hitbox.ts';
import type { ViewEnt } from '../interp.ts';
import { GeoBuilder } from './geo.ts';
import { GUN_MAKERS } from './guns2.ts';
import { applyCamo, shapeMaterials } from './camo.ts';
import { armSwing } from './meleepose.ts';
import { SWING_SECONDS } from '../melee.ts';
import { dress } from './surface.ts';

const CAP = 64;
const CLOTH = 0x3a3f47;
const GEAR = 0x23272e;
const WHITE = 0xe9e9e9;
const WHITE_FLASH = new Color(1, 1, 1);
const FLINCH_MS = 230;
const SWING_MS = SWING_SECONDS * 1000;

type Where = 'thighL' | 'thighR' | 'shinL' | 'shinR' | 'torso' | 'head' | 'aim' | 'antenna';

// Parts that belong to one pose only: the arms round a gun, or the arms up on a zipline's handle.
interface Part { mesh: InstancedMesh; where: Where; tint: boolean; mode?: 'gun' | 'zip' | 'fin' | 'bar' }

// One geometry out of a gun's parts, for seeing it in somebody else's hands.
function whole(gun: Group): BufferGeometry {
  const geos: BufferGeometry[] = [];
  gun.traverse((o) => (o as Mesh).isMesh && geos.push((o as Mesh).geometry));
  const out = new BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const total = geos.reduce((n, g) => n + g.getAttribute(name).array.length, 0);
    const all = new Float32Array(total);
    let at = 0;
    for (const g of geos) {
      all.set(g.getAttribute(name).array as Float32Array, at);
      at += g.getAttribute(name).array.length;
    }
    out.setAttribute(name, new BufferAttribute(all, 3));
  }
  return out;
}

function leg(): { thigh: BufferGeometry; shin: BufferGeometry } {
  const thigh = new GeoBuilder();
  thigh.bar([0, 0.02, 0], [0, -THIGH, 0], 0.105, 0.078, 8, CLOTH);
  thigh.block(-0.075, -0.3, -0.04, 0.075, -0.14, 0.06, GEAR, 0.02);
  const shin = new GeoBuilder();
  shin.bar([0, 0.02, 0], [0, -0.36, 0.01], 0.078, 0.06, 8, CLOTH);
  shin.block(-0.062, -0.06, -0.1, 0.062, 0.07, -0.03, GEAR, 0.025);
  shin.block(-0.065, -0.47, -0.17, 0.065, -0.36, 0.085, 0x191c21, 0.03);
  shin.block(-0.06, -0.38, -0.07, 0.06, -0.24, 0.075, 0x191c21, 0.025);
  return { thigh: thigh.build(), shin: shin.build() };
}

function torso(): { tinted: BufferGeometry; fixed: BufferGeometry } {
  const t = new GeoBuilder();
  t.block(-0.2, 0.08, -0.115, 0.2, 0.56, 0.115, WHITE, 0.07);
  t.block(-0.27, 0.42, -0.085, -0.15, 0.57, 0.085, WHITE, 0.05);
  t.block(0.15, 0.42, -0.085, 0.27, 0.57, 0.085, WHITE, 0.05);
  const f = new GeoBuilder();
  f.block(-0.165, -0.04, -0.11, 0.165, 0.12, 0.11, CLOTH, 0.04);
  f.block(-0.18, 0.07, -0.125, 0.18, 0.12, 0.125, GEAR, 0.015);
  f.block(-0.155, 0.17, -0.16, 0.155, 0.48, -0.09, GEAR, 0.035);
  for (const x of [-0.1, 0, 0.1]) f.block(x - 0.042, 0.14, -0.195, x + 0.042, 0.27, -0.145, 0x2d323a, 0.014);
  f.block(-0.145, 0.14, 0.09, 0.145, 0.5, 0.23, 0x2d323a, 0.045);
  f.block(-0.1, 0.18, 0.21, 0.1, 0.34, 0.27, GEAR, 0.025);
  f.bar([0, 0.52, 0], [0, 0.64, -0.01], 0.06, 0.055, 8, 0xc99b76);
  return { tinted: t.build(), fixed: f.build() };
}

function head(): { fixed: BufferGeometry; tinted: BufferGeometry; visor: BufferGeometry } {
  const f = new GeoBuilder();
  f.block(-0.092, 0.0, -0.105, 0.092, 0.2, 0.085, 0xd1a37d, 0.04);
  f.block(-0.07, -0.012, -0.125, 0.07, 0.07, -0.05, GEAR, 0.025);
  f.block(-0.128, 0.045, -0.055, -0.1, 0.14, 0.04, GEAR, 0.012);
  f.block(0.1, 0.045, -0.055, 0.128, 0.14, 0.04, GEAR, 0.012);
  const t = new GeoBuilder();
  t.block(-0.122, 0.13, -0.135, 0.122, 0.275, 0.13, WHITE, 0.06);
  t.block(-0.118, 0.04, 0.03, 0.118, 0.17, 0.128, WHITE, 0.035);
  const v = new GeoBuilder();
  v.block(-0.098, 0.078, -0.137, 0.098, 0.142, -0.085, 0x45d8f5, 0.02);
  return { fixed: f.build(), tinted: t.build(), visor: v.build() };
}

// Arms bent around a gun, hung from the shoulders so that they rise and fall with the aim.
function arms(): { tinted: BufferGeometry; fixed: BufferGeometry } {
  const t = new GeoBuilder();
  const f = new GeoBuilder();
  const limb = (s: number[], e: number[], h: number[]): void => {
    t.bar(s, e, 0.072, 0.056, 8, WHITE);
    f.bar(e, h, 0.056, 0.04, 8, CLOTH);
    f.block(e[0] - 0.055, e[1] - 0.055, e[2] - 0.05, e[0] + 0.055, e[1] + 0.055, e[2] + 0.05, GEAR, 0.025);
    f.block(h[0] - 0.04, h[1] - 0.045, h[2] - 0.05, h[0] + 0.04, h[1] + 0.045, h[2] + 0.04, GEAR, 0.018);
  };
  limb([0.215, -0.01, 0], [0.27, -0.25, -0.09], [0.11, -0.13, -0.27]);
  limb([-0.215, -0.01, 0], [-0.16, -0.22, -0.27], [0.075, -0.1, -0.6]);
  return { tinted: t.build(), fixed: f.build() };
}

// Both arms up to a handle that rides the cable, in the frame of the shoulders.
function hangArms(): { tinted: BufferGeometry; fixed: BufferGeometry } {
  const t = new GeoBuilder();
  const f = new GeoBuilder();
  for (const s of [-1, 1]) {
    t.bar([s * 0.215, -0.01, 0], [s * 0.2, 0.3, -0.02], 0.072, 0.056, 8, WHITE);
    f.bar([s * 0.2, 0.3, -0.02], [s * 0.1, 0.6, -0.04], 0.056, 0.04, 8, CLOTH);
    f.block(s * 0.2 - 0.055, 0.245, -0.07, s * 0.2 + 0.055, 0.355, 0.03, GEAR, 0.025);
    f.block(s * 0.1 - 0.04, 0.58, -0.085, s * 0.1 + 0.04, 0.68, 0.005, GEAR, 0.018);
  }
  f.bar([-0.14, 0.66, -0.04], [0.14, 0.66, -0.04], 0.018, 0.018, 6, 0x8b939d);
  f.bar([0, 0.66, -0.04], [0, 0.74, -0.04], 0.012, 0.012, 5, 0x8b939d);
  f.bar([0, 0.72, -0.04], [0, 0.84, -0.04], 0.07, 0.07, 10, 0x565d67);
  f.bar([0, 0.78, -0.04], [0, 0.8, -0.04], 0.085, 0.085, 10, 0xd9762b);
  return { tinted: t.build(), fixed: f.build() };
}

export class CharRenderer {
  private readonly parts: Part[] = [];
  private readonly guns: InstancedMesh[];
  // One more set of gun meshes for each weapon and camo somebody in the room is holding.
  private readonly painted = new Map<string, InstancedMesh>();
  private readonly paint: (weapon: number, camo: number) => InstancedMesh;
  private readonly tips: number[];
  private readonly flash: InstancedMesh;
  private readonly glint: InstancedMesh;
  private readonly phase = new Map<number, number>();
  private readonly deadAt = new Map<number, number>();
  private readonly ease = new Map<number, Stance>();
  private readonly muzzles = new Map<number, Vector3>();
  private readonly struck = new Map<number, number>();
  private readonly flash2 = new Color();
  private readonly zero = new Matrix4().makeScale(0, 0, 0);
  private readonly tmp = new Matrix4();
  private readonly q = new Quaternion();
  private readonly joints: Record<Where, Matrix4>;
  // Told when a foot comes down, for footsteps that can be heard.
  onStep: ((v: ViewEnt) => void) | null = null;

  constructor(scene: Scene) {
    const joint = (): Matrix4 => new Matrix4();
    this.joints = { thighL: joint(), thighR: joint(), shinL: joint(), shinR: joint(), torso: joint(), head: joint(), aim: joint(), antenna: joint() };
    const make = (geo: BufferGeometry, material: Material, cast = true): InstancedMesh => {
      const mesh = new InstancedMesh(geo, material, CAP);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(CAP * 3).fill(1), 3);
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = cast;
      mesh.count = 0;
      scene.add(mesh);
      return mesh;
    };
    const cloth = dress(new MeshLambertMaterial({ vertexColors: true }));
    const shell = dress(new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1 }));
    const steel = dress(new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.5 }));
    const add = (geo: BufferGeometry, mat: Material, where: Where, tint = false, cast = true, mode?: Part['mode']): void => void this.parts.push({ mesh: make(geo, mat, cast), where, tint, mode });
    const l = leg();
    for (const w of ['thighL', 'thighR'] as const) add(l.thigh, cloth, w);
    for (const w of ['shinL', 'shinR'] as const) add(l.shin, cloth, w);
    const b = torso();
    add(b.tinted, cloth, 'torso', true);
    add(b.fixed, cloth, 'torso');
    const h = head();
    add(h.tinted, shell, 'head', true);
    add(h.fixed, cloth, 'head');
    add(h.visor, new MeshBasicMaterial({ vertexColors: true, color: new Color(1.9, 1.9, 1.9) }), 'head', false, false);
    const a = arms();
    add(a.tinted, cloth, 'aim', true, true, 'gun');
    add(a.fixed, cloth, 'aim', false, true, 'gun');
    const hang = hangArms();
    add(hang.tinted, cloth, 'aim', true, true, 'zip');
    add(hang.fixed, cloth, 'aim', false, true, 'zip');
    // A team is also told by its helmet: a fin along the top, or a bar across it.
    const fin = new GeoBuilder();
    fin.block(-0.016, 0.27, -0.12, 0.016, 0.4, 0.1, WHITE, 0.012);
    add(fin.build(), shell, 'head', true, true, 'fin');
    const bar = new GeoBuilder();
    bar.block(-0.15, 0.27, -0.1, 0.15, 0.32, 0.1, WHITE, 0.015);
    add(bar.build(), shell, 'head', true, true, 'bar');
    const mast = new GeoBuilder();
    mast.bar([0.08, 0.24, 0.05], [0.08, 0.46, 0.07], 0.008, 0.005, 5, GEAR);
    mast.block(0.062, 0.45, 0.052, 0.098, 0.486, 0.088, 0xff4a3a, 0.01, 2);
    add(mast.build(), new MeshBasicMaterial({ vertexColors: true }), 'antenna', false, false);
    const plain = { dull: steel, metal: steel, glow: steel, body: steel, accent: steel };
    const made = GUN_MAKERS.map((g) => g(plain));
    this.tips = made.map((g) => g.muzzle - 0.04);
    this.guns = made.map((g) => make(whole(g.group), steel));
    this.paint = (weapon, camo) => {
      const gun = GUN_MAKERS[weapon](shapeMaterials());
      applyCamo(gun.group, camo);
      return make(whole(gun.group), steel);
    };

    this.flash = make(new OctahedronGeometry(0.2, 0), new MeshBasicMaterial({ color: new Color(7, 4, 1.6), blending: AdditiveBlending, depthWrite: false, transparent: true }), false);
    this.glint = make(new OctahedronGeometry(1, 0), new MeshBasicMaterial({ color: new Color(6, 5.6, 4.6), blending: AdditiveBlending, depthWrite: false, transparent: true }), false);
  }

  // A mode where the fallen can be got up again leaves them lying.
  keepBodies = false;
  // The team a player is on, or -1.
  team: (slot: number) => number = () => -1;
  // The weapon camo a player chose, or 0.
  camo: (slot: number) => number = () => 0;

  update(views: ViewEnt[], timeMs: number, dt: number, eye: { x: number; y: number; z: number }, color: (slot: number, bot: boolean) => Color): void {
    let n = 0;
    let glints = 0;
    const held = new Map<InstancedMesh, number>();
    for (const v of views.slice(0, CAP)) {
      if (v.watching) continue;
      let dead = 0;
      if (!v.alive) {
        if (!this.deadAt.has(v.slot)) this.deadAt.set(v.slot, timeMs);
        dead = timeMs - this.deadAt.get(v.slot)!;
        if (dead > 2900 && !this.keepBodies) continue;
      } else this.deadAt.delete(v.slot);
      if (v.protect && Math.floor(timeMs / 90) % 2 === 0) continue;
      this.pose(v, dead, dt, timeMs);
      const side = this.team(v.slot);
      const jolt = this.jolt(v.slot, timeMs);
      const c = jolt > 0 ? this.flash2.copy(color(v.slot, v.bot)).lerp(WHITE_FLASH, jolt) : color(v.slot, v.bot);
      for (const p of this.parts) {
        const hidden = (p.where === 'antenna' && !v.bot) || (p.mode === 'gun' && v.zip) || (p.mode === 'zip' && !v.zip) || (p.mode === 'fin' && side !== 0) || (p.mode === 'bar' && side !== 1);
        p.mesh.setMatrixAt(n, hidden ? this.zero : this.joints[p.where]);
        if (p.tint) p.mesh.setColorAt(n, c);
      }
      const sinceShot = timeMs - v.lastShotAt;
      const w = Math.min(this.guns.length - 1, Math.max(0, v.weapon));
      const back = sinceShot < 130 ? (1 - sinceShot / 130) * 0.06 : 0;
      const gun = this.tmp.copy(this.joints.aim).multiply(new Matrix4().makeTranslation(0.09, -0.045, -0.33 + back)).multiply(new Matrix4().makeScale(1.12, 1.12, 1.12));
      const mesh = this.gunMesh(w, this.camo(v.slot));
      const slotAt = held.get(mesh) ?? 0;
      held.set(mesh, slotAt + 1);
      mesh.setMatrixAt(slotAt, gun);
      const tip = this.tips[w];
      const m = this.muzzles.get(v.slot) ?? new Vector3();
      this.muzzles.set(v.slot, m.set(0, 0.01, tip).applyMatrix4(gun));
      if (sinceShot < 70 && v.alive && !v.zip && !WEAPONS[w].melee) {
        const s = 0.5 + (1 - sinceShot / 70) * 0.8;
        this.flash.setMatrixAt(n, new Matrix4().compose(m, this.q.setFromAxisAngle(new Vector3(0, 0, 1), timeMs), new Vector3(s, s, s * 1.5)));
      } else this.flash.setMatrixAt(n, this.zero);
      const size = this.glintSize(v, eye);
      if (size > 0) this.glint.setMatrixAt(glints++, new Matrix4().makeScale(size, size, size).setPosition(new Vector3(0, 0.09, -0.35).applyMatrix4(gun)));
      n++;
    }
    const show = (mesh: InstancedMesh, count: number): void => {
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    for (const p of this.parts) show(p.mesh, n);
    for (const g of [...this.guns, ...this.painted.values()]) show(g, held.get(g) ?? 0);
    show(this.flash, n);
    show(this.glint, glints);
  }

  private gunMesh(weapon: number, camo: number): InstancedMesh {
    if (camo <= 0) return this.guns[weapon];
    const key = `${weapon}:${camo}`;
    let mesh = this.painted.get(key);
    if (!mesh) {
      mesh = this.paint(weapon, camo);
      this.painted.set(key, mesh);
    }
    return mesh;
  }

  private pose(v: ViewEnt, dead: number, dt: number, timeMs: number): void {
    const was = this.phase.get(v.slot) ?? 0;
    const ph = v.phase;
    this.phase.set(v.slot, ph);
    if (v.alive && v.ground && v.speed > 2.2 && Math.floor(ph / Math.PI) !== Math.floor(was / Math.PI)) this.onStep?.(v);
    const e = easeStance(this.ease.get(v.slot) ?? UPRIGHT, { crouch: v.crouch, ground: v.ground || !v.alive, speed: v.speed }, dt);
    this.ease.set(v.slot, e);
    const fall = Math.min(1, dead / 420);
    const limp = fall * fall * (3 - 2 * fall);
    const on = (1 - e.slide) * (1 - e.air) * (1 - limp);
    const stride = strideOf(e, v.speed, on);
    const s = Math.sin(ph);

    const j = this.joints;
    const rx = (a: number): Matrix4 => new Matrix4().makeRotationX(a);
    const at = (x: number, y: number, z: number): Matrix4 => new Matrix4().makeTranslation(x, y, z);
    const base = new Matrix4().compose(new Vector3(v.x, v.y, v.z), this.q.setFromAxisAngle(new Vector3(0, 1, 0), v.yaw), new Vector3(1, 1, 1));
    if (dead > 0) {
      const sink = this.keepBodies ? 0 : Math.max(0, (dead - 2300) / 600);
      base.multiply(at(0, 0.12 * limp - sink * 0.5, 0)).multiply(rx(1.5 * limp)).multiply(new Matrix4().makeRotationZ((v.slot % 2 ? 1 : -1) * 0.2 * limp));
    }
    const hipY = hipHeight(e, stride, ph);
    const hips = base.clone().multiply(at(0, hipY, 0));
    const legPose = (side: 1 | -1, thigh: Matrix4, shin: Matrix4): void => {
      const [thighA, knee] = legAngles(e, side, stride, ph, on);
      const a = thighA + (side > 0 ? 0.35 : -0.1) * limp;
      const bend = knee - (side > 0 ? 0.7 : 0.2) * limp;
      thigh.copy(hips).multiply(at(0.1 * side, 0, 0)).multiply(rx(a));
      shin.copy(thigh).multiply(at(0, -THIGH, 0)).multiply(rx(bend));
    };
    legPose(1, j.thighR, j.shinR);
    legPose(-1, j.thighL, j.shinL);
    const lean = leanOf(e, on);
    const breathe = Math.sin(timeMs * 0.0017 + v.slot) * 0.006;
    const jolt = this.jolt(v.slot, timeMs);
    j.torso.copy(hips).multiply(rx(lean + 0.34 * jolt)).multiply(new Matrix4().makeRotationY(s * 0.07 * stride));
    const pitch = (v.pitch - lean) * (1 - limp);
    j.head.copy(j.torso).multiply(at(0, 0.6 + breathe, -0.01)).multiply(rx(pitch * 0.75 - 0.3 * limp + 0.45 * jolt));
    j.antenna.copy(j.head);
    const lower = v.reloading ? -0.45 : 0;
    j.aim.copy(j.torso).multiply(at(0, 0.5 + breathe, 0)).multiply(rx(v.zip ? 0 : pitch + lower - 0.9 * limp));
    const since = timeMs - v.meleeAt;
    if (!v.zip && v.alive && since >= 0 && since < SWING_MS) {
      const sw = armSwing(since / SWING_MS, v.swings % 2 === 0 ? 1 : -1, v.weapon === BLADE);
      j.aim.multiply(new Matrix4().makeRotationY(sw.yaw)).multiply(at(0, 0, -sw.reach)).multiply(rx(sw.tilt));
    }
  }

  // The body snaps back and the armour flashes white when a hit is confirmed.
  flinch(slot: number, timeMs: number): void {
    this.struck.set(slot, timeMs);
  }

  private jolt(slot: number, timeMs: number): number {
    const age = timeMs - (this.struck.get(slot) ?? -1e9);
    return age >= 0 && age < FLINCH_MS ? (1 - age / FLINCH_MS) ** 2 : 0;
  }

  // A scope pointed at you from far away catches the sun, which is the only warning a sniper gives.
  private glintSize(v: ViewEnt, eye: { x: number; y: number; z: number }): number {
    if (!v.scoped || !v.alive || v.weapon !== SNIPER) return 0;
    const dx = eye.x - v.x;
    const dz = eye.z - v.z;
    const d = Math.hypot(dx, dz);
    if (d < 25) return 0;
    const facing = (-Math.sin(v.yaw) * dx - Math.cos(v.yaw) * dz) / d;
    return facing > 0.985 ? 0.05 + d * 0.0016 : 0;
  }

  stance(slot: number): Stance {
    return this.ease.get(slot) ?? UPRIGHT;
  }

  muzzle(v: ViewEnt): [number, number, number] {
    const m = this.muzzles.get(v.slot);
    return m ? [m.x, m.y, m.z] : [v.x, v.y + 1.3, v.z];
  }
}
