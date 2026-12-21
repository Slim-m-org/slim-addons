# Making a map

A map is registered once, described as data plus parts, and checked by a validator before anyone plays it.
All paths are under `web/`, and every command runs from there.
The worked example at the end, `test/fixturemap.ts`, is a whole bomb map made this way, and it is the file to copy.

## The registry

`src/mapkit/registry.ts` holds `REGISTRY`, a list of `MapDef`.
The position in the list is the map's wire id, so a new map is appended and no map is ever moved or renumbered.
`test/mapkit.test.ts` pins the order, the labels and the duel ids.
`src/maps.ts` derives `MAP_LABELS`, `MAP_COUNT`, `DUEL_MAP_IDS`, `worldOf`, `instanceOf` and `navOf` from it, so nothing that imports them changes.

A `MapDef` has these fields:

- `id` and `label`: the wire id and the name on the start screen.
- `build()`: returns the `World`. A map made of parts returns `compile(spec)`.
- `audit()`: optional, the map as foes walk it with every door open, which the validator checks instead.
- `fresh`: `true` when the map keeps state (doors, boards), so each page and the host build their own copy.
- `duel`: seats two at a time.
- `rules`: the validator's rule set, one of `ffa`, `duel`, `team`, `bomb` or `survival`.
- `symmetry`: the declared symmetry, one of `rot4`, `rot2`, `mirrorX` or `none`.
- `fairness`: for modes with sides, the band the slower side's walking time to an objective must sit in, as a ratio of the faster side's.
- `teams()` and `objectives()`: each side's spawns, and the sites, pads or openings the fairness check walks to.
- `budgets`: ceilings on box count and nav nodes.
- `material`: the footstep and shot surface table (`ARENA_MATERIAL`, `FOREST_MATERIAL`, `YARD_MATERIAL` in `src/mapsurface.ts`).
- `render`: the render hooks, below.

The render hooks are `render.meshes(world)`, which returns the three merged geometries (`dull`, `metal`, `glow`), `render.surround(world, look)`, which returns the country past the edge, and `render.overview`, the camera that circles the map before the first spawn.
`scene3d.ts` reads only `defOf(world.id).render`, so a new map never edits it.
A map made only of parts can use `partsRender`: it tiles the floor, dresses every box by its tag and draws its ramps.
`mapMeshesOf(world)` is what the tests call to get the same meshes the scene draws.

## Spec and parts

`MapSpec` in `src/mapkit/spec.ts` is the rules, the half-size, a list of parts, the spawns, pickups and ziplines.
`compile(spec)` concatenates the parts, builds the box index and returns an ordinary `World`.
The defaults are `sight` 70, `spawnFar` 30 and `navSpacing` 2, and `navHalf` is `half - 2`.

`src/mapkit/parts.ts` returns `{ boxes, ramps }` with a `tag` on every box.
A tag is local only: it is not on the wire and not in the world hash.
The renderer and the footstep read the tag first and fall back to the colour.
`src/boxkind.ts` lists the tags that mean a way of drawing a box: `perimeter`, `block`, `parapet`, `crate`, `container`, `roof`, `pillar`, `barrier`, `rail`, `deck`, `ramp` and `cap`.
The tags `wall`, `sill` and `lintel` are drawn as `block`, and any other tag is ignored and the colour decides.

- `perimeter(half, h)`: four walls with panes over their tops, so nobody stands on them.
- `solidFromOpen(openRects, half, h, color)`: a floor plan of open rectangles becomes solid blocks everywhere else.
- `wallRun({ fixed, from, to, alongX, h, gaps })`: a wall cut by doors and windows, with lintels and sills.
  A gap is `{ at, kind: 'door' | 'window' | 'gap', w, sill, head }`.
- `room`, `corridor`, `stairs`, `deck` and `merge`.
  A `deck` rail leaves `gapsAt` where a ramp meets it.
- `crate`, `stack`, `container`, `barrier` and `pillar`: cover at its standard heights.
- `mirrorX(part)` and `both(part)`: write one half of a map that declares `mirrorX` and get the other half free.

Three things the fixture map learned the hard way:

- The nav grid has a node every 2 m on even coordinates.
  A door must be centred on one and be at least 1.5 m wide, or no node fits through and the room behind it is a sealed island.
- A flight needs room to run: 6 m of run for 2.2 m of rise walks, and 4 m for the same rise is reported as `ramp-blocked`.
- A deck's underside must clear a standing body (`STAND_H`, 1.8 m), or the space under it is crouch-only and the validator warns `low-ceiling`.

## Physics limits

`src/mapkit/limits.ts` is derived from `src/consts.ts` and never typed in:

- `STEP_H` (0.55 m): a body walks up this without jumping.
- `JUMP_APEX` (from `JUMP_V` and `GRAVITY`, about 1.14 m): the top of a standing jump.
- `CLIMB_MAX` (`JUMP_APEX` plus `MANTLE_REACH`, about 2.44 m): the highest ledge a jump gets onto.
- `STAND_H` (1.8 m) and `CROUCH_H` (1.2 m): headroom.
- `PLAYER_R` (0.36 m) and `GAP_MIN`: how wide a gap must be.
- `HALF_COVER` (1.0 m) and `FULL_COVER`: the heights of crouch and stand cover.
- `WALL_SAFE` (`CLIMB_MAX` plus `STAND_H`): a wall edge shorter than this above a floor is a way out of the map, so cap it with panes.
- `WINDOW_H` (0.8 m, in `parts.ts`): under a crouched body, so no jump or crouch gets through a window.

`test/mapkit.test.ts` checks these numbers by running a body at ledges.

## The validator

`validateMap(world, opts)` in `src/mapkit/validate.ts` returns `{ metrics, findings }`.
It is deterministic: the only randomness is a seeded generator for the sight samples.
`opts` carries `rules`, `symmetry`, `teams`, `objectives`, `fairness`, `minCover` and `minSpawnPath`.

For every rule set it checks:

- Spawns: not inside a wall, on a floor, inside the map, beside a walking node, on the main floor, and at least a body width apart.
- The nav graph: one main floor, with every other piece named a perch (a jump reaches it), a trap (you can walk on but not off), or sealed.
- Ramps: they can be walked up and back down.
- Edges: a wall top a jump reaches with no pane over it is an error, and so is standable floor outside the map.
- Pickups: each rests on a floor, is not in a wall, is 2 m from the next, and can be walked to.
- Sight lines: the longest and the 90th percentile from sampled spots, and how many pass `sight`.
- Cover: the share of floor with a waist-high or taller box within 2.5 m.
- Symmetry: the solid height of the field against its image under the declared symmetry.

For `team` and `bomb` it also checks that opposing spawns do not see each other, are far enough apart on foot, and that each objective's walking time from each side sits inside the fairness band.
For `survival` it checks that every opening's inside spot and the exit pad can be walked to from the spawn hall, as the foes walk it.

Each finding has a check id such as `spawn-sight` or `ledge-too-high`, and a severity.
`test/mapvalidate.test.ts` bends a good map one way at a time and asserts each id fires.

## Ceilings and known errors

`test/mapceilings.ts` pins every metric each shipped map measures, exactly.
A `max` metric may only come down and a `min` metric may only go up, and any change edits that table in the same PR.
When a fix improves a number, lower its ceiling in the same change.
`KNOWN_ERRORS` in `test/mapvalidate.test.ts` lists the error findings a shipped map is known to have, and the test fails when one appears or goes away.
A new map starts with none, and the fixture map has no finding at all.

## The world hash

`test/worldhash.test.ts` pins a hash per part of every map: rules, boxes, ramps, spawns, pickups, ziplines, gates, terrain, thickets, objectives and layout.
It leaves out colour and tags, so a recolour never fails it.
The collision of a shipped map must never change.
Rooms mix versions: a host on one version and a page on another each run `stepBody` on the same boxes, and a box that moved makes one of them rubber-band or fall through a floor.
If a change to collision is really wanted, make it a new map id, or keep the id and give the map a revision of its own the way Pine Ridge did (below).

## A new map id needs a protocol bump

An old page does not know a new id: `defOf` gives it the first map, so a room that picks the new map splits.
The protocol constants are in `src/wire.ts` (`PROTO`, `PROTO_SQUARE`, `PROTO_BOMB` and `sameVersion`), and a page that does not match is told the room is another version.
`src/host.ts` has the fallback for an old page in the room: `oldPageHere()`, `playable()` and `newRound()` send the Tramway Square run to Frostline Station until nobody old is left.
A new map copies that: raise the version it announces, keep a map the old pages can play, and let `newRound()` fall back to it while an old page is in the room.
Since Kestrel Junction a page also says how many maps it knows, as `mk` in its state message; a page that leaves it out knows `MAPS_BEFORE_MK`.
`allKnow(id)` in `src/host.ts` asks whether every page in the room has a map, `playable()` sends map 6 to Quarry Gate when one has not, and the roster announces `PROTO_JUNCTION` on map 6 and sets `oj` so new pages can say why the 5v5 mode stayed on Quarry Gate.
The next new map raises the version again and adds its own fallback beside these.
Adding an id is not part of authoring a map, and the fixture map has none.

### A shipped map whose ground changes

Pine Ridge kept its id when its creek became a river, because the terrain under it changed and the valley was not a new map.
A page now sends `pr` (`PINE_REV`) in its state message, and a page that leaves it out walks the old valley.
A room on Pine Ridge announces `PROTO_PINE`, which an old page reads as another version, and `sameVersion()` refuses a Pine Ridge roster that does not say it, so a new page never follows an old host's valley either.
`oldPineHere()` in `src/host.ts` refuses a vote for Pine Ridge while an old page is in the room, `newRound()` moves a duel already there to Arena when it starts over, and the roster sets `op` so new pages can say why.
Only that map's pins in `test/worldhash.test.ts` and `test/mapceilings.ts` change with it; every other map's stay exactly as they were.

## The render side

Draw with the shared kit in `src/render/kit`:

- `parts.ts`: `newParts()` gives the three builders (`dull`, `metal`, `glow`) and `meshesOf(parts)` merges them.
- `crate.ts`, `container.ts`, `wall.ts` and `lamp.ts`: the pieces a map is dressed with (`crate`, `containerShell`, `concreteWall`, `faceBox`, `armLamp`, `wallLamp`).
- `src/render/arenamesh.ts` `arenaBuildings(parts, world)` dresses every box by `kindOf`, and `src/render/mapmesh.ts` has `tiles`, `wedge`, `rampTrim` and `apart`.
  Call `apart` last, so trim never shares a face with a wall.

The look of a map is an entry in `LOOKS` in `src/render/looks.ts`, indexed by map id, so a registered map adds one.
A `Look` has the sun, sky, haze, hills and exposure.
Its optional `finish` is a `Finish`, which `finishOf` fills in from `FINISH`:

- `ao`: contact darkening where walls meet the floor.
- `grime`: dirt on the lowest metre of upright faces.
- `wear`: how much brighter a bevelled edge is than its face.
- `tint`: seeded colour variation across the map.
- `detail`: triplanar detail in the shader, from Medium up.
- `grain`: fine grain on flat faces.
- `night`: a moon-and-lamp map, judged by its own exposure band.

`paintGeometry(geometry, world, finish, seed)` in `src/render/paint.ts` bakes the finish into vertex colours, and `contactDecal(world, finish)` makes the darkening band that sits on the floor as its own mesh.

Budgets, in `test/budgets.test.ts`:

- Triangles per merged mesh (`dull`, `metal`, `glow`) after painting, one row of `CEILING` per map, with 3% headroom.
- Painting may add at most 15% triangles and take at most 1.5 s.
- The contact decal is at most 10% of the map's triangles.
- A map is three materials plus the decal.
- There is no per-map point light: lamps are emissive meshes in `glow`, so its triangle ceiling is the light budget.

`test/looklint.test.ts` judges the exposure of a look, and `test/mapaudit.test.ts` compares what is drawn with what is solid.

## Kestrel Junction, the second 5v5 map

Map 6 is a rail town (`src/bomb/junction.ts`, drawn by `src/render/junctionmesh.ts` and the `junction*.ts` files beside it).
The attackers start in the town to the south and the defenders in the goods depot to the north.
A railway runs east to west across the middle on an embankment three metres high, with a stone bridge over A long and a tiled subway under it towards B.
Site A is the engine yard in the north-west, overlooked by the upper floor and balcony of the signal box.
Site B is inside the goods shed in the north-east, with a loading dock, an office and a gallery over the floor.
The middle is the station: a ticket hall at street level and a waiting room at platform level, joined by a stair, with doors out onto the platform.
A long, the sniper lane, runs about 80 m from the town to the yard under the bridge.
The defenders rotate along the back road behind both sites or over the square and the embankment.

The site layout every bomb module reads (sites, spawns, holds, rotations, staging spots, flanks and call-outs) is a `BombLayout` from `src/bomb/layout.ts`, one per map in `src/bomb/layouts.ts`.
Its `calls` are spots on the way to each site where attackers seen make the defence rotate before they reach the site, and `threatReach` widens how near a site counts as an attack on it.

Timings at a sprint (8.2 m/s) along the walkable graph, from each spawn's centre, which `test/bomb-junction.test.ts` keeps within these bands:

| From | To | Seconds |
| --- | --- | --- |
| Attack spawn | Site A | 19.5 |
| Attack spawn | Site B | 21.3 |
| Defence spawn | Site A | 7.5 |
| Defence spawn | Site B | 8.2 |
| Site A | Site B | 15.5 |

The defenders get to each site about 12 s before the attackers; with spawns this far apart they set up their holds and still have time to rotate.

Bot-only play, ten bots, 16 seeds of 15 minutes each (241 rounds): 125 charges went down on A and 116 on B, the attackers won 64% of rounds, and no bot was stuck.
Quarry Gate measured the same way gives 68%, so the lean to the attack comes from how the bots retake a site one at a time, not from this map.
Without the call-outs the attackers won 83% on Kestrel Junction, because the defence only rotated once the attack was already on the site.

## Terrain and Pine Ridge's river

A terrain map gives `World.terrain` a `Terrain` (`src/terrain.ts`): a height grid with a 2 m cell whose two triangles per cell are exactly the ones drawn, so feet, bullets and the picture meet the same ground.
Every slope is walkable, so the ground itself never makes a stuck spot; only boxes on it can.

Pine Ridge's ground is `shaped()` in `src/forest.ts`: rolling hills, the ridge, the edge hills, pads levelled under each structure, then the river.
The river is defined in `src/creek.ts`, and everything reads it from there: the line it follows (`creekZ`), its bed (`riverBed`), its water level (`riverSurface`), its width (`riverHalf`) and the ground it cuts (`riverGround`).
The water only ever falls toward +x, and the bed is laid under it as `riverSurface(x) - riverDepth(x)` with `riverDepth` the same at x and -x.
So what a player meets is mirrored: the depth, the banks above the waterline and the shore are the same on both sides of the duel, and a crouched player in a pool has the same cover on either side; only the absolute height of the bed differs, by under half a metre end to end.
Near the river (`riverGround`) every grid point a shoreline cell reads comes from the cut, never from the old hollows under it, which is what keeps the shore symmetric.
The banks follow the water up to 1.4 m above it and blend to mirrored heights by 1.8 m; `SHORE_TOP` adds a ground cell's rise to that, and thickets and the symmetry test both start there.
By the island the dish under the arms is shallower, so the waterline crosses the bank's steady slope instead of the kink where the floor meets it.
The pools are about 0.75 m deep and the bars and island arms about 0.25 to 0.3 m.
It steps down over two rock bars a side and runs fast through the gorges beside the stand and the bastion.
In the middle an island carries the centre pickup and splits the river into two shallow arms, the easy way across; the downstream bars are shallow fords too.
The island's sides fall over about 5 m, more than two ground cells, so its waterline crosses a gentle slope instead of stepping along the grid.
No water a player can stand in is deeper than `EYE_CROUCH - 0.2`, so there is no swimming and nothing is blocked: a player can wade across anywhere.
Past the walls the valley climbs toward where the river comes from and bends away where it goes, so neither end is ever seen to stop.
Upstream the banks lie back as the valley climbs, and at both ends the ground paint keeps the slopes green, since a player looks straight at them from inside the walls.
Downstream the banks and the ridge beside them stay steep on purpose: a player looking out east faces the low sun, and they hide it.

`src/creekwater.ts` lays the water on that ground as rows across the river: each row's level is `riverSurface`, and it reaches as far to each side as water stands over the ground without a dry gap from the channel.
The ground paint, the footsteps (`FOREST_MATERIAL` in `src/mapsurface.ts`), the splashes and the creek sound all read the same field.
Trees, rocks, logs, bushes and thickets drawn in the water are carried up the nearer bank in `buildForest()`; their claims stay where they were drawn, so nothing else in the forest moves.
`test/river.test.ts` checks the water is one connected surface that never climbs, the symmetry, the depth, the fords and the dry props, and `test/escape.pineridge.test.ts` searches the whole river band to the end (`exploreWithin` in `test/escape.ts`) for stuck spots, bodies under the ground and bodies out of bounds.

## The test loop

From fastest to slowest:

1. `npx tsc --noEmit`.
2. `node --experimental-transform-types --disable-warning=ExperimentalWarning --test test/mapkit.test.ts test/mapvalidate.test.ts test/worldhash.test.ts test/fixturemap.test.ts` for the toolkit, the validator, the hash and the fixture.
3. `test/budgets.test.ts`, `test/looklint.test.ts` and `test/mapaudit.test.ts` for what the map draws.
4. `SHOTS=/some/folder node --experimental-transform-types --disable-warning=ExperimentalWarning test/mappics.ts` writes one top-down PNG per registered map into `$SHOTS/laneA`: nav classes, longest sight lines, cover, and walking time from each side's spawns.
5. `npm run build`, then `MAP=5 node test/e2e/maps.mjs`: it flies to each named viewpoint of `VIEWS` in `test/e2e/mapviews.mjs` for that map id and saves a picture under `SHOTS`.
   Add views for a new map there.
6. `GPU=1 node test/e2e/lookgolden.mjs` draws every map from three views at Low and High and compares pixel statistics, draw calls and triangles with `test/e2e/golden/gpu/`.
   `UPDATE=1` records new goldens, and `MAPS=0,5` and `QUALITIES=0,2` narrow the run.
   Without `GPU=1` it uses the software renderer and its own golden set.
7. The whole suite with `npm test`.

Run one browser script at a time, because two at once give false shader errors.
The helpers in `test/e2e/lib.mjs` are `rig`, `waitFor`, `frames`, `ready`, `pixelStats` and `expectStats`; wait on a condition with them, not with a sleep.

## Worked example

`test/fixturemap.ts` is a bomb map made only of mapkit parts, with no wire id.
It is a 48 m field with a perimeter, a block house in the middle, a corridor, a divider wall with doors and windows, two decks with stairs, containers, crates, barriers and pillars.
The west half is written once and `both()` adds the east half.

```ts
const spec: MapSpec = {
  rules: { id: 90, name: 'Fixture yard', duel: false },
  half: 24,
  parts: [perimeter(24, 6), both(westHalf()), middle()],
  spawns: [...FIXTURE_ATTACK, ...FIXTURE_DEFEND],
  pickups: [{ kind: 0, x: 0, y: 0, z: 12 }, { kind: 1, x: 0, y: 0, z: -12 }],
};
const world = compile(spec);
const report = validateMap(world, { rules: 'bomb', symmetry: 'mirrorX', teams: [attack, defend], objectives: sites, fairness: { min: 1, max: 3 } });
// report.findings is empty, and report.metrics has the numbers.
```

`FIXTURE_DEF` is a `MapDef` that is never added to `REGISTRY`, and `test/fixturemap.test.ts` runs it through every check above:

- No finding at all under `bomb` rules with `mirrorX` symmetry.
- Both sites are reached first by the defenders, with a ratio of 1.69, inside the 1 to 3 band.
- Its meshes come from `FIXTURE_DEF.render.meshes(world)`, the same hook the scene uses, and stay inside a triangle budget after painting.

To ship a map like it, append a `MapDef` to `REGISTRY`, add its row to `test/mapceilings.ts`, a `LOOKS` entry and a `CEILING` row, run `UPDATE=1` for the goldens, and do the protocol bump above.
