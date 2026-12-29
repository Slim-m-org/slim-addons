# web-shared

The code every web game in `modules/*/web/` has in common.
A game imports it by relative path (`../../../../web-shared/src/net.ts`) and esbuild bundles it into the game's one `app.html`.
It lives outside `modules/` because the scripts glob `modules/*` for manifests.

## Layout

```
src/net.ts           the relay socket: hello, resume, rate limit, frame caps, peers, the store and save frames
src/store.js         the Space's key-value store over the same socket
src/leave.js         leaveApp(): the way out of a page that fills the screen
src/hostvisible.js   makes document.hidden true while the app hides the page; import it first in main
src/slim-ui.css.js   the shared look: tokens and components that match the slim app
src/util.ts          clamp, lerp, rounders, the seeded generator, shuffle, plural, cut (code points, no half emoji)
src/dom.ts           h, svg, setText, toggle and syncList for the games that build their page by hand
src/leavebutton.ts   the Leave game button
src/settingssync.ts  createSettingsSync: keeps a game's saved settings, over the load and save frames or the key-value store
src/prefsstore.ts    PrefsStore: the same for settings plus totals; a game adds its own way to count
src/whatsnew.ts      startWhatsNew(): the "What's new" note a player sees once after an update, from the changelog the build bakes in
src/sound.ts         Sound: the cue and chord-loop player; a game hands in its cues
src/synth.ts         Synth: the oscillator and noise engine with a music loop; a game adds its own `play`
build/page.mjs       the page builder every game's build/build.mjs calls
build/whatsnew.mjs   whatsNewDefine(): the manifest's version and newest changelog entries, as the define the note reads
test/                tests of the above, run by `npm test` here and by the web-apps CI job
```

## What a game passes

`Net` takes a `NetConfig` as its last argument.
Each game keeps its own in `src/netconfig.ts`: its frame limit and send budget from `consts.ts`, and how it clips a name.
Only differences from the defaults are written down: a game that needs a smaller incoming frame cap, another default room size, a member id cut instead of dropped, its own bye wording, or the older UTF-16 length for the outgoing cap.

`onSaved`, `onStored`, `onFrame` and `onDown` are optional handlers; a game passes the ones it uses.

## Saved settings

Every game keeps its settings through `createSettingsSync`, and none keeps a copy of that logic.
The game gives it a storage (`netStorage` for the load and save frames, `keyStorage` for one key of the store), its own `clean`, and calls `connected()` on every welcome and `flush()` when the page is hidden.
Nothing is written before the saved value has been read.
A change made before that is replayed on top of what arrives, so only the changed value wins; a set of keys is one value.
A load or save that fails or goes unanswered is tried again, more slowly each time up to half a minute.
A save the player waited on reads the saved value again first, so another window's changes are kept; a save on hiding the page does not.
A save whose answer was lost is recognised in the next read and not counted twice.
`onlyUp` names numbers that only move forward.
After three refused saves the player is told once, in the game's own notice style or through `refused`.

## Changing something here

A game ships as one built page, so a change in `src/` or `build/` reaches a game only when that game is released again.
CI rebuilds every game and compares, so an edit that changes a page needs a new version, a changelog line, an `index.json` row and `scripts/package-module.sh` for every game it reaches.

## What stays in each game on purpose

The member key hash (`seatKey`, `memberKey`, `shortKey`) differs in every game that has one.
The keys travel in handover snapshots, so changing an algorithm would break seat reclaim across versions.
`hueOf` hashes by UTF-16 unit in inkwell and by code point in nestling, so each keeps its own.
Name cleaning (`cleanName`) and the icon sets differ in what they strip and draw.

## Tests

`test/frames.test.ts` replays one fixed run of frames through `Net` with each game's config.
It compares the transcript to a digest recorded from that game's own `net.ts` before the copies were removed, so a change to what is sent or handled shows up as a changed digest.
When the change is meant, regenerate the digest in `test/frames.golden.json` and say why in the commit.

`test/store.test.mjs` runs the store helper against the stand-in relay in `modules/_template/web/dev/`.

## A module outside this repository

Copy `src/` and `build/` next to it and fix the relative paths.
The `_template` module imports from here too, so it builds only inside this repository.
