export const css = `
  .ht {
    --bg:#FFFFFF; --bg2:#F6F6F6; --card:#FFFFFF; --line:#E4E4E4; --line2:#EFEFEF;
    --ink:#161616; --ink2:#5A5A5A; --mute:#8C8C8C; --field:#FAFAFA;
    --acc:#1C1C1C; --acc-hover:#000000; --acc-soft:#ECECEC; --acc-ink:#2A2A2A; --on-acc:#FFFFFF; --glow:rgba(0,0,0,.16);
    --bad:#9A3B2E; --bad-soft:#F5E6E3; --warn-soft:#F3EDD9; --warn-ink:#6B5A2E; --good:#2F6B3C; --good-soft:#E4F0E6;
    --shadow:rgba(0,0,0,.06);
  }
  .ht.dark {
    --bg:#141414; --bg2:#1C1C1C; --card:#1E1E1E; --line:#2E2E2E; --line2:#262626;
    --ink:#ECECEC; --ink2:#B4B4B4; --mute:#7C7C7C; --field:#232323;
    --acc:#E4E4E4; --acc-hover:#FFFFFF; --acc-soft:#2A2A2A; --acc-ink:#D4D4D4; --on-acc:#111111; --glow:rgba(255,255,255,.22);
    --bad:#E08A7C; --bad-soft:#3A2521; --warn-soft:#2E2A1C; --warn-ink:#D9C89A; --good:#8FCB9B; --good-soft:#1E2E22;
    --shadow:rgba(0,0,0,.4);
  }
  .ht { font-family: -apple-system, "Segoe UI", system-ui, sans-serif; color:var(--ink); background:var(--bg); min-height:100vh; -webkit-font-smoothing:antialiased; }
  .ht * { box-sizing:border-box; }
  .ht h1,.ht h2,.ht h3 { font-family:inherit; font-weight:500; letter-spacing:-.01em; }
  .ht-top { display:flex; align-items:center; gap:10px; padding:calc(18px + env(safe-area-inset-top)) 24px 0; flex-wrap:wrap; }
  .ht-top h1 { font-size:22px; margin:0; letter-spacing:-.01em; }
  .brand { font-size:12px; color:var(--mute); letter-spacing:.04em; text-transform:uppercase; }
  .ht-tabs { display:flex; gap:2px; background:var(--bg2); padding:3px; border-radius:10px; border:1px solid var(--line2); }
  .ht-tabs button { border:0; background:none; font:inherit; font-size:13px; padding:6px 13px; border-radius:8px; color:var(--ink2); cursor:pointer; white-space:nowrap; }
  .ht-tabs button.on { background:var(--card); color:var(--ink); box-shadow:0 1px 2px var(--shadow); }
  .ht-spacer { flex:1; }
  .ht-link { border:0; background:none; font:inherit; font-size:13px; color:var(--mute); cursor:pointer; padding:6px 8px; border-radius:8px; }
  .ht-link:hover { background:var(--acc-soft); color:var(--acc-ink); }
  .ht-main { padding:16px 24px 60px; max-width:1040px; }
  .ht-status { display:flex; align-items:center; gap:10px; font-size:13px; padding:10px 14px; border-radius:12px; background:var(--warn-soft); color:var(--warn-ink); margin-bottom:18px; }
  .ht-update { display:flex; align-items:center; justify-content:space-between; gap:10px; font-size:13px; padding:8px 8px 8px 14px; border-radius:14px; background:var(--card); border:1px solid var(--line); box-shadow:0 4px 16px var(--shadow); margin-bottom:8px; }
  .ht-offline { display:flex; align-items:center; gap:8px; font-size:12px; padding:7px 12px; border-radius:12px; border:1px dashed var(--line2); color:var(--ink2); margin-bottom:8px; }
  .ht-offline svg { width:15px; height:15px; flex-shrink:0; }
  .ht-status.clear { background:var(--acc-soft); color:var(--acc-ink); font-size:12px; padding:7px 12px; gap:8px; margin-bottom:12px; white-space:nowrap; }
  .ht-status .status-line { min-width:0; overflow:hidden; text-overflow:ellipsis; }
  .ht-status.clear .dot { width:6px; height:6px; }
  .ht-status .dot { width:8px; height:8px; border-radius:50%; background:var(--warn-ink); flex-shrink:0; box-shadow:0 0 8px var(--warn-ink); }
  .ht-status.clear .dot { background:var(--acc); box-shadow:0 0 8px var(--glow); }
  .ht-nav { display:flex; align-items:center; gap:8px; margin-bottom:14px; }
  .ht-nav h2 { font-size:20px; margin:0; }
  .ht-nav > button { border:1px solid var(--line); background:var(--card); width:30px; height:30px; border-radius:8px; cursor:pointer; font-size:15px; color:var(--ink2); }
  .ht-nav > button:hover { border-color:var(--acc); color:var(--acc); }
  .ht-nav .today { width:auto; padding:0 10px; font-size:12px; }
  .ht-nav .btn { width:auto; height:auto; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:16px 18px; }
  .card h3 { font-size:16px; margin:0 0 10px; }
  .ht-day { display:grid; grid-template-columns:1.2fr 1fr; gap:14px; }
  .ht-field { display:flex; flex-direction:column; gap:6px; margin-bottom:14px; font-size:13px; color:var(--ink2); }
  .ht-field input,.ht-field select,.ht-field textarea { font:inherit; font-size:14px; color:var(--ink); padding:9px 11px; border:1px solid var(--line); border-radius:10px; background:var(--field); color-scheme:light; }
  .ht.dark .ht-field input,.ht.dark .ht-field select,.ht.dark .ht-field textarea,.ht.dark .t input,.ht.dark .t select { color-scheme:dark; }
  .ht-field textarea { min-height:72px; resize:vertical; line-height:1.45; }
  .ht-field input:focus,.ht-field select:focus,.ht-field textarea:focus { outline:none; border-color:var(--acc); box-shadow:0 0 0 3px var(--acc-soft); background:var(--card); }
  .ht-row { display:flex; gap:12px; flex-wrap:wrap; }
  .ht-row .ht-field { flex:1; min-width:130px; }
  .btn { font:inherit; font-size:13px; padding:8px 14px; border-radius:10px; border:1px solid var(--acc); background:var(--acc); color:var(--on-acc); cursor:pointer; transition:background .15s, border-color .15s, box-shadow .15s; }
  .btn:hover { background:var(--acc-hover); border-color:var(--acc-hover); box-shadow:0 0 12px var(--glow); }
  .btn.ghost { background:var(--card); color:var(--ink2); border-color:var(--line); }
  .btn.ghost:hover { border-color:var(--acc); color:var(--acc); background:var(--card); }
  .btn.sm { padding:5px 10px; font-size:12px; border-radius:8px; }
  .btn:disabled { opacity:.4; cursor:default; }
  .btn:focus-visible { outline:2px solid var(--acc); outline-offset:2px; }
  .scale { display:flex; gap:5px; }
  .scale button { flex:1; height:38px; border:1px solid var(--line); background:var(--field); font:inherit; font-size:13px; cursor:pointer; border-radius:9px; color:var(--ink2); transition:background .12s, border-color .12s; }
  .scale button:hover { border-color:var(--acc); color:var(--acc); }
  .scale button.on { background:var(--acc); color:var(--on-acc); border-color:var(--acc); box-shadow:0 0 10px var(--glow); }
  .pill { display:inline-block; padding:3px 9px; border-radius:999px; font-size:12px; }
  .pill.tolerated,.pill.established { background:var(--good-soft); color:var(--good); }
  .pill.not-tolerated,.pill.discontinued { background:var(--bad-soft); color:var(--bad); }
  .pill.testing { background:var(--warn-soft); color:var(--warn-ink); }
  .pill.unknown,.pill.baseline { background:var(--bg2); color:var(--ink2); }
  .check { list-style:none; margin:0; padding:0; font-size:13px; }
  .check li { display:flex; align-items:center; gap:10px; min-height:42px; padding:8px 0; border-bottom:1px solid var(--line2); cursor:pointer; user-select:none; }
  .check li:last-child { border-bottom:0; }
  .check .box { width:18px; height:18px; border:1.5px solid var(--line); border-radius:5px; display:flex; align-items:center; justify-content:center; font-size:12px; color:var(--on-acc); flex-shrink:0; transition:background .12s, border-color .12s; }
  .check li:hover .box { border-color:var(--acc); }
  .check li.on .box { background:var(--acc); border-color:var(--acc); }
  .check .box.mod { background:var(--warn-ink); border-color:var(--warn-ink); color:var(--bg); }
  .check .box.skip { background:var(--line); border-color:var(--line); color:var(--mute); }
  .check li.on span:not(.box):not(.pill) { color:var(--mute); }
  .switch { width:34px; height:20px; border-radius:999px; border:0; background:var(--line); position:relative; cursor:pointer; padding:0; transition:background .15s; flex-shrink:0; }
  .switch::after { content:""; position:absolute; top:2px; left:2px; width:16px; height:16px; border-radius:50%; background:#fff; transition:left .15s; box-shadow:0 1px 2px rgba(0,0,0,.2); }
  .switch.on { background:var(--acc); }
  .switch.on::after { left:16px; background:var(--on-acc); }
  .t tr.off td { color:var(--mute); }
  .list { list-style:none; margin:0; padding:0; font-size:13px; }
  .list li { display:flex; justify-content:space-between; gap:10px; padding:7px 0; border-bottom:1px solid var(--line2); }
  .list li:last-child { border-bottom:0; }
  .list .muted { color:var(--mute); }
  .empty { font-size:13px; color:var(--mute); line-height:1.5; }
  .week { display:grid; grid-template-columns:repeat(7,1fr); gap:10px; }
  .cell { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:12px; cursor:pointer; min-height:150px; display:flex; flex-direction:column; gap:8px; text-align:left; font:inherit; color:var(--ink); transition:border-color .12s; }
  .cell:hover { border-color:var(--acc); }
  .cell.today { border-color:var(--acc); box-shadow:0 0 0 3px var(--acc-soft), 0 0 14px var(--glow); }
  .cell.empty-cell { background:var(--bg2); }
  .cell .date { font-size:12px; color:var(--mute); }
  .cell .energy { font-size:28px; line-height:1; }
  .cell .energy small { font-size:12px; color:var(--mute); margin-left:3px; }
  .cell .meta { font-size:11px; color:var(--ink2); line-height:1.4; }
  .cell .flare { color:var(--bad); }
  .month { display:grid; grid-template-columns:repeat(7,1fr); gap:6px; }
  .month .hd { font-size:11px; color:var(--mute); text-align:center; padding-bottom:4px; }
  .mcell { background:var(--card); border:1px solid var(--line); border-radius:10px; padding:8px; min-height:72px; cursor:pointer; font:inherit; color:var(--ink); text-align:left; display:flex; flex-direction:column; gap:3px; transition:border-color .12s; }
  .mcell:hover { border-color:var(--acc); }
  .mcell.today { border-color:var(--acc); }
  .mcell.blank { background:transparent; border-color:transparent; cursor:default; }
  .mcell .d { font-size:11px; color:var(--mute); }
  .mcell .e { font-size:18px; }
  .mcell .f { font-size:10px; color:var(--bad); }
  .mcell .m { font-size:10px; color:var(--mute); }
  .lib { display:grid; grid-template-columns:minmax(0,1fr); gap:14px; }
  .lib > .card { min-width:0; }
  table.t { width:100%; border-collapse:collapse; font-size:13px; margin-top:6px; }
  .t th { text-align:left; font-weight:500; color:var(--mute); padding:6px 8px 8px 0; border-bottom:1px solid var(--line); font-size:12px; }
  .t td { padding:9px 8px 9px 0; border-bottom:1px solid var(--line2); vertical-align:top; }
  .t select,.t input { font:inherit; font-size:13px; border:0; background:none; padding:0; color:var(--ink); }
  .t input { border-bottom:1px solid var(--line); padding:2px 0; }
  .t input:focus { outline:none; border-bottom-color:var(--acc); }
  .warn { font-size:13px; color:var(--bad); background:var(--bad-soft); padding:10px 14px; border-radius:10px; margin-bottom:12px; line-height:1.45; }
  .hint { font-size:12px; color:var(--mute); line-height:1.5; }
  .insights { display:grid; grid-template-columns:repeat(auto-fill,minmax(280px,1fr)); gap:12px; margin-top:16px; }
  .insight { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:14px 16px; font-size:13px; line-height:1.5; }
  .insight b { display:block; font-weight:500; margin-bottom:4px; }
  .insight p { margin:0 0 8px; }
  .insight p:last-child { margin-bottom:0; }
  .insight .ins-found { font-size:15px; font-weight:500; line-height:1.3; margin-bottom:6px; }
  .insight:has(.ins-found) > b { font-size:12px; font-weight:400; color:var(--ink2); margin-bottom:2px; }
  .insight .ins-small { font-size:12px; color:var(--ink2); }
  .ins-tabs { display:flex; gap:2px; margin:8px 0 2px; padding:2px; border:1px solid var(--line); border-radius:9px; background:var(--bg2); }
  .ins-tabs button { flex:1; min-height:30px; border:0; border-radius:7px; background:none; font:inherit; font-size:12px; color:var(--ink2); cursor:pointer; }
  .ins-tabs button.on { background:var(--card); color:var(--ink); box-shadow:0 1px 2px var(--shadow); }
  .ins-t { width:100%; border-collapse:collapse; margin:8px 0 10px; font-variant-numeric:tabular-nums; }
  .ins-t th,.ins-t td { padding:6px 0 6px 8px; text-align:right; font-weight:400; vertical-align:baseline; border-bottom:1px solid var(--line); }
  .ins-t th:first-child,.ins-t td:first-child { text-align:left; padding-left:0; }
  .ins-t thead th { font-size:12px; line-height:1.25; color:var(--ink2); vertical-align:bottom; }
  .ins-t small { display:block; font-size:11px; font-weight:400; line-height:1.3; color:var(--ink2); }
  .ins-t tbody tr:last-child th,.ins-t tbody tr:last-child td { border-bottom:0; }
  .ins-t .ins-ch { font-size:12px; }
  .ins-t .ins-ch span { font-size:13px; white-space:nowrap; }
  .ins-t .quiet .ins-ch { color:var(--ink2); }
  .ins-t .top th,.ins-t .top td { font-weight:600; }
  .ins-fine summary { cursor:pointer; font-size:12px; color:var(--ink2); padding:4px 0; }
  .ins-fine p { font-size:12px; color:var(--ink2); margin-top:4px; }
  .insight.up { border-left:3px solid var(--acc); }
  .insight.down { border-left:3px solid var(--bad); }
  .insight.flat { border-left:3px solid var(--line); }
  .btn.xs { padding:5px 10px; font-size:12px; border-radius:8px; display:inline-flex; align-items:center; gap:6px; line-height:1; }
  .btn.xs svg { opacity:.7; }
  .menu-wrap { position:relative; display:inline-flex; }
  .menu { position:absolute; top:calc(100% + 5px); right:0; z-index:20; min-width:210px; background:var(--card); border:1px solid var(--line); border-radius:12px; padding:5px; box-shadow:0 6px 20px var(--shadow); }
  .menu button { display:block; width:100%; text-align:left; border:0; background:none; font:inherit; font-size:13px; color:var(--ink); padding:8px 10px; border-radius:8px; cursor:pointer; }
  .menu button:hover { background:var(--acc-soft); color:var(--acc-ink); }
  .menu button.danger { color:var(--bad); border-top:1px solid var(--line2); border-radius:0 0 8px 8px; margin-top:3px; }
  .menu button.danger:hover { background:var(--bad-soft); color:var(--bad); }
  .btn.danger, .btn.danger:hover { background:var(--bad); border-color:var(--bad); color:var(--card); box-shadow:none; }
  .menu button small { display:block; font-size:11px; color:var(--mute); margin-top:2px; }
  .menu button:hover small { color:inherit; opacity:.75; }
  .menu button.cancel { color:var(--mute); border-top:1px solid var(--line2); border-radius:0 0 8px 8px; margin-top:3px; }
  .brand-logo { height:22px; width:auto; mix-blend-mode:multiply; filter:drop-shadow(0 0 5px var(--glow)); }
  .ht.dark .brand-logo { filter:invert(1) drop-shadow(0 0 6px var(--glow)); mix-blend-mode:screen; }
  .auth { display:flex; align-items:center; justify-content:center; padding:24px; }
  .auth .card { width:100%; max-width:380px; padding:28px 28px 22px; }
  .auth .logo { display:block; height:180px; width:auto; margin:-40px auto -34px; mix-blend-mode:multiply; filter:drop-shadow(0 0 14px var(--glow)); }
  .ht.dark .logo { filter:invert(1) drop-shadow(0 0 18px var(--glow)); mix-blend-mode:screen; }
  .auth h1 { font-size:22px; margin:0; text-align:center; }
  .auth .sub { text-align:center; margin:4px 0 18px; }
  .auth .btn { width:100%; margin-top:4px; }
  .auth .switch-mode { margin-top:12px; text-align:center; }
  .ht-tabs .short { display:none; }
  .tscroll { overflow-x:auto; -webkit-overflow-scrolling:touch; margin:0 -18px; padding:0 18px; }
  .mlist { display:flex; flex-direction:column; gap:6px; }
  .mrow { display:flex; align-items:baseline; gap:10px; padding:10px 12px; background:var(--card); border:1px solid var(--line); border-radius:12px; font:inherit; color:var(--ink); text-align:left; cursor:pointer; width:100%; }
  .mrow.future { opacity:.55; }
  .mrow.today { border-color:var(--acc); box-shadow:0 0 0 3px var(--acc-soft), 0 0 12px var(--glow); }
  .mrow .d { width:60px; flex-shrink:0; font-size:12px; color:var(--mute); }
  .mrow .e { width:48px; flex-shrink:0; font-size:18px; }
  .mrow .tags { display:flex; flex-wrap:wrap; gap:3px 10px; flex:1; font-size:11px; color:var(--mute); }
  .mrow .f { color:var(--bad); }
  .ht-brand { display:flex; align-items:baseline; gap:8px; }
  .ht-brand .brand-logo { align-self:center; }
  .ht-actions { display:flex; align-items:center; gap:6px; }
  .ht-link.with-icon { display:inline-flex; align-items:center; gap:6px; }
  .icon-btn { border:1px solid var(--line); background:var(--card); color:var(--ink2); width:32px; height:32px; border-radius:8px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; padding:0; }
  .icon-btn:hover { border-color:var(--acc); color:var(--acc); }
  .status-icon { display:inline-flex; align-items:center; justify-content:center; width:32px; height:32px; color:var(--mute); }
  .status-icon.bad { color:var(--bad); }
  .status-icon { border:0; background:none; cursor:pointer; padding:0; border-radius:8px; }
  .status-icon:hover { color:var(--acc); }
  .status-icon.syncing svg { animation:ht-pulse 1s ease-in-out infinite; }
  @keyframes ht-pulse { 0%,100% { opacity:1; } 50% { opacity:.3; } }
  .list li.editing { background:var(--acc-soft); margin:0 -8px; padding-left:8px; padding-right:8px; border-radius:8px; }
  .dose-ctl button:disabled { opacity:.35; cursor:default; }
  .mob-only { display:none; }
  .menu button svg { vertical-align:-3px; margin-right:6px; }
  .menu-head { padding:8px 10px 9px; font-size:12px; color:var(--ink); border-bottom:1px solid var(--line2); margin-bottom:3px; word-break:break-all; }
  .menu-head small { display:block; color:var(--mute); margin-top:2px; }
  .modal-bg { position:fixed; inset:0; background:rgba(0,0,0,.4); display:flex; align-items:center; justify-content:center; padding:20px; z-index:50; }
  .modal { position:relative; background:var(--card); color:var(--ink); border:1px solid var(--line); border-radius:16px; padding:20px 22px; width:100%; max-width:680px; max-height:90vh; overflow:auto; box-shadow:0 20px 60px var(--shadow); }
  .modal h2 { font-size:17px; margin:0 32px 10px 0; }
  .modal h3 { font-size:14px; margin:0 0 6px; }
  .modal .close { position:absolute; top:12px; right:12px; }
  .csv-grid { display:grid; grid-template-columns:1fr 1fr; gap:18px; margin-top:8px; }
  .csv-ex { width:100%; height:auto; display:block; margin:6px 0 12px; color:var(--ink); }
  .ht-tools { display:flex; align-items:center; gap:8px; }
  .ht-status svg { flex-shrink:0; filter:drop-shadow(0 0 5px currentColor); }
  .m svg, .meta svg, .tags svg { vertical-align:-2px; }
  .btn.xs .lbl { margin-left:6px; }
  .addform { background:var(--bg2); border-radius:12px; padding:12px 14px 4px; margin:8px 0 12px; }
  .llist { display:flex; flex-direction:column; gap:6px; margin-top:8px; }
  .lrow { border:1px solid var(--line); border-radius:12px; background:var(--field); }
  .lrow-head { display:flex; align-items:center; gap:10px; padding:9px 12px; cursor:pointer; user-select:none; }
  .lrow-main { flex:1; min-width:0; overflow:hidden; }
  .lrow-name { display:block; font-size:13px; }
  .lrow-sub { display:block; font-size:11px; color:var(--mute); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .lrow.off .lrow-name { color:var(--mute); }
  .lrow-body { border-top:1px solid var(--line2); padding:2px 12px 8px; }
  .kv { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:7px 0; font-size:13px; border-bottom:1px solid var(--line2); }
  .kv:last-of-type { border-bottom:0; }
  .kv b { font-weight:400; font-size:12px; color:var(--mute); flex-shrink:0; }
  .kv input, .kv select { font:inherit; font-size:13px; border:0; background:none; color:var(--ink); text-align:right; max-width:60%; padding:0; }
  .kv input { border-bottom:1px solid var(--line); padding:2px 0; }
  .lrow-actions { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:0; padding-top:4px; } .lrow-actions .ht-link { white-space:nowrap; padding-left:8px; padding-right:8px; }
  .day-actions { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
  .day-actions > .ht-link.with-icon { font-size:12px; color:var(--mute); padding:4px 6px; white-space:nowrap; }
  .day-actions > .ht-link.with-icon:hover { color:var(--bad); background:var(--bad-soft); }
  .day-actions .confirm { font-size:13px; color:var(--ink2); display:inline-flex; align-items:center; gap:4px; flex-wrap:wrap; }
  .ht-link.danger { color:var(--bad); }
  .ht-link.danger:hover { background:var(--bad-soft); color:var(--bad); }
  .modal h3 svg { vertical-align:-2px; margin-right:4px; }
  .dose-ctl { display:inline-flex; align-items:center; gap:2px; font-size:12px; }
  .dose-ctl button { width:24px; height:24px; border:1px solid var(--line); background:var(--card); border-radius:6px; font:inherit; font-size:14px; line-height:1; padding:0; cursor:pointer; color:var(--ink2); }
  .dose-ctl button:hover { border-color:var(--acc); color:var(--acc); }
  .dose-ctl .amt { min-width:58px; text-align:center; color:var(--ink2); }
  .check li.on .dose-ctl .amt.changed { color:var(--warn-ink); font-weight:500; }
  .check li:has(+ .dose-why) { border-bottom:0; }
  .check li.dose-why { flex-wrap:wrap; gap:6px 10px; min-height:0; padding:0 0 10px 28px; cursor:default; user-select:auto; }
  .check li.dose-why .hint { flex:1 1 100%; margin:0; color:var(--warn-ink); }
  .check li.dose-why input { flex:1 1 180px; min-width:0; font:inherit; font-size:13px; color:var(--ink); padding:6px 10px; border:1px solid var(--line); border-radius:8px; background:var(--field); }
  .check li.dose-why input:focus { outline:none; border-color:var(--acc); box-shadow:0 0 0 3px var(--acc-soft); background:var(--card); }
  .ht.dark .check li.dose-why input { color-scheme:dark; }
  .dose-keep { display:inline-flex; flex-wrap:wrap; align-items:center; gap:6px 10px; }
  .check li.dose-why .dose-keep .hint { flex:1 1 100%; color:var(--ink2); }
  .dose-past { margin:2px 0 8px; font-size:12px; }
  .dose-past ul { list-style:none; margin:4px 0 0; padding:0; display:grid; gap:3px; color:var(--ink2); }
  .dose-fields { display:flex; gap:8px; }
  .dose-fields input[type=number] { width:84px; flex:1 1 60px; min-width:0; }
  .dose-fields select { flex:0 1 auto; min-width:0; max-width:55%; }
  .consent { display:flex; gap:10px; align-items:flex-start; font-size:12px; line-height:1.45; color:var(--ink2); margin:-4px 0 14px; cursor:pointer; }
  .consent input { margin-top:2px; width:16px; height:16px; flex-shrink:0; accent-color:var(--acc); }
  .consent.disabled { opacity:.5; cursor:default; }
  .own-manage { margin:-4px 0 12px -8px; }
  .own-note { margin:-4px 0 12px; }
  .own-list li { align-items:center; flex-wrap:wrap; }
  .own-list small { display:block; font-size:11px; }
  .own-list .rname { overflow-wrap:anywhere; }
  .own-acts { white-space:nowrap; }
  .modal .range-row { margin:0; }
  .r-wide { overflow-x:auto; }
  .r-wide th { overflow-wrap:anywhere; }
  .archived { margin-top:10px; padding-top:6px; border-top:1px dashed var(--line2); }
  .archived .ht-link { font-size:12px; }
  .autosave { font-size:12px; }
  .report-list li { cursor:pointer; }
  .report-list li:hover { background:var(--bg2); }
  /* --- the report: always light, paper-like, readable on screen and in print --- */
  .report { --r-ink:#161616; --r-mute:#6B6B6B; --r-line:#E4E4E4; background:#fff; color:var(--r-ink); border:1px solid var(--line); border-radius:14px; padding:28px 30px; max-width:820px; margin:0 auto; font-size:13px; line-height:1.5; }
  .r-head { display:flex; justify-content:space-between; gap:16px; align-items:flex-start; border-bottom:2px solid var(--r-ink); padding-bottom:12px; margin-bottom:14px; }
  .r-head h1 { margin:4px 0 2px; font-size:22px; }
  .r-head p { margin:0; color:var(--r-mute); }
  .r-brand { display:flex; align-items:center; gap:6px; font-size:11px; letter-spacing:.06em; text-transform:uppercase; color:var(--r-mute); }
  .r-brand img { height:16px; }
  .r-meta { text-align:right; font-size:12px; }
  .r-head p.r-dx { color:var(--r-ink); margin-top:4px; }
  .r-lifetime { margin:0; font-size:12px; }
  .r-section { margin:18px 0; break-inside:avoid; }
  .r-section h2 { font-size:14px; text-transform:uppercase; letter-spacing:.05em; margin:0 0 8px; padding-bottom:4px; border-bottom:1px solid var(--r-line); }
  .r-section h3 { font-size:13px; margin:12px 0 4px; }
  .r-summary { font-size:15px; margin:0 0 10px; }
  .r-tiles { display:grid; grid-template-columns:repeat(4, minmax(0,1fr)); gap:8px; }
  .r-tile { border:1px solid var(--r-line); border-radius:10px; padding:8px 10px; display:flex; flex-direction:column; }
  .r-tile-label { font-size:11px; color:var(--r-mute); }
  .r-tile-avg { font-size:22px; font-weight:600; font-variant-numeric:tabular-nums; }
  .r-tile-sub { font-size:11px; color:var(--r-mute); }
  .r-note { font-size:11px; color:var(--r-mute); margin:6px 0 0; }
  .r-muted { color:var(--r-mute); }
  .r-chart { height:220px; }
  .r-legend { display:flex; flex-wrap:wrap; gap:14px; font-size:11px; color:var(--r-mute); margin-top:4px; }
  .r-legend span { display:inline-flex; align-items:center; gap:5px; }
  .r-timeline { list-style:none; margin:0; padding:0; }
  .r-timeline li { display:flex; gap:12px; padding:3px 0; border-bottom:1px dotted var(--r-line); }
  .r-timeline li span { width:56px; flex-shrink:0; color:var(--r-mute); font-variant-numeric:tabular-nums; }
  .r-test, .r-finding { padding:6px 0; border-bottom:1px dotted var(--r-line); }
  .r-test p, .r-finding p { margin:2px 0 0; }
  .r-list { margin:0; }
  .r-table { width:100%; border-collapse:collapse; font-size:12px; }
  .r-table th { text-align:left; font-weight:600; color:var(--r-mute); border-bottom:1px solid var(--r-ink); padding:4px 6px 4px 0; }
  .r-table td { border-bottom:1px solid var(--r-line); padding:4px 6px 4px 0; vertical-align:top; }
  .r-table tr { break-inside:avoid; }
  .r-group td { font-weight:600; padding-top:8px; }
  .r-daily td:first-child { white-space:nowrap; }
  .r-wide .r-daily th { overflow-wrap:normal; }
  .r-daily td:last-child { min-width:90px; }
  .r-daily td:last-child { color:var(--r-mute); }
  .r-sub { display:block; font-size:11px; color:var(--r-mute); }
  .r-sub.r-avoid { color:var(--r-ink); }
  .r-pair { display:grid; grid-template-columns:repeat(auto-fit, minmax(250px, 1fr)); gap:4px 24px; margin:4px 0; }
  .r-ins th[scope=row] { font-weight:400; color:var(--r-ink); border-bottom:1px solid var(--r-line); }
  .r-ins thead td { border-bottom:1px solid var(--r-ink); vertical-align:bottom; font-weight:600; }
  .r-ins small { display:block; font-size:10px; font-weight:400; color:var(--r-mute); }
  .r-ins .quiet .ins-ch { color:var(--r-mute); }
  .r-ins .top th, .r-ins .top td { font-weight:600; }
  .r-ins td, .r-nut td { font-variant-numeric:tabular-nums; }
  .r-nut { margin-top:10px; }
  .r-foot { margin-top:20px; padding-top:8px; border-top:1px solid var(--r-line); font-size:11px; color:var(--r-mute); }
  @media (max-width:720px) {
    .report { padding:16px 14px; border-radius:10px; }
    .r-tiles { grid-template-columns:repeat(2, minmax(0,1fr)); }
    .r-head { flex-direction:column; }
    .r-meta { text-align:left; }
    .r-table { font-size:11px; }
  }
  /* hidden full-width copy of the report, drawn into the PDF */
  .pdf-stage { position:absolute; left:-10000px; top:0; width:760px; pointer-events:none; }
  .pdf-stage .report { border:0; border-radius:0; padding:0; max-width:none; }
  .pdf-stage .r-tiles { grid-template-columns:repeat(4, minmax(0,1fr)); }
  .pdf-stage .r-head { flex-direction:row; }
  .pdf-stage .r-meta { text-align:right; }
  .pdf-stage .r-table { font-size:12px; }
  .pdf-stage .r-wide { overflow:visible; }
  @media print {
    .pdf-stage { display:none !important; }
    .ht-top, .ht-status, .no-print, .toast { display:none !important; }
    .ht, .ht.dark { background:#fff !important; color:#000; min-height:0; }
    .ht-main { padding:0 !important; max-width:none !important; }
    .report { border:0; border-radius:0; padding:0; max-width:none; }
    .r-tiles { grid-template-columns:repeat(4, minmax(0,1fr)) !important; }
    .r-head { flex-direction:row !important; }
    .r-appendix { break-before:page; }
    @page { margin:14mm; }
  }
  .choice { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px; }
  .dose-fields select { width:auto; }

  /* --- feel: no tap highlight, no double-tap zoom delay --- */
  .ht { -webkit-tap-highlight-color:transparent; }
  .ht button, .ht select, .ht li, .ht a { touch-action:manipulation; }
  /* --- floating message: never takes space in the layout --- */
  .toast { position:fixed; left:50%; bottom:calc(18px + env(safe-area-inset-bottom)); transform:translate(-50%, 8px); background:var(--ink); color:var(--bg); font-size:13px; padding:8px 14px; border-radius:999px; box-shadow:0 6px 20px var(--shadow); opacity:0; pointer-events:none; transition:opacity .18s, transform .18s; z-index:60; max-width:calc(100% - 32px); text-align:center; }
  .toast.show { opacity:1; transform:translate(-50%, 0); }
  .toast:empty { display:none; }
  /* --- shared card header --- */
  .card-head { display:flex; align-items:center; gap:10px; }
  .card-head h3 { flex:1; margin-bottom:0; }
  .inline-add { background:var(--bg2); border-radius:10px; padding:10px 12px 2px; margin-top:10px; }
  /* --- drinks quick re-add --- */
  .chips { display:flex; flex-wrap:wrap; gap:6px; margin-top:10px; }
  .chip { font:inherit; font-size:12px; border:1px solid var(--line); background:var(--field); color:var(--ink2); border-radius:999px; padding:5px 10px; cursor:pointer; }
  .chip:hover { border-color:var(--acc); color:var(--acc); }
  /* --- routine --- */
  .rgroup + .rgroup { margin-top:6px; }
  .rgroup-head { font-size:11px; letter-spacing:.04em; text-transform:uppercase; color:var(--mute); margin:10px 0 0; }
  .rname { flex:1; min-width:0; }
  .time-chip { display:inline-block; margin-left:6px; font-size:11px; color:var(--mute); border:1px solid var(--line2); border-radius:6px; padding:0 5px; vertical-align:1px; }
  .dose-ctl .amt small { color:var(--mute); font-size:10px; margin-left:2px; }
  /* split-dose progress: one dot per portion, filled as they're taken */
  .dose-dots { display:inline-flex; gap:3px; margin-right:2px; }
  .dose-dots span { width:6px; height:6px; border-radius:50%; border:1px solid var(--ink2); }
  .dose-dots span.on { background:var(--ink); border-color:var(--ink); }
  /* Repeat: quiet chip in card headers, list opens beneath */
  .repeat-btn { display:inline-flex; align-items:center; gap:5px; color:var(--mute); }
  .repeat-menu { min-width:230px; max-height:320px; overflow:auto; }
  /* Detailed food tracking: the "Add food" window and its scanner */
  .ff { display:flex; flex-direction:column; gap:12px; }
  .ff .ht-field { margin-bottom:0; }
  .ff-main { width:100%; min-height:46px; justify-content:center; }
  .ff-search { display:flex; gap:8px; align-items:center; }
  .ff input, .ff textarea { width:100%; min-width:0; min-height:42px; padding:8px 12px; border:1px solid var(--line); border-radius:10px; background:var(--field); color:var(--ink); font:inherit; font-size:16px; box-sizing:border-box; }
  .ff-search .btn { flex-shrink:0; min-height:42px; }
  .ff-row { display:flex; align-items:center; justify-content:space-between; gap:12px; width:100%; min-height:48px; padding:8px 12px; border:1px solid var(--line); border-radius:12px; background:var(--card); color:var(--ink); font:inherit; font-size:14px; text-align:left; cursor:pointer; }
  .ff-row:hover { background:var(--acc-soft); }
  .ff-row span { min-width:0; overflow-wrap:anywhere; } .ff-row small { display:block; font-size:11.5px; color:var(--ink2); } .ff-row > small { flex-shrink:0; text-align:right; }
  .ff-label { font-size:12px; color:var(--ink2); margin-bottom:-6px; }
  .ff-type { align-self:flex-start; min-height:36px; } .ff-credit { margin:0; font-size:11px; }
  .ff-name { font-size:16px; font-weight:500; overflow-wrap:anywhere; }
  .ff-tight { margin:-4px 0 0; }
  .ff-rows { list-style:none; margin:0; padding:0; max-height:240px; overflow-y:auto; }
  .ff-rows li { display:flex; justify-content:space-between; gap:12px; font-size:13.5px; padding:6px 0; border-bottom:1px solid var(--line2); } .ff-rows li > span:first-child { min-width:0; overflow-wrap:anywhere; } .ff-rows li > span:last-child { flex-shrink:0; text-align:right; font-variant-numeric:tabular-nums; } .ff-rows li.in { padding-left:14px; color:var(--ink2); }
  .ff-dose { display:flex; align-items:center; justify-content:space-between; gap:12px; font-size:13.5px; } .ff-dose > span:first-child { min-width:0; } .ff-dose small { display:block; font-size:11.5px; color:var(--ink2); } .ff-dose .dose-ctl { flex-shrink:0; } .ff-dose .amt { min-width:76px; text-align:center; }
  .form-match { padding:10px 12px; margin:0 0 12px; border:1px solid var(--line); border-radius:12px; } .form-match > .hint { display:block; margin:0 0 6px; overflow-wrap:anywhere; }
  .ff-ways { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
  .ff-rows li small { color:var(--ink2); font-size:12px; }
  .ff-alert { padding:12px 14px; border-radius:12px; background:var(--bad-soft); color:var(--ink); font-size:13.5px; line-height:1.45; } .ff-alert > b { color:var(--bad); font-weight:600; }
  .ff-alert ul { list-style:none; margin:6px 0 0; padding:0; } .ff-alert li { display:flex; flex-wrap:wrap; gap:0 8px; padding:3px 0; } .ff-alert li b { font-weight:600; }
  .sens-words summary { font-size:12px; color:var(--mute); cursor:pointer; padding:3px 0; } .sens-words p { margin:2px 0 4px; }
  .own-list small.sens-hit { font-size:12px; color:var(--bad); margin-top:2px; }
  .nutri-top.quiet { min-height:44px; font-size:13px; color:var(--ink2); } .nutri-all.from li small { display:block; margin:0; } .nutri-all li b { text-align:right; } .nutri-all li b small { display:block; margin:1px 0 0; font-weight:400; text-align:right; } .nutri-all li b.none { font-weight:400; font-size:12px; color:var(--ink2); }
  .ff-amount, .ff-as { display:flex; align-items:center; justify-content:space-between; gap:10px; }
  .ff .seg button { min-height:34px; padding:4px 12px; } .ff .ff-grams { width:110px; text-align:right; } .ff-as input { flex:1; }
  .ff .dose-ctl button { min-width:38px; min-height:38px; }
  .ff-facts { display:grid; grid-template-columns:repeat(auto-fit, minmax(60px,1fr)); gap:6px; padding:10px 12px; border-radius:12px; background:var(--bg2); }
  .ff-facts small { display:block; font-size:11px; color:var(--ink2); } .ff-facts b { font-weight:600; font-variant-numeric:tabular-nums; }
  .ff-more summary { font-size:13px; cursor:pointer; color:var(--ink2); } .ff-more ul { list-style:none; margin:8px 0 0; padding:0; }
  .ff-more li { display:flex; justify-content:space-between; font-size:13px; padding:4px 0; border-bottom:1px solid var(--line2); }
  .ff-foot { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; } .ff-foot a { color:inherit; } .ff-foot .hint { margin:0; font-size:11px; }
  .ff-two { display:grid; grid-template-columns:2fr 1fr; gap:10px; } .ff-nums { display:grid; grid-template-columns:repeat(auto-fill, minmax(120px, 1fr)); gap:10px; }
  .ff-portion { display:block; font-size:11.5px; color:var(--ink2); }
  .ff-mode { display:block; width:100%; padding:14px; border:1px solid var(--line); border-radius:14px; background:var(--card); color:var(--ink); font:inherit; text-align:left; cursor:pointer; }
  .ff-mode b { font-weight:500; font-size:15px; } .ff-mode small { display:block; margin-top:3px; font-size:13px; color:var(--ink2); }
  .ff-mode.on { border-color:var(--ink); box-shadow:0 0 0 1px var(--ink), 0 0 12px var(--glow); }
  .ff-cals { display:flex; align-items:flex-start; gap:10px; padding:4px 2px; font-size:14px; cursor:pointer; } .ff .ff-cals input { width:20px; min-height:20px; height:20px; margin:0; flex-shrink:0; accent-color:var(--ink); } .ff-cals small { display:block; font-size:12px; color:var(--ink2); }
  /* the day's macros, attached to the bottom of the Food card */
  .nutri { margin:14px -18px -16px; border-top:1px solid var(--line); border-radius:0 0 13px 13px; background:var(--bg2); overflow:hidden; }
  .nutri-none { margin:0; padding:11px 18px; font-size:12.5px; }
  .nutri-top { display:flex; align-items:center; gap:10px; width:100%; min-height:54px; padding:9px 18px; border:0; background:none; color:var(--ink); font:inherit; text-align:left; cursor:pointer; }
  .nutri-top > span { flex:1; min-width:0; } .nutri-top small { display:block; font-size:11px; color:var(--ink2); } .nutri-top b { font-size:14px; font-weight:600; font-variant-numeric:tabular-nums; }
  .nutri-top svg { flex-shrink:0; color:var(--ink2); transition:transform .15s; } .nutri-top svg.up { transform:rotate(180deg); }
  .nutri-all { display:flex; flex-direction:column; gap:10px; padding:4px 18px 14px; } .nutri-all ul { list-style:none; margin:0; padding:0; } .nutri-all .ff-label { margin:4px 0 -6px; } .nutri-all .hint { margin:0; font-size:12px; } .nutri-all .ht-link { align-self:flex-start; min-height:36px; padding:0; }
  .nutri-all li { display:flex; align-items:baseline; justify-content:space-between; gap:12px; padding:6px 0; font-size:13.5px; border-bottom:1px solid var(--line2); } .nutri-all li small { margin-left:8px; font-size:11.5px; color:var(--ink2); } .nutri-all li b { font-weight:600; font-variant-numeric:tabular-nums; }
  .scan-view { position:relative; border-radius:16px; overflow:hidden; background:#000; aspect-ratio:4/3; } .scan-view video { width:100%; height:100%; object-fit:cover; display:block; }
  .scan-aim { position:absolute; inset:24% 8%; border:2px solid rgba(255,255,255,.9); border-radius:14px; box-shadow:0 0 0 999px rgba(0,0,0,.35); pointer-events:none; }
  .scan-tip { position:absolute; left:12px; right:12px; bottom:10px; text-align:center; color:#fff; font-size:13px; pointer-events:none; }
  .scan-tools { position:absolute; top:10px; right:10px; display:flex; gap:6px; } .scan-tools button { min-height:44px; min-width:44px; padding:0 12px; border-radius:12px; border:1px solid rgba(255,255,255,.35); background:rgba(0,0,0,.55); color:#fff; font:inherit; font-size:13px; cursor:pointer; }
  /* symptoms: link line under a ticked one, trigger chips */
  .check li.sym-why { padding:0 0 6px 34px; cursor:default; border:0; background:none; min-height:0; }
  .sym-link { font-size:12px; color:var(--mute); text-align:left; padding:0; display:block; }
  .sym-one .sym-link { margin-top:2px; }
  .chips { display:flex; flex-wrap:wrap; gap:6px; margin:4px 0 6px; }
  .chips button { border:1px solid var(--line); background:var(--card); color:var(--ink); font:inherit; font-size:13px; padding:6px 11px; border-radius:999px; cursor:pointer; }
  .chips button.on { background:var(--ink); color:var(--bg); border-color:var(--ink); box-shadow:0 0 10px var(--glow); }
  .check-line { display:flex; align-items:center; gap:8px; font-size:13px; color:var(--ink2); margin:0 0 10px; cursor:pointer; }
  /* bowel: Bristol chart as tappable rows */
  .bristol { display:grid; gap:6px; margin-bottom:10px; }
  .bristol button { display:flex; align-items:center; gap:12px; text-align:left; border:1px solid var(--line); background:var(--card); color:var(--ink); font:inherit; font-size:13px; padding:8px 12px; border-radius:10px; cursor:pointer; }
  .bristol button:hover { background:var(--acc-soft); }
  .bristol b { font-size:16px; width:18px; text-align:center; }
  .bristol small { display:block; font-size:11px; color:var(--mute); }
  .bristol em { margin-left:auto; flex-shrink:0; text-align:right; font-style:normal; font-size:12px; color:var(--ink2); }
  .bristol em.good { color:var(--ink); font-weight:600; }
  .bristol em small { font-weight:400; }
  .bowel-time input { max-width:150px; }
  .time-edit { width:auto; font-size:13px; padding:2px 6px; }
  .btn.on { background:var(--acc-soft); color:var(--acc-ink); }
  .repeat-search { position:sticky; top:-5px; z-index:1; display:block; width:100%; box-sizing:border-box; margin:-5px 0 4px; padding:9px 10px; border:0; border-bottom:1px solid var(--line2); border-radius:12px 12px 0 0; background:var(--card); color:var(--ink); font:inherit; font-size:16px; outline:none; }
  .repeat-menu button small { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  /* --- schedule fields --- */
  .daypick { display:flex; gap:4px; }
  .daypick button { flex:1 1 0; min-width:0; max-width:40px; }
  .daypick button { width:32px; height:34px; border:1px solid var(--line); background:var(--field); border-radius:8px; font:inherit; font-size:12px; color:var(--mute); cursor:pointer; padding:0; }
  .daypick button.on { background:var(--acc); border-color:var(--acc); color:var(--on-acc); }
  .time-fields { display:flex; gap:6px; flex-wrap:wrap; }
  .time-fields input { width:118px; }
  /* --- trends: range row, small multiples, insight groups --- */
  .range-row { display:flex; flex-wrap:wrap; gap:4px; margin:0 0 10px; }
  .range-row button { font:inherit; font-size:12px; border:1px solid var(--line); background:var(--card); color:var(--ink2); border-radius:999px; padding:5px 11px; cursor:pointer; }
  .range-row button.on { background:var(--acc); border-color:var(--acc); color:var(--on-acc); }
  /* --- Trends: one measure at a time, All, or small charts --- */
  .sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
  .tr-head { display:flex; align-items:flex-end; justify-content:space-between; gap:10px; margin:0 0 12px; }
  .tr-head h2 { font-size:20px; margin:0 0 2px; }
  .tr-head .hint { margin:0; }
  .tr-tools { display:flex; align-items:center; gap:6px; flex-shrink:0; }
  .tr-seg { display:flex; padding:3px; border-radius:999px; background:var(--card); border:1px solid var(--line); box-shadow:0 2px 8px var(--shadow); }
  .tr-seg button { width:36px; height:32px; border:0; border-radius:999px; background:transparent; color:var(--ink2); display:flex; align-items:center; justify-content:center; cursor:pointer; }
  .tr-seg button.on { background:var(--acc); color:var(--on-acc); box-shadow:0 2px 8px var(--glow); }
  .tr-range select { appearance:none; -webkit-appearance:none; height:38px; padding:0 30px 0 14px; border-radius:999px; border:1px solid var(--line); background:var(--card) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%238C8C8C' stroke-width='1.5' stroke-linecap='round'/%3E%3C/svg%3E") no-repeat right 12px center; color:var(--ink); font:inherit; font-size:13px; cursor:pointer; box-shadow:0 2px 8px var(--shadow); }
  .ht.dark .tr-range select { color-scheme:dark; }
  .mbar-wrap { position:relative; border-radius:16px; background:var(--card); border:1px solid var(--line); overflow:hidden; margin:0 0 12px; box-shadow:0 2px 10px var(--shadow); }
  .mbar { display:flex; gap:4px; padding:4px; overflow-x:auto; scrollbar-width:none; }
  .mbar::-webkit-scrollbar { display:none; }
  .mchip { flex:0 0 auto; min-width:66px; height:50px; padding:0 10px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:1px; border-radius:12px; border:1px solid transparent; background:transparent; color:var(--ink); cursor:pointer; font:inherit; }
  .mchip small { font-size:11px; opacity:.8; white-space:nowrap; }
  .mchip b { font-size:15px; font-weight:600; font-variant-numeric:tabular-nums; }
  .mchip:hover:not(.on) { background:var(--bg2); }
  .mchip.on { background:var(--acc); color:var(--on-acc); box-shadow:0 4px 14px var(--glow); }
  .mbar-arrow { position:absolute; top:0; bottom:0; width:44px; border:0; padding:0 6px; display:flex; align-items:center; cursor:pointer; color:var(--ink2); }
  .mbar-arrow.r { right:0; justify-content:flex-end; background:linear-gradient(to right, transparent, var(--card) 55%); }
  .mbar-arrow.l { left:0; justify-content:flex-start; background:linear-gradient(to left, transparent, var(--card) 55%); }
  .tr-card { border-radius:22px; padding:16px 14px 12px; background:var(--card); border:1px solid var(--line2); box-shadow:0 10px 30px var(--shadow); margin:0 0 12px; }
  .tr-card-head { display:flex; align-items:baseline; justify-content:space-between; gap:8px; flex-wrap:wrap; margin:0 2px 8px; }
  .tr-name { font-size:15px; font-weight:500; }
  .tr-delta { font-size:12px; font-variant-numeric:tabular-nums; }
  .tr-delta.good { color:var(--good); }
  .tr-delta.bad { color:var(--bad); }
  .tr-stats { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:8px; border-top:1px solid var(--line2); padding:12px 2px 0; margin-top:6px; }
  .tr-stats small { display:block; font-size:11px; color:var(--ink2); }
  .tr-stats b { font-size:18px; font-weight:600; font-variant-numeric:tabular-nums; }
  .tr-foot { margin:8px 2px 0; font-size:11.5px; }
  .tr-legend { display:grid; grid-template-columns:repeat(auto-fill, minmax(150px, 1fr)); gap:6px; margin-top:10px; }
  .tr-legend button { display:flex; align-items:center; gap:8px; min-height:40px; padding:0 10px; border-radius:12px; font:inherit; font-size:12px; cursor:pointer; background:var(--card); border:1px solid var(--line); color:var(--ink); text-align:left; }
  .tr-legend button.off { background:transparent; border-style:dashed; color:var(--mute); }
  .tr-legend .sw { width:14px; border-radius:2px; flex-shrink:0; }
  .tr-legend .nm { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .tr-legend b { font-weight:600; font-variant-numeric:tabular-nums; }
  .tr-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(165px, 1fr)); gap:10px; margin:0 0 12px; }
  .tr-mini { display:flex; flex-direction:column; align-items:stretch; gap:6px; padding:14px 12px 10px; border-radius:18px; background:var(--card); border:1px solid var(--line2); box-shadow:0 6px 18px var(--shadow); text-align:left; color:var(--ink); font:inherit; cursor:pointer; }
  .tr-mini:hover { box-shadow:0 6px 18px var(--shadow), 0 0 10px var(--glow); }
  .tr-mini-name { font-size:12px; color:var(--ink2); }
  .tr-mini-num { display:flex; align-items:baseline; gap:6px; }
  .tr-mini-num b { font-size:24px; font-weight:600; letter-spacing:-.02em; font-variant-numeric:tabular-nums; }
  .tr-mini-dir { font-size:10.5px; color:var(--ink2); }
  .tr-changes { display:flex; flex-direction:column; gap:8px; padding:14px; border-radius:18px; background:var(--card); border:1px solid var(--line2); box-shadow:0 6px 18px var(--shadow); margin:0 0 8px; }
  .tr-changes-title { font-size:13px; font-weight:500; }
  .tr-change { display:flex; align-items:center; gap:10px; font-size:13px; }
  .tr-change-date { width:62px; flex-shrink:0; color:var(--ink2); font-size:12px; }
  .tr-change-text { flex:1; min-width:0; }
  .tr-change .pill { margin-left:auto; flex-shrink:0; }
  .tr-flare { display:inline-block; width:8px; height:8px; border-radius:50%; background:var(--bad); margin-right:6px; vertical-align:1px; }
  .range-custom { display:flex; gap:10px; flex-wrap:wrap; margin:0 0 10px; font-size:12px; color:var(--ink2); }
  .range-custom label { display:flex; align-items:center; gap:6px; }
  .range-custom input { font:inherit; font-size:13px; color:var(--ink); padding:6px 8px; border:1px solid var(--line); border-radius:8px; background:var(--field); }
  .ht.dark .range-custom input { color-scheme:dark; }
  .trends-card { padding-bottom:10px; }
  /* Measure pills: legend + toggle + snapshot. On = filled solid with a
     check; off = faded outline, no check. */
  .tiles { display:grid; grid-template-columns:repeat(4, minmax(0,196px)); justify-content:center; gap:6px; margin:8px 0 10px; }
  .tile { font:inherit; font-size:11px; display:flex; align-items:center; justify-content:center; gap:5px; height:24px; padding:0 8px; border-radius:999px; cursor:pointer; white-space:nowrap; min-width:0; overflow:hidden;
    border:1px solid var(--acc); background:var(--acc); color:var(--on-acc); transition:background .12s, color .12s, border-color .12s, opacity .12s; }
  .tile:hover { box-shadow:0 0 8px var(--glow); }
  .tile.off { background:transparent; border-color:var(--line); color:var(--mute); }
  .tile.off:hover { border-color:var(--ink2); color:var(--ink2); box-shadow:none; }
  .tile-check { width:9px; font-size:10px; text-align:center; flex-shrink:0; }
  .tile svg { flex-shrink:0; display:block; }
  .tile-avg { font-weight:600; font-variant-numeric:tabular-nums; }
  .tile-delta { font-size:10px; opacity:.85; font-variant-numeric:tabular-nums; }
  .tile.off .tile-avg, .tile.off .tile-delta { opacity:.7; }
  /* better / worse arrow: the app's existing good / bad colours, picked to
     read on the pill (filled pills are dark in light mode, light in dark). */
  .tile { --pill-good:#9BD3A6; --pill-bad:#F0A193; }
  .tile.off, .ht.dark .tile.off { --pill-good:var(--good); --pill-bad:var(--bad); }
  .ht.dark .tile:not(.off) { --pill-good:#2F6B3C; --pill-bad:#9A3B2E; }
  .tile-delta.good { color:var(--pill-good); opacity:1; }
  .tile-delta.bad { color:var(--pill-bad); opacity:1; }
  .lbl-short { display:none; }
  .view-row { display:flex; align-items:flex-start; gap:10px; margin:0; }
  .view-row .hint { flex:1; margin:0; }
  .seg { display:inline-flex; border:1px solid var(--line); border-radius:9px; padding:2px; background:var(--bg2); flex-shrink:0; }
  .seg button { font:inherit; font-size:12px; border:0; background:none; color:var(--ink2); padding:4px 9px; border-radius:7px; cursor:pointer; }
  .seg button.on { background:var(--card); color:var(--ink); box-shadow:0 1px 2px var(--shadow); }
  .spark + .spark { border-top:1px solid var(--line2); margin-top:4px; padding-top:8px; }
  .spark-head { display:flex; align-items:baseline; gap:10px; flex-wrap:wrap; }
  .spark-label { font-size:13px; font-weight:500; }
  .spark-avg { font-size:17px; font-variant-numeric:tabular-nums; }
  .spark-avg small { font-size:11px; color:var(--mute); margin-left:2px; }
  .spark-delta { font-size:12px; color:var(--ink2); margin-left:auto; font-variant-numeric:tabular-nums; }
  .ins-head { display:flex; align-items:baseline; gap:10px; flex-wrap:wrap; margin:20px 0 8px; }
  .ins-head h3 { margin:0; font-size:17px; }
  .ins-group { border:1px solid var(--line); border-radius:14px; background:var(--card); margin-bottom:10px; }
  .ins-group > summary { list-style:none; cursor:pointer; display:flex; align-items:center; gap:10px; padding:12px 16px; font-size:14px; }
  .ins-group > summary::-webkit-details-marker { display:none; }
  .ins-group > summary::after { content:""; margin-left:auto; width:7px; height:7px; border-right:1.5px solid var(--mute); border-bottom:1.5px solid var(--mute); transform:rotate(45deg); transition:transform .15s; }
  .ins-group[open] > summary::after { transform:rotate(-135deg); }
  .ins-title { font-weight:500; }
  .ins-count { font-size:11px; color:var(--mute); border:1px solid var(--line); border-radius:999px; padding:1px 7px; }
  .ins-hint { margin:-4px 16px 4px; }
  .ins-group .insights { margin:8px 12px 12px; }
  /* --- trends series toggles --- */
  .series { display:flex; flex-wrap:wrap; gap:6px; margin:0 0 8px; }
  .series button { font:inherit; font-size:12px; border:1px solid var(--line); background:var(--card); color:var(--mute); border-radius:999px; padding:4px 10px; cursor:pointer; display:inline-flex; align-items:center; gap:6px; }
  .series button.on { color:var(--ink); border-color:var(--ink2); }
  .series svg { display:block; }
  @media (max-width:720px) {
    .tr-vs { display:none; }
    .tr-head h2 { font-size:18px; }
    .tile-word { display:none; }
    .lbl-full { display:none; }
    .lbl-short { display:inline; }
    .view-row { flex-direction:column; }
    .tiles { grid-template-columns:repeat(2, minmax(0,1fr)); }
    .daypick button { width:36px; height:36px; }
    .ht-top { padding:calc(14px + env(safe-area-inset-top)) 14px 0; }
    .ht-main { padding:12px 14px calc(50px + env(safe-area-inset-bottom)); }
    .ht-day { grid-template-columns:1fr; }
    .week { grid-template-columns:repeat(2,1fr); }
    .cell { min-height:110px; }
    .mcell { min-height:56px; padding:5px; }
    .mcell .e { font-size:14px; }
    .mcell .m { display:none; }
    .ht-tabs { width:100%; }
    .ht-tabs button { flex:1; padding:7px 4px; }
    .ht-tabs .full { display:none; }
    .ht-tabs .short { display:inline; }
    .ht-nav { flex-wrap:wrap; }
    .ht-top { gap:8px 10px; }
    .ht-brand { order:1; gap:6px; }
    .ht-brand .brand { font-size:15px; color:var(--ink); text-transform:none; letter-spacing:-.01em; font-weight:500; }
    .ht-brand h1 { font-size:12px; color:var(--mute); font-weight:400; }
    .ht-actions { order:2; margin-left:auto; gap:4px; }
    .ht-tabs { order:3; }
    .ht-spacer, .desk-only { display:none; }
    .mob-only { display:inline-flex; }
    .menu-text { display:none; }
    .ht-actions .ht-link.with-icon { border:1px solid var(--line); background:var(--card); width:32px; height:32px; padding:0; justify-content:center; }
    .csv-grid { grid-template-columns:1fr; }
    .modal { padding:18px 16px; }
    .ht-nav h2 { font-size:16px; }
    .ht-tools { width:auto; margin-left:auto; }
    .ht-tools .btn.xs { width:32px; height:30px; padding:0; justify-content:center; }
    .ht-tools .btn.xs .lbl { display:none; }
  }
`;
