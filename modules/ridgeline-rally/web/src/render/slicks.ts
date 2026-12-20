import { CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry, Sprite, SpriteMaterial } from 'three';
import { SLICK_R } from '../kart.ts';
import type { Surface } from './surface.ts';

export interface SlickSpot { id: number; x: number; z: number }

// The drawn puddle is a little wider than the part that spins a kart, so the edge of the oil is something to stay clear of.
const DISC = SLICK_R * 3.4;
const SHIMMER_H = 1.2;
const SIGN_Y = 2.7;
const SIGN_SIZE = 2;
const TEX = 512;

// An irregular outline, the same for every texture so the film sits inside the puddle.
function blob(g: CanvasRenderingContext2D, r: number): void {
  const c = TEX / 2;
  g.beginPath();
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const rr = r * (1 + 0.09 * Math.sin(3 * a + 1) + 0.06 * Math.sin(5 * a + 2) + 0.04 * Math.sin(7 * a + 0.5));
    const x = c + Math.cos(a) * rr;
    const y = c + Math.sin(a) * rr;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
}

function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas');
  c.width = c.height = TEX;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

// Dark, glossy oil with a pale rim that lifts it off asphalt, and a few sheen streaks.
function puddleTexture(): CanvasTexture {
  const [c, g] = canvas();
  if (g) {
    const R = TEX * 0.4;
    blob(g, R);
    const body = g.createRadialGradient(TEX / 2, TEX / 2, 10, TEX / 2, TEX / 2, R * 1.1);
    body.addColorStop(0, 'rgba(2,3,8,0.98)');
    body.addColorStop(1, 'rgba(8,10,20,0.96)');
    g.fillStyle = body;
    g.fill();
    g.save();
    blob(g, R);
    g.clip();
    const gloss = g.createLinearGradient(TEX * 0.2, TEX * 0.15, TEX * 0.6, TEX * 0.6);
    gloss.addColorStop(0, 'rgba(120,150,215,0.38)');
    gloss.addColorStop(0.5, 'rgba(90,100,170,0.12)');
    gloss.addColorStop(1, 'rgba(90,100,170,0)');
    g.fillStyle = gloss;
    g.fillRect(0, 0, TEX, TEX);
    g.strokeStyle = 'rgba(170,185,235,0.3)';
    g.lineWidth = 6;
    g.lineCap = 'round';
    for (const [x0, y0, x1, y1] of [[150, 190, 250, 140], [180, 250, 300, 190], [260, 330, 340, 290]]) {
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
    }
    g.restore();
    g.shadowColor = 'rgba(175,160,235,0.9)';
    g.shadowBlur = 20;
    g.strokeStyle = 'rgba(205,195,245,0.85)';
    g.lineWidth = 16;
    blob(g, R * 0.985);
    g.stroke();
  }
  return new CanvasTexture(c);
}

// Thin bands of colour, like the film oil makes on water; two copies turning against each other shift it about.
function filmTexture(): CanvasTexture {
  const [c, g] = canvas();
  if (g) {
    const R = TEX * 0.4;
    g.save();
    blob(g, R * 0.97);
    g.clip();
    for (let i = 0; i < 9; i++) {
      g.strokeStyle = `hsla(${(170 + i * 38) % 360},90%,60%,0.65)`;
      g.lineWidth = 5 + (i % 3) * 2;
      blob(g, R * (0.16 + i * 0.1));
      g.stroke();
    }
    g.restore();
  }
  return new CanvasTexture(c);
}

// Fades to nothing towards its top: a faint haze over the oil, never a solid shape.
function hazeTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 64;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (g) {
    const fade = g.createLinearGradient(0, 64, 0, 0);
    fade.addColorStop(0, 'rgba(176,70,235,0.16)');
    fade.addColorStop(1, 'rgba(176,70,235,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 4, 64);
  }
  return new CanvasTexture(c);
}

// A small warning triangle, hot orange with a dark mark: it reads as danger by its colour and shape and is nothing like a pickup.
function signTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (g) {
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(64, 10);
    g.lineTo(118, 108);
    g.lineTo(10, 108);
    g.closePath();
    g.fillStyle = '#ff6a1f';
    g.fill();
    g.strokeStyle = '#2a0d05';
    g.lineWidth = 9;
    g.stroke();
    g.fillStyle = '#2a0d05';
    g.fillRect(58, 42, 12, 34);
    g.beginPath();
    g.arc(64, 90, 7, 0, Math.PI * 2);
    g.fill();
  }
  return new CanvasTexture(c);
}

interface Item { root: Group; film: Mesh[]; ring: Mesh; haze: Mesh; sign: Sprite; born: number }

// The oil patches karts have dropped: a dark glossy puddle lying on the road with a thin shifting film, and a faint violet haze over it.
export class SlickLayer {
  readonly group = new Group();
  private readonly items = new Map<number, Item>();
  private time = 0;
  private readonly surf: Surface = { y: 0, yaw: 0, pitch: 0 };
  private readonly flat = (order: number): { transparent: boolean; depthWrite: boolean; side: typeof DoubleSide; polygonOffset: boolean; polygonOffsetFactor: number; polygonOffsetUnits: number } => ({ transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: order, polygonOffsetUnits: order });
  private readonly mat = new MeshBasicMaterial({ map: puddleTexture(), ...this.flat(-6) });
  private readonly filmMat = new MeshBasicMaterial({ map: filmTexture(), opacity: 0.55, ...this.flat(-7) });
  private readonly ringMat = new MeshBasicMaterial({ color: 0xb046eb, opacity: 0.4, ...this.flat(-8) });
  private readonly hazeMat = new MeshBasicMaterial({ map: hazeTexture(), transparent: true, depthWrite: false, side: DoubleSide });
  private readonly signMat = new SpriteMaterial({ map: signTexture(), transparent: true, depthWrite: false });
  private readonly geo = new PlaneGeometry(DISC, DISC);
  private readonly ringGeo = new RingGeometry(0.96, 1, 64);
  private readonly hazeGeo = new CylinderGeometry(DISC * 0.36, DISC * 0.4, SHIMMER_H, 20, 1, true);

  constructor(private readonly surface: (x: number, z: number, out: Surface) => Surface) {
    this.geo.rotateX(-Math.PI / 2);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.hazeGeo.translate(0, SHIMMER_H / 2, 0);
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
      const turn = (s.id * 2.4) % 6.28;
      const disc = new Mesh(this.geo, this.mat);
      disc.rotation.y = turn;
      disc.renderOrder = 2;
      const film = [new Mesh(this.geo, this.filmMat), new Mesh(this.geo, this.filmMat)];
      film.forEach((f, i) => { f.rotation.y = turn + i * 2; f.scale.setScalar(1 - i * 0.07); f.renderOrder = 3 + i; });
      const ring = new Mesh(this.ringGeo, this.ringMat);
      ring.renderOrder = 6;
      const haze = new Mesh(this.hazeGeo, this.hazeMat);
      haze.renderOrder = 7;
      const sign = new Sprite(this.signMat);
      sign.scale.set(SIGN_SIZE, SIGN_SIZE, 1);
      sign.position.y = SIGN_Y;
      sign.renderOrder = 8;
      root.add(disc, ...film, ring, haze, sign);
      root.scale.setScalar(0.01);
      this.items.set(s.id, { root, film, ring, haze, sign, born: this.time });
      this.group.add(root);
    }
    for (const [id, it] of this.items) {
      if (live.has(id)) continue;
      this.group.remove(it.root);
      this.items.delete(id);
    }
  }

  // A fresh patch splashes out to its size instead of appearing; the film turns and a ring spreads from the edge.
  tick(dt: number): void {
    this.time += dt;
    const t = this.time;
    for (const it of this.items.values()) {
      const u = Math.min(1, (t - it.born) / 0.4);
      if (u < 1 || it.root.scale.x < 1) it.root.scale.setScalar(Math.max(0.01, 1 - (1 - u) ** 3 * (1 + 0.6 * Math.cos(u * Math.PI * 1.5))));
      it.film[0].rotation.y += dt * 0.22;
      it.film[1].rotation.y -= dt * 0.31;
      const w = (t * 0.7 + it.born) % 1;
      it.ring.scale.setScalar(DISC * (0.42 + 0.14 * w));
      it.sign.position.y = SIGN_Y + 0.12 * Math.sin(t * 2 + it.born);
      it.haze.scale.set(1 + 0.03 * Math.sin(t * 2.3 + it.born), 1, 1 + 0.03 * Math.sin(t * 2.3 + it.born));
    }
    this.ringMat.opacity = 0.35;
    this.hazeMat.opacity = 0.8 + 0.2 * Math.sin(t * 2.6);
  }
}
