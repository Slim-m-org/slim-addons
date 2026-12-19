import { CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { SLICK_R } from '../kart.ts';

export interface SlickSpot { id: number; x: number; z: number }

function patchTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (g) {
    const body = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    body.addColorStop(0, 'rgba(4,6,12,0.97)');
    body.addColorStop(0.82, 'rgba(6,8,14,0.94)');
    body.addColorStop(1, 'rgba(10,12,20,0)');
    g.fillStyle = body;
    g.fillRect(0, 0, 128, 128);
    const sheen = g.createRadialGradient(46, 44, 2, 46, 44, 34);
    sheen.addColorStop(0, 'rgba(120,200,255,0.55)');
    sheen.addColorStop(0.5, 'rgba(190,120,255,0.28)');
    sheen.addColorStop(1, 'rgba(120,200,255,0)');
    g.fillStyle = sheen;
    g.fillRect(0, 0, 128, 128);
  }
  return new CanvasTexture(c);
}

// The oil patches karts have dropped, as flat dark discs lying on the road.
export class SlickLayer {
  readonly group = new Group();
  private readonly meshes = new Map<number, Mesh>();
  private readonly born = new Map<number, number>();
  private time = 0;
  private readonly mat = new MeshBasicMaterial({ map: patchTexture(), transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  private readonly geo = new PlaneGeometry(SLICK_R * 2.3, SLICK_R * 2.3);

  constructor(private readonly groundAt: (x: number, z: number) => number) {
    this.geo.rotateX(-Math.PI / 2);
  }

  set(spots: readonly SlickSpot[]): void {
    const live = new Set<number>();
    for (const s of spots) {
      live.add(s.id);
      if (this.meshes.has(s.id)) continue;
      const m = new Mesh(this.geo, this.mat);
      m.position.set(s.x, this.groundAt(s.x, s.z) + 0.06, s.z);
      m.rotation.y = (s.id * 2.4) % 6.28;
      m.renderOrder = 2;
      m.scale.setScalar(0.01);
      this.meshes.set(s.id, m);
      this.born.set(s.id, this.time);
      this.group.add(m);
    }
    for (const [id, m] of this.meshes) {
      if (live.has(id)) continue;
      this.group.remove(m);
      this.meshes.delete(id);
      this.born.delete(id);
    }
  }

  // A fresh patch splashes out to its size instead of appearing.
  tick(dt: number): void {
    this.time += dt;
    for (const [id, m] of this.meshes) {
      const u = Math.min(1, (this.time - (this.born.get(id) ?? 0)) / 0.4);
      if (u < 1 || m.scale.x < 1) m.scale.setScalar(Math.max(0.01, 1 - (1 - u) ** 3 * (1 + 0.6 * Math.cos(u * Math.PI * 1.5))));
    }
  }
}
