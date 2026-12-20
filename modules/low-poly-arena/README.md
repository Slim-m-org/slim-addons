# Low Poly Arena

A low poly multiplayer shooter for up to 12 people, with two arenas, a 1v1 sniper forest and co-op survival, shipped as one module with a web app.
Launch it from the apps menu in a channel, press Play, and everyone who presses Play joins the same match.
The host's page can run bots, so there is something to play alone.

## What is in the box

- Arena: four climbable corner towers, crawl tunnels, hollow containers and a room under the central deck, five minute matches to 25 kills.
- Pine Ridge: a 200 by 200 metre forest with hills, lookouts, cabins, hollow logs, a trench, thickets and a ruined bastion, for 1v1 sniper duels to 7 kills.
  Anyone past the first two watches, and the loser of a match swaps out.
- Brine Works: a three level salt works in the desert, with three ziplines, a crawl pipe, a sump house and a ledge along the east wall.
- Tramway Square: the main Long Night map, a ruined hillside market town at night under open sky, for up to four.
  The foes are the town's own dead.
  A stopped tram and a clock tower stand in the middle of a wide cobbled avenue, so there is a loop to run foes round and a shorter, riskier cut between the tower and the tram.
  A cracked steam main under the square vents on a visible and audible cycle (an amber ring and a hiss a second before) and scalds players and foes alike, so luring a crowd over a grate is a tactic.
  On every third wave the clock strikes: every vent erupts at once in a wider circle, with a warning ring that already shows the wider reach.
  Only the avenue is yours at the start; four street-wide gates (nine metres each) buy the north terrace, the west market and the depot yard, and the exit at the tram depot opens after wave 10.
  The buildings are roofless and each has two ways out.
  High ground: the north terrace, the inn's gallery and balcony upstairs, the landslip shelf in the east, a cart and the fire bowls; every one of them can be reached and hit by a foe.
- Frostline Station: the second Long Night map, a night harbour for the same co-op survival. Foes pull boards off the openings and climb in; hits, kills and repairs earn points for doors, weapons and upgrades.
  Pick either map in the map choice when Long Night is the mode; Tramway Square is the default.
- Long Night on either map: eight kinds of foe, a boss every fifth wave, three traps, reward cards every second wave, and a forge and weapons on the walls.
  Clear wave 10 and the exit opens: get everyone standing onto its pad to win, or stay on for an endless night.
  The leaderboard keeps the fastest escape and the furthest wave for each map and team size; the clock runs from the first wave.
- Team deathmatch: two teams, no friendly fire, first to 40 kills.
- Arms Race: twelve weapons in order, one kill each, with a blade kill to win.
  A quick melee with a gun in hand counts as a kill there but gives no level.
- Killstreak rewards at 3, 5 and 8 kills in free for all and team deathmatch: radar, supply drop, guard sentry.
- Two grenades per life, and lifetime stats with a leaderboard for the space.
- A choice of main gun (rifle, SMG, Triad burst rifle, marksman rifle, Spindle, LMG) and sidearm (Scatter shotgun, pistol, Anvil revolver, Hush crossbow, blade) in free for all and team deathmatch.
  Scatter kills with one blast inside about 6 m and loses badly past 12 m.
  Triad fires three shot bursts, Anvil kills in two hits and kicks hard, Hush is silent and a head shot kills, Spindle starts slow and spins up the longer you hold it.
- A quick melee with any weapon.
- Shared choices: with more than one person in the game, a new map, mode or bot setting is put to a vote.
- Bots in three skill levels, which use ramps and ziplines.
- A Longbow sniper in the forest, with a 4x and 8x scope; a head shot kills.
- Health and ammo pickups, a kill feed, a Tab scoreboard, an end screen and an automatic restart.
- Weapon camos: twelve unlocked by lifetime kills (four bot kills count as one), and eight from one free crate a day, with the odds shown in the menu.
  The camo you pick shows on your gun and on what other players see in your hands. Nothing is bought.
  A crate is one per UTC day; the page keeps its own clock, so a clock turned forward opens another.
- Coming back: the relay gives each person a stable member id, and the host keeps the seat of anyone who leaves (score, deaths, team, arms race level, up to eight seats until the next round).
  Someone who reloads gets it back, even when two people share a name; the page tells them apart as "Name (2)".
  An older relay without the id falls back to the name, only when exactly one seat with that name is away and nobody here has it.
  Long Night's points and guns are not kept by member yet.
- A new host asks the others for their game first and takes the newest (each host's epoch is one above the one it found), waiting up to 0.7 s and publishing and accepting nothing until then.
  A hidden tab is reported to the host as away, which stops it counting for votes, and any command from it brings it back.
  Each page's commands and states are limited per sender, and a returning host's grace period and match clock are carried over.
- Everything is generated in code: the geometry, the colours, and the sounds (WebAudio). No third party art or audio.

## Controls

| Input | Action |
| --- | --- |
| Click | Start, and lock the mouse |
| W A S D | Move |
| Shift | Sprint |
| Ctrl or C | Crouch, or slide from a sprint. A slide, like a jump, needs a fresh press: holding the keys does not chain them |
| Space | Jump, and climb ledges up to 1.3 m above your feet |
| Mouse | Look |
| Left button | Fire |
| Right button or E | Aim, or look through the scope |
| Wheel | Change weapon, or scope zoom |
| R | Reload; a shotgun loads one shell at a time and a shot stops the reload |
| 1, 2 or Q | First weapon, second weapon, or the other one |
| V, F, B or middle button | Quick melee with any weapon (not V in Long Night) |
| G (hold) | Cook a grenade, let go to throw |
| X | Grab or let go of a zipline |
| 3, 4, 5 | Call in a killstreak reward |
| V | Long Night: repair, revive, buy, pull a lever, start the next wave |
| 1, 2, 3 | Long Night: pick a reward card when one is offered |
| Y, N | Answer a vote |
| Tab (hold) | Scoreboard |
| Esc | Menu, with Leave game |
| F3 | Performance readout |
| F4 | Stress test: many extra bots and objects |

A controller works too, and the page names its buttons on screen when you use one.

Map, mode and bots are on the start screen, and a change applies at once when you are alone.
With other people in the game it becomes a suggestion, which passes with more than half of the votes, or with more yes than no when time runs out.
Bots are off, only there when you are alone (the default), or filling the empty spots.

Sensitivity, scope sensitivity, field of view, effects and ambience volume, camera motion, quality and adaptive resolution are on the start screen too.
Sensitivity uses Counter-Strike's scale, 0.022 degrees per mouse count at 1.0, and the field of view is horizontal.
Ultra draws twice the screen's resolution in each direction, up to 20 million pixels, and averages it down.
The server keeps them for you between visits, up to 2 KB per player (`load` and `save` in decision 0149).
The page itself runs in an opaque origin with no storage, so on an older server they reset each time.

## How it works

The page is a single `app.html` with everything inlined, about 1 MiB.
It makes no request except the realtime socket the slim-m server hands it (`docs/decisions/0149-module-web-apps.md`).

- Every player's page simulates their own movement at a fixed 240 Hz and sends its state about 20 times a second.
- The player who was in the room first is the host.
  The host page owns health, kills, pickups, bots, score and the clock, checks every shot claim, and broadcasts a world snapshot about 20 times a second.
- A shot carries the moment that was on the shooter's screen, and the host tests it against where everyone was then, up to half a second back.
  The hitbox (`web/src/hitbox.ts`) is built from the same joints as the drawn model, and a test compares the two.
- Everyone interpolates other players about 100 ms behind, and extrapolates briefly when a packet is late.
- When the host leaves, the next peer takes over from the roster the host broadcasts every second, with the scores and the clock kept.
- A dropped connection resumes with the server's resume token and shows "Reconnecting" meanwhile.
- Every message from another peer is validated for type, range and size before it is used, and names are only ever shown with `textContent`.
- The traffic stays well under the relay's limits of 60 messages a second and 4096 bytes a frame: about 21 messages a second and a largest frame near 2 KB with 12 people and the stress bots.

### Trust

The host peer is trusted.
Shots are checked for plausibility (alive, fire rate, range, line of sight, near a recent position), but a modified page can still cheat, most of all the one that hosts.
This is a game for friends in one space, not a ranked mode.

## Building

The source is TypeScript in `web/`, bundled with esbuild.
three.js is pinned by `package-lock.json`, so the build is reproducible.

```bash
scripts/package-module.sh modules/low-poly-arena   # builds module.wasm and app.html, pins both sha256 values
cd modules/low-poly-arena/web
npm ci --ignore-scripts
npm run typecheck
npm test                                           # simulation, collision, wire validation, host handover, dev server
node dev/server.mjs <app.html>                     # a local relay with the 0149 CSP and socket contract
```

`scripts/check-web-builds.py` rebuilds the page in CI and fails if it differs from the pinned one.

The wasm side is only the cover picture: a `cover` command that answers a static `scene/1` frame.

## Shared look

`web-shared/src/slim-ui.css.js` is the stylesheet every slim module app shares: tokens that match the slim app's design language, plus buttons, panels, lists, inputs, toggles, overlays and typography, all prefixed `ui-`.
Every web module imports the one copy, so a change to it shows in all of them at their next build.
The app injects it as a style element ahead of its own CSS, so the app CSS only holds layout and game-specific parts.

## Licence

three.js is MIT licensed, Copyright (c) 2010-2026 three.js authors.
The full licence text is kept at the top of `app.html`.
