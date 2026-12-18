import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, type Scene } from 'three';

// A shot's trail never draws thinner than this many screen pixels, however far the end is.
export const MIN_PIXELS = 1.6;
// Nor wider, so a shooter does not see a wedge leave their own barrel.
export const MAX_PIXELS = 4;
const BASE_WIDTH = 0.03;
const MAX_TRACERS = 40;
const TINT = new Color(5, 3.6, 1.5);

export interface View { x: number; y: number; z: number; fovDeg: number; tall: number }

// World size of one screen pixel at a distance from the camera.
export const pixelAt = (view: View, dist: number): number => (2 * Math.max(0.3, dist) * Math.tan((view.fovDeg * Math.PI) / 360)) / view.tall;

// The four corners of a flat ribbon from `from` to `to` that faces the camera and keeps its on-screen width along its whole length.
export function ribbon(from: number[], to: number[], view: View, base = BASE_WIDTH, minPx = MIN_PIXELS): number[] {
  const dir = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const mid = [(from[0] + to[0]) / 2 - view.x, (from[1] + to[1]) / 2 - view.y, (from[2] + to[2]) / 2 - view.z];
  let side = [dir[1] * mid[2] - dir[2] * mid[1], dir[2] * mid[0] - dir[0] * mid[2], dir[0] * mid[1] - dir[1] * mid[0]];
  let n = Math.hypot(side[0], side[1], side[2]);
  if (n < 1e-6) {
    side = [-dir[2], 0, dir[0]];
    n = Math.hypot(side[0], side[2]) || 1;
  }
  const out: number[] = [];
  for (const p of [from, to]) {
    const px = pixelAt(view, Math.hypot(p[0] - view.x, p[1] - view.y, p[2] - view.z));
    const half = Math.min(MAX_PIXELS * px, Math.max(base, minPx * px)) / 2;
    for (const s of [-1, 1]) out.push(p[0] + (side[0] / n) * half * s, p[1] + (side[1] / n) * half * s, p[2] + (side[2] / n) * half * s);
  }
  return out;
}

interface Slot { mesh: Mesh; pos: BufferAttribute; mat: MeshBasicMaterial; life: number; max: number; from: number[]; to: number[] }

// Beams that fade over `max` seconds; each is rebuilt every frame so it keeps facing the camera.
export class Tracers {
  private readonly slots: Slot[] = [];
  private view: View = { x: 0, y: 0, z: 0, fovDeg: 70, tall: 720 };

  constructor(scene: Scene) {
    for (let i = 0; i < MAX_TRACERS; i++) {
      const g = new BufferGeometry();
      const pos = new BufferAttribute(new Float32Array(12), 3);
      pos.setUsage(DynamicDrawUsage);
      g.setAttribute('position', pos);
      g.setIndex([0, 1, 2, 2, 1, 3]);
      const mat = new MeshBasicMaterial({ color: TINT.clone(), blending: AdditiveBlending, depthWrite: false, transparent: true, side: DoubleSide });
      const mesh = new Mesh(g, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.slots.push({ mesh, pos, mat, life: 0, max: 1, from: [0, 0, 0], to: [0, 0, 0] });
    }
  }

  setView(view: View): void {
    this.view = view;
  }

  add(from: number[], to: number[], seconds: number): void {
    const s = this.slots.find((x) => x.life <= 0);
    if (!s || Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) < 0.5) return;
    s.from = from.slice(0, 3);
    s.to = to.slice(0, 3);
    s.life = s.max = seconds;
    s.mesh.visible = true;
    this.shape(s);
  }

  clear(): void {
    for (const s of this.slots) {
      s.life = 0;
      s.mesh.visible = false;
    }
  }

  update(dt: number): void {
    for (const s of this.slots) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
        continue;
      }
      const k = s.life / s.max;
      s.mat.color.copy(TINT).multiplyScalar(k * k);
      this.shape(s);
    }
  }

  private shape(s: Slot): void {
    const c = ribbon(s.from, s.to, this.view);
    for (let i = 0; i < 12; i++) s.pos.array[i] = c[i];
    s.pos.needsUpdate = true;
  }
}
