import type { BufferAttribute, BufferGeometry } from 'three';

// How far apart two faces are put, and how close they must be to count as drawn at the same depth. The gap holds at the far side of every map.
export const LIFT = 0.004;
const SAME = 0.006;
// Patches smaller than this are not worth looking for.
const LEAST = 0.002;
const MAX_LIFT = 0.03;

interface Face { from: number; tris: number; geo: number; area: number; offset: number; dir: number; shade: number; u0: number; u1: number; v0: number; v1: number; flat: number[]; lift: number }

const colorKey = (c: BufferAttribute, i: number): number => Math.round(c.getX(i) * 60) * 1e6 + Math.round(c.getY(i) * 60) * 1e3 + Math.round(c.getZ(i) * 60);

// Every flat patch: neighbouring triangles of one plane and colour count as one, so a quad is never torn along its diagonal.
function facesOf(geos: BufferGeometry[]): Face[] {
  const out: Face[] = [];
  geos.forEach((g, geo) => {
    const pos = g.getAttribute('position').array;
    const color = g.getAttribute('color') as BufferAttribute;
    let last: Face | null = null;
    for (let i = 0; i + 8 < pos.length; i += 9) {
      const ax = pos[i];
      const ay = pos[i + 1];
      const az = pos[i + 2];
      const bx = pos[i + 3] - ax;
      const by = pos[i + 4] - ay;
      const bz = pos[i + 5] - az;
      const cx = pos[i + 6] - ax;
      const cy = pos[i + 7] - ay;
      const cz = pos[i + 8] - az;
      let nx = by * cz - bz * cy;
      let ny = bz * cx - bx * cz;
      let nz = bx * cy - by * cx;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      // The underside of what stands on the ground is never seen.
      if (len < LEAST || (ay < 0.02 && ny < -0.9 * len)) continue;
      nx /= len;
      ny /= len;
      nz /= len;
      const dir = Math.round(nx * 50 + 50) * 1e6 + Math.round(ny * 50 + 50) * 1e3 + Math.round(nz * 50 + 50);
      const offset = nx * ax + ny * ay + nz * az;
      const shade = geo * 1e9 + colorKey(color, i / 3);
      const axis = Math.abs(nx) > 0.6 ? 0 : Math.abs(ny) > 0.6 ? 1 : 2;
      const u = axis === 0 ? 1 : axis === 1 ? 2 : 0;
      const v = axis === 0 ? 2 : axis === 1 ? 0 : 1;
      const p = [pos[i + u], pos[i + v], pos[i + 3 + u], pos[i + 3 + v], pos[i + 6 + u], pos[i + 6 + v]];
      const u0 = Math.min(p[0], p[2], p[4]);
      const u1 = Math.max(p[0], p[2], p[4]);
      const v0 = Math.min(p[1], p[3], p[5]);
      const v1 = Math.max(p[1], p[3], p[5]);
      if (last && last.tris === 1 && last.from === i - 9 && last.dir === dir && last.shade === shade && Math.abs(last.offset - offset) < 1e-4) {
        last.tris = 2;
        last.area += len / 2;
        last.u0 = Math.min(last.u0, u0);
        last.u1 = Math.max(last.u1, u1);
        last.v0 = Math.min(last.v0, v0);
        last.v1 = Math.max(last.v1, v1);
        last.flat.push(...p);
        continue;
      }
      last = { from: i, tris: 1, geo, area: len / 2, offset, dir, shade, u0, u1, v0, v1, flat: p, lift: 0 };
      out.push(last);
    }
  });
  return out;
}

// The area two triangles share, by cutting the first with each edge of the second.
function shared(a: number[], i: number, b: number[], j: number): number {
  let poly = [a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5]];
  const turn = Math.sign((b[j + 2] - b[j]) * (b[j + 5] - b[j + 1]) - (b[j + 3] - b[j + 1]) * (b[j + 4] - b[j]));
  for (let e = 0; e < 6 && poly.length > 4; e += 2) {
    const [px, py, qx, qy] = [b[j + e], b[j + e + 1], b[j + ((e + 2) % 6)], b[j + ((e + 3) % 6)]];
    const next: number[] = [];
    for (let k = 0; k < poly.length; k += 2) {
      const [rx, ry, sx, sy] = [poly[k], poly[k + 1], poly[(k + 2) % poly.length], poly[(k + 3) % poly.length]];
      const r = ((qx - px) * (ry - py) - (qy - py) * (rx - px)) * turn;
      const s = ((qx - px) * (sy - py) - (qy - py) * (sx - px)) * turn;
      if (r >= 0) next.push(rx, ry);
      if (r >= 0 !== s >= 0) next.push(rx + ((sx - rx) * r) / (r - s), ry + ((sy - ry) * r) / (r - s));
    }
    poly = next;
  }
  let sum = 0;
  for (let k = 0; k < poly.length; k += 2) sum += poly[k] * poly[(k + 3) % poly.length] - poly[(k + 2) % poly.length] * poly[k + 1];
  return Math.abs(sum) / 2;
}

function meet(a: Face, b: Face): number {
  if (a.u0 >= b.u1 || b.u0 >= a.u1 || a.v0 >= b.v1 || b.v0 >= a.v1) return 0;
  let sum = 0;
  for (let i = 0; i < a.flat.length; i += 6) for (let j = 0; j < b.flat.length; j += 6) sum += shared(a.flat, i, b.flat, j);
  return sum;
}

// Calls back with every two faces of different colour that lie on one plane, face the same way and overlap.
function pairs(faces: Face[], within: number, least: number, found: (a: Face, b: Face, area: number) => void): void {
  faces.sort((a, b) => a.dir - b.dir || a.offset - b.offset);
  for (let i = 0; i < faces.length;) {
    let j = i + 1;
    while (j < faces.length && faces[j].dir === faces[i].dir && faces[j].offset - faces[j - 1].offset <= within) j++;
    const plane = faces.slice(i, j).sort((a, b) => a.u0 - b.u0);
    const open: Face[] = [];
    for (const f of plane) {
      let kept = 0;
      for (const o of open) if (o.u1 > f.u0) open[kept++] = o;
      open.length = kept;
      for (const o of open) {
        if (o.shade === f.shade || o.v0 >= f.v1 || f.v0 >= o.v1 || Math.abs(o.offset - f.offset) > within) continue;
        const area = meet(o, f);
        if (area >= least) found(o, f, area);
      }
      open.push(f);
    }
    i = j;
  }
}

export interface Fight { at: [number, number, number]; area: number; dir: number }

// Where two colours are drawn at the same depth and flicker against each other as the view moves.
export function fightsIn(geos: BufferGeometry[], within = 0.002, least = 0.004): Fight[] {
  const out: Fight[] = [];
  pairs(facesOf(geos), within, least, (a, b, area) => {
    const small = a.area < b.area ? a : b;
    const pos = geos[small.geo].getAttribute('position').array;
    out.push({ at: [0, 1, 2].map((k) => (pos[small.from + k] + pos[small.from + 3 + k] + pos[small.from + 6 + k]) / 3) as [number, number, number], area, dir: small.dir });
  });
  return out.sort((a, b) => b.area - a.area);
}

// Lifts the smaller of any two such faces off the larger, so trim stays on top of the wall it is drawn on.
export function separate(geos: BufferGeometry[]): void {
  const over = new Map<Face, Face[]>();
  pairs(facesOf(geos), SAME, LEAST, (a, b) => {
    const [small, large] = a.area < b.area || (a.area === b.area && a.geo * 1e9 + a.from > b.geo * 1e9 + b.from) ? [a, b] : [b, a];
    const list = over.get(small);
    if (list) list.push(large);
    else over.set(small, [large]);
  });
  const order = [...over.keys()].sort((a, b) => b.area - a.area || a.geo - b.geo || a.from - b.from);
  for (const f of order) {
    const top = Math.max(...over.get(f)!.map((l) => l.offset + l.lift));
    f.lift = Math.min(MAX_LIFT, Math.max(0, top + LIFT - f.offset));
    const g = geos[f.geo];
    const pos = g.getAttribute('position').array;
    const nor = [Math.floor(f.dir / 1e6) - 50, (Math.floor(f.dir / 1e3) % 1e3) - 50, (f.dir % 1e3) - 50];
    const len = Math.hypot(...nor);
    for (let i = f.from; i < f.from + f.tris * 9; i++) pos[i] += (nor[(i - f.from) % 3] / len) * f.lift;
  }
}
