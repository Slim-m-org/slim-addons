import { CircleGeometry, Color, ConeGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, BufferGeometry } from 'three';
import { COLORS } from '../consts.ts';
import type { KartView } from '../session.ts';
import { MeshBuilder, shade } from './geo.ts';

const TIRE = 0x1b1d22;
const HUB = 0xb9bfc9;

function cylinderX(b: MeshBuilder, cx: number, cy: number, cz: number, r: number, len: number, sides: number, color: number, cap: number): void {
  const ring = (x: number, col: number): number[] => Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    return b.vert(cx + x, cy + Math.sin(a) * r, cz + Math.cos(a) * r, col);
  });
  const l = ring(-len / 2, color);
  const rr = ring(len / 2, color);
  for (let i = 0; i < sides; i++) b.quad(l[i], l[(i + 1) % sides], rr[(i + 1) % sides], rr[i]);
  for (const sx of [-len / 2 - 0.001, len / 2 + 0.001]) {
    const hub = b.vert(cx + sx, cy, cz, cap);
    const cr = Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * Math.PI * 2;
      return b.vert(cx + sx, cy + Math.sin(a) * r * 0.62, cz + Math.cos(a) * r * 0.62, cap);
    });
    for (let i = 0; i < sides; i++) b.tri(hub, cr[i], cr[(i + 1) % sides]);
  }
}

let shared: { body: BufferGeometry; trim: BufferGeometry; wheel: BufferGeometry; rearWheel: BufferGeometry; flame: BufferGeometry; shield: BufferGeometry; helmet: BufferGeometry; blob: BufferGeometry } | null = null;

function parts(): NonNullable<typeof shared> {
  if (shared) return shared;
  const body = new MeshBuilder();
  const w = 0xffffff;
  body.box(0, 0.22, -0.1, 1.35, 0.5, 2.3, 0, w, shade(w, 1.0));
  body.box(0, 0.24, 1.35, 0.85, 0.34, 0.95, 0, shade(w, 0.92), w);
  for (const s of [-1, 1]) body.box(s * 0.86, 0.26, -0.05, 0.36, 0.36, 1.3, 0, shade(w, 0.85), shade(w, 0.95));
  body.box(0, 0.98, -1.3, 1.6, 0.09, 0.5, 0, w, shade(w, 1.05));
  body.box(0, 0.72, 0.1, 0.55, 0.3, 0.7, 0, shade(w, 0.8), shade(w, 0.9));
  const trim = new MeshBuilder();
  trim.box(0, 0.12, 1.85, 1.2, 0.22, 0.22, 0, 0x2a2e36, 0x3a404b);
  trim.box(0, 0.68, -0.35, 0.9, 0.6, 0.18, 0, 0x22252c, 0x2c3038);
  trim.box(0, 0.32, -1.42, 1.0, 0.45, 0.35, 0, 0x30353f, 0x454c59);
  for (const s of [-1, 1]) {
    trim.box(s * 0.6, 0.55, -1.3, 0.1, 0.5, 0.1, 0, 0x2a2e36);
    trim.box(s * 0.45, 0.22, -1.62, 0.18, 0.18, 0.4, 0, 0x888e98, 0xaab0ba);
    trim.box(s * 0.42, 0.36, 1.84, 0.28, 0.14, 0.1, 0, 0xfff3b0, 0xfff3b0);
  }
  trim.box(0, 0.96, 0.05, 0.62, 0.34, 0.5, 0, 0xe9edf2, 0xf8fafc);
  const wheel = new MeshBuilder();
  cylinderX(wheel, 0, 0, 0, 0.38, 0.36, 10, TIRE, HUB);
  const rear = new MeshBuilder();
  cylinderX(rear, 0, 0, 0, 0.44, 0.46, 10, TIRE, HUB);
  const flame = new ConeGeometry(0.28, 1.5, 6);
  flame.rotateX(-Math.PI / 2);
  flame.translate(0, 0, -0.75);
  const shield = new IcosahedronGeometry(1.95, 1);
  const helmet = new IcosahedronGeometry(0.34, 1);
  const blob = new CircleGeometry(1.55, 14);
  blob.rotateX(-Math.PI / 2);
  shared = { body: body.build(), trim: trim.build(), wheel: wheel.build(), rearWheel: rear.build(), flame, shield, helmet, blob };
  return shared;
}

const MATS = {
  trim: new MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  glow: new MeshBasicMaterial({ color: 0xffa23a, transparent: true, opacity: 0.85 }),
  shield: new MeshBasicMaterial({ color: 0x59d8ff, transparent: true, opacity: 0.28, depthWrite: false }),
  blob: new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }),
  suit: new MeshLambertMaterial({ color: 0xf0f2f6, flatShading: true }),
};

// One kart's model, tinted by its colour and posed from a view each frame.
export class KartMesh {
  readonly group = new Group();
  private readonly pivot = new Group();
  private readonly body: Mesh;
  private readonly bodyMat: MeshLambertMaterial;
  private readonly helmetMat: MeshLambertMaterial;
  private readonly wheels: Mesh[] = [];
  private readonly front: Group[] = [];
  private readonly flame: Mesh;
  private readonly shield: Mesh;
  private readonly blob: Mesh;
  color = -1;

  constructor() {
    const p = parts();
    this.bodyMat = new MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true });
    this.helmetMat = new MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    this.body = new Mesh(p.body, this.bodyMat);
    this.pivot.add(this.body, new Mesh(p.trim, MATS.trim));
    const helmet = new Mesh(p.helmet, this.helmetMat);
    helmet.position.set(0, 1.4, 0.02);
    this.pivot.add(helmet);
    for (const [x, z, rear] of [[-0.88, 1.0, false], [0.88, 1.0, false], [-0.92, -0.95, true], [0.92, -0.95, true]] as const) {
      const g = new Group();
      g.position.set(x, rear ? 0.44 : 0.38, z);
      const m = new Mesh(rear ? p.rearWheel : p.wheel, MATS.trim);
      g.add(m);
      this.pivot.add(g);
      this.wheels.push(m);
      if (!rear) this.front.push(g);
    }
    this.flame = new Mesh(p.flame, MATS.glow);
    this.flame.position.set(0, 0.34, -1.62);
    this.shield = new Mesh(p.shield, MATS.shield);
    this.shield.position.y = 0.7;
    this.blob = new Mesh(p.blob, MATS.blob);
    this.pivot.add(this.flame, this.shield);
    this.group.add(this.pivot, this.blob);
    this.pivot.rotation.order = 'YXZ';
  }

  setColor(i: number): void {
    if (i === this.color) return;
    this.color = i;
    const c = new Color(COLORS[i % COLORS.length]);
    this.bodyMat.color.copy(c);
    this.helmetMat.color.copy(c).lerp(new Color(0xffffff), 0.35);
  }

  update(v: KartView, time: number, groundY: number): void {
    this.setColor(v.color);
    const g = this.group;
    g.position.set(v.x, v.y, v.z);
    this.blob.position.set(0, groundY - v.y + 0.06, 0);
    this.blob.scale.setScalar(1 - Math.min(0.4, Math.max(0, v.y - groundY) * 0.1));
    const p = this.pivot;
    const spin = v.spin >= 0 ? v.spin * Math.PI * 4 : 0;
    p.rotation.set(-v.pitch, v.yaw + spin, v.steer * 0.05 + v.drift * 0.05);
    p.position.y = Math.sin(time * 40 + v.slot) * 0.012 * Math.min(1, Math.abs(v.speed) / 12) + (v.spin >= 0 ? Math.sin(v.spin * Math.PI) * 0.5 : 0);
    for (const f of this.front) f.rotation.y = -v.steer * 0.5;
    for (const w of this.wheels) w.rotation.x = v.wheel / 0.4;
    this.flame.visible = v.boost;
    if (v.boost) {
      const s = 0.8 + Math.sin(time * 60 + v.slot) * 0.25;
      this.flame.scale.set(s, s, 0.9 + Math.sin(time * 47) * 0.4);
    }
    this.shield.visible = v.shield;
    if (v.shield) this.shield.scale.setScalar(1 + Math.sin(time * 6) * 0.04);
  }
}
