export const CSS = `
html,body{overflow:hidden;background:var(--surface-sunken);-webkit-user-select:none;user-select:none;touch-action:none}
canvas{position:fixed;inset:0;display:block;touch-action:none}
#ui{position:fixed;inset:0;pointer-events:none}
#ui>*{pointer-events:auto}
.hidden{display:none!important}
.icon{display:inline-block;flex:none;width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
h2{margin:0;font-size:var(--fs-heading);font-weight:600}
h3{margin:0 0 var(--s2);font-size:var(--fs-caption);font-weight:500;color:var(--text-2)}
.sub{margin:0;color:var(--text-2);font-size:var(--fs-caption)}
.screen{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:var(--s4);pointer-events:none!important}
.hero{pointer-events:auto;display:flex;flex-direction:column;align-items:center;gap:var(--s4);text-align:center;padding:var(--s6);max-width:min(480px,100%);background:var(--hud);border:1px solid var(--border);border-radius:var(--r-xl)}
.logo{margin:0;font-weight:600;line-height:1.05;font-size:clamp(36px,8vw,56px)}
.logo span{color:var(--accent);margin-left:.25em}
.tag-line{margin:0;color:var(--text-2);font-size:var(--fs-body);max-width:34ch}
.row{display:flex;gap:var(--s3);flex-wrap:wrap;justify-content:center}
.stats-line{color:var(--text-2);font-size:var(--fs-caption);min-height:20px}
.topbar{position:fixed;left:0;right:0;top:0;height:48px;display:flex;align-items:center;gap:var(--s3);padding:0 var(--s3);background:var(--hud);border-bottom:1px solid var(--border);z-index:5}
.topbar .grow{flex:1;min-width:0}
.topbar .ui-btn{flex:none;white-space:nowrap}
.stat{display:flex;align-items:center;gap:6px;font-weight:500;white-space:nowrap}
.stat .ui-bar{width:56px}
.money{font-size:var(--fs-body);font-weight:600}
.topbar .ui-btn{min-height:34px;padding:0 var(--s3)}
.ready-btn{min-width:108px}
.side{position:fixed;right:0;top:48px;bottom:0;width:308px;overflow-y:auto;overflow-x:hidden;padding:var(--s3);background:var(--surface);border-left:1px solid var(--border);display:flex;flex-direction:column;gap:var(--s3);z-index:4;touch-action:pan-y}
.side.narrow{left:0;right:0;top:auto;width:auto;border-left:0;border-top:1px solid var(--border)}
.wave{display:flex;flex-direction:column;gap:var(--s2)}
.wave-head{display:flex;align-items:center;justify-content:space-between;gap:var(--s2);font-size:var(--fs-caption);color:var(--text-2)}
.chips{display:flex;gap:6px;flex-wrap:wrap}
.chip{cursor:pointer;display:inline-flex;align-items:center;gap:4px;padding:2px 8px 2px 2px;border:1px solid var(--border);border-radius:99px;background:var(--surface-raised);font-size:var(--fs-caption);font-family:var(--mono)}
.chip img{width:26px;height:26px}
.chip em{font-style:normal;font-size:var(--fs-micro);color:var(--text-2);padding-left:2px;font-family:var(--font)}
.chip:hover{background:var(--surface-hover)}
.chip.boss{border-color:var(--danger-border)}
.tag{font-size:var(--fs-micro);padding:1px 6px;border-radius:99px;background:var(--surface-hover);color:var(--text-2)}
.tag.warn{background:var(--danger-soft);color:var(--danger)}
.side.narrow .wave{flex:none}
.side.narrow .chips{flex-wrap:nowrap;overflow-x:auto;padding-bottom:2px}
.shop{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.tile{display:flex;flex-direction:column;align-items:center;gap:1px;padding:4px 2px 5px;min-height:84px;border:1px solid var(--border);border-radius:var(--r);background:var(--surface-raised);font-size:var(--fs-micro);line-height:1.15}
.tile img{width:46px;height:46px;pointer-events:none}
.tile b{font-weight:500;font-size:var(--fs-micro);text-align:center}
.tile.ground::after{content:'ground';position:absolute;top:2px;right:3px;font-size:9px;color:var(--text-dim)}
.tile{position:relative}
.tile .ui-num{font-size:var(--fs-caption);color:var(--text-2)}
.tile:hover:not(:disabled){background:var(--surface-hover)}
.tile.on{border-color:var(--accent);background:var(--accent-soft)}
.tile.poor .ui-num{color:var(--danger)}
.card{display:flex;flex-direction:column;gap:var(--s2);padding:var(--s3);border:1px solid var(--border);border-radius:var(--r-lg);background:var(--surface-raised)}
.card-head{display:flex;gap:var(--s3);align-items:center}
.card-head img{width:52px;height:52px;flex:none}
.card-head b{display:block;font-size:var(--fs-body)}
.card-head>div:nth-child(2){flex:1;min-width:0}
.card-btns{display:flex;flex-direction:column;gap:4px;align-items:stretch}
.up .num{color:var(--accent);font-family:var(--mono)}
.up.poor .num{color:var(--text-2)}
.kv{display:grid;grid-template-columns:auto 1fr;gap:2px var(--s3);font-size:var(--fs-caption);margin:0}
.kv dt{color:var(--text-2)}
.kv dd{margin:0;text-align:right;font-family:var(--mono)}
.blurb{margin:0;font-size:var(--fs-caption);color:var(--text-2)}
.ups{display:grid;grid-template-columns:1fr 1fr;gap:var(--s2)}
.up{display:flex;flex-direction:column;gap:2px;align-items:stretch;padding:var(--s2);text-align:left;border:1px solid var(--accent);border-radius:var(--r);background:var(--accent-soft);min-height:72px}
.up:hover:not(:disabled){background:var(--surface-hover)}
.up .cost{color:var(--accent);font-weight:600}
.up.poor{border:1px dashed var(--border-strong);background:var(--surface-sunken);color:var(--text-2)}
.up.poor .cost{color:var(--danger);font-weight:500}
.up:disabled:not(.poor){border:1px solid var(--border);background:var(--surface-sunken);color:var(--text-dim);opacity:.7}
.up .path{font-size:var(--fs-micro);color:var(--text-2);display:flex;justify-content:space-between}
.up b{font-size:var(--fs-caption);font-weight:600}
.up small{font-size:var(--fs-micro);color:var(--text-2);line-height:1.25}
.up .cost{font-family:var(--mono);font-size:var(--fs-caption)}
.pips{display:inline-flex;gap:3px}
.pips i{width:8px;height:8px;border-radius:50%;border:1px solid var(--border-strong)}
.pips i.on{background:var(--accent);border-color:var(--accent)}
.players{display:flex;flex-direction:column}
.prow{display:flex;align-items:center;gap:var(--s2);min-height:34px;padding:2px 0;border-top:1px solid var(--border);font-size:var(--fs-ui)}
.prow:first-child{border-top:0}
.dot{display:inline-block;width:12px;height:12px;border-radius:50%;flex:none}
.nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.prow .ui-btn--sm{min-height:26px;padding:0 var(--s2)}
.lobby{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:var(--s3);background:rgba(15,17,19,.55);overflow:auto}
.lobby .ui-sheet{width:min(560px,100%);display:flex;flex-direction:column;gap:var(--s3);padding:var(--s4) var(--s5) 0}
.foot{position:sticky;bottom:0;display:flex;flex-direction:column;gap:var(--s2);padding:var(--s3) 0 var(--s4);background:var(--surface-raised)}
.lv{display:grid;grid-template-columns:1fr 1fr;gap:var(--s2)}
.field{display:flex;flex-direction:column;gap:var(--s1)}
.mini{display:block;width:100%;height:auto;border-radius:var(--r);border:1px solid var(--border);margin-bottom:var(--s1)}
.wait{display:flex;align-items:center;gap:var(--s3);color:var(--text-2);padding:var(--s2) var(--s3);border:1px dashed var(--border-strong);border-radius:var(--r);font-size:var(--fs-ui)}
#toast{position:fixed;left:50%;transform:translateX(-50%);top:58px;z-index:9;max-width:calc(100% - 24px)}
.res-table td:first-child,.res-table th:first-child{text-align:left}
.kbd-row{display:flex;justify-content:space-between;gap:var(--s3);padding:3px 0;border-top:1px solid var(--border);color:var(--text-2)}
.kbd-row:first-child{border-top:0}
.legend{display:grid;grid-template-columns:repeat(2,1fr);gap:var(--s2);margin:var(--s3) 0}
.legend em{font-style:normal;font-size:var(--fs-micro);padding:0 5px;border-radius:99px;background:var(--surface-hover)}
.legend div{display:flex;gap:var(--s2);align-items:center;font-size:var(--fs-caption);color:var(--text-2)}
.legend img{width:34px;height:34px;flex:none}
@media (max-height:820px){.mini{display:none}}
.side:not(.narrow){overflow:hidden}
.side:not(.narrow) #main{flex:1;min-height:0;overflow-y:auto}
.side:not(.narrow) #crew{flex:none}
.shopwrap,#main,#crew{display:flex;flex-direction:column;gap:var(--s3)}
.side.narrow #wave{order:1}.side.narrow #crew{order:2}.side.narrow #main{order:3}
.side.narrow .players h3{display:none}.side.narrow .players.solo{display:none}
.side.narrow .prow{min-height:42px;padding:1px 0}.side.narrow .prow .ui-btn--sm{min-height:40px;min-width:44px;padding:0 var(--s3)}.side.narrow .prow.mine{display:none}
.side.narrow:has(.players:not(.solo)) #wave .blurb{display:none}
.side.narrow .shopwrap{flex-direction:column-reverse}
.side.narrow .tile{min-height:70px;padding:3px 1px 4px}.side.narrow .tile img{width:36px;height:36px}.side.narrow .tile b{white-space:nowrap}
.side.narrow.focus #wave,.side.narrow.focus #crew{display:none}
@media (max-height:500px){.shopwrap{flex-direction:column-reverse}.side.focus #wave,.side.focus #crew{display:none}.foot{position:static}.lobby{align-items:flex-start}}
@media (max-width:480px){.topbar{gap:4px;padding:0 6px}.stat{gap:3px}.topbar .ui-btn{padding:0 6px!important}.ready-btn{min-width:0;padding:0 var(--s2)}.stat .ui-bar{display:none}.topbar .ui-btn{padding:0 var(--s2)}}
`;

