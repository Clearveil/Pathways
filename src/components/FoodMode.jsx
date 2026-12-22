import { useState } from "react";
import Modal from "./Modal.jsx";

const MODES = [
  { key: "simple", name: "Simple", text: "Type what you ate and you're done. Quick and calm." },
  { key: "detailed", name: "Detailed", text: "Also scan barcodes, look foods up, and keep their nutrition and ingredients." },
];

// How to track food. Switching only changes what's shown: anything logged in
// Detailed is still there on coming back.
export default function FoodMode({ current, onSave, onClose }) {
  const [busy, setBusy] = useState(""), [err, setErr] = useState("");
  const pick = async (key) => {
    if (key === current) return onClose();
    setBusy(key); setErr("");
    try { await onSave(key); } catch (e) { setErr(/fetch|network|load failed|not signed in/i.test(e.message || "") ? "This needs a connection. Try again when you're back online." : e.message || "Couldn't save that."); setBusy(""); }
  };
  return (
    <Modal title="Food tracking" onClose={onClose}>
      <div className="ff" role="radiogroup" aria-label="Food tracking">
        {MODES.map((m) => <button key={m.key} type="button" role="radio" aria-checked={current === m.key} className={"ff-mode" + (current === m.key ? " on" : "")} disabled={!!busy} onClick={() => pick(m.key)}><b>{m.name}{busy === m.key ? "…" : ""}</b><small>{m.text}</small></button>)}
        <p className="hint ff-tight">Switch any time. Nothing you've logged is lost either way.</p>
        {err && <p className="warn">{err}</p>}
      </div>
    </Modal>
  );
}
