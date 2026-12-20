// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// One running game: the engine, its tic clock, and the saves it makes.

import { createClock, engineTimeOf } from './clock.js';
import { GAMESTATE, bootEngine } from './engine.js';
import { engineArgs } from './wadscan.js';
import { sfxBridge } from './sfxbridge.js';

const MANUAL_SLOT = 1;
const SETTLE_TICS = 3;
const LOAD_TICS = 6;

export function createSession({ audio, video, saves, hooks }) {
  const clock = createClock();
  let engine = null;
  let running = false;
  let raf = 0;
  let freedoom = true;
  let levelKey = 0;
  let pendingSave = null;

  const paint = () => {
    video.update({ buffer: engine.heap.buffer }, engine.screenPtr);
    video.present();
  };

  const levelKeyNow = () => engine.state('episode') * 100 + engine.state('map');

  function checkDead() {
    if (!engine?.dead) return false;
    running = false;
    cancelAnimationFrame(raf);
    hooks.fatal(engine.dead, engine.tail());
    return true;
  }

  /** What is needed to come back to the start of this level: where it is, the skill, and what the player carries. */
  function startEntry() {
    const episode = engine.state('episode');
    const map = engine.state('map');
    return { skill: engine.state('skill'), episode, map, carry: engine.carry(), label: `E${episode}M${map}` };
  }

  const spanNow = () => ({ start: engine.state('spanStart'), count: engine.state('spanCount'), stride: engine.state('spanStride') });

  function watchLevel() {
    if (engine.state('gamestate') !== GAMESTATE.LEVEL) return;
    const tic = engine.state('tic');
    if (pendingSave && engine.state('action') === 0 && tic >= pendingSave.tic + 2) {
      const done = pendingSave;
      pendingSave = null;
      const bytes = engine.readFile(engine.savePath(done.slot));
      if (bytes) saves.storeManual(bytes, done.label, spanNow(), { replace: done.replace }).then(done.then);
      else done.then({ ok: false, reason: 'The game did not make a save file. Try again.' });
    }
    if (levelKeyNow() !== levelKey && tic - engine.state('levelStart') >= SETTLE_TICS) {
      levelKey = levelKeyNow();
      hooks.level(engine.state('episode'), engine.state('map'));
      if (freedoom) {
        const entry = startEntry();
        saves.storeStart(entry).then((r) => hooks.autosaved?.(r, entry));
      }
    }
  }

  /** True when the save was started, otherwise the sentence that says why not. */
  function requestSave(slot, label, then, replace = false) {
    if (engine.state('gamestate') !== GAMESTATE.LEVEL || pendingSave) return 'Nothing to save right now.';
    if (engine.state('health') <= 0) return 'You cannot save while you are dead. Load a save or start the level again.';
    engine.removeFile(engine.savePath(slot));
    engine.saveToSlot(slot);
    pendingSave = { slot, label, replace, tic: engine.state('tic'), then: then ?? (() => {}) };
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

  function settleLevel() {
    for (let i = 0; i < LOAD_TICS && engine.state('gamestate') !== GAMESTATE.LEVEL; i++) api.step(1);
  }

  /** The level just loaded is the one the person already reached, so it needs no new level-start save. */
  function adoptLevel() {
    levelKey = levelKeyNow();
  }

  const api = {
    get engine() {
      return engine;
    },
    get running() {
      return running;
    },
    /** `resume` is a level-start entry, `load` the bytes of a save of your own; `hidden()` is asked once the engine is up, since the tab can change while it loads. */
    async start({ createDoom, wasm, wad, file, warp, skill, bundled, load, resume, hidden = () => false }) {
      freedoom = bundled;
      levelKey = 0;
      pendingSave = null;
      audio.reset();
      const slim = sfxBridge(audio, () => engine.heap);
      engine = await bootEngine({ createDoom, wasm, wad, file, args: engineArgs({ file, skill, warp }), freedoomNames: bundled, slim });
      if (checkDead()) return false;
      audio.attachMusic((frames) => (engine ? engine.music(frames) : new Int16Array(frames * 2)));
      engine.volumes(127, 127);
      if (load) api.load(load);
      else if (resume) api.restoreStart(resume, { fresh: true });
      if (checkDead()) return false;
      if (!hidden()) api.resume();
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
      for (let i = 0; i < n; i++) engine.tick(engineTimeOf(clock.take()));
      checkDead();
      if (engine) paint();
    },
    saveManual: (label, then, replace = false) => requestSave(MANUAL_SLOT, label, then, replace),
    load(bytes) {
      engine.writeFile(engine.savePath(MANUAL_SLOT), bytes);
      engine.loadFromSlot(MANUAL_SLOT);
      api.step(2);
      adoptLevel();
    },
    /** Starts the level of a level-start entry again, with what the player carried into it; `fresh` when the engine has only just loaded that level. */
    restoreStart(entry, { fresh = false } = {}) {
      if (!fresh) {
        engine.newGame(entry.skill, entry.episode, entry.map);
        api.step(2);
      }
      settleLevel();
      engine.applyCarry(entry.carry);
      adoptLevel();
    },
    newGame(skill, episode, map) {
      levelKey = 0;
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
