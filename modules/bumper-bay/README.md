# Bumper Bay

A top-down bumper boat brawl for 2 to 8 people, shipped as one module with a web app.
Launch it from the apps menu in a channel, press Play, and everyone who presses Play lands in the same lobby.
The host's page can run bots, so there is always someone to bump.

## How a match goes

- Everyone steers a round boat on a pond that shrinks as the round goes on.
- Push the others over the edge. The last boat afloat wins the round.
- The first to 5 round wins takes the match. The lobby can change that to 3 or 7.
- The results screen has Play again, and returns to the lobby on its own after 60 seconds.
- A short countdown starts every round, then the pond holds for a few seconds and starts to close in.
  A dashed ring shows where the edge will be in about five seconds.

## What is in the box

- Dash with a cooldown. A dash weighs more in a collision, so it shoves harder.
- Three pickups:
  - Heavy hull: much heavier for 7 seconds.
  - Magnet: pulls boats near you closer for 6 seconds.
  - Bounce pad: held until you drop it; whoever rolls over it is flung outward.
- Bots in three modes: off, only when you are alone, or filling empty seats up to a chosen table size.
  Anyone in the lobby can change the bot mode, the table size and the rounds to win.
- Late joiners watch the round in progress and play from the next one.
- If the host leaves or its page is hidden, another page takes the match over from the last state it saw.
- A dropped connection takes the same seat back, as the relay allows.
- Keyboard and touch; a controller is read too but is untested on real hardware.
- Sound is made in the page (WebAudio): bumps, dashes, splashes, pickups, a countdown and a small looping tune, with separate effects and music volume.
- Settings (effects volume, music volume, screen shake) and lifetime totals are kept on the server, up to 2 KB per player (`load` and `save` in decision 0149).

## Controls

| Input | Action |
| --- | --- |
| W A S D or arrows | Steer |
| Space | Dash |
| E, F or Shift | Drop the bounce pad you are holding |
| Controller | Left stick steers, A or a trigger dashes, X uses an item |
| Touch | Drag on the left half to steer, Dash and Item buttons on the right |
| Esc | Close a panel |

## Layout

```
manifest.json     what slim installs: id, version, permissions, the pinned artifacts
play.json         the scripted check of the launch card, played through the wasm
src/              the wasm: one command, cover, that draws the launch card
web/src/          the page, in TypeScript
web/test/         unit tests, and test/e2e for headless multi client runs
web/build/        bundles src into the one app.html the module ships
web/dev/          the stand-in relay used for trying the page without a Space
```

The rules of the game live in plain modules with no DOM in them, so they are tested directly:

- `sim.ts` is the pond: steering, dash, collisions, pickups, pads, the shrinking edge.
- `bots.ts` is the bot driver.
- `host.ts` is the match: roster, rounds, scoring, bots, and taking a match over.
- `wire.ts` is the encode and decode of every frame, and `view.ts` plays the host's snapshots back smoothly.
- `session.ts` joins those to the relay: host or guest, and the swap between them.

## Netcode

The host's page runs the simulation at 60 steps a second and sends a snapshot of every boat 24 times a second.
Guests send their steering about 30 times a second and the buttons as counters, so a lost press cannot repeat.
A full eight boat snapshot is about 1.2 KB, inside the relay's 4 KB frame and well under its send budget.
Every message carries the host's epoch; a page that takes over bumps it and rebuilds from the last state and snapshot it received.
The host page is trusted, so a modified page can cheat. It is meant for games among friends.

## Try it

```bash
cd web
npm ci
npm run build
node dev/server.mjs --port 8787 --app dist/app.html --max 8
# open http://127.0.0.1:8787/launch?user=u1&name=Ada, and the same with another user and name
```

`?solo=1` in the page's own address runs it with no relay, as host of a room of one.

## Shared look

`web/src/slim-ui.css.js` is the stylesheet every slim module app shares: tokens that match the slim app's design language, plus buttons, panels, lists, inputs, toggles, overlays and typography, all prefixed `ui-`.
It is a byte-for-byte copy of `modules/_template/web/src/slim-ui.css.js`, because each module builds on its own; change the template copy first, then re-copy it into the other web modules.
The app injects it as a style element ahead of its own CSS, so the app CSS only holds layout and game-specific parts.

## Checks

```bash
cd web && npm run typecheck && npm test          # unit tests, after a build
node test/e2e/match.mjs                          # three players and bots play a whole match
node test/e2e/resilience.mjs                     # late join, host handoff, drop and resume, full room, alone
cargo test                                       # the cover command
python3 ../../scripts/check-module-tests.py
```

The browser runs need a system Chrome, run it headless, and write screenshots to `$SHOTS`.
