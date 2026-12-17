import {
  AdditiveBlending, BoxGeometry, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, Object3D, Quaternion, TetrahedronGeometry, Vector3, type Scene,
} from 'three';
import { groundAt, type World } from '../world.ts';
import { GeoBuilder } from './geo.ts';
import { mulberry32 } from '../util.ts';

const MAX_TRACERS = 40;
const MAX_PARTICLES = 320;

interface Tracer { mesh: Mesh; life: number; max: number }

export class Fx {
  private readonly tracers: Tracer[] = [];
  private readonly parts: InstancedMesh;
  private readonly pos = new Float32Array(MAX_PARTICLES * 3);
  private readonly vel = new Float32Array(MAX_PARTICLES * 3);
  private readonly life = new Float32Array(MAX_PARTICLES);
  private cursor = 0;
  private pickupMeshes: Mesh[] = [];
  private stress: InstancedMesh | null = null;
  private stressSeeds: Float32Array = new Float32Array(0);
  private readonly dummy = new Object3D();
  private readonly tmp = new Matrix4();
  private readonly col = new Color();
  density = 1;

  constructor(private readonly scene: Scene, private world: World) {
    const tg = new BoxGeometry(1, 1, 1);
    tg.translate(0, 0, -0.5);
    const tm = new MeshBasicMaterial({ color: 0xffe9a0, blending: AdditiveBlending, depthWrite: false, transparent: true });
    for (let i = 0; i < MAX_TRACERS; i++) {
      const mesh = new Mesh(tg, tm);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.tracers.push({ mesh, life: 0, max: 1 });
    }
    this.parts = new InstancedMesh(new TetrahedronGeometry(0.07, 0), new MeshBasicMaterial({ color: 0xffffff }), MAX_PARTICLES);
    this.parts.instanceMatrix.setUsage(DynamicDrawUsage);
    this.parts.instanceColor = new InstancedBufferAttribute(new Float32Array(MAX_PARTICLES * 3).fill(1), 3);
    this.parts.frustumCulled = false;
    scene.add(this.parts);
    for (let i = 0; i < MAX_PARTICLES; i++) this.parts.setMatrixAt(i, new Matrix4().makeScale(0, 0, 0));
    this.buildPickups(world);
  }

  setWorld(world: World): void {
    this.world = world;
    this.setStress(false, 0);
    for (const m of this.pickupMeshes) this.scene.remove(m);
    this.pickupMeshes = [];
    for (const t of this.tracers) {
      t.life = 0;
      t.mesh.visible = false;
    }
    this.buildPickups(world);
  }

  private buildPickups(world: World): void {
    const health = new GeoBuilder();
    health.box(-0.28, 0, -0.28, 0.28, 0.5, 0.28, 0xf2f2f2);
    health.box(-0.1, 0.12, -0.3, 0.1, 0.38, 0.3, 0xd8403a);
    health.box(-0.3, 0.2, -0.1, 0.3, 0.3, 0.1, 0xd8403a);
    const ammo = new GeoBuilder();
    ammo.box(-0.3, 0, -0.2, 0.3, 0.36, 0.2, 0x4a5240);
    ammo.box(-0.31, 0.12, -0.21, 0.31, 0.2, 0.21, 0xe8c34d);
    ammo.box(-0.2, 0.36, -0.12, 0.2, 0.42, 0.12, 0x6b7560);
    const mat = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const hg = health.build();
    const ag = ammo.build();
    for (const p of world.pickups) {
      const m = new Mesh(p.kind === 0 ? hg : ag, mat);
      m.position.set(p.x, p.y + 0.7, p.z);
      m.scale.setScalar(1.5);
      m.castShadow = true;
      this.scene.add(m);
      this.pickupMeshes.push(m);
    }
  }

  tracer(from: number[], to: number[], max = 0.09): void {
    const t = this.tracers.find((x) => x.life <= 0);
    if (!t) return;
    const len = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    t.mesh.position.set(from[0], from[1], from[2]);
    t.mesh.lookAt(to[0], to[1], to[2]);
    t.mesh.scale.set(0.04, 0.04, len);
    t.mesh.visible = true;
    t.life = max;
    t.max = max;
  }

  burst(at: number[], normal: number[], hex: number, count: number, speed = 4): void {
    const n = Math.max(1, Math.round(count * this.density));
    for (let k = 0; k < n; k++) {
      const i = this.cursor++ % MAX_PARTICLES;
      this.pos[i * 3] = at[0];
      this.pos[i * 3 + 1] = at[1];
      this.pos[i * 3 + 2] = at[2];
      this.vel[i * 3] = normal[0] * speed * (0.4 + Math.random()) + (Math.random() - 0.5) * speed;
      this.vel[i * 3 + 1] = normal[1] * speed * (0.4 + Math.random()) + Math.random() * speed * 0.7;
      this.vel[i * 3 + 2] = normal[2] * speed * (0.4 + Math.random()) + (Math.random() - 0.5) * speed;
      this.life[i] = 0.35 + Math.random() * 0.4;
      this.col.setHex(hex).multiplyScalar(0.8 + Math.random() * 0.4);
      this.parts.setColorAt(i, this.col);
    }
  }

  update(dt: number, availMask: number, timeMs: number): void {
    for (const t of this.tracers) {
      if (t.life <= 0) continue;
      t.life -= dt;
      if (t.life <= 0) t.mesh.visible = false;
      else {
        const k = t.life / t.max;
        t.mesh.scale.x = t.mesh.scale.y = 0.05 * k;
      }
    }
    const q = new Quaternion();
    const one = new Vector3(1, 1, 1);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.parts.setMatrixAt(i, this.tmp.makeScale(0, 0, 0));
        continue;
      }
      this.vel[i * 3 + 1] -= 14 * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] = Math.max(groundAt(this.world, this.pos[i * 3], this.pos[i * 3 + 2]) + 0.02, this.pos[i * 3 + 1] + this.vel[i * 3 + 1] * dt);
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const s = Math.min(1, this.life[i] * 3);
      this.tmp.compose(new Vector3(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]), q, one.clone().multiplyScalar(s));
      this.parts.setMatrixAt(i, this.tmp);
    }
    this.parts.instanceMatrix.needsUpdate = true;
    if (this.parts.instanceColor) this.parts.instanceColor.needsUpdate = true;
    this.pickupMeshes.forEach((m, i) => {
      m.visible = (availMask & (1 << i)) !== 0;
      m.rotation.y = timeMs / 700 + i;
    });
    if (this.stress) this.animateStress(timeMs);
  }

  setStress(on: boolean, extents: number): void {
    if (!on) {
      if (this.stress) {
        this.scene.remove(this.stress);
        this.stress.dispose();
        this.stress = null;
      }
      return;
    }
    if (this.stress) return;
    const n = 1500;
    const mesh = new InstancedMesh(new BoxGeometry(0.5, 0.5, 0.5), new MeshLambertMaterial({ flatShading: true }), n);
    const floor = this.world.terrain ? 8 : 0;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    const rnd = mulberry32(99);
    this.stressSeeds = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      this.stressSeeds[i * 4] = (rnd() - 0.5) * extents * 1.8;
      this.stressSeeds[i * 4 + 1] = floor + 1 + rnd() * 10;
      this.stressSeeds[i * 4 + 2] = (rnd() - 0.5) * extents * 1.8;
      this.stressSeeds[i * 4 + 3] = rnd() * 6;
      mesh.setColorAt(i, this.col.setHSL(rnd(), 0.6, 0.55));
    }
    this.stress = mesh;
    this.scene.add(mesh);
  }

  stressCount(): number {
    return this.stress?.count ?? 0;
  }

  private animateStress(timeMs: number): void {
    const m = this.stress!;
    const t = timeMs / 1000;
    for (let i = 0; i < m.count; i++) {
      const s = this.stressSeeds;
      this.dummy.position.set(s[i * 4], s[i * 4 + 1] + Math.sin(t + s[i * 4 + 3]) * 0.6, s[i * 4 + 2]);
      this.dummy.rotation.set(t * 0.7 + s[i * 4 + 3], t + s[i * 4], 0);
      this.dummy.updateMatrix();
      m.setMatrixAt(i, this.dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }
}
