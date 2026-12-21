# Poly Arena

A low poly multiplayer shooter for up to 12 people, with two arenas, a 1v1 sniper forest and co-op survival, shipped as one module with a web app.
Launch it from the apps menu in a channel, press Play, and everyone who presses Play joins the same match.
The host's page can run bots, so there is something to play alone.

## What is in the box

- Arena: four climbable corner towers, crawl tunnels, hollow containers and a room under the central deck, five minute matches to 25 kills.
- Pine Ridge: a 200 by 200 metre forest with hills, a river down the valley with fords and an island, lookouts, cabins, hollow logs, a trench, thickets and a ruined bastion, for 1v1 sniper duels to 7 kills.
  Anyone past the first two watches, and the loser of a match swaps out.
- Brine Works: a three level salt works in the desert, with three ziplines, a crawl pipe, a sump house and a ledge along the east wall.
- Tramway Square: the main Long Night map, a snowed-in mountain town at night under open sky, for up to four.
  The streets form a ring round the clock tower and the stopped tram, and every area has at least two ways in, so there is always a loop to run.
  Gates open the terrace, the west and east streets and the two yards, and each gate opens on both sides of a wall at once.
  The bell in the tower tolls on every third wave: the foes stop and turn to it, and then they run.
  A generator on the terrace brings the power back for the traps, the lamp on the tower and the way to silence the bell.
  There is an optional way to silence the bell for good, with its own ending.
- Frostline Station: the second Long Night map, a night harbour for the same co-op survival. Foes pull boards off the openings and climb in; hits, kills and repairs earn points for doors, weapons and upgrades.
  Pick either map in the map choice when Long Night is the mode; Tramway Square is the default.
- Long Night on either map: eight kinds of foe, a boss every fifth wave, traps, perks, a supply crate, and weapons on the walls.
  You carry two guns and a blade, and ammunition is only sold when you need it.
  Clear wave 10 and the exit opens: get everyone standing onto its pad to win, or stay on for an endless night.
  The leaderboard keeps the fastest escape and the furthest wave for each map and team size; the clock runs from the first wave.
  Somebody who is out watches a team mate until the next wave.
- Team deathmatch: two teams, no friendly fire, first to 40 kills.
- Bomb 5v5 on Quarry Gate: two teams of five, bots in the empty seats, one side carries a charge to site A or B and the other stops it or defuses it.
  Each round has a 15 second buy phase, 1:55 on the clock, a 3 second plant, a 40 second charge and a 10 second defuse (5 with a defuse kit).
  A round ends on a wipe, the blast, a defuse, or the clock; with no charge down, time is on the defenders' side.
  First to 13 rounds wins, sides swap after 12 rounds, and a 12-12 tie goes to overtime: first to four of six, with sides swapped after three, again until somebody wins.
  Money comes from kills, round wins and losses (more for each loss in a row, and one step less after a win), and planting or defusing; survivors keep their gear into the next round, and it all starts over at each swap.
  Nobody comes back inside a round; the fallen watch their team mates.
- Quarry Gate: the map for Bomb 5v5, a walled quarry yard with two marked sites, a long middle street, a long lane to each site and a covered hall on the B side.
- Arms Race: twelve weapons in order, one kill each, with a blade kill to win.
  A quick melee with a gun in hand counts as a kill there but gives no level.
- Killstreak rewards at 3, 5 and 8 kills in free for all and team deathmatch: radar, supply drop, guard sentry.
- Two grenades per life, and lifetime stats with a leaderboard for the space.
- A choice of main gun (7.62 assault rifle, 9mm SMG, 5.56 burst carbine, 7.62 marksman rifle, rotary chaingun, belt-fed LMG) and sidearm (12-gauge pump, 9mm pistol, .50 hand cannon, crossbow, combat knife) in free for all and team deathmatch.
  The pump kills with one blast inside about 6 m and loses badly past 12 m.
  The burst carbine fires three shot bursts, the hand cannon kills in two hits and kicks hard, the crossbow is silent and a head shot kills, the chaingun starts slow and spins up the longer you hold it.
- A quick melee with any weapon.
- Shared choices: with more than one person in the game, a new map, mode or bot setting is put to a vote.
- Bots in three skill levels, which use ramps and ziplines.
- A .338 bolt sniper in the forest, with a 4x and 8x scope; a head shot kills.
- Health and ammo pickups, a kill feed, a Tab scoreboard, an end screen and an automatic restart.
- Weapon camos: twelve unlocked by lifetime kills (four bot kills count as one), and eight from one free crate a day, with the odds shown in the menu.
  The camo you pick shows on your gun and on what other players see in your hands. Nothing is bought.
  A crate is one per UTC day; the page keeps its own clock, so a clock turned forward opens another.
- Coming back: the relay gives each person a stable member id, and the host keeps the seat of anyone who leaves (score, deaths, team, arms race level, up to eight seats until the next round).
  Someone who reloads gets it back, even when two people share a name; the page tells them apart as "Name (2)".
  An older relay without the id falls back to the name, only when exactly one seat with that name is away and nobody here has it.
- A new host asks the others for their game first and takes the newest (each host's epoch is one above the one it found), waiting up to 0.7 s and publishing and accepting nothing until then.
  A hidden tab is reported to the host as away, which stops it counting for votes, and any command from it brings it back.
  Each page's commands and states are limited per sender, and a returning host's grace period and match clock are carried over.
- The maps, guns and most effects are generated in code.
  The foes of Long Night are CC0 models, and their voices and the night around them are CC0 recordings; `web/assets/CREDITS.md` names every one with its source.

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
| V, F, B or middle button | Quick melee with any weapon (not V in Long Night or Bomb 5v5, and not B while you can buy) |
| G (hold) | Cook a grenade, let go to throw |
| X | Grab or let go of a zipline |
| 3, 4, 5 | Call in a killstreak reward |
| V | Long Night: repair, revive, buy, pull a lever, start the next wave |
| V (hold) | Bomb 5v5: plant the charge on a site, or defuse it |
| B | Bomb 5v5: open or close the buy menu; its keys are 1 to 9, 0, - and = |
| I | Look at the weapon in your hands |
| Y, N | Answer a vote |
| Tab (hold) | Scoreboard |
| Esc | Menu, with Return to main menu and Quit game |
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

The page is a single `app.html` with everything inlined, about 4 MiB, most of it models and recorded sounds.
It makes no request except the realtime socket the slim-m server hands it (`docs/decisions/0149-module-web-apps.md`).

- Every player's page simulates their own movement at a fixed 240 Hz and sends its state about 20 times a second.
- The player who was in the room first is the host.
  The host page owns health, kills, pickups, bots, score and the clock, checks every shot claim, and broadcasts a world snapshot about 20 times a second.
- A shot carries the moment that was on the shooter's screen, and the host tests it against where everyone was then, up to half a second back.
  The hitbox (`web/src/hitbox.ts`) is built from the same joints as the drawn model, and a test compares the two.
- Everyone interpolates other players about 100 ms behind, and extrapolates briefly when a packet is late.
- When the host leaves, the next peer takes over from the roster the host broadcasts every second, with the scores and the clock kept.
- Bomb 5v5 is not started while a page from before the mode is in the room.
  An old page that opens a room already playing it sees the different versions notice, and cannot take the room over.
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

## Making a map

A map is data plus parts: a `MapSpec` built from the `src/mapkit/parts.ts` parts, a `MapDef` in `src/mapkit/registry.ts` with its render hooks, and a validator that fails the tests on a spawn in a wall, an unfair objective, a ledge nobody can climb or a wall top a jump reaches.
`MAKING-A-MAP.md` is the guide: the registry, the parts and their tags, the physics limits, what the validator checks per mode, the ceilings, the world hash, the protocol bump a new id needs, the render kit and finish, and the test loop.
`web/test/fixturemap.ts` is a whole bomb map made only of parts, with no finding, and is the file to copy.

## Shared look

`web-shared/src/slim-ui.css.js` is the stylesheet every slim module app shares: tokens that match the slim app's design language, plus buttons, panels, lists, inputs, toggles, overlays and typography, all prefixed `ui-`.
Every web module imports the one copy, so a change to it shows in all of them at their next build.
The app injects it as a style element ahead of its own CSS, so the app CSS only holds layout and game-specific parts.

## Licence

three.js is MIT licensed, Copyright (c) 2010-2026 three.js authors.
The full licence text is kept at the top of `app.html`.
The models and recordings are CC0 and listed in `web/assets/CREDITS.md`, which is also inside the page.
