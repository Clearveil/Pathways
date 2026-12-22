import { useEffect, useRef, useState } from "react";
import { loadReader, readFrame } from "../lib/barcode.js";

// The camera, and a barcode read out of it. The picture is read on the
// phone and never sent anywhere. onCode gets a checked barcode number, once.
// onSticker gets the code of an Amazon warehouse sticker, which can't be
// looked up; it keeps looking for the store barcode meanwhile.
function cameraProblem(e) {
  if (!navigator.mediaDevices?.getUserMedia) return "This browser can't use the camera here. Open the link in Safari.";
  if (e?.name === "NotAllowedError") return "The camera is blocked. In Safari, tap the button at the left of the address bar, then Website Settings, and set Camera to Allow.";
  if (e?.name === "NotFoundError") return "No camera was found on this device.";
  if (e?.name === "NotReadableError") return "Another app is using the camera. Close it and try again.";
  return `The camera didn't start: ${e?.message || "unknown reason"}`;
}

export default function Scanner({ onCode, onSticker }) {
  const video = useRef(null), stream = useRef(null), track = useRef(null);
  const [err, setErr] = useState(""), [caps, setCaps] = useState({}), [torch, setTorch] = useState(false), [zoom, setZoom] = useState(1), [slow, setSlow] = useState(false), [sticker, setSticker] = useState(false);
  const cb = useRef({}); cb.current = { onCode, onSticker };
  useEffect(() => {
    let live = true, timer = null, begun = 0, frames = 0, seen = "", seenAt = 0;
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
        let code = "";
        try { const r = await readFrame(ctx.getImageData(0, 0, canvas.width, canvas.height)); code = r.code; if (r.sticker && live) { setSticker(true); cb.current.onSticker?.(r.sticker); } }
        catch (e) { if (live) { setErr("The barcode reader didn't load. Check your connection and start again."); stop(); } return; }
        if (!live) return;
        frames += 1;
        const t = performance.now();
        // Believed once two looks close together agree.
        if (code && code === seen && t - seenAt < 1500) { live = false; stop(); navigator.vibrate?.(40); return cb.current.onCode(code); }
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
        begun = performance.now(); look();
      } catch (e) { stop(); if (live) setErr(e?.name || !navigator.mediaDevices ? cameraProblem(e) : "The barcode reader didn't load. Check your connection and start again."); }
    };
    // iPhones freeze the camera while the app is in the background.
    const onVis = () => { if (!live) return; if (document.visibilityState === "hidden") stop(); else if (!stream.current) { setTorch(false); setZoom(1); start(); } };
    document.addEventListener("visibilitychange", onVis);
    start();
    return () => { live = false; stop(); document.removeEventListener("visibilitychange", onVis); };
  }, []);
  const set = (patch, then) => track.current?.applyConstraints({ advanced: [patch] }).then(then).catch(() => {});
  if (err) return <p className="warn" role="alert">{err}</p>;
  return (
    <div className="scan-view">
      <video ref={video} playsInline muted autoPlay />
      <div className="scan-aim" />
      <div className="scan-tools">
        {caps.zoom && <button type="button" onClick={() => { const z = zoom === 1 ? 2 : 1; set({ zoom: z }, () => setZoom(z)); }} aria-label="Zoom">{zoom}×</button>}
        {caps.torch && <button type="button" onClick={() => set({ torch: !torch }, () => setTorch(!torch))} aria-pressed={torch}>Light</button>}
      </div>
      <div className="scan-tip">{sticker ? "That's Amazon's own sticker. Look for the store barcode, maybe under it" : slow ? "Try holding it a little further away, or more light" : "Fit the barcode in the box"}</div>
    </div>
  );
}
