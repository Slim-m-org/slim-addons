import { LAND, STACK } from './layout.ts';

export const CSS = `
#app{position:fixed;left:0;right:0;top:var(--vvtop,0);height:var(--vvh,100%);overflow:hidden;background:var(--surface)}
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
.lobby{flex-direction:column;overflow:hidden}
.lhead{display:flex;align-items:center;justify-content:space-between;gap:var(--s3);padding:var(--s2) var(--s4);border-bottom:1px solid var(--border);flex:none}
.lhead h1{margin:0}
.lhelp{display:flex;align-items:center;gap:var(--s2)}
.lbody{flex:1;min-height:0;overflow:auto;display:flex;flex-wrap:wrap;gap:var(--s4);padding:var(--s4);justify-content:center;align-content:flex-start}
.lfoot{flex:none;display:flex;align-items:center;justify-content:center;gap:var(--s4);padding:var(--s2) var(--s4);border-top:1px solid var(--border);background:var(--surface)}
.lfoot .wait{margin:0}
.lobby .ui-panel{padding:var(--s5);width:min(420px,100%)}
.lobby .ui-heading{margin-bottom:var(--s3)}
.who .grow{font-weight:500}
.note{margin-top:var(--s3)}
.more{margin-top:var(--s3)}
.more>summary{cursor:pointer;color:var(--text-2);font-size:var(--fs-caption);padding:var(--s2) 0;min-height:44px;display:flex;align-items:center}
.more>summary::before{content:'';width:7px;height:7px;margin:0 10px 0 3px;border-right:2px solid;border-bottom:2px solid;transform:rotate(-45deg);transition:transform .15s}
.more[open]>summary::before{transform:rotate(45deg)}
.more>summary:hover{color:var(--text)}
.more[open]>summary{margin-bottom:var(--s2)}
.more .pointsnote{margin-top:0;text-align:left}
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
.chat{position:relative}
.chat>.over.reveal{position:absolute;inset:0;z-index:4;background:var(--surface-raised);border-radius:inherit;justify-content:flex-start;overflow:auto;padding:var(--s3)}
.rcard{display:flex;flex-direction:column;align-items:center;gap:var(--s1);width:100%}
.rcard>.ui-muted{display:none}
.rcard .bigword{font-size:var(--fs-heading)}
.rcard .gains{max-height:none;overflow:visible;gap:2px}
.over.on{display:flex}
.lastshot{display:flex;flex-direction:column;align-items:center;gap:var(--s1)}
.lastshot img{display:block;height:120px;width:auto;max-width:100%;border-radius:var(--r);border:1px solid var(--border-strong);background:#f5f6f7}
.choices{display:flex;gap:var(--s3);flex-wrap:wrap;justify-content:center}
.choice{min-width:110px;align-items:center;padding:var(--s3) var(--s5);font-size:var(--fs-body);font-weight:600}
.choice small{font-size:var(--fs-micro);color:var(--text-2);font-weight:500}
.bigword{font-size:clamp(1.6rem,5vw,2.4rem);font-weight:600;color:var(--accent)}
.gains{display:flex;flex-direction:column;gap:var(--s1);min-width:min(260px,80%);max-height:42%;overflow:auto}
.gains div{display:flex;justify-content:space-between;gap:var(--s5);padding:var(--s1) var(--s3);border-radius:var(--r);background:var(--surface-raised)}
.gains .why{flex:1;color:var(--text-dim);font-size:var(--fs-micro);text-align:right;align-self:center}
.gains b{color:var(--ok);font-family:var(--mono);font-weight:500}
.toolbar{position:relative;display:flex;flex-direction:column;gap:var(--s2);padding:var(--s2) var(--s3)}
.toolbar .row1,.toolbar .row3{display:flex;align-items:center;justify-content:space-between;gap:var(--s2);flex-wrap:wrap}
.toolbar .row1{justify-content:flex-start}
.tools,.acts{display:flex;flex-wrap:wrap;gap:var(--s1)}
.tl{width:44px;height:44px;padding:0}
.tl.on{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}
.tl.danger{width:auto;padding:0 var(--s3);border-color:var(--danger-border);color:var(--danger)}
.tl:disabled{opacity:.7;color:var(--text-2);border-color:var(--border-strong);background:var(--surface-sunken)}
.swatches{display:grid;grid-template-columns:repeat(auto-fill,minmax(34px,1fr));gap:8px}
.sw{aspect-ratio:1;max-width:38px;width:100%;justify-self:center;border-radius:50%;border:1px solid var(--border-strong);padding:0;min-width:30px}
.sw.on{box-shadow:0 0 0 2px var(--surface-raised),0 0 0 4px var(--accent)}
.sw.custom{background:conic-gradient(#e5484d,#f5c542,#46b36b,#2fb5c9,#3e63dd,#8e4ec6,#e0679e,#e5484d);position:relative;display:flex;align-items:center;justify-content:center;color:#fff}
.sw.custom .ui-icon{filter:drop-shadow(0 0 2px #000)}
.sw.custom .chip{position:absolute;right:-3px;bottom:-3px;width:42%;height:42%;border-radius:50%;border:2px solid var(--surface-raised)}
.flash{position:absolute;transform:translate(-50%,-140%);padding:var(--s1) var(--s3);border-radius:var(--r-md);background:var(--danger,#c0392b);color:#fff;font-weight:600;font-size:var(--fs-body);pointer-events:none;white-space:nowrap;animation:flash 1.4s ease-out forwards;z-index:5}
@keyframes flash{0%{opacity:0;transform:translate(-50%,-100%)}12%{opacity:1;transform:translate(-50%,-140%)}75%{opacity:1}100%{opacity:0;transform:translate(-50%,-180%)}}
.ink .lab.dry{color:var(--danger,#c0392b);font-weight:600}
.latest{position:absolute;left:var(--s2);right:var(--s2);top:var(--s2);z-index:4;padding:var(--s1) var(--s3);border-radius:var(--r-md);background:var(--hud);border:1px solid var(--border);color:var(--text);font-size:var(--fs-body);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;animation:latest 3.5s ease forwards}
@keyframes latest{0%{opacity:0}8%{opacity:1}85%{opacity:1}100%{opacity:0}}
.toolbar.idle{opacity:.5;pointer-events:none}
.brushes{display:flex;gap:var(--s1)}
.br{width:44px;height:44px;border-radius:var(--r);border:1px solid var(--border);background:var(--surface-sunken);display:flex;align-items:center;justify-content:center;padding:0}
.br.on{background:var(--accent-soft);border-color:var(--accent)}
.br i{display:block;border-radius:50%;background:var(--text)}
.ink{flex:1;min-width:110px;max-width:300px}
.ink .lab{font-size:var(--fs-caption);color:var(--text-2);margin-bottom:var(--s1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.picker{display:none;position:fixed;overflow:auto;z-index:50;flex-direction:column;gap:var(--s2);padding:var(--s3);background:var(--surface-raised);border:1px solid var(--border-strong);border-radius:var(--r-lg)}
.picker.on{display:flex}
.pk{display:flex;align-items:center;gap:var(--s3)}
.pk span{width:84px;font-size:var(--fs-caption);color:var(--text-2)}
.pk input{flex:1;min-height:32px}
.chat{grid-area:chat;min-height:0}
.feed{flex:1;overflow:auto;display:flex;flex-direction:column;gap:2px;padding:2px 2px var(--s2);user-select:text;-webkit-user-select:text}
.feed>:first-child{margin-top:auto}
.feed div{padding:var(--s1) var(--s2);border-radius:var(--r);word-break:break-word}
.feed b{font-weight:600}
.feed .ok{background:rgba(63,164,91,.14);color:color-mix(in srgb,var(--ok) 65%,var(--text))}
.feed .sys{color:var(--text-2)}
.feed .near{background:var(--danger-soft);color:var(--danger)}
.feed .secret{background:var(--accent-soft);color:var(--accent)}
.compose{display:flex;gap:var(--s2);margin-top:var(--s2)}
.compose input{flex:1;min-width:0;min-height:44px;padding:0 var(--s3);border:1px solid var(--border-strong);border-radius:var(--r);background:var(--surface-sunken);user-select:text;-webkit-user-select:text}
.compose input:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-ring)}
.compose input:disabled{opacity:.5}
.hintbtn{margin-top:var(--s2);width:100%}
.watch{position:absolute;left:var(--s3);top:var(--s3);padding:2px var(--s3);border-radius:99px;background:var(--hud);border:1px solid var(--border);font-size:var(--fs-caption);color:var(--text-2);display:none}
.watch.on{display:block}
.results{align-items:center;flex-direction:column;gap:var(--s4);padding:var(--s4)}
.podium{display:flex;align-items:flex-end;justify-content:center;gap:var(--s3);min-height:220px}
.pod{display:flex;flex-direction:column;align-items:center;gap:var(--s2);width:clamp(84px,22vw,130px)}
.pod .nm{font-weight:600;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pod .step{width:100%;border-radius:var(--r-lg) var(--r-lg) 0 0;display:flex;align-items:flex-start;justify-content:center;padding-top:var(--s2);font:500 var(--fs-heading)/1.2 var(--mono);background:var(--surface-raised);border:1px solid var(--border);border-bottom:0}
.pod.p1 .step{background:var(--accent-soft);border-color:var(--accent);color:var(--accent);height:130px}
.pod.p2 .step{height:96px}
.pod.p3 .step{height:70px}
.pod .sc2{font:500 var(--fs-ui) var(--mono);color:var(--text-2)}
.results{justify-content:flex-start!important;overflow:auto;align-items:center}
.results>*{flex:none}
.awards{display:flex;flex-wrap:wrap;gap:var(--s2);justify-content:center}
.award{flex:1 1 240px;display:flex;align-items:center;gap:var(--s2);padding:var(--s2) var(--s3);border-radius:var(--r-lg);background:var(--surface-raised);border:1px solid var(--border);text-align:left}
.award div{display:flex;flex-direction:column;font-size:var(--fs-caption);color:var(--text-2)}
.award b{color:var(--text);font-size:var(--fs-ui)}
.standings{padding:var(--s3) var(--s4)}
.results>*{width:min(100%,860px)}
.results>.standings,.results>.podium,.results>.endrow{width:min(100%,520px)}
.endrow{justify-content:center}
.trow{display:grid;grid-template-columns:minmax(0,1fr) 72px 72px 72px;gap:var(--s2);padding:var(--s2) 0;border-top:1px solid var(--border);font-family:var(--mono);font-size:var(--fs-caption);text-align:right}
.trow:first-child{border-top:0}
.trow>:first-child{text-align:left}
.trow .who{font-family:inherit;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--fs-ui)}
.thead{color:var(--text-2);font-family:inherit}
.galhead{display:flex;align-items:center;justify-content:space-between;gap:var(--s3);flex-wrap:wrap}
.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:var(--s3)}
.shot{margin:0;padding:0;text-align:left;border-radius:var(--r-lg);overflow:hidden;background:#f5f6f7;border:1px solid var(--border);cursor:pointer;display:block}
.shot:hover{border-color:var(--accent)}
.shot img{display:block;width:100%;height:auto;pointer-events:none}
.shot .cap{display:flex;justify-content:space-between;gap:var(--s2);padding:var(--s1) var(--s2);background:var(--surface-raised);font-size:var(--fs-caption)}
.shot .cap b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}
.shot .cap span{color:var(--text-2);white-space:nowrap}
.endrow{display:flex;gap:var(--s3)}
.results .ui-muted:empty{display:none}
.lightbox{z-index:40}
.lbbox{display:flex;flex-direction:column;gap:var(--s2);align-items:center;max-width:min(96vw,900px);max-height:96%;padding:var(--s3);background:var(--surface-raised);border:1px solid var(--border-strong);border-radius:var(--r-lg)}
.lbhead{display:flex;align-items:center;justify-content:space-between;gap:var(--s3);width:100%}
.lbtitle{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lbscroll{overflow:auto;max-width:100%;min-height:0;flex:1;display:flex;-webkit-overflow-scrolling:touch}
.lbscroll img{margin:0 auto}
.lbbox img.collage{max-width:none;width:max(100%,720px);height:auto;align-self:flex-start;flex:none;object-fit:fill}
.lbbox img{display:block;max-width:100%;min-height:0;object-fit:contain;border-radius:var(--r);background:#fff;-webkit-touch-callout:default;user-select:auto;-webkit-user-select:auto}
.lbnav{display:flex;gap:var(--s3)}
.lbnav .ui-btn,.lbhead .ui-btn{min-width:44px;min-height:44px}
.words{min-height:64px;padding:var(--s2) var(--s3);resize:vertical;font:inherit}
.pointsnote{margin-top:var(--s3);font-size:var(--fs-caption);text-align:center}
.standings .trow:last-child{padding-bottom:0}
.ui-overlay{position:absolute}
.banner{position:absolute;left:50%;bottom:var(--s4);transform:translateX(-50%);z-index:30;display:none}
.banner.on{display:block}
.banner.bad{border-color:var(--danger-border);color:var(--danger);background:var(--danger-soft)}
@media (max-width:980px){
  .play{grid-template-columns:minmax(0,1fr) 250px;grid-template-areas:"top top" "main chat" "score chat"}
  .scores{max-height:150px}
}
@media ${STACK}{
  .play{display:none;flex-direction:column;gap:var(--s2);padding:var(--s2);height:100%;overflow:hidden}
  .play.on{display:flex}
  .stage{flex:none;gap:var(--s2)}
  .canvaswrap{flex:none;height:auto}
  .play.mine .chat{min-height:96px;flex:1 1 0}
  .chat{flex:1;min-height:110px}
  .play:not(.mine) .compose{order:-2;margin:0 0 var(--s2)}
  .play:not(.mine) .hintbtn{order:-1;margin:0 0 var(--s2)}
  .play:not(.mine) .feed>:first-child{margin-top:0}
}
@media ${STACK},${LAND}{
  .top{padding:var(--s2) var(--s3);min-height:50px;gap:var(--s2);flex:none}
  .round{font-size:var(--fs-micro)}.round b{font-size:var(--fs-ui)}
  .timer{min-width:0;font-size:var(--fs-body)}
  .ring{width:28px;height:28px}.ring::after{width:20px;height:20px}
  .word{letter-spacing:.14em;font-size:1.3rem}
  .wordbox .hint{font-size:var(--fs-micro)}
  .scores{-webkit-mask-image:linear-gradient(90deg,#000 88%,transparent);mask-image:linear-gradient(90deg,#000 88%,transparent);flex:none;flex-direction:row;overflow-x:auto;overflow-y:hidden;padding:var(--s2);gap:var(--s2);max-height:none}
  .scores .ui-label{display:none}
  .scores:not(:has(.many)){-webkit-mask-image:none;mask-image:none}
  .sc .pts{white-space:nowrap}
  .scores>div{display:flex;gap:var(--s2);flex:1;min-width:0}
  .sc{padding:3px 5px 3px 3px;gap:4px;flex:none}
  .sc .ui-avatar{width:22px!important;height:22px!important;font-size:11px!important}
  .sc .nm{font-size:var(--fs-micro);max-width:84px}.sc .pts{font-size:var(--fs-micro)}
  .sc .mark{position:absolute;left:17px;top:0;width:14px;height:14px;border-radius:50%;background:var(--surface-hover);align-items:center}
  .sc .mark:empty{display:none}
  .sc .mark svg{width:10px;height:10px}
  .scores>div:not(.many) .sc{flex:1 1 0;min-width:0}
  .scores>div:not(.many) .sc .nm{max-width:none}
  .over .lastshot img{height:72px}
  .scores .many .sc .nm,.scores .many .sc .meta{display:none}
  .scores .many .sc .mark{left:auto;right:-2px;top:-3px}
  .scores .many .sc.peek{z-index:5;background:var(--surface-hover)}
  .scores .many .sc.peek .meta{display:block}
  .scores .many .sc.peek .nm{display:block;max-width:110px}
  .scores .many .sc .pts{display:none}
  .scores .many .sc{padding:3px}
  .chat .ui-label{display:none}
  .toolbar{gap:6px;padding:var(--s2)}
  .tools,.acts{gap:2px}
  .toolbar>*,.toolbar .row1>*,.tl,.br{flex:none}
  .toolbar .row1{flex-wrap:nowrap;overflow-x:auto;justify-content:flex-start;scrollbar-width:none}
  .toolbar .row1::-webkit-scrollbar{display:none}
  .tools{flex-wrap:nowrap}
  .swatches{height:44px;align-items:center}
  .row3{justify-content:flex-start}
  .ink{flex:1 1 90px}
  .play.mine.nofeed .chat{display:none}
  .sc .gain{display:none}
  .swatches{display:flex;overflow-x:auto;gap:10px;padding:3px 2px;scrollbar-width:none}
  .swatches::-webkit-scrollbar{display:none}
  .sw{flex:none;width:36px;max-width:none}
  .sw.custom{order:-1}
  .play.mine .compose{display:none}
  .ink{min-width:90px;flex:1}
  .lobby .ui-panel{padding:var(--s4)}
  .results{overflow:auto}
}
@media ${LAND}{
  .play{grid-template-columns:minmax(0,1fr) clamp(250px,46vw,380px);grid-template-rows:auto auto minmax(0,max-content) minmax(84px,1fr);grid-template-areas:"top top" "main score" "main tools" "main chat";gap:var(--s2);padding:var(--s2)}
  .top{min-height:44px;padding:var(--s1) var(--s3)}
  .stage{display:contents}
  .canvaswrap{grid-area:main}
  .toolbar{grid-area:tools;overflow:auto;min-height:0}
  .scores{max-height:none}
  .chat{min-height:0}
  .play.mine{grid-template-rows:auto auto minmax(0,max-content)}
}
@media (max-height:340px) and (orientation:landscape){
  .play.mine .scores{display:none}
}
@media (max-height:260px) and (orientation:landscape){
  .scores,.hintbtn{display:none}
  .top{min-height:36px}
}
@media ${STACK} and (max-height:520px){
  .hintbtn{display:none!important}
}
`;
