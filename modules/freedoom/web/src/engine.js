// SPDX-License-Identifier: GPL-2.0-or-later
// The Doom engine compiled to wasm, behind the few calls the page needs.

export const GAMESTATE = { LEVEL: 0, INTERMISSION: 1, FINALE: 2, DEMOSCREEN: 3 };
const FIELD = { gamestate: 0, episode: 1, map: 2, tic: 3, health: 4, menu: 5, levelStart: 6, paused: 7, action: 8, userGame: 9 };

function cString(heap, ptr) {
  let end = ptr;
  while (heap[end]) end++;
  return new TextDecoder().decode(heap.subarray(ptr, end));
}

/** `slim` is what the engine calls back for sound; `log` gets each line the engine prints. */
export async function bootEngine({ createDoom, wasm, wad, file, args, freedoomNames, slim, log = () => {} }) {
  const lines = [];
  const print = (text) => {
    lines.push(text);
    if (lines.length > 40) lines.shift();
    log(text);
  };
  const mod = await createDoom({ wasmBinary: wasm, noInitialRun: true, print, printErr: print, slim });
  mod.FS.writeFile(`/${file}`, wad);
  mod._slim_set_time(1000);
  mod._slim_names(freedoomNames ? 1 : 0);
  let dead = null;
  let fill = null;

  const guard = (fn) => (...a) => {
    if (dead) return undefined;
    try {
      return fn(...a);
    } catch (e) {
      const said = lines.filter((l) => /error|^I_Error|Z_Malloc|W_|R_/i.test(l)).at(-1) ?? lines.at(-1) ?? String(e?.message ?? e);
      dead = { reason: said, exit: e?.name === 'ExitStatus' };
      return undefined;
    }
  };

  guard(() => mod.callMain(args.slice(1)))();

  const api = {
    get dead() {
      return dead;
    },
    get heap() {
      return mod.HEAPU8;
    },
    get screenPtr() {
      return mod._slim_screen();
    },
    tick: guard((ms) => {
      mod._slim_set_time(ms);
      mod._slim_tick();
    }),
    key: guard((down, code) => mod._slim_key(down ? 1 : 0, code)),
    mouse: guard((dx) => mod._slim_mouse(dx)),
    weapon: guard((dir) => mod._slim_weapon(dir)),
    state: (name) => (dead ? -1 : mod._slim_state(FIELD[name])),
    volumes: guard((sfx, music) => mod._slim_volumes(sfx, music)),
    newGame: guard((skill, episode, map) => mod._slim_new_game(skill, episode, map)),
    saveToSlot: guard((slot) => mod._slim_save(slot)),
    loadFromSlot: guard((slot) => mod._slim_load(slot)),
    savePath: (slot) => cString(mod.HEAPU8, mod._slim_save_path(slot)),
    readFile(path) {
      try {
        return mod.FS.readFile(path);
      } catch {
        return null;
      }
    },
    writeFile: (path, bytes) => mod.FS.writeFile(path, bytes),
    removeFile(path) {
      try {
        mod.FS.unlink(path);
      } catch {
        // nothing to remove
      }
    },
    /** The next `frames` stereo frames of the engine's music chip, as signed 16 bit pairs. */
    music(frames) {
      if (dead) return new Int16Array(frames * 2);
      if (!fill || fill.frames < frames) {
        if (fill) mod._free(fill.ptr);
        fill = { frames, ptr: mod._malloc(frames * 4) };
      }
      mod._slim_opl_fill(fill.ptr, frames);
      return new Int16Array(mod.HEAPU8.buffer, fill.ptr, frames * 2);
    },
    tail: () => lines.slice(-8),
  };
  return api;
}
