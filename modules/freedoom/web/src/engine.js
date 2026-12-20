// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// The Doom engine compiled to wasm, behind the few calls the page needs.

export const GAMESTATE = { LEVEL: 0, INTERMISSION: 1, FINALE: 2, DEMOSCREEN: 3 };
const FIELD = { gamestate: 0, episode: 1, map: 2, tic: 3, health: 4, menu: 5, levelStart: 6, paused: 7, action: 8, userGame: 9, skill: 10, spanStart: 11, spanCount: 12, spanStride: 13, angle: 14, message: 15, flickers: 16, targets: 17, leveltime: 18 };

function cString(heap, ptr) {
  let end = ptr;
  while (heap[end]) end++;
  return new TextDecoder().decode(heap.subarray(ptr, end));
}

/**
 * @param {{ createDoom: any, wasm: any, wad: any, file: string, args: string[], freedoomNames: boolean, slim: any, log?: (line: string) => void }} options
 * `slim` is what the engine calls back for sound; `log` gets each line the engine prints. */
export async function bootEngine({ createDoom, wasm, wad, file, args, freedoomNames, slim, log = () => {} }) {
  const lines = [];
  const print = (text) => {
    lines.push(text);
    if (lines.length > 40) lines.shift();
    log(text);
  };
  /** @type {any} */
  const mod = await createDoom({ wasmBinary: wasm, noInitialRun: true, print, printErr: print, slim });
  mod.FS.writeFile(`/${file}`, wad);
  mod._slim_set_time(1000);
  mod._slim_names(freedoomNames ? 1 : 0);
  let dead = null;
  let fill = null;
  let heights = null;

  const lastError = () => {
    try {
      return cString(mod.HEAPU8, mod._slim_last_error()).trim();
    } catch {
      return '';
    }
  };

  // An engine that stopped on its own error has said so; a trap without one is a crash, not whatever it printed last.
  const whyStopped = (e) => {
    const said = lastError();
    if (said) return { reason: said, exit: false };
    if (e?.name === 'ExitStatus') return { reason: 'The game ended.', exit: e.status === 0 };
    return { reason: `The game crashed (${String(e?.message ?? e).slice(0, 100)}).`, exit: false };
  };

  // The engine leaves through exit(), which reaches here as an exception; the error it printed is the reason.
  const guard = (fn) => (...a) => {
    if (dead) return undefined;
    try {
      return fn(...a);
    } catch (e) {
      dead = whyStopped(e);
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
    /** The numbers a player brings into the level that just started: health, armour, weapons, ammo. */
    carry() {
      const ptr = mod._slim_carry();
      return Array.from(new Int32Array(mod.HEAPU8.buffer, ptr, mod._slim_carry_size()));
    },
    applyCarry: guard((numbers) => {
      const ptr = mod._malloc(numbers.length * 4);
      new Int32Array(mod.HEAPU8.buffer, ptr, numbers.length).set(numbers);
      mod._slim_apply_carry(ptr);
      mod._free(ptr);
    }),
    saveVersion: () => mod._slim_save_version(),
    state: (name) => (dead ? -1 : mod._slim_state(FIELD[name])),
    volumes: guard((sfx, music) => mod._slim_volumes(sfx, music)),
    newGame: guard((skill, episode, map) => mod._slim_new_game(skill, episode, map)),
    saveToSlot: guard((slot) => mod._slim_save(slot)),
    /** The floor and ceiling height of every sector, as pairs, to see what is moving. */
    sectorHeights() {
      const count = mod._slim_sector_count();
      if (heights?.count !== count) {
        if (heights) mod._free(heights.ptr);
        heights = { count, ptr: mod._malloc(count * 8) };
      }
      mod._slim_sector_heights(heights.ptr);
      return new Int32Array(mod.HEAPU8.buffer, heights.ptr, count * 2).slice();
    },
    /** Takes all the player's health at once, for tests of what a dead player can do. */
    kill: guard(() => mod._slim_kill()),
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
