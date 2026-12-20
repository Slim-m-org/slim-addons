import { AdditiveBlending, CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { SLICK_R } from '../kart.ts';
import type { Surface } from './surface.ts';

export interface SlickSpot { id: number; x: number; z: number }

const DISC = SLICK_R * 2.4;
const BEACON_H = 3.6;

// Dark glossy oil with a bright rainbow rim, so it reads against asphalt as well as sand.
function patchTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (g) {
    const body = g.createRadialGradient(128, 128, 8, 128, 128, 124);
    body.addColorStop(0, 'rgba(2,3,8,0.98)');
    body.addColorStop(0.8, 'rgba(4,6,12,0.96)');
    body.addColorStop(0.9, 'rgba(10,12,22,0.7)');
    body.addColorStop(1, 'rgba(10,12,22,0)');
    g.fillStyle = body;
    g.fillRect(0, 0, 256, 256);
    const rim: Array<[number, string, number]> = [[116, '#7ff5ff', 7], [106, '#b784ff', 6], [97, '#ff7ad0', 4]];
    for (const [r, color, w] of rim) {
      g.strokeStyle = color;
      g.globalAlpha = 0.92;
      g.lineWidth = w;
      g.beginPath();
      g.arc(128, 128, r, 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
    const sheen = g.createRadialGradient(92, 88, 4, 92, 88, 66);
    sheen.addColorStop(0, 'rgba(140,215,255,0.6)');
    sheen.addColorStop(0.5, 'rgba(200,130,255,0.32)');
    sheen.addColorStop(1, 'rgba(140,215,255,0)');
    g.fillStyle = sheen;
    g.fillRect(0, 0, 256, 256);
  }
  return new CanvasTexture(c);
}

// A soft column that fades towards its top: a flat disc is a sliver from far away, a column is not.
function beaconTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 64;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (g) {
    const fade = g.createLinearGradient(0, 64, 0, 0);
    fade.addColorStop(0, 'rgba(130,240,255,0.95)');
    fade.addColorStop(0.55, 'rgba(180,130,255,0.5)');
    fade.addColorStop(1, 'rgba(255,120,210,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 4, 64);
  }
  return new CanvasTexture(c);
}

// The oil patches karts have dropped: a dark disc lying on the road surface, with a glowing column over it.
export class SlickLayer {
  readonly group = new Group();
  private readonly items = new Map<number, { root: Group; born: number }>();
  private time = 0;
  private readonly surf: Surface = { y: 0, yaw: 0, pitch: 0 };
  private readonly mat = new MeshBasicMaterial({ map: patchTexture(), transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  private readonly beaconMat = new MeshBasicMaterial({ map: beaconTexture(), transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending });
  private readonly geo = new PlaneGeometry(DISC, DISC);
  private readonly beaconGeo = new CylinderGeometry(0.5, 0.5, BEACON_H, 10, 1, true);

  constructor(private readonly surface: (x: number, z: number, out: Surface) => Surface) {
    this.geo.rotateX(-Math.PI / 2);
    this.beaconGeo.translate(0, BEACON_H / 2, 0);
  }

  set(spots: readonly SlickSpot[]): void {
    const live = new Set<number>();
    for (const s of spots) {
      live.add(s.id);
      if (this.items.has(s.id)) continue;
      const at = this.surface(s.x, s.z, this.surf);
      const root = new Group();
      root.rotation.order = 'YXZ';
      root.position.set(s.x, at.y + 0.08, s.z);
      root.rotation.set(at.pitch, at.yaw, 0);
      const disc = new Mesh(this.geo, this.mat);
      disc.rotation.y = (s.id * 2.4) % 6.28;
      disc.renderOrder = 2;
      const beacon = new Mesh(this.beaconGeo, this.beaconMat);
      beacon.renderOrder = 3;
      root.add(disc, beacon);
      root.scale.setScalar(0.01);
      this.items.set(s.id, { root, born: this.time });
      this.group.add(root);
    }
    for (const [id, it] of this.items) {
      if (live.has(id)) continue;
      this.group.remove(it.root);
      this.items.delete(id);
    }
  }

  // A fresh patch splashes out to its size instead of appearing.
  tick(dt: number): void {
    this.time += dt;
    for (const it of this.items.values()) {
      const u = Math.min(1, (this.time - it.born) / 0.4);
      if (u < 1 || it.root.scale.x < 1) it.root.scale.setScalar(Math.max(0.01, 1 - (1 - u) ** 3 * (1 + 0.6 * Math.cos(u * Math.PI * 1.5))));
    }
  }
}
