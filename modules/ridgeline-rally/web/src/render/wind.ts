import { BufferAttribute, BufferGeometry, LineBasicMaterial, LineSegments } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';

const COUNT = 56;
const FAR = 46;
const NEAR = 2;

// Thin streaks that rush past the camera once the kart is quick, to sell the speed. Lives in camera space.
export class WindLines {
  readonly lines: LineSegments;
  private readonly pos = new Float32Array(COUNT * 6);
  private readonly ax = new Float32Array(COUNT);
  private readonly ay = new Float32Array(COUNT);
  private readonly z = new Float32Array(COUNT);
  private readonly rnd = mulberry32(91);
  private readonly mat = new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false });

  constructor() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3));
    this.lines = new LineSegments(g, this.mat);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 6;
    for (let i = 0; i < COUNT; i++) {
      this.respawn(i);
      this.z[i] = -NEAR - this.rnd() * (FAR - NEAR);
    }
  }

  private respawn(i: number): void {
    const a = this.rnd() * Math.PI * 2;
    const r = 2.6 + this.rnd() * 5.5;
    this.ax[i] = Math.cos(a) * r * 1.5;
    this.ay[i] = Math.sin(a) * r * 0.8;
    this.z[i] = -FAR;
  }

  // `fraction` is the speed over the top speed, and `boost` pushes the streaks harder.
  update(dt: number, fraction: number, boost: boolean, top: number): void {
    const k = Math.min(1, Math.max(0, (fraction - 0.6) / 0.5)) + (boost ? 0.35 : 0);
    this.lines.visible = k > 0.02;
    this.mat.opacity = Math.min(0.5, 0.42 * k);
    if (!this.lines.visible) return;
    const speed = top * fraction * 1.5;
    const len = 1.5 + k * 7;
    for (let i = 0; i < COUNT; i++) {
      this.z[i] += speed * dt;
      if (this.z[i] > -NEAR) this.respawn(i);
      const o = i * 6;
      this.pos[o] = this.ax[i];
      this.pos[o + 1] = this.ay[i];
      this.pos[o + 2] = this.z[i];
      this.pos[o + 3] = this.ax[i];
      this.pos[o + 4] = this.ay[i];
      this.pos[o + 5] = this.z[i] - len;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}
