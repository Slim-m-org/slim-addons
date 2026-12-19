// SPDX-License-Identifier: MIT
import type { BirdLook } from './types.ts';
import { look, P } from './looks-util.ts';

const W = '#f6f4ee';
const K = '#1c1c20';

export const CRAG: Record<string, BirdLook> = {
  peregrine: look('raptor', 'perch', 0.5, P('#5d6672', '#efe9e0', '#3a414a', '#555d68', '#3a3d42'), {
    marks: [{ k: 'cheek', c: W }, { k: 'mask', c: '#2a2e34' }, { k: 'lore', c: '#e8c040' }, { k: 'tailband', c: '#2a2e34' }], pattern: { kind: 'bars', c: '#4a4f58', where: 'belly' }, tail: { c: '#555d68', tip: 'round' }, legs: { c: '#e3c53a' }, bellyLine: 0.45,
  }, { bl: 30, bh: 19, hr: 12, beakLen: 12, beakDepth: 10 }),
  puffin: look('auk', 'stand', 0.15, P('#1f2024', '#f6f4ee', '#1f2024', '#1f2024', '#e8582a'), {
    marks: [{ k: 'facedisc', c: '#e6e4de' }, { k: 'eyering', c: '#e8582a' }, { k: 'lore', c: '#8aa4b4' }], legs: { c: '#e8582a' }, bellyLine: 0.5,
  }, { beakLen: 17, beakDepth: 20, hr: 11 }, { kind: 'cone', tip: '#e8a82a', c2: '#e8582a' }),
  gannet: look('gull', 'fly', 0.8, P('#f8f8f6', '#f8f8f6', '#f0d078', '#f8f8f6', '#a8b4bc'), {
    wingtip: '#1f2022', tail: { c: '#f8f8f6', tip: 'point' }, legs: { c: '#3a3a3e' }, bellyLine: 0.5,
  }, { span: 100, chord: 16, sweep: 0.55, beakLen: 24, beakDepth: 9, bl: 34, bh: 14, tl: 22 }, { kind: 'dagger' }),
  raven: look('corvid', 'stand', 0.75, P('#1a1a1e', '#1f1f24', '#1a1a1e', '#1a1a1e', '#1a1a1e'), {
    crest: { kind: 'ruff', c: '#1a1a1e' }, tail: { c: '#1a1a1e', tip: 'point' }, legs: { c: '#2a2a2e' }, bellyLine: 0.3,
  }, { bl: 36, bh: 20, hr: 14, beakLen: 26, beakDepth: 15, tl: 44, lg: 28, tilt: 22 }),
  chough: look('corvid', 'stand', 0.4, P('#1a1a22', '#20202a', '#1a1a22', '#1a1a22', '#d8402a'), {
    tail: { c: '#1a1a22', tip: 'square' }, legs: { c: '#d8402a' }, bellyLine: 0.3,
  }, { bl: 28, bh: 16, hr: 11.5, beakLen: 21, beakDepth: 6.5, tl: 32, lg: 22 }, { kind: 'curved' }),
  swift: look('swift', 'fly', 0.2, P('#3a3a40', '#46464c', '#3a3a40', '#33333a', '#1f1f22'), {
    marks: [{ k: 'bib', c: '#e8e4dc' }], tail: { c: '#33333a', tip: 'fork' }, bellyLine: 0.5, legs: { c: '#3a3a3e' },
  }),
  'house-martin': look('swift', 'fly', 0.12, P('#233a66', '#f6f4ee', '#233a66', '#1f2a44', '#1f1f22'), {
    marks: [{ k: 'rump', c: W }], tail: { c: '#1f2a44', tip: 'fork' }, bellyLine: 0.5, legs: { c: W },
  }, { span: 62, chord: 13, bl: 20, bh: 10 }),
  'rock-dove': look('pigeon', 'stand', 0.45, P('#8e98a6', '#a0aab6', '#6a7482', '#8a94a2', '#4a4a4a'), {
    neck: '#5e8a86', marks: [{ k: 'wingbar', c: K }, { k: 'rump', c: W }, { k: 'tailband', c: K }, { k: 'eyering', c: '#e8802a' }], legs: { c: '#c8606a' }, tail: { c: '#6a7482', tip: 'round' }, bellyLine: 0.5, eye: '#e8802a',
  }, { bl: 27, bh: 17 }),
  fulmar: look('gull', 'swim', 0.5, P('#a8b0b8', '#f6f4ee', '#f6f4ee', '#98a2ac', '#c8c8a8'), {
    neck: '#f6f4ee', legs: { c: '#8a8a7a' }, tail: { c: '#a8b0b8', tip: 'square' }, bellyLine: 0.4, eye: '#1d1d20',
  }, { bl: 32, bh: 16, hr: 11, beakLen: 13, beakDepth: 8 }, { kind: 'hook' }),
  kittiwake: look('gull', 'fly', 0.35, P('#9aa4ae', '#f8f8f6', '#f8f8f6', '#9aa4ae', '#e8cc40'), {
    wingtip: '#1a1a1e', tail: { c: '#f8f8f6', tip: 'square' }, legs: { c: '#26262a' }, bellyLine: 0.5,
  }, { span: 80, chord: 15, beakLen: 13 }),
  'golden-eagle': look('raptor', 'perch', 1, P('#5a4430', '#6a5038', '#b58a4a', '#4e3a28', '#3a3a3a'), {
    marks: [{ k: 'lore', c: '#e0b83a' }, { k: 'patch', c: '#8a6a40' }], tail: { c: '#4a3828', tip: 'round' }, legs: { c: '#c8a860' }, bellyLine: 0.4, eye: '#7a4a1a', wingtip: '#2e2418',
  }, { bl: 36, bh: 22, hr: 13.5, beakLen: 16, beakDepth: 12.5, tl: 40, tw: 16 }),
  lammergeier: look('raptor', 'stand', 1, P('#4a4e56', '#d49050', '#efe0c8', '#3e424a', '#6a6a6a'), {
    marks: [{ k: 'mask', c: K }, { k: 'bib', c: K }, { k: 'eyering', c: '#d8402a' }], tail: { c: '#4a4e56', tip: 'point' }, legs: { c: '#8a8a8a' }, bellyLine: 0.5, eye: '#f0e8d0',
  }, { bl: 36, bh: 20, tl: 46, tilt: 34, hr: 11.5, beakLen: 13, beakDepth: 10 }),
  wallcreeper: look('nuthatch', 'cling', 0.1, P('#8a929c', '#4a4e56', '#8a929c', '#2a2c32', '#2a2a2e'), {
    marks: [{ k: 'patch', c: '#d4303a' }, { k: 'bib', c: '#2a2a2e' }], tail: { c: '#2a2a2e', tip: 'round', len: 0.9 }, legs: { c: '#2a2a2e' }, bellyLine: 0.4,
  }, { bl: 19, bh: 11, beakLen: 23, beakDepth: 4, wl: 22 }, { kind: 'curved' }),
  oystercatcher: look('plover', 'stand', 0.45, P('#1b1b1f', '#f6f4ee', '#1b1b1f', '#1b1b1f', '#e8501e'), {
    marks: [{ k: 'eyering', c: '#e8301e' }, { k: 'wingbar', c: W }], legs: { c: '#d8707a' }, tail: { c: K, tip: 'square' }, bellyLine: 0.5,
  }, { hr: 10, bl: 24, beakLen: 22, beakDepth: 6, lg: 30 }, { kind: 'dagger' }),
  cormorant: look('cormorant', 'stand', 0.8, P('#2a3036', '#2f353b', '#1f2428', '#3a4048', '#7a7a7a'), {
    marks: [{ k: 'lore', c: '#e8c838' }, { k: 'bib', c: W }], pattern: { kind: 'scales', c: '#14181c', where: 'back' }, legs: { c: '#2a2a2e' }, tail: { c: '#1f2428', tip: 'round' }, bellyLine: 0.4,
  }, { tilt: 38 }),
  guillemot: look('auk', 'stand', 0.3, P('#3e3430', '#f6f4ee', '#3e3430', '#3e3430', '#222226'), {
    marks: [{ k: 'wingbar', c: W }], pattern: { kind: 'streaks', c: '#3e3430', where: 'belly' }, legs: { c: '#4a4a4a' }, bellyLine: 0.5,
  }, { beakLen: 16, beakDepth: 7, nk: 8 }),
  razorbill: look('auk', 'stand', 0.3, P('#1b1b1f', '#f6f4ee', '#1b1b1f', '#1b1b1f', '#1b1b1f'), {
    marks: [{ k: 'stripe', c: W }], legs: { c: '#3a3a3e' }, tail: { c: K, tip: 'point', len: 1.6 }, bellyLine: 0.5,
  }, { beakLen: 13, beakDepth: 14 }, { kind: 'cone', tip: W }),
  'black-redstart': look('sparrow', 'perch', 0.08, P('#2d2d32', '#4a4a52', '#222226', '#2d2d32', '#26262a'), {
    marks: [{ k: 'patch', c: '#e8e6e0' }, { k: 'rump', c: '#d4602a' }], tail: { c: '#d4602a', tip: 'square' }, legs: { c: '#26262a' }, bellyLine: 0.5,
  }, { tl: 26 }),
  'alpine-swift': look('swift', 'fly', 0.45, P('#7a6e60', '#f6f4ee', '#7a6e60', '#6e6256', '#1f1f22'), {
    marks: [{ k: 'breastband', c: '#7a6e60' }], tail: { c: '#6e6256', tip: 'fork' }, bellyLine: 0.5, legs: { c: '#3a3a3e' },
  }, { span: 96, chord: 15, bl: 28, bh: 12 }),
  'eagle-owl': look('owl', 'perch', 1, P('#a87c4a', '#d49a58', '#a87c4a', '#946a3c', '#2a2a2a'), {
    marks: [{ k: 'facedisc', c: '#c8a060', c2: '#4a3220' }], crest: { kind: 'ear', c: '#3a2a1a' }, pattern: { kind: 'streaks', c: '#4a3220', where: 'all' }, legs: { c: '#c8a060' }, eye: '#e8801a', bellyLine: 0.4,
  }, { bl: 30, bh: 28, hr: 19, nk: 6, nka: 80, tl: 26 }),
  'snow-bunting': look('finch', 'perch', 0.12, P('#2a2a2e', '#f8f8f6', '#f8f8f6', '#f8f8f6', '#e8c040'), {
    wingtip: '#1f2024', tail: { c: W, tip: 'notch' }, legs: { c: '#2a2a2e' }, bellyLine: 0.5,
  }, { beakLen: 8 }),
  'rock-ptarmigan': look('grouse', 'stand', 0.3, P('#f8f8f6', '#f8f8f6', '#f8f8f6', '#f2f2ee', '#1b1b1d'), {
    marks: [{ k: 'eyeline', c: K }, { k: 'lore', c: '#d03a2a' }, { k: 'tailtip', c: W }], tail: { c: '#1f2024', tip: 'round' }, legs: { c: '#ebe9e2' }, bellyLine: 0.45,
  }),
  shag: look('cormorant', 'stand', 0.55, P('#24382f', '#2a4034', '#24382f', '#2a3f34', '#4a4a3a'), {
    marks: [{ k: 'lore', c: '#e8c838' }], crest: { kind: 'tuft', c: '#24382f' }, pattern: { kind: 'scales', c: '#14221b', where: 'back' }, legs: { c: '#2a2a2e' }, tail: { c: '#1f2e26', tip: 'round' }, bellyLine: 0.4, eye: '#5ab08a',
  }, { nk: 24, tilt: 36, bl: 30, beakLen: 14 }),
};
