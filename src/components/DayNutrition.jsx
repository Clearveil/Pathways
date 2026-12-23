import { useState } from "react";
import { NUTRIENTS, dayNutrition, showAmount } from "../lib/nutrition.js";
import { saveProblem } from "../lib/utils.js";

const MICROS = NUTRIENTS.findIndex((n) => n.key === "sodiumMg");   // everything before it is a macro or part of one

// Attached to the bottom of the Food card (Detailed only): the day's macros,
// and a tap opens everything else. Plain totals, no goals and no verdicts.
// Calories stay out of it unless the person asked to see them.
// `extra` is what the day's supplements add (supplements.js), shown beside each
// vitamin and mineral and never mixed into the food numbers.
export default function DayNutrition({ entry, extra = {}, showCalories, onCalories }) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const { totals, known, logged } = dayNutrition(entry);
  const all = NUTRIENTS.filter((n) => showCalories || n.key !== "calories");
  if (!known) return <div className="nutri"><p className="hint nutri-none">The day's macros show up here once you log a food that has nutrition.</p></div>;

  const macros = all.filter((n) => NUTRIENTS.indexOf(n) < MICROS), micros = all.filter((n) => NUTRIENTS.indexOf(n) >= MICROS);
  const more = (n) => (micros.includes(n) ? extra[n.key]?.value || 0 : 0), added = micros.some(more);
  const unlisted = all.filter((n) => !totals[n.key] && !more(n));
  const flip = async () => {
    setBusy(true); setErr("");
    try { await onCalories(!showCalories); } catch (e) { setErr(saveProblem(e)); }
    setBusy(false);
  };
  const group = (title, list) => {
    const rows = list.filter((n) => totals[n.key] || more(n));
    return rows.length > 0 && <><span className="ff-label">{title}</span><ul>{rows.map((n) => { const t = totals[n.key]; return (
      <li key={n.key}><span>{n.label}{t && t.from < known && <small>listed on {t.from} of {known}</small>}</span><b>{showAmount(t?.value, n.unit)}{more(n) > 0 && <small>{showAmount((t?.value || 0) + more(n), n.unit)} with supplements</small>}</b></li>); })}</ul></>;
  };
  return (
    <div className="nutri">
      <button type="button" className="nutri-top" aria-expanded={open} onClick={() => setOpen(!open)} aria-label={`Nutrition for the day, ${open ? "hide" : "show"} details`}>
        {all.filter((n) => n.main).map((n) => <span key={n.key}><small>{n.label}</small><b>{showAmount(totals[n.key]?.value, n.unit)}</b></span>)}
        <svg className={open ? "up" : ""} width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 5l4 4 4-4" /></svg>
      </button>
      {open && <div className="nutri-all">
        {group("Macros", macros)}
        {group("Vitamins and minerals", micros)}
        {unlisted.length > 0 && <p className="hint">Not listed on anything you logged: {unlisted.map((n) => n.label.toLowerCase().replace(/vitamin (\w+)/, (_, x) => `vitamin ${x.toUpperCase()}`)).join(", ")}.</p>}
        <p className="hint">{added ? "The main numbers are food and drinks only." : "Food and drinks only, not supplements."} {known < logged ? `Counts the ${known} of ${logged} things you logged that have nutrition, so the real totals may be higher.` : "Labels often leave vitamins and minerals out, so those may be higher."}</p>
        <button type="button" className="ht-link" disabled={busy} onClick={flip}>{showCalories ? "Hide calories" : "Show calories"}</button>
        {err && <p className="warn">{err}</p>}
      </div>}
    </div>
  );
}
