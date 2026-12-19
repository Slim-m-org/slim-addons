// SPDX-License-Identifier: MIT
import type { BirdLook } from './types.ts';
import { look, P } from './looks-util.ts';

const W = '#f6f4ee';
const K = '#1c1c20';

export const HEATH: Record<string, BirdLook> = {
  skylark: look('lark', 'stand', 0.12, P('#9a7e58', '#eadcc0', '#9a7e58', '#8a6e48', '#8a7a68'), {
    marks: [{ k: 'stripe', c: '#efe3c8' }, { k: 'tailtip', c: W }], pattern: { kind: 'streaks', c: '#3f2f20', where: 'back' }, crest: { kind: 'tuft', c: '#9a7e58' }, legs: { c: '#b89a82' }, bellyLine: 0.4, tail: { c: '#5a4630', tip: 'notch' },
  }),
  lapwing: look('plover', 'stand', 0.35, P('#2f5a4a', '#f6f4ee', '#1b1b1f', '#2f5a4a', '#2a2a2e'), {
    marks: [{ k: 'breastband', c: K }, { k: 'cheek', c: W }, { k: 'undertail', c: '#d4743a' }], crest: { kind: 'plume', c: K }, legs: { c: '#c8706a' }, tail: { c: W, tip: 'square' }, bellyLine: 0.55,
  }, { hr: 10, bl: 23, bh: 15, lg: 26 }),
  'grey-partridge': look('grouse', 'stand', 0.3, P('#9a8a6a', '#b8b4ac', '#d49050', '#8a7a5a', '#9a9890'), {
    marks: [{ k: 'breastband', c: '#7a3a22' }, { k: 'flank', c: '#a05a32' }], pattern: { kind: 'bars', c: '#6a4a30', where: 'back' }, legs: { c: '#a8a8a0' }, tail: { c: '#a05a32', tip: 'round' }, bellyLine: 0.45,
  }),
  quail: look('grouse', 'stand', 0.1, P('#8a6a42', '#d8c29a', '#6a4a30', '#7a5a38', '#7a6a58'), {
    marks: [{ k: 'stripe', c: '#f2e6c8' }, { k: 'cheek', c: '#e6d2a8' }], pattern: { kind: 'streaks', c: '#f0e2b8', where: 'back' }, legs: { c: '#c8a890' }, tail: { c: '#6a5030', tip: 'round' }, bellyLine: 0.45,
  }, { bl: 20, bh: 15, hr: 8.5, tl: 8, beakLen: 6, lg: 12, tilt: 12 }),
  pheasant: look('turkey', 'stand', 0.7, P('#b5522a', '#a8421e', '#1f4a3a', '#a8743a', '#d0c8a0'), {
    marks: [{ k: 'lore', c: '#cc2a2a' }, { k: 'cheek', c: '#cc2a2a' }, { k: 'collar', c: W }, { k: 'rump', c: '#4a8a8a' }, { k: 'tailband', c: '#2a2a2a' }], pattern: { kind: 'scales', c: '#4a2a1a', where: 'back' }, tail: { c: '#a8743a', tip: 'point', len: 1.9 }, legs: { c: '#7a7a6a' }, neck: '#1f4a3a', bellyLine: 0.4,
  }, { bl: 31, bh: 19, nk: 13, nkw: 10, hr: 8, tl: 36, tw: 11, droop: 10, lg: 22 }),
  stonechat: look('sparrow', 'perch', 0.08, P('#4a3830', '#e0a070', '#232326', '#2a2a2e', '#2a2a2e'), {
    marks: [{ k: 'collar', c: W }, { k: 'patch', c: W }, { k: 'rump', c: W }], pattern: { kind: 'streaks', c: '#2a1c10', where: 'back' }, legs: { c: '#2a2a2e' }, tail: { c: '#26262a', tip: 'square' }, bellyLine: 0.5,
  }, { bl: 19, tl: 22 }),
  whinchat: look('sparrow', 'perch', 0.08, P('#7a5a3a', '#e8b878', '#5a4030', '#5a4430', '#2a2a2e'), {
    marks: [{ k: 'stripe', c: W }, { k: 'cheek', c: '#3a2a1c' }, { k: 'patch', c: W }, { k: 'tailband', c: W }], pattern: { kind: 'streaks', c: '#2a1c10', where: 'back' }, legs: { c: '#3a3a3e' }, bellyLine: 0.5,
  }, { bl: 19, tl: 24 }),
  yellowhammer: look('finch', 'perch', 0.18, P('#a8622c', '#f2d82a', '#f2d82a', '#8a5a30', '#a8a8a8'), {
    marks: [{ k: 'eyeline', c: '#6a5a2a' }, { k: 'rump', c: '#b5522a' }], pattern: { kind: 'streaks', c: '#2a1c12', where: 'back' }, legs: { c: '#c8a890' }, tail: { c: '#6a4a30', tip: 'notch' }, bellyLine: 0.45,
  }, { tl: 30, beakLen: 7 }),
  linnet: look('finch', 'perch', 0.1, P('#9a6a42', '#efe4d0', '#a8a8a4', '#6a4a30', '#a8a8a8'), {
    marks: [{ k: 'bib', c: '#c83a48' }, { k: 'cap', c: '#c83a48', h: 0.25 }, { k: 'wingbar', c: W }], legs: { c: '#9a7a62' }, tail: { c: '#4a3a30', tip: 'notch' }, bellyLine: 0.45,
  }, { bl: 20, bh: 13, beakLen: 6.5, beakDepth: 6.5 }),
  nightjar: look('cuckoo', 'stand', 0.3, P('#8a7e6a', '#a89a82', '#8a7e6a', '#7a6e5a', '#3a3a3a'), {
    marks: [{ k: 'stripe', c: '#d8ccb0' }, { k: 'bib', c: '#f4f0e4' }, { k: 'patch', c: '#f4f0e4' }], pattern: { kind: 'streaks', c: '#3a3026', where: 'all' }, legs: { c: '#7a6a5a' }, tail: { c: '#6a5e4a', tip: 'square' }, bellyLine: 0.4,
  }, { hr: 11, beakLen: 5, beakDepth: 7, eyeR: 0.26, bl: 28, bh: 12, tilt: 6, lg: 6, tl: 34 }),
  curlew: look('sandpiper', 'stand', 0.65, P('#8a7a62', '#e0d6c2', '#a8987c', '#7a6a52', '#7a6a5a'), {
    marks: [{ k: 'stripe', c: '#ede4d0' }], pattern: { kind: 'streaks', c: '#3a2e22', where: 'back' }, legs: { c: '#7a8a96' }, tail: { c: '#6a5a46', tip: 'round' }, bellyLine: 0.4,
  }, { bl: 28, bh: 14, hr: 9.5, nk: 14, lg: 40, beakLen: 40, beakDepth: 5, tl: 18 }, { kind: 'curved' }),
  wheatear: look('sparrow', 'stand', 0.1, P('#a8aeb4', '#e8cfa6', '#a8aeb4', '#2a2a2e', '#2a2a2e'), {
    marks: [{ k: 'eyeline', c: K }, { k: 'stripe', c: W }, { k: 'rump', c: W }, { k: 'tailtip', c: K }], legs: { c: '#2a2a2e' }, tail: { c: W, tip: 'square' }, bellyLine: 0.5,
  }, { lg: 20, tilt: 24 }),
  kestrel: look('raptor', 'fly', 0.5, P('#b5683a', '#e8d3b0', '#aab0b8', '#b5683a', '#3a3d42'), {
    marks: [{ k: 'mask', c: '#2a2a2a' }, { k: 'tailband', c: '#1c1c1c' }, { k: 'tailtip', c: '#efe6d6' }], tail: { c: '#aab0b8', tip: 'round' },
    wingtip: '#2e2a28', pattern: { kind: 'spots', c: '#4a3426', where: 'back' }, legs: { c: '#d6b030' },
  }, { span: 76, chord: 18, tl: 34, tw: 11, sweep: 0.5 }, { tip: '#222', c: '#f0d060' }),
  'hen-harrier': look('raptor', 'fly', 0.65, P('#a8b0b8', '#f6f4ee', '#a8b0b8', '#a8b0b8', '#3a3d42'), {
    marks: [{ k: 'rump', c: W }], tail: { c: '#a8b0b8', tip: 'square' }, wingtip: '#1f2022', legs: { c: '#e3c53a' }, bellyLine: 0.5, eye: '#e8c050',
  }, { span: 96, chord: 18, tl: 38, tw: 10, sweep: 0.12 }),
  'meadow-pipit': look('wagtail', 'stand', 0.08, P('#8a7a52', '#efe6d0', '#8a7a52', '#7a6a44', '#5a4a3a'), {
    marks: [{ k: 'stripe', c: '#ece2c8' }, { k: 'tailtip', c: W }], pattern: { kind: 'streaks', c: '#3a2e20', where: 'back' }, legs: { c: '#c8a090' }, tail: { c: '#5a4a3a', tip: 'square' }, bellyLine: 0.45,
  }, { tl: 24, bl: 19, bh: 12, lg: 15 }),
  'dartford-warbler': look('wren', 'perch', 0.05, P('#5a5058', '#8e5050', '#4a4a52', '#4a424a', '#3a3a3e'), {
    marks: [{ k: 'eyering', c: '#d04030' }], pattern: { kind: 'spots', c: '#e8d8d4', where: 'breast' }, tail: { c: '#3a343c', tip: 'round' }, legs: { c: '#c8a890' }, bellyLine: 0.4,
  }, { tl: 34, droop: -20, bl: 18, bh: 12, hr: 9.5, beakLen: 10 }, { c2: '#c8a090' }),
  goldfinch: look('finch', 'perch', 0.1, P('#b0875a', '#f1e4d0', '#f6f4ee', '#1b1b1d', '#f0e0cc'), {
    marks: [{ k: 'lore', c: '#d4303a' }, { k: 'cap', c: K, h: 0.5 }, { k: 'patch', c: '#f4cc2a' }, { k: 'flank', c: '#c8a070' }, { k: 'tailtip', c: W }], tail: { c: K, tip: 'notch' }, legs: { c: '#c8a890' }, bellyLine: 0.5,
  }, { bl: 19, bh: 13, beakLen: 8, beakDepth: 6.5 }),
  'house-sparrow': look('sparrow', 'perch', 0.1, P('#8a5a32', '#bab4a8', '#cfcac0', '#7a5030', '#3a3a3a'), {
    marks: [{ k: 'cap', c: '#8e9094', h: 0.45 }, { k: 'eyeline', c: '#7a3a1c' }, { k: 'bib', c: '#1d1d1f' }, { k: 'wingbar', c: W }], pattern: { kind: 'streaks', c: '#1f1610', where: 'back' }, legs: { c: '#b89a82' }, tail: { c: '#5a4636', tip: 'notch' }, bellyLine: 0.45,
  }),
  'corn-bunting': look('finch', 'perch', 0.28, P('#9a8260', '#e0d2b4', '#9a8260', '#8a7250', '#c8a86a'), {
    pattern: { kind: 'streaks', c: '#3a2e22', where: 'all' }, legs: { c: '#c8a890' }, tail: { c: '#6a5a40', tip: 'notch' }, bellyLine: 0.4,
  }, { bl: 24, bh: 17, beakLen: 9, beakDepth: 9.5 }),
  hoopoe: look('thrush', 'stand', 0.35, P('#d4946a', '#e8c8a8', '#d4946a', '#1b1b1d', '#3a3a3e'), {
    marks: [{ k: 'wingbar', c: W }, { k: 'tailband', c: W }], crest: { kind: 'fan', c: '#d4946a' }, pattern: { kind: 'bars', c: '#1b1b1d', where: 'back' }, tail: { c: '#1b1b1d', tip: 'square' }, legs: { c: '#7a7a80' }, bellyLine: 0.5,
  }, { beakLen: 22, beakDepth: 5, tilt: 20, lg: 16 }, { kind: 'curved' }),
  'bee-eater': look('beeeater', 'perch', 0.3, P('#a8582c', '#3a9aa8', '#a8582c', '#3aa088', '#1f1f22'), {
    marks: [{ k: 'mask', c: K }, { k: 'bib', c: '#f2d02a' }, { k: 'patch', c: '#e8b82a' }], tail: { c: '#3aa088', tip: 'point' }, legs: { c: '#7a6a5a' }, wingtip: '#1f6a5a', bellyLine: 0.5,
  }, {}, { kind: 'curved' }),
  starling: look('thrush', 'stand', 0.3, P('#26283a', '#2e3144', '#2b3a45', '#2a2a33', '#e8c838'), {
    pattern: { kind: 'spots', c: '#e8e0c8', where: 'all' }, legs: { c: '#c8706a' }, tail: { c: '#2a2a33', tip: 'square' }, bellyLine: 0.4,
  }, { tl: 20, lg: 17, tilt: 22, beakLen: 12, beakDepth: 5.5 }, { kind: 'dagger' }),
  'red-legged-partridge': look('grouse', 'stand', 0.3, P('#a28a5e', '#b8b0a0', '#f3efe4', '#8a7a52', '#d0302a'), {
    marks: [{ k: 'cap', c: '#8a6a42', h: 0.35 }, { k: 'collar', c: K }, { k: 'eyering', c: '#d0302a' }, { k: 'flank', c: '#c8805a' }], pattern: { kind: 'bars', c: '#2a2a2a', where: 'belly' }, legs: { c: '#d0302a' }, tail: { c: '#b5522a', tip: 'round' }, bellyLine: 0.45,
  }),
  'great-bustard': look('turkey', 'stand', 0.9, P('#b8864a', '#f6f4ee', '#a8aeb4', '#c89858', '#c8b8a0'), {
    marks: [{ k: 'breastband', c: '#b5622a' }, { k: 'patch', c: W }], pattern: { kind: 'bars', c: '#2a2218', where: 'back' }, neck: '#a8aeb4', legs: { c: '#c8b8a0' }, tail: { c: '#b8864a', tip: 'round' }, wingtip: '#3a3028', bellyLine: 0.45,
  }, { nk: 28, nkw: 11, lg: 28, hr: 8.5, tl: 24, tw: 14 }),
  'barn-owl': look('owl', 'perch', 0.5, P('#d3a45e', '#f6efe2', '#f6efe2', '#cf9d57', '#e8dcc5'), {
    marks: [{ k: 'facedisc', c: '#fbf6ea', c2: '#d9c9a8' }], pattern: { kind: 'spots', c: '#8a6a3a', where: 'back' }, legs: { c: '#e3d3b8' }, eye: '#16110d', bellyLine: 0.35, tail: { c: '#c8985a', tip: 'square' },
  }, { bl: 26, bh: 22, hr: 16, nk: 5, nka: 80 }),
  'little-owl': look('owl', 'stand', 0.15, P('#8a6e4e', '#e4d8c0', '#8a6e4e', '#7a5e3e', '#d6c870'), {
    marks: [{ k: 'stripe', c: '#f4eee0' }], pattern: { kind: 'spots', c: '#f4eee0', where: 'back' }, legs: { c: '#d8cdb0' }, eye: '#f2d02a', bellyLine: 0.4, tail: { c: '#6a5238', tip: 'square' },
  }, { bl: 19, bh: 19, hr: 14, tilt: 52, nk: 4, nka: 80, lg: 20 }),
};
