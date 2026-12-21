# Making a weapon

A weapon is a row of numbers in `combat.ts`, a spec in `src/weapons/specs.ts`, and a list of parts in `src/weapons/looks.ts`.
There is no mesh code and no sound code to write for a new one.
All paths are under `web/`, and every command runs from there.

## The three places

- `src/combat.ts`, `WEAPONS`: the name and the stats (damage, interval, magazine, reload, spread, zoom).
  The position in the list is the wire id, so a new weapon is appended and nothing is ever moved or renumbered.
- `src/weapons/specs.ts`, `SPECS`: one `WeaponSpec` at the same index.
  It says how the weapon sounds, which hand-worked action follows each shot, how it reloads, how it is drawn and where it sits in the hand.
- `src/weapons/looks.ts`: a `GunLook`, the list of parts the held model is built from.

`test/weaponspec.test.ts` fails if any weapon lacks a spec, a look, a sound or a plan, and `test/aim.test.ts` fails if its sights are off the middle of the screen.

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
- `view`: `hip` (where it sits at the hip), `aimZ` (how far it comes back when aimed), `heavy` (kick scale) and `flash`.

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
```

The last one takes a screenshot of each weapon at the hip, half aimed and aimed.
