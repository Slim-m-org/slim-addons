export const CSS = `
html,body{overflow:hidden;background:var(--surface-sunken);-webkit-user-select:none;user-select:none;touch-action:none}
canvas{position:fixed;inset:0;display:block}
#ui{position:fixed;inset:0;pointer-events:none}
#ui>*{pointer-events:auto}
.hidden{display:none!important}
.icon{display:inline-block;flex:none;width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.screen{position:fixed;inset:0;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:var(--s4);padding:var(--s8) max(var(--s6),7vw);pointer-events:none}
.screen>*{pointer-events:auto}
.logo{margin:0;font-weight:600;line-height:1;font-size:clamp(40px,8vw,72px);letter-spacing:-.01em}
.logo span{color:var(--accent)}
.tag-line{margin:0;color:var(--text-2);font-size:var(--fs-body);max-width:30ch}
.menu{display:flex;flex-direction:column;gap:var(--s2);width:min(300px,100%)}
.menu .ui-btn{justify-content:flex-start}
.menu .ui-btn--primary{justify-content:center}
.stats-line{color:var(--text-2);font-size:var(--fs-caption);min-height:18px}
#lobby{position:fixed;left:var(--s4);top:var(--s4);bottom:var(--s4);width:min(360px,calc(100vw - 2*var(--s4)));display:flex;flex-direction:column;gap:var(--s3);z-index:5}
#lobby .scroll{flex:1 1 0;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:var(--s4);padding-right:var(--s1)}
#lobby .foot{flex:none;display:flex;flex-direction:column;gap:var(--s2)}
#lobby .foot .ui-btn--primary{width:100%}
#lobby .more{flex:none;display:none;text-align:center;font-size:var(--fs-caption);color:var(--text-2)}
#lobby .more.on{display:block}
h2{margin:0;font-size:var(--fs-heading);font-weight:600}
h3{margin:0 0 var(--s2);font-size:var(--fs-caption);font-weight:500;color:var(--text-2)}
.sub,.hint{margin:0;color:var(--text-2);font-size:var(--fs-caption);font-weight:400}
#lobby .row2{display:flex;gap:var(--s2)}
#lobby .row2 .ui-btn{flex:1}
#lobby header.row{display:flex;align-items:baseline;justify-content:space-between}
ul.roster{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
ul.roster li{display:flex;align-items:center;gap:var(--s3);min-height:34px;padding:var(--s1) var(--s2);border-top:1px solid var(--border)}
ul.roster li:first-child{border-top:0}
.dot{display:inline-block;width:10px;height:10px;border-radius:2px;flex:none}
.nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}
.tagpill{font-size:var(--fs-micro);color:var(--text-2);padding:0 var(--s2);border:1px solid var(--border);border-radius:99px;line-height:16px;white-space:nowrap}
.step{display:flex;align-items:center;justify-content:space-between;border:1px solid var(--border);border-radius:var(--r);padding:var(--s1);background:var(--surface-sunken)}
.step button{width:36px;height:30px;border:0;border-radius:var(--r-sm);background:var(--surface-hover);font-size:var(--fs-body)}
.step button:hover:not([disabled]){background:var(--border)}
.step button[disabled]{color:var(--text-dim);cursor:default}
.step b{font:500 var(--fs-ui) var(--mono);padding:0 var(--s2)}
.ro{padding:var(--s2) var(--s3);border:1px solid var(--border);border-radius:var(--r);background:var(--surface-sunken);color:var(--text-2)}
.ro b{color:var(--text);font-weight:500}
.ui-overlay{display:flex;z-index:30}
.ui-sheet{display:flex;flex-direction:column;gap:var(--s4);width:min(560px,100%)}
.ui-sheet header{display:flex;align-items:center;justify-content:space-between;gap:var(--s3)}
.ui-sheet header h2{margin:0}
.ui-sheet .body{display:flex;flex-direction:column;gap:var(--s4);overflow:auto}
.ui-sheet footer{display:flex;gap:var(--s2);flex-wrap:wrap;justify-content:flex-end}
.keys{display:grid;grid-template-columns:1fr auto auto;gap:var(--s2) var(--s2);align-items:center}
.keys .lab{color:var(--text-2)}
.keys .ui-btn{min-width:78px}
.keys .ui-btn.wait{border-color:var(--accent);color:var(--accent)}
.tabs{display:flex;gap:var(--s1)}
.tabs button{flex:1;min-height:34px;border:1px solid var(--border);border-radius:var(--r);background:var(--surface-sunken);font-weight:500}
.tabs button.on{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}
.empty{padding:var(--s6);text-align:center;color:var(--text-2)}
.crownline{display:flex;align-items:center;justify-content:center;gap:var(--s3);font-size:var(--fs-heading);font-weight:600;text-align:center}
.crownline .icon{width:26px;height:26px;stroke:var(--accent)}
tr.champ td{background:var(--accent-soft)}
.idle{text-align:center;color:var(--text-dim);font-size:var(--fs-caption);margin:0}
.slider{display:grid;grid-template-columns:1fr auto;gap:var(--s1) var(--s3);align-items:center}
.slider output{color:var(--text-2);font-family:var(--mono);font-size:var(--fs-caption);min-width:44px;text-align:right}
input[type=range]{grid-column:1/-1;width:100%;accent-color:var(--accent);height:24px;margin:0}
#hud{position:fixed;right:var(--s3);top:var(--s3);display:flex;gap:var(--s2);z-index:10}
#hud .ui-btn{width:36px;padding:0;background:var(--hud)}
#aim{position:fixed;left:var(--s3);top:var(--s3);z-index:10;display:flex;gap:var(--s2);align-items:center}
#aim .ui-btn{background:var(--hud);min-height:32px;padding:0 var(--s3);font-size:var(--fs-caption)}
#banner{position:fixed;left:50%;top:60px;transform:translateX(-50%);z-index:12;max-width:min(520px,calc(100vw - 120px));text-align:center}
#watch{position:fixed;left:50%;bottom:max(var(--s2),env(safe-area-inset-bottom));transform:translateX(-50%);z-index:10;width:min(440px,calc(100vw - 2*var(--s3)));height:52px;display:flex;align-items:center;gap:var(--s2);padding:0 var(--s2)}
#watch .ui-btn{flex:none;width:44px;min-height:44px;padding:0;background:var(--hud)}
#watch .who{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;text-align:center;line-height:1.25}
#watch .who b{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;font-size:var(--fs-ui)}
#watch .who span{color:var(--text-2);font-size:var(--fs-caption)}
#chip{position:fixed;left:var(--s3);bottom:var(--s3);z-index:10;font-size:var(--fs-caption);color:var(--text-2);display:flex;gap:var(--s2);align-items:center;padding:var(--s1) var(--s3)}
#pad{position:fixed;z-index:9;display:none;touch-action:none;gap:var(--s2)}
body.touch #pad.on{display:grid}
#pad button{display:flex;align-items:center;justify-content:center;border:1px solid var(--border-strong);border-radius:var(--r-lg);background:var(--hud);color:var(--text);touch-action:none;min-height:0;padding:0}
#pad button:active,#pad button.held{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}
#pad button{flex-direction:column;gap:2px}
#pad button .lab{font-size:var(--fs-micro);line-height:1;color:var(--text-2);pointer-events:none}
#pad button .icon{width:26px;height:26px;stroke-width:1.8}
#pad[data-kind=bottom]{left:0;right:0;bottom:0;padding:var(--s2) var(--s3) calc(var(--s3) + env(safe-area-inset-bottom));grid-template-columns:repeat(4,1fr);grid-template-rows:52px 72px;align-content:start;height:168px}
#pad[data-kind=sides]{inset:auto 0 0 0;height:0}
#pad[data-kind=sides] .cl{align-items:end;position:fixed;bottom:var(--s3);display:grid;gap:var(--s2);grid-template-columns:1fr 1fr;width:152px}
#pad[data-kind=sides] .cl button{height:52px}
#pad[data-kind=sides] .cl [data-b=left],#pad[data-kind=sides] .cl [data-b=right],#pad[data-kind=sides] .cl [data-b=cw],#pad[data-kind=sides] .cl [data-b=hard]{height:72px}
#pad[data-kind=sides] .cl.l{left:var(--s3)}
#pad[data-kind=sides] .cl.r{right:var(--s3)}
#pad.notarget[data-kind=sides] .cl.l [data-b=soft]{grid-column:1/-1}
#pad[data-kind=bottom] .cl{display:contents}
#pad .gone{display:none}
#pad[data-kind=bottom] [data-b=hold]{order:1}#pad[data-kind=bottom] [data-b=ccw]{order:2}#pad[data-kind=bottom] [data-b=soft]{order:3}#pad[data-kind=bottom] [data-b=target]{order:4}#pad[data-kind=bottom] [data-b=left]{order:5}#pad[data-kind=bottom] [data-b=right]{order:6}#pad[data-kind=bottom] [data-b=cw]{order:7}#pad[data-kind=bottom] [data-b=hard]{order:8}
#pad.notarget[data-kind=bottom] [data-b=soft]{grid-column:span 2}
#pad[data-kind=bottom] [data-b=left] .icon,#pad[data-kind=bottom] [data-b=right] .icon,#pad[data-kind=bottom] [data-b=cw] .icon,#pad[data-kind=bottom] [data-b=hard] .icon,#pad[data-kind=sides] [data-b=left] .icon,#pad[data-kind=sides] [data-b=right] .icon,#pad[data-kind=sides] [data-b=cw] .icon,#pad[data-kind=sides] [data-b=hard] .icon{width:32px;height:32px}
.hide-pad #pad{display:none!important}
.results-chip{position:fixed;left:50%;bottom:var(--s3);transform:translateX(-50%);z-index:12}
@media (max-width:760px){
 .screen{align-items:stretch;justify-content:flex-start;padding:var(--s8) var(--s5);gap:var(--s3)}
 .menu{width:100%}
 #lobby{left:var(--s2);right:var(--s2);top:56px;bottom:var(--s2);width:auto}
}
`;
