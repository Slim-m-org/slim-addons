// Timed here and not by the end of the animation, which never comes for someone who turned motion off.
export const BANNER_MS = 3600;
export const POP_MS = 1500;

// The look of the survival screen, kept apart from what it says.
export const CSS = `
.sv{position:fixed;inset:0;pointer-events:none;font:600 14px system-ui,sans-serif;color:#eaf2ff;text-shadow:0 1px 3px rgba(0,0,0,.8);z-index:6}
.sv[hidden]{display:none}
.sv kbd{display:inline-block;min-width:20px;padding:1px 6px;margin-right:6px;border:1px solid rgba(255,255,255,.55);border-radius:5px;background:rgba(255,255,255,.14);font:700 13px system-ui,sans-serif;text-align:center}
.sv .col{position:absolute;left:0;right:0;top:0;padding-top:12px;display:flex;flex-direction:column;align-items:center;gap:6px}
.sv .wave{text-align:center}
.sv .wave b{display:block;font-size:32px;letter-spacing:.12em;line-height:1}
.sv .wave b span{font-size:16px;opacity:.65;letter-spacing:.06em}
.sv .wave i{font-style:normal;font-size:13px;opacity:.85}
.sv .slot{display:grid;justify-items:center}
.sv .slot>*{grid-area:1/1}
.sv .slot.noting .goal{visibility:hidden}
.sv .goal{max-width:min(640px,calc(100vw - 440px));text-align:center;font-size:15px;padding:5px 14px;background:rgba(8,12,24,.5);border-radius:14px;border:1px solid rgba(160,200,255,.22)}
.sv .goal.hot{border-color:rgba(255,140,90,.7);color:#ffd9c2}
.sv .count{text-align:center;font-size:14px}
.sv .count b{font-size:28px;font-variant-numeric:tabular-nums}
.sv .count .bar{width:220px;height:4px;margin:4px auto 0;background:rgba(255,255,255,.18);border-radius:2px;overflow:hidden}
.sv .count .bar div{height:100%;background:#58d3ff}
.sv .pts{position:absolute;left:18px;bottom:96px;background:rgba(8,12,24,.55);border:1px solid rgba(160,200,255,.25);border-radius:8px;padding:8px 12px;min-width:150px}
.sv .pts b{font-size:24px;display:block;font-variant-numeric:tabular-nums}
.sv .pts small{opacity:.75;font-size:11px;letter-spacing:.08em;display:block}
.sv .pts .chips{display:flex;gap:6px;margin-top:6px;align-items:center}
.sv .pts .chips span{width:14px;height:14px;border-radius:3px;border:1px solid rgba(255,255,255,.4)}
.sv .pts .chips u{text-decoration:none;font-size:12px;margin-left:4px;color:#ffd36a}
.sv .team{position:absolute;left:18px;top:56px;display:flex;flex-direction:column;gap:4px;font-size:13px}
.sv .team div{background:rgba(8,12,24,.5);border:1px solid rgba(160,200,255,.2);border-radius:6px;padding:3px 9px;display:flex;gap:10px;min-width:170px;flex:none;white-space:nowrap;justify-content:space-between}
.sv .team div.dn{border-color:rgba(255,106,90,.8);color:#ffb3a8}
.sv .team div.out{opacity:.55}
.sv .team div.me{border-color:rgba(88,211,255,.6)}
.sv .prompt{position:absolute;left:50%;top:62%;transform:translateX(-50%);background:rgba(8,12,24,.68);border:1px solid rgba(160,200,255,.35);border-radius:8px;padding:8px 14px;white-space:nowrap;font-size:15px}
.sv .prompt.no{color:#ff9b8f;border-color:rgba(255,120,100,.5)}
.sv .prompt b{color:#ffd36a;margin-left:8px}
.sv .prompt.no b{color:#ff9b8f}
.sv .prompt small{display:block;margin-top:2px;font-size:12px;opacity:.85;font-weight:500}
.sv .prompt .bar{height:4px;background:rgba(255,255,255,.2);border-radius:2px;margin-top:6px;overflow:hidden}
.sv .prompt .bar div{height:100%;background:#58d3ff}
.sv .tag{position:absolute;transform:translate(-50%,-100%);text-align:center;font-size:12px;background:rgba(8,12,24,.62);border:1px solid rgba(255,255,255,.3);border-radius:6px;padding:3px 7px;white-space:nowrap}
.sv .tag b{display:block;font-size:13px;line-height:1.1}
.sv .tag.down{border-color:rgba(255,106,90,.7)}
.sv .tag.down b{color:#ff6a5a;font-size:18px}
.sv .tag.warn{border-color:rgba(255,140,60,.9);color:#ffd9b0}
.sv .tag.cry{border-color:rgba(127,233,255,.9);color:#c9f6ff}
.sv .tag.pad{border-color:rgba(125,255,154,.9);color:#c9ffd6}
.sv .tag.dim{opacity:.6}
.sv .tag em{font-style:normal;display:block;height:3px;margin-top:3px;background:rgba(255,255,255,.2)}
.sv .tag em div{height:100%;background:#58d3ff}
.sv .dnote{text-align:center;color:#ff8a7a;font-size:20px}
.sv .dnote small{display:block;font-size:13px;color:#eaf2ff;opacity:.85}
.sv .buffs{display:flex;gap:8px}
.sv .buffs span{background:rgba(8,12,24,.62);border:1px solid;border-radius:14px;padding:3px 10px;font-size:13px;white-space:nowrap}
.sv .boss{width:min(520px,70vw);text-align:center;font-size:13px;letter-spacing:.14em}
.sv .boss div{position:relative;height:9px;margin-top:4px;background:rgba(255,255,255,.18);border:1px solid rgba(255,106,90,.6);border-radius:5px;overflow:hidden}
.sv .boss div div{height:100%;margin:0;border:0;border-radius:0;background:#ff5a2a}
.sv .boss i{position:absolute;top:0;bottom:0;width:2px;background:rgba(0,0,0,.7)}
.sv .pops{position:absolute;left:calc(50% + 70px);top:50%;width:0;height:0}
.sv .pop{position:absolute;white-space:nowrap;font-size:20px;letter-spacing:.06em;animation:svpop ${POP_MS}ms ease-out forwards}
@keyframes svpop{from{opacity:1;margin-top:0}to{opacity:0;margin-top:-44px}}
.sv .banner{text-align:center;opacity:0;max-width:94vw;box-sizing:border-box;overflow-wrap:break-word}
.sv .banner b{display:block;font-size:30px;letter-spacing:.16em}
@media (max-width:600px){.sv .banner b{font-size:22px;letter-spacing:.08em}.sv .banner i{font-size:13px}}
.sv .banner i{font-style:normal;font-size:15px;opacity:.9}
.sv .banner.show{animation:svbanner ${BANNER_MS}ms ease-out}
@keyframes svbanner{0%{opacity:0;transform:scale(1.15)}8%{opacity:1;transform:scale(1)}78%{opacity:1}100%{opacity:0}}
.sv .mood{position:absolute;inset:0;opacity:0;transition:opacity 1.6s}
.sv .mood.white{opacity:1;background:radial-gradient(ellipse at center,rgba(214,230,255,.12) 20%,rgba(214,230,255,.5) 100%)}
.sv .mood.black{opacity:1;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 28%,rgba(0,0,0,.6) 100%)}
.sv .mood.rush{opacity:1;background:radial-gradient(ellipse at center,rgba(255,60,30,0) 45%,rgba(255,60,30,.22) 100%)}
.sv .cards{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);display:flex;gap:12px}
.sv .cards div{width:min(190px,calc((100vw - 464px) / 3));padding:10px 12px;background:rgba(8,12,24,.78);border:1px solid rgba(160,200,255,.45);border-radius:8px;text-align:left}
.sv .cards b{display:block;font-size:16px;margin:4px 0}
.sv .cards .gain{color:#9dffb0;font-size:13px;font-weight:500}
.sv .cards .cost{color:#ff9b8f;font-size:13px;font-weight:500}
.sv .cardnote{position:absolute;left:50%;bottom:134px;transform:translateX(-50%);font-size:13px;opacity:.9}
.sv .over{position:absolute;inset:0;background:rgba(4,8,18,.82);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px}
.sv .over h1{margin:0;font-size:40px;letter-spacing:.16em}
.sv .over h1.win{color:#9dffb0}
.sv .over p{margin:0;font-size:18px}
.sv .over table{margin-top:12px;border-collapse:collapse;font-size:15px;width:auto;min-width:520px}
.sv .over th{padding:3px 12px;text-align:right;font-weight:600;font-size:12px;letter-spacing:.08em;opacity:.7;border-bottom:1px solid rgba(255,255,255,.25)}
.sv .over td{padding:4px 12px;text-align:right;font-variant-numeric:tabular-nums}
.sv .over td:first-child,.sv .over th:first-child{text-align:left}
.sv .over tr.best td{color:#ffd36a}
.sv .over .next{opacity:.7;font-size:14px;margin-top:14px}
.sv .team .recap{display:none;opacity:.8;font-weight:500}
body:has(#overlay:not(.hidden)) .sv{display:none}
@media (min-width:900px) and (min-height:500px){.sv .team .recap{display:inline}}
@media (max-width:520px){.sv .col{padding-top:44px}.sv .wave b{font-size:24px}.sv .goal{font-size:13px;max-width:92vw}.sv .team{position:static;flex-direction:row;flex-wrap:wrap;justify-content:center}.sv .team div{min-width:0}.sv .cards{left:12px;right:12px;bottom:190px;transform:none;gap:6px}.sv .cards div{width:auto;flex:1;min-width:0;padding:6px 8px;font-size:12px}.sv .cards b{font-size:13px}.sv .cards .gain,.sv .cards .cost{font-size:11px}}
@media (max-height:460px){.sv .banner{max-width:calc(100vw - 440px)}.sv .dnote{position:fixed;left:50%;bottom:100px;transform:translateX(-50%);max-width:calc(100vw - 440px)}.sv .wave b{font-size:24px}.sv .goal{font-size:13px}.sv .col{padding-top:8px;gap:3px}.sv .count{font-size:12px}.sv .count b{font-size:20px}.sv .count .bar{margin-top:2px}.sv .dnote{font-size:15px}.sv .dnote small{display:inline;margin-left:8px}.sv .cards div{font-size:12px;padding:6px 8px}.sv .cards b{font-size:13px;margin:2px 0}.sv .cards .gain,.sv .cards .cost{font-size:11px}}
@media (prefers-reduced-motion:reduce){.sv .banner.show{opacity:1}.sv .pop{position:static}}
`;
