// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// Reads the engine's own tables (sprites, states, things, sounds) so the data trim follows the code.
import { readFileSync } from 'node:fs';

const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

export function loadTables(srcDir) {
  const info = readFileSync(`${srcDir}/info.c`, 'latin1');
  const sprnames = [...info.slice(info.indexOf('sprnames[]'), info.indexOf('};', info.indexOf('sprnames[]'))).matchAll(/"([A-Z0-9]{4})"/g)].map((m) => m[1]);

  const stateBody = info.slice(info.indexOf('states[NUMSTATES]'), info.indexOf('mobjinfo_t mobjinfo'));
  const states = [];
  for (const line of stateBody.split('\n')) {
    const m = /\{(SPR_\w+),\s*(\d+),\s*-?\d+,\s*\{(\w+)\},\s*(\w+),.*\/\/\s*(S_\w+)/.exec(line);
    if (m) states.push({ sprite: m[1].slice(4), action: m[3], next: m[4], name: m[5] });
  }
  const stateIndex = new Map(states.map((s, i) => [s.name, i]));

  const mobjBody = info.slice(info.indexOf('mobjinfo[NUMMOBJTYPES]'));
  const mobjs = [];
  for (const block of mobjBody.split(/\n\s*\{\s*\/\/\s*(?=MT_)/).slice(1)) {
    const name = /^(MT_\w+)/.exec(block)[1];
    const fields = [...block.matchAll(/^\s*([^\n]*?),?\s*\/\/\s*(\w+)\s*$/gm)].map((m) => [m[2], m[1].trim()]);
    const f = Object.fromEntries(fields);
    mobjs.push({
      name,
      doomednum: Number.parseInt(f.doomednum, 10),
      states: ['spawnstate', 'seestate', 'painstate', 'meleestate', 'missilestate', 'deathstate', 'xdeathstate', 'raisestate'].map((k) => f[k]).filter((v) => v && stateIndex.has(v)),
      sounds: ['seesound', 'attacksound', 'painsound', 'deathsound', 'activesound'].map((k) => f[k]).filter((v) => v && v.startsWith('sfx_') && v !== 'sfx_None').map((v) => v.slice(4)),
    });
  }

  const items = readFileSync(`${srcDir}/d_items.c`, 'latin1');
  const weaponNames = ['fist', 'pistol', 'shotgun', 'chaingun', 'missile', 'plasma', 'bfg', 'chainsaw', 'supershotgun'];
  const weapons = [...items.matchAll(/\{\s*(?:\/\/[^\n]*\n\s*)?am_\w+,\s*(S_\w+),\s*(S_\w+),\s*(S_\w+),\s*(S_\w+),\s*(S_\w+)\s*\}/g)]
    .map((m, i) => ({ name: weaponNames[i], states: m.slice(1).filter((x) => x !== 'S_NULL') }));

  const sounds = readFileSync(`${srcDir}/sounds.c`, 'latin1');
  const sfx = [];
  for (const m of sounds.matchAll(/SOUND(_LINK)?\("(\w+)",\s*\d+(?:,\s*sfx_(\w+))?/g)) sfx.push({ name: m[2], link: m[3] ?? null });

  const spec = strip(readFileSync(`${srcDir}/p_spec.c`, 'latin1'));
  const animations = [...spec.matchAll(/\{(true|false),\s*"(\w+)",\s*"(\w+)",\s*\d+\}/g)].map((m) => ({ texture: m[1] === 'true', end: m[2], start: m[3] }));

  const sw = strip(readFileSync(`${srcDir}/p_switch.c`, 'latin1'));
  const switches = [...sw.matchAll(/\{"(\w+)",\s*"(\w+)",\s*\d\}/g)].flatMap((m) => [m[1], m[2]]);

  return { sprnames, states, stateIndex, mobjs, weapons, sfx, animations, switches };
}

// Everything these things, and the things they spawn, can draw.
export function spritesFor(tables, thingNumbers, alwaysTypes, weaponNames) {
  const { states, stateIndex, mobjs, weapons } = tables;
  const spawned = {
    A_TroopAttack: 'MT_TROOPSHOT', A_HeadAttack: 'MT_HEADSHOT', A_BruisAttack: 'MT_BRUISERSHOT', A_BspiAttack: 'MT_ARACHPLAZ',
    A_SkelMissile: 'MT_TRACER', A_Tracer: 'MT_SMOKE', A_FatAttack1: 'MT_FATSHOT', A_FatAttack2: 'MT_FATSHOT', A_FatAttack3: 'MT_FATSHOT',
    A_PainAttack: 'MT_SKULL', A_PainDie: 'MT_SKULL', A_VileTarget: 'MT_FIRE', A_StartFire: 'MT_FIRE', A_FireMissile: 'MT_ROCKET',
    A_FirePlasma: 'MT_PLASMA', A_FireBFG: 'MT_BFG', A_BFGSpray: 'MT_EXTRABFG', A_CyberAttack: 'MT_ROCKET',
  };
  const mobjByName = new Map(mobjs.map((m) => [m.name, m]));
  const seenStates = new Set();
  const seenMobjs = new Set();
  const sprites = new Set();

  const walk = (stateName) => {
    for (let name = stateName; name && name !== 'S_NULL' && !seenStates.has(name); name = states[stateIndex.get(name)].next) {
      seenStates.add(name);
      const st = states[stateIndex.get(name)];
      sprites.add(st.sprite);
      if (spawned[st.action]) addMobj(mobjByName.get(spawned[st.action]));
    }
  };
  const addMobj = (m) => {
    if (!m || seenMobjs.has(m.name)) return;
    seenMobjs.add(m.name);
    m.states.forEach(walk);
  };
  for (const n of thingNumbers) addMobj(mobjs.find((m) => m.doomednum === n));
  for (const n of alwaysTypes) addMobj(mobjByName.get(n));
  for (const w of weapons.filter((x) => weaponNames.includes(x.name))) w.states.forEach(walk);
  return { sprites, mobjTypes: seenMobjs };
}
