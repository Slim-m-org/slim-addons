# Module template

A copyable starter for a slim module. It builds as-is and ships two commands:

- `echo` - text in, text out (also wired as `/echo`).
- `scene` - an interactive counter you bump with a control or reset by tapping, wired as a launchable **app**. It shows the whole scene loop (initial frame, then `{action, state}` on each press or tap) in a few lines.

See the deployment's `docs/modules/building-modules.md` for the full contract.

## Layout

```
manifest.json     what slim installs: id, version, permissions, extension points, the pinned artifact
src/lib.rs        the ABI shim (alloc/run/memory). Rarely needs changing.
src/command.rs    your logic. This is the part you write.
Cargo.lock        pins the dependencies the wasm is built from. Commit it.
```

## Add a page of your own

`web/` is a starter for a module that opens its own page inside the app, such as a game or a board (slim's `web.app` capability).
The example is a reaction test that keeps your last tries privately and everyone's best time where all can see it.

```
web/src/page.html    the markup and styles
web/src/main.js      the example. Replace it with your app.
../../web-shared/src/slim-ui.css.js   the shared look: tokens and components that match the slim app. Use its `ui-` classes and variables
../../web-shared/src/store.js     keeps data on the Space's server: no database, account or key to set up
../../web-shared/src/leave.js     `leaveApp()` takes the person back to the chat. Put it behind a button if your page can fill the screen or grab the mouse
web/src/connect.js   opens the socket, and takes the seat back after a drop
web/dev/server.mjs   a stand-in for the slim server, for trying the page without a Space
web/build/build.mjs  bundles src/ into the one app.html a module ships, through ../../web-shared/build/page.mjs
```

```bash
cd web && npm ci && npm run dev
# open http://127.0.0.1:8787/launch?user=u1&name=Ada, and the same with another user and name
```

To ship it, add this to `manifest.json`, with `shared_data` only if members should see each other's data:

```json
"addon_api": 8,
"capabilities": ["command.register", "web.app"],
"web_app": { "title": "My Module", "shared_data": true }
```

`scripts/package-module.sh` builds the page and pins it into the manifest.
If your module never adds a page, delete `web/`.
The storage calls and limits are in slim-m's [web-app-storage.md](https://github.com/Slim-m-org/slim-m/blob/main/docs/modules/web-app-storage.md).

## Make it yours

1. Copy this directory to `modules/<your-id>/` and, in `manifest.json`, set `id`, `name`, `summary`, `description`, `author`, and `homepage`. The `id` is a lowercase-hyphen slug and is also the `/id` alias for an app launch.
2. Set the crate `name` in `Cargo.toml` (cosmetic - it only names the built .wasm).
   Then run `cargo test` once so `Cargo.lock` follows the rename, and commit it.
   CI builds with `--locked`, and the pinned wasm only rebuilds to the same bytes from a committed lock.
3. Write your commands in `src/command.rs`: add an arm to `apply` per command, and declare each as a `command` extension point in the manifest. Add `slash-command`, `code-block-runner`, or `app` extension points to surface them.
4. Grant your commands the right `permission` (declared in `permissions`); nobody holds a module's permission implicitly, so an admin grants it to a role.

## Build and publish

From the repo root:

```bash
scripts/package-module.sh modules/<your-id>
```

That builds the release wasm, copies it to `modules/<your-id>/<version>/module.wasm`, and pins its SHA-256 into the manifest. Then:

1. Add (or update) your module's row in `index.json`.
2. Commit the manifest, the versioned `.wasm`, and the index.
3. Serve the registry over HTTPS and point a deployment's Dock at it.

Bump `version` (in both `manifest.json` and `index.json`) for every change, even a manifest-only one: a deployment records a module's extension points at install time, so a version bump is what offers the upgrade.

## Test

Your logic is plain Rust, testable without any wasm:

```bash
cd modules/<your-id> && cargo test
```

The template's own tests are in `src/command.rs`.
