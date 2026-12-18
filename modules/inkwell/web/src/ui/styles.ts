export const CSS = `
#app{position:fixed;inset:0;overflow:hidden;background:var(--surface)}
body{overflow:hidden;user-select:none;-webkit-user-select:none}
.nomotion *{animation:none!important;transition:none!important}
.screen{position:absolute;inset:0;display:none;overflow:auto}
@media (pointer:coarse){.screen{scrollbar-width:none}.screen::-webkit-scrollbar{display:none}}
.screen.on{display:flex}
.start{align-items:center;justify-content:center;padding:var(--s6)}
.hero{width:min(520px,100%);text-align:center;padding:var(--s8) var(--s6) var(--s6)}
.hero-title{font-size:32px}
.tag{margin:var(--s2) 0 var(--s6)}
.row{display:flex;gap:var(--s3);justify-content:center;flex-wrap:wrap}
.status{margin-top:var(--s4);font-size:var(--fs-caption);color:var(--text-dim);min-height:1.3em}
.status.bad{color:var(--danger)}
.board{margin-top:var(--s6);text-align:left}
.lobby{align-items:flex-start;justify-content:center;padding:var(--s5);gap:var(--s4);flex-wrap:wrap;align-content:safe center}
.lobby .ui-panel{padding:var(--s5);width:min(420px,100%)}
.lobby .ui-heading{margin-bottom:var(--s3)}
.who .grow{font-weight:500}
.note{margin-top:var(--s3)}
.wait{margin-top:var(--s3);text-align:center;color:var(--text-2)}
.dots::after{content:'';animation:dots 1.4s steps(4) infinite}
@keyframes dots{0%{content:''}25%{content:'.'}50%{content:'..'}75%{content:'...'}}
.startrow{text-align:center;margin-top:var(--s5)}
.play{display:none;grid-template-columns:230px minmax(0,1fr) 300px;grid-template-rows:auto minmax(0,1fr);grid-template-areas:"top top top" "score main chat";gap:var(--s3);padding:var(--s3);height:100%;width:100%}
.play.on{display:grid}
.top{grid-area:top;display:flex;align-items:center;gap:var(--s4);padding:var(--s2) var(--s4);min-height:60px}
.round{font-size:var(--fs-caption);color:var(--text-2);white-space:nowrap}
.round b{display:block;color:var(--text);font-size:var(--fs-body);font-weight:600}
.wordbox{flex:1;text-align:center;min-width:0}
.wordbox .hint{font-size:var(--fs-caption);color:var(--text-2)}
.word{font-family:var(--mono);font-weight:500;font-size:clamp(1.3rem,3.2vw,2rem);letter-spacing:.28em;white-space:pre-wrap;word-break:break-word;line-height:1.15}
.word i{font-style:normal;color:var(--accent)}
.word.mine{color:var(--accent);letter-spacing:.12em}
.timer{display:flex;align-items:center;gap:var(--s3);font:500 var(--fs-heading)/1 var(--mono);min-width:96px;justify-content:flex-end}
.ring{width:36px;height:36px;border-radius:50%;background:conic-gradient(var(--accent) var(--p,100%),var(--surface-hover) 0);display:flex;align-items:center;justify-content:center}
.ring::after{content:'';width:28px;height:28px;border-radius:50%;background:var(--surface-raised)}
.timer.low{color:var(--danger)}
.timer.low .ring{background:conic-gradient(var(--danger-border) var(--p,100%),var(--surface-hover) 0)}
.panel{padding:var(--s3);min-height:0;display:flex;flex-direction:column}
.scores{grid-area:score;overflow:auto;gap:var(--s1)}
.scores .ui-label,.chat .ui-label{margin:var(--s1) var(--s1) var(--s2)}
.sc{display:flex;align-items:center;gap:var(--s2);padding:var(--s2);border-radius:var(--r);position:relative}
.sc.drawing{background:var(--accent-soft)}
.sc.guessed .mark{color:var(--ok)}
.sc.gone{opacity:.4}
.sc .meta{flex:1;min-width:0}
.sc .nm{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sc .pts{font:var(--fs-caption)/1.3 var(--mono);color:var(--text-2)}
.sc .mark{width:22px;display:flex;justify-content:center;color:var(--accent)}
.sc .gain{position:absolute;right:38px;top:50%;margin-top:-.6em;pointer-events:none;font:500 var(--fs-caption) var(--mono);color:var(--ok);animation:floatup 1.6s ease both}
@keyframes floatup{from{opacity:0;transform:translateY(8px)}15%{opacity:1}to{opacity:0;transform:translateY(-14px)}}
.stage{grid-area:main;display:flex;flex-direction:column;gap:var(--s3);min-height:0;min-width:0}
.canvaswrap{flex:1;min-height:0;display:flex;align-items:center;justify-content:center}
.paper{position:relative;background:#f5f6f7;border:1px solid var(--border-strong);border-radius:var(--r-lg);overflow:hidden;touch-action:none}
.paper canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.paper.drawer{cursor:crosshair}
.over{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:var(--s3);background:var(--surface);text-align:center;padding:var(--s4)}
.over h3{margin:0;font-size:var(--fs-heading);font-weight:600}
.over.reveal{background:transparent;justify-content:flex-end;padding:var(--s3)}
.rcard{display:flex;flex-direction:column;align-items:center;gap:var(--s1);padding:var(--s2) var(--s4);border-radius:var(--r-lg);background:var(--hud);border:1px solid var(--border);max-width:100%}
.rcard>.ui-muted{display:none}
.rcard .bigword{font-size:var(--fs-heading)}
.rcard .gains{max-height:none;overflow:visible;gap:2px}
.over.on{display:flex}
.choices{display:flex;gap:var(--s3);flex-wrap:wrap;justify-content:center}
.choice{min-width:110px;align-items:center;padding:var(--s3) var(--s5);font-size:var(--fs-body);font-weight:600}
.choice small{font-size:var(--fs-micro);color:var(--text-2);font-weight:500}
.bigword{font-size:clamp(1.6rem,5vw,2.4rem);font-weight:600;color:var(--accent)}
.gains{display:flex;flex-direction:column;gap:var(--s1);min-width:min(260px,80%);max-height:42%;overflow:auto}
.gains div{display:flex;justify-content:space-between;gap:var(--s5);padding:var(--s1) var(--s3);border-radius:var(--r);background:var(--surface-raised)}
.gains .why{flex:1;color:var(--text-dim);font-size:var(--fs-micro);text-align:right;align-self:center}
.gains b{color:var(--ok);font-family:var(--mono);font-weight:500}
.toolbar{display:flex;align-items:center;gap:var(--s3);flex-wrap:wrap;padding:var(--s2) var(--s3);justify-content:center}
.swatches{display:flex;gap:var(--s1);flex-wrap:wrap;justify-content:center;max-width:430px;padding:var(--s1)}
.sw{width:28px;height:28px;border-radius:50%;border:1px solid var(--border-strong);padding:0}
.sw.on{box-shadow:0 0 0 2px var(--surface-raised),0 0 0 4px var(--accent)}
.brushes{display:flex;gap:var(--s2)}
.br{width:36px;height:36px;border-radius:var(--r);border:1px solid var(--border);background:var(--surface-sunken);display:flex;align-items:center;justify-content:center}
.br.on{background:var(--accent-soft);border-color:var(--accent)}
.br i{display:block;border-radius:50%;background:var(--text)}
.ink{flex:1;min-width:150px;max-width:340px}
.ink .lab{display:flex;justify-content:space-between;font-size:var(--fs-caption);color:var(--text-2);margin-bottom:var(--s1)}
.chat{grid-area:chat;min-height:0}
.feed{flex:1;overflow:auto;display:flex;flex-direction:column;gap:2px;padding:2px 2px var(--s2);user-select:text;-webkit-user-select:text}
.feed>:first-child{margin-top:auto}
.feed div{padding:var(--s1) var(--s2);border-radius:var(--r);word-break:break-word}
.feed b{font-weight:600}
.feed .ok{background:rgba(63,164,91,.14);color:#8fd3a2}
.feed .sys{color:var(--text-2)}
.feed .near{background:var(--danger-soft);color:var(--danger)}
.feed .secret{background:var(--accent-soft);color:var(--accent)}
.compose{display:flex;gap:var(--s2);margin-top:var(--s2)}
.compose input{flex:1;min-width:0;min-height:36px;padding:0 var(--s3);border:1px solid var(--border-strong);border-radius:var(--r);background:var(--surface-sunken);user-select:text;-webkit-user-select:text}
.compose input:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-ring)}
.compose input:disabled{opacity:.5}
.hintbtn{margin-top:var(--s2);width:100%}
.watch{position:absolute;left:var(--s3);top:var(--s3);padding:2px var(--s3);border-radius:99px;background:var(--hud);border:1px solid var(--border);font-size:var(--fs-caption);color:var(--text-2);display:none}
.watch.on{display:block}
.fab{position:absolute;right:var(--s3);top:var(--s3);z-index:5}
.lobby .fab{position:fixed}
.results{align-items:center;justify-content:center;flex-direction:column;gap:var(--s4);padding:var(--s5)}
.podium{display:flex;align-items:flex-end;justify-content:center;gap:var(--s3);min-height:220px}
.pod{display:flex;flex-direction:column;align-items:center;gap:var(--s2);width:clamp(84px,22vw,130px)}
.pod .nm{font-weight:600;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pod .step{width:100%;border-radius:var(--r-lg) var(--r-lg) 0 0;display:flex;align-items:flex-start;justify-content:center;padding-top:var(--s2);font:500 var(--fs-heading)/1.2 var(--mono);background:var(--surface-raised);border:1px solid var(--border);border-bottom:0}
.pod.p1 .step{background:var(--accent-soft);border-color:var(--accent);color:var(--accent);height:130px}
.pod.p2 .step{height:96px}
.pod.p3 .step{height:70px}
.pod .sc2{font:500 var(--fs-ui) var(--mono);color:var(--text-2)}
.gallery{display:flex;gap:var(--s3);overflow-x:auto;max-width:min(94vw,860px);padding:var(--s1) 2px var(--s2)}
.shot{margin:0;flex:none;width:168px;border-radius:var(--r-lg);overflow:hidden;background:#f5f6f7;border:1px solid var(--border)}
.shot img{display:block;width:100%;height:auto}
.noshot{aspect-ratio:4/3;display:grid;place-items:center;color:var(--text-2);font-size:var(--fs-caption);background:var(--surface-raised)}
.shot figcaption{display:flex;justify-content:space-between;gap:var(--s2);padding:var(--s1) var(--s2);background:var(--surface-raised);font-size:var(--fs-caption)}
.shot figcaption b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}
.shot figcaption span{color:var(--text-2);white-space:nowrap}
.rest{width:min(420px,100%)}
.rest div{display:flex;justify-content:space-between;padding:var(--s2) 0;border-top:1px solid var(--border)}
.rest div:first-child{border-top:0}
.ui-overlay{position:absolute}
.banner{position:absolute;left:50%;bottom:var(--s4);transform:translateX(-50%);z-index:30;display:none}
.banner.on{display:block}
.banner.bad{border-color:var(--danger-border);color:var(--danger);background:var(--danger-soft)}
@media (max-width:980px){
  .play{grid-template-columns:minmax(0,1fr) 250px;grid-template-areas:"top top" "main chat" "score chat"}
  .scores{max-height:150px}
}
@media (max-width:720px){
  .play{display:none;flex-direction:column;gap:var(--s2);padding:var(--s2);height:100%;overflow:hidden}
  .play.on{display:flex}
  .top{padding:var(--s2) var(--s3);min-height:50px;gap:var(--s2);flex:none}
  .round{font-size:var(--fs-micro)}.round b{font-size:var(--fs-ui)}
  .timer{min-width:0;font-size:var(--fs-body)}
  .ring{width:28px;height:28px}.ring::after{width:20px;height:20px}
  .word{letter-spacing:.14em;font-size:1.3rem}
  .wordbox .hint{font-size:var(--fs-micro)}
  .stage{flex:none;gap:var(--s2)}
  .canvaswrap{flex:none;height:auto}
  .scores{-webkit-mask-image:linear-gradient(90deg,#000 88%,transparent);mask-image:linear-gradient(90deg,#000 88%,transparent);flex:none;flex-direction:row;overflow-x:auto;overflow-y:hidden;padding:var(--s2);gap:var(--s2);max-height:none}
  .scores .ui-label{display:none}
  .scores>div{display:flex;gap:var(--s2)}
  .sc{padding:3px 5px 3px 3px;gap:4px;flex:none}
  .sc .ui-avatar{width:22px!important;height:22px!important;font-size:11px!important}
  .sc .nm{font-size:var(--fs-micro);max-width:84px}.sc .pts{font-size:var(--fs-micro)}
  .sc .mark{width:12px}
  .scores .many .sc .nm,.scores .many .sc .meta{display:none}
  .scores .many .sc .mark{position:absolute;right:-2px;top:-3px;width:14px;height:14px;border-radius:50%;background:var(--surface-hover)}
  .scores .many .sc .mark:empty{display:none}
  .scores .many .sc.peek{z-index:5;background:var(--surface-hover)}
  .scores .many .sc.peek .meta{display:block}
  .scores .many .sc.peek .nm{display:block;max-width:110px}
  .scores .many .sc .pts{display:none}
  .scores .many .sc{padding:3px}
  .sc .gain{right:0;left:0;top:-8px;margin:0;text-align:center}
  .chat{flex:1;min-height:110px}
  .chat .ui-label{display:none}
  .toolbar{gap:var(--s2);padding:var(--s2);flex-wrap:wrap}
  .swatches{flex-wrap:nowrap;gap:3px;max-width:100%;padding:3px;width:100%;justify-content:space-between}
  .sw{width:25px;height:25px;flex:none}
  .br,.toolbar .ui-btn--icon{width:36px;height:36px}
  .ink{min-width:90px;flex:1}
  .lobby .ui-panel{padding:var(--s4)}
  .lobby{padding-bottom:72px}
  .results{overflow:auto}
}
`;
