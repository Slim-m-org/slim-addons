// The start and pause screen's match choices. It follows the theme variables of styles.ts, so both themes use the same rules.
export const START_CSS = `
:root{--tile:rgba(255,255,255,.06);--tile-on:rgba(63,224,192,.16)}
:root.light{--tile:rgba(20,23,43,.05);--tile-on:rgba(10,127,107,.13)}
#card{width:min(1040px,96vw);padding:20px 28px 22px;position:relative}
.cardhead{display:flex;align-items:center;justify-content:space-between;gap:12px}
#card h1{font-size:32px}
#controlsBtn,.backBtn{font:600 13px system-ui,sans-serif;padding:6px 14px;border-radius:8px;border:1px solid var(--line);background:var(--tile);color:var(--text);cursor:pointer}
#controlsBtn:hover,.backBtn:hover{border-color:var(--muted)}
#sub{margin:2px 0 12px;font-size:14px}
#play{padding:15px;font-size:26px}
#warn{margin-top:8px;min-height:0}
#warn:empty{display:none}
.startgrid{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(0,1fr);gap:28px;margin-top:14px}
@media(max-width:820px){.startgrid{grid-template-columns:1fr}}
.pick{margin:0 0 12px}
.pick h3,.side h3,#keysPanel h3{margin:0 0 7px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.side h3:not(:first-child){margin-top:2px}
.choice{display:grid;gap:8px}
.choice.cards{grid-template-columns:repeat(2,minmax(0,1fr))}
.choice.cards3{grid-template-columns:repeat(3,minmax(0,1fr))}
.choice.seg{display:flex;flex-wrap:wrap;gap:6px}
.opt{font:inherit;color:var(--text);text-align:left;background:var(--tile);border:1px solid var(--line);border-radius:10px;padding:9px 12px;cursor:pointer;display:flex;flex-direction:column;gap:2px;min-width:0}
.opt b{font-size:15px;font-weight:700}
.opt span{font-size:12px;line-height:1.3;color:var(--muted)}
.seg .opt{flex:1 1 auto;padding:7px 8px;border-radius:8px;text-align:center}
.seg .opt b{font-size:13px;font-weight:600;white-space:nowrap}
.opt:hover:not(:disabled){border-color:var(--muted)}
.opt.on{border-color:var(--accent);background:var(--tile-on);box-shadow:inset 0 0 0 1px var(--accent)}
.opt:disabled{cursor:default;opacity:.62}
.opt:focus-visible,#controlsBtn:focus-visible,.backBtn:focus-visible,#play:focus-visible,select:focus-visible,input[type=range]:focus-visible{outline:2px solid var(--text);outline-offset:2px}
.kitrows{display:grid;grid-template-columns:68px 1fr;gap:6px 10px;align-items:center;font-size:13px;color:var(--muted)}
.kitrows .choice{min-width:0}
.pick .hint{line-height:1.4}
.side{min-width:0}
.side .pick{margin-top:14px}
#who{max-height:132px;overflow:auto;scrollbar-width:thin}
#keysPanel{margin-top:14px}
#keysPanel .keys{grid-template-columns:auto 1fr auto 1fr;gap:8px 16px;margin-bottom:16px}
#keysPanel kbd{min-width:104px}
@media(max-width:700px){#keysPanel .keys{grid-template-columns:auto 1fr}}
.mark{display:inline-block;width:10px;height:10px;margin-right:7px;vertical-align:baseline}
.mark.triangle{clip-path:polygon(50% 0,100% 100%,0 100%)}
.mark.square{border-radius:1px}
#who i.mark{width:10px;height:10px;border-radius:0}
#who i.mark.triangle{border-radius:0}
.teamrow td{text-align:left;font-weight:700;background:var(--tile);border-top:2px solid var(--line)}
.teamrow b{float:right;font-variant-numeric:tabular-nums}
`;
