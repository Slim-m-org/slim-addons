# web-shared

The code every web game in `modules/*/web/` has in common.
A game imports it by relative path (`../../../../web-shared/src/net.ts`) and esbuild bundles it into the game's one `app.html`.
It lives outside `modules/` because the scripts glob `modules/*` for manifests.

## Layout

```
src/net.ts           the relay socket: hello, resume, rate limit, frame caps, peers, the store and save frames
src/store.js         the Space's key-value store over the same socket
src/leave.js         leaveApp(): the way out of a page that fills the screen
src/slim-ui.css.js   the shared look: tokens and components that match the slim app
build/page.mjs       the page builder every game's build/build.mjs calls
test/                tests of the above, run by `npm test` here and by the web-apps CI job
```

## What a game passes

`Net` takes a `NetConfig` as its last argument.
Each game keeps its own in `src/netconfig.ts`: its frame limit and send budget from `consts.ts`, and how it clips a name.
Only differences from the defaults are written down: a game that needs a smaller incoming frame cap, another default room size, a member id cut instead of dropped, its own bye wording, or the older UTF-16 length for the outgoing cap.

`onSaved`, `onStored`, `onFrame` and `onDown` are optional handlers; a game passes the ones it uses.

## Tests

`test/frames.test.ts` replays one fixed run of frames through `Net` with each game's config.
It compares the transcript to a digest recorded from that game's own `net.ts` before the copies were removed, so a change to what is sent or handled shows up as a changed digest.
When the change is meant, regenerate the digest in `test/frames.golden.json` and say why in the commit.

`test/store.test.mjs` runs the store helper against the stand-in relay in `modules/_template/web/dev/`.

## A module outside this repository

Copy `src/` and `build/` next to it and fix the relative paths.
The `_template` module imports from here too, so it builds only inside this repository.
