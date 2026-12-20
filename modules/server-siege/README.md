# Server Siege

A cooperative tower defence for 1 to 4 people, shipped as one module with a web app.
Launch it from the apps menu in a channel, press Play, and everyone who presses Play lands in the same lobby.
Bot allies can fill empty seats, so one person can play alone.

## How a game goes

- Enemies walk a road to the server. Every one that gets through costs shared uptime.
- Each player has their own money and towers. Kills pay the owner most of the reward and share the rest.
- Money can be sent to a teammate from the crew list.
- The host picks the map, the difficulty, 25 waves or endless, and the number of bot allies. Nobody else changes them.
- The next wave starts early only when every human has pressed ready. Game speed follows the slowest vote. A player who has not voted has no preference, and a tab hidden for more than six seconds no longer holds the table back or blocks the early start. Nobody builds with the money of a person who is away. Once they have left, a teammate can let a bot play their seat until they are back.
- Only the host can start, restart, return to the lobby or change settings, and the host refuses those commands from anyone else. A guest who floods commands is cut off for a moment.

## Towers

Eight towers with different jobs: the gamer (stink aura), the fursuiter (lobbed plushies that linger), the gigachad (shockwave, best against bosses), the streamer (income that pays back in about three waves, plus a speed boost for nearby towers), the hacker (chain zaps, answers fliers), the mod (ban hammer, best against trolls and speedrunners), the dad (a cheap area hit with a stun, and a grill) and the tinkerer (mines placed where enemies bunch up, hitting harder the more are on them).
Each further copy of the same tower costs 5 percent more.
Each has two upgrade paths of three steps and can take five upgrades in all.
Ground towers aim first, last, strongest or nearest. Selling returns 70 percent of what was paid.

## Combos

Two different tower kinds hitting the same enemy within 1.2 seconds set off a combo: a bonus hit of 2 percent of the enemy's health (0.4 percent for a boss), at most once every 3 seconds per enemy.
It is credited to whoever landed the second hit.
Combo timing is not carried over when the host leaves.
`web/test/combo-compare.ts` prints crew results with combos off and on.

## Maps

- Comment Section is one winding road with a wet patch that slows everything on it.
- Server Room forks into a top and a bottom road, and each wave chooses one, the other, or both.

## Seats, leaving and the host

- Someone who arrives during a game takes a bot's seat, or the seat of a player who has been away for 20 seconds.
- If there is neither and the crew is under four, a new seat opens for them in the next break between waves. They start with the crew's average worth in cash and towers, the break lasts at least 25 seconds, and every wave after it is sized for the bigger crew.
- No seat is opened while another is being kept for an absent player. A newcomer whose page is hidden or still on the start screen gets no seat of any kind until they look at it and press Play.
- With four seated, a newcomer watches.
- A player who leaves keeps their towers. After a while a bot takes over their money.
- If the host leaves, another page takes the game over from the last snapshot, including mines on the road. Not carried: zones in flight (grill patches, plushies), slows, stuns and burns, tower cooldowns, boss ability timers, the lane alternation on the forked map, and mines beyond 120. A player may see a patch vanish and enemies speed up for a moment.
- Every page that becomes host, including one that comes back by resume, first asks the others for their game, waits up to about a second, takes the newest and continues above its epoch. A page that stops being host keeps its game so it can answer.
- Every page tells the host whether it is hidden on each host change and each visibility change. The previous host is treated as hidden, never as gone, and any command except a hidden report clears it. A command from a player the host has lost is added back if they are still in the room.
- A player without a seat is seated first at the next round.

## Layout

- `src/` is the wasm cover picture.
- `web/src/` holds the rules (`sim*.ts`, `content.ts`, `waves.ts`, `levels.ts`, `bots.ts`, `host.ts`) apart from drawing and interface code, so `node --test` covers them without a browser.
- `web/test/latelives.ts` compares crews that grew during the game with crews that started at that size.
- `web/test/balance.ts` plays whole games with bot strategies and prints which plans win on which map and difficulty.

## Develop

```
cd web
npm ci
npm run build
node dev/server.mjs --port 8817
npm test
```
