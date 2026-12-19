# Nestling

An engine building board game about welcoming birds to a valley, for one to five players, as a slim-m module web app.

- Four habitats (canopy, reeds, heath, crag) with four slots each. Each turn you forage, welcome a bird, nest or study.
- 105 original birds. Every ability is built from a small set of composable effects, so birds chain into each other.
- A Short game is four rounds and a Full one six, chosen by the host; each player takes 18 turns in a Short game and 30 in a Full one, split across the rounds. Each round has a known weather and a round goal scored by rank, plus a private goal each player chooses.
- Bots fill empty seats and can play for anyone who is away or whose tab has been hidden for a while.
- Bot levels Easy, Normal and Hard are set in the lobby. Hard looks at its best few moves and plays each out against a shuffled deck.
- A player who is connected but slow for 90 seconds is played by a bot for that turn when the host allows it, and others can nudge them. A late joiner can take an away seat, or a bot's seat between turns.
- Ties are broken by eggs on birds, then food left.
- Saved tables are kept up to six per person, a resume moves the save instead of copying it, and only people who sat at a table can resume it.
- A returning player gets their own seat back by the relay's member id, so two people with one name keep their own seats. Older servers fall back to the name, only when it is unambiguous. Undo works until something hidden is revealed.
- A short interactive lesson, a rules page, and a table saved in the space so it can be resumed or taken over when the host leaves.
- On a phone a short feed under the turn line says what just happened, a card sums up each round's goal and standings, and the first turns explain each action.
- Works with a mouse, a keyboard and touch. Sound is synthesised.

The host's page holds the deck and every hand, so a modified page can cheat. It is meant for games among friends.

## Layout

```
manifest.json     id, version, permissions
src/              the Rust wasm: the `cover` command that draws the launch card
play.json         the scenario scripts/play-modules.py runs against the cover
web/src/rules/    the pure rules: state, effects, game, scoring, bot, codec
web/src/data/     105 birds, weather, round goals, private goals
web/src/art/      the bird, habitat and food drawing, in code
web/src/ui/       start, lobby, play, results, rules
web/dev/          the stand-in for slim's realtime relay
web/test/         unit tests, simreport.ts (bot balance report) and e2e runs
```

## Try it

```bash
cd web && npm ci && npm run build
node dev/server.mjs --app dist/app.html --max 5
node --experimental-transform-types test/simreport.ts 600 3 4   # games, players, rounds (4 or 6)
```
