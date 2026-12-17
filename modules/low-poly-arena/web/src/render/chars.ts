import {
  AdditiveBlending, BoxGeometry, Color, DynamicDrawUsage, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4,
  MeshBasicMaterial, MeshLambertMaterial, OctahedronGeometry, Quaternion, Vector3, type BufferGeometry, type Material, type Scene,
} from 'three';
import { SNIPER } from '../combat.ts';
import type { ViewEnt } from '../interp.ts';

const CAP = 64;
const HIP = 0.78;
const SKIN = 0xf0c8a0;
const DARK = 0x2a2f45;

interface Part {
  mesh: InstancedMesh;
  local: Matrix4;
  swing: -1 | 0 | 1;
  tint: boolean;
}

function boxAt(w: number, h: number, d: number, y0: number): BoxGeometry {
  const g = new BoxGeometry(w, h, d);
  g.translate(0, y0 + h / 2, 0);
  return g;
}

export class CharRenderer {
  private readonly parts: Part[] = [];
  private readonly flash: InstancedMesh;
  private readonly antenna: InstancedMesh;
  private readonly glint: InstancedMesh;
  private readonly long = new Matrix4().makeScale(1.1, 1, 1.75);
  private readonly phase = new Map<number, number>();
  private readonly deadAt = new Map<number, number>();
  private readonly m = new Matrix4();
  private readonly base = new Matrix4();
  private readonly swingM = new Matrix4();
  private readonly tmp = new Matrix4();
  private readonly q = new Quaternion();
  private readonly color = new Color();
  private readonly zero = new Matrix4().makeScale(0, 0, 0);

  constructor(scene: Scene) {
    const mat = (hex: number): MeshLambertMaterial => new MeshLambertMaterial({ color: hex, flatShading: true });
    const add = (geo: BufferGeometry, material: Material, local: Matrix4, swing: -1 | 0 | 1, tint: boolean, cast = true): InstancedMesh => {
      const mesh = new InstancedMesh(geo, material, CAP);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(CAP * 3).fill(1), 3);
      mesh.frustumCulled = false;
      mesh.castShadow = cast;
      mesh.count = 0;
      scene.add(mesh);
      this.parts.push({ mesh, local, swing, tint });
      return mesh;
    };
    const T = (x: number, y: number, z: number): Matrix4 => new Matrix4().makeTranslation(x, y, z);
    const arm = (x: number, rx: number): Matrix4 => T(x, 1.38, 0).multiply(new Matrix4().makeRotationX(rx));
    add(boxAt(0.2, 0.78, 0.22, -0.78), mat(DARK), T(-0.13, HIP, 0), -1, false);
    add(boxAt(0.2, 0.78, 0.22, -0.78), mat(DARK), T(0.13, HIP, 0), 1, false);
    add(boxAt(0.52, 0.66, 0.3, 0), mat(0xffffff), T(0, HIP, 0), 0, true);
    add(new IcosahedronGeometry(0.2, 0).translate(0, 0.2, 0), mat(SKIN), T(0, 1.42, 0), 0, false);
    add(boxAt(0.15, 0.55, 0.15, -0.5), mat(0xffffff), arm(0.34, -1.35), 0, true);
    add(boxAt(0.15, 0.55, 0.15, -0.5), mat(0xffffff), arm(-0.3, -1.2).multiply(new Matrix4().makeRotationY(-0.35)), 0, true);
    add(boxAt(0.09, 0.12, 0.62, 0).translate(0, 0, -0.05), mat(0x1d2030), T(0.22, 1.2, -0.38), 0, false);
    add(boxAt(0.27, 0.07, 0.07, 0).translate(0, 0, -0.17), new MeshBasicMaterial({ color: 0x66e8ff }), T(0, 1.55, 0), 0, false, false);
    this.antenna = add(boxAt(0.03, 0.3, 0.03, 0), new MeshBasicMaterial({ color: 0xff5a4a }), T(0.1, 1.76, 0.02), 0, false, false);
    this.flash = new InstancedMesh(new OctahedronGeometry(0.2, 0), new MeshBasicMaterial({ color: 0xffd36a, blending: AdditiveBlending, depthWrite: false, transparent: true }), CAP);
    this.flash.instanceMatrix.setUsage(DynamicDrawUsage);
    this.flash.frustumCulled = false;
    this.flash.count = 0;
    scene.add(this.flash);
    this.glint = new InstancedMesh(new OctahedronGeometry(1, 0), new MeshBasicMaterial({ color: 0xfff6d8, blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false }), CAP);
    this.glint.instanceMatrix.setUsage(DynamicDrawUsage);
    this.glint.frustumCulled = false;
    this.glint.count = 0;
    scene.add(this.glint);
  }

  update(views: ViewEnt[], timeMs: number, dt: number, eye: { x: number; y: number; z: number }, color: (slot: number, bot: boolean) => Color): void {
    const list = views.slice(0, CAP);
    let n = 0;
    let glints = 0;
    for (const v of list) {
      if (v.watching) continue;
      let dead = 0;
      if (!v.alive) {
        if (!this.deadAt.has(v.slot)) this.deadAt.set(v.slot, timeMs);
        dead = timeMs - this.deadAt.get(v.slot)!;
        if (dead > 2800) continue;
      } else this.deadAt.delete(v.slot);
      if (v.protect && Math.floor(timeMs / 90) % 2 === 0) continue;

      const ph = (this.phase.get(v.slot) ?? 0) + v.speed * dt * 2.1;
      this.phase.set(v.slot, ph);
      const amp = Math.min(1, v.speed / 4.5) * 0.75;
      const fall = Math.min(1, dead / 380);
      const crouchScale = v.crouch ? 0.74 : 1;
      this.q.setFromAxisAngle(new Vector3(0, 1, 0), v.yaw);
      this.base.compose(new Vector3(v.x, v.y, v.z), this.q, new Vector3(1, crouchScale, 1));
      if (fall > 0) {
        this.base.multiply(this.m.makeRotationX(fall * 1.45 * (1 - 0.15 * fall)));
        this.base.multiply(this.tmp.makeTranslation(0, -0.2 * fall, 0));
      }
      const c = color(v.slot, v.bot);
      const size = this.glintSize(v, eye);
      if (size > 0) this.glint.setMatrixAt(glints++, this.m.copy(this.base).multiply(this.tmp.makeTranslation(0.16, 1.5, -0.4)).multiply(this.swingM.makeScale(size, size, size)));
      for (const p of this.parts) {
        this.m.copy(this.base).multiply(p.local);
        if (p === this.parts[6] && v.weapon === SNIPER) this.m.multiply(this.long);
        if (p.swing !== 0) this.m.multiply(this.swingM.makeRotationX(Math.sin(ph) * amp * p.swing));
        p.mesh.setMatrixAt(n, p === this.parts[8] && !v.bot ? this.zero : this.m);
        if (p.tint) p.mesh.setColorAt(n, c);
      }
      const sinceShot = timeMs - v.lastShotAt;
      if (sinceShot < 70 && v.alive) {
        const s = 0.7 + (1 - sinceShot / 70) * 0.9;
        this.m.copy(this.base).multiply(this.tmp.makeTranslation(0.22, 1.2, -0.78)).multiply(this.swingM.makeScale(s, s, s));
        this.flash.setMatrixAt(n, this.m);
      } else this.flash.setMatrixAt(n, this.zero);
      n++;
    }
    for (const p of this.parts) {
      p.mesh.count = n;
      p.mesh.instanceMatrix.needsUpdate = true;
      if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
    }
    this.glint.count = glints;
    this.glint.instanceMatrix.needsUpdate = true;
    this.flash.count = n;
    this.flash.instanceMatrix.needsUpdate = true;
    void this.color;
  }

  // A scope pointed at you from far away catches the sun, which is the only warning a sniper gives.
  private glintSize(v: ViewEnt, eye: { x: number; y: number; z: number }): number {
    if (!v.scoped || !v.alive) return 0;
    const dx = eye.x - v.x;
    const dz = eye.z - v.z;
    const d = Math.hypot(dx, dz);
    if (d < 25) return 0;
    const facing = (-Math.sin(v.yaw) * dx - Math.cos(v.yaw) * dz) / d;
    return facing > 0.985 ? 0.05 + d * 0.0016 : 0;
  }

  muzzle(v: ViewEnt): [number, number, number] {
    const s = Math.sin(v.yaw);
    const c = Math.cos(v.yaw);
    const lx = 0.22;
    const lz = -0.75;
    return [v.x + lx * c + lz * s, v.y + (v.crouch ? 0.9 : 1.2), v.z - lx * s + lz * c];
  }
}
