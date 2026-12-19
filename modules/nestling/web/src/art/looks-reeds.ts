// SPDX-License-Identifier: MIT
import type { BirdLook } from './types.ts';
import { look, P } from './looks-util.ts';

const W = '#f6f4ee';
const K = '#1c1c20';

export const REEDS: Record<string, BirdLook> = {
  mallard: look('duck', 'swim', 0.55, P('#8a8274', '#cfc8bb', '#1f6b4a', '#8d826f', '#d9b52b'), {
    neck: '#1f6b4a', marks: [{ k: 'collar', c: W }, { k: 'patch', c: '#2a4f9a' }, { k: 'undertail', c: K }], bellyLine: 0.3, legs: { c: '#e08a2c' },
  }),
  'mute-swan': look('swan', 'swim', 1, P('#f6f6f2', '#f6f6f2', '#f6f6f2', '#efefea', '#e8742c'), { marks: [{ k: 'lore', c: '#161616' }], neck: '#f6f6f2' }, {}, { tip: '#161616' }),
  'grey-heron': look('heron', 'wade', 0.9, P('#8e9aa6', '#e9ecef', '#eef0f2', '#7f8c98', '#d6a52a'), {
    marks: [{ k: 'stripe', c: '#1c1f24' }], crest: { kind: 'plume', c: '#1c1f24' }, neck: '#eef0f2', legs: { c: '#7d6a46' }, wingtip: '#2c333b', bellyLine: 0.3,
  }),
  kingfisher: look('kingfisher', 'perch', 0.12, P('#2f8fd0', '#e8782c', '#2a9aa0', '#2a9aa0', '#232326'), {
    marks: [{ k: 'cheek', c: '#e8782c' }, { k: 'bib', c: '#f4f1e8' }, { k: 'rump', c: '#6fd0e8' }, { k: 'patch', c: '#6fd0e8' }], legs: { c: '#d4503a' }, tail: { c: '#2f8fd0', tip: 'round' }, bellyLine: 0.5,
  }, { lg: 8, beakLen: 19, beakDepth: 8 }),
  coot: look('rail', 'swim', 0.45, P('#2b2e33', '#3a3e45', '#24272b', '#2b2e33', '#f1eee6'), {
    marks: [{ k: 'lore', c: W }], legs: { c: '#8aa060' }, eye: '#a8301e', bellyLine: 0.3,
  }, { bl: 25, bh: 16, beakLen: 8, beakDepth: 7 }, { kind: 'fine' }),
  moorhen: look('rail', 'swim', 0.35, P('#3a3a33', '#4a5058', '#32353a', '#3a3a33', '#d03a2a'), {
    marks: [{ k: 'lore', c: '#d03a2a' }, { k: 'flank', c: W }, { k: 'undertail', c: W }], legs: { c: '#a8c060' }, tail: { c: '#2a2a28', tip: 'round' }, bellyLine: 0.4, eye: '#a8301e',
  }, { droop: -45, beakLen: 10, beakDepth: 6 }, { kind: 'fine', tip: '#e8d048' }),
  'little-grebe': look('grebe', 'swim', 0.2, P('#4a3a30', '#6a5a4a', '#4a3a30', '#4a3a30', '#2a2a2a'), {
    marks: [{ k: 'cheek', c: '#9a4a2a' }, { k: 'lore', c: '#e8d470' }], legs: { c: '#4a5a4a' }, bellyLine: 0.3, tail: { c: '#4a3a30', tip: 'round' },
  }, { bl: 19, bh: 14, nk: 9, hr: 9.5, beakLen: 8, beakDepth: 5.5 }, { kind: 'fine' }),
  'great-crested-grebe': look('grebe', 'swim', 0.4, P('#8c7f72', '#f6f6f2', '#f6f6f2', '#7c7064', '#d86a5a'), {
    neck: '#f6f6f2', marks: [{ k: 'cap', c: K, h: 0.4 }], crest: { kind: 'ruff', c: '#b5592e' }, legs: { c: '#6a7a6a' }, bellyLine: 0.3, tail: { c: '#8c7f72', tip: 'round' }, eye: '#c0302a',
  }, { nk: 18, nkw: 8, hr: 8.5, beakLen: 17, beakDepth: 5.5 }),
  bittern: look('heron', 'wade', 0.6, P('#b58f4e', '#d9bd82', '#8a6a30', '#a98440', '#c8b04a'), {
    marks: [{ k: 'cap', c: K, h: 0.5 }, { k: 'mask', c: '#3a2a1a' }], pattern: { kind: 'streaks', c: '#3a2a1a', where: 'all' }, neck: '#c8a560', legs: { c: '#a8b04a' }, bellyLine: 0.3, eye: '#e0b020',
  }, { nk: 22, nkw: 12, lg: 36, bh: 17, hr: 9.5, beakLen: 20, beakDepth: 8 }),
  spoonbill: look('heron', 'wade', 0.7, P('#f6f4ee', '#f6f4ee', '#f6f4ee', '#f2f0ea', '#232326'), {
    crest: { kind: 'plume', c: '#f6f4ee' }, neck: '#f6f4ee', legs: { c: '#2a2a2e' }, bellyLine: 0.3,
  }, { nk: 28, lg: 44, beakLen: 28, beakDepth: 8, hr: 8 }, { kind: 'spoon', tip: '#d8b030' }),
  'grey-wagtail': look('wagtail', 'stand', 0.1, P('#8e99a4', '#f1d33e', '#8e99a4', '#4a4e55', '#3a3a3e'), {
    marks: [{ k: 'bib', c: '#1f2022' }, { k: 'stripe', c: '#f4f2ec' }, { k: 'rump', c: '#d9c93a' }, { k: 'wingbar', c: '#f4f2ec' }], legs: { c: '#c89a8a' }, tail: { c: '#2a2c30', tip: 'round' }, bellyLine: 0.5,
  }),
  dipper: look('sparrow', 'stand', 0.2, P('#4a3e38', '#5a4a42', '#5a4538', '#4a3e38', '#3a3a3e'), {
    marks: [{ k: 'bib', c: W }], tail: { c: '#3a302c', tip: 'round' }, legs: { c: '#4a4a50' }, bellyLine: 0.25,
  }, { bl: 21, bh: 16, tl: 17, droop: -40, lg: 16, tilt: 22 }),
  'reed-warbler': look('sparrow', 'perch', 0.06, P('#a38058', '#e6d4b4', '#a38058', '#8e6e48', '#6a5040'), {
    marks: [{ k: 'stripe', c: '#ebdcbc' }, { k: 'rump', c: '#b5703a' }], legs: { c: '#7a6a5a' }, bellyLine: 0.45,
  }, { bl: 19, bh: 12, tl: 28 }, { kind: 'fine', c2: '#c9a98a' }),
  'sedge-warbler': look('sparrow', 'perch', 0.06, P('#9a7a52', '#e6d6b4', '#9a7a52', '#8a6a44', '#5e4a3a'), {
    marks: [{ k: 'stripe', c: '#f3ead0' }, { k: 'cap', c: '#4a3626', h: 0.4 }], pattern: { kind: 'streaks', c: '#3e2c1c', where: 'back' }, legs: { c: '#8a7a6a' }, bellyLine: 0.45,
  }, { bl: 19, bh: 12, tl: 26 }, { kind: 'fine' }),
  'bearded-reedling': look('tit', 'perch', 0.1, P('#cf8a4a', '#efe0c8', '#a8b4bc', '#c5803e', '#e8b830'), {
    marks: [{ k: 'cheek', c: '#1b1b1d' }, { k: 'undertail', c: '#1b1b1d' }, { k: 'wingbar', c: '#f4f0e2' }], tail: { c: '#c5803e', tip: 'round', len: 1.5 }, wingtip: '#2a2622', legs: { c: '#2a2a2e' }, eye: '#f0d060', bellyLine: 0.45,
  }, { bl: 18, bh: 13 }),
  'water-rail': look('rail', 'stand', 0.25, P('#7a6a48', '#7d8794', '#7a6a48', '#6a5a3c', '#d8503a'), {
    marks: [{ k: 'cheek', c: '#8a939c' }, { k: 'undertail', c: W }], pattern: { kind: 'bars', c: W, where: 'belly' }, legs: { c: '#c87060' }, tail: { c: '#4a4030', tip: 'round' }, bellyLine: 0.4,
  }, { beakLen: 20, beakDepth: 5, bl: 23, bh: 13, tilt: 24 }, { kind: 'dagger' }),
  'common-sandpiper': look('sandpiper', 'stand', 0.1, P('#8a7a5a', '#f7f6f1', '#8a7a5a', '#7a6a4a', '#4a4a42'), {
    marks: [{ k: 'stripe', c: '#f4f2ea' }, { k: 'eyeline', c: '#3a3226' }, { k: 'breastband', c: '#8a7a5a' }], legs: { c: '#a6a86a' }, tail: { c: '#6a5a3c', tip: 'point' }, bellyLine: 0.5,
  }, { beakLen: 15, lg: 20, tl: 22, tilt: 8 }),
  teal: look('duck', 'swim', 0.2, P('#8a9098', '#e9e2cf', '#8a3b2a', '#838a92', '#3a3d42'), {
    neck: '#8a3b2a', marks: [{ k: 'mask', c: '#2a8a5a' }, { k: 'stripe', c: '#f1e7a8' }, { k: 'patch', c: '#28a050' }, { k: 'undertail', c: '#e8c860' }, { k: 'flank', c: W }], bellyLine: 0.3, legs: { c: '#6a6a60' },
  }, { bl: 27, bh: 13, beakLen: 12, hr: 9.5 }),
  shoveler: look('duck', 'swim', 0.4, P('#2a2a30', '#b5522a', '#1f5a46', '#4a5058', '#2a2a2a'), {
    neck: '#1f5a46', marks: [{ k: 'bib', c: W }, { k: 'patch', c: '#8ab4d8' }, { k: 'flank', c: W }], bellyLine: 0.45, legs: { c: '#e08a2c' }, eye: '#f0d030',
  }, { beakLen: 22, beakDepth: 8.5 }),
  'tufted-duck': look('duck', 'swim', 0.3, P('#1b1b1f', '#f6f4ee', '#1b1b1f', '#26262c', '#8aa0b4'), {
    neck: '#1b1b1f', crest: { kind: 'plume', c: '#1b1b1f' }, bellyLine: 0.5, legs: { c: '#5a6a7a' }, eye: '#f2cf30',
  }, { bl: 28, beakLen: 13 }, { tip: '#1b1b1f' }),
  'greylag-goose': look('goose', 'stand', 0.7, P('#9a8f82', '#cfc6b8', '#a89c8e', '#8c8174', '#e8943a'), {
    marks: [{ k: 'undertail', c: W }, { k: 'wingbar', c: '#c8bdb0' }], pattern: { kind: 'bars', c: '#8a7f72', where: 'belly' }, legs: { c: '#d8a09a' }, wingtip: '#5e554a', bellyLine: 0.4,
  }, {}, { tip: '#f4efe6' }),
  'little-egret': look('heron', 'wade', 0.4, P('#f8f8f6', '#f8f8f6', '#f8f8f6', '#f2f2ee', '#232326'), {
    marks: [{ k: 'lore', c: '#e8d048' }], crest: { kind: 'plume', c: '#f8f8f6' }, neck: '#f8f8f6', legs: { c: '#26262a' }, bellyLine: 0.3,
  }, { nk: 32, lg: 46, beakLen: 20, bl: 26 }),
  'black-tern': look('tern', 'fly', 0.2, P('#7a838f', '#2a2c30', '#2a2c30', '#7a838f', '#232326'), {
    marks: [{ k: 'undertail', c: '#f4f4f2' }], tail: { c: '#7a838f', tip: 'notch' }, legs: { c: '#6a3a3a' }, bellyLine: 0.6,
  }, { tl: 16, beakLen: 14 }),
  'marsh-harrier': look('raptor', 'fly', 0.75, P('#6a4a30', '#a8643a', '#e8d8a8', '#6a4a30', '#3a3d42'), {
    marks: [{ k: 'patch', c: '#e8d8a8' }, { k: 'cap', c: '#6a4a30', h: 0.3 }], tail: { c: '#9aa0a6', tip: 'square' }, wingtip: '#2e2622', legs: { c: '#e3c53a' }, bellyLine: 0.5, eye: '#e8c050',
  }, { span: 92, chord: 22, tl: 38, tw: 11, sweep: 0.12 }),
  crane: look('crane', 'wade', 0.95, P('#9aa2aa', '#aab2ba', '#1f2022', '#8e969e', '#d6d0a0'), {
    marks: [{ k: 'stripe', c: W }, { k: 'cap', c: '#d04030', h: 0.2 }], neck: '#2a2c30', wingtip: '#2a2c30', tail: { c: '#2a2c30', tip: 'fan' }, legs: { c: '#26262a' }, bellyLine: 0.3,
  }),
  'reed-bunting': look('sparrow', 'perch', 0.1, P('#8a5a32', '#f1ece0', '#1d1d20', '#7a4a28', '#3a3a3e'), {
    marks: [{ k: 'collar', c: W }, { k: 'cheek', c: W }, { k: 'bib', c: '#1d1d20' }], pattern: { kind: 'streaks', c: '#2a1c12', where: 'back' }, tail: { c: '#3a2a20', tip: 'notch' }, legs: { c: '#8a6a58' }, bellyLine: 0.5,
  }, { bl: 20, tl: 28 }),
};
