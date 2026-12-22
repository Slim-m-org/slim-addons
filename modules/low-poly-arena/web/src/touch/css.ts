// The touch pad and every rule that only applies while it shows (html.touch). Sizes follow the design scale.
export const TOUCH_CSS = `
html.touch{touch-action:none;overscroll-behavior:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
html.touch #card{touch-action:pan-y;overscroll-behavior:contain}
#touch{position:absolute;inset:0;pointer-events:none;touch-action:none;user-select:none;-webkit-user-select:none}
#touch.hidden{display:none!important}
.tlook{position:absolute;inset:0;pointer-events:auto;touch-action:none}
.tstick{position:absolute;left:0;bottom:0;width:44%;height:72%;pointer-events:auto;touch-action:none}
.sp-rest[hidden],.sp-stick[hidden]{display:none}
.tbtns{position:absolute;inset:0;pointer-events:none}
.tmenu{position:absolute;top:calc(8px + env(safe-area-inset-top));right:calc(12px + env(safe-area-inset-right));min-width:64px;min-height:44px;pointer-events:auto;touch-action:none}
html.touch{--tl:calc(12px + env(safe-area-inset-left))}
html.touch #cornerL{left:var(--tl);top:calc(10px + env(safe-area-inset-top));bottom:auto;gap:2px}
html.touch #leftcol{left:var(--tl);top:calc(122px + env(safe-area-inset-top));max-width:230px}
html.touch #cornerR{right:auto;left:50%;transform:translateX(-50%);bottom:calc(10px + env(safe-area-inset-bottom));align-items:center}
html.touch #topcol{top:calc(8px + env(safe-area-inset-top));max-width:calc(100vw - 480px)}
html.touch #hpnum,html.touch #ammonum{font-size:var(--fs-title)}
html.touch #vote{width:220px;padding:8px 10px}
html.touch .svt-prompt kbd,html.touch .svt-ready kbd,html.touch #vote kbd,html.touch #eschint,html.touch #zipHint kbd,html.touch #streaks .chip b>span:first-child{display:none!important}
html.touch #streaks .chip .chipname{display:inline!important}
html.touch #streaks{left:var(--tl);transform:none;gap:6px;max-width:none}
html.touch #streaks .chip b{font-size:var(--fs-caption)}
html.touch #streaks .chip,html.touch .svt-prompt,html.touch #zipHint{pointer-events:auto;touch-action:none}
html.touch #streaks .chip{min-height:44px;min-width:0;padding:4px 8px;display:flex;flex-direction:column;justify-content:center}
html.touch #feed{top:calc(60px + env(safe-area-inset-top));right:calc(12px + env(safe-area-inset-right));width:240px}
html.touch #streaks{top:calc(56px + env(safe-area-inset-top));bottom:auto}
html.touch #notice{bottom:calc(150px + env(safe-area-inset-bottom))}
html.touch #zipHint{bottom:calc(182px + env(safe-area-inset-bottom))}
html.touch #card .ui-btn,html.touch #card .opt,html.touch #card summary,html.touch #card select.ui-select{min-height:44px}
html.touch #play{position:sticky;top:0;z-index:3}
html.touch .set{grid-template-columns:104px 1fr 44px;margin:8px 0}
html.touch input[type=range]{min-height:32px}
.touchonly{display:none!important}
html.touch .pick:not(.shut) .set.touchonly{display:grid!important}
.touchhelp{display:none}
html.touch .touchhelp{display:block;margin:0 0 16px}
html.touch .touchhelp p{margin:0 0 6px;font-size:var(--fs-ui);line-height:1.4}
html.touch .touchhelp b{font-weight:600}
html.touch #keysPanel .keys{display:none}
html.touch .pick.fold>h3{display:flex;align-items:center;justify-content:space-between;min-height:44px;margin:0;cursor:pointer}
html.touch .pick.fold>h3::after{content:'';width:8px;height:8px;margin-right:6px;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg)}
html.touch .pick.fold.shut>h3::after{transform:rotate(-45deg)}
html.touch .pick.fold.shut>:not(h3){display:none}
html.touch .pick.fold{margin:0;border-bottom:1px solid var(--border)}
html.touch .pick.fold:not(.shut){padding-bottom:12px}
@media(orientation:portrait){
html.touch #topcol{top:calc(100px + env(safe-area-inset-top));max-width:calc(100vw - 24px)}
html.touch #armor{top:calc(60px + env(safe-area-inset-top))}
html.touch #leftcol{top:calc(160px + env(safe-area-inset-top))}
html.touch #cornerR{left:auto;right:calc(12px + env(safe-area-inset-right));transform:none;bottom:calc(284px + env(safe-area-inset-bottom));align-items:flex-end}
html.touch #feed{top:calc(400px + env(safe-area-inset-top));width:200px}
html.touch #streaks{top:calc(146px + env(safe-area-inset-top));flex-direction:column;align-items:flex-start}
html.touch #notice{bottom:calc(50% + 30px)}
html.touch #zipHint{bottom:calc(360px + env(safe-area-inset-bottom))}
html.touch .svt-story{left:var(--tl);transform:none;bottom:calc(290px + env(safe-area-inset-bottom));max-width:calc(100vw - 160px);text-align:left}
html.touch:where(:has(#streaks:not(.hidden))) #leftcol{top:calc(250px + env(safe-area-inset-top))}
html.touch #feed .fi:nth-last-child(n+3){display:none}
html.touch .svt-prompt,html.touch .bz-prompt{top:calc(50% + 18px);bottom:auto}
html.touch .bz-top{margin-top:14px}
html.touch #vote p:not(:first-child){display:none}
}
@media(orientation:landscape) and (max-height:430px){
html.touch #feed .fi:nth-last-child(n+3){display:none}
html.touch #zipHint{bottom:calc(150px + env(safe-area-inset-bottom))}
html.touch #notice{bottom:calc(50% + 14px)}
html.touch #medal{top:64%;bottom:auto;padding:4px 14px}
html.touch .svt-story{bottom:calc(50% + 36px)}
html.touch #vote{padding:6px 10px}
html.touch #vote p:not(:first-child){display:none}
}
`;
