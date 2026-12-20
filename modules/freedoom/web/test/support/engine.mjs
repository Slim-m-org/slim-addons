// SPDX-License-Identifier: GPL-2.0-or-later
// Runs the committed engine wasm and data in node, the way the page does, so the tests play the real game.
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import vm from 'node:vm';
import { engineTimeOf } from '../../src/clock.js';
import { bootEngine } from '../../src/engine.js';
import { createSession } from '../../src/session.js';
import { engineArgs } from '../../src/wadscan.js';
import { parseWad, writeWad } from '../../tools/wad.mjs';

const here = (p) => new URL(p, import.meta.url);

globalThis.window = globalThis;
vm.runInThisContext(`${readFileSync(here('../../vendor/doom.js'), 'utf8')};globalThis.createDoom=createDoom;`);

export const wasm = inflateRawSync(readFileSync(here('../../vendor/doom.wasm.z')));
export const wad = inflateRawSync(readFileSync(here('../../data/freedoom1-e1.wad.z')));
export const KEYS = { up: 0xad, fire: 0xa3, use: 0xa2, left: 0xac, right: 0xae, f2: 0xbc, enter: 13, escape: 27, run: 0x80 + 0x36 };
export const GAMESTATE = { level: 0, intermission: 1, finale: 2 };

const silent = { sfxStart() {}, sfxParams() {}, sfxStop() {}, sfxPlaying: () => false };
export const quietAudio = { ...silent, attachMusic() {}, reset() {} };

/** The engine alone, ticking by `run(n)` at the clock the page uses. */
export async function boot({ warp = [1, 1], skill = 3, data = wad, file = 'freedoom1.wad', log, createDoom = globalThis.createDoom, extraArgs = [] } = {}) {
  const engine = await bootEngine({ createDoom, wasm, wad: data, file, args: [...engineArgs({ file, skill, warp }), ...extraArgs], freedoomNames: true, slim: silent, log });
  let n = 0;
  engine.run = (tics) => {
    for (let i = 0; i < tics; i++) engine.tick(engineTimeOf(++n));
  };
  return engine;
}

export const describe = (e) => Object.fromEntries(['gamestate', 'episode', 'map', 'tic', 'health', 'menu', 'levelStart', 'action', 'skill'].map((k) => [k, e.state(k)]));

/** The Freedoom data with every line of one level given one special, so walking or using anything starts it; `sector` aims them all at that one sector. */
export function dataWithSpecial(level, special, sector = -1) {
  const parsed = parseWad(wad);
  const at = parsed.lumps.findIndex((l) => l.name === level);
  const lines = Buffer.from(parsed.lumps[at + 2].data);
  for (let o = 0; o < lines.length; o += 14) {
    lines.writeUInt16LE(special, o + 6);
    lines.writeUInt16LE(sector < 0 ? 0 : 1, o + 8);
  }
  parsed.lumps[at + 2].data = lines;
  if (sector >= 0) {
    const sectors = Buffer.from(parsed.lumps[at + 8].data);
    for (let o = 0; o < sectors.length; o += 26) sectors.writeUInt16LE(o / 26 === sector ? 1 : 0, o + 24);
    parsed.lumps[at + 8].data = sectors;
  }
  return writeWad('IWAD', parsed.lumps);
}

/** The Freedoom data with every line of one level made a walk-over exit, to reach what follows it. */
export function dataWithExits(level) {
  const parsed = parseWad(wad);
  const at = parsed.lumps.findIndex((l) => l.name === level);
  const lines = Buffer.from(parsed.lumps[at + 2].data);
  for (let o = 0; o < lines.length; o += 14) lines.writeUInt16LE(52, o + 6);
  parsed.lumps[at + 2].data = lines;
  return writeWad('IWAD', parsed.lumps);
}

/** The real session with a clock and frame loop under the test's control. */
export function sessionRig(overrides = {}) {
  let callback = null;
  let now = 0;
  globalThis.requestAnimationFrame = (f) => {
    callback = f;
    return 1;
  };
  globalThis.cancelAnimationFrame = () => {
    callback = null;
  };
  performance.now = () => now;
  const calls = { started: [], levels: [], failures: [] };
  const saves = {
    async storeStart(entry) {
      calls.started.push(entry);
      return { ok: true };
    },
    async storeManual() {
      return { ok: true };
    },
    ...overrides.saves,
  };
  const session = createSession({
    audio: overrides.audio ?? quietAudio,
    video: { update() {}, present() {} },
    saves,
    hooks: { level: (e, m) => calls.levels.push([e, m]), fatal: (d) => calls.failures.push(d), ...overrides.hooks },
  });
  const frames = (n) => {
    for (let i = 0; i < n; i++) {
      now += 1000 / 60;
      callback?.(now);
    }
  };
  const start = (o = {}) => session.start({ createDoom: globalThis.createDoom, wasm, wad, file: 'freedoom1.wad', warp: [1, 1], skill: 3, bundled: true, ...o });
  return { session, frames, start, calls };
}
