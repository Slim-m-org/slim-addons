import {
  AdditiveBlending, Color, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, SphereGeometry, Vector3, type Camera, type Scene,
} from 'three';
import type { NadePose } from '../nadefield.ts';
import { BLAST_R } from '../grenades.ts';
import { glowTexture } from './sprites.ts';
import { nadeParts } from './nade.ts';
import type { Fx } from './fx.ts';
import { dress } from './surface.ts';

const MAX_LIVE = 24;
const MAX_BLASTS = 8;
const BLAST_SECS = 0.55;

interface Blast { age: number; at: Vector3 }

// Grenades in flight with their smoke trails, and the fireball when one goes off.
export class NadeRenderer {
  private readonly bodies: InstancedMesh;
  private readonly levers: InstancedMesh;
  private readonly blasts: Blast[] = [];
  private readonly ball: Mesh;
  private readonly flash: Mesh;
  private readonly flashMat: MeshBasicMaterial;
  private readonly ballMat: MeshBasicMaterial;
  private readonly tmp = new Matrix4();
  private readonly q = new Quaternion();
  private readonly s = new Vector3();
  private readonly trail = new Map<number, number>();
  private readonly tint = new Color();

  constructor(private readonly scene: Scene, private readonly fx: Fx) {
    const parts = nadeParts();
    const mat = dress(new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3 }));
    this.bodies = this.instanced(parts.body, mat);
    this.levers = this.instanced(parts.lever, mat);
    this.bodies.instanceColor = new InstancedBufferAttribute(new Float32Array(MAX_LIVE * 3).fill(1), 3);
    this.ballMat = new MeshBasicMaterial({ color: new Color(6, 2.6, 0.7), blending: AdditiveBlending, transparent: true, depthWrite: false });
    this.ball = new Mesh(new SphereGeometry(1, 12, 8), this.ballMat);
    this.ball.visible = false;
    this.ball.frustumCulled = false;
    this.flashMat = new MeshBasicMaterial({ map: glowTexture(), color: new Color(9, 6, 2.5), blending: AdditiveBlending, transparent: true, depthWrite: false });
    this.flash = new Mesh(new PlaneGeometry(1, 1), this.flashMat);
    this.flash.visible = false;
    this.flash.frustumCulled = false;
    scene.add(this.ball, this.flash);
  }

  private instanced(geo: InstancedMesh['geometry'], mat: MeshStandardMaterial): InstancedMesh {
    const m = new InstancedMesh(geo, mat, MAX_LIVE);
    m.frustumCulled = false;
    m.castShadow = true;
    m.count = 0;
    this.scene.add(m);
    return m;
  }

  update(list: NadePose[], dt: number, cam: Camera): void {
    const live = list.slice(0, MAX_LIVE);
    live.forEach((p, i) => {
      const spin = p.age * 9 + p.slot;
      this.q.setFromAxisAngle(this.s.set(0.6, 0.3, 0.7).normalize(), spin);
      this.tmp.compose(this.s.set(p.at[0], p.at[1], p.at[2]), this.q, new Vector3(1.5, 1.5, 1.5));
      this.bodies.setMatrixAt(i, this.tmp);
      this.levers.setMatrixAt(i, this.tmp);
      // The last second it blinks, faster as it nears.
      const blink = p.fuseLeft < 1 && Math.floor(p.fuseLeft * (6 + (1 - p.fuseLeft) * 14)) % 2 === 0;
      this.bodies.setColorAt(i, this.tint.setRGB(blink ? 3.2 : 1, blink ? 0.8 : 1, blink ? 0.6 : 1));
      this.smoke(p, i, dt);
    });
    for (const m of [this.bodies, this.levers]) {
      m.count = live.length;
      m.visible = live.length > 0;
      m.instanceMatrix.needsUpdate = true;
    }
    if (this.bodies.instanceColor) this.bodies.instanceColor.needsUpdate = true;
    this.fireball(dt, cam);
  }

  private smoke(p: NadePose, i: number, dt: number): void {
    const left = (this.trail.get(i) ?? 0) - dt;
    if (left > 0) {
      this.trail.set(i, left);
      return;
    }
    this.trail.set(i, 0.035);
    if (p.age < 0.04) return;
    this.fx.puff(p.at, [(Math.random() - 0.5) * 0.2, 0.15, (Math.random() - 0.5) * 0.2], 0.1, 0.75, [0.78, 0.78, 0.76], 0.22);
  }

  explode(at: [number, number, number]): void {
    const fx = this.fx;
    if (this.blasts.length >= MAX_BLASTS) this.blasts.shift();
    this.blasts.push({ age: 0, at: new Vector3(at[0], at[1] + 0.3, at[2]) });
    fx.burst(at, [0, 1, 0], 0xffb040, 34, 9);
    fx.burst(at, [0, 1, 0], 0x6b5638, 22, 7);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const up = 0.6 + Math.random() * 1.6;
      fx.puff([at[0], at[1] + 0.3, at[2]], [Math.cos(a) * (1.4 + Math.random()), up, Math.sin(a) * (1.4 + Math.random())], 0.9 + Math.random() * 0.6, 1.5 + Math.random() * 0.8, [0.22, 0.21, 0.2], 0.7);
    }
    for (let i = 0; i < 5; i++) fx.puff([at[0], at[1] + 0.4, at[2]], [(Math.random() - 0.5) * 3, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 3], 0.7, 0.6, [1, 0.62, 0.2], 0.9);
  }

  private fireball(dt: number, cam: Camera): void {
    for (const b of this.blasts) b.age += dt;
    while (this.blasts.length && this.blasts[0].age > BLAST_SECS) this.blasts.shift();
    const b = this.blasts[this.blasts.length - 1];
    this.ball.visible = this.flash.visible = !!b;
    if (!b) return;
    const k = b.age / BLAST_SECS;
    const grow = 1 - (1 - k) ** 3;
    const r = 0.5 + grow * BLAST_R * 0.34;
    this.ball.position.copy(b.at);
    this.ball.scale.setScalar(r);
    this.ballMat.opacity = Math.max(0, 1 - k) ** 1.6 * 0.8;
    this.flash.position.copy(b.at);
    this.flash.quaternion.copy(cam.quaternion);
    this.flash.scale.setScalar(BLAST_R * (0.8 + grow * 0.6));
    this.flashMat.opacity = Math.max(0, 1 - k * 2.4);
  }
}
