export const CSS = `
html,body{overflow:hidden;background:var(--surface-sunken);-webkit-user-select:none;user-select:none;touch-action:none}
canvas{position:fixed;inset:0;display:block}
#ui{position:fixed;inset:0;pointer-events:none}
#ui>*{pointer-events:auto}
.hidden{display:none!important}
.icon{display:inline-block;flex:none;width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
.screen{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--s4);text-align:center;padding:var(--s6);background:linear-gradient(0deg,rgba(15,17,19,.7),rgba(15,17,19,.2))}
.logo{margin:0;font-weight:600;line-height:1.05;font-size:clamp(36px,8vw,56px)}
.logo span{color:var(--accent);margin-left:.25em}
.tag-line{margin:0;color:var(--text-2);font-size:var(--fs-body)}
.row{display:flex;gap:var(--s3);flex-wrap:wrap;justify-content:center}
.stats-line{color:var(--text-2);font-size:var(--fs-caption);min-height:20px}
.who{color:var(--text-dim);font-size:var(--fs-caption)}
.who b{color:var(--text);font-weight:500}
#lobby{position:fixed;right:var(--s4);top:var(--s4);bottom:72px;width:340px;display:flex;flex-direction:column;gap:var(--s3)}
#lobby .scroll{flex:1 1 0;min-height:0;overflow:auto;padding-bottom:var(--s3);display:flex;flex-direction:column;gap:var(--s3);padding-right:var(--s1)}
#lobby .more{flex:none;visibility:hidden;text-align:center;font-size:var(--fs-caption);color:var(--text-2);padding-top:var(--s2);border-top:1px solid transparent}
#lobby .more.on{visibility:visible;border-top-color:var(--border)}
#lobby .foot{flex:none;display:flex;flex-direction:column;gap:var(--s2)}
#lobby .foot .ui-btn--primary{width:100%}
h2{margin:0;font-size:var(--fs-heading);font-weight:600}
h3{margin:0 0 var(--s2);font-size:var(--fs-caption);font-weight:500;color:var(--text-2)}
.sub,.hint{margin:0;color:var(--text-2);font-size:var(--fs-caption);font-weight:400}
#lobby .hint{margin-top:var(--s2)}
ul.roster{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
ul.roster li{display:flex;align-items:center;gap:var(--s3);min-height:36px;padding:var(--s1) var(--s2);border-top:1px solid var(--border)}
ul.roster li:first-child{border-top:0}
.dot{display:inline-block;width:12px;height:12px;border-radius:50%;flex:none}
.nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}
.wait{display:flex;align-items:center;gap:var(--s3);color:var(--text-2);padding:var(--s2) var(--s3);border:1px dashed var(--border-strong);border-radius:var(--r);font-size:var(--fs-ui)}
.wait i{width:8px;height:8px;border-radius:50%;background:var(--accent);animation:pulse 1.2s infinite ease-in-out}
@keyframes pulse{0%,100%{opacity:.3}50%{opacity:1}}
.field{display:flex;flex-direction:column}
.step{display:flex;align-items:center;justify-content:space-between;border:1px solid var(--border);border-radius:var(--r);padding:var(--s1);background:var(--surface-sunken)}
.step button{width:32px;height:28px;border:0;border-radius:var(--r-sm);background:var(--surface-hover);font-size:var(--fs-body)}
.step button:hover:not([disabled]){background:var(--border)}
.step button[disabled]{color:var(--text-dim);cursor:default}
.step b{font:500 var(--fs-ui) var(--mono);white-space:nowrap;padding:0 var(--s2)}
.step-field{flex-direction:row!important;align-items:center;justify-content:space-between;gap:var(--s3)}
.step-field h3{margin:0}
.step-field .step{flex:1;min-width:150px;max-width:200px}
kbd{display:inline-block;min-width:22px;padding:1px 6px;border:1px solid var(--border-strong);border-radius:var(--r-sm);background:var(--surface-raised);font:500 var(--fs-caption)/18px var(--mono);text-align:center}
.ui-overlay{display:flex;z-index:30}
.ui-sheet{display:flex;flex-direction:column;gap:var(--s4);width:min(560px,100%)}
.ui-sheet header{display:flex;align-items:center;justify-content:space-between;gap:var(--s3)}
.ui-sheet header h2{margin:0}
th,td{vertical-align:middle}
tr.champ td{background:var(--accent-soft)}
.champ-name{font-size:var(--fs-heading);font-weight:600;text-align:center;margin:0}
.crown{display:block;margin:0 auto;width:40px;height:40px;stroke:var(--accent);fill:none;stroke-width:1.5}
.idle{text-align:center;color:var(--text-dim);font-size:var(--fs-caption);margin:0}
.awards{display:flex;gap:var(--s2);flex-wrap:wrap;justify-content:center;margin:0}
.awards span{padding:2px var(--s3);border-radius:99px;background:var(--surface-hover);font-size:var(--fs-caption);color:var(--text-2)}
.slider{display:grid;grid-template-columns:1fr auto;gap:var(--s1) var(--s3);align-items:center}
.slider output{color:var(--text-2);font-family:var(--mono);font-size:var(--fs-caption);min-width:38px;text-align:right}
input[type=range]{grid-column:1/-1;width:100%;accent-color:var(--accent);height:24px;margin:0}
.topbar{z-index:10;position:fixed;right:var(--s3);bottom:var(--s3);display:flex;gap:var(--s2)}
.topbar .ui-btn{width:36px;padding:0;background:var(--hud)}
.chip{position:fixed;left:var(--s3);bottom:var(--s3);display:flex;gap:var(--s2);align-items:center;padding:var(--s1) var(--s3);font-size:var(--fs-caption);color:var(--text-2)}
.chip i{width:8px;height:8px;border-radius:50%;background:var(--ok)}
.chip.warn i{background:var(--warn)}
.banner{position:fixed;left:50%;top:70px;transform:translateX(-50%);border-color:var(--warn);color:var(--text)}
.help-grid{display:grid;grid-template-columns:auto 1fr;gap:var(--s2) var(--s4);align-items:center}
.keys{display:flex;gap:var(--s1);flex-wrap:wrap;align-items:center}
.pk{display:grid;grid-template-columns:40px 1fr;gap:var(--s3);align-items:center}
.pk canvas{position:static;width:40px;height:40px}
.pk-list{display:flex;flex-direction:column;gap:var(--s2)}
ul.plain{margin:0;padding-left:var(--s5);color:var(--text-2);font-size:var(--fs-caption);display:flex;flex-direction:column;gap:var(--s1)}
ul.plain b{color:var(--text);font-weight:500}
.pick-note{margin-top:var(--s2)}
.field .ui-seg>button{flex:1 1 auto;min-width:72px;padding:0 var(--s2)}
.pk b{display:block}
.pk span{color:var(--text-2);font-size:var(--fs-caption)}
.big-msg{text-align:center;padding:var(--s2) var(--s1)}
.big-msg p{margin:var(--s2) 0 0;color:var(--text-2)}
#stick{position:fixed;width:124px;height:124px;border-radius:50%;border:1px solid var(--border-strong);background:var(--hud);display:none;pointer-events:none}
#knob{position:absolute;left:36px;top:36px;width:52px;height:52px;border-radius:50%;background:var(--text-2)}
#tbtns{position:fixed;right:14px;bottom:14px;display:none;grid-template-columns:auto auto;gap:var(--s3);align-items:end;justify-items:end}
body.touch.playing #tbtns{display:grid}
body.out #tbtns{display:none!important}
#tuse{grid-column:2;grid-row:1}
#thop{grid-column:1;grid-row:2}
#tdash{grid-column:2;grid-row:2}
#tbtns button{width:80px;height:80px;border-radius:50%;border:1px solid var(--accent);background:var(--hud);color:var(--accent);font-weight:600;font-size:var(--fs-ui)}
#tbtns button#tuse{width:60px;height:60px;border-color:var(--border-strong);color:var(--text-2);font-size:var(--fs-caption);padding:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0}
#tuse canvas{position:static;width:34px;height:34px;display:none}
#tuse.has canvas{display:block}
#tuse.has{border-color:var(--ok)!important;color:var(--text)!important}
#tuse.has span{font-size:10px;line-height:10px}
@media (min-aspect-ratio:6/5){#tbtns{bottom:56px}}
#tbtns button#thop{width:70px;height:70px;border-color:var(--text-2);color:var(--text)}
@media (min-width:901px){.screen{align-items:flex-start;text-align:left;padding-left:max(28px,6vw);width:min(640px,48vw);background:linear-gradient(90deg,rgba(15,17,19,.9) 0,rgba(15,17,19,.7) 70%,rgba(15,17,19,0))}.screen .row{justify-content:flex-start}}
@media (max-width:900px){
.screen{justify-content:flex-end;padding-bottom:max(18px,4vh);background:linear-gradient(0deg,rgba(15,17,19,.92) 0,rgba(15,17,19,.8) 45%,rgba(15,17,19,0) 72%)}
#lobby{right:0;left:0;top:auto;bottom:0;width:auto;height:54%;border-radius:var(--r-xl) var(--r-xl) 0 0;padding:var(--s3) var(--s4)}
#lobby .scroll{padding-bottom:var(--s2)}
#lobby .foot .hint{display:none}
#results .tm{font-size:12px;font-weight:800;margin-left:4px}
#lobby .need{margin:0;text-align:center;color:var(--warn);font-size:var(--fs-caption);font-weight:500}
ul.roster{display:grid;grid-template-columns:1fr 1fr}
ul.roster li{min-width:0}
.topbar{bottom:auto;top:54px;right:var(--s2)}
.chip{display:none}
}
@media (max-width:600px){.help-grid{grid-template-columns:1fr;gap:var(--s1)}.ui-sheet{padding:var(--s4);padding-top:max(16px,env(safe-area-inset-top))}.ui-overlay{align-items:flex-start;padding-top:70px}.ui-sheet{max-height:calc(100% - 12px)}}
@media (min-width:700px) and (max-height:560px){#lobby{left:auto;right:var(--s3);top:var(--s3);bottom:60px;width:min(340px,42vw);height:auto;border-radius:var(--r-lg);padding:var(--s3)}.topbar{top:auto;bottom:var(--s3);right:var(--s3)}}
@media (max-height:560px){ul.roster{display:grid;grid-template-columns:1fr 1fr}#lobby .sub{display:none}#lobby .scroll{gap:var(--s2)}.screen{gap:var(--s2)}}
`;
