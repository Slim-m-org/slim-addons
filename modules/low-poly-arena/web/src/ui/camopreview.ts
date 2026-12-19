import { Color, Mesh, type BufferGeometry } from 'three';
import { applyCamo, shapeMaterials } from '../render/camo.ts';
import { GUN_MAKERS } from '../render/guns2.ts';

export interface Facet { pts: Array<[number, number]>; depth: number; fill: string }
export interface Shape { facets: Facet[]; w: number; h: number }

const LIGHT = [0.35, 0.8, 0.5];
const cache = new Map<string, Shape>();

// The gun seen from its right side, as flat-shaded faces far to near. Built from the same geometry the game draws.
export function gunShape(weapon: number, camo: number): Shape {
  const key = `${weapon}:${camo}`;
  const had = cache.get(key);
  if (had) return had;
  const gun = GUN_MAKERS[Math.min(weapon, GUN_MAKERS.length - 1)](shapeMaterials());
  applyCamo(gun.group, camo);
  const facets: Facet[] = [];
  gun.group.traverse((o) => (o as Mesh).isMesh && facetsOf((o as Mesh).geometry, facets));
  facets.sort((a, b) => a.depth - b.depth);
  const xs = facets.flatMap((f) => f.pts.map((p) => p[0]));
  const ys = facets.flatMap((f) => f.pts.map((p) => p[1]));
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  for (const f of facets) f.pts = f.pts.map(([x, y]) => [x - left, y - top]);
  const shape = { facets, w: Math.max(...xs) - left, h: Math.max(...ys) - top };
  cache.set(key, shape);
  return shape;
}

function facetsOf(geo: BufferGeometry, out: Facet[]): void {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const col = geo.getAttribute('color');
  for (let t = 0; t < pos.count; t += 3) {
    if (nor.getX(t) < -0.05) continue;
    const lit = Math.max(0, nor.getX(t) * LIGHT[0] + nor.getY(t) * LIGHT[1] + nor.getZ(t) * LIGHT[2]);
    const k = 0.5 + 0.55 * lit;
    const fill = new Color(Math.min(1, col.getX(t) * k), Math.min(1, col.getY(t) * k), Math.min(1, col.getZ(t) * k)).getStyle();
    const idx = [t, t + 1, t + 2];
    out.push({
      // Seen from +x with the muzzle (negative z) to the right.
      pts: idx.map((i): [number, number] => [-pos.getZ(i), -pos.getY(i)]),
      depth: idx.reduce((n, i) => n + pos.getX(i), 0) / 3,
      fill,
    });
  }
}

// Fits the shape into the canvas, centred, with a margin.
export function drawGun(ctx: CanvasRenderingContext2D, shape: Shape, width: number, height: number): void {
  ctx.clearRect(0, 0, width, height);
  const scale = Math.min((width * 0.9) / shape.w, (height * 0.86) / shape.h);
  const ox = (width - shape.w * scale) / 2;
  const oy = (height - shape.h * scale) / 2;
  for (const f of shape.facets) {
    ctx.beginPath();
    f.pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(ox + x * scale, oy + y * scale) : ctx.lineTo(ox + x * scale, oy + y * scale)));
    ctx.closePath();
    ctx.fillStyle = f.fill;
    ctx.fill();
    ctx.strokeStyle = f.fill;
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }
}
