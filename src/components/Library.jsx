import { useState } from "react";
import { now } from "../lib/utils.js";
import { today, addDays, uid, FOOD_STATUS, CONFIDENCE, INT_TYPE, INT_STATUS, KIND_LABEL, DAY_SHORT, isOn, isActivity, scheduleLabel } from "../lib/utils.js";
import { useNarrow } from "../lib/useNarrow.js";
import { SymptomIndex } from "./Symptoms.jsx";
import { SensitivityIndex } from "./Sensitivities.jsx";
import { doseHistory, doseStepText } from "../lib/utils.js";
import FoodFinder, { DoseServings } from "./FoodFinder.jsx";
import { fullName, productById, withProduct } from "../lib/nutrition.js";
import { currentMatch, guessServings, servingDose, servingsBy, withMatch } from "../lib/supplements.js";
import { DOSE_UNITS, TIME_UNITS, doseLabel, partsOf, portionOf, fmtAmt, unitFor } from "../lib/dose.js";

// The Index is where everything is defined once: what it is, how much, how
// it's taken, and when. With Detailed food tracking on, supplements, foods and
// drinks can be scanned in, or matched to their exact product. The switch puts it on the routine; the Day view then
// shows whatever is on and scheduled for that day.
const EMPTY_HINT = {
  supplement: "Add everything you currently take as baseline first, so the trends chart has context.",
  medication: "Prescriptions and over-the-counter meds. Same rules: one change at a time.",
  treatment: "Sauna, IV, acupuncture, red light, anything done to you or for you on a schedule.",
  activity: "Walks, workouts, stretching, cold plunges. Scheduled here, they appear in today's routine without importing a plan.",
};
const SINGULAR = { supplement: "supplement", medication: "medication", treatment: "treatment", activity: "activity" };

export default function Library({ data, save, recordDoseChange, openWindow, detailed, showCalories }) {
  const scan = detailed ? { showCalories } : null;   // null: no scan buttons anywhere
  return (
    <div className="lib">
      {INT_TYPE.map((kind) => <Interventions key={kind} kind={kind} data={data} save={save} recordDoseChange={recordDoseChange} openWindow={openWindow} scan={kind === "supplement" ? scan : null} />)}
      <Foods kind="food" data={data} save={save} openWindow={openWindow} scan={scan} />
      <Foods kind="drink" data={data} save={save} openWindow={openWindow} scan={scan} />
      {detailed && <SensitivityIndex data={data} save={save} />}
      <SymptomIndex data={data} save={save} />
    </div>
  );
}

// One expandable row for phones: a compact line (name, summary, status) that
// opens into the full labelled detail.
function CompactRow({ off, lead, name, sub, pill, kv, actions }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={"lrow" + (open ? " open" : "") + (off ? " off" : "")}>
      <div className="lrow-head" onClick={() => setOpen((o) => !o)} role="button" aria-expanded={open}>
        {lead && <span onClick={(e) => e.stopPropagation()}>{lead}</span>}
        <span className="lrow-main"><span className="lrow-name">{name}</span><span className="lrow-sub">{sub}</span></span>
        {pill}
      </div>
      {open && (
        <div className="lrow-body">
          {kv.map(([k, v]) => <div className="kv" key={k}><b>{k}</b><span>{v}</span></div>)}
          <div className="lrow-actions">{actions}</div>
        </div>
      )}
    </div>
  );
}

// Removed items, kept for history. Restore brings one back; items that
// were never logged can be deleted for good.
function Archived({ items, onRestore, onDelete, hasHistory }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <div className="archived">
      <button type="button" className="ht-link" onClick={() => setOpen(!open)}>{open ? "Hide" : "Show"} removed ({items.length})</button>
      {open && <ul className="list">
        {items.map((x) => <li key={x.id}>
          <span style={{ flex: 1, color: "var(--mute)" }}>{x.name}</span>
          <button className="ht-link" onClick={() => onRestore(x.id)}>Restore</button>
          {!hasHistory(x) && <button className="ht-link" onClick={() => onDelete(x.id)} title="Never logged, so nothing is lost">Delete for good</button>}
        </li>)}
      </ul>}
      {open && <p className="hint" style={{ margin: "4px 0 0" }}>Removed items stay in your history, insights and reports. Only things you never logged can be deleted for good.</p>}
    </div>
  );
}

// Weekday picker. All seven lit means every day (stored as null).
function DayPicker({ days, onChange }) {
  const on = (n) => !days || days.includes(n);
  const toggle = (n) => {
    const cur = days || [0, 1, 2, 3, 4, 5, 6];
    const next = cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n].sort();
    onChange(next.length === 7 || next.length === 0 ? null : next);
  };
  return (
    <div className="daypick">
      {DAY_SHORT.map((d, n) => <button key={n} type="button" className={on(n) ? "on" : ""} onClick={() => toggle(n)} aria-pressed={on(n)}>{d}</button>)}
    </div>
  );
}

// The reason box shared by both ways of changing a dose.
const REASON_HINT = "Optional, but it's printed in your reports beside the change, so a doctor can see why.";
const REASON_PLACEHOLDER = "Doctor raised it, side effects, trying a lower dose…";

// Already on the list, or taken off it? Said once, instead of adding it twice.
const already = (list, name, productId, linked) => {
  const n = name.trim().toLowerCase(), x = list.find((y) => (productId && linked(y) === productId) || y.name.trim().toLowerCase() === n);
  return x ? `${x.name} is already in your Index${x.archivedAt ? ", under “Show removed”. Restore it there" : ""}.` : "";
};

function Interventions({ kind, data, save, recordDoseChange, openWindow, scan }) {
  const act = kind === "activity";
  const blank = { name: "", type: kind, intensity: kind === "activity" ? "moderate" : "", measure: kind === "treatment" ? "time" : "dose", doseAmount: "", doseUnit: act ? "" : kind === "treatment" ? "min" : "mg", doseNote: "", dosesPerDay: 1, days: null, times: [], start: today(), end: "", source: "", status: "baseline", match: null };
  const narrow = useNarrow();
  const [f, setF] = useState(blank);
  const [warn, setWarn] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [doseChange, setDoseChange] = useState(null); // { patch, from, to, reason } awaiting "test or just update?"
  const [dosing, setDosing] = useState(null);         // Change dose panel: { id, amount, unit, date, reason }
  const [finding, setFinding] = useState(null);       // scan window: { id } to match that item, {} to add one
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  // The product in the form, and how many servings its dose is. That follows
  // the dose as it's typed.
  const fAmt = f.doseAmount === "" ? null : Number(f.doseAmount), fMatch = f.type === "supplement" ? f.match : null;
  const fServings = fMatch && (servingsBy(fMatch, fAmt, f.doseUnit) ?? guessServings(fMatch.product, f.name, fAmt, f.doseUnit) ?? 1);
  const matchFor = (product, servings, amount, unit, from) => ({ productId: product.id, servings, of: amount ?? null, unit: amount == null ? "" : unit || "", from });
  const onFound = (p, { servings }) => {
    const x = finding.id && data.interventions.find((i) => i.id === finding.id);
    setFinding(null); setWarn("");
    if (x) return save({ ...data, products: withProduct(data.products, p), interventions: data.interventions.map((i) => i.id === x.id ? { ...i, matches: withMatch(i.matches, matchFor(p, servings, x.doseAmount, x.doseUnit, today())) } : i) });
    const twice = already(data.interventions.filter((i) => i.type === kind), fullName(p), p.id, (i) => currentMatch(i)?.productId);
    if (twice) return setWarn(twice);
    const d = servingDose(p.serving);
    setF({ ...blank, name: fullName(p), doseAmount: d.amount, doseUnit: d.unit, match: { product: p, servings: 1, of: d.amount, unit: d.unit } }); setAdding(true);
  };
  const unmatch = (id) => { setFinding(null); save({ ...data, interventions: data.interventions.map((i) => i.id === id ? { ...i, matches: withMatch(i.matches, { productId: "", from: today() }) } : i) }); };
  const block = () => setWarn(`${openWindow.name} is already being tested. One open test at a time — otherwise you won't know which change did what.`);
  const closeForm = () => { setF(blank); setEditing(null); setAdding(false); setDoseChange(null); };
  const openDosing = (x) => { closeForm(); setWarn(""); setDosing({ id: x.id, amount: x.doseAmount ?? "", unit: x.doseUnit || (TIME_UNITS.includes(x.doseUnit) ? "min" : "mg"), date: today(), reason: "" }); };
  const doseRecord = (x, patch, date, reason) => ({ interventionId: x.id, name: x.name, date, fromAmount: x.doseAmount ?? null, fromUnit: x.doseUnit || "", toAmount: patch.doseAmount, toUnit: patch.doseUnit ?? x.doseUnit ?? "", reason: (reason || "").trim() });
  // Change dose: the new amount, the day it took effect, and why.
  const saveDosing = (test) => {
    const x = data.interventions.find((i) => i.id === dosing.id);
    if (!x) return setDosing(null);
    const amt = Number(dosing.amount);
    if (dosing.amount === "" || !(amt > 0)) return setWarn("Enter the new amount.");
    if (amt === x.doseAmount && dosing.unit === (x.doseUnit || "")) return setWarn("That's the same as the current dose.");
    const lastChange = doseHistory(data, x.id).pop()?.date;
    if (lastChange && dosing.date < lastChange) return setWarn(`The dose was last changed on ${lastChange}, so a new change can't start before that.`);
    if (test && openWindow && x.status !== "testing") return block();
    setWarn("");
    const patch = { doseAmount: amt, doseUnit: dosing.unit, ...(test ? { status: "testing", start: dosing.date, end: "" } : {}) };
    patch.dose = doseLabel({ ...x, ...patch });
    // A new unit needs a new way to count servings, if the label can say it.
    const m = currentMatch(x), p = m && productById(data, m.productId), n = p && servingsBy(m, amt, dosing.unit) == null ? guessServings(p, x.name, amt, dosing.unit) : null;
    if (n) patch.matches = withMatch(x.matches, matchFor(p, n, amt, dosing.unit, dosing.date));
    save({ ...data, interventions: data.interventions.map((i) => i.id === x.id ? { ...i, ...patch } : i) });
    recordDoseChange(doseRecord(x, patch, dosing.date, dosing.reason));
    setDosing(null);
  };
  const startEdit = (x) => {
    setDosing(null);
    setF({ name: x.name, type: isActivity(x) ? "activity" : x.type, intensity: x.intensity || "", measure: TIME_UNITS.includes(x.doseUnit) ? "time" : "dose", doseAmount: x.doseAmount ?? "", doseUnit: x.doseUnit || "", doseNote: x.doseNote || "", dosesPerDay: x.dosesPerDay || 1, days: x.days || null, times: x.times || [], start: x.start || "", end: x.end || "", source: x.source || "", status: x.status, match: (() => { const m = scan && currentMatch(x), product = m && productById(data, m.productId); return product ? { ...m, product } : null; })() });
    setEditing(x.id); setAdding(true); setWarn(""); setDoseChange(null);
  };
  const applyEdit = (patch) => { save({ ...data, ...(fMatch && { products: withProduct(data.products, fMatch.product) }), interventions: data.interventions.map((x) => x.id === editing ? { ...x, ...patch } : x) }); closeForm(); };
  const submit = () => {
    if (!f.name.trim()) return;
    const cur = editing ? data.interventions.find((x) => x.id === editing) : null;
    if (f.status === "testing" && openWindow && cur?.status !== "testing") return block();
    setWarn("");
    const { measure, match, ...rest } = f;
    const timed = f.type === "treatment" && measure === "time";
    const patch = { ...rest, doseAmount: f.doseAmount === "" ? null : Number(f.doseAmount), dosesPerDay: timed ? 1 : f.dosesPerDay, times: (f.times || []).slice(0, f.type === "activity" || timed ? 1 : f.dosesPerDay) };
    patch.dose = doseLabel(patch);
    if (fMatch) {
      const m = cur && currentMatch(cur), before = m?.productId === fMatch.product.id ? servingsBy(m, patch.doseAmount, patch.doseUnit) : null;
      if (before == null || Math.abs(before - fServings) > 0.001) patch.matches = withMatch(cur?.matches, matchFor(fMatch.product, fServings, patch.doseAmount, patch.doseUnit, !cur && f.start && f.start < today() ? f.start : today()));
    }
    if (!editing) { save({ ...data, ...(fMatch && { products: withProduct(data.products, fMatch.product) }), interventions: [...data.interventions, { ...patch, outcome: "", id: uid() }] }); closeForm(); return; }
    // A dose change is a change. Ask why, and offer to make it a test window
    // rather than letting it slip in silently beside whatever else is going on.
    const amountChanged = cur?.doseAmount != null && patch.doseAmount != null && patch.doseAmount !== cur.doseAmount;
    if (amountChanged) { setDoseChange({ patch, from: doseLabel(cur), to: doseLabel(patch), canTest: cur.status !== "testing" && patch.status !== "testing", reason: "" }); return; }
    applyEdit(patch);
  };
  // Save the item first, then add the record: save() replaces the data on
  // screen, so a record added before it would drop off until the next load.
  const applyDoseEdit = (patch) => {
    const cur = data.interventions.find((x) => x.id === editing);
    const rec = doseRecord(cur, patch, today(), doseChange.reason);
    applyEdit(patch);
    recordDoseChange(rec);
  };
  const startDoseTest = () => {
    if (openWindow) return block();
    applyDoseEdit({ ...doseChange.patch, status: "testing", start: today(), end: "" });
  };
  const update = (id, patch) => {
    const cur = data.interventions.find((x) => x.id === id);
    if (patch.status === "testing" && openWindow && cur?.status !== "testing") return block();
    setWarn("");
    save({ ...data, interventions: data.interventions.map((x) => x.id === id ? { ...x, ...patch } : x) });
  };
  // Remove never deletes: it stops the item (end date yesterday, if it was
  // running) and archives it, so past days keep its name and insights keep
  // its history. Only items never logged can be deleted outright.
  const remove = (id) => save({ ...data, interventions: data.interventions.map((x) => x.id !== id ? x : { ...x, archivedAt: now(), end: x.end || (x.start && x.start <= addDays(today(), -1) ? addDays(today(), -1) : x.end) }) });
  const restore = (id) => save({ ...data, interventions: data.interventions.map((x) => x.id === id ? { ...x, archivedAt: "" } : x) });
  const hasHistory = (x) => data.entries.some((e) => e.taken?.includes(x.id) || (e.doses || {})[x.id] != null || (e.activityStatus || {})[x.id]);
  const purge = (id) => save({ ...data, interventions: data.interventions.filter((x) => x.id !== id) });
  const order = { testing: 0, baseline: 1, established: 2, discontinued: 3 };
  const ofKind = data.interventions.filter((x) => (isActivity(x) ? "activity" : x.type) === kind);
  const mine = ofKind.filter((x) => !x.archivedAt), archived = ofKind.filter((x) => x.archivedAt);
  const sorted = [...mine].sort((a, b) => (isOn(b) - isOn(a)) || order[a.status] - order[b.status] || (b.start || "").localeCompare(a.start || ""));
  const toggleOn = (x) => {
    if (isOn(x)) update(x.id, { end: addDays(today(), -1) });
    else update(x.id, { end: "", start: x.start || today(), status: x.status === "discontinued" ? "baseline" : x.status });
  };
  const onCount = mine.filter(isOn).length;
  // When the dose was last changed, so it's visible without opening anything.
  const changedText = (x) => {
    const d = doseHistory(data, x.id).pop()?.date;
    if (!d) return "";
    const dt = new Date(d + "T12:00:00");
    return ` · changed ${dt.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(dt.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) })}`;
  };
  const amountText = (x) => act ? ([x.doseNote, x.intensity].filter(Boolean).join(" · ") || "—") : TIME_UNITS.includes(x.doseUnit) ? (doseLabel(x) ? doseLabel(x) + changedText(x) : "—") : (doseLabel(x) ? `${doseLabel(x)}${partsOf(x) > 1 ? ` · in ${partsOf(x)} doses` : ""}${changedText(x)}` : "—");
  const onSwitch = (x) => <button className={"switch" + (isOn(x) ? " on" : "")} onClick={() => toggleOn(x)} title={isOn(x) ? "On the routine — switch off" : "Off the routine — switch on"} />;
  const statusSelect = (x) => <select value={x.status} onChange={(e) => update(x.id, { status: e.target.value })} className={`pill ${x.status}`}>{INT_STATUS.map((s) => <option key={s}>{s}</option>)}</select>;
  const endInput = (x) => <input type="date" value={x.end || ""} onChange={(e) => update(x.id, { end: e.target.value })} style={{ width: 118 }} />;
  const outcomeInput = (x) => <input value={x.outcome || ""} onChange={(e) => update(x.id, { outcome: e.target.value })} placeholder="What happened" style={{ width: 130 }} />;
  const canDose = (x) => !isActivity(x);
  const productOf = (x) => { const m = scan && currentMatch(x); return m ? productById(data, m.productId) : null; };
  const matchText = (x) => { const p = productOf(x), m = p && currentMatch(x); return !p ? "" : servingsBy(m, x.doseAmount, x.doseUnit) == null ? `${fullName(p)}. The dose is counted differently now, so match it again` : fullName(p); };
  const actions = (x) => <><button className="ht-link" onClick={() => startEdit(x)}>Edit</button>{canDose(x) && <button className="ht-link" onClick={() => openDosing(x)}>{TIME_UNITS.includes(x.doseUnit) ? "Change length" : "Change dose"}</button>}{scan && <button className="ht-link" onClick={() => { closeForm(); setDosing(null); setWarn(""); setFinding({ id: x.id }); }}>{productOf(x) ? "Change match" : "Scan to match"}</button>}<button className="ht-link" onClick={() => remove(x.id)} title="Takes it off your Index. Its history is kept.">Remove</button></>;
  const formAct = f.type === "activity";
  const formTimed = f.type === "treatment" && f.measure === "time";
  const timeSlots = formAct || formTimed ? 1 : Math.max(1, f.dosesPerDay || 1);
  const setMeasure = (m) => setF((p) => ({ ...p, measure: m, doseUnit: m === "time" ? "min" : "mg", dosesPerDay: m === "time" ? 1 : p.dosesPerDay }));

  return (
    <div className="card">
      <div className="card-head">
        <h3>{KIND_LABEL[kind]} {mine.length > 0 && <span className="hint" style={{ fontWeight: 400 }}>· {onCount} on</span>}</h3>
        {scan && !adding && <button className="btn ghost sm" onClick={() => { setDosing(null); setWarn(""); setFinding({}); }}>Scan</button>}
        <button className="btn ghost sm" onClick={() => { setDosing(null); adding ? closeForm() : setAdding(true); }}>{adding ? "Cancel" : "Add"}</button>
      </div>
      {finding && (() => { const x = data.interventions.find((i) => i.id === finding.id); return (
        <FoodFinder data={data} kind="supplement" index item={x} start={x && productOf(x) ? "home" : "scan"} showCalories={scan?.showCalories} onPick={onFound} onUnmatch={x && productOf(x) ? () => unmatch(x.id) : null}
          onLogText={x ? null : (name) => { setFinding(null); setF({ ...blank, name }); setAdding(true); }} onClose={() => setFinding(null)} />); })()}
      {warn && <p className="warn">{warn}</p>}
      {dosing && (() => {
        const x = data.interventions.find((i) => i.id === dosing.id);
        if (!x) return null;
        const timed = TIME_UNITS.includes(x.doseUnit);
        const word = timed ? "length" : "dose";
        const units = timed ? TIME_UNITS : [...DOSE_UNITS, ...(dosing.unit && !DOSE_UNITS.includes(dosing.unit) ? [dosing.unit] : [])];
        const past = doseHistory(data, x.id).slice(-3).reverse();
        const parts = partsOf(x), amt = Number(dosing.amount);
        return (
          <div className="addform">
            <p className="hint" style={{ margin: "0 0 8px" }}>Change {word} of <b>{x.name}</b>{x.doseAmount != null ? <> · now {fmtAmt(x.doseAmount)} {unitFor(x.doseAmount, x.doseUnit)}{parts > 1 ? ` a day, in ${parts} doses` : ""}</> : null}</p>
            <div className="ht-row">
              <div className="ht-field">New {word}{parts > 1 ? " (per day)" : ""}
                <div className="dose-fields">
                  <input type="number" inputMode="decimal" min="0" step="any" value={dosing.amount} onChange={(e) => setDosing({ ...dosing, amount: e.target.value })} autoFocus />
                  <select value={dosing.unit} onChange={(e) => setDosing({ ...dosing, unit: e.target.value })}>{units.map((u) => <option key={u} value={u}>{u}</option>)}</select>
                </div>
              </div>
              <div className="ht-field">Starting<input type="date" max={today()} min={doseHistory(data, x.id).pop()?.date} value={dosing.date} onChange={(e) => e.target.value && setDosing({ ...dosing, date: e.target.value })} /></div>
            </div>
            {parts > 1 && amt > 0 && <p className="hint" style={{ margin: "-6px 0 10px" }}>Still split into {parts} doses: {fmtAmt(portionOf({ ...x, doseAmount: amt }))} {unitFor(portionOf({ ...x, doseAmount: amt }), dosing.unit)} each.</p>}
            <label className="ht-field">Why the change? <span className="hint" style={{ marginTop: -4 }}>{REASON_HINT}</span>
              <textarea rows={2} value={dosing.reason} onChange={(e) => setDosing({ ...dosing, reason: e.target.value })} placeholder={REASON_PLACEHOLDER} />
            </label>
            <div className="day-actions" style={{ marginBottom: 10 }}>
              <button className="btn sm" onClick={() => saveDosing(false)}>Save {word} change</button>
              {x.status !== "testing" && <button className="btn ghost sm" onClick={() => saveDosing(true)} title="Make this change the one open test">Save and test it</button>}
              <button className="ht-link" onClick={() => { setDosing(null); setWarn(""); }}>Cancel</button>
            </div>
            {past.length > 0 && <div className="dose-past">
              <span className="hint">Earlier changes</span>
              <ul>{past.map((h, k) => <li key={k}><span className="muted">{new Date(h.date + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span> {doseStepText(h)}{h.reason ? <span className="muted"> · {h.reason}</span> : null}</li>)}</ul>
            </div>}
          </div>
        );
      })()}
      {adding && <div className="addform">
        {editing && <p className="hint" style={{ margin: "0 0 8px" }}>Editing <b>{data.interventions.find((x) => x.id === editing)?.name}</b></p>}
        <div className="ht-row">
          <div className="ht-field">Name<input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder={formAct ? "Morning walk" : kind === "medication" ? "Low-dose naltrexone" : kind === "treatment" ? "Infrared sauna" : "Magnesium glycinate"} autoFocus /></div>
          {editing && <div className="ht-field">Section<select value={f.type} onChange={(e) => set("type", e.target.value)}>{INT_TYPE.map((s) => <option key={s} value={s}>{KIND_LABEL[s]}</option>)}</select></div>}
          {formAct ? <>
            <div className="ht-field" style={{ flex: 2 }}>Details<input value={f.doseNote} onChange={(e) => set("doseNote", e.target.value)} placeholder="30 min, easy pace" /></div>
            <div className="ht-field">How hard
              <select value={f.intensity || "moderate"} onChange={(e) => set("intensity", e.target.value)}>
                <option value="light">Light</option>
                <option value="moderate">Moderate</option>
                <option value="hard">Hard</option>
              </select>
            </div>
          </> : <>
            {f.type === "treatment" && <div className="ht-field">Measured by
              <select value={f.measure} onChange={(e) => setMeasure(e.target.value)}>
                <option value="time">Length of time</option>
                <option value="dose">Dose</option>
              </select>
            </div>}
            <div className="ht-field">{formTimed ? "Length" : "Dose"}
              <div className="dose-fields">
                <input type="number" inputMode="decimal" min="0" step="any" value={f.doseAmount} onChange={(e) => set("doseAmount", e.target.value)} placeholder={formTimed ? "20" : "200"} />
                <select value={f.doseUnit} onChange={(e) => set("doseUnit", e.target.value)}>{formTimed ? TIME_UNITS.map((u) => <option key={u} value={u}>{u === "min" ? "minutes" : "hours"}</option>) : <><option value="">unit</option>{[...DOSE_UNITS, ...(f.doseUnit && !DOSE_UNITS.includes(f.doseUnit) && !TIME_UNITS.includes(f.doseUnit) ? [f.doseUnit] : [])].map((u) => <option key={u} value={u}>{u}</option>)}</>}</select>
              </div>
            </div>
            {!formTimed && <div className="ht-field">How it's taken
              <select value={f.dosesPerDay} onChange={(e) => set("dosesPerDay", Number(e.target.value))}>
                <option value={1}>All at once</option>
                {[2, 3, 4].map((n) => <option key={n} value={n}>Split into {n} doses</option>)}
              </select>
            </div>}
          </>}
        </div>
        {fMatch && <div className="form-match">
          <span className="hint">Matched to {fullName(fMatch.product)}</span>
          <DoseServings product={fMatch.product} dose={doseLabel({ doseAmount: fAmt, doseUnit: f.doseUnit })} servings={fServings} onChange={(n) => set("match", { ...fMatch, servings: n, of: fAmt, unit: fAmt == null ? "" : f.doseUnit })} />
        </div>}
        <div className="ht-row">
          <div className="ht-field" style={{ minWidth: 260 }}>Days<DayPicker days={f.days} onChange={(d) => set("days", d)} /></div>
          <div className="ht-field">{timeSlots > 1 ? "Times (optional)" : "Time (optional)"}
            <div className="time-fields">
              {Array.from({ length: timeSlots }, (_, k) => (
                <input key={k} type="time" value={(f.times || [])[k] || ""} onChange={(e) => { const t = [...(f.times || [])]; t[k] = e.target.value; set("times", t); }} />
              ))}
            </div>
          </div>
        </div>
        <div className="ht-row">
          {!formAct && <div className="ht-field">{formTimed ? "Note" : "Dose note"}<input value={f.doseNote} onChange={(e) => set("doseNote", e.target.value)} placeholder={formTimed ? "140°F, evening" : "with food"} /></div>}
          <div className="ht-field">Recommended by<input value={f.source} onChange={(e) => set("source", e.target.value)} placeholder="Practitioner, book, self" /></div>
        </div>
        <div className="ht-row">
          <div className="ht-field">Start<input type="date" value={f.start} onChange={(e) => set("start", e.target.value)} /></div>
          <div className="ht-field">End<input type="date" value={f.end} onChange={(e) => set("end", e.target.value)} /></div>
          <div className="ht-field">Status<select value={f.status} onChange={(e) => set("status", e.target.value)}>{INT_STATUS.map((s) => <option key={s}>{s}</option>)}</select></div>
        </div>
        <p className="hint" style={{ margin: "-6px 0 10px" }}>Baseline: already doing it, not changing. Testing: the one thing you're evaluating now. The switch puts it on or off the routine without losing its history. {!formAct && !formTimed && "Split doses are checked off one portion at a time in the Day view."}</p>
        {doseChange ? (
          <div className="ht-status" style={{ marginBottom: 10 }}>
            <span>Dose changed from <b>{doseChange.from}</b> to <b>{doseChange.to}</b>. {doseChange.canTest ? "A dose change is a change — start a test window for it, or just update the number?" : "It's recorded as a dose change from today."}</span>
          </div>
        ) : null}
        {doseChange ? <>
          <label className="ht-field">Why the change? <span className="hint" style={{ marginTop: -4 }}>{REASON_HINT}</span>
            <textarea rows={2} value={doseChange.reason} onChange={(e) => setDoseChange({ ...doseChange, reason: e.target.value })} placeholder={REASON_PLACEHOLDER} autoFocus />
          </label>
          <div className="day-actions" style={{ marginBottom: 10 }}>
            {doseChange.canTest ? <>
              <button className="btn sm" onClick={startDoseTest}>Start a test</button>
              <button className="btn ghost sm" onClick={() => applyDoseEdit(doseChange.patch)}>Just update</button>
            </> : <button className="btn sm" onClick={() => applyDoseEdit(doseChange.patch)}>Save changes</button>}
            <button className="ht-link" onClick={() => setDoseChange(null)}>Back</button>
          </div>
        </> : <button className="btn sm" onClick={submit} style={{ marginBottom: 10 }}>{editing ? "Save changes" : "Save"}</button>}
      </div>}
      {sorted.length === 0 ? (!adding && <p className="empty">{EMPTY_HINT[kind]}</p>) : narrow ? (
        <div className="llist">
          {sorted.map((x) => (
            <CompactRow key={x.id} off={!isOn(x)} lead={onSwitch(x)} name={x.name} pill={statusSelect(x)}
              sub={[amountText(x) !== "—" ? amountText(x) : null, scheduleLabel(x)].filter(Boolean).join(" · ")}
              kv={[[act ? "Details" : "Dose", amountText(x)], ["When", scheduleLabel(x)], ...(matchText(x) ? [["Product", matchText(x)]] : []), ["Start", x.start || "—"], ["End", endInput(x)], ["From", x.source || "—"], ["Outcome", outcomeInput(x)]]}
              actions={actions(x)} />
          ))}
        </div>
      ) : (
        <div className="tscroll"><table className="t"><thead><tr><th>On</th><th>Name</th><th>{act ? "Details" : "Dose"}</th><th>When</th><th>Start</th><th>End</th><th>Status</th><th>Outcome</th><th></th></tr></thead>
          <tbody>{sorted.map((x) => (
            <tr key={x.id} className={isOn(x) ? "" : "off"}>
              <td>{onSwitch(x)}</td>
              <td>{x.name}{x.source ? <div className="hint">{x.source}</div> : null}{matchText(x) && matchText(x) !== x.name && <div className="hint">{matchText(x)}</div>}</td>
              <td>{amountText(x)}</td>
              <td style={{ color: "var(--ink2)" }}>{scheduleLabel(x)}</td>
              <td>{x.start || "—"}</td>
              <td>{endInput(x)}</td>
              <td>{statusSelect(x)}</td>
              <td>{outcomeInput(x)}</td>
              <td style={{ whiteSpace: "nowrap" }}>{actions(x)}</td>
            </tr>
          ))}</tbody></table></div>
      )}
      <Archived items={archived} onRestore={restore} onDelete={purge} hasHistory={hasHistory} />
    </div>
  );
}

function Foods({ kind, data, save, openWindow, scan }) {
  const drink = kind === "drink";
  const blank = { name: "", kind, size: "", category: "", status: "unknown", confidence: "low", lastTested: "", productId: "", product: null };
  const narrow = useNarrow();
  const [f, setF] = useState(blank);
  const [warn, setWarn] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null); // id of the food being edited
  const [finding, setFinding] = useState(null);  // scan window: { id } to match that one, {} to add one
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const link = (id, productId, products = data.products) => save({ ...data, products, foods: data.foods.map((x) => x.id === id ? { ...x, productId } : x) });
  const onFound = (p) => {
    const id = finding.id;
    setFinding(null); setWarn("");
    if (id) return link(id, p.id, withProduct(data.products, p));
    const twice = already(data.foods.filter((x) => (x.kind || "food") === kind), fullName(p), p.id, (x) => x.productId);
    if (twice) return setWarn(twice);
    setF({ ...blank, name: fullName(p), size: drink ? p.serving : "", productId: p.id, product: p }); setAdding(true);
  };
  const productOf = (x) => scan && productById(data, x.productId);
  const block = () => setWarn(`${openWindow.name} is already being tested. Two changes at once means neither result can be trusted — close that one first.`);
  const closeForm = () => { setF(blank); setEditing(null); setAdding(false); };
  const startEdit = (x) => { setF({ name: x.name, kind: x.kind || "food", size: x.size || "", category: x.category || "", status: x.status, confidence: x.confidence, lastTested: x.lastTested || "", productId: x.productId || "", product: null }); setEditing(x.id); setAdding(true); setWarn(""); };
  const submit = () => {
    if (!f.name.trim()) return;
    const cur = editing ? data.foods.find((x) => x.id === editing) : null;
    if (f.status === "testing" && openWindow && openWindow.name !== cur?.name) return block();
    setWarn("");
    const { product, ...row } = f, products = product ? { products: withProduct(data.products, product) } : {};
    if (editing) save({ ...data, foods: data.foods.map((x) => x.id === editing ? { ...x, ...row } : x) });
    else save({ ...data, ...products, foods: [...data.foods, { ...row, id: uid(), lastTested: f.lastTested || (f.status === "testing" ? today() : "") }] });
    closeForm();
  };
  const setStatus = (id, status) => {
    const cur = data.foods.find((x) => x.id === id);
    if (status === "testing" && openWindow && openWindow.name !== cur?.name) return block();
    setWarn("");
    save({ ...data, foods: data.foods.map((x) => x.id === id ? { ...x, status, lastTested: today() } : x) });
  };
  const remove = (id) => save({ ...data, foods: data.foods.map((x) => x.id === id ? { ...x, archivedAt: now(), status: x.status === "testing" ? "unknown" : x.status } : x) });
  const restore = (id) => save({ ...data, foods: data.foods.map((x) => x.id === id ? { ...x, archivedAt: "" } : x) });
  const hasHistory = (x) => x.status !== "unknown" || data.entries.some((e) => (e.extras || []).some((m) => m.items.toLowerCase().includes(x.name.toLowerCase())) || (e.drinks || []).some((d) => d.name.toLowerCase() === x.name.toLowerCase()));
  const purge = (id) => save({ ...data, foods: data.foods.filter((x) => x.id !== id) });
  const order = { testing: 0, "not tolerated": 1, unknown: 2, tolerated: 3 };
  const ofKind = data.foods.filter((x) => (x.kind || "food") === kind);
  const mine = ofKind.filter((x) => !x.archivedAt), archived = ofKind.filter((x) => x.archivedAt);
  const sorted = [...mine].sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));
  const statusSelect = (x) => <select value={x.status} onChange={(e) => setStatus(x.id, e.target.value)} className={`pill ${x.status.replace(" ", "-")}`}>{FOOD_STATUS.map((s) => <option key={s}>{s}</option>)}</select>;
  const actions = (x) => <><button className="ht-link" onClick={() => startEdit(x)}>Edit</button>{scan && <button className="ht-link" onClick={() => { closeForm(); setWarn(""); setFinding({ id: x.id }); }}>{productOf(x) ? "Change match" : "Scan to match"}</button>}<button className="ht-link" onClick={() => remove(x.id)} title="Takes it off your Index. Its history is kept.">Remove</button></>;

  return (
    <div className="card">
      <div className="card-head">
        <h3>{drink ? "Drinks" : "Foods"}</h3>
        {scan && !adding && <button className="btn ghost sm" onClick={() => { setWarn(""); setFinding({}); }}>Scan</button>}
        <button className="btn ghost sm" onClick={() => adding ? closeForm() : setAdding(true)}>{adding ? "Cancel" : "Add"}</button>
      </div>
      {finding && (() => { const x = data.foods.find((y) => y.id === finding.id); return (
        <FoodFinder data={data} kind={kind} index item={x} start={x && productOf(x) ? "home" : "scan"} showCalories={scan?.showCalories} onPick={onFound} onUnmatch={x && productOf(x) ? () => { setFinding(null); link(x.id, ""); } : null}
          onLogText={x ? null : (name) => { setFinding(null); setF({ ...blank, name }); setAdding(true); }} onClose={() => setFinding(null)} />); })()}
      {warn && <p className="warn">{warn}</p>}
      {adding && <div className="addform">
        {editing && <p className="hint" style={{ margin: "0 0 8px" }}>Editing <b>{data.foods.find((x) => x.id === editing)?.name}</b></p>}
        <div className="ht-row">
          <div className="ht-field">{drink ? "Drink" : "Food"}<input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder={drink ? "Coffee" : "White rice"} autoFocus /></div>
          {drink && <div className="ht-field">Usual size<input value={f.size} onChange={(e) => set("size", e.target.value)} placeholder="12 oz" /></div>}
          <div className="ht-field">Category<input value={f.category} onChange={(e) => set("category", e.target.value)} placeholder={drink ? "Caffeinated" : "Grain"} /></div>
          <div className="ht-field">Status<select value={f.status} onChange={(e) => set("status", e.target.value)}>{FOOD_STATUS.map((s) => <option key={s}>{s}</option>)}</select></div>
          <div className="ht-field">Confidence<select value={f.confidence} onChange={(e) => set("confidence", e.target.value)}>{CONFIDENCE.map((s) => <option key={s}>{s}</option>)}</select></div>
          <div className="ht-field">Last tested<input type="date" value={f.lastTested} onChange={(e) => set("lastTested", e.target.value)} /></div>
        </div>
        {f.product && <p className="hint" style={{ margin: "-6px 0 10px" }}>Matched to its exact product, so logging it from Repeat brings its nutrition along.</p>}
        <button className="btn sm" onClick={submit} style={{ marginBottom: 10 }}>{editing ? "Save changes" : "Save"}</button>
      </div>}
      {sorted.length === 0 ? (!adding && <p className="empty">{drink ? "Drinks you have regularly. Saved here, they show up under Repeat on the Day view, and one can be tested like a food." : "Nothing here yet. Start with the foods you already know are safe — that's your baseline."}</p>) : narrow ? (
        <div className="llist">
          {sorted.map((x) => (
            <CompactRow key={x.id} name={x.name} pill={statusSelect(x)}
              sub={[x.size, x.category, `${x.confidence} confidence`, x.lastTested ? `tested ${x.lastTested}` : null].filter(Boolean).join(" · ")}
              kv={[...(drink ? [["Usual size", x.size || "—"]] : []), ["Category", x.category || "—"], ...(productOf(x) ? [["Product", fullName(productOf(x))]] : []), ["Confidence", x.confidence], ["Last tested", x.lastTested || "—"]]}
              actions={actions(x)} />
          ))}
        </div>
      ) : (
        <div className="tscroll"><table className="t"><thead><tr><th>{drink ? "Drink" : "Food"}</th>{drink && <th>Usual size</th>}<th>Category</th><th>Status</th><th>Confidence</th><th>Last tested</th><th></th></tr></thead>
          <tbody>{sorted.map((x) => (
            <tr key={x.id}>
              <td>{x.name}{productOf(x) && fullName(productOf(x)) !== x.name && <div className="hint">{fullName(productOf(x))}</div>}</td>{drink && <td>{x.size || "—"}</td>}<td style={{ color: "var(--mute)" }}>{x.category || "—"}</td>
              <td>{statusSelect(x)}</td>
              <td>{x.confidence}</td><td>{x.lastTested || "—"}</td>
              <td style={{ whiteSpace: "nowrap" }}>{actions(x)}</td>
            </tr>
          ))}</tbody></table></div>
      )}
      <Archived items={archived} onRestore={restore} onDelete={purge} hasHistory={hasHistory} />
    </div>
  );
}
