import { AdditiveBlending, BufferAttribute, BufferGeometry, NormalBlending, Points, ShaderMaterial } from 'three';

const VERT = `
attribute float size;
attribute vec4 color;
varying vec4 vColor;
uniform float scale;
void main() {
  vColor = color;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = max(1.0, size * scale / -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
varying vec4 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.12, d);
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor.rgb, vColor.a * a);
}`;

// A pool of soft round points: sparks, smoke, dust and confetti.
class Pool {
  readonly points: Points;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly size: Float32Array;
  private readonly vel: Float32Array;
  private readonly life: Float32Array;
  private readonly max: Float32Array;
  private readonly base: Float32Array;
  private readonly grow: Float32Array;
  private readonly grav: Float32Array;
  private head = 0;
  readonly material: ShaderMaterial;

  constructor(private readonly n: number, additive: boolean) {
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 4);
    this.size = new Float32Array(n);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n).fill(1);
    this.base = new Float32Array(n);
    this.grow = new Float32Array(n);
    this.grav = new Float32Array(n);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3));
    g.setAttribute('color', new BufferAttribute(this.col, 4));
    g.setAttribute('size', new BufferAttribute(this.size, 1));
    this.material = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: additive ? AdditiveBlending : NormalBlending, uniforms: { scale: { value: 600 } } });
    this.points = new Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    for (let i = 0; i < n; i++) this.pos[i * 3 + 1] = -9999;
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: number, alpha: number, grow = 0, grav = 0): void {
    const i = this.head;
    this.head = (this.head + 1) % this.n;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life;
    this.max[i] = life;
    this.base[i] = size;
    this.grow[i] = grow;
    this.grav[i] = grav;
    this.col[i * 4] = ((color >> 16) & 255) / 255;
    this.col[i * 4 + 1] = ((color >> 8) & 255) / 255;
    this.col[i * 4 + 2] = (color & 255) / 255;
    this.col[i * 4 + 3] = alpha;
    this.size[i] = size;
  }

  update(dt: number): void {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.pos[i * 3 + 1] = -9999;
        this.size[i] = 0;
        continue;
      }
      const k = this.life[i] / this.max[i];
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = this.base[i] * (1 + this.grow[i] * (1 - k)) * Math.min(1, k * 3);
      this.col[i * 4 + 3] = Math.min(this.col[i * 4 + 3], k * 1.4);
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
    this.points.geometry.attributes.size.needsUpdate = true;
  }
}

export const SPARK_COLORS = [0xffffff, 0x58b8ff, 0xffa030, 0xd070ff];

export class Particles {
  readonly glow = new Pool(900, true);
  readonly soft = new Pool(600, false);

  scale(h: number): void {
    this.glow.material.uniforms.scale.value = h * 0.9;
    this.soft.material.uniforms.scale.value = h * 0.9;
  }

  update(dt: number): void {
    this.glow.update(dt);
    this.soft.update(dt);
  }

  spark(x: number, y: number, z: number, vx: number, vz: number, level: number): void {
    const a = Math.random() * Math.PI * 2;
    this.glow.spawn(x, y, z, vx * 0.2 + Math.cos(a) * 2.5, 1.5 + Math.random() * 3, vz * 0.2 + Math.sin(a) * 2.5, 0.35 + Math.random() * 0.25, 0.42, SPARK_COLORS[Math.min(3, level)], 1, -0.3, 9);
  }

  flame(x: number, y: number, z: number, vx: number, vz: number): void {
    this.glow.spawn(x, y, z, vx * 0.6 + (Math.random() - 0.5), 0.3 + Math.random() * 0.8, vz * 0.6 + (Math.random() - 0.5), 0.28, 0.9, Math.random() < 0.5 ? 0xff8a1f : 0xffd24a, 0.9, -0.6, 0);
  }

  comet(x: number, y: number, z: number, vx: number, vz: number, i: number): void {
    this.glow.spawn(x + (Math.random() - 0.5), y, z + (Math.random() - 0.5), vx * 0.5, 0.2 + Math.random(), vz * 0.5, 0.4, 0.45, i % 2 ? 0x7fc4ff : 0xd8eeff, 0.7, -0.6, 0);
  }

  dust(x: number, y: number, z: number, vx: number, vz: number, color: number): void {
    this.soft.spawn(x, y + 0.2, z, vx * 0.1 + (Math.random() - 0.5) * 2, 0.8 + Math.random() * 1.5, vz * 0.1 + (Math.random() - 0.5) * 2, 0.7, 1.4, color, 0.55, 1.5, 0);
  }

  smoke(x: number, y: number, z: number): void {
    this.soft.spawn(x + (Math.random() - 0.5), y + 0.6, z + (Math.random() - 0.5), (Math.random() - 0.5) * 2, 1.6, (Math.random() - 0.5) * 2, 0.9, 1.2, 0xd8dde4, 0.3, 1.6, 0);
  }

  burst(x: number, y: number, z: number, color: number, n = 18): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = Math.random() * 6;
      this.glow.spawn(x, y, z, Math.cos(a) * e, 2 + Math.random() * 6, Math.sin(a) * e, 0.6 + Math.random() * 0.4, 0.5, color, 1, -0.4, 10);
    }
  }

  confetti(x: number, y: number, z: number): void {
    const pal = [0xff5d73, 0xffd24a, 0x59d8ff, 0x8dff6a, 0xd070ff, 0xffffff];
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      this.glow.spawn(x + (Math.random() - 0.5) * 30, y + 10 + Math.random() * 6, z + (Math.random() - 0.5) * 30, Math.cos(a) * 2, -1 - Math.random() * 2, Math.sin(a) * 2, 2.2, 0.55, pal[i % pal.length], 1, 0, 0);
    }
  }
}
