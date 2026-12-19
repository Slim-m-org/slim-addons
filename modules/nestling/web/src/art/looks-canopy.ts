// SPDX-License-Identifier: MIT
import type { BirdLook } from './types.ts';
import { look, P } from './looks-util.ts';

const W = '#f6f4ee';
const K = '#1c1c20';

export const CANOPY: Record<string, BirdLook> = {
  'great-tit': look('tit', 'perch', 0.14, P('#7f9a52', '#f0d23e', K, '#6d8aa6', '#26262a'), {
    marks: [{ k: 'cheek', c: W }, { k: 'breastband', c: K }, { k: 'wingbar', c: W }], tail: { c: '#4f6a88' }, legs: { c: '#4b5a68' }, bellyLine: 0.45,
  }),
  'blue-tit': look('tit', 'perch', 0.1, P('#7fa05a', '#f1d84a', '#f3f0e6', '#4c78b8', '#2e2b29'), {
    marks: [{ k: 'cap', c: '#4c78b8', h: 0.4 }, { k: 'eyeline', c: '#1d2f4d' }, { k: 'bib', c: '#1d2f4d' }, { k: 'wingbar', c: W }], tail: { c: '#4c78b8' }, legs: { c: '#4b5a68' },
  }),
  'coal-tit': look('tit', 'perch', 0.08, P('#8c939b', '#e3d2b4', K, '#7c848d', '#26262a'), {
    marks: [{ k: 'cheek', c: W }, { k: 'bib', c: K }, { k: 'wingbar', c: W }], legs: { c: '#4b5a68' }, bellyLine: 0.4,
  }),
  'long-tailed-tit': look('tit', 'perch', 0.1, P('#2a2a2e', '#f1e6e2', '#f4efeb', '#2a2a2e', '#2a2a2e'), {
    marks: [{ k: 'cap', c: '#2a2a2e', h: 0.2 }, { k: 'eyeline', c: '#2a2a2e' }, { k: 'flank', c: '#e6a0a8' }, { k: 'rump', c: '#e6a0a8' }], tail: { c: '#25252a', tip: 'round', len: 1.9 }, legs: { c: '#3a3a3e' },
  }, { bl: 15, bh: 12, hr: 10, beakLen: 4.5, beakDepth: 4.5 }),
  nuthatch: look('nuthatch', 'cling', 0.14, P('#7d93a8', '#dcae78', '#7d93a8', '#7d93a8', '#8a949c'), {
    marks: [{ k: 'eyeline', c: K }, { k: 'cheek', c: '#f1ede4' }, { k: 'flank', c: '#b5603a' }], legs: { c: '#8a6a50' }, bellyLine: 0.5,
  }),
  treecreeper: look('nuthatch', 'cling', 0.08, P('#85684a', '#f3efe6', '#85684a', '#7a5e42', '#5a4a3e'), {
    marks: [{ k: 'stripe', c: W }], pattern: { kind: 'streaks', c: '#d9c7a2', where: 'back' }, tail: { c: '#6a5238', tip: 'point', len: 1.5 }, legs: { c: '#8a6a50' },
  }, { bh: 9, bl: 19, beakLen: 15, beakDepth: 4.5 }, { kind: 'curved' }),
  'great-spotted-woodpecker': look('woodpecker', 'cling', 0.35, P('#1f2023', '#efe9dc', '#efe9dc', '#1f2023', '#3a3d42'), {
    marks: [{ k: 'cap', c: '#1f2023', h: 0.5 }, { k: 'undertail', c: '#cc2a2a' }, { k: 'patch', c: W }, { k: 'cheek', c: '#1f2023' }, { k: 'wingbar', c: W }], legs: { c: '#5b5b5b' }, tail: { c: '#1f2023' },
  }, { bh: 14 }),
  'green-woodpecker': look('woodpecker', 'cling', 0.4, P('#6f9a3c', '#bfc9a0', '#6f9a3c', '#668f38', '#4a4d52'), {
    marks: [{ k: 'cap', c: '#cc2a2a', h: 0.55 }, { k: 'mask', c: K }, { k: 'rump', c: '#d5d33a' }], legs: { c: '#6a6a60' }, tail: { c: '#5a7a34' }, bellyLine: 0.5, eye: '#f0f0e0',
  }, { bh: 14 }),
  'tawny-owl': look('owl', 'perch', 0.55, P('#8c6b45', '#d7c4a0', '#8c6b45', '#7e5f3d', '#d7c9a6'), {
    marks: [{ k: 'facedisc', c: '#a58461', c2: '#6b4f35' }], pattern: { kind: 'streaks', c: '#4a3623', where: 'all' }, legs: { c: '#d8c8a8' }, bellyLine: 0.4, eye: '#120d09',
  }, { bl: 26, bh: 23, hr: 16, nk: 5, nka: 80 }),
  jay: look('corvid', 'perch', 0.4, P('#b99a82', '#cfae99', '#d6c1ae', '#1f1f22', '#3a3a3e'), {
    marks: [{ k: 'cap', c: '#efe6dc', h: 0.4 }, { k: 'cheek', c: K }, { k: 'patch', c: '#2f78c4' }, { k: 'wingbar', c: '#7ab8ee' }, { k: 'rump', c: W }], crest: { kind: 'tuft', c: '#d6c1ae' }, tail: { c: '#1f1f22' }, legs: { c: '#b08a78' },
  }, { bl: 28, bh: 18, hr: 12.5, beakLen: 10, beakDepth: 8 }, { kind: 'cone' }),
  blackbird: look('thrush', 'perch', 0.35, P('#1b1b1d', '#222224', '#1b1b1d', '#1b1b1d', '#f0a82a'), {
    marks: [{ k: 'eyering', c: '#f0a82a' }], legs: { c: '#3a3028' }, tail: { c: '#1b1b1d' }, bellyLine: 0.3, eye: '#120d09',
  }),
  'song-thrush': look('thrush', 'stand', 0.3, P('#8a6b46', '#efe2c8', '#8a6b46', '#7d5f3d', '#6a5a48'), {
    marks: [{ k: 'stripe', c: '#e4d3b0' }, { k: 'cheek', c: '#d9c49a' }], pattern: { kind: 'spots', c: '#4a3626', where: 'belly' }, legs: { c: '#c8a48c' }, bellyLine: 0.5,
  }, {}, { c2: '#c9a24a' }),
  'mistle-thrush': look('thrush', 'stand', 0.38, P('#85785f', '#f1e9d6', '#85785f', '#786c55', '#5e5240'), {
    marks: [{ k: 'eyering', c: '#efe6d0' }, { k: 'tailtip', c: W }], pattern: { kind: 'spots', c: '#3b2e22', where: 'belly' }, legs: { c: '#c8a48c' }, bellyLine: 0.5,
  }, { bl: 28, bh: 17, tl: 36 }, { c2: '#c9a24a' }),
  robin: look('thrush', 'perch', 0.2, P('#8a6a4a', '#efe6d6', '#e0642c', '#7b5d40', '#3b2f28'), {
    marks: [{ k: 'cap', c: '#8a6a4a', h: 0.42 }, { k: 'breast', c: '#e0642c' }, { k: 'cheek', c: '#9a9a96' }], legs: { c: '#7a5a48' }, bellyLine: 0.5,
  }, { bl: 20, bh: 15, hr: 11, beakLen: 8, tl: 24, lg: 16 }),
  goldcrest: look('tit', 'perch', 0.04, P('#8fa056', '#e6e2c4', '#8fa056', '#7e8e4a', '#2a2a2a'), {
    marks: [{ k: 'cap', c: '#f2c92c', h: 0.3 }, { k: 'eyering', c: W }, { k: 'wingbar', c: W }], legs: { c: '#7a6a58' }, bellyLine: 0.45,
  }, { bl: 15, bh: 12, hr: 10, beakLen: 5, beakDepth: 3.5 }, { kind: 'fine' }),
  chaffinch: look('finch', 'perch', 0.18, P('#8a6a52', '#e0a58e', '#7d93a8', '#2a2a30', '#a3b0bc'), {
    marks: [{ k: 'wingbar', c: W }, { k: 'patch', c: W }, { k: 'cheek', c: '#e0a58e' }, { k: 'rump', c: '#8aa05a' }], legs: { c: '#8a7a6a' }, tail: { c: '#4a4a50', tip: 'notch' }, bellyLine: 0.5,
  }),
  hawfinch: look('finch', 'perch', 0.3, P('#7a4b2a', '#d9a58a', '#c4824a', '#1f1f22', '#9fb2c4'), {
    marks: [{ k: 'bib', c: K }, { k: 'lore', c: K }, { k: 'collar', c: '#a8a8a8' }, { k: 'patch', c: W }], legs: { c: '#b89a82' }, tail: { c: '#3a2a22' },
  }, { bl: 23, bh: 16, hr: 12.5, beakLen: 11, beakDepth: 13, tl: 18 }),
  bullfinch: look('finch', 'perch', 0.22, P('#7a8088', '#e0566a', '#1b1b1f', '#26262c', '#1f1f22'), {
    marks: [{ k: 'cap', c: '#1b1b1f', h: 0.55 }, { k: 'wingbar', c: '#e8e6e0' }, { k: 'rump', c: W }], tail: { c: '#1b1b1f' }, legs: { c: '#4a3a38' }, bellyLine: 0.55,
  }, { bl: 22, bh: 17, beakLen: 7, beakDepth: 9 }),
  crossbill: look('finch', 'perch', 0.25, P('#c8462e', '#d86a4a', '#c8462e', '#5a3a30', '#5a4a44'), {
    tail: { c: '#5a3a30', tip: 'notch' }, legs: { c: '#6a5048' }, bellyLine: 0.4,
  }, { bl: 23, bh: 16, beakLen: 10, beakDepth: 8 }, { kind: 'hook' }),
  'golden-oriole': look('thrush', 'perch', 0.35, P('#f4d018', '#f6dc30', '#f4d018', '#1f1f22', '#c0392b'), {
    marks: [{ k: 'eyeline', c: K }], tail: { c: '#232326', tip: 'round' }, legs: { c: '#4a4a50' }, wingtip: '#1f1f22', bellyLine: 0.5,
  }),
  cuckoo: look('cuckoo', 'perch', 0.4, P('#7c8794', '#f1ece0', '#7c8794', '#6c7784', '#3a3a3a'), {
    marks: [{ k: 'eyering', c: '#e0b020' }, { k: 'tailtip', c: W }], pattern: { kind: 'bars', c: '#4a4f57', where: 'belly' }, tail: { c: '#3f4650', tip: 'round' }, legs: { c: '#e0b83a' }, bellyLine: 0.45,
  }, {}, { c2: '#e0b83a' }),
  'wood-pigeon': look('pigeon', 'stand', 0.5, P('#8794a3', '#c4a3a8', '#8794a3', '#7a8794', '#e0a09a'), {
    neck: '#7d8f90', marks: [{ k: 'collar', c: W }, { k: 'wingbar', c: W }, { k: 'breast', c: '#b88890' }, { k: 'eyering', c: '#e8c978' }], legs: { c: '#c45a64' }, tail: { c: '#4a525c' }, bellyLine: 0.5,
  }, { bl: 28, bh: 19 }, { tip: '#e6c64a' }),
  'pied-flycatcher': look('sparrow', 'perch', 0.1, P('#1d1d1f', '#f6f4ee', '#1d1d1f', '#1d1d1f', '#2a2a2e'), {
    marks: [{ k: 'patch', c: '#f8f8f6' }, { k: 'wingbar', c: '#f8f8f6' }, { k: 'tailtip', c: W }], legs: { c: '#2a2a2e' }, tail: { c: '#1d1d1f', tip: 'square' }, bellyLine: 0.55,
  }, { bl: 19, bh: 13, tl: 24 }),
  sparrowhawk: look('raptor', 'perch', 0.4, P('#6d7885', '#efe0d0', '#6d7885', '#626d7a', '#3a3d42'), {
    marks: [{ k: 'lore', c: '#e8c040' }, { k: 'stripe', c: W }, { k: 'tailband', c: '#2a2d33' }], pattern: { kind: 'bars', c: '#b5663c', where: 'belly' }, tail: { c: '#6a7582', tip: 'square' }, legs: { c: '#e3c53a' }, eye: '#f0c030', bellyLine: 0.45,
  }, { bl: 26, bh: 15, hr: 10.5, nkw: 14, tl: 42, tw: 12, lg: 30, lt: 1.8, beakLen: 11 }),
  goshawk: look('raptor', 'perch', 0.65, P('#6a6f74', '#f0ece4', '#5e6368', '#5e6368', '#3a3d42'), {
    marks: [{ k: 'stripe', c: W }, { k: 'mask', c: '#2a2c30' }, { k: 'lore', c: '#e8c040' }, { k: 'tailband', c: '#2a2c30' }], pattern: { kind: 'bars', c: '#8b8f94', where: 'belly' }, tail: { c: '#6a6f74', tip: 'round' }, legs: { c: '#e3c53a' }, eye: '#e08a1a', bellyLine: 0.45,
  }, { bl: 33, bh: 20, tl: 44 }),
  'black-woodpecker': look('woodpecker', 'cling', 0.55, P('#1c1c1e', '#222226', '#1c1c1e', '#1c1c1e', '#e3ddc8'), {
    marks: [{ k: 'cap', c: '#c82828', h: 0.55 }], legs: { c: '#4a4a4a' }, eye: '#f0e8c0', tail: { c: '#1c1c1e' },
  }, { bh: 16, bl: 28, hr: 11, beakLen: 20, beakDepth: 7.5 }),
  'ural-owl': look('owl', 'perch', 0.65, P('#b6a998', '#e8e1d3', '#cfc4b0', '#a89b8a', '#d6c88e'), {
    marks: [{ k: 'facedisc', c: '#e3dccd', c2: '#6b5c4a' }], pattern: { kind: 'streaks', c: '#6a5a48', where: 'belly' }, legs: { c: '#e3d8c0' }, eye: '#120d09', bellyLine: 0.4,
  }, { bl: 28, bh: 24, hr: 17, nk: 5, nka: 80, tl: 24 }),
  'turtle-dove': look('pigeon', 'perch', 0.28, P('#a8683c', '#d9a4a0', '#8d99a6', '#8a5a34', '#3a3a3e'), {
    marks: [{ k: 'collar', c: '#2a2622' }, { k: 'eyering', c: '#c8453a' }, { k: 'tailtip', c: W }], pattern: { kind: 'scales', c: '#2a2622', where: 'back' }, tail: { c: '#4a3a30' }, legs: { c: '#c45a64' }, bellyLine: 0.5,
  }, { bl: 24, bh: 15, hr: 8, tl: 28 }),
  wren: look('wren', 'perch', 0.02, P('#8b6446', '#cdb594', '#8b6446', '#7b5a3c', '#5a4a3e'), {
    marks: [{ k: 'stripe', c: '#e6d3b4' }], pattern: { kind: 'bars', c: '#4e3828', where: 'all' }, tail: { c: '#7b5a3c', tip: 'round' }, legs: { c: '#9a7a62' }, bellyLine: 0.35,
  }),
  firecrest: look('tit', 'perch', 0.04, P('#86a24c', '#e7e4cf', '#86a24c', '#7a9244', '#2a2a2a'), {
    marks: [{ k: 'cap', c: '#f08a28', h: 0.3 }, { k: 'stripe', c: W }, { k: 'eyeline', c: K }, { k: 'wingbar', c: W }, { k: 'patch', c: '#d2a23a' }], legs: { c: '#7a6a58' }, bellyLine: 0.45,
  }, { bl: 15, bh: 12, hr: 10, beakLen: 5, beakDepth: 3.5 }, { kind: 'fine' }),
};
