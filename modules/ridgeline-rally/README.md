# Ridgeline Rally

Low poly kart racing for two to eight players, as a slim-m web app module.
Two original tracks, Cliffside Run and Harbour Circuit, with laps, drifting, pickups and bots.

## Contents

- `manifest.json` and `play.json` describe the module and its launch card.
- `src/` is the small Rust wasm that draws the launch card (`cover`).
- `web/` is the game: TypeScript, three.js, built into one `dist/app.html` under 1 MiB.

## Controls

| Action | Keyboard | Controller |
| --- | --- | --- |
| Steer | A D or arrow keys | Left stick |
| Gas and brake | W S or up and down | Triggers |
| Drift | Space or Shift | A or bumper |
| Use item | E, X or Ctrl | X |
| Respawn | R | Y |
| Standings | Tab | Select |
| Menu | Esc | Start |

Hold drift in a turn, then let go for a blue or orange mini boost.

## How it works

The host's page runs the race: bots, item boxes, slicks, laps and results.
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

`web/src/slim-ui.css.js` is the stylesheet every slim module app shares: tokens that match the slim app's design language, plus buttons, panels, lists, inputs, toggles, overlays and typography, all prefixed `ui-`.
It is a byte-for-byte copy of `modules/_template/web/src/slim-ui.css.js`, because each module builds on its own; change the template copy first, then re-copy it into the other web modules.
The app injects it as a style element ahead of its own CSS, so the app CSS only holds layout and game-specific parts.

## Limits

- Each player's page reports its own kart, and the host's page runs everything else, so a modified page can cheat, including on the best lap board.
- If the host leaves mid-race, the lap each player was on is not timed, so a handoff never writes a short lap to the record board.
- Reloading the page drops you from the race: the relay ticket is one-use, so you rejoin as a new player and watch until the next race.
- The controller mapping has not been tried on real hardware.
