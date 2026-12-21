import { useState } from "react";
import { uid, now, addDays } from "../lib/utils.js";
import { MAX_SYMPTOMS, MAX_SYMPTOM_NAME, activeSymptoms, symptomNameProblem, dayItems, triggerText } from "../lib/symptoms.js";
import Modal from "./Modal.jsx";
import Repeat from "./Repeat.jsx";

// ---------------------------------------------------------------------------
// Index: the symptoms a person usually gets. Removing one only hides it from
// the Day view; every day it was checked keeps it.
// ---------------------------------------------------------------------------
export function SymptomIndex({ data, save }) {
  const [form, setForm] = useState(null);       // null | { id, name }
  const [err, setErr] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showRemoved, setShowRemoved] = useState(false);
  const [purging, setPurging] = useState("");   // id waiting for "yes, delete for good"
  const all = data.symptoms || [];
  const used = all.filter((s) => !s.archivedAt), removed = all.filter((s) => s.archivedAt);
  const full = used.length >= MAX_SYMPTOMS;
  const days = (id) => data.entries.filter((e) => (e.symptoms || []).some((x) => x.sid === id)).length;
  const put = (id, patch) => save({ ...data, symptoms: all.map((s) => s.id === id ? { ...s, ...patch, updatedAt: now() } : s) });
  const open = (s) => { setErr(""); setConfirm(""); setForm(s); };
  const submit = (e) => {
    e.preventDefault();
    const name = form.name.trim().slice(0, MAX_SYMPTOM_NAME).trim();
    const bad = symptomNameProblem(name, data, form.id);
    if (bad) return setErr(bad);
    if (form.id) put(form.id, { name });
    else {
      const old = removed.find((s) => s.name.toLowerCase() === name.toLowerCase());
      if (old) put(old.id, { name, archivedAt: "" });
      else if (full) return setErr(`That's all ${MAX_SYMPTOMS}. Remove one to add another.`);
      else save({ ...data, symptoms: [...all, { id: uid(), name, archivedAt: "", createdAt: now(), updatedAt: now() }] });
    }
    open(null);
  };
  // Only a symptom never ticked on any day can go for good: nothing in the
  // history depends on it. The database enforces the same rule.
  const purge = (id) => { setPurging(""); save({ ...data, symptoms: all.filter((s) => s.id !== id) }); };
  const restore = (s) => {
    const bad = full ? `You have ${MAX_SYMPTOMS} already. Remove one first.` : symptomNameProblem(s.name, data, s.id);
    if (bad) return setErr(bad);
    setErr(""); put(s.id, { archivedAt: "" });
  };
  return (
    <div className="card">
      <div className="card-head">
        <h3>Symptoms</h3>
        {!form && <button className="btn ghost sm" disabled={full} onClick={() => open({ id: "", name: "" })}>Add</button>}
      </div>
      {form && <form className="addform" onSubmit={submit}>
        <div className="ht-row">
          <label className="ht-field">{form.id ? "Rename" : "Symptom"}
            <input value={form.name} maxLength={MAX_SYMPTOM_NAME} autoFocus onChange={(e) => { const name = e.target.value; setErr(""); setForm((x) => ({ ...x, name })); }} placeholder="Headache, bloating, brain fog" />
          </label>
        </div>
        {err && <p className="warn">{err}</p>}
        <div className="day-actions" style={{ marginBottom: 10 }}>
          <button className="btn sm" type="submit">{form.id ? "Save changes" : "Save"}</button>
          <button className="ht-link" type="button" onClick={() => open(null)}>Cancel</button>
        </div>
      </form>}
      {err && !form && <p className="warn">{err}</p>}
      {used.length === 0 ? (!form && <p className="empty">Add the symptoms you usually get. They show up on the Day view as a checklist, so logging one is a single tap.</p>) : (
        <ul className="list own-list">
          {used.map((s) => (
            <li key={s.id}>
              <span className="rname">{s.name}<small className="muted">{days(s.id)} day{days(s.id) === 1 ? "" : "s"} logged</small></span>
              {confirm === s.id ? <span className="confirm">Take it off your list? Days you had it are kept. <button type="button" className="ht-link" onClick={() => { setConfirm(""); put(s.id, { archivedAt: now() }); }}>Yes, remove</button><button type="button" className="ht-link" onClick={() => setConfirm("")}>Keep</button></span>
                : <span className="own-acts"><button type="button" className="ht-link" onClick={() => open({ id: s.id, name: s.name })} aria-label={`Rename ${s.name}`}>Edit</button><button type="button" className="ht-link" onClick={() => { open(null); setConfirm(s.id); }} aria-label={`Remove ${s.name}`}>Remove</button></span>}
            </li>
          ))}
        </ul>
      )}
      {full && <p className="hint">That's all {MAX_SYMPTOMS}. Remove one to add another.</p>}
      {removed.length > 0 && <div className="archived">
        <button type="button" className="ht-link" onClick={() => setShowRemoved(!showRemoved)} aria-expanded={showRemoved}>{showRemoved ? "Hide" : "Show"} removed ({removed.length})</button>
        {showRemoved && <ul className="list">{removed.map((s) => <li key={s.id}>
          <span style={{ flex: 1, color: "var(--mute)" }}>{s.name}{days(s.id) > 0 && <small className="muted"> · {days(s.id)} day{days(s.id) === 1 ? "" : "s"} logged</small>}</span>
          {purging === s.id
            ? <span className="confirm">Delete it for good? <button type="button" className="ht-link danger" onClick={() => purge(s.id)}>Yes, delete</button><button type="button" className="ht-link" onClick={() => setPurging("")}>Keep</button></span>
            : <><button type="button" className="ht-link" onClick={() => restore(s)}>Add back</button>
              {days(s.id) === 0 && <button type="button" className="ht-link" onClick={() => setPurging(s.id)} title="Never logged, so nothing is lost">Delete for good</button>}</>}
        </li>)}</ul>}
        {showRemoved && <p className="hint" style={{ margin: "4px 0 0" }}>Symptoms you logged stay in your history and reports. Only ones never logged can be deleted for good.</p>}
      </div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Day view: check off what you had. Each one can be linked to anything
// logged that day or the day before. That link is the person's own guess
// and is kept as such, apart from what the numbers show.
// ---------------------------------------------------------------------------
export function SymptomsCard({ data, f, date, saveEntry, saveEntryAnd }) {
  const [picking, setPicking] = useState(null);  // id of the day's symptom being linked
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [keep, setKeep] = useState(true);
  const [err, setErr] = useState("");
  const list = activeSymptoms(data);
  const had = f.symptoms || [];
  const oneOffs = had.filter((x) => !x.sid || !list.some((s) => s.id === x.sid));
  const hadOf = (s) => had.find((x) => x.sid === s.id);
  const put = (symptoms) => saveEntry({ ...f, date, symptoms });

  const check = (s) => {
    const h = hadOf(s);
    if (h) return put(had.filter((x) => x !== h));
    const item = { id: uid(), sid: s.id, name: s.name, triggers: [] };
    put([...had, item]);
    setPicking(item.id);
  };
  const addOneOff = (raw, keepIt) => {
    const n = raw.trim().slice(0, MAX_SYMPTOM_NAME).trim();
    if (!n) return;
    const inList = list.find((s) => s.name.toLowerCase() === n.toLowerCase());
    if (inList) { if (!hadOf(inList)) check(inList); return close(); }
    if (had.some((x) => x.name.toLowerCase() === n.toLowerCase())) return close();
    if (keepIt) {
      if (list.length >= MAX_SYMPTOMS) return setErr(`Your list is full (${MAX_SYMPTOMS}). Untick "Add it to my list", or remove one in the Index.`);
      const old = (data.symptoms || []).find((s) => s.archivedAt && s.name.toLowerCase() === n.toLowerCase());
      const sym = old ? { ...old, archivedAt: "", updatedAt: now() } : { id: uid(), name: n, archivedAt: "", createdAt: now(), updatedAt: now() };
      const item = { id: uid(), sid: sym.id, name: sym.name, triggers: [] };
      saveEntryAnd({ ...f, date, symptoms: [...had, item] }, { symptoms: old ? data.symptoms.map((s) => s.id === old.id ? sym : s) : [...(data.symptoms || []), sym] });
      setPicking(item.id);
    } else {
      const item = { id: uid(), sid: null, name: n, triggers: [] };
      put([...had, item]);
      setPicking(item.id);
    }
    close();
  };
  const close = () => { setAdding(false); setName(""); setErr(""); };
  const recentOneOffs = [];
  {
    const seen = new Set(had.map((x) => x.name.toLowerCase()));
    [...data.entries].filter((e) => e.date !== date).sort((a, b) => b.date.localeCompare(a.date)).forEach((e) => (e.symptoms || []).forEach((x) => {
      const k = x.name.toLowerCase();
      if (!x.sid && !seen.has(k) && !list.some((s) => s.name.toLowerCase() === k)) { seen.add(k); recentOneOffs.push(x.name); }
    }));
  }
  const linkLine = (x) => (
    <button type="button" className="ht-link sym-link" onClick={(e) => { e.stopPropagation(); setPicking(x.id); }}>
      {x.triggers?.length ? <>Linked to {triggerText(x.triggers)} · <u>edit</u></> : "Anything set it off?"}
    </button>
  );
  const pickingItem = had.find((x) => x.id === picking);

  return (
    <div className="card">
      {pickingItem && <TriggerPicker data={data} f={f} date={date} item={pickingItem}
        onSave={(triggers) => { put(had.map((x) => x.id === pickingItem.id ? { ...x, triggers } : x)); setPicking(null); }}
        onClose={() => setPicking(null)} />}
      <div className="card-head">
        <h3>Symptoms</h3>
        {had.length > 0 && <span className="hint">{had.length} today</span>}
        {!adding && recentOneOffs.length > 0 && <Repeat items={recentOneOffs.map((n) => ({ key: n, label: n, detail: "not in your list", onPick: () => addOneOff(n, false) }))} />}
        <button className="btn ghost sm" onClick={() => adding ? close() : setAdding(true)}>{adding ? "Cancel" : "+ Add"}</button>
      </div>
      {adding && <form className="inline-add" onSubmit={(e) => { e.preventDefault(); addOneOff(name, keep); }}>
        <label className="ht-field">Symptom
          <input value={name} maxLength={MAX_SYMPTOM_NAME} autoFocus onChange={(e) => { setName(e.target.value); setErr(""); }} placeholder="Rash, dizziness, nausea" />
        </label>
        <label className="check-line"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Add it to my list, so it's here to tap next time</label>
        {err && <p className="warn">{err}</p>}
        <button className="btn sm" type="submit" disabled={!name.trim()} style={{ marginBottom: 10 }}>Add to today</button>
      </form>}
      {list.length > 0 && <ul className="check" style={{ marginTop: 8 }}>
        {list.map((s) => { const h = hadOf(s); return [
          <li key={s.id} className={h ? "on" : ""} onClick={() => check(s)} role="checkbox" aria-checked={!!h}>
            <span className="box">{h ? "✓" : ""}</span>
            <span style={{ flex: 1 }}>{s.name}</span>
          </li>,
          h && <li key={s.id + "-why"} className="sym-why">{linkLine(h)}</li>,
        ]; })}
      </ul>}
      {oneOffs.length > 0 && <>
        {list.length > 0 && <div className="rgroup-head">Just today</div>}
        <ul className="list" style={{ marginTop: 4 }}>
          {oneOffs.map((x) => <li key={x.id} className="sym-one">
            <span style={{ flex: 1 }}>{x.name}{linkLine(x)}</span>
            <button className="ht-link" style={{ padding: "0 4px", fontSize: 13, lineHeight: 1 }} onClick={() => put(had.filter((y) => y !== x))} title="Remove" aria-label={`Remove ${x.name}`}>×</button>
          </li>)}
        </ul>
      </>}
      {!list.length && !had.length && !adding && <p className="empty">Add the symptoms you usually get in the Index and they'll be here to tap. + Add logs one just for today.</p>}
      {list.length > 0 && <p className="hint" style={{ marginTop: 8 }}>Tap what you had. On days you rate, anything left unticked counts as not had.</p>}
    </div>
  );
}

// "Did anything set it off?" Everything logged that day and the day before,
// plus anything else typed in. Optional: "Not sure" saves no link.
function TriggerPicker({ data, f, date, item, onSave, onClose }) {
  const today = dayItems(data, f);
  const before = dayItems(data, data.entries.find((e) => e.date === addDays(date, -1)));
  const key = (t) => `${t.day}|${t.name.toLowerCase()}`;
  const [sel, setSel] = useState(() => new Map((item.triggers || []).map((t) => [key(t), t])));
  const [other, setOther] = useState("");
  const toggle = (t) => setSel((m) => { const n = new Map(m); n.has(key(t)) ? n.delete(key(t)) : n.set(key(t), t); return n; });
  const extra = [...sel.values()].filter((t) => t.kind === "other" && !today.some((x) => x.name.toLowerCase() === t.name.toLowerCase()));
  // Typed but not added yet still counts when Save is tapped.
  const addOther = () => { const n = other.trim().slice(0, 80); if (n) toggle({ kind: "other", name: n, day: 0 }); setOther(""); };
  const chips = (items, day) => (
    <div className="chips">{items.map((x) => { const t = { ...x, day }; const on = sel.has(key(t)); return <button key={key(t)} type="button" className={on ? "on" : ""} aria-pressed={on} onClick={() => toggle(t)}>{x.name}</button>; })}</div>
  );
  return (
    <Modal title={`${item.name}: did anything set it off?`} onClose={onClose}>
      <p className="hint" style={{ marginTop: 0 }}>Tap anything you suspect. This is saved as your own guess, kept apart from what the numbers show. If you're not sure, skip it.</p>
      <h3>This day</h3>
      {today.length || extra.length ? <>{chips(today, 0)}{extra.length > 0 && chips(extra, 0)}</> : <p className="hint">Nothing else is logged for this day yet.</p>}
      <h3 style={{ marginTop: 12 }}>The day before</h3>
      {before.length ? chips(before, -1) : <p className="hint">Nothing logged the day before.</p>}
      <form className="ht-row" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); addOther(); }}>
        <label className="ht-field" style={{ flex: 1 }}>Something else
          <input value={other} maxLength={80} onChange={(e) => setOther(e.target.value)} placeholder="Weather, poor sleep, a stressful call" />
        </label>
        <button type="submit" className="btn ghost sm" disabled={!other.trim()} style={{ alignSelf: "flex-end", marginBottom: 12 }}>Add</button>
      </form>
      <div className="day-actions">
        <button type="button" className="btn sm" onClick={() => { const n = other.trim().slice(0, 80); const all = [...sel.values()]; if (n && !all.some((t) => t.day === 0 && t.name.toLowerCase() === n.toLowerCase())) all.push({ kind: "other", name: n, day: 0 }); onSave(all); }}>{sel.size ? `Save ${sel.size === 1 ? "link" : `${sel.size} links`}` : "Save"}</button>
        <button type="button" className="ht-link" onClick={() => onSave([])}>Not sure</button>
      </div>
    </Modal>
  );
}
