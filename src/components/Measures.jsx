import { useState } from "react";
import { uid, now } from "../lib/utils.js";
import { MAX_MEASURES, MAX_NAME, nameProblem } from "../lib/measures.js";
import Modal from "./Modal.jsx";

// "Things you track": add, rename, remove and bring back your own ratings.
// Removing one only hides it. Every rating already given stays saved.
export default function Measures({ data, save, onClose }) {
  const blank = { id: "", name: "", higherBetter: false };
  const [form, setForm] = useState(null);       // null | { id, name, higherBetter }
  const [err, setErr] = useState("");
  const [confirm, setConfirm] = useState("");   // id waiting for "yes, remove"
  const all = data.measures || [];
  const used = all.filter((m) => !m.archivedAt), removed = all.filter((m) => m.archivedAt);
  const full = used.length >= MAX_MEASURES;
  const days = (id) => data.entries.filter((e) => e.custom?.[id] != null).length;
  const put = (id, patch) => save({ ...data, measures: all.map((m) => m.id === id ? { ...m, ...patch, updatedAt: now() } : m) });
  const open = (m) => { setErr(""); setConfirm(""); setForm(m); };

  const submit = (e) => {
    e.preventDefault();
    const name = form.name.trim().slice(0, MAX_NAME).trim();
    const bad = nameProblem(name, data, form.id);
    if (bad) return setErr(bad);
    if (form.id) put(form.id, { name, higherBetter: form.higherBetter });
    else {
      // Same name as one they removed: bring it back, history and all.
      const old = removed.find((m) => m.name.toLowerCase() === name.toLowerCase() && m.higherBetter === form.higherBetter);
      if (old) put(old.id, { name, archivedAt: "" });
      else save({ ...data, measures: [...all, { id: uid(), name, higherBetter: form.higherBetter, archivedAt: "", createdAt: now(), updatedAt: now() }] });
    }
    open(null);
  };
  const restore = (m) => {
    const bad = full ? `You're already tracking ${MAX_MEASURES}. Remove one first.` : nameProblem(m.name, data, m.id);
    if (bad) return setErr(bad);
    setErr(""); put(m.id, { archivedAt: "" });
  };

  const was = form?.id && all.find((m) => m.id === form.id);
  const flipped = was && was.higherBetter !== form.higherBetter && days(form.id) > 0;

  return (
    <Modal title="Things you track" onClose={onClose}>
      <p className="hint" style={{ marginTop: 0 }}>Add anything you want to rate from 1 to 10 each day, like headache, nausea or joint pain. Fewer is easier to keep up with, and gives clearer answers.</p>
      {used.length > 0 && <ul className="list own-list">
        {used.map((m) => (
          <li key={m.id}>
            <span className="rname">{m.name}<small className="muted">{m.higherBetter ? "Higher is better" : "Lower is better"} · {days(m.id)} day{days(m.id) === 1 ? "" : "s"} rated</small></span>
            {confirm === m.id ? <span className="confirm">Stop tracking it? Past ratings are kept. <button type="button" className="ht-link" onClick={() => { setConfirm(""); put(m.id, { archivedAt: now() }); }}>Yes, remove</button><button type="button" className="ht-link" onClick={() => setConfirm("")}>Keep</button></span>
              : <span className="own-acts"><button type="button" className="ht-link" onClick={() => open({ id: m.id, name: m.name, higherBetter: m.higherBetter })} aria-label={`Edit ${m.name}`}>Edit</button><button type="button" className="ht-link" onClick={() => { open(null); setConfirm(m.id); }} aria-label={`Remove ${m.name}`}>Remove</button></span>}
          </li>
        ))}
      </ul>}
      {err && !form && <p className="warn">{err}</p>}
      {form ? (
        <form className="inline-add" onSubmit={submit}>
          <label className="ht-field">Name
            <input value={form.name} maxLength={MAX_NAME} autoFocus onChange={(e) => { const name = e.target.value; setErr(""); setForm((x) => ({ ...x, name })); }} placeholder="Headache" />
          </label>
          <div className="ht-field" role="group" aria-label="Which way is better">Which way is better?
            <div className="range-row">
              <button type="button" className={form.higherBetter ? "" : "on"} aria-pressed={!form.higherBetter} onClick={() => setForm((x) => ({ ...x, higherBetter: false }))}>Lower (pain, nausea)</button>
              <button type="button" className={form.higherBetter ? "on" : ""} aria-pressed={form.higherBetter} onClick={() => setForm((x) => ({ ...x, higherBetter: true }))}>Higher (mood, appetite)</button>
            </div>
          </div>
          {flipped && <p className="warn">This flips how your {days(form.id)} past rating{days(form.id) === 1 ? " is" : "s are"} read: what counted as better will count as worse. The numbers themselves don't change.</p>}
          {err && <p className="warn">{err}</p>}
          <div className="day-actions" style={{ marginBottom: 10 }}>
            <button className="btn sm" type="submit">{form.id ? "Save changes" : "Add it"}</button>
            <button className="ht-link" type="button" onClick={() => open(null)}>Cancel</button>
          </div>
        </form>
      ) : (
        <div className="day-actions" style={{ marginTop: 12 }}>
          <button className="btn sm" type="button" disabled={full} onClick={() => open(blank)}>+ Add something to track</button>
          <span className="hint">{full ? `That's all ${MAX_MEASURES}. Remove one to add another.` : `${used.length} of ${MAX_MEASURES} used`}</span>
        </div>
      )}
      {removed.length > 0 && <div className="archived">
        <span className="hint">Removed, with their ratings kept</span>
        <ul className="list">{removed.map((m) => <li key={m.id}><span className="muted">{m.name}</span><button type="button" className="ht-link" onClick={() => restore(m)} aria-label={`Track ${m.name} again`}>Track again</button></li>)}</ul>
      </div>}
    </Modal>
  );
}
