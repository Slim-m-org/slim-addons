import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import { HOLLOW_BARK, HOLLOWS } from '../forestcover.ts';
import { groundAt, type World } from '../world.ts';
import { hollowLog } from './arenaparts.ts';
import { meshesOf, newParts, type MapMeshes, type Parts } from './kit/parts.ts';
import { rampTrim, wedge } from './mapmesh.ts';

function logsAndBoards(p: Parts, world: World, rnd: () => number): void {
  for (const h of HOLLOWS) if (!h.stone) for (const s of [1, -1]) hollowLog(p, h.x * s, h.z * s, h.alongX, groundAt(world, h.x * s, h.z * s));
  for (const b of world.boxes) {
    if (b.ramp || b.hidden || b.color === HOLLOW_BARK) continue;
    const w = b.x1 - b.x0;
    const d = b.z1 - b.z0;
    const h = b.y1 - b.y0;
    const tone = (rnd() - 0.5) * 0.1;
    // Walls read as stacked logs, floors and roofs as boards.
    if (h > 0.55 && (w < 0.4 || d < 0.4) && Math.max(w, d) > 0.5) {
      const n = Math.max(1, Math.round(h / 0.27));
      for (let i = 0; i < n; i++) {
        const y0 = b.y0 + (h * i) / n;
        p.dull.block(b.x0, y0, b.z0, b.x1, y0 + h / n, b.z1, b.color, 0.07, tone + ((i * 7) % 5) * 0.05 - 0.1);
      }
    } else if (h < 0.55 && Math.min(w, d) > 1.2) {
      const n = Math.max(2, Math.round(w / 0.36));
      for (let i = 0; i < n; i++) p.dull.block(b.x0 + (w * i) / n, b.y0, b.z0, b.x0 + (w * (i + 1)) / n - 0.012, b.y1, b.z1, b.color, 0.02, tone + ((i * 5) % 7) * 0.035 - 0.1);
    } else p.dull.block(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, b.color, 0.03, tone);
  }
}


// Pine Ridge's timber: stacked-log walls, board floors and roofs, hollow logs, and the ramps.
export function buildForestMeshes(world: World): MapMeshes {
  const p = newParts();
  logsAndBoards(p, world, mulberry32(42));
  for (const r of world.ramps) {
    wedge(p.dull, r, r.color);
    rampTrim(p, r, 0x4c3a29);
  }
  return meshesOf(p);
}
