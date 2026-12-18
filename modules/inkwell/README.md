# Inkwell

A drawing and guessing party game for two to twelve players, as a slim-m module web app.

- One player picks a word from three and draws it; everyone else types guesses.
- The drawer has a bar of ink. It drains with every line, thick brushes drain it faster, undo refunds half, clear refunds nothing.
- A guess scores by how early it comes and how much ink the drawer saved. The drawer earns for each guesser and for saved ink.
- A guesser can buy a one letter hint, up to two. The cost comes off the points they earn if they solve it.
- Late joiners watch the turn in progress and play from the next one.
- Works with a mouse, a pen and touch. Sound is synthesised, with separate effects and music volume.

The host's page runs the match and knows the word, so a modified page can cheat. It is meant for games among friends.

A player who drops gets their seat and score back by rejoining under the same display name, so a newcomer with that name can take the seat too.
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
  board.ts        the shared drawing and the ink rules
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

`web/src/slim-ui.css.js` is the stylesheet every slim module app shares: tokens that match the slim app's design language, plus buttons, panels, lists, inputs, toggles, overlays and typography, all prefixed `ui-`.
It is a byte-for-byte copy of `modules/_template/web/src/slim-ui.css.js`, because each module builds on its own; change the template copy first, then re-copy it into the other web modules.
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
