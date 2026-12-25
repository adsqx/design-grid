// This stylesheet is installed only in the overlay's shadow root.
export const css = `
:host{all:initial;color-scheme:dark;--accent:#cefa75;--mono:ui-monospace,SFMono-Regular,Consolas,monospace}
.box,.mark,.pad,.margin,.pin,.tip,.gap{position:fixed;pointer-events:none;box-sizing:border-box}
.box{overflow:hidden;display:grid;grid-auto-flow:column;grid-auto-columns:1fr}
.col{min-width:0;background:#b364ff1c;box-shadow:inset 1px 0 #af5df673,inset -1px 0 #af5df673}
.col span{display:inline-block;margin:4px;padding:2px 4px;background:#502b77;color:#fff;border-radius:4px;font:10px/1 var(--mono)}
.rows{position:absolute;inset:0}
.mark{--c:#c22d46;outline:2px solid var(--c);outline-offset:-1px}
.mark[data-fits]{--c:#087951;outline-width:1px}
.mark span{position:absolute;left:0;top:0;padding:3px 5px;border-bottom-right-radius:5px;background:var(--c);color:#fff;font:10px/1.2 var(--mono);white-space:nowrap}
.pad,.margin{border-style:solid}
.pad{border-color:rgb(60 200 120/.42);background:rgb(90 150 255/.2)}
.margin{border-color:rgb(255 160 60/.45)}
.pin{outline:2px solid var(--accent)}
.tip,.panel{background:#12181ff7;border:1px solid #ffffff24;color:#f9fbfe;box-shadow:0 10px 24px #08152938,0 2px 6px #08152933}
.tip{max-width:min(420px,90vw);padding:9px 11px;border-radius:9px;font:11px/1.6 var(--mono);white-space:pre-wrap;overflow-wrap:anywhere}
.gap{background:var(--accent);color:#101820;font:600 10px/14px var(--mono);text-align:center}
.gap span{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:0 4px;border-radius:3px;background:var(--accent);white-space:nowrap}
.panel{box-sizing:border-box;position:fixed;left:calc(12px + var(--dg-left,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px) + var(--dg-bottom,0px));max-width:calc(100vw - 24px - var(--dg-left,0px) - var(--dg-right,0px));display:flex;flex-wrap:wrap;gap:4px;align-items:center;padding:6px;border-radius:14px;font:600 12px/1 system-ui;pointer-events:auto}
button,select{box-sizing:border-box;min-height:34px;padding:7px 10px;border:0;border-radius:8px;color:#d4dce6;background:#ffffff0e;font:inherit;cursor:pointer}
button:hover,select:hover{background:#ffffff21;color:white}
button[aria-pressed=true]{background:var(--accent);color:#18210e}
button:focus-visible,select:focus-visible{outline:2px solid #8fc0ff;outline-offset:1px}
select{font-family:var(--mono)}
option{background:#151c24;color:white}
@media(max-width:620px){
 .panel{bottom:auto;top:calc(8px + env(safe-area-inset-top,0px) + var(--dg-top,0px));left:calc(50% + (var(--dg-left,0px) - var(--dg-right,0px))/2);transform:translateX(-50%);width:max-content;justify-content:center}
 .panel[data-off]>:not(:first-child){display:none}
 button,select{min-height:38px}
}
`;
