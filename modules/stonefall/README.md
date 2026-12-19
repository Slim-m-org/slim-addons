# Stonefall

A falling-blocks game for 1 to 8 people, shipped as one module with a web app.
Launch it from the apps menu in a channel, press Play, and everyone who presses Play lands in the same lobby.
Stones, colours, frame, sounds and music are all original.

## Modes

- Versus: clear rows to send gravel at the others. The last quarry standing takes the round, and the first to 2, 3 or 5 round wins takes the match. After three minutes gravel rises under everyone (sudden death), and a tie goes to whoever sent more rows.
- Co-op: up to four people share one wide quarry and each drops stones in their own lane. A gravel row rises on a clock that shortens with the level, so faster play is never punished, and a lane whose player is out no longer holds up a row.
- Race: first to clear 40 rows.
- Timed: the best score in two minutes.
- Knocked out in a race or timed round, you can run it again while the clock allows. In versus you follow a living board with the arrows on the bar under it (or left and right), and Practice gives you a private quarry until the round ends; nothing in it reaches the others. Someone who joins late gets the same bar.
- Bots at three strengths fill the table (Easy about a piece every two seconds, Medium forty rows in a minute or so, Hard in about forty seconds), and the lobby has a solo option (you and bots).

## Rules of the quarry

- 9 columns by 18 rows, nine stone shapes (Bar, Pip, Block, Tee, Hook, Crook, Step, Zig, Bulb), a fair bag of nine, same order for everyone in the room.
- Rotate both ways and half a turn with wall kicks, hold, a preview of the next five, a ghost, and a lock delay of half a second with a cap on resets.
- Clears are named Chip, Split, Crack, Quake and Landslide. Combos, back to back clears and a perfect clear add to the gravel you send.
- Gravel you are about to receive can be cancelled by clearing rows. Targets: random, whoever is aiming at you, the weakest, the leader, or a person you pick by tapping their board.
- The leaderboard lists the best scores, fastest races and furthest co-op runs of the space.

## How it works on the wire

- Each page runs its own quarry locally, so input never waits on the network.
- The relay carries compact board snapshots (about 8 a second, a few hundred bytes), and the host page referees rounds, bots, gravel routing and the shared co-op grid.
- Settings and Start are host-only once people are in the room.
- Late joiners watch until the next round. If the host leaves, another page takes over from the last state it saw. A dropped connection takes the same seat back.

## Controls

- Keyboard: arrows or A and D to move, Down or S for soft drop, Space for hard drop, Up or X to rotate right, Z to rotate left, Q for half a turn, C or Shift to hold, Tab to change target, Escape for settings. All of it is rebindable.
- Touch: buttons along the bottom (or the sides on a wide phone) and board gestures: drag to slide, pull down to soft drop, flick down to hard drop, flick up to hold, tap to rotate.
- A controller is read too but is untested on real hardware.
- Repeat delay, repeat rate and soft drop speed are adjustable.

## What is in the folder

- `src/` is the wasm module that only draws the cover picture in chat.
- `web/src/` is the page: rules in pure modules (`engine`, `pieces`, `grid`, `rubble`, `bot`, `rounds`, `wire`, `host`), then rendering, input and UI.
- `web/test/` holds node unit tests; `web/test/e2e/` holds the browser rigs.
- Settings and totals are kept per player with `web-shared/src/store.js`, and the leaderboard uses the shared key (`shared_data` in the manifest).
