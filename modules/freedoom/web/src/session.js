// SPDX-License-Identifier: GPL-2.0-or-later
// One running game: the engine, its tic clock, and the saves it writes at the start of each level.

import { createClock, engineTimeOf } from './clock.js';
import { GAMESTATE, bootEngine } from './engine.js';
import { engineArgs } from './wadscan.js';
import { sfxBridge } from './sfxbridge.js';

const AUTOSAVE_SLOT = 0;
const MANUAL_SLOT = 1;
const SETTLE_TICS = 3;

export function createSession({ audio, video, saves, hooks }) {
  const clock = createClock();
  let engine = null;
  let running = false;
  let raf = 0;
  let freedoom = true;
  let levelKey = 0;
  let pendingSave = null;
  let loadedFromSave = false;

  const paint = () => {
    video.update({ buffer: engine.heap.buffer }, engine.screenPtr);
    video.present();
  };

  const runTics = (n) => {
    for (let i = 0; i < n; i++) engine.tick(engineTimeOf(clock.take()));
  };

  function checkDead() {
    if (!engine?.dead) return false;
    running = false;
    cancelAnimationFrame(raf);
    hooks.fatal(engine.dead, engine.tail());
    return true;
  }

  function watchLevel() {
    if (engine.state('gamestate') !== GAMESTATE.LEVEL) return;
    const tic = engine.state('tic');
    const key = engine.state('episode') * 100 + engine.state('map');
    if (pendingSave && engine.state('action') === 0 && tic >= pendingSave.tic + 2) {
      const done = pendingSave;
      pendingSave = null;
      const bytes = engine.readFile(engine.savePath(done.slot));
      if (bytes) saves.store(done.slot, bytes, done.label).then(done.then);
    }
    if (key !== levelKey && tic - engine.state('levelStart') >= SETTLE_TICS) {
      levelKey = key;
      hooks.level(engine.state('episode'), engine.state('map'));
      if (freedoom && !pendingSave && !loadedFromSave) requestSave(AUTOSAVE_SLOT, `E${engine.state('episode')}M${engine.state('map')}`, null);
      loadedFromSave = false;
    }
  }

  function requestSave(slot, label, then) {
    if (engine.state('gamestate') !== GAMESTATE.LEVEL || pendingSave) return false;
    engine.saveToSlot(slot);
    pendingSave = { slot, label, tic: engine.state('tic'), then: then ?? (() => {}) };
    return true;
  }

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const due = clock.due(now);
    for (const ms of due) engine.tick(ms);
    if (due.length) {
      if (checkDead()) return;
      paint();
      watchLevel();
    }
  }

  const api = {
    get engine() {
      return engine;
    },
    get running() {
      return running;
    },
    async start({ createDoom, wasm, wad, file, warp, skill, bundled, load }) {
      freedoom = bundled;
      levelKey = 0;
      pendingSave = null;
      loadedFromSave = false;
      const slim = sfxBridge(audio, () => engine.heap);
      engine = await bootEngine({ createDoom, wasm, wad, file, args: engineArgs({ file, skill, warp }), freedoomNames: bundled, slim });
      if (checkDead()) return false;
      audio.attachMusic((frames) => engine.music(frames));
      engine.volumes(127, 127);
      if (load) {
        engine.writeFile(engine.savePath(MANUAL_SLOT), load);
        engine.loadFromSlot(MANUAL_SLOT);
        loadedFromSave = true;
      }
      clock.restart(performance.now());
      api.resume();
      return true;
    },
    resume() {
      if (!engine || running) return;
      running = true;
      clock.restart(performance.now());
      raf = requestAnimationFrame(frame);
    },
    pause() {
      running = false;
      cancelAnimationFrame(raf);
    },
    stop() {
      api.pause();
      engine = null;
    },
    /** Runs the next `n` tics now, for work that only the engine's own tick carries out, such as a save. */
    step(n = 1) {
      if (!engine) return;
      runTics(n);
      checkDead();
      if (engine) paint();
    },
    saveManual: (label, then) => requestSave(MANUAL_SLOT, label, then),
    load(bytes) {
      engine.writeFile(engine.savePath(MANUAL_SLOT), bytes);
      engine.loadFromSlot(MANUAL_SLOT);
      loadedFromSave = true;
      api.step(2);
    },
    newGame(skill, episode, map) {
      engine.newGame(skill, episode, map);
      api.step(2);
    },
    finishSaves() {
      for (let i = 0; i < 4 && pendingSave; i++) {
        api.step(1);
        watchLevel();
      }
    },
  };
  return api;
}
