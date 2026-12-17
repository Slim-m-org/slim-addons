import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Points, Quaternion, ShaderMaterial, TetrahedronGeometry, Vector3, type Material, type Scene,
} from 'three';
import { groundAt, type World } from '../world.ts';
import { GeoBuilder } from './geo.ts';
import { holeTexture, smokeTexture } from './sprites.ts';
import { air, dress } from './surface.ts';
import { mulberry32 } from '../util.ts';

const MAX_TRACERS = 40;
const MAX_PARTICLES = 320;
const MAX_PUFFS = 160;
const MAX_HOLES = 200;
const MAX_CASES = 40;
const MOTES = 420;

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
  // Told where a shot landed; answers true when it dealt with the impact itself.
  onImpact: ((at: number[]) => boolean) | null = null;

  constructor(private readonly scene: Scene, private world: World) {
    const tg = new BoxGeometry(1, 1, 1);
    tg.translate(0, 0, -0.5);
    const tm = new MeshBasicMaterial({ color: new Color(5, 3.6, 1.5), blending: AdditiveBlending, depthWrite: false, transparent: true });
    for (let i = 0; i < MAX_TRACERS; i++) {
      const mesh = new Mesh(tg, tm);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.tracers.push({ mesh, life: 0, max: 1 });
    }
    this.parts = new InstancedMesh(new TetrahedronGeometry(0.035, 0), new MeshBasicMaterial({ color: new Color(1.3, 1.3, 1.3) }), MAX_PARTICLES);
    this.parts.instanceMatrix.setUsage(DynamicDrawUsage);
    this.parts.instanceColor = new InstancedBufferAttribute(new Float32Array(MAX_PARTICLES * 3).fill(1), 3);
    this.parts.frustumCulled = false;
    scene.add(this.parts);
    for (let i = 0; i < MAX_PARTICLES; i++) this.parts.setMatrixAt(i, new Matrix4().makeScale(0, 0, 0));
    this.puffs = this.makePuffs();
    this.holes = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: holeTexture(), color: 0x0d0c0b, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), MAX_HOLES);
    this.holes.frustumCulled = false;
    this.holes.count = 0;
    const brass = new GeoBuilder();
    brass.bar([0, 0, -0.014], [0, 0, 0.014], 0.0045, 0.0045, 7, 0xd9a441);
    this.cases = new InstancedMesh(brass.build(), dress(new MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.9 })), MAX_CASES);
    this.cases.instanceMatrix.setUsage(DynamicDrawUsage);
    this.cases.frustumCulled = false;
    for (let i = 0; i < MAX_CASES; i++) this.cases.setMatrixAt(i, this.tmp.makeScale(0, 0, 0));
    this.motes = this.makeMotes();
    scene.add(this.puffs, this.holes, this.cases, this.motes);
    this.buildPickups(world);
  }

  private readonly puffs: Points;
  private readonly puffLife = new Float32Array(MAX_PUFFS);
  private readonly puffMax = new Float32Array(MAX_PUFFS).fill(1);
  private readonly puffVel = new Float32Array(MAX_PUFFS * 3);
  private readonly puffSize = new Float32Array(MAX_PUFFS);
  private readonly puffDense = new Float32Array(MAX_PUFFS);
  private puffAt = 0;
  private readonly holes: InstancedMesh;
  private holeAt = 0;
  private readonly cases: InstancedMesh;
  private readonly shells = Array.from({ length: MAX_CASES }, () => ({ p: new Vector3(), v: new Vector3(), spin: new Vector3(), turn: new Vector3(), life: 0 }));
  private caseAt = 0;
  private readonly motes: Points;

  private makePuffs(): Points {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(MAX_PUFFS * 3), 3).setUsage(DynamicDrawUsage));
    g.setAttribute('look', new BufferAttribute(new Float32Array(MAX_PUFFS * 2), 2).setUsage(DynamicDrawUsage));
    g.setAttribute('tint', new BufferAttribute(new Float32Array(MAX_PUFFS * 3), 3).setUsage(DynamicDrawUsage));
    const mat = new ShaderMaterial({
      uniforms: { map: { value: smokeTexture() }, tall: { value: 720 } },
      vertexShader: 'attribute vec2 look; attribute vec3 tint; varying float vA; varying vec3 vC; uniform float tall; void main() { vA = look.y; vC = tint; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(600.0, look.x * tall * projectionMatrix[1][1] * 0.5 / max(0.05, -p.z)); vA *= smoothstep(0.1, 0.8, -p.z); }',
      fragmentShader: 'uniform sampler2D map; varying float vA; varying vec3 vC; void main() { float a = texture2D(map, gl_PointCoord).a * vA; if (a < 0.004) discard; gl_FragColor = vec4(vC, a); }',
      transparent: true, depthWrite: false,
    });
    const p = new Points(g, mat);
    p.frustumCulled = false;
    p.renderOrder = 20;
    return p;
  }

  // Dust and pollen hanging in the air around the player, brightest towards the sun.
  private makeMotes(): Points {
    const rnd = mulberry32(12);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(MOTES * 3).map(() => rnd() * 24), 3));
    const mat = new ShaderMaterial({
      uniforms: { uTime: air.uTime, uSunDir: air.uSunDir, uGlow: air.uGlow, tall: { value: 720 } },
      vertexShader: 'uniform float uTime; uniform float tall; uniform vec3 uSunDir; varying float vA; void main() { vec3 drift = vec3(uTime * 0.35 + sin(uTime * 0.6 + position.y) * 0.6, sin(uTime * 0.45 + position.x * 2.0) * 0.5 - uTime * 0.06, cos(uTime * 0.5 + position.z) * 0.6); vec3 at = mod(position + drift - cameraPosition, 24.0) - 12.0; float d = length(at); float mu = max(dot(at / d, uSunDir), 0.0); vA = (0.1 + 0.9 * pow(mu, 3.0)) * smoothstep(12.0, 7.0, d) * smoothstep(0.4, 1.6, d); vec4 p = viewMatrix * vec4(at + cameraPosition, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = max(1.2, 0.011 * tall * projectionMatrix[1][1] / -p.z); }',
      fragmentShader: 'uniform vec3 uGlow; varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uGlow * 1.5, vA * max(0.0, 1.0 - d) * 0.75); }',
      transparent: true, depthWrite: false, blending: AdditiveBlending,
    });
    const p = new Points(g, mat);
    p.frustumCulled = false;
    p.renderOrder = 21;
    return p;
  }

  // Point sprites are sized in drawn pixels.
  setPixels(tall: number): void {
    for (const p of [this.puffs, this.motes]) (p.material as ShaderMaterial).uniforms.tall.value = tall;
  }

  puff(at: number[], vel: number[], size: number, secs: number, tint: [number, number, number], dense = 0.5): void {
    const i = this.puffAt++ % MAX_PUFFS;
    const g = this.puffs.geometry;
    (g.getAttribute('position') as BufferAttribute).setXYZ(i, at[0], at[1], at[2]);
    (g.getAttribute('tint') as BufferAttribute).setXYZ(i, ...tint).needsUpdate = true;
    this.puffVel.set(vel, i * 3);
    this.puffSize[i] = size;
    this.puffDense[i] = dense;
    this.puffLife[i] = this.puffMax[i] = secs * (0.8 + Math.random() * 0.4);
  }

  // What a bullet does where it lands: chips, dust in the colour of what was hit, and a hole.
  impact(at: number[], n: number[], kind: 'stone' | 'metal' | 'wood' | 'earth' | 'body', big: number): void {
    if (kind !== 'body' && this.onImpact?.(at)) return;
    const look = {
      stone: { chip: 0xd8d4c8, dust: [0.55, 0.53, 0.49], chips: 5 }, metal: { chip: 0xffc060, dust: [0.32, 0.32, 0.33], chips: 8 }, wood: { chip: 0xb98a52, dust: [0.42, 0.32, 0.22], chips: 6 },
      earth: { chip: 0x6b5638, dust: [0.34, 0.28, 0.19], chips: 5 }, body: { chip: 0xe0483e, dust: [0.5, 0.12, 0.1], chips: 7 },
    }[kind];
    this.burst(at, n, look.chip, look.chips * big, kind === 'metal' ? 5 : 3);
    const count = Math.round((kind === 'metal' ? 1 : 2) * big * this.density + 0.5);
    for (let i = 0; i < count; i++) {
      const r = (): number => (Math.random() - 0.5) * 0.5;
      this.puff([at[0] + n[0] * 0.05, at[1] + n[1] * 0.05, at[2] + n[2] * 0.05], [n[0] * 0.9 + r(), n[1] * 0.9 + 0.25 + r(), n[2] * 0.9 + r()], 0.22 * big + 0.1, 0.55 + 0.25 * big, look.dust as [number, number, number], kind === 'body' ? 0.7 : 0.45);
    }
    if (kind === 'body' || this.density < 0.5) return;
    const i = this.holeAt++ % MAX_HOLES;
    const s = (0.075 + Math.random() * 0.035) * (0.7 + 0.45 * big);
    this.dummy.position.set(at[0] + n[0] * 0.006, at[1] + n[1] * 0.006, at[2] + n[2] * 0.006);
    this.dummy.lookAt(at[0] + n[0], at[1] + n[1], at[2] + n[2]);
    this.dummy.rotateZ(Math.random() * 6.28);
    this.dummy.scale.setScalar(s);
    this.dummy.updateMatrix();
    this.holes.setMatrixAt(i, this.dummy.matrix);
    this.holes.count = Math.min(MAX_HOLES, this.holeAt);
    this.holes.instanceMatrix.needsUpdate = true;
  }

  // A spent case thrown to the right of the gun.
  eject(from: Vector3, yaw: number, big: boolean): void {
    const c = this.shells[this.caseAt++ % MAX_CASES];
    c.p.copy(from);
    const side = 1.3 + Math.random() * 0.8;
    c.v.set(Math.cos(yaw) * side, 1.5 + Math.random() * 0.7, -Math.sin(yaw) * side);
    c.spin.set(Math.random() * 26 - 13, Math.random() * 26 - 13, 8);
    c.turn.set(0, yaw, 0);
    c.life = big ? 3.1 : 2.5;
  }

  private updatePuffs(dt: number): void {
    const pos = this.puffs.geometry.getAttribute('position') as BufferAttribute;
    const look = this.puffs.geometry.getAttribute('look') as BufferAttribute;
    let any = false;
    for (let i = 0; i < MAX_PUFFS; i++) {
      if (this.puffLife[i] <= 0) continue;
      any = true;
      this.puffLife[i] -= dt;
      const left = Math.max(0, this.puffLife[i] / this.puffMax[i]);
      const slow = Math.exp(-2.6 * dt);
      for (let a = 0; a < 3; a++) this.puffVel[i * 3 + a] *= slow;
      pos.setXYZ(i, pos.getX(i) + this.puffVel[i * 3] * dt, pos.getY(i) + this.puffVel[i * 3 + 1] * dt, pos.getZ(i) + this.puffVel[i * 3 + 2] * dt);
      look.setXY(i, this.puffSize[i] * (1 + (1 - left) * 2.4), left * left * this.puffDense[i]);
    }
    this.puffs.visible = any;
    if (any) pos.needsUpdate = look.needsUpdate = true;
  }

  private updateCases(dt: number): void {
    let any = false;
    this.shells.forEach((c, i) => {
      if (c.life <= 0) return;
      any = true;
      c.life -= dt;
      if (c.life <= 0) {
        this.cases.setMatrixAt(i, this.tmp.makeScale(0, 0, 0));
        return;
      }
      c.v.y -= 13 * dt;
      c.p.addScaledVector(c.v, dt);
      c.turn.addScaledVector(c.spin, dt);
      const floor = Math.max(groundAt(this.world, c.p.x, c.p.z), c.p.y > 3.1 && !this.world.terrain && Math.abs(c.p.x) < 8 && Math.abs(c.p.z) < 8 ? 3.2 : -99) + 0.006;
      if (c.p.y < floor) {
        c.p.y = floor;
        c.v.set(c.v.x * 0.45, c.v.y < -0.6 ? -c.v.y * 0.35 : 0, c.v.z * 0.45);
        c.spin.multiplyScalar(0.4);
      }
      this.dummy.position.copy(c.p);
      this.dummy.rotation.set(c.turn.x, c.turn.y, c.turn.z);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.cases.setMatrixAt(i, this.dummy.matrix);
    });
    this.cases.visible = any;
    if (any) this.cases.instanceMatrix.needsUpdate = true;
  }

  setWorld(world: World): void {
    this.world = world;
    this.setStress(false, 0);
    for (const m of this.pickupMeshes) this.scene.remove(m);
    for (const g of new Set(this.pickupMeshes.map((m) => m.geometry))) g.dispose();
    (this.pickupMeshes[0]?.material as Material | undefined)?.dispose();
    this.pickupMeshes = [];
    for (const t of this.tracers) {
      t.life = 0;
      t.mesh.visible = false;
    }
    this.holeAt = this.holes.count = 0;
    this.puffLife.fill(0);
    this.buildPickups(world);
  }

  private buildPickups(world: World): void {
    const health = new GeoBuilder();
    health.block(-0.26, 0.02, -0.17, 0.26, 0.4, 0.17, 0xe9ebe8, 0.05);
    health.block(-0.27, 0.19, -0.18, 0.27, 0.215, 0.18, 0x3d444b, 0.01);
    health.block(-0.09, 0.4, -0.02, 0.09, 0.45, 0.02, 0x3d444b, 0.012);
    for (const s of [-1, 1]) {
      health.box(-0.035, 0.07, s * 0.171 - 0.006, 0.035, 0.35, s * 0.171 + 0.006, 0x35e07a, 1.4);
      health.box(-0.11, 0.175, s * 0.171 - 0.007, 0.11, 0.245, s * 0.171 + 0.007, 0x35e07a, 1.4);
    }
    const ammo = new GeoBuilder();
    ammo.block(-0.28, 0, -0.15, 0.28, 0.3, 0.15, 0x4d5a3c, 0.035);
    ammo.block(-0.295, 0.27, -0.165, 0.295, 0.35, 0.165, 0x3b4530, 0.025);
    ammo.block(-0.08, 0.35, -0.02, 0.08, 0.4, 0.02, 0x24282e, 0.012);
    for (const s of [-1, 1]) ammo.box(-0.17, 0.1, s * 0.151 - 0.005, 0.17, 0.17, s * 0.151 + 0.005, 0xffb13d, 1.2);
    const mat = dress(new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1 }));
    const hg = health.build();
    const ag = ammo.build();
    for (const p of world.pickups) {
      const m = new Mesh(p.kind === 0 ? hg : ag, mat);
      m.position.set(p.x, p.y + 0.55, p.z);
      m.scale.setScalar(1.35);
      m.castShadow = true;
      this.scene.add(m);
      this.pickupMeshes.push(m);
    }
  }

  // `skip` leaves out the first metres, which would fill the screen of the one who fired.
  tracer(muzzle: number[], to: number[], max = 0.09, skip = 0): void {
    const whole = Math.hypot(to[0] - muzzle[0], to[1] - muzzle[1], to[2] - muzzle[2]);
    if (whole < skip + 2) return;
    const from = muzzle.map((v, i) => v + ((to[i] - v) * skip) / whole);
    const t = this.tracers.find((x) => x.life <= 0);
    if (!t) return;
    const len = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    t.mesh.position.set(from[0], from[1], from[2]);
    t.mesh.lookAt(to[0], to[1], to[2]);
    t.mesh.scale.set(0.02, 0.02, len);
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
        t.mesh.scale.x = t.mesh.scale.y = 0.022 * k;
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
      m.rotation.y = timeMs / 900 + i;
      m.position.y = this.world.pickups[i].y + 0.55 + Math.sin(timeMs / 600 + i) * 0.07;
    });
    this.updatePuffs(dt);
    this.updateCases(dt);
    this.motes.visible = this.density > 0.5;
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
    const mesh = new InstancedMesh(new BoxGeometry(0.5, 0.5, 0.5), dress(new MeshLambertMaterial()), n);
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
