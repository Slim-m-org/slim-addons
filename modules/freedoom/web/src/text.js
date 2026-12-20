// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// The words on the screens.

export const SKILLS = ['I am too young to die', 'Hey, not too rough', 'Hurt me plenty', 'Ultra-violence', 'Nightmare'];

export const FREEDOOM_LEVELS = [
  'Outer Prison', 'Communications Center', 'Waste Disposal', 'Supply Depot', 'Armory',
  'Training Facility', 'Xenobiotic Materials Lab', 'Outpost Quarry', 'Nutrient Recycling',
].map((title, i) => ({ name: `E1M${i + 1}`, title, warp: [1, i + 1] }));

export const CONTROLS = [
  ['W A S D', 'Move and strafe'],
  ['Arrow keys', 'Move and turn'],
  ['Mouse', 'Turn. Click the picture to capture the mouse'],
  ['Click or Ctrl', 'Fire'],
  ['Space, E or right click', 'Use: open doors, press switches'],
  ['Shift', 'Run'],
  ['1 to 7 or wheel', 'Choose a weapon'],
  ['Tab', 'Map'],
  ['Esc', 'Pause menu and release the mouse'],
  ['Touch', 'Stick to move, drag to turn, buttons to fire, use, change gun and show the map'],
];
