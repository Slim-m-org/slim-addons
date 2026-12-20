export const CSS = `
:root{--canopy:#4f8a5b;--reeds:#4a8a99;--heath:#b09a48;--crag:#8a85a8;--tile-bg:var(--surface-sunken);--gold:#c9a53c}
:root.light{--canopy:#3b7a49;--reeds:#2f7686;--heath:#8f7a22;--crag:#6d6990}
body{overflow:hidden;-webkit-user-select:none;user-select:none;touch-action:manipulation}
#app{position:fixed;inset:0}
.screen{position:absolute;inset:0;display:none;flex-direction:column;overflow:hidden}
.screen.on{display:flex}
.start,.lobby,.results{align-items:center;overflow:auto;padding:var(--s6) var(--s4)}
.hero{width:min(560px,100%);display:flex;flex-direction:column;gap:var(--s3)}
.hero-title{font-size:32px;letter-spacing:.02em}
.hero .row{display:flex;gap:var(--s2);flex-wrap:wrap}
.status{color:var(--text-2)}.status.bad{color:var(--danger)}
.saved{display:flex;flex-direction:column;gap:var(--s2)}
.saved .ui-row{gap:var(--s3)}
.cover{width:100%;border-radius:var(--r-lg);display:block;aspect-ratio:16/7;background:var(--surface-sunken)}
.seat{display:flex;align-items:center;gap:var(--s3);padding:var(--s2) 0}
.seat .grow{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.play .grow{flex:1;min-width:0}
.screen.play.on{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto auto minmax(0,1fr) auto auto;grid-template-areas:"top" "mine" "opps" "board" "tut" "dock"}
.top{grid-area:top;display:flex;align-items:center;gap:6px;padding:6px var(--s2);border-bottom:1px solid var(--border);background:var(--surface);min-height:44px;min-width:0}
.minebox{grid-area:mine}.oppsbox{grid-area:opps;min-width:0}.boardwrap{grid-area:board;min-height:0;min-width:0;padding:6px var(--s2)}.side{grid-area:side;display:none}.tut{grid-area:tut}.dock{grid-area:dock}
.pips{display:flex;gap:4px;flex:none}.pips i{width:9px;height:9px;border-radius:50%;border:1px solid var(--border-strong)}.pips i.on{background:var(--accent);border-color:var(--accent)}.pips i.done{background:var(--text-dim);border-color:var(--text-dim)}
.chip{display:inline-flex;align-items:center;gap:6px;min-height:28px;padding:0 10px;border:1px solid var(--border);border-radius:99px;background:var(--surface-raised);font-size:var(--fs-caption);color:var(--text-2);min-width:0;flex:0 1 auto;overflow:hidden;white-space:nowrap;cursor:pointer;color:var(--text-2)}.chip .lead{color:var(--text-dim)}
.chip b{color:var(--text);font-weight:600;overflow:hidden;text-overflow:ellipsis}.chip .ui-dim{overflow:hidden;text-overflow:ellipsis}
.menubtn{flex:none;display:inline-flex;align-items:center;gap:6px}.menubtn svg{width:18px;height:18px;fill:currentColor;stroke:none}
.minebox{padding:4px var(--s2);min-height:36px;display:flex;align-items:center}
.mine,.minebox .mine{display:flex;align-items:center;gap:var(--s3);flex-wrap:wrap;min-width:0;width:100%}
.mine .foods{display:flex;gap:6px}
.fcount{display:inline-flex;align-items:center;gap:3px;padding:2px 8px 2px 4px;border:1px solid var(--border);border-radius:99px;background:var(--surface-raised)}.fcount b{font:600 13px var(--mono)}.fcount.zero{opacity:.5}
.mstat{display:inline-flex;align-items:center;gap:4px;color:var(--text-2);font-size:var(--fs-caption)}.mstat b{color:var(--text);font:600 13px var(--mono)}.mstat svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.6}.mstat.total{margin-left:auto}
.lookat{color:var(--text-2);font-size:var(--fs-caption)}
.oppsbox:empty{display:none}.opps{position:relative;display:flex;gap:6px;overflow-x:auto;padding:0 var(--s2) 4px;scrollbar-width:none}
.opp{flex:none;display:flex;flex-direction:column;gap:2px;min-width:132px;padding:4px 10px;border:1px solid var(--border);border-radius:var(--r-lg);background:var(--surface);text-align:left}
.opp.active{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent-ring)}.opp.viewing{background:var(--accent-soft)}
.opp .nm{display:flex;gap:6px;align-items:center;font-weight:600;min-width:0}.opp .who{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.opp .mini{display:grid;grid-template-columns:repeat(4,1fr);gap:2px}
.opp .mini i{height:4px;border-radius:2px;background:var(--surface-hover)}
.opp .mini i.canopy.f{background:var(--canopy)}.opp .mini i.reeds.f{background:var(--reeds)}.opp .mini i.heath.f{background:var(--heath)}.opp .mini i.crag.f{background:var(--crag)}
.meta{display:flex;gap:var(--s2);font-size:var(--fs-micro);color:var(--text-2);align-items:center;flex-wrap:wrap}.meta b{color:var(--text)}
.away{color:var(--warn);font-size:var(--fs-micro)}
.board{height:100%;display:grid;grid-template-rows:repeat(4,minmax(0,1fr));gap:5px;max-width:1000px;margin:0 auto}
.brow{--hab:var(--canopy);position:relative;display:grid;grid-template-columns:26px repeat(4,minmax(0,1fr));gap:5px;padding:4px;border:1px solid color-mix(in srgb,var(--hab) 55%,var(--border));border-radius:var(--r-lg);background:color-mix(in srgb,var(--hab) 16%,var(--surface));min-height:0;overflow:hidden}
.brow.canopy{--hab:var(--canopy)}.brow.reeds{--hab:var(--reeds)}.brow.heath{--hab:var(--heath)}.brow.crag{--hab:var(--crag)}
.brow>*{position:relative;min-width:0;min-height:0}
.brow .scene{position:absolute;inset:0;background-size:cover;background-position:center;opacity:.28;pointer-events:none}
.brow.legal{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent-ring);cursor:pointer}
.lab{display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:2px;padding:4px 0;border-radius:var(--r-sm);background:var(--hab);color:#fff}
.lab svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.lab .hn{writing-mode:vertical-rl;transform:rotate(180deg);font-size:var(--fs-micro);font-weight:600;letter-spacing:.06em;text-transform:uppercase}
.lab .bn{font:600 10px var(--mono);padding:0 3px;border-radius:99px;background:rgba(0,0,0,.28)}.lab .bn.on{background:#fff;color:#222}
.slot{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:1px dashed color-mix(in srgb,var(--hab) 45%,var(--border-strong));border-radius:var(--r);color:var(--text-2);font-size:var(--fs-micro);text-align:center;padding:2px;background:color-mix(in srgb,var(--surface) 35%,transparent)}
.slot.next{border-style:solid;color:var(--text)}.slot.next.gain{border-color:var(--accent);background:var(--accent-soft)}
.slot svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.8;opacity:.7}.slot small{color:var(--text-2);font-size:10px;line-height:1.1}.slot b{font-weight:600;line-height:1.1}
.tile,.hcard{position:relative;display:flex;flex-direction:column;gap:2px;padding:0;border:1px solid var(--border-strong);border-radius:var(--r);background:var(--surface-raised);text-align:left;min-width:0;overflow:hidden}
.tile{height:100%}
.art{position:relative;display:block;flex:0 0 40%;min-height:0;overflow:hidden}
.art canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.tile .nm,.hcard .nm{padding:0 5px;font-size:12px;font-weight:600;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pts{position:absolute;top:3px;left:3px;min-width:18px;height:18px;border-radius:9px;background:var(--surface-raised);border:1px solid var(--border-strong);font:600 11px/16px var(--mono);text-align:center;padding:0 4px;color:var(--text)}
.reactdot{position:absolute;top:5px;right:5px;width:8px;height:8px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 2px var(--surface-raised)}
.fxl{display:flex;gap:4px;align-items:flex-start;padding:0 5px;font-size:11px;line-height:1.2;color:var(--text-2);flex:1 1 0;min-height:0;overflow:hidden}
.fxl>.ui-icon{flex:none;margin-top:1px}.fxl svg{width:11px;height:11px;fill:none;stroke:var(--accent);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.fxl>span:last-child{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.fxl .fi{vertical-align:-2px;margin:0 1px}
.eggs{display:flex;gap:3px;min-height:12px;align-items:center;padding:0 5px 3px}.eggs i{width:8px;height:10px;border-radius:50% 50% 50% 50%/60% 60% 40% 40%;border:1px solid var(--text-dim)}.eggs i.on{background:#f2ead3;border-color:#bfb48f}.eggs.none{font-size:var(--fs-micro);color:var(--text-dim)}
.boardwrap[data-size=tiny] .lab .hn{display:none}.boardwrap[data-size=compact] .fxl{display:none}.boardwrap[data-size=compact] .art{flex:1 1 0}.boardwrap[data-size=compact] .tile .nm{font-size:10px;padding:0 3px}.boardwrap[data-size=compact] .eggs{padding:0 3px 2px;gap:2px}.boardwrap[data-size=compact] .eggs i{width:6px;height:8px}.boardwrap[data-size=compact] .slot small{display:none}
.boardwrap[data-size=compact] .brow{gap:3px;padding:3px;grid-template-columns:22px repeat(4,minmax(0,1fr))}
.tile.pick{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent-ring);cursor:pointer}
.tile.chosen{border-color:var(--accent);background:var(--accent-soft)}
.tile.fx{animation:fx .7s var(--ease)}
@keyframes fx{0%{box-shadow:0 0 0 0 var(--accent-ring);transform:none}35%{box-shadow:0 0 0 6px var(--accent-ring);transform:translateY(-3px)}100%{box-shadow:0 0 0 0 transparent;transform:none}}
.nomotion .tile.fx{animation:none;outline:2px solid var(--accent)}
.float{position:absolute;left:50%;bottom:22%;transform:translateX(-50%);padding:1px 6px;border-radius:99px;background:var(--accent);color:var(--accent-on);font:600 11px/16px var(--mono);pointer-events:none;animation:rise 1s var(--ease) forwards;white-space:nowrap;z-index:3}
.float.queued{animation:none;bottom:3px;left:auto;right:3px;transform:none}
@keyframes rise{to{transform:translate(-50%,-26px);opacity:0}}
.market{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--s2)}
.panel{padding:var(--s2) var(--s3);border:1px solid var(--border);border-radius:var(--r-lg);background:var(--surface)}
.panel h3{margin:0 0 6px;font-size:var(--fs-micro);font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--text-2)}
.tokens{display:flex;gap:6px;flex-wrap:wrap}
.tok{display:inline-flex;align-items:center;justify-content:center;width:42px;height:42px;border:1px solid var(--border-strong);border-radius:50%;background:var(--surface-raised)}
.tok.pick{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent-ring);cursor:pointer}.tok.chosen{background:var(--accent-soft);border-color:var(--accent)}
.tok img{pointer-events:none}
.display{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px}
.display .hcard{flex:none;width:112px;height:128px}
.fi{display:inline-block}.fi.any{width:15px;height:15px;border:1px solid var(--text-dim);border-radius:50%;font:600 10px/13px var(--mono);text-align:center;color:var(--text-2)}
.cost{display:inline-flex;gap:2px;align-items:center;flex-wrap:wrap;padding:0 5px}
.hcard .hmeta{display:flex;align-items:center;justify-content:space-between;gap:4px;padding-right:5px}.hcard .hmeta .nm{flex:1;min-width:0}
.dock{border-top:1px solid var(--border);background:var(--surface);padding:6px var(--s2) calc(6px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:6px;min-height:0;max-height:52vh;overflow:auto}
.turn{display:flex;align-items:center;gap:var(--s2);min-height:26px;flex-wrap:wrap}
.turn .msg{flex:1 1 120px;min-width:0;font-weight:600;overflow-wrap:anywhere}.turn .left{flex:none;white-space:nowrap;font-size:var(--fs-caption);color:var(--text-2)}
.reason{padding:4px var(--s2);border-radius:var(--r);background:var(--surface-sunken);border:1px solid var(--border-strong);font-size:var(--fs-caption)}
.turn.yours{border-radius:var(--r);padding:2px 8px;background:var(--accent);color:var(--accent-on)}.turn.yours .msg,.turn.yours .left,.turn.yours .nudgenote{color:var(--accent-on)}.turn.yours .ui-btn{color:var(--text)}
.screen.play.myturn::after{content:'';position:absolute;inset:0;border:3px solid var(--accent);pointer-events:none;z-index:5}
.screen.play.arrive::after{animation:arrive 1.4s var(--ease)}
@keyframes arrive{0%,50%{box-shadow:inset 0 0 0 10px var(--accent-ring)}100%{box-shadow:inset 0 0 0 0 transparent}}
.reason.nudged{border-color:var(--accent);background:var(--accent-soft);font-weight:600}
.nudgebox{display:inline-flex;align-items:center;gap:var(--s2);flex-wrap:wrap}.nudgenote{font-size:var(--fs-caption)}
.ui-notice--call{border-color:var(--accent);background:var(--accent);color:var(--accent-on);font-weight:600;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.35)}
.panelhead{display:flex;align-items:center;justify-content:space-between;gap:var(--s2);margin-bottom:6px}.panelhead h3{margin:0}
.decktop{display:flex;flex-direction:column;gap:var(--s2);flex:none}.decktop>*{flex:none}.decklab{margin:var(--s2) 0 0;font-size:var(--fs-micro);font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--text-2)}
.deckcount{margin:0}.faceup{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:var(--s3);align-items:start}.faceup .fcard{margin:0;width:100%}
.faceup.compact{display:flex;overflow-x:auto}.faceup.compact .hcard{flex:none;width:124px;height:150px}
.gone{display:flex;flex-wrap:wrap;gap:4px;margin:0}.gonebird{cursor:pointer;border:0}
.habfilter{display:flex;gap:6px;flex-wrap:wrap}.habfilter .ui-btn[aria-pressed=true]{border-color:var(--accent);background:var(--accent-soft)}
.birdlist{display:flex;flex-direction:column;gap:6px;max-height:44vh;overflow:auto;padding-right:2px}
.birdrow{display:flex;flex-direction:column;gap:3px;padding:6px 8px;border:1px solid var(--border);border-radius:var(--r);background:var(--surface-raised);text-align:left;flex:none}
.birdrow .brn{display:flex;justify-content:space-between;gap:var(--s2)}.birdrow .brp{font:600 13px var(--mono);color:var(--gold)}
.birdrow .brh{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.birdrow .brx{font-size:var(--fs-caption)}
.actions{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.actions .act{display:flex;flex-direction:column;align-items:center;gap:1px;min-height:48px;padding:4px;border:1px solid var(--border-strong);border-radius:var(--r-lg);background:var(--surface-raised);font-weight:600}
.actions .act small{font-weight:400;color:var(--text-2);font-size:var(--fs-micro);text-align:center;line-height:1.15}
.actions .act.off{opacity:.55}
.actions .act svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.tray{display:flex;gap:6px;overflow-x:auto;padding:2px 0 4px;flex:none}
.hcard{flex:none;width:150px;height:150px;cursor:pointer}.hcard .art{flex:0 0 46px}
.hcard .why{font-size:10px;line-height:1.15;padding:0 5px;color:var(--text-2)}
.hcard .habs{display:flex;gap:3px}.hb{width:8px;height:8px;border-radius:50%;display:inline-block}.hb.canopy{background:var(--canopy)}.hb.reeds{background:var(--reeds)}.hb.heath{background:var(--heath)}.hb.crag{background:var(--crag)}
.hcard.ok{border-color:var(--accent)}
.hcard.no{opacity:.6}
.hcard.sel{border-color:var(--accent);background:var(--accent-soft);box-shadow:0 0 0 2px var(--accent-ring)}
.empty{color:var(--text-dim);padding:var(--s3)}
.prompt{padding:var(--s2) var(--s3);border:1px solid var(--accent);border-radius:var(--r-lg);background:var(--accent-soft);display:flex;flex-direction:column;gap:6px}
.prompt .btns{display:flex;gap:var(--s2);flex-wrap:wrap}
.prompt b{font-weight:600}
.prompt.paying{flex-direction:row;flex-wrap:wrap;align-items:center;gap:6px var(--s3);padding:6px var(--s2)}
.payfor{display:flex;align-items:center;gap:var(--s2);min-width:0}.payfor .art{flex:none;width:56px;height:36px;border-radius:var(--r-sm)}.payfor .art .pts,.payfor .art .reactdot{display:none}.payfor .meta{flex-direction:column;align-items:flex-start;gap:2px}
.pay{display:flex;gap:var(--s2);flex-wrap:wrap;align-items:center}
.stepper{display:inline-flex;align-items:center;gap:4px;padding:2px;border:1px solid var(--border);border-radius:99px;background:var(--surface-raised)}.stepper b{min-width:14px;text-align:center;font:600 13px var(--mono)}
.stepper button{width:28px;height:28px;border:0;border-radius:50%;background:var(--surface-hover);font-weight:700;color:var(--text)}
.payhint{font-size:var(--fs-caption)}.prompt.paying .btns{margin-left:auto;flex:none}
.log{display:flex;flex-direction:column;gap:2px;font-size:var(--fs-caption);overflow:auto;max-height:150px}
.log .ln{padding:2px 0;border-bottom:1px solid var(--border);color:var(--text-2)}
.log .k-act{color:var(--text);font-weight:500}.log .k-round{color:var(--accent)}.log .k-react{padding-left:var(--s3)}
.fold{border-top:1px solid var(--border);font-size:var(--fs-caption);color:var(--text-2)}.fold:first-of-type{border-top:0}
.fold summary{cursor:pointer;padding:5px 0;color:var(--text);list-style:none}.fold summary::-webkit-details-marker{display:none}
.fold summary::before{content:"+";display:inline-block;width:14px;color:var(--text-dim)}.fold[open] summary::before{content:"-"}
.fold.now summary{color:var(--accent);font-weight:600}.fold p{margin:0 0 6px 14px}
.side .market{grid-template-columns:minmax(0,1fr)}
.roundbox p{margin:0 0 5px;font-size:var(--fs-caption);color:var(--text-2)}.roundbox p b{color:var(--text)}.roundbox .panel{border:0;padding:0;background:none}
.side .display .hcard{height:128px}.side .display .hcard .art{flex:0 0 36px}

@media (min-width:1000px) and (min-height:600px){
.screen .recap{left:calc((100% - 340px)/2);width:min(420px,calc(100% - 340px - 16px))}
.screen.play.on{grid-template-columns:minmax(0,1fr) 340px;grid-template-rows:auto auto minmax(0,1fr) auto auto;grid-template-areas:"top top" "mine side" "board side" "tut side" "dock side"}
.side{display:flex;flex-direction:column;gap:var(--s2);padding:var(--s2);border-left:1px solid var(--border);background:var(--surface);overflow:hidden;min-height:0}
.side .oppsbox{grid-area:auto}.side .opps{flex-direction:column;padding:0;overflow:visible}.side .opp{min-width:0}
.side .log{max-height:none;flex:1;min-height:0}.side .panel:last-child{flex:1;min-height:60px;display:flex;flex-direction:column;overflow:hidden}
.chip .ui-dim{display:inline}
}
@media (max-width:999px),(max-height:599px){.chip .ui-dim{display:none}}
@media (max-width:999px) and (min-height:521px){
.hcard{width:124px;height:140px}.hcard .art{flex:1 1 0;min-height:30px}.hcard .fxl{flex:0 0 auto}.hcard .fxl>span:last-child{-webkit-line-clamp:2}.hcard .why{display:none}
.display .hcard{width:124px;height:140px}
}
@media (max-width:999px) and (min-height:521px){.screen.play .tut{margin:4px var(--s2) 0;padding:6px 8px;max-height:20vh}.screen.play .tut p{font-size:var(--fs-caption);margin:0 0 4px}}
@media (max-width:480px){.actions .act small{font-size:10px}.actions .act{min-height:48px}.menubtn .mtxt{display:none}.mine .mstat.total{margin-left:0}}
@media (max-height:520px) and (min-width:600px){
.screen.play.on{grid-template-columns:minmax(0,1fr) 300px;grid-template-rows:auto auto auto auto minmax(0,1fr);grid-template-areas:"top top" "board mine" "board opps" "board tut" "board dock"}
.top{min-height:36px;padding:3px var(--s2)}
.dock{border-top:0;border-left:1px solid var(--border);max-height:none;padding:4px 6px}
.hcard{width:98px;height:96px}.hcard .fxl{display:none}.hcard .art{flex:1 1 0}.hcard .why{display:none}
.tray{flex-wrap:wrap;overflow:visible}
.actions .act{min-height:36px;flex-direction:row;justify-content:center;gap:6px}.actions .act small{display:none}
.actions{grid-template-columns:1fr 1fr}
.turn{min-height:22px}.tut{margin:0 6px;max-height:34vh}
.display .hcard{width:98px;height:100px}
.boardwrap{padding:4px}
.recentbox.yourturn{display:none}
.screen .recap{left:calc((100% - 300px)/2);width:calc(100% - 300px - 16px);max-width:420px;top:42px;max-height:calc(100% - 50px)}
}
.recent{display:flex;gap:var(--s2);align-items:flex-start;padding:4px var(--s2);border:1px solid var(--border);border-radius:var(--r);background:var(--surface-sunken)}
.recent .rlines{flex:1;min-width:0;display:flex;flex-direction:column;font-size:var(--fs-caption)}
.recent .ln{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--text-2)}.recent .ln.k-act{color:var(--text);font-weight:600}.recent .ln.k-round{color:var(--accent)}.recent .ln.k-react{padding-left:var(--s3)}
.recap{position:absolute;left:50%;top:56px;transform:translateX(-50%);z-index:12;width:min(420px,92%);max-height:50%;overflow:auto;display:flex;flex-direction:column;gap:4px;padding:var(--s3);border:1px solid var(--accent);border-radius:var(--r-lg);background:var(--surface-raised);box-shadow:0 8px 28px rgba(0,0,0,.4);font-size:var(--fs-caption)}
.recap p{margin:0}.recap .stand{display:flex;flex-wrap:wrap;gap:4px 12px;color:var(--text)}.recap .stand .lead{font-weight:700;color:var(--accent)}.recap .ui-btn{align-self:flex-end}
.guide{display:flex;flex-direction:column;gap:4px;padding:var(--s2) var(--s3);border:1px solid var(--border);border-radius:var(--r-lg);background:var(--surface-sunken)}.guide p{margin:0;font-size:var(--fs-caption);color:var(--text-2)}
.howto{margin:0;font-size:var(--fs-caption)}
.keyhint{display:none;margin-left:6px;padding:0 5px;border:1px solid var(--border-strong);border-radius:4px;font:600 10px/14px var(--mono);font-style:normal;color:var(--text-2)}
@media (hover:hover) and (pointer:fine){.keyhint{display:inline-block}}
.banner{position:absolute;left:50%;top:56px;transform:translateX(-50%);z-index:12;display:none;max-width:min(520px,92%)}
.banner.on{display:block}
.sheet-body{display:flex;flex-direction:column;gap:var(--s3)}
.ui-sheet.wide{width:min(720px,100%)}
.fcard{display:flex;flex-direction:column;gap:6px;width:min(300px,100%);margin:0 auto}
.fcard .art{border-radius:var(--r);border:1px solid var(--border)}
.fcard .ft{display:flex;justify-content:space-between;align-items:baseline}.fcard .big{font-size:var(--fs-heading)}.fcard .bigpts{font:600 22px var(--mono);color:var(--gold)}
.fcard .latin{font-style:italic;font-size:var(--fs-caption)}
.fcard .facts{display:flex;gap:6px;flex-wrap:wrap}
.fcard .row2{display:flex;align-items:center;gap:var(--s3)}.fcard .row2 .ui-label{margin:0}
.fcard .fx{margin:0;color:var(--text);padding:var(--s2);border-radius:var(--r);background:var(--surface-sunken)}
.fcard .blurb{margin:0;color:var(--text-2)}
.hbp.canopy{background:var(--canopy);color:#fff}.hbp.reeds{background:var(--reeds);color:#fff}.hbp.heath{background:var(--heath);color:#fff}.hbp.crag{background:var(--crag);color:#fff}
.hover-card{max-height:calc(100vh - 16px);overflow:hidden;position:fixed;z-index:30;pointer-events:none;padding:var(--s3);border:1px solid var(--border-strong);border-radius:var(--r-lg);background:var(--surface-raised);box-shadow:0 8px 28px rgba(0,0,0,.4)}
.score td.big,.score th.big{font-weight:700}
.tut{flex:none;margin:var(--s2) var(--s3) 0;display:none;max-height:28vh;overflow:auto}.tut p{font-size:var(--fs-ui)}
.tut.on{display:block}
.tut p{margin:0 0 var(--s2)}
.glow{box-shadow:0 0 0 3px var(--accent-ring)!important;border-color:var(--accent)!important}
.tabsbar{display:flex;gap:var(--s2)}
.rules h3{margin:var(--s4) 0 var(--s1);font-size:var(--fs-body)}.rules p,.rules li{margin:var(--s1) 0}
.rules .tbl{width:100%;border-collapse:collapse;font-size:var(--fs-caption)}.rules .tbl td,.rules .tbl th{border-top:1px solid var(--border);padding:4px 6px;text-align:left}
.away{color:var(--warn);font-size:var(--fs-micro)}
.lobby{justify-content:center}
.lobbywrap{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--s4);width:min(980px,100%);align-items:start}
@media (min-width:860px){.lobbywrap{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
.lobbywrap .hero{width:100%;max-width:none}
.gallery{display:grid;grid-template-columns:1fr 1fr;gap:var(--s2)}
.gtile{position:relative;border-radius:var(--r-lg);overflow:hidden;border:1px solid var(--border);aspect-ratio:8/5}
.gtile canvas{position:absolute;inset:0;width:100%!important;height:100%!important;object-fit:cover;object-position:center 70%;display:block}
.lenhint{display:block;margin-top:var(--s2)}.lvl{display:block;margin-top:var(--s3);margin-bottom:var(--s1)}.saved .ui-row{flex-wrap:wrap}.saved .grow{flex:1 1 100%}
.gtile span{position:absolute;left:8px;bottom:6px;padding:1px 8px;border-radius:99px;background:rgba(0,0,0,.45);color:#fff;font-size:var(--fs-micro);font-weight:600;letter-spacing:.06em;text-transform:uppercase}
@media (max-width:859px){.gallery{grid-template-columns:repeat(4,1fr)}.gtile span{display:none}}
.results{justify-content:flex-start;overflow:auto;background:color-mix(in srgb,var(--gold) 7%,var(--surface))}
.res{width:min(1120px,100%);display:flex;flex-direction:column;gap:var(--s5);margin:0 auto;padding:var(--s4)}
.res h2{margin:0;font-size:var(--fs-title)}.res p{margin:0}
.winner{display:flex;align-items:center;gap:var(--s4);padding:var(--s4);border:1px solid color-mix(in srgb,var(--gold) 45%,var(--border));border-radius:var(--r-lg);background:color-mix(in srgb,var(--gold) 12%,var(--surface-raised))}
.heroart{width:160px;height:100px;border-radius:var(--r);flex:none;object-fit:cover}
.restop{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--s4)}
@media (min-width:900px){.restop{grid-template-columns:minmax(300px,2fr) minmax(0,3fr)}}
.resleft{display:flex;flex-direction:column;gap:var(--s4)}
.podium{display:flex;align-items:flex-end;justify-content:center;gap:var(--s2);padding:var(--s3) 0}
.place{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0;flex:1 1 0;max-width:180px}
.place .pname{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.place .ptotal{font:600 22px var(--mono)}
.place .bar{width:100%;border-radius:var(--r-lg) var(--r-lg) 0 0;background:var(--surface-hover);border:1px solid var(--border-strong);display:flex;align-items:flex-start;justify-content:center;padding-top:6px;color:var(--text-2);font:600 16px var(--mono)}
.place.rank1 .bar{background:color-mix(in srgb,var(--gold) 30%,var(--surface-raised));border-color:var(--gold);color:var(--text)}
.facts2{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:var(--s3)}
.fact{display:flex;flex-direction:column;gap:2px;padding:var(--s3);border:1px solid var(--border);border-radius:var(--r-lg);background:var(--surface-raised)}
.fact small{color:var(--text-2);text-transform:uppercase;letter-spacing:.06em;font-size:var(--fs-micro)}.fact span{color:var(--text-2);font-size:var(--fs-caption)}
.scrollx{max-width:100%;overflow-x:auto}.res>*{min-width:0}.score{width:100%;border-collapse:collapse;background:var(--surface-raised);border-radius:var(--r-lg)}.score td,.score th{padding:6px 10px;border-top:1px solid var(--border);text-align:left}.score th{border-top:0;color:var(--text-2);font-weight:600}
.score td small{display:block;color:var(--text-2);font-size:var(--fs-micro)}.score td.num,.score th:not(:first-child){text-align:right;font-family:var(--mono)}.score tr.sum td{font-weight:700;border-top:2px solid var(--border-strong)}
.score tr.sub td{color:var(--text-2);font-size:var(--fs-caption);padding-left:var(--s6)}
.valleys{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:var(--s3);align-content:start}
.valley{display:flex;flex-direction:column;gap:4px;padding:var(--s3);border:1px solid var(--border);border-radius:var(--r-lg);background:var(--surface-raised)}
.vrow{display:flex;gap:4px;min-height:44px;padding:3px;border-radius:var(--r);background:color-mix(in srgb,var(--hab) 18%,var(--surface))}
.vrow.canopy{--hab:var(--canopy)}.vrow.reeds{--hab:var(--reeds)}.vrow.heath{--hab:var(--heath)}.vrow.crag{--hab:var(--crag)}
.vbird{display:flex;flex-direction:column;align-items:center;width:64px}.vbird canvas{width:64px!important;height:40px!important;border-radius:var(--r-sm)}.vbird small{font-size:9px;max-width:64px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--text-2)}
.reasons .fold p{margin:0 0 4px 14px}
.res .row{display:flex;gap:var(--s3);align-items:center;flex-wrap:wrap}
@media (max-width:600px){.heroart{display:none}}
`;
