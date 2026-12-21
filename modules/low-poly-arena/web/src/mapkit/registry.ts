import type { Object3D } from 'three';
import { buildForest } from '../forest.ts';
import { ARENA_MATERIAL, FOREST_MATERIAL, YARD_MATERIAL, type Material } from '../mapsurface.ts';
import { arenaBuildings, buildArenaMeshes } from '../render/arenamesh.ts';
import { buildForestMeshes } from '../render/forestbuild.ts';
import { buildGateMeshes } from '../render/gatemesh.ts';
import { meshesOf, newParts, type MapMeshes } from '../render/kit/parts.ts';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import type { Look } from '../render/looks.ts';
import { apart, rampTrim, tiles, wedge } from '../render/mapmesh.ts';
import { buildStationMeshes } from '../render/stationmesh.ts';
import { buildSurroundings } from '../render/surroundings.ts';
import { buildYardMesh } from '../render/yardmesh.ts';
import { buildDesert, buildDust } from '../render/yardscape.ts';
import { buildYard } from '../yard.ts';
import { buildStation } from '../survival/map.ts';
import { FROSTLINE_MAP, insideOf, layoutOf, SQUARE_MAP } from '../survival/layout.ts';
import { buildWorld, type Spawn, type World } from '../world.ts';
import { ATTACK_SPAWNS, buildGate, DEFEND_SPAWNS, SITES } from '../bomb/map.ts';
import { buildJunction, JUNCTION_LAYOUT } from '../bomb/junction.ts';
import { buildJunctionMeshes, JUNCTION_MATERIAL } from '../render/junctionmesh.ts';
import type { Objective, RuleSet, Symmetry } from './spec.ts';

// Where the flight before the first spawn circles: a ring of `radius` at `height` over the ground (or over the floor where there is no terrain).
export interface Overview { radius: number; height: number; pitch: number; overTerrain: boolean }

// How a map is drawn and heard, so the scene, the footstep and the camera never ask which map it is.
export interface Render {
  meshes(world: World): MapMeshes;
  // The country past the edge: hills, dunes, dust.
  surround(world: World, look: Look): Object3D[];
  overview: Overview;
}

// How a map made only of mapkit parts is drawn: tiled floor, every box dressed by its tag, and its ramps; no scene code names it.
export const partsRender: Render = {
  meshes: (world) => {
    const p = newParts();
    tiles(p, world.half, mulberry32(world.id));
    arenaBuildings(p, world, false);
    for (const r of world.ramps) {
      wedge(p.dull, r, 0x7f858a);
      rampTrim(p, r, 0x4a525b);
    }
    return apart(meshesOf(p));
  },
  surround: (world, look) => [buildSurroundings(world, look)],
  overview: { radius: 25, height: 13, pitch: -0.45, overTerrain: false },
};

const OPEN_VIEW: Overview = { radius: 25, height: 13, pitch: -0.45, overTerrain: false };
const country = (world: World, look: Look): Object3D[] => [buildSurroundings(world, look)];

// A map is registered once: its position in REGISTRY is its wire id, so a new map is appended and none is ever moved.
export interface MapDef {
  id: number;
  label: string;
  build(): World;
  // The map as foes walk it with every door open and every board gone, which is the whole field; survival maps are checked as this.
  audit?(): World;
  // The map keeps state (doors and boards) in its own copy, so each page and the host build one.
  fresh: boolean;
  // Seats two at a time.
  duel: boolean;
  render: Render;
  material: Material;
  rules: RuleSet;
  symmetry: Symmetry;
  // How much longer the first side takes to an objective than the second: a band a map must sit inside.
  fairness?: { min: number; max: number };
  // Who starts where, for the modes that have sides.
  teams?(): readonly (readonly Spawn[])[];
  objectives?(): Objective[];
  // Ceilings that only come down: a map past them has grown without anyone deciding it should.
  budgets: { boxes: number; navNodes: number };
}

const survivalSites = (id: number): Objective[] => {
  const { openings, exitPad } = layoutOf(id);
  const inside = openings.map((o) => ({ o, at: insideOf(o, 1.35) }));
  return [...inside.map(({ o, at }) => ({ name: `opening ${o.id}`, x: at[0], y: 0, z: at[1], kind: 'opening' as const })), { name: 'exit pad', x: exitPad.x, y: 0, z: exitPad.z, kind: 'pad' as const }];
};

const station = (id: number): Pick<MapDef, 'build' | 'audit' | 'fresh' | 'rules' | 'symmetry' | 'objectives' | 'material'> => ({
  build: () => buildStation({ id }),
  audit: () => buildStation({ id, open: true }).foeView!,
  fresh: true,
  rules: 'survival',
  symmetry: 'none',
  objectives: () => survivalSites(id),
  material: ARENA_MATERIAL,
});
const stationRender: Render = { meshes: (w) => apart(buildStationMeshes(w)), surround: country, overview: OPEN_VIEW };

export const REGISTRY: readonly MapDef[] = [
  {
    id: 0, label: 'Arena', build: buildWorld, fresh: false, duel: false, rules: 'ffa', symmetry: 'rot2', budgets: { boxes: 1100, navNodes: 1200 },
    material: ARENA_MATERIAL, render: { meshes: (w) => apart(buildArenaMeshes(w)), surround: country, overview: OPEN_VIEW },
  },
  {
    id: 1, label: 'Pine Ridge (1v1 sniper)', build: buildForest, fresh: false, duel: true, rules: 'duel', symmetry: 'none', budgets: { boxes: 1250, navNodes: 2500 },
    material: FOREST_MATERIAL, render: { meshes: (w) => apart(buildForestMeshes(w)), surround: country, overview: { radius: 62, height: 21, pitch: -0.28, overTerrain: true } },
  },
  {
    id: 2, label: 'Brine Works', build: buildYard, fresh: false, duel: false, rules: 'ffa', symmetry: 'none', budgets: { boxes: 1200, navNodes: 1200 },
    material: YARD_MATERIAL, render: { meshes: buildYardMesh, surround: () => [buildDesert(), buildDust()], overview: { radius: 16, height: 15, pitch: -0.45, overTerrain: false } },
  },
  { id: 3, label: 'Frostline Station (co-op waves)', duel: false, budgets: { boxes: 1250, navNodes: 3000 }, render: stationRender, ...station(FROSTLINE_MAP) },
  { id: 4, label: 'Tramway Square (co-op waves)', duel: false, budgets: { boxes: 600, navNodes: 3100 }, render: stationRender, ...station(SQUARE_MAP) },
  {
    id: 5, label: 'Quarry Gate (5v5)', build: buildGate, fresh: false, duel: false, rules: 'bomb', symmetry: 'none', fairness: { min: 1, max: 3 }, teams: () => [ATTACK_SPAWNS, DEFEND_SPAWNS],
    objectives: () => SITES.map((s) => ({ name: `site ${s.name}`, x: s.at.x, y: 0, z: s.at.z, kind: 'site' as const })), budgets: { boxes: 50, navNodes: 1000 },
    material: ARENA_MATERIAL, render: { meshes: (w) => apart(buildGateMeshes(w)), surround: country, overview: { radius: 30, height: 24, pitch: -0.62, overTerrain: false } },
  },
  {
    id: 6, label: 'Kestrel Junction (5v5)', build: buildJunction, fresh: false, duel: false, rules: 'bomb', symmetry: 'none', fairness: { min: 1, max: 3 }, teams: () => [JUNCTION_LAYOUT.attack, JUNCTION_LAYOUT.defend],
    objectives: () => JUNCTION_LAYOUT.sites.map((s) => ({ name: `site ${s.name}`, x: s.at.x, y: 0, z: s.at.z, kind: 'site' as const })), budgets: { boxes: 900, navNodes: 2600 },
    material: JUNCTION_MATERIAL, render: { meshes: (w) => apart(buildJunctionMeshes(w)), surround: country, overview: { radius: 52, height: 34, pitch: -0.6, overTerrain: false } },
  },
];

export const defOf = (id: number): MapDef => REGISTRY[id >= 0 && id < REGISTRY.length ? id : 0];

// The map as drawn, for the scene and for the tests that audit the picture against the boxes.
export const mapMeshesOf = (world: World): MapMeshes => defOf(world.id).render.meshes(world);
