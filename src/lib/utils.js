// Shared helpers and constants. Pure functions only — nothing here touches
// storage or React. Every other module imports what it needs from here.
import { parseDose, normUnit, fmtAmt, partsOf } from "./dose.js";
import { cleanMeasures, cleanRatings } from "./measures.js";
import { cleanSymptomList, cleanHad, cleanBowel } from "./symptoms.js";
import { cleanSensitivities } from "./sensitivities.js";
import { cleanMatches, cleanProducts } from "./nutrition.js";

export const KEY = "health-tracker-v1";
export const iso = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}`; };
export const today = () => iso(new Date());
export const addDays = (ds, n) => { const d = new Date(ds + "T12:00:00"); d.setDate(d.getDate() + n); return iso(d); };
// Why saving an account setting didn't work, in plain words.
export const saveProblem = (e) => (/fetch|network|load failed|not signed in/i.test(e?.message || "") ? "This needs a connection. Try again when you're back online." : e?.message || "Couldn't save that.");
export const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2, 9));
export const SCHEMA = 2;
export const EMPTY = { schema: SCHEMA, entries: [], foods: [], interventions: [], meals: [], workouts: [], measures: [], symptoms: [], products: [], sensitivities: [], doseChanges: [] };
export const now = () => new Date().toISOString();

// Normalizes any older saved shape forward. Every row ends up with a stable id
// and updatedAt, which is what a server sync will need to merge safely.
export function migrate(raw) {
  const d = { ...EMPTY, ...(raw || {}) };
  const stamp = (r) => ({ ...r, id: r.id || uid(), updatedAt: r.updatedAt || now() });
  d.foods = (d.foods || []).map((x) => ({ ...stamp(x), kind: x.kind || "food", size: x.size || "" }));
  // Free-text doses ("200 mg, evening") become numbers the first time they're seen.
  // Old kinds map forward; every item gets a schedule (null days = every day).
  d.interventions = (d.interventions || []).map((i0) => {
    const i = (i0.doseAmount == null && !i0.doseNote && i0.dose) ? { ...stamp(i0), ...parseDose(i0.dose) } : stamp(i0);
    // Left out, not empty, on items saved before matching existed (merge.js).
    if (i.matches !== undefined) i.matches = cleanMatches(i.matches);
    return { ...i, doseUnit: normUnit(i.doseUnit), type: OLD_TYPE[i.type] || i.type, dosesPerDay: i.dosesPerDay || 1, days: i.days?.length ? i.days : null, times: i.times || [] };
  });
  d.meals = (d.meals || []).map((m) => ({ ...stamp(m), planKey: m.planKey || `${m.meal}|${m.items}` }));
  d.workouts = (d.workouts || []).map((w) => ({ ...stamp(w), planKey: w.planKey || `${w.workout}|${w.details}` }));
  d.entries = (d.entries || []).map((e) => {
    const { sleep, ...rest } = e;
    // Left out, not blank, on days saved before these existed, so an older
    // copy of the app can't wipe them when merged (see merge.js).
    if (rest.custom !== undefined) rest.custom = cleanRatings(rest.custom);
    if (rest.symptoms !== undefined) rest.symptoms = cleanHad(rest.symptoms);
    if (rest.bowel !== undefined) rest.bowel = cleanBowel(rest.bowel);
    if (rest.bowelNone !== undefined) rest.bowelNone = !!rest.bowelNone && !(rest.bowel || []).length;
    return { ...stamp(rest), doses: rest.doses || {}, doseNotes: rest.doseNotes || {}, drinks: rest.drinks || [], activityStatus: rest.activityStatus || {}, routineExtras: rest.routineExtras || [], extras: (rest.extras || []).map(stamp), extraWorkouts: (rest.extraWorkouts || []).map(stamp) };
  });
  d.measures = cleanMeasures(d.measures, now());
  d.symptoms = cleanSymptomList(d.symptoms, now());
  d.products = cleanProducts(d.products, now());
  d.sensitivities = cleanSensitivities(d.sensitivities, now());
  d.doseChanges = d.doseChanges || [];
  d.deleted = d.deleted || [];
  d.schema = SCHEMA;
  return d;
}
export const FOOD_STATUS = ["tolerated", "not tolerated", "unknown", "testing"];
export const CONFIDENCE = ["low", "medium", "high"];
// Kinds of things in the Index. Each gets its own section there and its own
// group in the Day view's routine. Activities are marked done / modified /
// skipped; everything else is checked off with an amount.
export const INT_TYPE = ["supplement", "medication", "treatment", "activity"];
export const KIND_LABEL = { supplement: "Supplements", medication: "Medications", treatment: "Treatments", activity: "Activities" };
const OLD_TYPE = { western: "medication", naturopathic: "treatment", lifestyle: "activity" };
export const isActivity = (i) => i.type === "activity" || i.type === "lifestyle";
// Treatments and activities are answered done or skipped (entries.activity_status);
// supplements and medications are checked off as taken (entries.taken).
export const usesStatus = (i) => isActivity(i) || i.type === "treatment";

// Scheduling. days: null = every day, else weekday numbers 0 (Sun) .. 6 (Sat).
export const DAY_SHORT = ["S", "M", "T", "W", "T", "F", "S"];
export const DAY_NAME = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const weekday = (ds) => new Date(ds + "T12:00:00").getDay();
export const scheduledOn = (i, ds) => !i.days || !i.days.length || i.days.includes(weekday(ds));
export const fmtTime = (t) => {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}${m ? ":" + String(m).padStart(2, "0") : ""}${h < 12 ? "a" : "p"}`;
};
export function scheduleLabel(i) {
  const d = !i.days || !i.days.length || i.days.length === 7 ? "Daily"
    : [...i.days].sort().join() === "1,2,3,4,5" ? "Weekdays"
    : [...i.days].sort().join() === "0,6" ? "Weekends"
    : [...i.days].sort().map((n) => DAY_NAME[n]).join(", ");
  const t = (i.times || []).filter(Boolean).map(fmtTime).join(", ");
  return t ? `${d} · ${t}` : d;
}
export const INT_STATUS = ["baseline", "testing", "established", "discontinued"];
export const ACTIVITY = ["rest", "light", "moderate", "hard"];
// On the routine for a given day: started, not ended, not discontinued, and
// scheduled for that weekday.
export const activeOn = (data, ds) => data.interventions.filter((i) => !i.archivedAt && i.start && i.start <= ds && (!i.end || i.end >= ds) && i.status !== "discontinued" && scheduledOn(i, ds));
// Archived items are hidden from the routine and the Index list but kept,
// with their names, so past days and insights still make sense.
export const live = (xs) => (xs || []).filter((x) => !x.archivedAt);
// Local calendar date of a database timestamp.
export const localDate = (at) => iso(new Date(at));
export const isOn = (i) => !i.end || i.end >= today();
export const mealKey = (m) => `${m.meal}|${m.items}`;
export const mealsOn = (data, e, ds) => {
  const planned = data.meals.filter((m) => m.date === ds);
  if (!planned.length) return null;
  const eaten = (e?.meals || []).filter((k) => planned.some((m) => mealKey(m) === k)).length;
  return { eaten, planned: planned.length };
};
export const woKey = (w) => `${w.workout}|${w.details}`;
export const workoutsOn = (data, e, ds) => {
  const planned = (data.workouts || []).filter((w) => w.date === ds);
  const st = e?.woStatus || {};
  const extra = (e?.extraWorkouts || []).length;
  if (!planned.length && !extra) return null;
  const done = planned.filter((w) => st[woKey(w)] === "done").length;
  const mod = planned.filter((w) => st[woKey(w)] === "modified").length;
  const skip = planned.filter((w) => st[woKey(w)] === "skipped").length;
  return { planned: planned.length, done, mod, skip, extra };
};

export const normDate = (d) => {
  const s = String(d).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (m) { const yr = m[3].length === 2 ? "20" + m[3] : m[3]; return `${yr}-${m[1].padStart(2,"0")}-${m[2].padStart(2,"0")}`; }
  const p = new Date(s);
  return isNaN(p) ? null : iso(p);
};
export const logged = (e) => e && e.energy != null;

export function testWindows(data) {
  const out = [];
  const statusChanges = (data.changes || []).filter((c) => c.action === "changed" && c.field === "status");
  const byRow = {};
  statusChanges.forEach((c) => (byRow[c.tbl + ":" + c.rowId] ||= []).push(c));
  // foods and drinks: only the log knows when a test started and ended
  data.foods.forEach((f) => {
    const cs = byRow["foods:" + f.id] || [];
    let start = null;
    cs.forEach((c) => {
      if (c.newValue === "testing") start = localDate(c.at);
      else if (start && c.oldValue === "testing") { out.push({ id: f.id, name: f.name, kind: f.kind === "drink" ? "drink" : "food", from: start, to: addDays(localDate(c.at), -1), result: c.newValue }); start = null; }
    });
    if (f.status === "testing") out.push({ id: f.id, name: f.name, kind: f.kind === "drink" ? "drink" : "food", from: start || f.lastTested || today(), to: today(), result: "ongoing" });
  });
  return out;
}
// Start of an Index item's test: the last switch to "testing" if logged,
// otherwise its start date.
export function testStart(data, i) {
  const c = (data.changes || []).filter((x) => x.tbl === "interventions" && x.rowId === i.id && x.field === "status" && x.newValue === "testing").pop();
  const d = c ? localDate(c.at) : null;
  return d && (!i.start || d > i.start) ? d : i.start;
}

// Every change to what you take or do: each Index item starting, and
// stopping (the day after its end date). Grouped by date, because things
// that change on the same day can't be told apart.
export function changesOf(data) {
  const KIND = { supplement: "supplement", medication: "medication", treatment: "treatment", activity: "activity", lifestyle: "activity", western: "medication", naturopathic: "treatment" };
  const by = {};
  data.interventions.forEach((i) => {
    if (i.start) (by[i.start] ||= []).push({ verb: "Started", name: i.name, kind: KIND[i.type] || i.type, id: i.id, test: i.status === "testing" || i.status === "established" || i.status === "discontinued" });
    if (i.end && i.end < today()) { const d = addDays(i.end, 1); (by[d] ||= []).push({ verb: "Stopped", name: i.name, kind: KIND[i.type] || i.type, id: i.id, test: false }); }
  });
  // Dose changes: a dose change is a change.
  const byId = Object.fromEntries(data.interventions.map((i) => [i.id, i]));
  doseHistory(data).forEach((h) => { const it = byId[h.id]; (by[h.date] ||= []).push({ verb: "Dose changed", name: `${h.name} ${doseStepText(h)}`, kind: KIND[it?.type] || "supplement", id: h.id, test: it?.status === "testing", reason: h.reason }); });
  return Object.keys(by).sort().map((date) => ({ date, items: by[date] }));
}

// Every dose change for one Index item (or all, with no id), oldest first:
// the date it took effect, the amount before and after, and the reason if
// one was given. Changes made from the Index or the Day view are in
// dose_changes; older ones, made before reasons were recorded, come from the
// change log. The same edit shows up in both, so the log copy is skipped.
export function doseHistory(data, id) {
  const recs = (data.doseChanges || []).filter((r) => !id || r.interventionId === id)
    .map((r) => ({ id: r.interventionId, name: r.name, date: r.date, from: r.fromAmount, to: r.toAmount, fromUnit: r.fromUnit || "", unit: r.toUnit || "", reason: r.reason || "", at: r.createdAt || "" }));
  const units = Object.fromEntries(data.interventions.map((i) => [i.id, i.doseUnit || ""]));
  const legacy = (data.changes || [])
    .filter((c) => c.tbl === "interventions" && c.action === "changed" && c.field === "dose_amount" && c.oldValue != null && c.newValue != null && (!id || c.rowId === id))
    .filter((c) => !recs.some((r) => r.id === c.rowId && Number(r.to) === Number(c.newValue) && Math.abs(new Date(r.at) - new Date(c.at)) < 15 * 60e3))
    .map((c) => ({ id: c.rowId, name: c.name, date: localDate(c.at), from: Number(c.oldValue), to: Number(c.newValue), fromUnit: units[c.rowId] || "", unit: units[c.rowId] || "", reason: "", at: c.at || "" }));
  return [...recs, ...legacy].sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));
}
// "200→400 mg", or "200 mg→1 g" when the unit changed too.
export const doseStepText = (h) => `${h.from == null ? "set to " : fmtAmt(h.from) + (h.fromUnit && h.fromUnit !== h.unit ? " " + h.fromUnit : "") + "→"}${fmtAmt(h.to)}${h.unit ? " " + h.unit : ""}`;
// The planned daily amount on a given day: today's dose, walked back past
// every change that took effect after that day.
export function doseOn(data, i, ds) {
  let amt = i.doseAmount;
  const h = doseHistory(data, i.id);
  for (let k = h.length - 1; k >= 0 && h[k].date > ds; k--) amt = h[k].from;
  return amt;
}
// Items taken (or done) at a different amount than planned that day. Split
// doses only count when more than the day's total was taken: fewer portions
// is a missed portion, not a different dose.
export function offPlanDoses(data, e) {
  const byId = Object.fromEntries(data.interventions.map((i) => [i.id, i]));
  return Object.entries(e?.doses || {}).map(([id, amt]) => {
    const i = byId[id];
    if (!i || amt == null) return null;
    const usual = doseOn(data, i, e.date);
    if (usual == null) return null;
    const diff = partsOf(i) > 1 ? amt > usual + 1e-9 : Math.abs(amt - usual) > 1e-9;
    return diff ? { id, name: i.name, date: e.date, taken: amt, usual, unit: i.doseUnit || "", more: amt > usual, note: (e.doseNotes || {})[id] || "" } : null;
  }).filter(Boolean);
}
// Anything at all recorded for the day (kept for future use). A day counts
// as "missed" for the routine only once its ratings are filled in, or once
// something on it has been checked off. A day with nothing is left blank
// everywhere: never shown as missed, never counted in insights.
export const touched = (e) => !!e && (logged(e) || e.inflammation != null || e.clarity != null || e.stress != null || Object.keys(e.custom || {}).length > 0 || !!e.notes?.trim()
  || (e.taken || []).length > 0 || (e.meals || []).length > 0 || (e.extras || []).length > 0 || (e.drinks || []).length > 0
  || (e.extraWorkouts || []).length > 0 || (e.routineExtras || []).length > 0 || Object.keys(e.activityStatus || {}).length > 0 || Object.keys(e.woStatus || {}).length > 0
  || (e.symptoms || []).length > 0 || (e.bowel || []).length > 0 || !!e.bowelNone);
export const adherence = (data, e, ds) => {
  const due = activeOn(data, ds).filter((i) => !usesStatus(i));
  if (!due.length) return null;
  const taken = (e?.taken || []).filter((id) => due.some((i) => i.id === id)).length;
  return { taken, due: due.length };
};
export const testingOn = (data, ds) => {
  const i = data.interventions.find((x) => x.status === "testing" && x.start && x.start <= ds && (!x.end || x.end >= ds));
  if (i) return i.name;
  const f = data.foods.find((x) => x.status === "testing" && x.lastTested && x.lastTested <= ds);
  return f ? f.name : null;
};
export const fmtLong = (ds) => new Date(ds + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
export const fmtShort = (ds) => new Date(ds + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", day: "numeric" });
