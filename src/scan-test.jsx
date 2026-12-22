// A throwaway page to answer one question on a real phone: is scanning good
// enough to build on? It saves nothing and never touches the account or the
// database. Remove it (with scan-test.html) once that's settled.
import React, { useEffect, useRef, useState } from "react";
import ReactDOM from "react-dom/client";
import { loadReader, readFrame } from "./lib/barcode.js";
import { cleanCode, lookup } from "./lib/products.js";

const css = `
  :root { --bg:#fff; --card:#fff; --bg2:#F6F6F6; --ink:#161616; --ink2:#5A5A5A; --line:#E4E4E4; --acc:#1C1C1C; --on:#fff; --good:#2F6B3C; --bad:#9A3B2E; --shadow:rgba(0,0,0,.06); color-scheme:light; }
  @media (prefers-color-scheme:dark) { :root { --bg:#141414; --card:#1E1E1E; --bg2:#1C1C1C; --ink:#ECECEC; --ink2:#B4B4B4; --line:#2E2E2E; --acc:#E4E4E4; --on:#111; --good:#8FCB9B; --bad:#E08A7C; --shadow:rgba(0,0,0,.4); color-scheme:dark; } }
  * { box-sizing:border-box; } body { margin:0; background:var(--bg); color:var(--ink); font:15px/1.45 -apple-system,"Segoe UI",system-ui,sans-serif; }
  main { max-width:480px; margin:0 auto; padding:20px 16px calc(32px + env(safe-area-inset-bottom)); display:flex; flex-direction:column; gap:14px; }
  h1 { font-size:20px; font-weight:500; margin:0; } h2 { font-size:16px; font-weight:500; margin:0; } p { margin:0; } .sub { color:var(--ink2); font-size:13px; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:18px; padding:14px; box-shadow:0 6px 18px var(--shadow); display:flex; flex-direction:column; gap:8px; }
  button { font:inherit; min-height:44px; padding:0 16px; border-radius:12px; border:1px solid var(--line); background:var(--card); color:var(--ink); cursor:pointer; }
  button.main { background:var(--acc); color:var(--on); border-color:var(--acc); } button.on { outline:2px solid var(--ink); outline-offset:1px; }
  input { font:inherit; font-size:16px; min-height:44px; padding:0 12px; border-radius:12px; border:1px solid var(--line); background:var(--bg2); color:var(--ink); flex:1; min-width:0; }
  .row { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
  .view { position:relative; border-radius:18px; overflow:hidden; background:#000; aspect-ratio:4/3; } .view video { width:100%; height:100%; object-fit:cover; display:block; }
  .aim { position:absolute; inset:24% 8%; border:2px solid rgba(255,255,255,.9); border-radius:14px; box-shadow:0 0 0 999px rgba(0,0,0,.35); pointer-events:none; }
  .tip { position:absolute; left:12px; right:12px; bottom:10px; text-align:center; color:#fff; font-size:13px; pointer-events:none; }
  .tools { position:absolute; top:10px; right:10px; display:flex; gap:6px; } .tools button { min-height:44px; min-width:44px; padding:0 12px; background:rgba(0,0,0,.55); color:#fff; border-color:rgba(255,255,255,.35); font-size:13px; }
  .facts { display:grid; grid-template-columns:repeat(4,1fr); gap:6px; } .facts small { display:block; font-size:11px; color:var(--ink2); } .facts b { font-weight:600; }
  .bad { color:var(--bad); } .good { color:var(--good); } ul { margin:0; padding:0; list-style:none; } li { padding:8px 0; border-top:1px solid var(--line); font-size:13px; } a { color:inherit; }
`;
// USDA's shared public demo key: fine for a test, far too limited for the app.
const USDA_KEY = "DEMO_KEY";
const secs = (ms) => (ms / 1000).toFixed(1) + "s";
const middle = (v) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };

function cameraProblem(e) {
  if (!navigator.mediaDevices?.getUserMedia) return "This browser can't use the camera here. Open the link in Safari.";
  if (e?.name === "NotAllowedError") return "The camera is blocked. In Safari, tap the button at the left of the address bar, then Website Settings, and set Camera to Allow.";
  if (e?.name === "NotFoundError") return "No camera was found on this device.";
  if (e?.name === "NotReadableError") return "Another app is using the camera. Close it and try again.";
  return `The camera didn't start: ${e?.message || "unknown reason"}`;
}

function Scanner({ onCode, onReady }) {
  const video = useRef(null), stream = useRef(null), track = useRef(null);
  const [err, setErr] = useState(""), [caps, setCaps] = useState({}), [torch, setTorch] = useState(false), [zoom, setZoom] = useState(1), [slow, setSlow] = useState(false), [sticker, setSticker] = useState(false);
  useEffect(() => {
    let live = true, timer = null, begun = 0, frames = 0, spent = 0, seen = "", seenAt = 0;
    const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { willReadFrequently: true });
    const stop = () => { clearTimeout(timer); stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
    const look = async () => {
      const v = video.current;
      if (!live || !v || !stream.current) return;
      if (v.videoWidth && v.readyState >= 2) {
        // The part of the picture on screen, then the box in the middle.
        // Half the looks are straight at the box. The rest take turns: all of
        // the picture (a code outside the box), and the box turned each way
        // (a product held at an angle).
        const box = v.clientWidth / v.clientHeight, W = v.videoWidth, H = v.videoHeight;
        const way = ["box", "right", "box", "wide", "box", "left"][frames % 6], wide = way === "wide";
        const w = Math.min(W, H * box), h = Math.min(H, W / box);
        const cw = wide ? w : w * 0.88, ch = wide ? h : h * 0.56, scale = Math.min(1, 1280 / cw);
        canvas.width = Math.round(cw * scale); canvas.height = Math.round(ch * scale);
        ctx.setTransform(1, 0, 0, 1, canvas.width / 2, canvas.height / 2);
        if (way === "right" || way === "left") ctx.rotate(((way === "right" ? 28 : -28) * Math.PI) / 180);
        ctx.scale(scale, scale); ctx.drawImage(v, -W / 2, -H / 2);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        const t = performance.now();
        let code = "";
        try { const r = await readFrame(ctx.getImageData(0, 0, canvas.width, canvas.height)); code = r.code; if (r.sticker && live) setSticker(true); }
        catch (e) { if (live) { setErr("The barcode reader didn't load. Check your connection and start again."); stop(); } return; }
        if (!live) return;
        frames += 1; spent += performance.now() - t;
        // Believed once two looks close together agree.
        if (code && code === seen && t - seenAt < 1500) { live = false; stop(); navigator.vibrate?.(40); return onCode(code, { took: performance.now() - begun, frames, perLook: Math.round(spent / frames), size: `${W}x${H}` }); }
        if (code) { seen = code; seenAt = t; }
        if (performance.now() - begun > 8000) setSlow(true);
      }
      timer = setTimeout(look, 40);
    };
    const start = async () => {
      try {
        loadReader().catch(() => {});
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (!live) return s.getTracks().forEach((t) => t.stop());
        stream.current = s; const tr = (track.current = s.getVideoTracks()[0]);
        const c = tr.getCapabilities?.() || {};
        setCaps({ torch: !!c.torch, zoom: c.zoom?.max >= 2 ? c.zoom : null });
        if (c.focusMode?.includes?.("continuous")) tr.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
        video.current.srcObject = s; await video.current.play();
        await loadReader();
        if (!live) return;
        begun = performance.now(); onReady({ camera: tr.label || "camera" }); look();
      } catch (e) { stop(); if (live) setErr(e?.name || !navigator.mediaDevices ? cameraProblem(e) : "The barcode reader didn't load. Check your connection and start again."); }
    };
    // iPhones freeze the camera while the app is in the background.
    const onVis = () => { if (!live) return; if (document.visibilityState === "hidden") stop(); else if (!stream.current) { setTorch(false); setZoom(1); start(); } };
    document.addEventListener("visibilitychange", onVis);
    start();
    return () => { live = false; stop(); document.removeEventListener("visibilitychange", onVis); };
  }, []);
  const set = (patch, then) => track.current?.applyConstraints({ advanced: [patch] }).then(then).catch(() => {});
  if (err) return <div className="card"><p className="bad" role="alert">{err}</p></div>;
  return (
    <div className="view">
      <video ref={video} playsInline muted autoPlay />
      <div className="aim" />
      <div className="tools">
        {caps.zoom && <button type="button" onClick={() => { const z = zoom === 1 ? 2 : 1; set({ zoom: z }, () => setZoom(z)); }} aria-label="Zoom">{zoom}×</button>}
        {caps.torch && <button type="button" onClick={() => set({ torch: !torch }, () => setTorch(!torch))} aria-pressed={torch}>Light</button>}
      </div>
      <div className="tip">{sticker ? "That's Amazon's own sticker. Look for the store barcode, maybe under it" : slow ? "Try holding it a little further away, or more light" : "Fit the barcode in the box"}</div>
    </div>
  );
}

function Result({ r }) {
  const p = r.found?.product;
  if (!r.found) return <div className="card"><h2>{r.code}</h2><p className="sub">Looking it up…</p></div>;
  const n = p?.nutrients || {}, show = (v, u = "") => (v == null ? "—" : `${Math.round(v * 10) / 10}${u}`);
  const failed = r.found.sources.filter((s) => s.answer === "failed");
  return (
    <div className="card">
      {p ? <>
        <h2>{p.name || "No name listed"}</h2>
        <p className="sub">{[p.brand, p.serving && `serving: ${p.serving}`].filter(Boolean).join(" · ")}</p>
        {p.kind === "food" && <><div className="facts"><span><small>Calories</small><b>{show(n.calories)}</b></span><span><small>Protein</small><b>{show(n.protein, "g")}</b></span><span><small>Carbs</small><b>{show(n.carbs, "g")}</b></span><span><small>Fat</small><b>{show(n.fat, "g")}</b></span></div><p className="sub">Per {p.per}. A dash means it isn't listed.</p></>}
        {p.contents.length > 0 && <p>{p.contents.slice(0, 8).map((i) => `${i.name}${i.amount != null ? ` ${i.amount} ${i.unit}` : ""}`).join(", ")}{p.contents.length > 8 ? ` and ${p.contents.length - 8} more` : ""}</p>}
        {p.ingredients && <p className="sub">{p.kind === "supplement" ? "Other ingredients" : "Ingredients"}: {p.ingredients.length > 220 ? p.ingredients.slice(0, 220) + "…" : p.ingredients}</p>}
        <p className="sub">From <a href={p.link} target="_blank" rel="noreferrer">{p.source === "Open Food Facts" ? "© Open Food Facts contributors" : p.source}</a></p>
      </> : <><h2>{r.found.checked ? "Not in any of the databases" : "Couldn't check everywhere"}</h2><p className="sub">{r.code}</p></>}
      {failed.length > 0 && <p className="sub">Didn't answer: {failed.map((s) => `${s.name} (${s.why})`).join(", ")}</p>}
      <p className="sub">{r.took != null ? `Read in ${secs(r.took)}, found in ${secs(r.lookupMs)}` : `Found in ${secs(r.lookupMs)}`}</p>
    </div>
  );
}

function App() {
  const [on, setOn] = useState(false), [log, setLog] = useState([]), [typed, setTyped] = useState(""), [note, setNote] = useState(""), [camera, setCamera] = useState("");
  const add = async (code, extra = {}) => {
    const id = Date.now() + Math.random(), t = performance.now();
    setOn(false); setNote(""); setLog((l) => [{ id, code, ...extra }, ...l]);
    const found = await lookup(code, { usdaKey: USDA_KEY });
    setLog((l) => l.map((x) => (x.id === id ? { ...x, found, lookupMs: performance.now() - t } : x)));
  };
  const mark = (id, right) => setLog((l) => l.map((x) => (x.id === id ? { ...x, right } : x)));
  const scans = log.filter((x) => x.took != null), last = log[0];
  const text = () => [`Scanner test: ${scans.length} scanned, middle time ${scans.length ? secs(middle(scans.map((x) => x.took))) : "-"}, slowest ${scans.length ? secs(Math.max(...scans.map((x) => x.took))) : "-"}`,
    `${camera || "no camera"} | ${window.navigator.standalone ? "home screen" : "browser"} | ${navigator.userAgent}`,
    ...log.map((x) => `${x.code} | ${x.took != null ? `${secs(x.took)}, ${x.frames} looks at ${x.perLook}ms, ${x.size}` : "typed"} | ${x.found ? (x.found.product ? `${x.found.product.brand} ${x.found.product.name} (${x.found.product.source})` : x.found.checked ? "not found" : "couldn't check") : "…"} | ${x.right == null ? "not marked" : x.right ? "right" : "WRONG"}`)].join("\n");
  const copy = async () => { try { await navigator.clipboard.writeText(text()); setNote("Copied. Paste it to Claude."); } catch (e) { setNote("Couldn't copy. A screenshot works too."); } };
  return (
    <main>
      <style>{css}</style>
      <div><h1>Scanner test</h1><p className="sub">Saves nothing and isn't connected to your log. The camera picture stays on your phone; only the barcode number is looked up.</p></div>
      {on ? <><Scanner onReady={({ camera: c }) => setCamera(c)} onCode={add} /><button type="button" onClick={() => setOn(false)}>Stop</button></>
        : <button type="button" className="main" onClick={() => setOn(true)}>{log.length ? "Scan the next one" : "Start the camera"}</button>}
      {!on && last && <Result r={last} />}
      {!on && last?.found?.product && <div className="row"><span className="sub">Right product?</span><button type="button" className={last.right === true ? "on" : ""} aria-pressed={last.right === true} onClick={() => mark(last.id, true)}>Yes</button><button type="button" className={last.right === false ? "on" : ""} aria-pressed={last.right === false} onClick={() => mark(last.id, false)}>No</button></div>}
      <form className="row" onSubmit={(e) => { e.preventDefault(); const c = cleanCode(typed); if (!c) return setNote("That isn't a complete barcode number. Check the digits under the bars."); setTyped(""); add(c); }}>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} inputMode="numeric" placeholder="Or type the number" aria-label="Barcode number" /><button type="submit" disabled={!typed.trim()}>Look up</button>
      </form>
      {note && <p className="sub" role="status">{note}</p>}
      {log.length > 0 && <div className="card">
        <div className="row" style={{ justifyContent: "space-between" }}><h2>So far</h2><button type="button" onClick={copy}>Copy results</button></div>
        <p className="sub">{scans.length ? `${scans.length} scanned. Usually ${secs(middle(scans.map((x) => x.took)))}, slowest ${secs(Math.max(...scans.map((x) => x.took)))}.` : "Nothing scanned yet."} Found {log.filter((x) => x.found?.product).length} of {log.length}.</p>
        <ul>{log.map((x) => <li key={x.id}>{x.found?.product ? `${x.found.product.brand} ${x.found.product.name}` : x.found ? "Not found" : "Looking…"} <span className="sub">· {x.code}{x.took != null ? ` · ${secs(x.took)}` : ""}</span>{x.right === true && <span className="good"> ✓</span>}{x.right === false && <span className="bad"> wrong</span>}</li>)}</ul>
      </div>}
    </main>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
