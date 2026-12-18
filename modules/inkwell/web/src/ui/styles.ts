export const CSS = `
:root{--bg:#0d1128;--bg2:#141a3a;--panel:#1a2148;--panel2:#232c5e;--line:#33407f;--ink:#f6efdc;--muted:#a4afe0;--faint:#6f7bb5;--accent:#f5b942;--accent2:#ffd27a;--coral:#ff6b6b;--mint:#5be3a8;--blue:#7b8dff;--paper:#fbf6e6;--r:14px;--shadow:0 10px 30px rgba(3,5,20,.45)}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;height:100%;background:var(--bg);color:var(--ink);font:15px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overscroll-behavior:none}
body{overflow:hidden;user-select:none;-webkit-user-select:none}
button{font:inherit;color:inherit;cursor:pointer}
input{font:inherit;color:inherit}
:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.serif{font-family:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif}
#app{position:fixed;inset:0;overflow:hidden;background:radial-gradient(1200px 700px at 20% -10%,#1d2760 0%,transparent 60%),radial-gradient(900px 600px at 110% 110%,#2a1f55 0%,transparent 55%),var(--bg)}
.results .title,.results .podium{position:relative;z-index:1}
.blobs{position:absolute;z-index:0;inset:0;pointer-events:none;overflow:hidden}
.blob{position:absolute;border-radius:50%;filter:blur(40px);opacity:.28;animation:drift 22s ease-in-out infinite alternate}
.blob.a{width:340px;height:340px;background:#4457d6;left:-60px;top:8%}
.blob.b{width:280px;height:280px;background:#8e4ec6;right:-40px;top:50%;animation-duration:28s}
.blob.c{width:220px;height:220px;background:#f5b942;left:45%;bottom:-80px;opacity:.14;animation-duration:32s}
@keyframes drift{to{transform:translate3d(60px,-40px,0) scale(1.15)}}
.nomotion .blob,.nomotion *{animation:none!important;transition:none!important}
.screen{position:absolute;inset:0;display:none;overflow:auto}
@media (pointer:coarse){.screen{scrollbar-width:none}.screen::-webkit-scrollbar{display:none}}
.screen.on{display:flex}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:12px;padding:11px 20px;font-weight:700;background:var(--panel2);box-shadow:inset 0 0 0 1.5px var(--line);transition:transform .08s,background .15s,box-shadow .15s}
.btn:hover:not(:disabled){background:#2c3772}
.btn:active:not(:disabled){transform:translateY(1px) scale(.99)}
.btn:disabled{opacity:.45;cursor:default}
.btn.primary{background:linear-gradient(180deg,#ffd27a,#f5b942);color:#2a1d00;box-shadow:0 4px 0 #b9831c,0 10px 24px rgba(245,185,66,.25);font-size:1.1rem;padding:14px 34px}
.btn.primary:hover:not(:disabled){background:linear-gradient(180deg,#ffdc92,#f7c35e)}
.btn.primary:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 #b9831c}
.btn.small{padding:7px 12px;font-size:.88rem;border-radius:10px}
.btn.ghost{background:transparent}
.ico{display:inline-flex;align-items:center}
.card{background:linear-gradient(180deg,var(--panel),#161c40);border-radius:var(--r);box-shadow:inset 0 0 0 1.5px var(--line),var(--shadow)}
.muted{color:var(--muted)}
.avatar{display:inline-flex;align-items:center;justify-content:center;border-radius:50%;font-weight:800;color:#0d1128;background:hsl(var(--hue) 78% 68%);box-shadow:inset 0 -3px 0 hsl(var(--hue) 60% 48%);flex:none}
/* start */
.start{align-items:center;justify-content:center;padding:24px}
.hero{width:min(560px,100%);text-align:center;padding:34px 28px 26px;animation:rise .5s ease both}
@keyframes rise{from{opacity:0;transform:translateY(14px)}}
.logo{display:flex;justify-content:center;filter:drop-shadow(0 8px 14px rgba(70,87,214,.5));animation:bob 4s ease-in-out infinite}
@keyframes bob{50%{transform:translateY(-6px) rotate(2deg)}}
.title{font-size:clamp(2.6rem,9vw,4.2rem);font-weight:800;letter-spacing:.02em;margin:6px 0 0;font-style:italic;line-height:1}
.tag{color:var(--muted);margin:10px 0 24px;font-size:1.05rem}
.row{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.status{margin-top:16px;font-size:.88rem;color:var(--faint);min-height:1.3em}
.status.bad{color:var(--coral)}
.board{margin-top:22px;text-align:left}
.board h3{margin:0 0 8px;font-size:.78rem;letter-spacing:.14em;text-transform:uppercase;color:var(--faint);font-weight:700}
.board table{width:100%;border-collapse:collapse;font-size:.92rem}
.board td,.board th{padding:6px 8px;text-align:right;font-variant-numeric:tabular-nums}
.board th{font-size:.72rem;color:var(--faint);font-weight:600;text-transform:uppercase;letter-spacing:.08em}
.board td:first-child,.board th:first-child{text-align:left}
.board tr.me td{color:var(--accent2);font-weight:700}
.board tr+tr td{border-top:1px solid rgba(80,96,170,.25)}
/* lobby */
.lobby{align-items:flex-start;justify-content:center;padding:20px;gap:18px;flex-wrap:wrap;align-content:safe center}
.lobby .card{padding:20px;width:min(420px,100%)}
.lobby h2,.panel h2{margin:0 0 12px;font-size:1.25rem}
.who{display:flex;align-items:center;gap:10px;padding:8px 6px;border-radius:10px;animation:rise .3s ease both}
.who .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.pill{font-size:.7rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;padding:2px 8px;border-radius:99px;background:rgba(245,185,66,.16);color:var(--accent2)}
.pill.you{background:rgba(123,141,255,.18);color:#b9c3ff}
.field{margin:12px 0}
.field label{display:block;font-size:.78rem;letter-spacing:.1em;text-transform:uppercase;color:var(--faint);font-weight:700;margin-bottom:6px}
.seg{display:flex;gap:6px;flex-wrap:wrap}
.seg button{flex:1;min-width:48px;padding:9px 6px;border-radius:10px;border:0;background:var(--bg2);box-shadow:inset 0 0 0 1.5px var(--line);font-weight:700}
.seg button.on{background:var(--accent);color:#2a1d00;box-shadow:none}
.seg button:disabled{cursor:default}
.seg button:disabled:not(.on){opacity:.55}
.note{margin:10px 0 0;padding:8px 12px;border-radius:10px;background:rgba(255,107,107,.13);color:#ffb0b0;font-size:.9rem}
.wait{margin-top:14px;text-align:center;color:var(--muted)}
.dots::after{content:'';animation:dots 1.4s steps(4) infinite}
@keyframes dots{0%{content:''}25%{content:'.'}50%{content:'..'}75%{content:'...'}}
/* play */
.play{display:none;grid-template-columns:230px minmax(0,1fr) 300px;grid-template-rows:auto minmax(0,1fr);grid-template-areas:"top top top" "score main chat";gap:12px;padding:12px;height:100%;width:100%}
.play.on{display:grid}
.top{grid-area:top;display:flex;align-items:center;gap:14px;padding:8px 16px;min-height:62px}
.round{font-size:.8rem;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);font-weight:700;white-space:nowrap}
.round b{display:block;color:var(--ink);font-size:1.05rem;letter-spacing:0}
.wordbox{flex:1;text-align:center;min-width:0}
.wordbox .hint{font-size:.78rem;letter-spacing:.12em;text-transform:uppercase;color:var(--faint);font-weight:700}
.word{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-weight:800;font-size:clamp(1.3rem,3.2vw,2.1rem);letter-spacing:.28em;white-space:pre-wrap;word-break:break-word;line-height:1.15}
.word i{font-style:normal;color:var(--accent2)}
.word.mine{color:var(--accent2);letter-spacing:.12em}
.timer{display:flex;align-items:center;gap:10px;font-weight:800;font-size:1.5rem;font-variant-numeric:tabular-nums;min-width:96px;justify-content:flex-end}
.ring{width:44px;height:44px;border-radius:50%;background:conic-gradient(var(--accent) var(--p,100%),rgba(255,255,255,.1) 0);display:flex;align-items:center;justify-content:center;transition:background .3s}
.ring::after{content:'';width:34px;height:34px;border-radius:50%;background:var(--panel)}
.timer.low{color:var(--coral);animation:pulse .5s ease-in-out infinite alternate}
.timer.low .ring{background:conic-gradient(var(--coral) var(--p,100%),rgba(255,255,255,.1) 0)}
@keyframes pulse{to{transform:scale(1.08)}}
.panel{padding:12px;min-height:0;display:flex;flex-direction:column}
.scores{grid-area:score;overflow:auto;gap:4px}
.scores h2,.chat h2{font-size:.78rem;letter-spacing:.14em;text-transform:uppercase;color:var(--faint);margin:2px 4px 8px}
.sc{display:flex;align-items:center;gap:9px;padding:7px 8px;border-radius:12px;transition:background .3s,transform .3s;position:relative}
.sc.drawing{background:rgba(245,185,66,.14);box-shadow:inset 0 0 0 1.5px rgba(245,185,66,.5)}
.sc.guessed{background:rgba(91,227,168,.12)}
.sc.gone{opacity:.4}
.sc .meta{flex:1;min-width:0}
.sc .nm{font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.93rem}
.sc .pts{font-size:.8rem;color:var(--muted);font-variant-numeric:tabular-nums}
.sc .mark{width:22px;display:flex;justify-content:center;color:var(--accent2)}
.sc.guessed .mark{color:var(--mint)}
.sc .gain{position:absolute;right:38px;top:50%;margin-top:-.6em;pointer-events:none;text-shadow:0 1px 3px #000;font-size:.8rem;font-weight:800;color:var(--mint);animation:floatup 1.6s ease both}
@keyframes floatup{from{opacity:0;transform:translateY(8px)}15%{opacity:1}to{opacity:0;transform:translateY(-14px)}}
.stage{grid-area:main;display:flex;flex-direction:column;gap:10px;min-height:0;min-width:0}
.canvaswrap{flex:1;min-height:0;display:flex;align-items:center;justify-content:center}
.paper{position:relative;background:var(--paper);border-radius:12px;box-shadow:0 0 0 4px #2a3470,0 14px 34px rgba(0,0,0,.45);overflow:hidden;touch-action:none}
.paper canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.paper.drawer{cursor:crosshair}
.over{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:linear-gradient(180deg,rgba(22,29,66,.97),rgba(14,19,46,.98));text-align:center;padding:16px}
.over.reveal{background:rgba(14,19,46,.05);justify-content:flex-end;padding:10px}
.rcard{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 16px;border-radius:14px;background:rgba(18,24,56,.93);box-shadow:0 6px 24px rgba(0,0,0,.5);max-width:100%}
.rcard{padding:6px 12px;gap:3px;background:rgba(18,24,56,.88)}
.rcard .bigword{font-size:clamp(1.1rem,2.6vw,1.5rem)}
.rcard>.muted{display:none}
.rcard .gains{max-height:none;overflow:visible;gap:2px}.rcard .gains div{padding:2px 12px}
.over.on{display:flex;animation:fade .25s ease both}
@keyframes fade{from{opacity:0}}
.over h3{margin:0;font-size:clamp(1.1rem,2.6vw,1.6rem)}
.choices{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
.choice{padding:14px 20px;font-size:1.15rem;font-weight:800;border-radius:14px;border:0;background:var(--panel2);box-shadow:inset 0 0 0 2px var(--line);min-width:110px;transition:transform .1s,background .15s}
.choice:hover{background:#34408a;transform:translateY(-2px)}
.choice small{display:block;font-size:.68rem;letter-spacing:.12em;text-transform:uppercase;color:var(--faint);font-weight:700}
.bigword{font-size:clamp(1.8rem,6vw,3rem);font-weight:800;color:var(--accent2);animation:pop .4s cubic-bezier(.2,1.6,.4,1) both}
@keyframes pop{from{transform:scale(.6);opacity:0}}
.gains{display:flex;flex-direction:column;gap:4px;min-width:min(260px,80%);max-height:42%;overflow:auto}
.gains div{display:flex;justify-content:space-between;gap:20px;padding:4px 12px;border-radius:8px;background:rgba(255,255,255,.06)}
.gains .why{flex:1;opacity:.6;font-size:.72rem;text-align:right;align-self:center}
.gains b{color:var(--mint)}
.toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 10px;justify-content:center}
.swatches{display:flex;gap:5px;flex-wrap:wrap;justify-content:center;max-width:430px;padding:4px}
.sw{width:28px;height:28px;border-radius:50%;border:0;box-shadow:inset 0 0 0 2px rgba(0,0,0,.25);transition:transform .1s;padding:0}
.sw.on{transform:scale(1.1);box-shadow:0 0 0 2px var(--bg),0 0 0 4px var(--accent)}
.brushes{display:flex;gap:6px}
.br{width:40px;height:40px;border-radius:10px;border:0;background:var(--bg2);box-shadow:inset 0 0 0 1.5px var(--line);display:flex;align-items:center;justify-content:center}
.br.on{background:var(--panel2);box-shadow:inset 0 0 0 2.5px var(--accent)}
.br i{display:block;border-radius:50%;background:var(--ink)}
.ink{flex:1;min-width:150px;max-width:340px}
.ink .lab{display:flex;justify-content:space-between;font-size:.74rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin-bottom:3px}
.bar{height:12px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}
.bar i{display:block;height:100%;width:100%;border-radius:99px;background:linear-gradient(90deg,#7b8dff,#a78bfa);transition:width .25s,background .3s}
.bar.low i{background:linear-gradient(90deg,#ff6b6b,#ff9a6b)}
.iconbtn{width:40px;height:40px;padding:0;border-radius:10px;border:0;background:var(--bg2);box-shadow:inset 0 0 0 1.5px var(--line);display:inline-flex;align-items:center;justify-content:center}
.iconbtn:hover:not(:disabled){background:var(--panel2)}
.iconbtn:disabled{opacity:.4}
.chat{grid-area:chat;min-height:0}
.feed{flex:1;overflow:auto;display:flex;flex-direction:column;gap:3px;padding:2px 2px 8px;user-select:text;-webkit-user-select:text;font-size:.93rem}
.feed>:first-child{margin-top:auto}
.feed div{padding:3px 8px;border-radius:8px;word-break:break-word;animation:rise .2s ease both}
.feed b{color:var(--accent2)}
.feed .ok{background:rgba(91,227,168,.14);color:#aef5d3}
.feed .ok b{color:#aef5d3}
.feed .sys{color:var(--muted);font-style:italic}
.feed .near{background:rgba(255,107,107,.14);color:#ffb7b7}
.feed .secret{background:rgba(123,141,255,.14);color:#cdd4ff}
.feed .secret b{color:#cdd4ff}
.compose{display:flex;gap:6px;margin-top:6px}
.compose input{flex:1;min-width:0;border:0;border-radius:10px;padding:11px 12px;background:var(--bg);box-shadow:inset 0 0 0 1.5px var(--line);user-select:text;-webkit-user-select:text}
.compose input:focus{outline:none;box-shadow:inset 0 0 0 2px var(--accent)}
.compose input:disabled{opacity:.5}
.hintbtn{margin-top:6px;width:100%}
.watch{position:absolute;left:10px;top:10px;padding:4px 10px;border-radius:99px;background:rgba(13,17,40,.82);font-size:.78rem;font-weight:700;color:var(--muted);display:none}
.watch.on{display:block}
.fab{position:absolute;right:12px;top:12px;z-index:5;width:40px;height:40px;border-radius:50%;border:0;background:rgba(26,33,72,.9);box-shadow:inset 0 0 0 1.5px var(--line);display:flex;align-items:center;justify-content:center}
.fab:hover{background:var(--panel2)}
.lobby .fab{position:fixed}
.lobby .startrow{position:sticky;bottom:0;padding:10px 0 2px;background:linear-gradient(180deg,transparent,#161c40 40%)}
/* results */
.results{align-items:center;justify-content:center;flex-direction:column;gap:16px;padding:20px}
.podium{display:flex;align-items:flex-end;justify-content:center;gap:12px;min-height:230px}
.pod{display:flex;flex-direction:column;align-items:center;gap:6px;width:clamp(84px,22vw,130px);animation:rise .6s ease both}
.pod .nm{font-weight:800;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pod .step{width:100%;border-radius:12px 12px 0 0;display:flex;align-items:flex-start;justify-content:center;padding-top:8px;font-size:1.8rem;font-weight:800;background:linear-gradient(180deg,#34408a,#232c5e);box-shadow:inset 0 0 0 1.5px var(--line)}
.pod.p1 .step{background:linear-gradient(180deg,#ffd27a,#d49a2c);color:#2a1d00;height:130px}
.pod.p2 .step{height:96px}
.pod.p3 .step{height:70px}
.gallery{display:flex;gap:10px;overflow-x:auto;max-width:min(94vw,860px);padding:4px 2px 8px}
.shot{margin:0;flex:none;width:168px;border-radius:10px;overflow:hidden;background:#fbf6e6;box-shadow:0 0 0 1.5px var(--line)}
.shot img{display:block;width:100%;height:auto}
.noshot{aspect-ratio:4/3;display:grid;place-items:center;color:var(--muted);font-size:.8rem;background:#1c2350}
.shot figcaption{display:flex;justify-content:space-between;gap:6px;padding:4px 8px;background:#232c5e;font-size:.76rem}
.shot figcaption b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.shot figcaption span{color:var(--muted);white-space:nowrap}
.pod .sc2{color:var(--accent2);font-weight:800;font-variant-numeric:tabular-nums}
.rest{width:min(420px,100%);padding:10px 14px}
.rest div{display:flex;justify-content:space-between;padding:5px 0;border-top:1px solid rgba(80,96,170,.25)}
.rest div:first-child{border-top:0}
/* modal */
.modal{position:absolute;inset:0;z-index:20;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(5,8,24,.7);backdrop-filter:blur(4px)}
.modal.on{display:flex;animation:fade .2s ease both}
.sheet{width:min(520px,100%);max-height:100%;overflow:auto;padding:22px}
.sheet h2{margin:0 0 10px}
.sheet p,.sheet li{color:var(--muted)}
.sheet li{margin:4px 0}
.sheet b{color:var(--ink)}
.slider{display:flex;align-items:center;gap:12px;margin:12px 0}
.slider span{width:120px;font-weight:600}
.slider input{flex:1;accent-color:var(--accent)}
.toggle{display:flex;align-items:center;gap:12px;margin:12px 0}
.toggle input{width:20px;height:20px;accent-color:var(--accent)}
.banner{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);z-index:30;padding:8px 16px;border-radius:99px;background:#3a2150;box-shadow:inset 0 0 0 1.5px #8e4ec6;font-weight:700;display:none}
.banner.on{display:block}
.banner.bad{background:#4a1d28;box-shadow:inset 0 0 0 1.5px var(--coral)}
.splat{position:absolute;pointer-events:none;border-radius:50%;opacity:0;animation:splat 1.2s ease-out both}
@keyframes splat{0%{transform:scale(.2);opacity:.9}100%{transform:scale(1);opacity:0}}
@media (max-width:980px){
  .play{grid-template-columns:minmax(0,1fr) 250px;grid-template-areas:"top top" "main chat" "score chat"}
  .scores{max-height:150px}
}
@media (max-width:720px){
  .play{display:none;flex-direction:column;gap:8px;padding:8px;height:100%;overflow:hidden}
  .play.on{display:flex}
  .top{padding:6px 10px;min-height:50px;gap:8px;flex:none}
  .round{font-size:.66rem}.round b{font-size:.9rem}
  .timer{min-width:0;font-size:1.2rem}
  .ring{width:32px;height:32px}.ring::after{width:24px;height:24px}
  .word{letter-spacing:.14em;font-size:1.35rem}
  .wordbox .hint{font-size:.66rem}
  .stage{flex:none;gap:6px}
  .canvaswrap{flex:none;height:auto}
  .scores{-webkit-mask-image:linear-gradient(90deg,#000 88%,transparent);mask-image:linear-gradient(90deg,#000 88%,transparent);flex:none;flex-direction:row;overflow-x:auto;overflow-y:hidden;padding:6px;gap:6px;max-height:none}
  .scores h2{display:none}
  .scores>div{display:flex;gap:6px}
  .sc{padding:3px 5px 3px 3px;gap:4px;flex:none}
  .sc .avatar{width:22px!important;height:22px!important;font-size:11px!important}
  .sc .nm{font-size:.7rem;max-width:84px}.sc .pts{font-size:.64rem}
  .sc .mark{width:12px}
  .scores .many .sc .nm,.scores .many .sc .meta{display:none}
  .scores .many .sc .mark{position:absolute;right:-2px;top:-3px;width:14px;height:14px;border-radius:50%;background:var(--panel2)}
  .scores .many .sc .mark:empty{display:none}
  .scores .many .sc.peek{z-index:5;background:var(--panel2)}
  .scores .many .sc.peek .meta{display:block}
  .scores .many .sc.peek .nm{display:block;max-width:110px}
  .scores .many .sc .pts{display:none}
  .scores .many .sc{padding:3px}
  .sc .gain{right:0;left:0;top:-8px;margin:0;text-align:center}
  .stage{flex:none}
  .chat{flex:1;min-height:110px}
  .feed{max-height:none}
  .chat h2{display:none}
  .toolbar{gap:6px;padding:6px;flex-wrap:wrap}
  .swatches{flex-wrap:nowrap;gap:3px;max-width:100%;padding:3px;width:100%;justify-content:space-between}
  .sw{width:25px;height:25px;flex:none}
  .sw.on{transform:scale(1.05)}
  .br,.iconbtn{width:36px;height:36px}
  .ink{min-width:90px;flex:1}
  .lobby .card{padding:16px}
  .lobby{padding-bottom:72px}
  .results{overflow:auto}
}
`;
export const CSS2 = `
@keyframes fall{to{transform:translateY(110vh) rotate(260deg)}}
`;
