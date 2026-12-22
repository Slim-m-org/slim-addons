// Where each part of the fight screen lives. Every part sits in one named slot, and a slot holds its parts in a column, so none can lie on another.
export const SLOTS_CSS = `
:root{--hud-shadow:0 1px 3px #000,0 0 8px rgba(0,0,0,.75)}
.hud [data-slot]{pointer-events:none;text-shadow:var(--hud-shadow)}
#topcol{position:absolute;top:12px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:6px;max-width:max(300px,calc(100vw - 700px))}
#topcol>*{max-width:100%}
#leftcol{position:absolute;left:22px;top:14px;display:flex;flex-direction:column;gap:10px;align-items:flex-start;max-width:340px}
#cornerL{position:absolute;left:22px;bottom:18px;display:flex;flex-direction:column;gap:6px;align-items:flex-start}
#cornerR{position:absolute;right:22px;bottom:18px;display:flex;flex-direction:column;gap:6px;align-items:flex-end}
.hud #vitals,.hud #ammo,.hud #match,.hud #notice,.hud #banner,.hud #death,.hud #feed .fi,.hud #armor,.hud #streaks .chip{background:none;border:0;border-radius:0;padding:0}
.hud #vitals,.hud #ammo{position:static;min-width:0;text-shadow:var(--hud-shadow)}
.hud #vitals{width:150px}
#hpnum{font:600 30px/1.1 var(--mono)}
#vitals .bar{height:4px;margin-top:4px}
.hud #ammo{width:auto;text-align:right;white-space:nowrap}
#cornerR{width:max-content}
#ammonum{font:600 30px/1.1 var(--mono)}
#ammonum:empty{display:none}
#wname{font-size:12px;color:var(--muted);letter-spacing:.06em}
#ammo.blade #wname{font-size:16px;color:var(--text)}
#rl{height:3px;margin-top:4px}
#gear{position:static;padding:0;display:flex;flex-direction:row;gap:5px;align-items:center;justify-content:flex-end;min-height:19px}
#gear .fuse{width:60px}
#match{position:static;transform:none;min-width:0;text-align:center}
#clock{font:600 22px/1.1 var(--mono)}
#lead{font-size:12px}
#banner{position:static;transform:none;font-size:15px;color:var(--text);text-align:center}
#feed{top:14px;right:16px;width:260px;gap:2px}
.hud #feed .fi{font-size:13px;color:var(--text);text-shadow:var(--hud-shadow)}
#notice{left:50%;bottom:92px;font-size:15px}
#death{top:30%}
#eschint{font-size:12px;opacity:.8}
.svt-vote{width:min(300px,calc(100vw - 44px))}
#vote{background:rgba(8,12,24,.78);border:1px solid var(--line);border-radius:var(--r);box-shadow:none}
#zipHint{background:none;border:0;bottom:150px;text-shadow:var(--hud-shadow)}
#streaks{bottom:18px}
#armor{left:22px;bottom:104px;color:var(--text);text-shadow:var(--hud-shadow)}
.hud:has(#death:not(.hidden)) #medal{visibility:hidden}
.hud #streaks .chip{background:rgba(8,12,24,.6);padding:5px 8px;border-radius:var(--r-sm)}
body:has(#overlay:not(.hidden)) :is(#topcol,#cornerL,#cornerR,#feed,#notice,#death,#medal,#zipHint,#streaks,#armor,.svt-prompt,#leftcol>:not(#vote)){visibility:hidden}
#radar,#radar+b,#ladderhud{order:1}
body:has(:is(#score,#end):not(.hidden)) :is(#radar,#radar+b,#ladderhud,#zipHint,#medal,#notice,#streaks,#armor,#feed,#eschint){visibility:hidden}
body:has(#death:not(.hidden)) #zipHint{visibility:hidden}
html.touch #armor{left:var(--tl);top:calc(104px + env(safe-area-inset-top));bottom:auto;padding:0;line-height:1}
html.touch #armor .bar{height:4px;margin-top:2px}
html.touch #eschint{display:none!important}
`;
