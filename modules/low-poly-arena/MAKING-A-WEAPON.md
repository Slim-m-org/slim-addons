# Making a weapon

A weapon is a row of numbers in `combat.ts`, a spec in `src/weapons/specs.ts`, and a list of parts in `src/weapons/looks.ts`.
There is no mesh code and no sound code to write for a new one.
All paths are under `web/`, and every command runs from there.

## The three places

- `src/combat.ts`, `WEAPONS`: the name and the stats (see "The stats" below).
  The position in the list is the wire id, so a new weapon is appended and nothing is ever moved or renumbered.
- `src/weapons/specs.ts`, `SPECS`: one `WeaponSpec` at the same index.
  It says how the weapon sounds, which hand-worked action follows each shot, how it reloads, how it is drawn and where it sits in the hand.
- `src/weapons/looks.ts`: a `GunLook`, the list of parts the held model is built from.

`test/weaponspec.test.ts` fails if any weapon lacks a spec, a look, a sound or a plan, and `test/aim.test.ts` fails if its sights are off the middle of the screen.

## The stats

Every gun states all of these; `test/weaponstats.test.ts` fails if one is missing.

- Damage: `damage` a bullet (or pellet), `headMul` and `limbMul` for a head or an arm or leg hit (the hit box tells them apart).
- Falloff: `drop: [full, far, floor]` for a bullet, full damage to `full` metres easing to the share `floor` at `far`; `fall` for a blast, which drops much harder.
- Fire: `interval` between shots, `auto`, `burst` and `burstGap`, `spool` for a gun that spins up.
- Ammo: `mag` and `reserve`.
- Reload: `reload` is the tactical reload, a round still chambered; `empty` is the seconds an empty magazine adds for working the action, `shell` the seconds a round for a gun loaded one at a time.
- Handling: `draw` and `aimSecs` in seconds, `pace` the share of running speed while it is held.
- Spread: `spreadDeg` the gun's own cone, `hipDeg` the extra from the hip, `moveDeg` the extra at a full run and again in the air. A crouched shooter on the ground holds `CROUCH_SPREAD` (0.7) of the aim error.
- Recoil: `kick` (degrees up a shot), `climb` (how much more each shot of a held trigger adds), `sway` (sideways), `pattern` (how many shots follow the learnable pattern) and `recover` (how fast the view settles, per second).

### Recoil

`src/weapons/recoil.ts` turns those into the kick of each shot.
The first `pattern` shots follow the same path every time: up by `kick` growing by `climb`, sideways along a curve drawn from the weapon's name, so each gun's pattern is its own and can be learned.
A release does not start it over, so quick taps climb it too; a reload, a weapon change or a pause (`patternPause`, from `interval` and `recover`) does.
After the pattern a shot kicks anywhere in a cone around where the pattern ended.
The kick moves the view itself, so the shot always leaves through the middle of the screen; the shooter sends the angles and a seed, and the host resolves the same pellets from them (`pelletDirs`), so the tracer and the hit cannot disagree.

### What a 0.13 page in the room means

The host checks fire rate, magazine size and the tactical reload time against the shooter, and the shooter's spread cone and pellet pattern must match what the host computes from the seed.
So `interval`, `burst`, `mag`, `reload`, `shell`, `spreadDeg` and `pellets` of an existing weapon must not change without a protocol bump.
Damage, falloff and body-part multipliers are decided by the host alone, and `empty`, `reserve`, `pace`, `draw`, `aimSecs`, `hipDeg`, `moveDeg` and the recoil numbers by the shooter alone, so those can be tuned freely.
The host never waits for `empty`: an empty reload is longer on the shooter's own page, which the host allows.

## Balance

`WEAPON-BALANCE.md` has the time-to-kill table and the reasons for the current numbers.
After changing a stat, regenerate the table with `node --experimental-transform-types --disable-warning=ExperimentalWarning test/balancedoc.ts` and run `test/balancebands.test.ts`, which holds the class bands.

## Naming

A name is the calibre or class and the type, in plain words: `7.62 Assault Rifle`, `12-Gauge Pump`, `Crossbow`.
No brand, no model number, and no name another game uses.

## The spec

- `cls`: what kind of gun it is, for the tests and for anyone reading.
- `voice`: the synthesised shot, played until the recording is decoded and for guns with no recording.
  `secs` is the length of the sheet, `crack`, `body`, `thump` and `tail` are the layers, each as gain, pitch and fade.
  A sniper has a long tail, a shotgun the deepest thump, a pistol a short bright crack; `test/weaponspec.test.ts` checks the ordering.
  `more: 'scatter'` adds pellets, `more: 'ring'` adds the ring of a heavy round.
- `mix`: loudness to its owner, the metres it carries, how much of the room it fills, and `late` for a gun heard after the bullet arrives.
- `action`: the pump, bolt or rack worked after each shot, and `cycle`, the seconds the moving part takes.
  The view model moves the part over `cycle` and the sound is placed at the middle of that stroke by `actionAt`, so they stay together.
  The action must be done before the next shot, and a test checks it against the sound's real length.
- `brass`: when the case is heard to fall.
- `reload`: `mag` for a magazine (with `rack` set to `'rack'` or `'bolt'` for the closing sound, and `loose` for rounds heard between out and in), or `shells` for rounds fed one at a time.
  The last round of a `shells` reload is heard `PUMP_LEN` (0.15 s) before the sim credits it, so a shot in that window gets one round fewer.
  The moments come from `src/weapons/phases.ts`, the same constants the view model animates by.
  Change one and both move; do not put a time in the spec.
- `draw`: the sound of bringing it up.
- `reload` for a `mag`: the bolt or rack is only worked on an empty reload when the gun has an `empty` time; a tactical reload uses the `TACTICAL` phases, with no pull.
- `view`: `hip` (where it sits at the hip), `aimZ` (how far it comes back when aimed), `heavy` (kick scale), `flash`, and `optic`.

## Optics

`optic` is what the eye looks through: `irons`, `dot`, `holo`, `scope` (a low magnified sight, about 2 to 3x) or `sniper` (4x and up), and `none` for a blade.
It must match the look's `sight` part (`dot`, `ring`, `iron`, `scope`); `test/reticle.test.ts` checks it.
A `dot` or `holo` draws a sharp vector mark in the emitter's colour over the gun as the sights come up.
A `scope` or `sniper` puts the gun away and fills the screen with a lens: tinted glass, a vignette to the rim, a faint coloured fringe and the reticle.
The reticles are made in `src/ui/reticle.ts` from shapes, never images, and are centred on the middle of the screen, where an aimed shot leaves.

## Camos

A camo is a pattern and a palette in `src/camo.ts`.
At low quality it is painted face by face into the vertex colours (`src/render/camo.ts`).
From Medium the held gun draws it per pixel (`src/render/camoshader.ts`): the pattern in the gun's own metres so it never stretches, a roughness per colour, and the paint softly worn along hard edges.
From High it also has a fine grain in the paint, the roughness and the normal, all from one noise value.
The normal leans by the noise's own slope in the gun's space; screen-space differences of the noise draw dotted seams on flat faces.
Only the gun in hand is painted, and only it carries the per-pixel data.
The wear needs the distance to the nearest crease, which `edgeDistances` works out per face corner; the diagonal across a flat face is not an edge.
Parts darker than the keep threshold (grips, sights, magazines) keep their own colour.

## The look

Parts are listed in `GunLook.parts`, front of the gun at negative z, the bore along z at x = 0, in metres before the view model scales them.
The parts are defined in `src/render/gunkit.ts`:

- `receiver`, `handguard`, `stock`: boxes with a colour; `handguard` also takes ribs, bands and glowing vents.
- `barrel`: a tube with an optional muzzle device (`hider`, `brake`, `suppressor`, `bore`).
  The gun's muzzle, where the flash and tracer start, is the front of the furthest barrel.
- `grip`, `rail`, `strip`, `bipod`: the small parts.
- `magazine`: `box`, `drum`, `cell` or `rounds`. It is the part that leaves the gun on a reload.
- `sight`: `dot` (a hood with a floating dot), `ring`, `iron` (a front post) or `scope` (a tube).
  The aim point is computed from this part, so the sights cannot be left off the middle of the screen.
- `action`: `bolt`, `slide`, `pump` or `string`, the part that moves on a shot and on a reload.
- `cylinder`, `cluster`, `limbs`, `blade`: the parts only one kind of weapon has.

A part that is not there is not drawn.
Colours go on `body` and `accent` so a camo can repaint them apart from the steel; a gun needs at least one part of each.
A new kind of part is a function in `gunkit.ts` and a case in the `Part` type, then every weapon can use it.

## Budgets

A held gun is at most 2000 triangles and 12 draw calls.
The five materials (`dull`, `metal`, `glow`, `body`, `accent`) are shared by every gun, so a gun costs at most five meshes plus one for each moving part.

## Sounds

The recorded clips of the shots are cut by `assets/sounds/make-sheets.py`, and many begin with silence.
`src/sound/onset.ts` finds where the sound starts and `Samples.pick` begins each gun clip there, so a shot is heard when it is fired.

## Checking it

```
npx tsc --noEmit
node --experimental-transform-types --disable-warning=ExperimentalWarning --test test/weaponspec.test.ts test/aim.test.ts
ADS_OUT=/tmp/ads WEAPONS=0,1,2 node test/e2e/ads.mjs
GPU=1 node test/e2e/weaponsheet.mjs
```

`ads.mjs` takes a screenshot of each weapon at the hip, half aimed and aimed.
`weaponsheet.mjs` makes the contact sheets in `test/e2e/shots/weaponsheet/`: every weapon held (`held.png`), the four optic classes half and fully aimed with a check that each reticle sits on the screen centre (`optics.png`), and every camo on every gun at Low, Medium and High (`camo-q<level>-w<id>.png`).
`PARTS=checks` is the quick run to do after touching a shader, a sight or the HUD: it fails on a shader that does not compile, a quality level that does not reach the camo, a reflex mark that is missing or stays with a grenade in hand, and a zoom label under the ammo count.
`PARTS=held,optics,camo` picks sheets, `CAMO_GUNS=0,4` limits the camo sheets and `CAMO_Q=2` their quality; a whole camo sheet takes several minutes.
