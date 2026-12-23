import { useState } from "react";
import { NUTRIENTS, showAmount } from "../lib/nutrition.js";
import { anyMatched, daySupplements, rowAmount } from "../lib/supplements.js";

// Attached to the bottom of Today's routine (Detailed only): one quiet line,
// and a tap opens what the day's supplements add up to. Only supplements
// matched to their product can be counted, and it says how many that is.
// Plain totals, no goals and no verdicts.
export default function DaySupplements({ data, entry, showCalories }) {
  const [open, setOpen] = useState(false);
  const { totals, other, counted, taken } = daySupplements(data, entry, showCalories);
  if (!counted && !anyMatched(data)) return null;
  // Which supplement it came from, unless that says the same thing twice.
  const from = (names, what) => (names.length === 1 && names[0].trim().toLowerCase() === what.toLowerCase() ? null : <small>{names.join(", ")}</small>);
  const known = NUTRIENTS.filter((n) => totals[n.key]);
  return (
    <div className="nutri">
      <button type="button" className="nutri-top quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>Nutrients from supplements</span>
        <svg className={open ? "up" : ""} width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 5l4 4 4-4" /></svg>
      </button>
      {open && <div className="nutri-all from">
        {known.length > 0 && <><span className="ff-label">Vitamins and minerals</span><ul>{known.map((n) => <li key={n.key}><span>{n.label}{from(totals[n.key].from, n.label)}</span><b>{showAmount(totals[n.key].value, n.unit)}</b></li>)}</ul></>}
        {other.length > 0 && <><span className="ff-label">{known.length ? "Everything else on the labels" : "On the labels"}</span><ul>{other.map((r, k) => <li key={k}><span>{r.name}{from(r.from, r.name)}</span><b className={r.amount == null ? "none" : ""}>{rowAmount(r)}</b></li>)}</ul></>}
        <p className="hint">{!taken ? "Check off a supplement and what's in it shows up here."
          : counted < taken ? `Counts ${counted} of the ${taken} supplements taken. The rest aren't matched to a product${counted ? "" : " for this day"} yet. You can do that in the Index.`
            : "Added up from the labels, for the amounts you took."}</p>
      </div>}
    </div>
  );
}
