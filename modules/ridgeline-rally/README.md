# Ridgeline Rally

Low poly kart racing for two to eight players, as a slim-m web app module.
Three original tracks, Cliffside Run, Harbour Circuit and Sundown Dunes, with laps, drifting, pickups and bots.

## Contents

- `manifest.json` and `play.json` describe the module and its launch card.
- `src/` is the small Rust wasm that draws the launch card (`cover`).
- `web/` is the game: TypeScript, three.js, built into one `dist/app.html` under 1 MiB.

## Controls

| Action | Keyboard | Controller |
| --- | --- | --- |
| Steer | A D or arrow keys | Left stick |
| Gas and brake | W S or up and down | Triggers |
| Drift | Space, Shift or Z, or hold a mouse button on the game | A or bumper |
| Use item | E, X or Ctrl | X |
| Respawn | R | Y |
| Standings | Tab | Select |
| Menu | Esc | Start |

On a phone the gas is automatic and you steer with a wheel strip: slide your thumb along it, the further from the middle the harder the turn.
Once anyone finishes, a clock shows how long the rest have, and who the race is waiting for.
The results show how far behind the winner each driver finished.

Hold drift in a turn and the meter under the kart fills: let go at the first tick for a blue boost, the second for an orange one, and hold longer for a longer orange boost.
Steer into the bend to charge faster, and push the stick the other way for a moment to swap sides in a chicane.

## Speed and mixed versions

The top speed is 46 metres a second, up from 34, and everything that depends on it (acceleration, flares and seekers, the camera) scales with it.
The host decides the speed for a race and sends it to everyone in the room, and a page with an older version never says which rules it knows.
If any player in the room is on such a page, the host holds the whole race, bots included, to the old 34.
A page that joins an older host drives at 34 as well.
Lap times set at the new speed are kept in their own list, apart from the older ones.

## Calm camera

With Camera shake off, or when the system asks for less motion, the camera does not shake, the view widens much less with speed and the drift swing is halved.

## Sound

The settings have separate sliders for effects, engine and music.
The engine slider sits under effects, so effects at zero is still silence.
Everything passes a compressor and a soft clip before the speakers.

## Items

Drive through a box to pick one item.
What you get depends on your place: the front gets defensive items, the back gets the ones that catch you up.

| Item | What it does | Warning for the target |
| --- | --- | --- |
| Boost | A short burst of speed | none |
| Shield | Takes the next hit that would reach you | none |
| Slick | An oil patch dropped behind you | it is on the road |
| Flare | A rocket flying straight ahead | "Flare in your lane" |
| Seeker | A wisp that follows the road to the kart one place ahead | "Seeker locked on", with a beep that speeds up |
| Mine | Thrown behind you, arms after a moment, goes off for everyone close | it is on the road, with a blinking light |
| Quake | A shockwave out from your kart after a short charge | "Quake charging" |
| Comet | A long, strong boost, only for the back half | none |

A shield takes one hit of any kind.
A kart that was just hit gets a short breather before the next one.

## How it works

The host's page runs the race: bots, item boxes, flares, seekers, mines, quakes, slicks, laps and results.
The host decides every hit from where each page last reported its kart, and the page that was hit takes the result.
Each player drives their own kart locally and reports it 20 times a second.
If the host leaves, the next player rebuilds the race from the last frames.

## Develop

```bash
cd web
npm ci
npm run typecheck
npm test
npm run build
node dev/server.mjs
```

The e2e runs in `web/test/e2e` drive headless Chrome against the dev server.

## Shared look

`web-shared/src/slim-ui.css.js` is the stylesheet every slim module app shares: tokens that match the slim app's design language, plus buttons, panels, lists, inputs, toggles, overlays and typography, all prefixed `ui-`.
Every web module imports the one copy, so a change to it shows in all of them at their next build.
The app injects it as a style element ahead of its own CSS, so the app CSS only holds layout and game-specific parts.

## Limits

- Each player's page reports its own kart, and the host's page runs everything else, so a modified page can cheat, including on the best lap board.
- If the host leaves mid-race, the lap each player was on is not timed, so a handoff never writes a short lap to the record board.
- Reloading the page gives you your seat back: the relay recognises you, so you rejoin your kart where the race has it.
- The controller mapping has not been tried on real hardware.
