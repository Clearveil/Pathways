import { useEffect, useRef, useState } from "react";
import { uid, now } from "../lib/utils.js";
import { withProduct } from "../lib/nutrition.js";
import { COMMON, MAX_SENSITIVITIES, MAX_SENSITIVITY_NAME, activeSensitivities, checkProduct, foundText, indexHits, lookFor, needsReading, readAgain, sensitivityProblem, watched, wordText } from "../lib/sensitivities.js";

const tried = new Set();   // products read again since the app was opened

// Shown wherever a scanned food, drink or supplement is about to be added.
// It warns and never blocks.
export function SensitivityCheck({ data, product }) {
  const { hits, listed, foreign, watching } = checkProduct(data, product);
  if (!watching && !hits.length) return null;
  const sure = hits.some((h) => h.how !== "may");
  return <>
    {hits.length > 0 && <div className="ff-alert" role="alert">
      <b>{sure ? "Heads up: this has something you avoid" : "Heads up: this may have traces of something you avoid"}</b>
      <ul>{hits.map((h) => <li key={h.id}><b>{h.how === "marked" ? "In your Index" : h.name}</b><span>{foundText(h)}</span></li>)}</ul>
    </div>}
    {!listed ? <p className="hint ff-tight">{foreign ? "Its ingredients aren't listed in English" : "No ingredients are listed for this one"}, so it couldn't be fully checked against what you avoid. Read the package.</p>
      : !hits.length && <p className="hint ff-tight">Nothing you avoid is in its listed ingredients. Lists can be wrong or out of date, so still check the package.</p>}
  </>;
}

// Index: what the person avoids. Removing one archives it.
export function SensitivityIndex({ data, save }) {
  const [form, setForm] = useState(null);       // null | { id, name }
  const [err, setErr] = useState("");
  const [showRemoved, setShowRemoved] = useState(false);
  const [purging, setPurging] = useState("");   // id waiting for "yes, delete for good"
  const all = data.sensitivities || [], used = activeSensitivities(data), removed = all.filter((s) => s.archivedAt);
  const watch = watched(data), foods = watch.filter((w) => w.food), found = indexHits(data);
  const put = (id, patch) => save({ ...data, sensitivities: all.map((s) => s.id === id ? { ...s, ...patch, updatedAt: now() } : s) });

  // Products saved with less than their full label: read those labels once.
  const latest = useRef(); latest.current = { data, save };
  const old = watch.length ? (data.products || []).filter((p) => !p.archivedAt && !tried.has(p.id) && needsReading(p)).map((p) => p.id).join() : "";
  useEffect(() => {
    if (!old) return;
    let on = true;
    (async () => {
      const got = [];
      for (const id of old.split(",").slice(0, 40)) {
        const p = latest.current.data.products.find((x) => x.id === id);
        try { const r = p && await readAgain(p); if (!on) return; tried.add(id); if (r && r !== p) got.push([p, r]); } catch (e) { break; }   // offline: next time
      }
      if (!got.length) return;
      const { data: d, save: put } = latest.current;
      put({ ...d, products: got.reduce((ps, [was, r]) => (ps.includes(was) ? withProduct(ps, r) : ps), d.products) });   // changed meanwhile: leave it
    })();
    return () => { on = false; };
  }, [old]);

  const open = (s) => { setErr(""); setPurging(""); setForm(s); };
  const add = (raw, id) => {
    const name = raw.replace(/\s+/g, " ").trim().slice(0, MAX_SENSITIVITY_NAME).trim(), bad = sensitivityProblem(name, data, id);
    if (bad) return setErr(bad);
    if (id) { put(id, { name }); return open(null); }
    const was = removed.find((s) => s.name.toLowerCase() === name.toLowerCase());
    if (used.length >= MAX_SENSITIVITIES) return setErr(`That's all ${MAX_SENSITIVITIES}. Remove one to add another.`);
    if (was) put(was.id, { archivedAt: "" });
    else save({ ...data, sensitivities: [...all, { id: uid(), name, archivedAt: "", createdAt: now(), updatedAt: now() }] });
    setErr(""); setForm({ id: "", name: "" });   // stays open: there's often more than one
  };
  const restore = (s) => { const bad = sensitivityProblem(s.name, data, s.id); if (bad) return setErr(bad); setErr(""); put(s.id, { archivedAt: "" }); };
  const keys = new Set(used.map((s) => lookFor(s.name).key)), chips = COMMON.filter((c) => !keys.has(lookFor(c).key));
  const info = (id, name, words, known) => {
    const has = found.by[id] || [];
    return <>
      {known && <details className="sens-words"><summary>Also looks for its other names</summary><p className="hint">{[...new Set(words.map(wordText))].join(", ")}</p></details>}
      {has.map((x, k) => <small key={k} className="sens-hit">{x.name}: {foundText(x)}</small>)}
    </>;
  };

  return (
    <div className="card">
      <div className="card-head">
        <h3>Food sensitivities</h3>
        <button className="btn ghost sm" onClick={() => open(form ? null : { id: "", name: "" })}>{form ? "Done" : "Add"}</button>
      </div>
      {form && <form className="addform" onSubmit={(e) => { e.preventDefault(); add(form.name, form.id); }}>
        <div className="ht-row">
          <label className="ht-field">{form.id ? "Rename" : "What you avoid"}
            <input value={form.name} maxLength={MAX_SENSITIVITY_NAME} autoFocus onChange={(e) => { const name = e.target.value; setErr(""); setForm((x) => ({ ...x, name })); }} placeholder="Dairy, garlic, sucralose" />
          </label>
        </div>
        {err && <p className="warn">{err}</p>}
        {!form.id && chips.length > 0 && <div className="chips">{chips.map((c) => <button key={c} type="button" onClick={() => add(c)}>+ {c}</button>)}</div>}
        <button className="btn sm" type="submit" style={{ marginBottom: 10 }}>{form.id ? "Save changes" : "Save"}</button>
      </form>}
      {err && !form && <p className="warn">{err}</p>}
      {watch.length === 0 ? (!form && <p className="empty">Add what your body doesn't do well with. Anything you scan or look up gets checked against it, and you'll see a warning before you add it.</p>) : <>
        <ul className="list own-list">
          {used.map((s) => { const l = lookFor(s.name); return (
            <li key={s.id}>
              <span className="rname">{s.name}{info(s.id, s.name, l.words, l.known)}</span>
              <span className="own-acts"><button type="button" className="ht-link" onClick={() => open({ id: s.id, name: s.name })} aria-label={`Rename ${s.name}`}>Edit</button><button type="button" className="ht-link" onClick={() => { open(null); put(s.id, { archivedAt: now() }); }} aria-label={`Remove ${s.name}`}>Remove</button></span>
            </li>); })}
          {foods.map((w) => <li key={w.id}><span className="rname">{w.name}{info(w.id, w.name, w.words, w.known)}</span><span className="pill not-tolerated">not tolerated</span></li>)}
        </ul>
        {foods.length > 0 && <p className="hint">Foods and drinks you marked not tolerated are checked too.</p>}
        {found.unread.length > 0 && <p className="hint">No ingredient list in English, so not fully checked: {found.unread.join(", ")}.</p>}
        <p className="hint">This can only check what a label lists. For a serious allergy, always read the package.</p>
      </>}
      {removed.length > 0 && <div className="archived">
        <button type="button" className="ht-link" onClick={() => setShowRemoved(!showRemoved)} aria-expanded={showRemoved}>{showRemoved ? "Hide" : "Show"} removed ({removed.length})</button>
        {showRemoved && <ul className="list">{removed.map((s) => <li key={s.id}>
          <span style={{ flex: 1, color: "var(--mute)" }}>{s.name}</span>
          {purging === s.id
            ? <span className="confirm">Delete it for good? <button type="button" className="ht-link danger" onClick={() => { setPurging(""); save({ ...data, sensitivities: all.filter((x) => x.id !== s.id) }); }}>Yes, delete</button><button type="button" className="ht-link" onClick={() => setPurging("")}>Keep</button></span>
            : <><button type="button" className="ht-link" onClick={() => restore(s)}>Add back</button><button type="button" className="ht-link" onClick={() => setPurging(s.id)}>Delete for good</button></>}
        </li>)}</ul>}
      </div>}
    </div>
  );
}
