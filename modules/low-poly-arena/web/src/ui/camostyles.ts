// The camo section of the start screen, on the same theme variables as the rest of it.
export const CAMO_CSS = `
.camosum{cursor:pointer;min-height:44px;display:flex;align-items:center;font-size:var(--fs-ui);font-weight:600;border-top:1px solid var(--border)}
.camos[open] .camosum{margin-bottom:8px}
.camos h4{margin:0 0 var(--s2);font-size:var(--fs-caption);font-weight:500;color:var(--muted)}
.camotop{display:flex;gap:16px;align-items:center}
.camoview,.camocard canvas{position:static;inset:auto}
.camoview{flex:0 1 300px;min-width:0;width:300px;max-width:55%;aspect-ratio:3/1;background:var(--surface-sunken);border:1px solid var(--border);border-radius:var(--r-lg)}
.camoinfo{display:flex;flex-direction:column;gap:4px;min-width:0}
.camoinfo b{font-size:var(--fs-ui);font-weight:600}
.camoinfo .hint,.camocrate .hint{margin:0;line-height:1.4}
.camogrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px;margin:12px 0}
.camocard{cursor:pointer;min-width:0;min-height:44px;align-items:stretch}
.camocard canvas{width:100%;height:auto;aspect-ratio:3/1;display:block}
.camocard.locked canvas{opacity:.55}
.camocard.locked b{color:var(--muted)}
.camocrate{border-bottom:1px solid var(--border);padding-bottom:8px;margin-bottom:12px}
.camocrate .ui-btn{margin:8px 0}
.camoodds ul{list-style:none;margin:6px 0 0;padding:0;columns:2;font-size:var(--fs-caption);color:var(--muted);line-height:1.6}
.camoodds li.have{color:var(--text-2)}
@media(max-width:560px){.camotop{flex-direction:column;align-items:stretch}.camoview{max-width:none;width:100%;flex-basis:auto}.camoodds ul{columns:1}}
`;
