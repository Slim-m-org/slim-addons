// The game in a small pane, next to the chat. The game fills its own frame, so a media query here measures the pane and not the device.
// A short pane shows less instead of smaller: hints, extra lines, long lists and map size go first, and no text falls below 10 px.
// The fight screen has fixed bands: score at the top, votes and lists on the left from 56 px down, news above the crosshair, offers right under it, own numbers at the bottom.

// Puts a page state in front of every selector of a sheet with one rule per line, which also lifts it over the sheets the modes add later.
export function under(state: string, css: string): string {
  return css.trim().split('\n').map((line) => {
    const at = line.indexOf('{');
    return `${line.slice(0, at).split(/,(?![^(]*\))/).map((s) => `${state} ${s.trim()}`).join(',')}${line.slice(at)}`;
  }).join('\n');
}

const MENU = `
#card{width:calc(100vw - 12px);max-height:calc(100vh - 12px);padding:10px 14px 12px}
#card h1{font-size:18px}
.cardhead{margin-bottom:8px}
.pagehead{margin-bottom:8px}
#sub{margin-bottom:6px}
#play{min-height:40px}
.menuhome{gap:10px}
.menupicks{gap:8px}
.menulist .ui-btn{min-height:36px}
.choice.cards,.choice.cards3{grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:6px}
.choice.cards .opt,.choice.cards3 .opt{padding:6px}
.choice.cards .opt span:not(.swatch),.choice.cards3 .opt span:not(.swatch){display:none}
.swatch{height:8px;margin-bottom:3px}
.startgrid{gap:12px;margin-top:8px}
#keysPanel kbd{min-width:84px;white-space:normal}
#fatal div{padding:12px 16px}
#fatal h2{font-size:18px}
#fatal p{font-size:14px}
`;

const LISTS = `
#score,#end{width:calc(100vw - 12px);max-height:calc(100vh - 12px);overflow:hidden;padding:6px 8px}
#end h2{font-size:16px}
#end p{margin:0 0 4px;font-size:12px}
#score table,#end table{font-size:12px}
#score th,#end th{padding:0 6px;line-height:16px}
#score td,#end td{padding:0 6px;line-height:16px}
.bz-board{width:calc(100vw - 12px);max-height:calc(100vh - 12px);padding:4px 8px}
.bz-board table{font-size:12px}
.bz-board th{padding:0 6px;line-height:15px}
.bz-board td{padding:0 6px;line-height:16px}
.bz-board tr.teamrow td{padding-top:2px}
.bz-board h2{font-size:16px;margin-bottom:2px}
.bz-hist{display:none}
.bz-buy{width:calc(100vw - 12px);max-height:calc(100vh - 12px);padding:8px 10px}
.bz-grid{grid-template-columns:repeat(auto-fill,minmax(118px,1fr))}
.bz-item{flex-direction:column;align-items:flex-start;justify-content:center;min-width:0;gap:0}
.sv .over{gap:2px}
.sv .over h1{font-size:20px;letter-spacing:.06em}
.sv .over p{font-size:13px;text-align:center}
.sv .over table{min-width:0;margin-top:4px;font-size:12px}
.sv .over th,.sv .over td{padding:2px 8px}
.sv .over th{font-size:10px;letter-spacing:0}
.sv .over .next{margin-top:4px;font-size:12px}
`;

const HUD = `
#eschint{font-size:0;margin-bottom:18px}
#eschint kbd{margin:0}
#topcol{top:8px;gap:3px;max-width:calc(100vw - 116px)}
#clock{font-size:18px}
#lead{color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#lead .goal{display:none}
#banner{font-size:13px}
#leftcol{left:10px;top:8px;gap:6px;max-width:calc(100vw - 20px)}
#cornerL{left:10px;bottom:10px;gap:3px}
#cornerR{right:10px;bottom:10px;gap:3px}
#vitals{width:100px}
#hpnum,#ammonum{font-size:24px}
#ammonum small{font-size:13px}
#wname,#ammo.blade #wname{font-size:12px;letter-spacing:0}
#radar{width:84px!important;height:84px!important}
#radar+b{display:none}
#feed{top:64px;right:10px;width:190px}
#feed .fi{font-size:12px;padding:0}
#feed .fi em{font-size:10px;letter-spacing:0;margin:0 4px}
#feed .fi:nth-last-child(n+3){display:none}
#medal{top:auto;bottom:calc(50% + 14px);padding:0;background:none;border:0;white-space:nowrap;text-shadow:var(--hud-shadow)}
#medal b,#medal span{display:inline;font-size:13px}
#medal b+span{margin-left:6px}
#notice{bottom:calc(50% + 40px);font-size:13px;width:max-content;max-width:calc(100vw - 20px);text-align:center}
#death{top:auto;bottom:calc(50% + 14px);width:max-content;max-width:calc(100vw - 20px)}
#death h2{margin:0;font-size:18px}
#death p{font-size:12px}
.hud:has(#vote:not(.hidden)) #death{bottom:auto;top:calc(50% + 14px)}
.hud:has(#vote:not(.hidden)):has(:is(#score,#end):not(.hidden)) :is(#topcol,#eschint){display:none}
.hud:has(#vote:not(.hidden)) :is(#score,#end){top:auto;bottom:6px;transform:translateX(-50%);max-height:calc(100vh - 90px)}
.hud:has(#death:not(.hidden)) :is(#medal,#armor,#radar){display:none}
.hud:has(#death:not(.hidden)) #notice{bottom:auto;top:calc(50% + 14px)}
#zipHint{top:calc(50% + 14px);bottom:auto;padding:0;font-size:13px}
#streaks{bottom:10px;gap:5px;max-width:none}
#streaks .chip{display:none;min-width:26px;padding:3px 6px}
#streaks .chip.ready{display:block}
#streaks .chip b{font-size:14px}
#streaks .chip small,#streaks .chip .chipname{display:none}
#armor{left:10px;bottom:52px;min-width:0;width:100px;font-size:10px;letter-spacing:.06em}
#armor .bar{height:4px;margin-top:1px}
#vote{width:min(300px,calc(100vw - 20px));padding:6px 10px}
#vote p:not(:first-child){display:none}
#vote p:first-child,#vote b{display:inline;margin:0;font-size:12px}
#vote b::before{content:' '}
#vote .row{margin-top:3px}
.hud:has(#vote:not(.hidden)) :is(#radar,#ladderhud,#medal,#notice,#feed){display:none}
#vote .time{margin-top:5px}
#ladderhud{width:150px;padding:5px 8px}
#ladderhud .top b{font-size:13px}
#ladderhud .lead,#ladderhud .strip,#ladderhud .gun:nth-child(2){display:none}
#ladderhud .gun{margin-top:1px}
.bz-top{gap:8px}
.bz-team{min-width:50px;gap:1px}
.bz-team b,.bz-clock b{font-size:16px}
.bz-team span{letter-spacing:.02em}
.bz-pips i{width:7px;height:5px}
.bz-pips{height:5px}
.bz-clock{gap:0}
.bz-clock small{font-size:12px;line-height:1.15;text-wrap:balance}
.bz-money{flex-direction:row;align-items:baseline;gap:7px;margin-bottom:0}
.bz-money b{font-size:15px}
.bz-money small.carry{font-size:0}
.bz-work{top:auto;bottom:calc(50% + 14px);width:190px;font-size:12px}
.bz-work div{height:4px;margin-top:2px}
.bz-prompt,.bz-buybtn{top:calc(50% + 16px);bottom:auto;padding:4px 10px;font-size:13px;min-height:28px}
.bz-end{top:auto;bottom:calc(50% + 14px);width:max-content;max-width:calc(100vw - 20px);white-space:normal;padding:4px 12px}
.bz-end b{font-size:16px}
.bz-end span{font-size:12px}
.svt-wave{font-size:13px;letter-spacing:0}
.svt-wave .bar{width:120px;margin-top:2px}
.svt-boss{width:min(240px,100%);font-size:11px;letter-spacing:.04em}
.svt-status{font-size:15px}
.svt-status.watch{font-size:12px}
.svt-status .bar{width:120px;margin-top:2px}
.svt-detail{font-size:12px;line-height:1.25}
.svt-team{font-size:12px;gap:0}
.svt-team div{min-width:96px}
.svt-team small{display:none}
.svt-team span:first-child{max-width:64px;overflow:hidden;text-overflow:ellipsis}
.hud:has(#vote:not(.hidden)) .svt-team{display:none}
.svt-pts b{font-size:16px;margin-right:4px}
.svt-pts .perks{gap:4px;margin-top:1px}
.svt-prompt{top:calc(50% + 16px);width:max-content;max-width:calc(100vw - 20px);white-space:normal;font-size:13px;padding:4px 8px}
.svt-prompt .about{margin-top:0;font-size:12px}
.svt-prompt .bar{margin-top:3px}
.svt-story{bottom:calc(50% + 36px);max-width:calc(100vw - 40px);font-size:13px}
.sv .pop{font-size:15px}
`;

// Under 340 px of height one line of each kind is what fits between the bands.
const SHORT = `
#feed .fi:nth-last-child(n+2){display:none}
.svt-prompt .about{display:none}
`;

const SHORTEST = `
#feed,.svt-story,.svt-pts .perks{display:none}
#ammo:not(.blade) #wname{display:none}
#radar{width:72px!important;height:72px!important}
.hud:has(#vote:not(.hidden)) :is(#topcol,#eschint){display:none}
.bz-board table{font-size:11px}
.bz-board td{line-height:14px}
.bz-board th{line-height:12px;font-size:10px}
`;

// The pad takes both lower corners, so own numbers go to the top left and every offer to the row beside them.
const TOUCH = `
#topcol{top:8px;left:118px;right:96px;transform:none;max-width:none}
#lead,.bz-pips,.bz-clock small:not(.planted){display:none}
#cornerL{top:8px}
#cornerR{left:var(--tl);right:auto;top:64px;bottom:auto;transform:none;align-items:flex-start}
#leftcol{top:104px}
#ammonum{font-size:20px}
#hpnum{font-size:20px}
#gear,#ammo:not(.blade) #wname,#feed,#medal,.svt-story,.svt-pts .perks,.svt-prompt .about{display:none}
#streaks{left:118px;top:62px;bottom:auto;flex-direction:row}
#streaks .chip.ready{display:flex}
#streaks .chip .chipname{font-size:12px}
#armor{left:var(--tl);top:98px;bottom:auto}
#radar{width:72px!important;height:72px!important}
#leftcol #vote{position:absolute;left:106px;top:-52px;width:164px;padding:3px 8px}
.hud:has(#vote:not(.hidden)) #streaks{display:none}
#notice{left:118px;right:82px;top:110px;bottom:auto;width:auto;max-width:none;transform:none;font-size:12px}
#ladderhud{width:104px}
.svt-wave,.svt-status{white-space:normal}
#ladderhud .gun{display:none}
.bz-money small:not(.carry){display:none}
.bz-prompt,.bz-buybtn,.svt-prompt,#zipHint{left:118px;right:auto;top:62px;bottom:auto;transform:none;max-width:calc(100vw - 230px);min-height:44px;white-space:normal;font-size:13px}
.bz:has(.bz-prompt:not([hidden])) .bz-work{display:none}
.bz-work{width:150px}
`;

const TOUCH_SHORTEST = `
#touch{--sp-k:.72!important}
#touch .sp-btn:not(.main) span{display:none}
#streaks{max-width:130px;gap:3px}
#streaks .chip.ready{flex:1 1 0;white-space:normal;padding:2px 4px}
#streaks .chip .chipname{font-size:11px;line-height:1.1}
.hud:has(#vote:not(.hidden)) #topcol{display:none}
#leftcol #vote{top:-101px;left:94px;width:146px}
#vitals,#armor{width:88px}
#notice,#radar,.svt-team,#ladderhud{display:none}
.svt-prompt,.bz-prompt,#zipHint{font-size:12px;line-height:1.2;padding:2px 6px}
`;

const TOUCH_TALL = `
#topcol{left:12px;right:12px;top:68px}
#cornerR{top:120px}
#leftcol{left:auto;right:12px;top:120px;align-items:flex-end}
#leftcol #vote{position:static;top:auto}
#armor{top:154px}
#streaks,.bz-prompt,.bz-buybtn,.svt-prompt,#zipHint{left:12px;top:180px;max-width:calc(100vw - 24px)}
#notice{left:12px;right:12px;top:calc(50% + 14px)}
`;

const at = (query: string, state: string, css: string): string => `@media ${query}{\n${under(state, css)}\n}\n`;
const MOUSE = 'html:not(.touch) body';
const PAD = 'html.touch body';
const SMALL = '(max-width:860px),(max-height:420px)';
const ZIP = 'html.touch:has(#zipHint:not(.hidden)) #streaks,html.touch:has(#vote:not(.hidden)) :is(#zipHint,.svt-prompt){display:none!important}\n';
const PAD_WIDE = '(max-width:600px) and (min-aspect-ratio:1/1),(max-height:319px) and (min-aspect-ratio:1/1)';
const PAD_TALL = '(max-height:560px) and (max-aspect-ratio:1/1)';

export const SMALL_CSS = [
  at('(max-width:640px),(max-height:420px)', 'html body', MENU),
  at('(max-width:640px),(max-height:520px)', 'html body', LISTS),
  at('(max-width:480px)', 'html body', '#board table{font-size:12px}\n#board th,#board td{padding:3px 5px}\n#board td:first-child{max-width:110px}\n#board table:not(.night) :is(th,td):nth-child(n+6){display:none}\n#score .gun,#end .gun,.sv .over :is(th,td):is(:nth-child(3),:nth-child(5)){display:none}'),
  at('(max-width:340px)', 'html body', '#board td:first-child{max-width:96px}\n#board table:not(.night) :is(th,td):nth-child(n+5){display:none}'),
  at(SMALL, MOUSE, HUD),
  at('(max-height:340px)', MOUSE, SHORT),
  at('(max-height:280px)', MOUSE, SHORTEST),
  at('(max-width:340px)', MOUSE, '#streaks{bottom:78px}\n#feed{width:140px;top:74px}\n#wname,#ammo.blade #wname{font-size:11px}\n#ladderhud{width:130px}\n.bz-top{gap:4px}\n.bz-team{min-width:46px}'),
  at('(min-width:861px) and (max-width:1000px)', MOUSE, '.hud:has(#vote:not(.hidden)) :is(#score,#end){top:auto;bottom:6px;transform:translateX(-50%)}\n.hud:has(#death:not(.hidden)) #medal{display:none}\n.hud:has(#vote:not(.hidden)) #death{top:58%}'),
  at('(min-height:421px) and (max-height:640px) and (min-aspect-ratio:1/1)', 'html body', '#medal{top:auto;bottom:calc(50% + 24px)}'),
  at('(min-height:421px) and (max-height:640px) and (min-aspect-ratio:1/1)', MOUSE, '#medal{background:none;border:0;padding:0}'),
  at(PAD_WIDE, PAD, HUD + TOUCH.trim()),
  at(PAD_TALL, PAD, HUD + TOUCH.trim() + TOUCH_TALL),
  `@media ${PAD_WIDE},${PAD_TALL}{\n${ZIP}}\n`,
  at(`${PAD_TALL} and (max-width:340px)`, PAD, '#touch{--sp-k:.74!important}\n#touch .sp-btn:not(.main){font-size:10px}'),
  at('(max-height:280px)', PAD, TOUCH_SHORTEST),
].join('');

const ROW_PX = 17;

// How many players a score list has room for; the big window shows them all.
export function rowsThatFit(width: number, height: number, headPx: number, teamRows: number): number {
  if (width > 640 && height > 520) return Infinity;
  return Math.max(1, Math.floor((height - 12 - 14 - headPx) / ROW_PX) - 1 - teamRows);
}

// Cuts a list to the room there is, but never drops your own row.
export function cutRows<T extends { me: boolean }>(rows: T[], room: number): T[] {
  if (rows.length <= room) return rows;
  const top = rows.slice(0, room);
  const mine = rows.find((r) => r.me);
  return mine && !top.includes(mine) ? [...top.slice(0, -1), mine] : top;
}
