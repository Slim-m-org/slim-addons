# Bumper Bay

A top-down bumper boat brawl for 2 to 8 people, shipped as one module with a web app.
Launch it from the apps menu in a channel, press Play, and everyone who presses Play lands in the same lobby.
The host's page can run bots, so there is always someone to bump.

## How a match goes

- Everyone steers a round boat on an arena that drains as the round goes on.
- Push the others into the water outside. The last boat afloat wins the round.
- The first to 5 round wins takes the match. The lobby can change that to 3 or 7.
- The results screen has Play again, and returns to the lobby on its own after 60 seconds.
  Everyone but the host gets Ask for another instead; the results say who asked, and the host still starts the match.
- Every round ends with the reason it went to its winner (last afloat, the clock, the raft), and a countdown names whoever is one round from the match.
- Out of the water, or watching a round you joined late: click or tap a boat that is still afloat to back it, or step through them with Q or the controller dash button.
  A pennant in your colour sits over it, and your own pick gets a dashed ring.
  If it (or its team) wins, the round says "Called it" and the results add a Calls column and a Best caller line.
  Not on the raft, where boats come back.
- A short countdown starts every round, then the arena holds for a few seconds and starts to shrink.
  A dashed line shows where the edge will be in about five seconds.

## What is in the box

- Quick boats: strong acceleration, low drag, and a dash that weighs more in a collision.
- Hop: a short jump with its own cooldown.
  It lifts the boat over a ram, over rocks and over bounce pads, and the landing shoves nearby boats a little.
  The dash and the hop have separate cooldowns, so the choice between them matters.
  A hop pressed from about 400 to 50 ms before a dash ram lands passes under it and shows "Dodged"; the test in `test/dodge.test.ts` prints the window.
  A rammer stops on contact and its engine is weak for a moment, so one hit never carries you out after your victim.
- Bumps scale with how fast and how directly a boat drives into another.
  Hard ones freeze the game for a few frames, throw water, shove the camera along the hit and sound heavier.
  Screen shake off in settings turns the camera and flash effects off.
- Eight pickups, every one good for the boat that takes it:
  - Heavy hull: much heavier for 6 seconds.
  - Turbo: faster, with a flame behind you.
  - Bubble: for 5 seconds takes about half of every hit and hands a little more back.
  - Pogo springs: your hop is higher and your landing shoves much harder.
  - Lifebuoy: floats you back in once after you slip over the edge.
  - Bounce pad (item): dropped where you are, flings any rival who rolls over it (never you or your team).
  - Shockwave (item): pushes every nearby boat away, including from under a hop.
  - Anchor (item): holds you still and heavy for a moment, so nothing moves you and a rammer is thrown back.
- Five arenas, each with its own shape and hazard: Pond, Whirlpool (a drain and a current), Crossroads (four wide arms round an open middle that shorten and round off with the tide), Rapids (a river whose banks run opposite ways and swing, a still middle and four rocks) and Twin isles (two big pools joined by a wide neck that closes, then slide together into one pool as the tide drops).
- Pages of different versions can share a room.
  Crossroads and Rapids were reworked under new ids (6, 7 and 8); the old shapes stay in the code as ids 2, 3 and 4 for rooms an older page leads.
  Every page sends the arena set it can draw (`ca`) with its seat message and its input, and the host plays a reworked map only when every page in the room has said it knows it, otherwise the map it replaced, so an older page is never shown a shape the host is not playing.
  The state message keeps ids an older page can draw in `ar` and `cfg`, and the real map and setting in `nw`, which newer pages prefer; a host or page that takes over restores the real pair.
  A round on a map that a page which has just joined cannot draw is played again on the one it replaced, and the lobby picks again whenever a page comes, goes or changes what it says it can draw.
  A page that is handed an id it does not know shows "Newer map" and the pond outline instead of another shape.
  A new map must get a new id, a `gen` and an `older` id, and `ARENA_GEN` goes up with it.
- Three modes: Last boat, Teams (Gold and Navy, the last team afloat wins) and King of the raft (hold the moving raft alone; the seconds needed fall from 20 with two boats to 6 with eight, so a round takes about half a minute to a minute; boats come back after a short wait).
- Every round has a hard limit (90 seconds, 75 for the raft). Twin isles' islands shrink to nothing as the water collapses, and at the limit the boat or team further from the edge wins.
- Teams colour the hulls (Gold, Navy) and keep your personal colour on the pilot; the countdown says "You are Gold" and the results show each team.
- The raft is drawn as planks, named in the first round, and an arrow points to it when it is off screen.
- Six twists: Calm, Slick, Gale, Big boats, Pickup rush and Quick tide, or Random.
- The host picks the mode, arena, twist, bots, table size and rounds to win, and only the host starts, replays or goes back to the lobby; everyone else sees them greyed out.
  Start says why when it is off (a lone player with bots off).
- Someone who reloads gets their own boat, team and score back: the relay's per-module `member` id is matched first (kept in the host snapshot as a short hash, so a new host can do it too).
  Without it (an older server) a name is matched only when exactly one away seat has it and nobody present does.
  Two people with one name show as Sam and Sam (2) on every screen.
- The first round of a match opens with five calm seconds: bots float and keep off the edge, so someone new is not out before they find the stick.
- A page that sends nothing for 3 seconds (20 when its tab is hidden, which sends a once-a-second heartbeat) is marked away. With one human left and no bots the match pauses with "Waiting for Sam" and the host can go back to the lobby.
- No round is decided in its first seconds: the edge holds boats in for 2.5 s (5 s on Slick), and Slick glides a little less.
- Pickups are balanced by seeded duels between bots (`test/balance.test.ts`): each wins a duel 55 to 68 percent of the time, and bots use shockwave, pad, anchor and pogo on purpose.
- Bots dodge with the hop, use their items, chase the raft and keep clear of the edge.
- Late joiners watch the round in progress and play from the next one.
- If the host leaves or its page is hidden, another page takes the match over from the last state it saw.
- A dropped connection takes the same seat back, as the relay allows.
- Keyboard and touch; a controller is read too but is untested on real hardware.
- The arena is fitted to the free part of the screen.
  On a wide screen the score list, the round text and the cooldowns sit in side columns; on a tall one they sit in bands above and below, and a long arena stands upright.
  Land around the pool is drawn, in the app's light or dark theme (`#theme=light` in the page address).
- Your boat has a ring under it that is strongest at the start of a round; pickups are larger on a phone and carry a short name for their first seconds or while you are close.
- The ITEM button on touch shows the icon of what it will use.
- Sound is made in the page (WebAudio): bumps, hops, landings, dashes, splashes, pickups, a countdown and a small looping tune, with separate effects and music volume.
- Settings (effects volume, music volume, screen shake) and lifetime totals are kept on the server, up to 2 KB per player (`load` and `save` in decision 0149).

## Controls

| Input | Action |
| --- | --- |
| W A S D or arrows | Steer |
| Space | Dash |
| Shift | Hop |
| E or F | Use the item you are holding |
| Controller | Left stick steers, A or a trigger dashes, B or a bumper hops, X uses an item |
| Touch | Drag on the left half to steer; Hop, Dash and Item buttons on the right |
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

- `sim.ts` is the boats: steering, dash, hop, collisions, knockback and the shrinking edge.
- `arena.ts` is the five arenas as signed distance functions, with their currents, rocks and raft spots.
- `items.ts` is the pickups and held items, `modes.ts` is teams and the raft, `rules.ts` is the mode and twist tables.
- `bots.ts` is the bot driver.
- `draw_*.ts`, `fx.ts` and `audio.ts` are the canvas drawing, the effects and the sound; `ui_*.ts` is the lobby and help panels.
- `layout.ts` is where the camera, the side columns or bands and the touch buttons go, checked against every arena and screen in `test/layout.test.ts`.
- `theme.ts`, `draw_ground.ts`, `hud_*.ts` are the palette, the land around the pool and the HUD text and score blocks.
- `host.ts` is the match: roster, rounds, scoring, bots, and taking a match over; `pads.ts` is what each page last said and when, and `members.ts` is seats, away seats and same-name display.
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

`web-shared/src/slim-ui.css.js` is the stylesheet every slim module app shares: tokens that match the slim app's design language, plus buttons, panels, lists, inputs, toggles, overlays and typography, all prefixed `ui-`.
Every web module imports the one copy, so a change to it shows in all of them at their next build.
The app injects it as a style element ahead of its own CSS, so the app CSS only holds layout and game-specific parts.

## Checks

```bash
cd web && npm run typecheck && npm test          # unit tests, after a build
node test/e2e/match.mjs                          # three players and bots play a whole match
node test/e2e/arenas.mjs                         # every arena and mode in play, at desktop, phone and landscape sizes
node test/e2e/mobile.mjs                         # real touch events: lobby pickers, hop, dash and steering
node test/e2e/away.mjs                           # a quiet page is marked away and the match waits
node test/e2e/reload.mjs                         # a reload gets its seat back, same names told apart
node test/e2e/resilience.mjs                     # late join, host handoff, drop and resume, full room, alone
cargo test                                       # the cover command
python3 ../../scripts/check-module-tests.py
```

The browser runs need a system Chrome, run it headless, and write screenshots to `$SHOTS`.
