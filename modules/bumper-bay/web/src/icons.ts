const svg = (body: string): string => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

export const ICON = {
  help: svg('<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.6-3 4.4"/><path d="M12 17.8h.01"/>'),
  gear: svg('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  sound: svg('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
  mute: svg('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6M21 9l-5 6"/>'),
  home: svg('<path d="m3 11 9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>'),
  play: svg('<path d="M7 4.5v15l12-7.5z"/>'),
  users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2A6.5 6.5 0 0 1 21.5 20"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
};

export const CROWN = '<svg class="crown" viewBox="0 0 24 24" aria-hidden="true"><path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5z" stroke-linejoin="round"/></svg>';

export const PICK_SVG = [
  '<svg viewBox="-12 -12 24 24" aria-hidden="true"><circle r="11" fill="#cfe6ff" stroke="#fff" stroke-width="1.5"/><path d="M-6 6 -4 -1h8l2 7z" fill="#5e6a7c" stroke="#2b3342" stroke-width="1.4" stroke-linejoin="round"/><circle cy="-3.5" r="2.6" fill="none" stroke="#2b3342" stroke-width="1.4"/></svg>',
  '<svg viewBox="-12 -12 24 24" aria-hidden="true"><circle r="11" fill="#cfe6ff" stroke="#fff" stroke-width="1.5"/><path d="M-5 5V0a5 5 0 0 1 10 0v5" fill="none" stroke="#ff5d5d" stroke-width="3.4"/><rect x="-7" y="3.5" width="4" height="3" fill="#eef3ff"/><rect x="3" y="3.5" width="4" height="3" fill="#eef3ff"/></svg>',
  '<svg viewBox="-12 -12 24 24" aria-hidden="true"><circle r="11" fill="#cfe6ff" stroke="#fff" stroke-width="1.5"/><path d="M-5 4 0 -1l5 5M-5 -2 0 -7l5 5" fill="none" stroke="#25b862" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
];
