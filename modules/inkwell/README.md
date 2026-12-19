# Inkwell

A drawing and guessing party game for two to twelve players, as a slim-m module web app.

- One player picks a word from three and draws it; everyone else types guesses.
- The drawer has a pen, an eraser, line, rectangle and ellipse (outline or solid), a bucket fill, five sizes, eighteen colours and one of their own, undo and redo, and a clear that asks first.
  B, E, L, R, O and F pick a tool, S toggles solid shapes, [ and ] change size, Ctrl+Z and Ctrl+Shift+Z undo and redo.
- Ink is what is on the sheet: erasing, undoing or clearing gives it back. The host picks Tight, Normal or Unlimited.
- The first correct guess earns 300 and each later place a little less, down to 40% of that for the last place, scaled to how many are guessing, plus a speed bonus of up to 300 with two players and about 120 at a full table.
  The drawer earns in proportion to how well the guessers did, up to a little more than the best single guess. A hint costs 40 off the points a guesser earns.
- The end screen has the standings split into guessing and drawing, awards, and every drawing with its word and artist.
  Tap a drawing, or the collage button, to get a picture. The app offers a Save button when it can; otherwise press and hold (or right-click) to save, because the sandbox does not allow downloads.
  Only the host sends everyone back to the lobby; it happens by itself after a while.
- The host can pick a word theme and add up to 24 words of their own, one of which is offered in the third slot while any is unused. Words do not repeat within a room until the bank runs out.
- Late joiners watch the turn in progress and play from the next one.
- Avatar colours follow table order, so up to twelve players each get their own, the same on every page.
- While the drawer picks a word, everyone else sees who draws next and the last drawing with its word.
- The lobby shows rounds and drawing time up front; hints, words, ink, theme and your own words sit under More options, and the points rules under How points work.
- On a phone the guess box sits right under the drawing and the score strip fits four players.
- Works with a mouse, a pen and touch. Sound is synthesised, with separate effects and music volume.

The host's page runs the match and knows the word, so a modified page can cheat. It is meant for games among friends.

A player who drops gets their seat and score back by rejoining.
The relay gives every peer a `member` id that is the same for one person at every visit, and the seat is matched by it, never by display name.
The host snapshot carries a short hash of it, so a new host can hand the seat back too.
Two players with one display name are shown as "Name" and "Name (2)" everywhere.
An older relay that sends no `member` falls back to the display name, only when exactly one away seat has it and nobody present does.
The page runs sandboxed, so it cannot remember between visits that you already pressed Play.
The table holds twelve seats; when it is full, the longest-gone absent player makes way for a newcomer.
A new host after a handoff keeps the hint count of each player but not which letters were shown.

## Layout

```
manifest.json     id, version, permissions, the pinned wasm and page
src/              the Rust wasm: the `cover` command that draws the launch card
play.json         the scenario scripts/play-modules.py runs against the cover
web/src/          the game, in TypeScript
  game.ts         the host's rules: turns, scoring, hints, timers
  session.ts      one page's view of the table, and the host role with handoff
  board.ts        the shared drawing, undo and redo, and the ink rules
  render.ts       painting shapes and bucket fills, the same on every screen
  scoring.ts      points by order of guess; awards.ts picks the awards
  wire.ts         every message between pages, validated field by field
  ui/             start, lobby, play and results screens
web/dev/          the stand-in for slim's realtime relay
web/test/         unit tests, and headless browser runs in test/e2e
```

## Try it

```bash
cd web && npm ci && npm run build
node dev/server.mjs --app dist/app.html --max 12
# open http://127.0.0.1:8787/launch?room=a&user=u1&name=Ada, then again with u2 and u3
```

## Shared look

`web-shared/src/slim-ui.css.js` is the stylesheet every slim module app shares: tokens that match the slim app's design language, plus buttons, panels, lists, inputs, toggles, overlays and typography, all prefixed `ui-`.
Every web module imports the one copy, so a change to it shows in all of them at their next build.
The app injects it as a style element ahead of its own CSS, so the app CSS only holds layout and game-specific parts.

## Checks

```bash
cd web && npm run typecheck && npm test
cd .. && cargo test
node web/test/e2e/first.mjs     # three players, a full match, screenshots
node web/test/e2e/resilience.mjs # drops, host handoff, late joiner, full room
node web/test/e2e/looks.mjs     # phone and desktop sizes, touch drawing
```

The browser runs need a system Chrome and write screenshots to `SHOTS` (default is a scratch folder).
