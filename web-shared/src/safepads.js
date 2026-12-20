// Safari throws when a framed page asks for controllers it may not see, which would end the game's frame loop. No controllers is the right answer there.
export function guardPads(nav = globalThis.navigator) {
  const ask = nav?.getGamepads;
  if (typeof ask !== 'function') return;
  nav.getGamepads = () => {
    try { return ask.call(nav); } catch { return []; }
  };
}

if (globalThis.document) guardPads();
