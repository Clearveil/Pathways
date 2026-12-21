import { useState } from "react";
import Modal from "./Modal.jsx";

const MAX = 20, MAX_LEN = 80;

// Diagnoses a person chooses to note. Kept on their profile only: never
// shared or compared with anyone. Each report asks whether to include them.
export default function Diagnoses({ current, onSave, onClose }) {
  const [list, setList] = useState(current || []);
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const add = (e) => {
    e?.preventDefault();
    const n = v.trim().slice(0, MAX_LEN).trim();
    if (!n) return;
    if (list.some((x) => x.toLowerCase() === n.toLowerCase())) return setErr("That's already on the list.");
    if (list.length >= MAX) return setErr(`Up to ${MAX}.`);
    setList([...list, n]); setV(""); setErr("");
  };
  const save = async () => {
    // Something typed but not added yet counts too.
    const n = v.trim().slice(0, MAX_LEN).trim();
    const next = n && !list.some((x) => x.toLowerCase() === n.toLowerCase()) && list.length < MAX ? [...list, n] : list;
    setBusy(true);
    try { await onSave(next); } catch (e) { setErr(e.message || "Couldn't save."); setBusy(false); }
  };
  return (
    <Modal title="Your diagnoses" onClose={onClose}>
      <p className="hint" style={{ marginTop: 0 }}>Optional. For your own record, and to show at the top of reports you make for a doctor. You choose for each report whether to include them. They're never shared or compared with anyone.</p>
      {list.length > 0 && <ul className="list">
        {list.map((d) => <li key={d}><span style={{ flex: 1 }}>{d}</span><button type="button" className="ht-link" style={{ padding: "0 4px", fontSize: 13, lineHeight: 1 }} onClick={() => setList(list.filter((x) => x !== d))} aria-label={`Remove ${d}`} title="Remove">×</button></li>)}
      </ul>}
      <form className="ht-row" style={{ marginTop: 10 }} onSubmit={add}>
        <label className="ht-field" style={{ flex: 1 }}>Add a diagnosis
          <input value={v} maxLength={MAX_LEN} onChange={(e) => { setV(e.target.value); setErr(""); }} placeholder="Hashimoto's, POTS, IBS…" autoFocus />
        </label>
        <button type="submit" className="btn ghost sm" disabled={!v.trim()} style={{ alignSelf: "flex-end", marginBottom: 12 }}>Add</button>
      </form>
      {err && <p className="warn">{err}</p>}
      <div className="day-actions">
        <button className="btn" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        <button className="ht-link" onClick={onClose}>Cancel</button>
      </div>
    </Modal>
  );
}
