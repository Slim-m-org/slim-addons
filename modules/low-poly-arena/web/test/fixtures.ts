import { createHash } from 'node:crypto';
import { buildNav, type NavNode } from '../src/nav.ts';
import { instanceOf, worldOf } from '../src/maps.ts';
import { layoutOf } from '../src/survival/layout.ts';
import { REGISTRY, type MapDef } from '../src/mapkit/registry.ts';
import { validateMap, type Report } from '../src/mapkit/validate.ts';
import type { Box, World } from '../src/world.ts';

export const HASH_PARTS = ['rules', 'boxes', 'ramps', 'spawns', 'pickups', 'ziplines', 'gates', 'terrain', 'thickets', 'objectives', 'layout'] as const;
export type HashPart = (typeof HASH_PARTS)[number];

const n = (v: number): string => (Math.round(v * 10000) / 10000).toFixed(4);
const nums = (...v: number[]): string => v.map(n).join(',');
const sha = (lines: string[]): string => createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 12);

// Only what the simulation and the wire depend on: no colour and no host-only nav tuning, so a recolour never fails it.
const boxLine = (b: Box): string => `${nums(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1)}|${+!!b.ramp}${+!!b.hidden}${+!!b.open}${+!!b.pane}${+!!b.people}|${b.gate ?? '-'}:${b.slat ?? '-'}`;
const TERRAIN_STEP = 2;

function terrainLines(w: World): string[] {
  if (!w.terrain) return [];
  const out: string[] = [];
  for (let x = -w.half; x <= w.half; x += TERRAIN_STEP) for (let z = -w.half; z <= w.half; z += TERRAIN_STEP) out.push(n(w.terrain.height(x, z)));
  return out;
}

// A stable hash per part of a world, so a failure names what moved.
export function worldHashes(w: World, def?: MapDef): Record<HashPart, string> {
  const layout = def?.rules === 'survival' ? layoutOf(def.id) : null;
  return {
    rules: sha([JSON.stringify([w.id, w.name, w.loadout, w.scoreLimit, w.matchMs, w.duel, w.sight, w.spawnFar, w.half, !!w.terrain, !!w.forest])]),
    boxes: sha(w.boxes.map(boxLine)),
    ramps: sha(w.ramps.map((r) => `${nums(r.x0, r.z0, r.x1, r.z1, r.hiAt, r.yHi, r.yLo)}|${r.axis}`)),
    spawns: sha(w.spawns.map((s) => nums(s.x, s.y, s.z, s.yaw))),
    pickups: sha(w.pickups.map((p) => `${p.kind}|${nums(p.x, p.y, p.z)}`)),
    ziplines: sha(w.ziplines.map((z) => nums(z.x0, z.y0, z.z0, z.x1, z.y1, z.z1))),
    gates: sha([JSON.stringify(w.live ? [w.live.doors, w.live.boards] : null), ...w.boxes.filter((b) => b.gate !== undefined).map(boxLine)]),
    terrain: sha(terrainLines(w)),
    thickets: sha((w.forest?.thickets ?? []).map((t) => nums(t.x, t.y, t.z, t.r, t.h))),
    objectives: sha([JSON.stringify(def?.objectives?.() ?? []), JSON.stringify(def?.teams?.() ?? [])]),
    layout: sha(layout ? [JSON.stringify([layout.openings, layout.doors, layout.stations, layout.traps, layout.vents, layout.exitPad, layout.padSecs, layout.hallSpawns, layout.fieldHalf])] : []),
  };
}

// The map as the host and every page build it, gates shut.
export const freshWorld = (id: number): World => instanceOf(id);

// Every registered map with its rule set, so a test written once runs on a map added later.
export const allMaps = (): readonly MapDef[] => REGISTRY;

// The world a map is audited as: survival maps with every door open, as the foes walk them.
export const auditWorld = (d: MapDef): World => (d.audit ? (audits.get(d.id) ?? audits.set(d.id, d.audit()).get(d.id)!) : worldOf(d.id));
const audits = new Map<number, World>();
const navs = new Map<number, NavNode[]>();

// The walking graph of a map, built once per test file because it is the slow part of every check.
export function cachedNav(d: MapDef): NavNode[] {
  let n = navs.get(d.id);
  if (!n) navs.set(d.id, (n = buildNav(auditWorld(d))));
  return n;
}

const reports = new Map<number, Report>();

// What the validator says about a registered map, computed once per test file.
export function reportOf(d: MapDef): Report {
  let r = reports.get(d.id);
  if (!r) reports.set(d.id, (r = validateMap(auditWorld(d), { rules: d.rules, symmetry: d.symmetry, teams: d.teams?.(), objectives: d.objectives?.(), fairness: d.fairness, nav: cachedNav(d) })));
  return r;
}
