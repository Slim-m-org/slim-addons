# Freedoom

The Doom engine in a page, with the free Freedoom levels, as a slim-m web app module.
The page runs the engine (doomgeneric, a GPL port of the 1997 source release, as compiled to WebAssembly) on each person's device.
Nothing of id Software's game data is in it.

This module, page included, is licensed under the GPL, version 2 or later (`LICENSE`).
`NOTICE` lists each part, its licence and where its source is.

## Contents

- `manifest.json` and `play.json` describe the module and its launch card.
- `src/` is the small Rust wasm that draws the launch card (`cover`).
- `engine/` is the engine: its C sources, our additions (`engine/slim`), and `build.sh`, which builds it in a pinned emscripten image.
- `web/` is the page: `src/`, `build/build.mjs`, `dev/` (a stand-in for the relay), `tools/` (the data trim) and tests.
- `licenses/` holds the licence texts of the parts.

## The page

One `app.html` of 5.57 MB (5.3 MiB), in a sandboxed frame or a native web view with no network except the relay's socket.

| Part | Size |
| --- | --- |
| Freedoom data, trimmed, deflated, base64 | 5.18 MB |
| Engine wasm, deflated, base64 | 0.25 MB |
| Engine glue (emscripten) | 0.05 MB |
| Page code, markup and licence texts | 0.09 MB |

Why this engine: doomgeneric asks for almost nothing of the platform (a clock, a key queue, a frame), runs one tic at a time under the page's control, has no threads or SDL, and keeps Chocolate Doom's network and save code, which co-op will need.
cloudflare/doom-wasm is a good port, but it needs SDL2 and its main loop, which cannot be paused or stepped from the page.

### The data

`web/tools/trim-wad.mjs` reads Freedoom 0.13.0's `freedoom1.wad` and keeps the nine levels of episode 1.
It then keeps only what they use: textures and patches named in their sidedefs and the animated and switch groups, flats, the sprites of every thing placed (followed through the engine's own state tables), sounds not tied to monsters that never appear, and the music of those levels.
It leaves out demos, the other episodes and their screens, the help pages and the PC speaker sounds, and zeroes each level's REJECT table (monsters still see you: it only drops a speed up).
`web/data/lumps.json` lists the name, size and SHA-256 of every lump kept, and `web/test/data.test.mjs` checks the page against it.

Freedoom's DeHackEd patch is not applied: the engine here has no DeHackEd reader. Its level names are built in. A few gun flashes are not full bright.

### Your own WAD

"Load your own WAD" reads a file with a file picker into the page's memory.
It is checked for a directory and a level, handed to the engine under the name the engine expects (`doom.wad`, `doom2.wad`, ...), and never stored or sent.
The page says so, and says that it is asked again next time.

### Saves

The relay keeps one value of at most 2048 bytes for each person (`save` and `load`), and a store of 2048 byte values, 64 keys and 64 KiB in all (`store`).
A savegame of the engine is a few tens of KiB, which does not fit the first, so:

- settings and the level reached go in the one value (about 120 bytes);
- the engine's save file is deflated, cut into 1500 byte pieces, written as base64 to the store, and read back with a checksum. There are two slots, one made at the start of each level and one by the person, with at most 15 pieces each (22 KB deflated), so both fit in the 64 KiB the store allows; an engine save of the first level is 61 KB raw and 12 KB deflated.

A server without the store, or a page with no relay, plays without saves and says so.
Saves belong to the bundled Freedoom data only.

## Build

```bash
cd web && npm ci && node build/build.mjs          # no docker: embeds the committed wasm and data
engine/build.sh                                   # needs docker; writes web/vendor/doom.js and doom.wasm
node web/tools/pack.mjs path/to/freedoom1.wad     # re-trims the data and writes web/data and web/vendor/*.z
```

`scripts/package-module.sh modules/freedoom` builds the cover wasm and the page and pins both in the manifest.

## Test

```bash
cd web && npm test                                # unit tests, and the checks on the packaged page
~/.slimm-scratch/tools/gpu.sh node test/e2e/play.mjs    # drives the page in headless Chrome, under the relay's real page policy
```

## Not done yet

- Co-op over the relay. The engine keeps Chocolate Doom's lockstep hooks (`d_loop.c`, the `NET_CL_*` stubs in `dummy.c`), so the plan is the host as arbiter, each page sending its inputs for a tic in one small frame under the 4096 byte and 60 per second limits, and a notice naming whoever is holding the others up. None of it is written, which is why `max_players` is 1.
- Real phones and the native web views (WebView2, WebKitGTK) are untested. Everything here was run in headless Chrome under the relay's page policy.
- Freedoom's DeHackEd fixes (full bright gun flashes, the super shotgun timing) are not applied.
- Brotli would take the data from 3.9 MB to about 3.1 MB, but it needs a decoder in the page.
