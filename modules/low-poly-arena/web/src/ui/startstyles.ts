// The start and pause screen's match choices. It follows the theme variables of styles.ts, so both themes use the same rules.
export const START_CSS = `
#card{width:min(1040px,96vw);padding:var(--s5) var(--s6);position:relative}
.cardhead{display:flex;align-items:center;justify-content:space-between;gap:12px}
#sub{margin:2px 0 12px;font-size:14px}
#warn{margin-top:8px;min-height:0}
#warn:empty{display:none}
.startgrid{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(0,1fr);gap:28px;margin-top:14px}
@media(max-width:820px){.startgrid{grid-template-columns:1fr}}
.pick{margin:0 0 12px}
.pick h3,.side h3,#keysPanel h3{margin:0 0 var(--s2);font-size:var(--fs-caption);font-weight:500;color:var(--muted)}
.side h3:not(:first-child){margin-top:2px}
.choice{display:grid;gap:8px}
.choice.cards{grid-template-columns:repeat(2,minmax(0,1fr))}
.choice.cards3{grid-template-columns:repeat(3,minmax(0,1fr))}
.choice.seg{display:flex;flex-wrap:wrap;gap:6px}
.opt{cursor:pointer;min-width:0}
.opt b{font-size:var(--fs-ui);font-weight:600}
.opt span{font-size:var(--fs-caption);line-height:1.3;color:var(--muted)}
.seg .opt{flex:1 1 auto;padding:var(--s2);border-radius:var(--r);text-align:center}
.seg .opt b{font-size:var(--fs-ui);font-weight:500;white-space:nowrap}
.opt:disabled{cursor:default;opacity:.62}
.kitrows{display:grid;grid-template-columns:68px 1fr;gap:6px 10px;align-items:center;font-size:13px;color:var(--muted)}
.kitrows .choice{min-width:0}
.pick .hint{line-height:1.4}
.askrow{display:flex;gap:8px;align-items:center;min-height:32px;margin:0 0 12px}
.askrow .hint{flex:1;margin:0}
.askrow .ui-btn[hidden]{display:none}
.askrow[hidden]{display:none}
.heads{display:flex;gap:8px}
#leftcol{position:absolute;left:22px;top:16px;display:flex;flex-direction:column;gap:12px;align-items:flex-start}
#eschint{font-size:var(--fs-caption);color:rgba(255,255,255,.8);text-shadow:0 1px 2px #000}
#eschint kbd{margin-right:6px;color:var(--text)}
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
.teamrow td{text-align:left;font-weight:600;background:var(--surface-sunken);border-top:2px solid var(--line)}
.teamrow b{float:right;font-variant-numeric:tabular-nums}
`;
