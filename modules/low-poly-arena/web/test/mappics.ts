import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { raycastWorld } from '../src/combat.ts';
import { EYE_STAND } from '../src/mapkit/limits.ts';
import { distancesFrom } from '../src/mapkit/graph.ts';
import { hasCover, SIGHT_REACH } from '../src/mapkit/sense.ts';
import { nodeClasses } from '../src/mapkit/validate.ts';
import { nearestNode } from '../src/nav.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { allMaps, auditWorld, cachedNav, reportOf } from './fixtures.ts';
import { Canvas, type Rgb } from './pngdraw.ts';

// Top-down validator pictures, one PNG per map: nav classes, longest sight lines, cover, and walking time from each side's spawns. Run by hand, never by the suite.
if (!process.env.SHOTS) throw new Error('set SHOTS to the folder the pictures go in');
const OUT = join(process.env.SHOTS, 'laneA');
const PANEL = 560;
const CLASS_COLOUR = { main: [90, 200, 120], trap: [240, 160, 50], perch: [240, 220, 90], sealed: [230, 70, 70] } as const;

for (const d of allMaps()) {
  const w = auditWorld(d);
  const nav = cachedNav(d);
  const report = reportOf(d);
  const span = (w.half + 2) * 2;
  const s = PANEL / span;
  const sx = (x: number): number => (x + w.half + 2) * s;
  const sy = (z: number): number => (z + w.half + 2) * s;

  const base = (title: string): Canvas => {
    const c = new Canvas(PANEL, PANEL);
    const solid = w.boxes.filter((b) => !b.pane && !b.hidden && !b.open).sort((p, q) => p.y1 - q.y1);
    for (const b of solid) {
      const g = Math.min(150, 55 + b.y1 * 14);
      c.rect(sx(b.x0), sy(b.z0), sx(b.x1), sy(b.z1), b.ramp ? [70, 90, 130] : [g, g, g + 8]);
    }
    c.text(6, 6, title, [255, 255, 255], title.length * 8 > PANEL ? 1 : 2);
    return c;
  };

  const classes = nodeClasses(w, nav);
  const nodes = base(`${d.label.split(' (')[0]} NAV: GREEN MAIN, YELLOW PERCH, ORANGE TRAP, RED SEALED`);
  nav.forEach((n, i) => nodes.dot(sx(n.x), sy(n.z), 1, [...CLASS_COLOUR[classes[i]]] as Rgb));

  const rnd = mulberry32(7);
  const main = nav.map((_, i) => i).filter((i) => classes[i] === 'main');
  const rays: Array<{ x: number; z: number; a: number; t: number }> = [];
  for (let k = 0; k < Math.min(300, main.length); k++) {
    const n = nav[main[Math.floor(rnd() * main.length)]];
    for (let r = 0; r < 48; r++) {
      const a = (r / 48) * Math.PI * 2;
      const hit = raycastWorld(w, n.x, n.y + EYE_STAND, n.z, Math.cos(a), 0, Math.sin(a), SIGHT_REACH);
      rays.push({ x: n.x, z: n.z, a, t: Math.min(hit ? hit.t : SIGHT_REACH, w.half * 2) });
    }
  }
  rays.sort((p, q) => q.t - p.t);
  const sight = base(`LONGEST SIGHT LINES: MAX ${report.metrics.sightMax} M, ${report.metrics.sightOverCap} OVER ${w.sight} M`);
  for (const r of rays.slice(0, 160)) sight.line(sx(r.x), sy(r.z), sx(r.x + Math.cos(r.a) * r.t), sy(r.z + Math.sin(r.a) * r.t), [255, 90, 90], 0.35);

  const cover = base(`COVER: GREEN HAS COVER WITHIN 2.5 M, ${(report.metrics.coverShare * 100).toFixed(0)}% OF FLOOR`);
  nav.forEach((n, i) => {
    if (classes[i] === 'main') cover.dot(sx(n.x), sy(n.z), 1, hasCover(w, n) ? [70, 220, 130] : [200, 60, 60], 0.9);
  });

  const groups = d.teams?.() ?? [w.spawns];
  const field = groups.map((g) => distancesFrom(nav, g.map((p) => nearestNode(nav, p.x, p.y, p.z)).filter((i) => i >= 0)));
  const times = base(groups.length > 1 ? 'WALK TIME: BLUE FIRST SIDE SOONER, RED SECOND, BANDS 2 S' : 'WALK TIME FROM SPAWNS: BANDS 2 S');
  nav.forEach((n, i) => {
    if (!Number.isFinite(field[0][i])) return;
    const t = field.map((f) => f[i] / 8.2);
    const lead = groups.length > 1 ? Math.max(-1, Math.min(1, (t[1] - t[0]) / 6)) : 0;
    const band = Math.floor(Math.min(...t) / 2) % 2 ? 0.55 : 1;
    const c: Rgb = groups.length > 1 ? (lead > 0 ? [70, 120 + 100 * (1 - lead), 255] : [255, 120 + 100 * (1 + lead), 70]) : [80 + Math.min(170, t[0] * 12), 220 - Math.min(150, t[0] * 9), 90];
    times.dot(sx(n.x), sy(n.z), 1, c.map((v) => v * band) as Rgb);
  });
  for (const [gi, g] of groups.entries()) for (const p of g) times.dot(sx(p.x), sy(p.z), 2, gi ? [255, 255, 255] : [255, 255, 0]);
  for (const o of d.objectives?.() ?? []) {
    times.dot(sx(o.x), sy(o.z), 3, [255, 255, 255]);
    const ob = report.metrics.objectives.find((r) => r.name === o.name);
    if (ob && d.rules !== 'survival') times.text(sx(o.x) + 6, sy(o.z) - 4, `${o.name} ${ob.seconds.join('/')} S`, [255, 255, 255], 1);
  }

  const sheet = new Canvas(PANEL * 2 + 6, PANEL * 2 + 6, [0, 0, 0]);
  [nodes, sight, cover, times].forEach((c, i) => sheet.blit(c, (i % 2) * (PANEL + 6), Math.floor(i / 2) * (PANEL + 6)));
  mkdirSync(OUT, { recursive: true });
  const file = join(OUT, `map${d.id}-${d.label.split(' (')[0].toLowerCase().replace(/[^a-z]+/g, '-')}.png`);
  writeFileSync(file, sheet.png());
  console.log(file);
}
