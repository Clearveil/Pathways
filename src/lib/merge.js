import { now } from "./utils.js";
import { capMeasures } from "./measures.js";

// Last-write-wins merge by updatedAt, never deleting anything. Used for
// importing a backup and for recovering saves that failed while offline.
export const mergeData = (base, extra) => {
  const merge = (mine, theirs, key, join = (_m, t) => t) => {
    const by = new Map((mine || []).map((x) => [x[key], x]));
    (theirs || []).forEach((t) => { const m = by.get(t[key]); if (!m || (t.updatedAt || "") > (m.updatedAt || "")) by.set(t[key], join(m, t)); });
    return [...by.values()];
  };
  // A day saved by a version from before people could add their own measures
  // has no `custom` at all. That means "doesn't know", not "cleared".
  const day = (m, t) => (t.custom === undefined && m?.custom ? { ...t, custom: m.custom } : t);
  return { ...base,
    entries: merge(base.entries, extra.entries, "date", day).sort((x, y) => x.date.localeCompare(y.date)),
    foods: merge(base.foods, extra.foods, "id"), interventions: merge(base.interventions, extra.interventions, "id"),
    meals: merge(base.meals, extra.meals, "id"), workouts: merge(base.workouts, extra.workouts, "id"),
    measures: capMeasures(merge(base.measures, extra.measures, "id"), now()) };
};
